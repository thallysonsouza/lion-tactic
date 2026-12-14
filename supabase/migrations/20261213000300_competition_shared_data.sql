-- Shared competition identity and fixtures for creator + accepted participants.
-- Apply after 202612130001_competitions_cloud_invites.sql.
create table if not exists public.competition_shared_state (
  competition_id text primary key references public.competition_records(id) on delete cascade,
  fixtures jsonb not null default '[]'::jsonb,
  closed_rounds jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

alter table public.competition_shared_state enable row level security;
drop policy if exists "competition shared state visible to members" on public.competition_shared_state;
create policy "competition shared state visible to members"
on public.competition_shared_state for select to authenticated
using (
  exists (select 1 from public.competition_records cr where cr.id = competition_id and cr.owner_id = auth.uid())
  or exists (select 1 from public.competition_invitations ci where ci.competition_id = competition_id and ci.invitee_id = auth.uid() and ci.status = 'accepted')
  or exists (select 1 from public.competition_records cr, jsonb_array_elements(coalesce(cr.data->'participants','[]'::jsonb)) p
    where cr.id = competition_id and p->>'userId' = auth.uid()::text)
);
revoke all on public.competition_shared_state from anon, authenticated;
grant select on public.competition_shared_state to authenticated;

create or replace function public.save_competition_shared_state(
  p_competition_id text, p_fixtures jsonb, p_closed_rounds jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare v_owner uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required.'; end if;
  select owner_id into v_owner from public.competition_records where id = p_competition_id for update;
  if v_owner is null then raise exception 'Competition not found.'; end if;
  if v_owner <> auth.uid() then raise exception 'Only the competition creator can publish shared fixtures and round changes.'; end if;
  insert into public.competition_shared_state(competition_id, fixtures, closed_rounds, updated_by, updated_at)
  values (p_competition_id, coalesce(p_fixtures,'[]'::jsonb), coalesce(p_closed_rounds,'{}'::jsonb), auth.uid(), now())
  on conflict (competition_id) do update set fixtures=excluded.fixtures, closed_rounds=excluded.closed_rounds,
    updated_by=excluded.updated_by, updated_at=now();
  return jsonb_build_object('competition_id',p_competition_id,'updated_at',now());
end $$;
grant execute on function public.save_competition_shared_state(text,jsonb,jsonb) to authenticated;

-- Backfill creator identity into slot 1 from the canonical profile table.
update public.competition_records cr
set data = jsonb_set(
  cr.data, '{participants}',
  (select jsonb_agg(case when (p->>'slot')::int = 1 then
      p || jsonb_build_object('id','user-'||cr.owner_id::text,'type','real','userId',cr.owner_id::text,
        'name',coalesce(pr.club_name,'Club'),'clubName',coalesce(pr.club_name,'Club'),
        'friendId',pr.friend_id,'club_badge',pr.club_badge)
    else p end order by (p->>'slot')::int)
   from jsonb_array_elements(coalesce(cr.data->'participants','[]'::jsonb)) p
   left join public.profiles pr on pr.user_id=cr.owner_id), true)
where exists (select 1 from jsonb_array_elements(coalesce(cr.data->'participants','[]'::jsonb)) p where (p->>'slot')::int=1);

notify pgrst, 'reload schema';

-- Expose only the creator's public club identity to accepted competition members.
create or replace function public.get_competition_creator_identity(p_competition_id text)
returns table (club_name text, friend_id text, club_badge text)
language sql stable security definer set search_path = public, auth
as $$
  select p.club_name, p.friend_id, p.club_badge
  from public.competition_records cr
  join public.profiles p on p.user_id = cr.owner_id
  where cr.id = p_competition_id
    and (cr.owner_id = auth.uid()
      or exists (select 1 from public.competition_invitations ci where ci.competition_id=cr.id and ci.invitee_id=auth.uid() and ci.status='accepted')
      or exists (select 1 from jsonb_array_elements(coalesce(cr.data->'participants','[]'::jsonb)) x where x->>'userId'=auth.uid()::text))
  limit 1;
$$;
grant execute on function public.get_competition_creator_identity(text) to authenticated;
