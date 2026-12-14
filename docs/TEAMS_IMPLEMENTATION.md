# Teams page — implementation notes

- Teams is registered in the existing application navigation.
- Existing localStorage key is preserved: `te-tools.teams`.
- Team records retain their existing fields; edits update `updatedAt`.
- Maximum of 12 teams.
- Cards sort by most recently updated.
- Compact responsive layout: 3 columns desktop, 2 tablet, 1 mobile.
- Card displays Team Overall, stars beside it, and player count only.
- Card menu includes Edit Team, New Season, Undo Season, and Delete Team.
- Season mechanics follow the previous Teams manager: account level +/- 1, player age +/- 1 (undo minimum age 18), and every skill -/+ 20.

## Integration boundary

The current LionTactic 2.0 shell does not yet include the legacy Players workspace. Selecting a team therefore opens a temporary Team Overview panel with its roster count; the player-management route must be connected when the Players page is migrated. The legacy Team Overall formula depends on the old engine's position-specific skill groups; this page currently calculates the mean of each player's stored skill values and then averages those player means. Replace this helper with the migrated shared engine when it is brought into 2.0, before treating the displayed Overall as authoritative.
