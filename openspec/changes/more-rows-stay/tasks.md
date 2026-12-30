# Tasks: more-rows-stay (R-1420)

## 1. Tests
- [x] 1.1 apps/dashboard/test/crm/lateRows.test.ts (S3, S4, S6). Proof: it needs functions that the old code does not have.
- [x] 1.2 apps/dashboard/e2e/more-rows-stay-uat.spec.mjs (S1 to S5, S7 to S10). Proof: the cloud check and the pictures.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/logic/lateRows.ts, ui/useLateRows.ts, CrmApp.tsx, ui/screens/More.tsx. Proof: 1.1, 1.2.
- [x] 2.2 apps/dashboard/src/crm/branches/BranchProvider.tsx, context.tsx, AllBranches.tsx, ui/OnTheWay.tsx, ui/screens/Assistant.tsx, assistant/useAssistant.ts. Proof: 1.2.
- [x] 2.3 apps/dashboard/src/crm/branches/BranchSwitch.tsx, ui/AppShell.tsx, ui/InviteFab.tsx, gympage/pageState.ts, pagesOpen.ts, shop/trainerApi.ts. Proof: 1.2.

## 3. Check and land
- [x] 3.1 A fresh reader of plan and code, openspec/changes/more-rows-stay/review.md. Proof: each point answered there.
- [ ] 3.2 Cloud check, openspec/changes/more-rows-stay/verify.md. Proof: the run id there.
- [ ] 3.3 With the landing: one line in apps/dashboard/src/crm/logic/whatsNew.ts and in READY-FOR-MY-YES.md. Proof: the lines.

## Open from build
