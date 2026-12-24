# Tasks (deploy/hq, apps/hq; not touched: supabase, deploy/panel, apps/dashboard)

Commit subjects: `R-1231 F561: <what>`. Tests first; write the red line under the task.

- [x] 1.1 `deploy/hq/auth.js`, `deploy/hq/worker.js`, `deploy/hq/api.js`, tests in `deploy/hq/signOutAll.test.mjs`: design A, B, C. One test for each scenario of the first requirement, one for a stranger (no cookie: the store is not asked), one for a POST from another page. Proof: `node --test deploy/hq/signOutAll.test.mjs`.
- [x] 1.2 `deploy/hq/web.js`, test in `deploy/hq/needsReads.test.mjs` with node's own SQLite and the panel's migrations: design D. Proof: the same rows as the old words, and the plan names the index `feedback_status`.
- [x] 1.3 `apps/hq/public/app.js`, `apps/hq/public/logic.js`, `apps/dashboard/e2e/hq-system-uat.spec.mjs`: design C, the card. Proof: the browser test in the cloud (tap, question, cancel, yes, error), with pictures read at 360 wide and on a computer. (cloud run 51485305965, 24 Dec 2026)
- [x] 1.4 `docs/changes/R-1231.json`, `docs/system-map/features.json`. `apps/dashboard/src/crm/logic/whatsNew.ts`: none, owners see nothing. Proof: card check, map test.
- [x] 1.5 A fresh code review; its finds answered in `review.md`.

## Live (after his yes)

- [ ] 2.1 HQ deploy from `deploy/hq` (`npx --offline wrangler deploy`, no file changes). Proof: I tap the button on one device; a second signed-in browser is out within 2 minutes; the Log page shows "Signed out of HQ on all devices".

## Open from build

None.
