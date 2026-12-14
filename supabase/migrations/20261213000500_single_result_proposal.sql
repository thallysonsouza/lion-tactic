-- Participant match claims and score proposals, visible to creator and both teams.
create or replace function public.submit_competition_match_action(
  p_competition_id text,
  p_match_id text,
  p_action text,
  p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_comp public.competition_records%rowtype;
  v_state public.competition_shared_state%rowtype;
  v_fixtures jsonb;
  v_found boolean := false;
  v_is_member boolean := false;
  v_submission jsonb;
  v_match jsonb;
  v_member_id text;
begin
  if v_user is null then raise exception 'Authentication required.'; end if;
  if p_action not in ('result_proposal','reschedule_request','victory_claim','rules_claim','result_review_request') then
    raise exception 'Unsupported match action.';
  end if;
  select * into v_comp from public.competition_records where id = p_competition_id;
  if not found then raise exception 'Competition not found.'; end if;
  v_is_member := v_comp.owner_id = v_user
    or exists(select 1 from public.competition_invitations ci where ci.competition_id=p_competition_id and ci.invitee_id=v_user and ci.status='accepted')
    or exists(select 1 from jsonb_array_elements(coalesce(v_comp.data->'participants','[]'::jsonb)) p where p->>'userId'=v_user::text);
  if not v_is_member then raise exception 'You are not an accepted participant in this competition.'; end if;
  select item into v_match from jsonb_array_elements(coalesce((select fixtures from public.competition_shared_state where competition_id=p_competition_id),'[]'::jsonb)) as t(item) where item->>'id'=p_match_id limit 1;
  if v_match is null then raise exception 'Match not found in this competition.'; end if;
  if v_comp.owner_id <> v_user then
    select p->>'id' into v_member_id from jsonb_array_elements(coalesce(v_comp.data->'participants','[]'::jsonb)) p where p->>'userId'=v_user::text limit 1;
    if v_member_id is null then v_member_id := 'user-' || v_user::text; end if;
    if v_match->>'homeId' <> v_member_id and v_match->>'awayId' <> v_member_id then raise exception 'You can only submit actions for your own matches.'; end if;
    if p_action='reschedule_request' and v_match->>'homeId' <> v_member_id then raise exception 'Only the home team can request rescheduling.'; end if;
    if p_action='victory_claim' and v_match->>'awayId' <> v_member_id then raise exception 'Only the away team can claim victory for a missed schedule.'; end if;
  end if;
  select * into v_state from public.competition_shared_state where competition_id=p_competition_id for update;
  if not found then raise exception 'The creator has not published the fixtures yet.'; end if;
  v_fixtures := coalesce(v_state.fixtures,'[]'::jsonb);
  -- A participant may submit only one result proposal per match. Enforce this
  -- under the row lock so two rapid requests cannot create duplicate proposals.
  if p_action='result_proposal' and exists (
    select 1
    from jsonb_array_elements(v_fixtures) as fixture
    cross join lateral jsonb_array_elements(coalesce(fixture->'submissions','[]'::jsonb)) as submission
    where fixture->>'id'=p_match_id
      and submission->>'action'='result_proposal'
      and submission->>'submittedBy'=v_user::text
  ) then
    raise exception 'Your result proposal has already been submitted for this match.';
  end if;
  v_submission := coalesce(p_payload,'{}'::jsonb) || jsonb_build_object('action',p_action,'submittedBy',v_user::text,'submittedAt',now());
  select coalesce(jsonb_agg(case when item->>'id'=p_match_id then
    (item || jsonb_build_object('submissions',coalesce(item->'submissions','[]'::jsonb) || jsonb_build_array(v_submission)))
    else item end order by ord), '[]'::jsonb), bool_or(item->>'id'=p_match_id)
    into v_fixtures, v_found
  from jsonb_array_elements(v_fixtures) with ordinality as t(item,ord);
  if not coalesce(v_found,false) then raise exception 'Match not found in this competition.'; end if;
  update public.competition_shared_state set fixtures=v_fixtures, updated_at=now(), updated_by=v_user where competition_id=p_competition_id;
  return jsonb_build_object('competition_id',p_competition_id,'match_id',p_match_id,'action',p_action,'saved',true);
end;
$$;
grant execute on function public.submit_competition_match_action(text,text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
