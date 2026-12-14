# Players workspace

- Selecting a Team card opens its dedicated Players workspace; Back to Teams returns to the Teams grid.
- Player records are stored inside the existing `te-tools.teams` localStorage structure under the selected team's `players` array.
- Manual player form uses five steps: Information, Positions, Defense, Attack, Physical.
- Field-player attributes preserve the legacy 15 attributes; goalkeepers use the legacy goalkeeper-specific Defense and Attack attributes plus the shared Physical group.
- Squad capacity is 11 players. Player create, edit, delete, and search are available.
- The Premium Scan Player control is intentionally disabled until the player-specific OpenAI Vision Edge Function and entitlement/quota checks are implemented. It does not call the legacy Gemini scanner.
