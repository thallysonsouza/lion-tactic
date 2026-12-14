# Auction Simulator — OpenAI Vision setup

The Auction page uses one scanner endpoint for both Manual Auction Analyzer and Smart Auction, with separate extraction prompts selected by request mode. Tesseract and the old Gemini/Tesseract OCR pipeline are not included.

## Supabase secrets

Set these secrets in the Supabase project used by LionTactic:

- `OPENAI_API_KEY`: private OpenAI API key. Never put it in a `VITE_` variable or commit it.
- `OPENAI_VISION_MODEL`: optional; defaults to `gpt-4.1-mini`.

## Deploy

From the project root, after linking the correct Supabase project:

```bash
npx supabase secrets set OPENAI_API_KEY=YOUR_KEY
npx supabase secrets set OPENAI_VISION_MODEL=gpt-4.1-mini
npx supabase functions deploy scan-auction-openai
```

The browser sends screenshots to the Supabase Edge Function. The OpenAI key stays server-side. Manual Analyzer sends its uploaded screenshot in `manual` mode. Smart Auction sends only the composed horizontal image in `smart-auction` mode.

## Smart Auction desktop

The user explicitly selects a screen, browser tab, or game window using the browser's screen-sharing dialog. A frame is analyzed immediately when monitoring starts, then every four minutes. Before each request, the browser crops the saved Position, Age, OVR and Auction price regions using `composeAuctionFrame`, joins them horizontally, and displays the exact composed image in the Live Monitor. The full shared screen is never used as a fallback for Smart Auction. Monitoring stops if the shared track ends or the user disconnects. Mobile companion capture is intentionally not part of this release.

## Premium entitlement

The Smart Auction interface is marked Premium, but subscription entitlement enforcement is not yet wired because the current LionTactic 2.0 project does not yet expose a verified Premium entitlement contract. Do not treat the UI label as access control. Add server-side entitlement checks to the Edge Function before enabling paid production access.
