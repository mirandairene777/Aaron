begin;

create unique index fasting_sessions_active_user_idx
  on public.fasting_sessions (user_id) where status = 'active';

create function public.add_water(p_date date, p_amount integer)
returns public.daily_metrics
language plpgsql security invoker set search_path = ''
as $$
declare result public.daily_metrics;
begin
  if p_amount not in (250, 500) or p_amount is null then
    raise exception 'Invalid water increment';
  end if;
  insert into public.daily_metrics as m (user_id, log_date, water_ml)
    values ((select auth.uid()), p_date, p_amount)
  on conflict (user_id, log_date) do update set water_ml = coalesce(m.water_ml, 0) + excluded.water_ml
  returning * into result;
  return result;
end;
$$;

create function public.sync_steps(p_date date, p_steps integer, p_burned integer)
returns public.daily_metrics
language plpgsql security invoker set search_path = ''
as $$
declare result public.daily_metrics;
begin
  if p_steps is null or p_steps < 0 or p_burned is null or p_burned < 0 then
    raise exception 'Invalid step totals';
  end if;
  insert into public.daily_metrics as m (user_id, log_date, steps, burned_calories)
    values ((select auth.uid()), p_date, p_steps, p_burned)
  on conflict (user_id, log_date) do update set
    steps = greatest(m.steps, excluded.steps),
    burned_calories = greatest(m.burned_calories, excluded.burned_calories)
  returning * into result;
  return result;
end;
$$;

create function public.log_weight(p_date date, p_weight numeric)
returns public.daily_metrics
language plpgsql security invoker set search_path = ''
as $$
declare result public.daily_metrics;
begin
  if p_weight is null or p_weight not between 25 and 500 then
    raise exception 'Invalid weight';
  end if;
  update public.profiles set current_weight_kg = p_weight, updated_at = now()
    where id = (select auth.uid());
  insert into public.daily_metrics (user_id, log_date, weight_kg)
    values ((select auth.uid()), p_date, p_weight)
  on conflict (user_id, log_date) do update set weight_kg = excluded.weight_kg
  returning * into result;
  return result;
end;
$$;

create function public.daily_nutrition_snapshot(p_date date, p_timezone text default 'UTC')
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object('profile', jsonb_build_object(
    'daily_calories', p.daily_calories, 'protein_g', p.protein_g, 'carbs_g', p.carbs_g,
    'fat_g', p.fat_g, 'micro_targets', p.micro_targets, 'dietary_preferences', p.dietary_preferences
  ), 'burned_calories', coalesce(d.burned_calories, 0), 'totals', meals.totals)
  from public.profiles p
  left join public.daily_metrics d on d.user_id = p.id and d.log_date = p_date
  cross join lateral (
    select jsonb_build_object(
      'meal_count', count(*),
      'meal_names', coalesce(to_jsonb((array_agg(left(m.meal_name, 100) order by m.logged_at desc))[1:20]), '[]'::jsonb),
      'calories', coalesce(sum(m.calories), 0),
      'protein_g', coalesce(sum(m.protein_g), 0),
      'carbs_g', coalesce(sum(m.carbs_g), 0),
      'fat_g', coalesce(sum(m.fat_g), 0),
      'micros', (
        select jsonb_object_agg(key, coalesce((
          select sum(case when jsonb_typeof(item.micros -> key) = 'number'
            then (item.micros ->> key)::numeric else 0 end)
          from public.meal_logs item
          where item.user_id = p.id
            and item.logged_at >= (p_date::timestamp at time zone p_timezone)
            and item.logged_at < ((p_date + 1)::timestamp at time zone p_timezone)
        ), 0))
        from unnest(array['fiber_g','vitamin_c_mg','vitamin_d_mcg','iron_mg','calcium_mg','potassium_mg']) as nutrients(key)
      )
    ) as totals
    from public.meal_logs m
    where m.user_id = p.id
      and m.logged_at >= (p_date::timestamp at time zone p_timezone)
      and m.logged_at < ((p_date + 1)::timestamp at time zone p_timezone)
  ) meals
  where p.id = (select auth.uid());
$$;

revoke all on function public.add_water(date, integer), public.sync_steps(date, integer, integer),
  public.log_weight(date, numeric), public.daily_nutrition_snapshot(date, text) from public, anon, authenticated;
grant execute on function public.add_water(date, integer), public.sync_steps(date, integer, integer),
  public.log_weight(date, numeric), public.daily_nutrition_snapshot(date, text) to authenticated;

commit;
