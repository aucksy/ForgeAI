# Tasks: desk-lists-and-amounts

Read proposal.md, design.md and the four specs first. "D1" and "W1" are in design.md. Copy the words letter by letter. A question goes under "Open from build", and you stop. Paths are in apps/dashboard. Nothing heavy on the laptop; everything runs in GitHub Actions. Made-up people only.

## 0. Start

- [ ] 0.1 New worktree from the newest origin/main. Start only when BOTH are on main: desk-day-fixes (src/crm/logic/planLength.ts exists) and member-told-right (src/crm/logic/messageMarks.ts exists). Run the impact scan with the files of the proposal in the cloud job. A reader of a changed function that the impact map does not have: write it under "Open from build" and stop. Copy the plan to openspec/changes/desk-lists-and-amounts.

Part A (sections 1 and 2) is complete without part B (section B). When B is left out, leave out specs/visit-lists and every line that says "only with part B". A critic read part B again on 24 Dec 2026 (review 3).

## 1. Part A, rules (each test first, red, then the code)

- [x] 1.1 (written 24 Dec 2026, not run in the cloud yet) test/crm/planRequests.test.ts: the scenarios of plan-requests/spec.md except "days given by hand". Red before: after the plan (W1), and between two plans (W1b). Then src/crm/logic/planRequests.ts (D3, without `pause`; no other file). Old cases stay as they are; one that goes red because no plan covers its pause: write it under "Open from build" and stop.
- [x] 1.2 (written 24 Dec 2026, not run in the cloud yet) test/crm/assistant/planExecute.test.ts: `pickedPlan`, the four scenarios of "Another plan brings its own fee"; `checkDraft` with `UNREAD_AMOUNT` for each of the four tools: exactly one amount problem, W2. Red before: no such function. Then src/crm/assistant/plan.ts (D4, D5).
- [x] 1.3 (written 24 Dec 2026, not run in the cloud yet) test/crm/money.test.ts, `readTypedRupees`. 1,500: "Rs. 1500", "rs1500", "INR 1,500", "₹ 1,500/-", "1500/=", "1500 Rs", "1500rs", "1500 only", "1500/- only", "1500 rupees", "1.5k", "१५००". Also "1499.50", "1499,50", "1,00,000". Null: "", "1499.", "1500 cash", "-500", "Rs.", "1.2.3", "k", "1499 50", "500 500", "15 00", "15,00", "1,50", "1499,5", "99999k". Then src/crm/logic/money.ts. The old cases stay.
- [x] 1.4 (written 24 Dec 2026, not run in the cloud yet) test/crm/importMembers.test.ts, `parseImportMoney`: "1499,50" and "Rs. 1499,50" (red before); "1,500", "150,000", "1,00,000", "Rs. 1,500/-", "1.5k" as before. Then the one line in src/crm/logic/importMembers.ts.
- [x] 1.5 (written 24 Dec 2026, not run in the cloud yet) test/crm/messageTemplates.test.ts: the scenarios of "Ready offers never multiply a price", English and Hindi, ₹ and %. Red before: 1499.00, 10.0 and "10%" (null today in `slotWords`). Then src/crm/logic/messageTemplates.ts.
- [x] 1.6 (written 24 Dec 2026, not run in the cloud yet) test/crm/launchFixes.test.ts: the scenarios of desk-messages/spec.md; and a 4-month member with a 6-month and an 8-month plan on sale is offered the same plan as before. The old line "over paying month by month" (:90) stays green unchanged. Red before: the 3-month plan. Then src/crm/logic/renewOffer.ts and src/crm/logic/whatsapp.ts (D6). When item 4 of desk-day-fixes is on main, a plan that is switched off still gets no price and no offer.
- [x] 1.7 (written 24 Dec 2026, not run in the cloud yet) New test/crm/oneRupeeReader.test.ts reads the source. In src/crm/assistant/ui/Cards.tsx: the boxes "Paid now" and "Amount" (two times) are `RupeeBox`, and the names `toPaise` and `replace(/[^\d.]/g` are not in the file. In src/crm/shop/MessagesSection.tsx: the text from `case 'amount':` to `case 'days':` holds no `replace(/\D/g`. "Extra days", 'days' and 'number' keep their digits-only code. Red before: both files.

## 2. Part A, screens

- [x] 2.1 (written 24 Dec 2026, not run in the cloud yet) src/crm/assistant/ui/Cards.tsx (`RupeeBox`, `pickPlan`, `Checks` with `typing`, "Done changing", `money`, `paid`). Proof: 3.1.
- [x] 2.2 (written 24 Dec 2026, not run in the cloud yet) src/crm/shop/MessagesSection.tsx (the two boxes and their error line). Proof: 3.2.
- [x] 2.3 (written 24 Dec 2026, not run in the cloud yet) src/crm/lang/hinglish.ts (W2), src/crm/logic/whatsNew.ts (ADMIN_NEWS_PENDING: news lines 2 and 3), deploy/panel/helpArticles.js (the sentence at :26), docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md (items 4 and 5). Only with part B: news line 1, the sentence at :182, item 2. Run the member-words skill over all words. Proof: the hinglish, whatsNew and helpArticles tests.

## B. Part B, freeze and new plan (items 1 and 2)

- [x] B.1 (written 24 Dec 2026, not run in the cloud yet) test/crm/local.test.ts: `freezes` after a freeze, "was ill", a gift, a reward, two freezes, 11 freezes (10 kept), a training pack, a pause with its own days, the same mark twice; an old single freeze and then a new freeze, or a gift (it moves into the list); a newer `extraDaysAt` from an old tab; `markPauseByHand` with a pause (the hand row is replaced) and without. Red before: no such field. Then src/crm/types.ts, logic/membership.ts (`freezesOf`), data/local.ts, data/adapter.ts, data/cloud.ts, store.tsx; `pause` in logic/planRequests.ts and ui/PlanRequestsCard.tsx:215 and :278. A training pack also gets `freezes`. `freezesOf`: an old freeze with a challenge line after it. planRequests.test.ts:92 ("picks the gym plan ending last") uses `toEqual`: add `pause` there and change nothing else.
- [x] B.2 (written 24 Dec 2026, not run in the cloud yet) New test/crm/freezeDays.test.ts: every scenario of visit-lists/spec.md through `atRiskList`, `audienceMembers({ type: 'away' })` and `patternSummary`, with Asha read on EACH day from the freeze to 12 days after it; the 16 rows of "Examples" in design.md, each read on the day before and on the day it is listed; the state table; `start` null; the old form with `extraDaysAt` only, also with a workout-offer line after it; a past day in `stoppedComingOn`. Red before: the two reported cases. Then src/crm/logic/attendance.ts (D1). An old case in attendance.test.ts that changes its band: write it under "Open from build" and stop.
- [x] B.3 (written 24 Dec 2026, not run in the cloud yet) test/crm/assistant/awayIdea.test.ts: the scenarios of "A new plan after a gap" and the examples 1, 5 and 14. The old calls of `awayDays` get the member's visit days as fourth argument; what they expect does not change. Red before: renewed after a gap. Then src/crm/assistant/answer.ts and suggestions.ts (D2).
- [x] B.4 (written 24 Dec 2026, not run in the cloud yet) src/crm/ui/screens/MemberDetail.tsx:602. Proof: 3.4.

## 3. Browser tests (new e2e/desk-lists-and-amounts.spec.mjs, pretend server, phone 360 px and computer, light and dark, with pictures)

New data-testid: none. Find boxes by their label.
- [x] 3.1 (written 24 Dec 2026, not run in the cloud yet) Assistant, as owner: a new member with Gold, change to Silver, save: the sent record has joining fee 0. "Paid now": type 1499.50 key by key; paste "Rs. 1500"; type "1500 cash": blocked, the line one time after leaving, the text still there after "Done changing" and "Change something". The same for a payment and an expense.
- [x] 3.2 (written 24 Dec 2026, not run in the cloud yet) Messages, as owner: the offer "Longer plan saves money" with 1499.00; "Student offer"; a festival discount of 10.0, "10%" and 10.5.
- [x] 3.3 (written 24 Dec 2026, not run in the cloud yet) Requests on Today: as owner, a pause after the plan's end: the line, no save sent, Decline works. As front desk: Decline only.
- [x] 3.4 (written 24 Dec 2026, not run in the cloud yet) Only with part B: Asha on a freeze: the card on Today, the Visits tab, the menu number, the Messages group, her page.

Red before: each reported case.

## 4. Old tests that call the changed functions

Read each one; the push guard asks for "Old tests read:" in the commit text.
- Only with part B: `attendanceProfile`, `atRiskList`, `riskBandFor`: test/crm/attendance, ownerNumbers, passMembers, deskMoneyTrue, demo, audience. attendance.test.ts builds profiles by hand: add the three new fields there (`awayDaysN` equal to `daysSinceVisit ?? tenureDays`, `onFreeze: false`, `freezeDaysInWindowN: 0`) and change nothing that it expects.
- Only with part B: `awayDays`: test/crm/assistant/awayIdea, answer; `extendMembership`, `markPauseByHand`: local, planRequests, receiptDoc, referrals, requestDoneByHand, undoImport, assistant/planExecute.
- `planFreeze`, `doneByHand`, `staffPause`: planRequests, requestDoneByHand. `checkDraft`: assistant/planExecute, planWriter, messageDay. `slotWords`: messageTemplates, workoutOffer. `longerPlanOffer`, `renewLines`: launchFixes, whatsapp.
- `parseImportMoney` (no old test names it; they reach it through the import): importMembers, auditC7Import, aiImport.
- Search again for each function name in test and e2e before the push; a file that is not named here is added to the commit text.

## 5. Proof and landing

- [ ] 5.1 docs/system-map: the rows of Visits (only with part B), the assistant, Messages & offers and plan requests.
- [ ] 5.2 Push to build/desk-lists-and-amounts and read the result. Still-works browser files: today-fit-uat, assistant-uat, messages, offers, request-done-by-hand, desk-day-fixes, member-told-right, r608-uat, money, import.
- [ ] 5.3 UAT of the Full lane: edit and undo (only with part B: cancel the plan with the freeze), offline, 500 members and long names, a Monday and the 1st of a month, midnight in India.
- [ ] 5.4 A fresh reviewer reads the code; a fresh-eyes review reads the pictures; repair each real find.
- [ ] 5.5 Push to land/desk-lists-and-amounts and read the result.
- [ ] 5.6 After the owner's yes for the panel deploy: move the news up, deploy, read the live page (address, date, new words). In our test gym: a "Rs. 1500" paste in the assistant without saving. Only with part B: a test member with a freeze.
- [ ] 5.7 A fresh agent writes verify.md, one row for each scenario with its exact title, the proof and PASS. Then archive. Add the gap rows to D:/Brain/Dev-Framework/gap-register.md.

## Open from build

Written on 24 Dec 2026, tasks 1.1, 1.3, 1.4, 1.5, 1.6 (folder wt-admin-callme):
1. test/crm/messageTemplates.test.ts had one old line that said a price of 12.5 is no amount (null). D5 reads paise in a ready offer, so the line now expects "₹12.50". No other old expectation was changed.
2. A discount in %: D5 refuses "₹", "rs", "inr" and "k". The words "10 rupees", "10 only" and "10/-" are not in that list, so with % they are read as 10%. Built as D5 says. Question: refuse these too?
3. Item 4 of desk-day-fixes (a plan that is switched off gets no price and no offer) is not in this folder: `renewPlanOf` does not look at `active`. So there is no test for it here. Whoever builds it adds that test.
4. shop/MessagesSection.tsx still removes all but digits before `slotWords` sees the text. So 1499.00 still goes out as ₹1,49,900 until task 2.2 is built. Tasks 1.5 and 2.2 must go live together.
5. `LongerPlanOffer.savingP` can be null now, and `fromMonths` is new. Only logic/whatsapp.ts reads them.

Written on 24 Dec 2026, tasks 1.2, 1.7, 2.1, 2.2, 2.3, 3.1 to 3.3:
6. Point 2 above is answered: with %, "10 rupees", "10 only", "10/-" and "10/=" are refused too (messageTemplates.ts).
7. Task 2.3, the help sentence of today-page: that article has 118 of its 120 words, so the sentence is its own short article, 'pause-on-a-day-with-no-plan', title "A pause on a day with no plan", hidden with 'off: R-1201, ...' until the deploy.
8. The help article of R-1200 ('alerts-on-shared-computer') says tap Turn off on this device without the double quotes, because a new quoted name makes the HQ instruction text longer.
9. OPEN: that HQ text is over its limit in this folder already, 9,066 letters of 9,000 (deploy/hq/english.test.mjs is red), before any word of R-1200 or R-1201, which are hidden. New since main: the title "See who already messaged a member on WhatsApp", "Gym closed", "Strength score", "How is this worked out?". At the deploy the two hidden articles add about 60 letters more.
10. Cards.tsx: a press on "Done changing" or "Cancel" while the money box is open does not take the focus out of the box first (onMouseDown). Without it the W2 line comes in above, the button moves, and the first tap is lost. Test: moneyBox in e2e/desk-lists-and-amounts.spec.mjs.
11. A new member with no plan and an amount that cannot be read: W2 shows as well (the plan did not say). Emptying "Paid now" takes it away.

Written on 24 Dec 2026, part B (branch freeze-days; nothing has run in the cloud yet):
12. D1 step 3: after a second freeze by hand moved on (R2), the look back for "the day he came back" uses the moved `to`, so it reaches further back than the days given. Built word for word.
13. A member who never came before, gets a freeze by hand, then comes two times and stops: there is no earlier visit day, so visits do not end the freeze (R1). He is listed only after the days.
14. attendance.test.ts builds no full profile by hand (only `medianGapDays`), so the three new fields are not added there and the file is unchanged.
15. The help sentence is its own hidden article, 'member-on-a-freeze': check-in-at-the-desk has all of its 120 words. It names the "Losing the habit" list, because it stands alone. At the deploy it adds one more title to the HQ text of point 9.
16. The empty list still says "Everybody is training" when the only member who stays away is on a freeze (Today and Visits). Not in the plan; not changed. REPAIRED 24 Dec 2026 after the code review: Today and Visits say "Nobody is losing the habit" and the numbers page "Nobody has stopped coming"; the line under it says "... is coming as usual, or is on a freeze."
17. Fresh code review of 24 Dec 2026 (19:20): no MUST. Repaired with tests: a desk with a slow clock does not bring a replaced freeze back; "1499,5" in an Excel import; "10²" and "15₹00" cannot be read; the away list works out each member once; the menu number check in the browser file reads the whole number. Accepted by name: a first-time visitor who gets a freeze by hand is listed later than he could be (the spec says so); "99,50" in an Excel import stays as before.
17. W6 in Hinglish stands only in the table: the labels on the member's page are English today.
