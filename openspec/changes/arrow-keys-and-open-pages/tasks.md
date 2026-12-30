# Tasks: arrow-keys-and-open-pages (R-1397)

## 1. Tests
- [x] 1.1 apps/dashboard/test/crm/radioKeys.test.ts, challengeConfirm.test.ts, apps/hq/test/logic.test.mjs (S4, S5, S7). Proof: they need functions that the old code does not have.
- [x] 1.2 apps/dashboard/e2e/branches.spec.mjs (S1 to S3), small-desk-repairs.spec.mjs (S4, S6, S7). Proof: the cloud check and the picture.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/branches/BranchSwitch.tsx. Proof: 1.2.
- [x] 2.2 apps/dashboard/src/crm/ui/radioKeys.ts and the four rows of choices; ui/kit.tsx, auth/ForgotPin.tsx. Proof: 1.1, 1.2.
- [x] 2.3 apps/dashboard/src/crm/logic/challenges.ts, ui/screens/Challenges.tsx. Proof: 1.1.
- [x] 2.4 apps/hq/public/app.js, logic.js. Proof: 1.1, 1.2.

## 3. Check and land
- [x] 3.1 A fresh reader of plan and code, openspec/changes/arrow-keys-and-open-pages/review.md. Proof: each point answered there.
- [x] 3.2 Cloud check, openspec/changes/arrow-keys-and-open-pages/verify.md. Proof: the run id there.
- [ ] 3.3 With the landing: one line in apps/dashboard/src/crm/logic/whatsNew.ts and in READY-FOR-MY-YES.md. Proof: the lines.

## Open from build
