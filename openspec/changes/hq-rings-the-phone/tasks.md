# Tasks (deploy/hq, deploy/panel, apps/hq, apps/dashboard)

- [x] 1.1 `deploy/hq/alarmPhones.js`, `deploy/hq/alarmPhones.test.mjs`: design A and the service worker. Proof: `node --test deploy/hq/alarmPhones.test.mjs`.
- [x] 1.2 `deploy/hq/needsMail.js`, `deploy/hq/outageAlarm.js`, `deploy/hq/whatsappAlarm.js`, `deploy/hq/api.js`: the three alarms and the door. Proof: their own test files.
- [x] 1.3 `apps/hq/public/app.js`, `apps/hq/public/sw.js`: design C.
- [x] 1.4 `apps/dashboard/e2e/hq-system-uat.spec.mjs`: the card at 360 wide: turn on, on before, refused, blocked; System's card. Proof: the browser test in the cloud, pictures r1238-* read. (cloud run 51485305965, 24 Dec 2026)
- [x] 1.5 A fresh review of the plan and the code; its finds answered in `review.md`.
- [x] 1.6 `docs/changes/R-1238.json`, `docs/system-map/features.json`: the card and the map row. Proof: `python scripts/ci/card_check.py` with 0 problems.
- [x] 1.7 `deploy/panel/whatsappStatus.js`, `deploy/hq/wrangler.jsonc`: the hold of the WhatsApp alarm (plan whatsapp-stop-is-told, A3). Proof: `node --test deploy/panel/whatsappStatus.test.mjs`.

## Live (after his yes)

- [ ] 2.1 The HQ deploy (after the panel deploy). Proof: he opens HQ on his phone; the first alert comes; then HQ closed and the KV entry `alarm/outage` set to `{"test":true}`: two TEST alerts on the phone. The minute they left and the minute they came are written in `verify.md`, beside the minutes of the two emails.

## Open from build

None.
