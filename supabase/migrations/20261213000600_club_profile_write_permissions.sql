-- Club identity permissions for the existing profiles schema.
-- profiles.user_id is the PRIMARY KEY and references auth.users(id).
-- Safe to run repeatedly; does not alter existing profile data.
alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can insert own club profile" on public.profiles;
create policy "Users can insert own club profile" on public.profiles
  for insert to authenticated with check (auth.uid() = user_id);

grant select on public.profiles to authenticated;
grant update (club_name, friend_id, club_badge, updated_at) on public.profiles to authenticated;
grant insert (user_id, club_name, friend_id, club_badge) on public.profiles to authenticated;

notify pgrst, 'reload schema';
