# Tasks: owner-sees-every-change (R-1368)

## 1. Tests first
- [x] 1.1 deploy/hq/payFeed.test.mjs "R-1368". Proof: red before, 12 of 12 green after, on the laptop, 27 Dec 2026.
- [x] 1.2 supabase/tests/0221_owner_sees_every_change.sql. Proof: red without 0221.
- [x] 1.3 apps/dashboard/test/crm/hqAccess.test.ts. Proof: red with the old words.

## 2. Build
- [x] 2.1 supabase/migrations/0221_owner_sees_every_change.sql (D1, D2). Proof: 1.2.
- [x] 2.2 apps/dashboard/src/crm/auth/hqAccess.ts (D3). Proof: 1.3.
- [x] 2.3 deploy/hq/payFeed.js and deploy/panel/pay.js (D4), apps/hq/public/app.js (D5), deploy/panel/helpArticles.js. Proof: 1.1, pay.test.mjs 16 of 16 and helpArticles.test.mjs 21 of 21 on the laptop, 27 Dec 2026.

## 3. Check and land
- [x] 3.1 A fresh reader of this plan and the code, openspec/changes/owner-sees-every-change/review.md. Proof: each point answered there.
- [ ] 3.2 Cloud run, then land/ together with R-1365 to R-1367, openspec/changes/owner-sees-every-change/verify.md. Proof: run ids there.
- [x] 3.3 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.
- [ ] 3.4 After the live step: docs/qa/live-db-changes.txt holds 0221. Proof: a dated line.

## Open from build
