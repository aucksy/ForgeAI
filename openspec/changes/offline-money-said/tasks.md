# Tasks: money that is not saved is said where the desk looks

Read proposal.md, design.md and the spec first. Copy each word of the table "Words" letter by letter. Nothing heavy on the laptop. One builder.

## 1. Data
- [x] 1.1 Test first: apps/dashboard/test/crm/offlineMoneySaid.test.ts, with the helpers of offlineReview.test.ts (lines 325-350): each scenario of the second requirement; `stuckIds` and `heldMoneyOf` for a refused payment, a refused sale with and without money, and money behind a refused new member (its name comes from the item); totals; the counts for sign out and branches; the words of "Clear offline copy"; the guard with an old copy (the second read finds the member: it is sent); `refresh()` returns true when an item was held. Proof: red on today's code, then green.
- [x] 1.2 src/crm/data/outbox.ts: `stuckIds`, `heldMoneyOf`, D1, the words of D4. src/crm/data/cloud.ts: D3, D4, D5, D6. Proof: 1.1, and offlineReview, offlineDesk, offlinePayments and removeTestMember tests with no change to them.

## 2. Screens
- [ ] 2.1 src/crm/ui/offlineContext.ts, src/crm/store.tsx (D1); src/crm/auth/PeopleScreen.tsx and src/crm/branches/BranchSwitch.tsx read the new counts; src/crm/ui/offline.tsx: `HeldMoneyLine`, `HeldMoneyMark`, the bar's line, the question, no "Save as cancelled receipt" when `memberMissing`. The role comes from `useCan`, as the bar does today. Proof: 1.1 and 2.3.
- [ ] 2.2 The seven places of D2. A source test in offlineMoneySaid.test.ts holds the list of D2: file, component, how many times; and the files with a reason. A file under src/crm/ui that reads `outstandingP` or `unpaidP`, or calls a fee message of logic/whatsapp.ts, and is not in the list fails. Proof: that test, red first.
- [ ] 2.3 e2e/offline-money-said.spec.mjs, phone 390x844 and computer 1280x900, light and dark, in the style of e2e/offline3.spec.mjs (it has no refused case: add one with the fake server's refusal): take ₹2,000 offline, refuse it as too old, look at the seven places as staff and as owner; a refused renewal; a refused new member with money, "Sign out" works; remove it; "Clear offline copy". Pictures. Proof: CI and the pictures.

## 3. Words and records
- [ ] 3.1 src/crm/logic/whatsNew.ts, deploy/panel/helpArticles.js. Proof: test/crm/whatsNew.test.ts, deploy/panel/helpArticles.test.mjs.
- [ ] 3.2 docs/system-map: the offline desk rows. Proof: the diff.
- [ ] 3.3 One read of the live database, numbers only and no member rows: how many live plans have a member id that is not on their gym's list. More than 0: tell the main manager. Proof: the number with its time in verify.md.

## 4. Check and go live
- [ ] 4.1 Fresh code review, pictures read, land/ branch, CI green.
- [ ] 4.2 One line in READY-FOR-MY-YES.md for the panel deploy (together with request-done-by-hand). Proof: the line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md, and after his yes the picture of the live line.

## Open from build

(nothing yet)
