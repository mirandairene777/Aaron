begin;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  daily_calories int default 2000,
  protein_g int default 150,
  carbs_g int default 220,
  fat_g int default 65,
  water_goal_ml int default 2500,
  micro_targets jsonb default '{"fiber_g":28,"vitamin_c_mg":90,"vitamin_d_mcg":15,"iron_mg":18,"calcium_mg":1000,"potassium_mg":3500}',
  dietary_preferences text,
  fasting_protocol text default '16:8',
  current_weight_kg numeric,
  goal_weight_kg numeric,
  onboarding_completed boolean default false,
  updated_at timestamptz default now()
);

create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  meal_name text not null,
  canonical_name text not null check (canonical_name = lower(canonical_name) and length(trim(canonical_name)) > 0),
  meal_emoji text default '🍽️',
  meal_type text default 'meal',
  image_url text,
  calories int not null,
  protein_g numeric default 0,
  carbs_g numeric default 0,
  fat_g numeric default 0,
  micros jsonb default '{}',
  ingredients jsonb default '[]',
  irene_rating numeric,
  irene_verdict text,
  logged_at timestamptz default now()
);

create table public.daily_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  log_date date not null,
  water_ml int default 0,
  steps int default 0,
  burned_calories int default 0,
  weight_kg numeric,
  unique (user_id, log_date)
);

create table public.fasting_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  start_time timestamptz not null default now(),
  target_hours int not null default 16,
  end_time timestamptz,
  status text not null default 'active'
);

create index meal_logs_user_logged_at_idx on public.meal_logs (user_id, logged_at desc);
create index fasting_sessions_user_idx on public.fasting_sessions (user_id);

alter table public.profiles enable row level security;
alter table public.meal_logs enable row level security;
alter table public.daily_metrics enable row level security;
alter table public.fasting_sessions enable row level security;

revoke all on public.profiles, public.meal_logs, public.daily_metrics, public.fasting_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.profiles, public.meal_logs, public.daily_metrics, public.fasting_sessions to authenticated;

create policy profiles_owner on public.profiles for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy meal_logs_owner on public.meal_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy daily_metrics_owner on public.daily_metrics for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy fasting_sessions_owner on public.fasting_sessions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.create_default_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.create_default_profile() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.create_default_profile();

insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('meal-photos', 'meal-photos', false)
  on conflict (id) do update set public = false;

create policy meal_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy meal_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy meal_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

create function public.get_meal_leaderboard(p_user_id uuid, p_days int default null)
returns table (canonical_name text, emoji text, times_eaten bigint,
  avg_irene_rating numeric, total_calories bigint, last_eaten timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select m.canonical_name,
    coalesce((array_agg(m.meal_emoji order by m.logged_at desc nulls last, m.id)
      filter (where m.meal_emoji is not null))[1], '🍽️'),
    count(*), avg(m.irene_rating), sum(m.calories), max(m.logged_at)
  from public.meal_logs m
  where p_user_id = (select auth.uid()) and m.user_id = p_user_id
    and (p_days is null or m.logged_at >= now() - make_interval(days => p_days))
  group by m.canonical_name
  order by count(*) desc, m.canonical_name;
$$;
revoke all on function public.get_meal_leaderboard(uuid, int) from public, anon, authenticated;
grant execute on function public.get_meal_leaderboard(uuid, int) to authenticated;

commit;
