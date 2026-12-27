# Tasks: desk-full-computer-safe

- [x] 1.1 apps/dashboard/test/crm/r947DeviceFull.test.ts: both ways of "full" on both stores, late room, another failure, the copy of another sign-in, keepForGood; and apps/dashboard/test/crm/offlinePayments.test.ts: the desk itself on a small computer, and the day in the bar. Proof: the unit tests in GitHub Actions.
- [x] 1.2 D1 to D7 in apps/dashboard/src/crm/data/outbox.ts, apps/dashboard/src/crm/data/savedCopy.ts , apps/dashboard/src/crm/data/cloud.ts and apps/dashboard/src/crm/ui/offline.tsx. Proof: 1.1 and 1.4.
- [x] 1.3 apps/dashboard/test/crm/r947Off.test.ts becomes apps/dashboard/test/crm/r947Protection.test.ts: on as shipped, no warning screen, and the way back. docs/changes/R-947.json: its web line goes. Proof: the unit tests and scripts/ci/card_check.py.
- [x] 1.4 apps/dashboard/e2e/full-desk-computer.spec.mjs: a Chromium with its data on the disk and no room, and one on a real small disk. Proof: the run in GitHub Actions; the finding stands in verify.md of this folder.
- [x] 2.1 A fresh code review. Proof: review.md in this folder.
- [x] 2.2 A fresh reader proves each scenario. Proof: verify.md in this folder.
- [ ] 2.3 After the owner's yes and the panel deploy: read the live version and take one payment with no internet on the test gym's own desk page. Proof: a dated line in verify.md.
