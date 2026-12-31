# Tasks: done-another-way (R-1369)

## 1. Tests first
- [x] 1.1 supabase/tests/0222_done_another_way.sql. Proof: red without 0222.
- [x] 1.2 apps/dashboard/test/crm/{workoutOffer,selfJoin,planRequests,challenges,challengeConfirm}.test.ts "R-1369". Proof: red without the new rules (the names do not exist).
- [x] 1.3 apps/dashboard/e2e/done-another-way.spec.mjs, with its answers in apps/dashboard/e2e/support.mjs. Proof: red on the old screens.

## 2. Build
- [x] 2.1 supabase/migrations/0222_done_another_way.sql (D2, D3, D5). Proof: 1.1.
- [x] 2.2 apps/dashboard/src/crm/logic/ (D1 to D4). Proof: 1.2.
- [x] 2.3 apps/dashboard/src/crm/shop/OffersSection.tsx and apps/dashboard/src/crm/ui/ (D1 to D4). Proof: 1.3.

- [x] 2.4 deploy/panel/helpArticles.js: "Close the request" and "Mark as given". Proof: helpArticles.test.mjs.

## 3. Check and land
- [x] 3.1 A fresh reader of this plan and the code, openspec/changes/done-another-way/review.md. Proof: each point answered there.
- [x] 3.2 Cloud run, pictures read, then land/ together with R-1365 to R-1368, openspec/changes/done-another-way/verify.md. Proof: run ids there.
- [x] 3.3 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.
- [x] 3.4 After the live step: docs/qa/live-db-changes.txt holds 0222. Proof: a dated line.

## Open from build
