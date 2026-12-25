# Tasks (supabase, deploy/hq, apps/hq)

- [x] 1.1 `supabase/migrations/0191_failed_alerts.sql`, `supabase/tests/0191_failed_alerts.sql`: design A.
- [x] 1.2 Proof of 1.1 in the cloud (the "database" job of `.github/workflows/ci.yml`): RESULT PASS; red before the file. (cloud run 51485305965, 24 Dec 2026)
- [x] 1.3 `deploy/hq/pushHealth.js`, `deploy/hq/push.js`, `deploy/hq/push.test.mjs`, `deploy/hq/worker.js`, `deploy/hq/room.js`, `deploy/hq/api.js`, `deploy/hq/needsMail.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`: design A, B, C. Proof: `node --test deploy/hq/failedAlerts.test.mjs`.
  12 of 12. Twelve faults put in on purpose: each one is caught.
- [x] 1.4 `apps/dashboard/e2e/hq-system-uat.spec.mjs`: the two lines and the card at 360 wide and on a computer; no card without a failure. Proof: the browser test in the cloud, pictures read. (cloud run 51485305965, 24 Dec 2026)
- [x] 1.5 `docs/changes/R-1234.json`, `docs/system-map/features.json`. `apps/dashboard/src/crm/logic/whatsNew.ts`: none, owners see nothing.
- [x] 1.6 A fresh review of the plan and the code; its finds answered in `review.md`.

## Live (after his yes, one step in each call; not between 21:00 and 22:30 UTC)

- [x] 2.1 0191 in the SQL editor, after 0175, 0178 and 0179. First count: the functions with `raise warning` and with `_fault(`; read both back after it. From then on: check 1 of the test as a query after EACH later live file. Proof: `docs/qa/live-db-changes.txt`.
- [x] 2.2 HQ deploy from `deploy/hq`. Proof: an hour later `/api/system` holds `faults`; no line in HQ when there is no failure.

## Open from build

None.
