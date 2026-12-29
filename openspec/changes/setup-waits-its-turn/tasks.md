# Tasks: setup-waits-its-turn

## 1. Tests first
- [x] 1.1 New `apps/mobile/test/helpers/twoLinkDb.ts` (a real file with more than one link) and `apps/mobile/test/db/exclusiveWrite.test.ts`. Proof: without the empty change the setup tests are red with "database is locked"; with it all are green. DONE 29 Dec 2026, small runner on the laptop.

## 2. Build
- [x] 2.1 New `apps/mobile/src/db/locked.ts` and `apps/mobile/src/db/exclusiveWrite.ts` (D1). Proof: test exclusiveWrite.test.ts.
- [x] 2.2 D1 in `apps/mobile/src/onboarding/db/dataActions.ts`, `apps/mobile/src/onboarding/db/importSafety.ts`, `apps/mobile/src/cloud/copyLocal.ts`, `apps/mobile/src/cloud/restoreAsk.ts`, `apps/mobile/src/cloud/snapshot.ts`, `apps/mobile/src/db/seed/index.ts`, `apps/mobile/src/backup/backupRestore.ts`, `apps/mobile/src/store/backupStore.ts`. Proof: the family test in exclusiveWrite.test.ts.
- [x] 2.3 D2 in `apps/mobile/src/db/index.ts`. Proof: "the start of the app" in exclusiveWrite.test.ts.
- [x] 2.4 Old tests: `apps/mobile/test/allOrNothing.test.ts` knows the new way as one step; `apps/mobile/test/onboarding/dataActions.test.ts` knows the empty change. Proof: test green.
- [x] 2.5 The tests near the changed files of `apps/mobile/src/db`, `apps/mobile/src/onboarding/db`, `apps/mobile/src/cloud`, `apps/mobile/src/backup` and `apps/mobile/src/store/backupStore.ts`, one file at a time, against the code before. Proof: no test is newly red. DONE: the whole set in the cloud, 52384728804 and 52436917062, both green at the first attempt.
- [x] 2.6 `docs/changes/R-1407.json`, `docs/system-map/features.json` and `PROGRESS.md`. Proof: map check and card check in CI.

## 3. Close
- [x] 3.1 A fresh helper reads the plan and the code. Proof: `openspec/changes/setup-waits-its-turn/review.md`.
- [x] 3.2 Quick check with `scripts/ci/quick_check.py`, then the whole check `.github/workflows/ci.yml` in the version branch. No file of these changes. Proof: run ids in `docs/changes/R-1407.json`.
- [ ] 3.3 Phones: the join part u1208d (`apps/mobile/qa/run-device-qa.sh`, no change of it) on the phone where the fault was seen, then the whole Android and iPhone round of the version. Proof: run ids and pictures, read, in `openspec/changes/setup-waits-its-turn/verify.md`.
- [ ] 3.4 A fresh helper that built nothing writes `openspec/changes/setup-waits-its-turn/verify.md`. Then archive.

## Open from build


