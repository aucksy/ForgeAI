# Tasks: unsent-money-has-a-way-out (R-1363)

Read proposal.md, design.md and the spec first. Nothing heavy on the laptop. Copy the words letter by letter.

## 1. Tests first
- [x] 1.1 apps/dashboard/test/crm/unsentMoneyWayOut.test.ts: `leftHereOf` (none, a payment, a sale with and without money, a cancel of a receipt, a new member, two gyms: two rows, a broken doc). Proof: red before 2.1, green after.
- [x] 1.2 The same file: `deskState().blocked` with the fake server of offlineReview.test.ts: SUSPENDED, PLAN_READ_ONLY, PLAN_NO_NEW_MEMBERS, 503, then the server works again. Proof: red before 2.2.
- [x] 1.3 The same file: `onList` for a member on the list, an archived one, one that is not there, a refused new member. Proof: red before 2.2.
- [x] 1.3b The same file: `cannotLeaveBranch` (offline, waiting, waiting and paused, nothing). Proof: red before 2.2.
- [x] 1.4 The same file: for each answer of the server the bar says a reason or "Sending", and the sign-out waits only while it says "Sending". Money of another person: the next desk person can sign out, and an owner sends it one time. Proof: red before 2.2.
- [x] 1.5 apps/dashboard/e2e/unsent-money-way-out.spec.mjs, phone 360x800 dark and computer 1280x900: the scenarios of the spec, with the fake server of e2e/support.mjs and the way of e2e/offline-money-said.spec.mjs. Proof: green try-out in the cloud, pictures read.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/data/outbox.ts (D2). Proof: 1.1.
- [x] 2.2 apps/dashboard/src/crm/data/cloud.ts (D3, D4). Proof: 1.2, 1.3.
- [x] 2.3 apps/dashboard/src/crm/ui/offline.tsx, ui/offlineContext.ts, branches/BranchSwitch.tsx, branches/OtherBranchHere.tsx, CrmApp.tsx (D3, D4, D5). Proof: 1.3b, 1.4, 1.5.
- [x] 2.4 apps/dashboard/src/crm/ui/Welcome.tsx (D2) and auth/PeopleScreen.tsx (D1, D3), lang/hinglish.ts. Proof: 1.5, hinglish.test.ts.
- [x] 2.5 apps/dashboard/src/crm/logic/whatsNew.ts (a waiting line; not one word about the plan that ran out) and deploy/panel/helpArticles.js (the article about work without internet). Proof: whatsNew.test.ts, helpArticles.test.mjs.

## 3. Check and land
- [x] 3.1 Card docs/changes/R-1363.json and row F634 in docs/OWNER-INBOX.md. Proof: card_check.py, 0 problems.
- [x] 3.2 A fresh code review with two questions: can the new read of the waiting list lose or change something in it? Can the page show a name or a sum to a signed-out person? Proof: review.md.
- [x] 3.3 Whole run on check/, then land/unsent-money. Proof: run ids in verify.md.
- [x] 3.4 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md; after the deploy the live look on the test gym. Proof: verify.md.

## Open from build
