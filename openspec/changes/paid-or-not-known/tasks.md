# Tasks: paid-or-not-known (round 3)

Read design.md first; all words stand there. Nothing heavy on the laptop. Not clear: write it under "## Open from build" and stop. Paths are under apps/dashboard/ unless named.

## 1. Rules (tests first, each red before the change)
- [x] 1.1 test/crm/joinPay.test.ts: `joinMoneyKnown` for held, off, no key, checking, read, failed after a good reading; `enquiryPayLine` with 'checking' and 'unknown'. The case at line 234 ("no payments read" = "Pays at the desk") gets its new rule; the list of words at 253 gets the new kinds.
- [x] 1.2 test/crm/joinPay.test.ts and test/crm/joinMoneyStep.test.ts: `nextStep` for paid, says, open, expired, failed, test mode, nothing, unsure, two payments of one person (one closed, one paid).
- [x] 1.3 src/crm/logic/joinPay.ts and gympage/pagesOpen.ts (`useJoinPayHeld`, with its own test beside the tests of useJoinPayOn). Proof: 1.1, 1.2.
- [x] 1.4 deploy/panel/pay.js, D6, with its own test file deploy/panel/payNoAnswer.test.mjs: no answer (joinList, cancel), asked again within 5 seconds, a link in test mode, a company that is gone, and still works: an answer that says open or paid. Proof: `node --test`.
- [x] 1.5 D7: `approveQuestion` gives 'more' (test/crm/joinPay.test.ts); src/crm/pay/PaymentsScreen.tsx has W11 for a connected company.

## 2. Screens
- [x] 2.1 src/crm/pay/joinMoneyStep.ts (test/crm/joinMoneyStep.test.ts), src/crm/pay/useJoinMoneyCheck.tsx and src/crm/ui/JoinMoneySheet.tsx (D3 to D5).
- [x] 2.2 src/crm/ui/JoinedOnlineCard.tsx (D2, D3, D5). Proof: e2e/paid-or-not-known.spec.mjs (3.1) and test/crm/renewLooks.test.ts.
- [x] 2.3 src/crm/ui/screens/Enquiries.tsx (D2, D3, D5, Decline). Proof: e2e/paid-or-not-known.spec.mjs (3.1) and test/crm/requestBudget.test.ts.
- [x] 2.4 src/crm/ui/forms/MemberSheet.tsx: `unchecked` (D4). Proof: e2e/paid-or-not-known.spec.mjs, test "the payment company is silent".
- [x] 2.5 src/crm/lang/hinglish.ts: all new words. Proof: test/crm/hinglish.test.ts.

## 3. Browser tests
- [x] 3.1 New e2e/paid-or-not-known.spec.mjs, 360 x 780 and 1280 x 800, with `payServer` of e2e/joinpay-uat.spec.mjs (line 346) plus a switch "down", and `workerSwitches`: every scenario of the spec, by its title. Pictures: the line on both pages, S1, S2, S3, S1 after a failed "Check again", Hinglish.
- [x] 3.2 Read, and repair only when the rule changed: e2e/joinpay-uat.spec.mjs:623 and 711, test/crm/renewLooks.test.ts:117, test/crm/openRequest.test.ts:334, test/crm/requestBudget.test.ts:106. Run again unchanged: e2e/today-rows-end, selfjoin-uat, r978-uat, jointrial-uat. Done 28 Dec 2026: green in run 52165525448 (joinpay-uat, today-rows-end, unit tests) and run 52160482649 (selfjoin-uat, r978-uat, jointrial-uat).
- [x] 3.3 e2e/paid-or-not-known.spec.mjs alone on check/try/, before a whole run. Proof: the run number here, green, and its pictures `paid-known-*.png` read. Done 28 Dec 2026: run 52165525448, 45 of 45 browser tests and 4,772 of 4,772 unit tests green; the 26 pictures were read.

## 4. News, help, landing
- [x] 4.1 src/crm/logic/whatsNew.ts, pending list: "Joined online: before you make someone a member, the panel now checks if they already paid online." It goes to the news on the day that online payments go on. Proof: test/crm/whatsNew.test.ts (the exact list of waiting lines).
- [x] 4.2 deploy/panel/helpArticles.js: one line in the article join-pay-online-admin (shown only while JOIN_PAY is live); the limits stay. Proof: deploy/panel/help.test.mjs.
- [x] 4.3 docs/changes/R-1360.json (G4 to G6) and openspec/changes/paid-or-not-known/verify.md: whole run, pictures read with impeccable and ui-ux-pro-max, a fresh reader of the code (money), card G3 to G6, READY line. Proof: the run number and the pictures `paid-known-*.png` in verify.md. Done: run 52248669621, green (28 Dec 2026).
- [ ] 4.4 openspec/changes/paid-or-not-known/verify.md, after the deploy: a dated live look at Today and Enquiries of Crispy Curves (both open, no new words while payments at joining are held). Proof: a picture of each page with its date.

## Open from build
