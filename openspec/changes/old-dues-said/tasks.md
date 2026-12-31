# Tasks: old-dues-said (R-1203)

A tick in sections 1 and 2 means "written". Nothing has run yet (24 Dec 2026).

Nothing heavy on the laptop. Paths under apps/dashboard.

## 1. Tests first
- [x] 1.1 test/crm/oldDuesSaid.test.ts: `oldDuesOf` for each state, the words in both languages, `renewOldDues`, the assistant's row
- [x] 1.2 test/crm/renewPay.test.ts: each of the four texts with 0 and with ₹1,000
- [x] 1.3 e2e/desk-request-parts.spec.mjs: Meena waiting and approved, two old plans, declined, and Asha with no old plan; phone 360x800 and computer 1280x800, dark, pictures
- [x] 1.4 e2e/desk-money-true.spec.mjs: the label names the plan (Dev, Meena, Hinglish)

## 2. Code
- [x] 2.1 logic/membership.ts, logic/oldDueWords.ts, logic/renewPay.ts, ui/PlanRequestsCard.tsx
- [x] 2.2 assistant/ui/Cards.tsx and docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md
- [x] 2.3 ui/forms/SellMembershipSheet.tsx
- [x] 2.4 lang/hinglish.ts; the news line in ADMIN_NEWS_PENDING and test/crm/whatsNew.test.ts
- [x] 2.5 docs/system-map/features.json: F-panel-508, F-panel-707, F-panel-903
- [x] 2.6 Help articles read: no sentence is untrue, so none is changed

## 3. Proof
- [ ] 3.1 One cloud run; its id here. Again: renewPay, saveOnline, requestDoneByHand, deskMoneyTrue, hinglish, pluralGuard, whatsNew; e2e desk-request-parts, desk-money-true, desk-money-parts, r950-renewpay-uat, request-done-by-hand
- [ ] 3.2 A fresh reader reads the new words; a fresh critic reads the plan
- [ ] 3.3 A fresh helper reads the pictures
- [ ] 3.4 STOP: the panel deploy needs his yes. Move the news line to ADMIN_NEWS in that commit
- [ ] 3.5 A fresh agent runs openspec-verify-change, then archive

## 4. After the fresh review (24 Dec 2026, review.md: no MUST)
- [x] 4.1 S1, S2, S3: no sentence tells the desk to give money back while old money is owed (renewPay.ts, SaveOnlinePayment.tsx, Hinglish)
- [x] 4.2 SMALL 1, 2, 4, 5: a plan sold by hand for the request is no old plan; "paid in full" only when the price is known; "(not part of this payment)"; a long plan name wraps
- [ ] 4.3 SMALL 6: no browser test opens the assistant's renew card with old money. Only the unit test holds the row; nobody has seen it on a screen
- [ ] 4.4 SMALL 7: run also test/crm/assistant/screenWords, test/crm/oneRupeeReader and e2e desk-lists-and-amounts

## Open from build
- "Give the money back and tap Done" for a request that was taken back or declined stays as it is: that money has no plan of its own. Say the old money there too?
- A payment that the payment company gave back still reads "Paid online" (older than this change): its own tracker row.
