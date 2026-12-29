# Design: server-gives-the-right-reason

- **D1** `deploy/panel/usageHiccup.js` `hiccup(e, offWords, again)`: "no such table" in the fault = `{ reason: 'off' }`; each other fault = `{ reason: 'busy' }` with "try again". Used where the AI's count table is read: assist.js (month, day, voice), aiMatch.js, voice.js. The status stays 503.
- **D2** After a refused take, one more read of the person's own count says whose limit it was (assist.js `hearClip`, voice.js `handleVoice`). It runs only at a limit. A fault of that read goes to D1.
- **D3** `handleLead`: the limit of one address is named first. The sum of all gives `reason: 'full'`, and home.js shows its own words for it (English and Hindi). A page from before this change shows the old words.
- **D4** The panel has its own copy of the "busy" words (api.ts), so Hinglish can translate them.
- **D6** pay.js `tablesState`: 'ready', 'none' (never made) or 'away'. handlePay answers 'away' with 503 TRY_AGAIN; 'none' stays NOT_READY.
- **D7** voice.js: the limit of one internet address has its own words. assist.js: 0 seconds from HQ = `reason: 'voice_off'` (not 'off', because 'off' hides the assistant). The time of all gyms together = `reason: 'voice_all'`. The panel has its own copy of the three lines (api.ts VOICE_STOPS), so Hinglish knows them; a test compares them with the server's.
- **D8** leads.js: when the save finds no place, the counts are read once more, to name the right limit.
- **D5** `supabase/tests/uat_limits_at_the_edge.sql`: only a test, no database change.
