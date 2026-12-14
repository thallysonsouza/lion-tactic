-- LionTactic competition season calendar.
-- The game season lasts 28 days. Update season_start_date whenever the
-- official Top Eleven season anchor changes; the RPC calculates current/next.
create table if not exists public.game_season_config (
  id boolean primary key default true check (id = true),
  season_start_date date not null,
  updated_at timestamptz not null default now()
);

insert into public.game_season_config (id, season_start_date)
values (true, date '2026-11-29')
on conflict (id) do nothing;

alter table public.game_season_config enable row level security;

-- Authenticated users may read the season configuration; only service-role
-- administrators should update the anchor through SQL/dashboard for now.
drop policy if exists "Authenticated users can read season calendar" on public.game_season_config;
create policy "Authenticated users can read season calendar"
  on public.game_season_config for select
  to authenticated
  using (true);

grant select on public.game_season_config to authenticated;

create or replace function public.get_competition_season_options()
returns table (
  today date,
  current_start date,
  current_end date,
  next_start date,
  next_end date
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_anchor date;
  v_today date;
  v_current_start date;
  v_current_end date;
begin
  select season_start_date into v_anchor
  from public.game_season_config
  where id = true;

  if v_anchor is null then
    raise exception 'Competition season anchor is not configured';
  end if;

  v_today := (now() at time zone 'America/Sao_Paulo')::date;
  v_current_start := v_anchor + (floor((v_today - v_anchor)::numeric / 28)::integer * 28);
  v_current_end := v_current_start + 27;

  return query select
    v_today,
    v_current_start,
    v_current_end,
    v_current_end + 1,
    v_current_end + 28;
end;
$$;

grant execute on function public.get_competition_season_options() to authenticated;
