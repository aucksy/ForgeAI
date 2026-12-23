# Tasks (deploy/hq, scripts/watch, .github/workflows; not touched: apps/hq, supabase)

Commit subjects: `R-1228 F559: <what>`. Tests first; write the red line under the task.

- [x] 1.1 `deploy/hq/outageAlarm.js`, `deploy/hq/outageAlarm.test.mjs`: design A and B. One test for each row of table A1, for each line of B, for A3, and one whose fake KV refuses two writes within one second. Proof: `node --test deploy/hq/outageAlarm.test.mjs`.
  Red before: "Cannot find module ... outageAlarm.js". Green: 22 of 22.
- [x] 1.2 `deploy/hq/worker.js`, tests in `deploy/hq/outageAlarm.test.mjs`, built like `deploy/hq/whatsappAlarm.test.mjs:415-455`: design C. Proof: the pop-ups go before the check; `spent` holds the 10 calls; when `hq_panel_push_instant` never answers the check still runs.
  In the same file. Six faults put in on purpose (no 1.1 s wait, quiet for a day, no "3 of 6", calls not reserved, no start after 20 seconds, check before the pop-ups): each one is caught. The first form of the "hangs" test caught nothing, because no job asked the server; repaired.
- [x] 1.3 `.github/workflows/watch.yml`, `scripts/watch/outage.mjs`, `scripts/watch/watch.test.mjs`: design D1. Proof: `node --test scripts/watch/watch.test.mjs`.
  Green: 11 of 11.
- [x] 1.4 `deploy/hq/whatsappAlarm.js` and its test, `deploy/hq/wrangler.jsonc`: design D2. Proof: `node --test deploy/hq/whatsappAlarm.test.mjs`.
  Green: 30 of 30.
- [x] 1.6 `deploy/hq/outageAlarm.js`, `deploy/hq/outageAlarm.test.mjs`: the join page as the fifth part (F564, audit row FN-B-run-web-pages-a-07). Proof: the same test file, red before.
  Read live on 24 Dec 01:38: `/j/000000` gives 404 with `window.__GYM__=null`.
- [x] 1.5 `docs/changes/R-1228.json`, `docs/system-map`: card and map rows. `apps/dashboard/src/crm/logic/whatsNew.ts`: none, owners and members see nothing new. Proof: card check, system map test.
  Card and map row written; the card check and the map test run in the cloud.

## Live (after his yes, one step in each call)

Waits only for step 2.1 of whatsapp-stop-is-told (the free email set-up in Cloudflare).

- [ ] 2.1 HQ deploy. Proof: the log of two minutes that end in 8 shows `[outage-alarm] site ok, panel ok, data ok, signin ok, join ok`, and there is no KV entry `alarm/outage`.
- [ ] 2.2 The KV entry `alarm/outage` is set by hand to `{"test":true}`. Proof: at the next minute that ends in 8 both TEST emails are in his Inbox, not in spam, and the entry is gone.
- [ ] 2.3 `.github/workflows/watch.yml` (no change, read only): a run of "Watch" that GitHub's own timer started after the landing. Proof: its log holds `[outage] OK`, and the job was not skipped.

## Open from build

None.
