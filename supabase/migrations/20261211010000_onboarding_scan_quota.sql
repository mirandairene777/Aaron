begin;

alter table public.profiles add column onboarding_inputs jsonb not null default '{}';

create table public.meal_scan_usage (
  user_id uuid not null references auth.users on delete cascade,
  scan_date date not null,
  scans integer not null default 0 check (scans between 0 and 25),
  primary key (user_id, scan_date)
);
alter table public.meal_scan_usage enable row level security;
revoke all on public.meal_scan_usage from public, anon, authenticated;

create function public.reserve_meal_scan(p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'UTC')::date;
  day_start timestamptz := today::timestamp at time zone 'UTC';
  logged integer;
  reserved integer;
begin
  insert into public.meal_scan_usage (user_id, scan_date)
    values (p_user_id, today) on conflict do nothing;

  select scans into reserved from public.meal_scan_usage
    where user_id = p_user_id and scan_date = today for update;

  select count(*) into logged from public.meal_logs
    where user_id = p_user_id and logged_at >= day_start
      and logged_at < ((today + 1)::timestamp at time zone 'UTC');

  if greatest(logged, reserved) >= 25 then return false; end if;

  update public.meal_scan_usage set scans = greatest(reserved, logged) + 1
    where user_id = p_user_id and scan_date = today;
  return true;
end;
$$;

revoke all on function public.reserve_meal_scan(uuid) from public, anon, authenticated;
grant execute on function public.reserve_meal_scan(uuid) to service_role;

commit;
