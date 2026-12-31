# Tasks: small-true-numbers (R-1390)

## 1. Tests first
- [x] 1.1 supabase/tests/0224_small_true_numbers.sql. Proof: red without 0224.
- [x] 1.2 apps/dashboard/test/crm/smallTrueNumbers.test.ts (D1 to D4, D6, D7). Proof: red on the old code.
- [x] 1.3 apps/dashboard/e2e/small-true-numbers.spec.mjs, with its answers in apps/dashboard/e2e/support.mjs. Proof: red on the old screens.
- [x] 1.4 apps/hq/test or deploy/hq tests for the filter words. Proof: the test file that reads apps/hq/public/logic.js.

## 2. Build
- [x] 2.1 supabase/migrations/0224_small_true_numbers.sql (D4, D5, D8). Proof: 1.1.
- [x] 2.2 apps/dashboard/src/crm/logic/membership.ts, apps/dashboard/src/crm/logic/audience.ts, apps/dashboard/src/crm/logic/homeTiles.ts, apps/dashboard/src/crm/logic/whatsapp.ts, apps/dashboard/src/crm/logic/ownerNumbers.ts, apps/dashboard/src/crm/ui/OwnerNumbers.tsx, apps/dashboard/src/crm/data/local.ts, apps/dashboard/src/crm/types.ts (D1 to D3). Proof: 1.2.
- [x] 2.3 apps/dashboard/src/crm/assistant/answer.ts, apps/dashboard/src/crm/assistant/suggestions.ts, deploy/panel/assistCatalogue.js, docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md (D1, D6). Proof: 1.2.
- [x] 2.4 apps/dashboard/src/crm/shop/logic.ts, apps/dashboard/src/crm/shop/ShopScreen.tsx (D4). Proof: 1.3.
- [x] 2.5 apps/dashboard/src/crm/branches/AllBranches.tsx, apps/dashboard/src/crm/auth/signin.ts, apps/dashboard/src/crm/logic/gymState.ts, apps/dashboard/src/crm/ui/screens/PayMettleUp.tsx, apps/dashboard/src/crm/shop/InviteScreen.tsx, apps/dashboard/src/crm/shop/JoinCode.tsx, deploy/panel/pageChat.js (D7). Proof: 1.2 and 1.3.
- [x] 2.6 apps/hq/public/logic.js, apps/hq/public/app.js (D8). Proof: 1.4.
- [x] 2.7 apps/dashboard/src/crm/logic/whatsNew.ts, deploy/panel/helpArticles.js, apps/dashboard/src/crm/lang/hinglish.ts. Proof: their tests.

## 3. Check and land
- [x] 3.1 A fresh reader of this plan and the code, openspec/changes/small-true-numbers/review.md. Proof: each point answered there.
- [x] 3.2 Cloud run, pictures read, then land/ after the panel of R-1363 to R-1381, openspec/changes/small-true-numbers/verify.md. Proof: run ids there. Done: run 52248669621, green (28 Dec 2026).
- [x] 3.3 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.
- [x] 3.4 After the live step: docs/qa/live-db-changes.txt holds 0224. Proof: a dated line. (Done: 30 Dec 2026, 20:02 IST.)

## Open from build
