# Design: server-gives-the-right-reason

- **D1** `deploy/panel/usageHiccup.js` `hiccup(e, offWords, again)`: "no such table" in the fault = `{ reason: 'off' }`; each other fault = `{ reason: 'busy' }` with "try again". Used where the AI's count table is read: assist.js (month, day, voice), aiMatch.js, voice.js. The status stays 503.
- **D2** After a refused take, one more read of the person's own count says whose limit it was (assist.js `hearClip`, voice.js `handleVoice`). It runs only at a limit. A fault of that read goes to D1.
- **D3** `handleLead`: the limit of one address is named first. The sum of all gives `reason: 'full'`, and home.js shows its own words for it (English and Hindi). A page from before this change shows the old words.
- **D4** The panel has its own copy of the "busy" words (api.ts), so Hinglish can translate them.
- **D5** `supabase/tests/uat_limits_at_the_edge.sql`: only a test, no database change.
