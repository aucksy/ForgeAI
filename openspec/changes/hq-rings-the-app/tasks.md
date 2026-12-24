# Tasks (deploy/hq, apps/hq, apps/dashboard)

- [ ] 1.1 `deploy/hq/appPhone.js`, `deploy/hq/appPhone.test.mjs`: design A and B2 to B4 for the phone app. Proof: `node --test deploy/hq/appPhone.test.mjs`.
- [ ] 1.2 `deploy/hq/push.js`, `deploy/hq/push.test.mjs`: design B1. Proof: its own test.
- [ ] 1.3 `deploy/hq/alarmPhones.js`, `deploy/hq/alarmPhones.test.mjs`: design B2, C and the title of D. Proof: its own test.
- [ ] 1.4 `deploy/hq/outageAlarm.js`, `deploy/hq/needsMail.js`, `deploy/hq/whatsappAlarm.js`: the `alert` words of D1. Proof: their own tests.
- [ ] 1.5 `deploy/hq/worker.js`, `deploy/hq/api.js`: the calls of B5 and the doors `POST /api/app-phone` (what: list, test, yes, off), `GET /api/app-phone`, `POST /api/alarm-test`. Proof: `deploy/hq/appPhone.test.mjs`, `deploy/hq/hq.test.mjs`.
- [ ] 1.6 `apps/hq/public/app.js`: design E. Proof: 1.7.
- [ ] 1.7 `apps/dashboard/e2e/hq-system-uat.spec.mjs`: each state of the card at 360 wide, light and dark. Proof: the browser test in the cloud, pictures r1245-* read and sent to the main manager.
- [ ] 1.8 A fresh review of the plan and of the code; the finds answered in `review.md`.
- [ ] 1.9 `docs/changes/R-1245.json`, `docs/system-map/features.json`. Proof: `python scripts/ci/card_check.py` with 0 problems.

## Live (after his yes)

- [ ] 2.1 The HQ deploy. Proof: he adds his phone, the test shows with the app closed, in the background and in front; HQ closed, "Send me a test" from the laptop shows on the phone; the minutes in `verify.md`.

## Open from build

None.
