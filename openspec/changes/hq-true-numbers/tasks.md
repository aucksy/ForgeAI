# Tasks (deploy/hq, deploy/panel, apps/hq, apps/dashboard)

- [x] 1.1 `deploy/hq/web.js`, `deploy/hq/api.js`, `apps/hq/public/app.js`, `deploy/panel/assist.js`, `deploy/panel/assist.test.mjs`: design A. Proof: `node --test deploy/hq/hq.test.mjs` (the test "AI Assistant daily limit" needs the cloud, it reads the panel's own file).
- [x] 1.2 `deploy/hq/web.js`, `deploy/hq/english.js`, `deploy/hq/api.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`: design B. Proof: the same test file.
- [x] 1.3 `deploy/hq/cleanupWatch.js`, `deploy/hq/worker.js`, `deploy/hq/api.js`, `apps/hq/public/logic.js`: design C. Proof: the same test file.
- [x] (24 Dec 2026: run 51460357725, all 3 browser parts green, pictures read) 1.4 `apps/dashboard/e2e/hq-webpage-uat.spec.mjs`, `apps/dashboard/e2e/hq-system-uat.spec.mjs`: the boxes at 360 wide, the cost list light and dark. Proof: the browser tests in the cloud, pictures r1236-ai-limit-phone and hq-system-1-totals-* read.
- [x] 1.5 `docs/changes/R-1236.json`, `docs/system-map/features.json`.
- [x] 1.7 `deploy/hq/cleanupWatch.js`, `deploy/hq/worker.js`, `apps/hq/public/logic.js`, `deploy/hq/hq.test.mjs`: design C5, added after the review, read again by me. Proof: the test "the clean-up of the panel is seen by its result".
- [x] 1.8 `apps/dashboard/e2e/invite-button-uat.spec.mjs`: a tap on a page button right after typing is not taken by the floating button (TF-258). Proof: this test in the cloud.
- [x] 1.6 A fresh review of the plan and the code; its finds answered in `review.md`.

## Live (after his yes)

- [ ] 2.1 The panel deploy (one line of `deploy/panel/assist.js`), then the HQ deploy. No database step. Proof: a picture of System live.

## Open from build

None.
