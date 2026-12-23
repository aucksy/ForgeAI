# Tasks: the desk reads the true money

Read proposal.md, design.md and specs/desk-money/spec.md first. "D1" is a decision in design.md. Copy every word of the table "Words" letter by letter.
Start from branch notes/offline-money, which holds request-done-by-hand and offline-money-said. F484 is not in it: section 4a names what changes when F484 joins, and that comes before land/. Line numbers are of aa2848692: search the named function. design.md, first lines, names the places where they move.
Nothing heavy on the laptop: tests and builds run in GitHub Actions. Made-up people only. One builder. All paths are in apps/dashboard unless another folder is named; `src/crm/` is written in full.

## 1. Rules (tests first)

- [ ] 1.1 Test first: new test/crm/deskMoneyTrue.test.ts, with the helpers of test/crm/membership.test.ts. Cases: `owedSince`, `isBooked`, `dueNowForMember`, `bookedP`, `bookedForMember` (started; starts today; booked; pay-by day yesterday, today, tomorrow; a bad pay-by day; part paid; cancelled; PT pack; both kinds); `receiptDueP` (this plan started, booked, part paid, cancelled, null; with another plan due, booked, both) and through it `receiptMessage`: with ₹1,500 booked on another plan there is no "Other dues" and no ₹1,500 in the UPI lines, and with ₹800 due on another plan both are there; `duesLedger` ages and groups for them; `duesLines` for each pick with a due, a booked and a mixed person (₹1,000 due, ₹1,500 booked: 1,000 with 1,500 under it; in the booked pick 1,500), where the sum of the booked pick equals the "upcoming" amount of `agingTotals`; `owedListOn` and the Today sum are equal; `nextBookedStart` and `renewsOn` (gap of 1, 8 and 200 days; cancelled; PT pack; pass member; in the gap); `renewalsDue` (Riya; the October case); `endingSoon` at 0, 7 and 8 days against `weekNumbers`, `branchSummary` and `acrossBranches`; `atRiskList` with a booked renewal; `messageKindsFor` and `buildMessage('fees')` in English and Hindi with a due and a booked part, and the amount in the UPI link; `cameInWithProblem`; `savedPaymentWords`; `appReach` (null list = maybe; no number, no match, number not proven (`phone` null), shared number with no `rosterId`, archived = no; match, other first name, shared number with `rosterId`, archived twin = yes).
  A source test in the same file: under src/crm the word `outstandingP` stands only in logic/membership.ts, logic/collections.ts (the call of `bookedP`), types.ts, ui/forms/CollectPaymentSheet.tsx, ui/screens/MemberDetail.tsx ("Collect payment" button) and assistant/answer.ts ("Record a payment"), and no file except membership.ts has `outstandingP -`; Today.tsx gets its booked money only from `bookedP(v)`; and no file except audience.ts, homeTiles.ts and membership.ts compares `daysRemaining` with 6 or 7 (two written exceptions: MemberDetail.tsx:573, a colour, and demo/showcase.ts, which makes the sample gym).
  In test/crm/offlineMoneySaid.test.ts (from offline-money-said) add `dueNowP`, `otherDueP` and `receiptDueP` to the words of `ASKS`. The reasons of Attendance.tsx and Receipt.tsx stay as they are: both files still match.
  Proof: red in CI on a lab/desk-money-true branch before 1.2 (`gh workflow run ci.yml`).
- [ ] 1.2 src/crm/logic/membership.ts, src/crm/types.ts: D1 and D5. src/crm/logic/collections.ts: D2, the label, and the pure part of D4 (`dueNowP`, `bookedP`, `duesLines`). src/crm/logic/ownerNumbers.ts: D2 and D5. Serves requirements 2 and 5. Proof: 1.1; test/crm/collections.test.ts, ownerNumbers.test.ts, branches.test.ts, passMembers.test.ts, machines/entryMachineAdmin.test.ts.
  test/crm/membership.test.ts, "still reports expiring when the renewal leaves a gap": change the name to "a booked renewal after a gap counts as renewed (owner, R-852 Q3, 2 Dec 2026)" and expect state 'active', renewsOn '2026-09-01', coversUntil '2026-07-30'.
  test/crm/ownerNumbers.test.ts:182, "a plan written down before it starts is owed from the day it was written down": the name becomes "a plan written down before it starts is owed from its first day (owner, R-852 Q2, 2 Dec 2026)", and it expects 0 on 2026-10-27, 0 on 2026-11-04 and 100_000 on 2026-11-05. The comment of `owedFrom` in ownerNumbers.ts says it too. test/crm/r692.test.ts stays as it is and stays green. In the hand-made views of homeTiles, launchFixes, membership and whatsapp tests (and any other that the type check in CI names) add `dueNowP` (the same number as `outstandingP`) and `renewsOn: null`.
- [ ] 1.3 src/crm/logic/audience.ts, homeTiles.ts, attendance.ts, cameInToday.ts, weekSummary.ts, whatsapp.ts, src/crm/branches/logic.ts: D3, D5, D6 and the words of the Monday summary. Proof: 1.1; test/crm/attendance.test.ts, audience.test.ts, homeTiles.test.ts, launchFixes.test.ts, whatsapp.test.ts.
- [ ] 1.4 src/crm/logic/payments.ts `savedPaymentWords` (D8); new src/crm/logic/appReach.ts (D9). Proof: 1.1.

## 2. Screens

- [ ] 2.1 src/crm/ui/screens/Today.tsx (tile with `bookedP`, "Money to collect" with "Nothing to collect now" when the list is empty and any of `allMemberViews` has `bookedP(v)` > 0, MessageNudges), Members.tsx (count, filter, row, card, the "Renewed" words), Attendance.tsx, src/crm/ui/OwnerNumbers.tsx ("Owed since"), src/crm/demo/showcase.ts:280. Proof: 1.1 and 3.1.
- [ ] 2.2 src/crm/ui/screens/MemberDetail.tsx: the "Dues" tile with `bookedP`, `stillDueP` of SavedScreen and JoinedNote and, in src/crm/ui/screens/Receipt.tsx, `stillDueP` inside `waHref` (D3, `receiptDueP`), the plan line, `savedPaymentWords`; the "Days left" tile has no amber colour when `renewsOn` is set. Proof: 3.1; e2e/money.spec.mjs; test/crm/f455ReceiptPlan.test.ts, not changed.
- [ ] 2.3 src/crm/ui/screens/Money.tsx: D4 (with `ageLabel` and `dueForWords`) and `onCollected={(p) => onToast(savedPaymentWords(p))}`. Proof: 3.1.
- [ ] 2.4 src/crm/ui/forms/SellMembershipSheet.tsx: D7; test ids `sale-this-plan`, `sale-other-due` and `sale-other-booked`. Do not edit MemberFormSheet.tsx. Proof: 3.1; test/crm/r978Parity.test.ts.
- [ ] 2.5 src/crm/pay/CollectOnline.tsx (D10) and new src/crm/pay/SendToApp.tsx (D9, `appReach(p.memberId, memberViews, members)`; `memberId` missing: 'maybe'); test ids `send-to-app` and `send-to-app-why`. The member comes from the records by `memberId`. Proof: 3.1; test/crm/pay.test.ts; e2e/pay-uat.spec.mjs.
- [ ] 2.6 src/crm/assistant/answer.ts and suggestions.ts: D3, D5, D6 and the words. Proof: test/crm/assistant tests; one new case each for "who owes", one member with booked money, one renewed member. docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md gets one line about it in the same commit.
- [ ] 2.7 src/crm/lang/hinglish.ts: the new lines in, the three old lines out. Proof: test/crm/hinglish.test.ts.

## 3. Tests in the browser

- [ ] 3.1 New e2e/desk-money-true.spec.mjs, phone 390x844 and computer 1280x900, light and dark, English and one pass in Hinglish, with Meena, Arjun, Riya and Dev (₹1,000 due and ₹1,500 booked): Today and Dues say the same number; Dev's row on Dues says ₹1,000 with "Booked, not started: ₹1,500" under it and "Has dues" says ₹1,000; the filter "Booked, not started" lists Arjun and Dev, one tile has that name, and it is the sum of their rows; Today with only Arjun says "Nothing to collect now"; the WhatsApp text of a receipt of Dev's started plan has no "Other dues" and no ₹1,500; "Has dues"; the member's page of all three; Renew of Meena, paid in full and part paid, and "Check and save"; Renew of Dev with both rows; a payment on Dues online and with no internet (as e2e/offline3.spec.mjs does it); "Collect payment" as staff and as owner with no UPI ID; "Send to their app" for 'no' (count the calls: no request goes out), 'yes' and list not read; All branches and the Monday summary against Today with a plan that ends in exactly 7 days. A picture of each. Proof: CI and the pictures.
- [ ] 3.2 Old browser tests that name changed words, in the same commit: exact "Payment saved." in e2e/collections.spec.mjs:130, desk2.spec.mjs:80, dues.spec.mjs:92 and r893-g6.spec.mjs:79 becomes the full line with that test's receipt number; the tile "Not started yet" in dues.spec.mjs:71 and r450-uat.spec.mjs:247 becomes "Booked, not started"; "Plans ending this week:" in launch-uat.spec.mjs:94 becomes "Plans ending in the next 7 days:"; the button name in messages.spec.mjs:81 becomes `/^Remind them: \d+ plans? ends? in the next 7 days$/` (line 88, "Plans ending within 7 days", stays). Checked and not changed: r450-uat.spec.mjs:251 and 275 (the exact line under the filters stays), owner-sell, money, import, numbers and pass (their unpaid plans have started), f455 (one plan), test/crm/assistant/todayApiVoice.test.ts:74 (a command, not a label). No other expectation changes: a number that turns red is written under "Open from build". Proof: CI.

## 4. Check

- [ ] 4.1 Run the impact scan again on the changed files. Fresh code review (Full lane) with every real find fixed. land/ branch, CI green. Proof: the run id.
- [ ] 4.2 Still works: the runs of the tests in the design's impact map, each named with its result in verify.md. Proof: the run id.

## 4a. After F484 joins (receipt-link-on-whatsapp; before land/)

- [ ] 4a.1 Merge F484 in. In src/crm/ui/screens/Receipt.tsx `receiptDueP` goes into `send` in place of `waHref`. Proof: test/crm/f484ReceiptLink.test.ts, not changed.
- [ ] 4a.2 test/crm/deskMoneyTrue.test.ts: the `receiptDueP` cases of 1.1 also through `receiptLinkMessage` (booked money on another plan gives no "Other dues"). Proof: the file, green in CI.
- [ ] 4a.3 The browser tests f484-receipt-link and f484-receipt-page run and stay as they are (one plan each). Proof: the run id.
- [ ] 4a.4 Task 5.2 (the six help edits) is done now, not before: its old words are the words after F484.

## 5. Words, records and going live

- [ ] 5.1 src/crm/logic/whatsNew.ts: the entry `pending-desk-money-true` in ADMIN_NEWS_PENDING with the four lines of the design; it moves to ADMIN_NEWS in the deploy commit. Proof: test/crm/whatsNew.test.ts.
- [ ] 5.2 deploy/panel/helpArticles.js: the six edits of the help table in the design, old words out and new words in, in one commit. Proof: deploy/panel/helpArticles.test.mjs (under 45,000) and deploy/hq/english.test.mjs (admin list under 9,000).
- [ ] 5.3 docs/system-map: the rows F-panel-107, F-panel-619, F-panel-707, F-panel-713, F-panel-735, F-panel-1107, F-panel-1110, F-panel-1112 and F-panel-1113 say how it works now. docs/changes/R-852.json: which of its picks are built and which stay. Proof: the diff.
- [ ] 5.4 Picture review: a fresh-eyes review of all pictures of 3.1; every real find fixed. A fresh agent runs openspec-verify-change and writes verify.md, one row for each scenario. Proof: verify.md.
- [ ] 5.5 One yes line for the panel deploy in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md: "Put the money-at-the-desk fixes live in the gym panel. 'Fees due' can go down that day, because plans that have not started leave it." After his yes: deploy, then the live proof on Crispy Curves with made-up test members, with date and time. Proof: the line, and the live pictures in verify.md.

## Open from build

(nothing yet)
