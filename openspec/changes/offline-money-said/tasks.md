# Tasks: money that is not saved is said where the desk looks

Read proposal.md, design.md and the spec first. Copy each word of the table "Words" letter by letter. Nothing heavy on the laptop. One builder.

## 1. Data
- [ ] 1.1 Test first: apps/dashboard/test/crm/offlineMoneySaid.test.ts, with the helpers of offlineReview.test.ts (lines 325-350): each scenario of the second requirement; `heldMoney` for a refused payment, a refused sale with money, and money behind a refused new member. Proof: red for the 31-day case, the removal and the guard, then green.
- [ ] 1.2 src/crm/data/cloud.ts: D3, D4, D5. src/crm/data/outbox.ts: a pure `heldMoneyOf(items)`. Proof: 1.1 and the three offline tests of today.

## 2. Screens
- [ ] 2.1 src/crm/ui/offlineContext.ts, src/crm/store.tsx (D1); src/crm/ui/offline.tsx `HeldMoneyLine` and the question (D2, D4). Proof: 1.1 and 2.3.
- [ ] 2.2 screens/MemberDetail.tsx, screens/Money.tsx, screens/Today.tsx, ui/FeeDueCard.tsx, forms/CollectPaymentSheet.tsx: the line as D2. A source test in offlineMoneySaid.test.ts: each file under src/crm/ui that reads `outstandingP` or `unpaidP` for a member has `HeldMoneyLine` or stands in a list with a reason. Proof: that test.
- [ ] 2.3 e2e/offline-money-said.spec.mjs, phone 390x844 and computer 1280x900, light and dark, in the style of e2e/offline3.spec.mjs: take ₹2,000 offline, the server refuses, look at the four places, remove it. Pictures. Proof: CI and the pictures.

## 3. Words and records
- [ ] 3.1 src/crm/logic/whatsNew.ts, deploy/panel/helpArticles.js. Proof: test/crm/whatsNew.test.ts, deploy/panel/helpArticles.test.mjs.
- [ ] 3.2 docs/system-map: the offline desk rows. Proof: the diff.

## 4. Check and go live
- [ ] 4.1 Fresh code review, pictures read, land/ branch, CI green.
- [ ] 4.2 One line in READY-FOR-MY-YES.md for the panel deploy (together with request-done-by-hand). Proof: the line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md, and after his yes the picture of the live line.

## Open from build

(nothing yet)
