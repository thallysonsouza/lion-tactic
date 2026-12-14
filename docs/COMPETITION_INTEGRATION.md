# Competition + Club Identity integration (LionTactic 2.0)

## Frontend
- Competition is available from the existing Competition navigation item.
- The legacy competition workflows are retained and hosted inside the new application shell.
- The old router is provided by `react-router-dom`; run `npm install` after replacing the project.
- On first authenticated access, users complete a global club identity: club name, Top Eleven Friend ID, and one of the available SVG badges. The badge carousel uses previous/next arrows.

## Supabase migrations
Apply the SQL files in `supabase/migrations` in timestamp order. In particular, the new club identity migration extends the LionTactic 2.0 `profiles` table, whose primary key is `id` (not the legacy `user_id` column). It grants users access only to their own identity fields and enforces Friend ID uniqueness.

The competition migrations create cloud competition records, invitations, shared fixture state, match submissions, and season calendar functions. The competition SQL references `profiles.id` to match the current LionTactic 2.0 schema.

## Run locally
```bash
npm install
npm run dev
```

This archive was assembled and ZIP integrity checked. A full production build was not run in this environment because dependencies are not installed here. Apply the Supabase migrations before testing cloud competition operations.


## Club identity save troubleshooting

Apply migrations `20261213000100_club_identity_profile.sql` and `20261213000600_club_profile_write_permissions.sql` in the Supabase SQL Editor if the club identity form cannot load or save. The profile form updates only `club_name`, `friend_id`, and `club_badge`; it does not upsert `id` or `updated_at`.
