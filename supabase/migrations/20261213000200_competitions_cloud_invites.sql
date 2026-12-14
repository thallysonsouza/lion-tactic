-- LionTactic competitions cloud storage + creator-only invitations.
-- Apply this migration in the Supabase SQL Editor before deploying the frontend.

create table if not exists public.competition_records (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.competition_invitations (
  id uuid primary key default gen_random_uuid(),
  competition_id text not null references public.competition_records(id) on delete cascade,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invitee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','expired','no_slot')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (competition_id, invitee_id)
);

create index if not exists competition_records_owner_idx on public.competition_records(owner_id);
create index if not exists competition_invites_invitee_status_idx on public.competition_invitations(invitee_id, status, created_at desc);
create index if not exists competition_invites_competition_idx on public.competition_invitations(competition_id, status);

alter table public.competition_records enable row level security;
alter table public.competition_invitations enable row level security;

drop policy if exists "competition records visible to owner and members" on public.competition_records;
create policy "competition records visible to owner and members"
on public.competition_records for select to authenticated
using (
  owner_id = auth.uid()
  or exists (
    select 1 from public.competition_invitations ci
    where ci.competition_id = competition_records.id
      and ci.invitee_id = auth.uid() and ci.status = 'accepted'
  )
  or exists (
    select 1 from jsonb_array_elements(coalesce(data->'participants','[]'::jsonb)) p
    where p->>'userId' = auth.uid()::text
  )
);

drop policy if exists "competition records owner insert" on public.competition_records;
create policy "competition records owner insert"
on public.competition_records for insert to authenticated
with check (owner_id = auth.uid());

drop policy if exists "competition records owner update" on public.competition_records;
create policy "competition records owner update"
on public.competition_records for update to authenticated
using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "invitees and creators can read invitations" on public.competition_invitations;
create policy "invitees and creators can read invitations"
on public.competition_invitations for select to authenticated
using (
  invitee_id = auth.uid()
  or inviter_id = auth.uid()
);

-- All writes to invitations and acceptance are performed through these RPCs.
revoke insert, update, delete on public.competition_invitations from anon, authenticated;
revoke insert, update, delete on public.competition_records from anon;
grant select, insert, update on public.competition_records to authenticated;
grant select on public.competition_invitations to authenticated;

create or replace function public.send_competition_invitation(p_competition_id text, p_identifier text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_invitee uuid;
  v_comp public.competition_records%rowtype;
  v_invite public.competition_invitations%rowtype;
begin
  if v_user is null then raise exception 'Authentication required.'; end if;
  select * into v_comp from public.competition_records where id = p_competition_id for update;
  if not found then raise exception 'Competition not found.'; end if;
  if v_comp.owner_id <> v_user then raise exception 'Only the creator (Robot 1) can invite participants.'; end if;
  if coalesce(v_comp.data->>'status','') <> 'Registration' then raise exception 'Invitations are closed for this competition.'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(v_comp.data->'participants','[]'::jsonb)) p where coalesce(p->>'type','')='robot') then
    raise exception 'All participant slots have already been filled.';
  end if;

  select id into v_invitee
  from public.profiles
  where lower(trim(coalesce(friend_id,''))) = lower(trim(p_identifier))
     or id::text = trim(p_identifier)
  limit 1;
  if v_invitee is null then raise exception 'No LionTactic account was found for this Friend ID or Supabase user ID.'; end if;
  if v_invitee = v_user then raise exception 'The creator already occupies Robot 1.'; end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(v_comp.data->'participants','[]'::jsonb)) p
    where p->>'userId' = v_invitee::text
  ) then raise exception 'This user already participates in the competition.'; end if;

  select * into v_invite from public.competition_invitations
  where competition_id = p_competition_id and invitee_id = v_invitee;
  if found and v_invite.status = 'pending' then raise exception 'This user already has a pending invitation.'; end if;
  if found and v_invite.status = 'accepted' then raise exception 'This user already accepted an invitation.'; end if;

  insert into public.competition_invitations(competition_id, inviter_id, invitee_id, status, created_at, responded_at)
  values (p_competition_id, v_user, v_invitee, 'pending', now(), null)
  on conflict (competition_id, invitee_id) do update
    set inviter_id = excluded.inviter_id, status = 'pending', created_at = now(), responded_at = null
  returning * into v_invite;

  return jsonb_build_object('invitation_id', v_invite.id, 'invitee_id', v_invitee, 'status', 'pending');
end;
$$;

create or replace function public.respond_competition_invitation(p_invitation_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_inv public.competition_invitations%rowtype;
  v_comp public.competition_records%rowtype;
  v_participants jsonb;
  v_slot integer;
  v_profile record;
  v_member jsonb;
begin
  if v_user is null then raise exception 'Authentication required.'; end if;
  select * into v_inv from public.competition_invitations where id = p_invitation_id for update;
  if not found or v_inv.invitee_id <> v_user then raise exception 'Invitation not found.'; end if;
  if v_inv.status <> 'pending' then raise exception 'This invitation has already been answered.'; end if;
  if not p_accept then
    update public.competition_invitations set status='declined', responded_at=now() where id=p_invitation_id;
    return jsonb_build_object('status','declined');
  end if;

  select * into v_comp from public.competition_records where id=v_inv.competition_id for update;
  if not found then raise exception 'Competition no longer exists.'; end if;
  v_participants := coalesce(v_comp.data->'participants','[]'::jsonb);

  if exists (select 1 from jsonb_array_elements(v_participants) p where p->>'userId'=v_user::text) then
    update public.competition_invitations set status='accepted', responded_at=now() where id=p_invitation_id;
    return jsonb_build_object('status','already_member');
  end if;

  select min((p->>'slot')::integer) into v_slot
  from jsonb_array_elements(v_participants) p
  where coalesce(p->>'type','')='robot';
  if v_slot is null then
    update public.competition_invitations set status='no_slot', responded_at=now() where id=p_invitation_id;
    return jsonb_build_object('status','no_slot');
  end if;

  select club_name, friend_id, club_badge into v_profile
  from public.profiles where user_id=v_user;
  v_member := jsonb_build_object(
    'id', 'user-' || v_user::text,
    'slot', v_slot,
    'type', 'real',
    'userId', v_user::text,
    'name', coalesce(v_profile.club_name, 'Club'),
    'clubName', coalesce(v_profile.club_name, 'Club'),
    'friendId', v_profile.friend_id,
    'club_badge', v_profile.club_badge
  );

  select coalesce(jsonb_agg(case when (p->>'slot')::integer=v_slot then v_member else p end order by (p->>'slot')::integer), '[]'::jsonb)
  into v_participants
  from jsonb_array_elements(v_participants) p;

  update public.competition_records
  set data = jsonb_set(v_comp.data, '{participants}', v_participants, true), updated_at=now()
  where id=v_comp.id;
  update public.competition_invitations set status='accepted', responded_at=now() where id=p_invitation_id;

  return jsonb_build_object('status','accepted','slot',v_slot,'competition_id',v_comp.id);
end;
$$;

create or replace function public.get_my_competition_invitations()
returns table (
  invitation_id uuid,
  competition_id text,
  competition_name text,
  inviter_id uuid,
  inviter_club_name text,
  created_at timestamptz
)
language sql
security definer
set search_path = public, auth
as $$
  select ci.id, ci.competition_id, coalesce(cr.data->>'name','Competition'), ci.inviter_id,
         coalesce(p.club_name,'Competition creator'), ci.created_at
  from public.competition_invitations ci
  join public.competition_records cr on cr.id=ci.competition_id
  left join public.profiles p on p.user_id=ci.inviter_id
  where ci.invitee_id=auth.uid() and ci.status='pending'
  order by ci.created_at desc;
$$;

grant execute on function public.send_competition_invitation(text,text) to authenticated;
grant execute on function public.respond_competition_invitation(uuid,boolean) to authenticated;
grant execute on function public.get_my_competition_invitations() to authenticated;

notify pgrst, 'reload schema';

drop policy if exists "competition records owner delete" on public.competition_records;
create policy "competition records owner delete"
on public.competition_records for delete to authenticated
using (owner_id = auth.uid());
grant delete on public.competition_records to authenticated;
