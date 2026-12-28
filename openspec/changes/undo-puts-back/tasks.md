# Tasks: undo-puts-back (R-1367)

## 1. Tests first
- [x] 1.1 apps/dashboard/test/crm/undoImport.test.ts: a member in use stays; the old price comes back in parts of 1 and of 1,000; two later files; a price of the desk. Proof: red with the old code (no `inUse`, price stays 7,000).
- [x] 1.2 supabase/tests/0220_who_is_in_use.sql. Proof: red without 0220.
- [x] 1.3 apps/dashboard/e2e/import.spec.mjs (R-1367): the undo keeps the person who uses the app, and stops when it cannot see that. Proof: green in the cloud, 2 pictures read.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/logic/undoImport.ts, data/local.ts, types.ts (D1, D2, D3, D7). Proof: 1.1.
- [x] 2.2 supabase/migrations/0220_who_is_in_use.sql, apps/dashboard/src/crm/shop/api.ts (D4). Proof: 1.2.
- [x] 2.3 apps/dashboard/src/crm/ui/screens/ImportMembers.tsx, store.tsx, data/cloud.ts, data/adapter.ts, demo/demoServer.ts, e2e/support.mjs (D5, D6). Proof: 1.3.
- [x] 2.4 A-34: apps/dashboard/src/crm/ui/forms/ExtendMembershipSheet.tsx, ui/PlanRequestsCard.tsx, assistant/plan.ts, assistant/execute.ts, assistant/ui/Cards.tsx, assistant/ui/useConversation.ts, logic/deskAsk.ts, data/local.ts, data/cloud.ts, data/adapter.ts, store.tsx (D8). Proof: apps/dashboard/test/crm/cloud.test.ts "two desks give one freeze", red without `seenEndsOn` (14 days), and apps/dashboard/e2e/desk-lists-and-amounts.spec.mjs "another desk was faster".

## 3. Check and land
- [x] 3.1 A fresh reader of this plan and the code, openspec/changes/undo-puts-back/review.md. Proof: each point answered there.
- [ ] 3.2 Cloud run, pictures read, then land/ together with R-1365 and R-1366, openspec/changes/undo-puts-back/verify.md. Proof: run ids there.
- [x] 3.3 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.
- [ ] 3.4 After the live step: docs/qa/live-db-changes.txt holds 0220. Proof: a dated line.

## Open from build
