# Tasks: small-desk-repairs (R-1398)

## 1. Tests
- [x] 1.1 apps/dashboard/test/crm/pay.test.ts, members.test.ts, auditC7Words.test.ts (S1 to S4). Proof: they need functions that the old code does not have.
- [x] 1.2 apps/dashboard/e2e/small-desk-repairs.spec.mjs (S1, S2, S4 to S7). Proof: the cloud check and the pictures.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/pay/PaymentsScreen.tsx, payWords.ts, CollectOnline.tsx. Proof: 1.1, 1.2.
- [x] 2.2 apps/dashboard/src/crm/logic/memberNumber.ts, members.ts. Proof: 1.1, 1.2.
- [x] 2.3 apps/hq/public/app.js, logic.js. Proof: 1.2 and apps/hq/test/logic.test.mjs (S8).
- [x] 2.4 Words: settingLines.ts, ui/screens/Plans.tsx, brandLogic.ts, askQuestions.ts, whatsNew.ts, ShopScreen.tsx, AppMembers.tsx, deploy/panel/helpArticles.js. Proof: the cloud check.

## 3. Check and land
- [x] 3.1 A fresh reader of plan and code, openspec/changes/small-desk-repairs/review.md. Proof: each point answered there.
- [x] 3.2 Cloud check, openspec/changes/small-desk-repairs/verify.md. Proof: the run id there.
- [ ] 3.3 With the landing: one line in apps/dashboard/src/crm/logic/whatsNew.ts and in READY-FOR-MY-YES.md. Proof: the lines.

## Open from build
