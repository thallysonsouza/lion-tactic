-- Global club identity collected after the first successful login.
-- Existing profiles rows and Album fields are preserved.
alter table public.profiles
  add column if not exists club_name text,
  add column if not exists friend_id text,
  add column if not exists club_badge text;

alter table public.profiles
  drop constraint if exists profiles_club_badge_check;

alter table public.profiles
  add constraint profiles_club_badge_check
  check (club_badge is null or club_badge in (
    'royal-lion', 'arctic-wolf', 'emerald-dragon', 'imperial-eagle'
  ));

-- Friend IDs are unique regardless of letter casing.
create unique index if not exists profiles_friend_id_unique_idx
  on public.profiles (lower(friend_id))
  where friend_id is not null and length(trim(friend_id)) > 0;

comment on column public.profiles.club_name is 'Top Eleven club name used throughout LionTactic';
comment on column public.profiles.friend_id is 'Unique Top Eleven Friend ID';
comment on column public.profiles.club_badge is 'Selected built-in LionTactic SVG club badge design';

-- The existing profiles table uses user_id as its auth.users foreign key and primary key.
-- Allow users to edit only their own club identity fields.
grant update (club_name, friend_id, club_badge) on public.profiles to authenticated;

-- Allow a user to create only their own profile row when migrating an older account.
drop policy if exists "Users can insert own club profile" on public.profiles;
create policy "Users can insert own club profile" on public.profiles
for insert to authenticated with check (auth.uid() = user_id);
grant insert (user_id, club_name, friend_id, club_badge) on public.profiles to authenticated;

-- Ensure accounts created before the profile trigger also have a profile row.
insert into public.profiles (user_id)
select id from auth.users
on conflict (user_id) do nothing;
