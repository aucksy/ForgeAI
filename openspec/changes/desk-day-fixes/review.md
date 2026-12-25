# Review of desk-day-fixes
## Critic round 1 (goldfish-critic, 24 Dec 2026, 13:48 IST): NOT READY, 4 A, 8 B, 4 C (all by reading, nothing run)
A1 The Dues page has no search box: it is Collections (Money.tsx:222, 376). Write Collections in proposal, D9, impact map, spec, tasks 1.7 and 3.4.
A2 "New plans from this file" can miss plans: repeat rows (local.ts:579-714) and rows of other branches (ImportMembers.tsx:258-268). Use importPreview.ts:38-45 (real import on a copy, per branch); name the branch when there are several.
A3 Archived member who buys on a weak line: STUCK_WORDS (cloud.ts:1218-1225, 1295), no restore, no words; offline too. A lasting line on the member's page: "{name} is archived but has a plan. When the internet is on, tap “Restore member”." Keep W10 for the Today card. Add a "no answer" scenario. The state "Server lost: same request id again" is wrong for money.
A4 Six old browser tests close a typed form: owner-sell:59, money:173, offline-money-said:475, r978-uat:335, request-done-by-hand:574 (reply(true) before it), storage:68. Name them in 3.5; add storage to 4.2.
B1 "Gold,3 Months" gives null: refuse a comma or dot only after a digit. "Plan 2 - 6 Monthly" becomes 1 month.
B2 "24x7 Monthly", "24/7 Monthly" = 7 months; "12+3 Months" = 3 months. Repair and add to the table.
B3 "Full ₹1,500" and the UPI QR count as typing (SellMembershipSheet.tsx:626, 706-710): flag only in the box's own onChange.
B4 W13 and W14 untrue when WhatsApp is on ("Forgot your PIN?" works without an owner): pass whatsAppOn (PeopleScreen.tsx:126).
B5 "Yes, close the request" (PlanRequestsCard.tsx:257-265) also approves: call bringBackAfterSale there.
B6 "Ask the desk to add me" requests open the call box (Enquiries.tsx:593): add deskAskOf(e) !== null or change the spec.
B7 The browser's own box can trap the desk: ask inside the form, "Close form" / "Keep typing".
B8 A file with dates and no plan column shows "Imported plan: 1 month": own words or leave it out.
C1 "After you contact {name}". C2 A locked PIN reads as W14. C3 After savedMember: "{name} is saved. The plan is not." C4 The phone's Back button: name it as not in it, or a scenario.

## Answers of the planner (24 Dec 2026, each named line opened at commit 4a42fb2bd; nothing run in the app)
A1 Repaired: Collections under Money, in proposal (older screens), design D9 and impact map, desk-forms spec, tasks 1.7 and 3.4. (Money.tsx:138, 370; the rule is logic/collections.ts:260.)
A2 Repaired: design D2 takes the plans from `previewImportMoney`, per branch, and names the branch; three new scenarios; tasks 1.2 and 3.4. A failed trial run has its own line (W16).
A3 Repaired: lasting line W10a on the member's page (D6), W10 only on the card on Today; scenarios "no answer from the server" and "the line goes"; the false state "same request id again" is corrected; tasks 2.2 and 3.2.
A4 Repaired: the six tests are named with their lines in task 3.5 (one tap on "Close form" each); storage is in 4.2.
B1 Repaired: D1 steps 2 and 7, table, spec, task 1.1. "Gold,3 Months" = 3, "Plan 2 - 6 Monthly" = 6, "1,500 Monthly" stays 1.
B2 Repaired: D1 steps 1 and 3, table, spec, task 1.1. "24x7 Monthly" and "24/7 Monthly" = 1 month, "12+3 Months" = 15 months. "12 Months + 3 Months" stays 12, as today.
B3 Repaired: `amountTyped` is set only by the boxes' own onChange (D3); scenario "Full and the UPI QR are taps"; tasks 2.2 and 3.1.
B4 Repaired: `signOutWords(pin, whatsAppOn, now)` with six cases, W13a and W14a (D8); spec; task 1.6.
B5 Repaired: `closeDone` calls the same function for a renewal (D6); scenario "close a request that the desk did by hand"; tasks 2.5 and 3.2.
B6 Repaired: the condition also asks `deskAskOf(e) === null` (D7); spec; tasks 2.4 and 3.3.
B7 Repaired: the question stands inside the form with "Close form" and "Keep typing" (D3, one optional part of `Sheet`); no browser box; spec; tasks 1.4 and 3.1.
B8 Repaired: own words for rows with no plan name, W2b and W2c (D2); scenario; tasks 1.2 and 3.4.
C1 Repaired: W11 starts "After you contact {name}".
C2 Repaired: a locked PIN reads W14 or W14a (D8); task 1.6.
C3 Repaired: W15 "{name} is saved. The plan is not. Close this form?" (D3); scenario; tasks 2.1 and 3.1.
C4 Repaired: the Back button is named under "Not in it" in proposal.md.
Found while repairing: after a sale or payment with no answer the money is kept on the device, so "will be lost" would be untrue. The form then closes with no question (D3, scenario "a sale or a payment that got no answer").

## Critic round 2 (goldfish-critic, 24 Dec 2026, 14:08 IST): NOT READY, 3 A, 7 B, 6 C (all by reading, nothing run)
S = apps/dashboard/src/crm/, E = apps/dashboard/e2e/. Round 1 is solved, except A4 (two test files missing, see B3) and the new faults A1, A2 below.
A1 Step 2 of D1 (from repair B1) breaks "Package 12-Month" (12 today, would be 1) and "Offer 3-Months" (3 today, would be none). Replace `\s*[-:]\s*` with `(?:\s*:\s*|\s+-\s+)`. Both names into the table and task 1.1. "Plan 2 - 6 Monthly" stays 6.
A2 The lasting line W10a tells the desk to undo a wanted archive (archive sets only a flag, S data/local.ts:397; the plan runs on; MemberDetail.tsx:478-480 itself says archive a duplicate; restore also signals the machine job, S store.tsx:434-436). Show W10a only when a running plan has createdAt > member.updatedAt (local.ts:392). Scenario "archived on purpose with a running plan: no line".
A3 "Will be lost" is untrue after a save with no answer: only a push WITH a payment stays on the device (S data/outbox.ts:518-519); a sale with nothing received waits in memory (S data/cloud.ts:1227) and goes by itself (1041-1047): the desk sells twice. After any failed save the question says: "The last save may still go through. Close this form, then look at the page before you do it again." Correct the user-states row; scenario for a sale with nothing received; also Add enquiry and Edit member.
B1 W8 ("they come back to your Members list") is untrue offline (cloud.ts:1477, 1277-1283): offline use W10a's words or hide W8.
B2 The question returns after STUCK_WORDS (submit clears the message: SellMembershipSheet.tsx:870, CollectPaymentSheet.tsx:157; then STILL_SENDING_WORDS, cloud.ts:1295). A state `kept`, set at the first STUCK_WORDS, never cleared; `typed` is false while it is set.
B3 More old browser tests: leaveSale in E desk-money-true.spec.mjs:143 (after typing at 247, 265/271, 391) and E desk-money-parts.spec.mjs:118 (after 151, 168/170; with nothing typed at 337, 355). Name both in 3.5 and give each helper a `typed` argument. Look also at E desk-side-parts.spec.mjs:269, 479, 571.
B4 Number search: receipt numbers end in "0123" (S logic/receipts.ts:84); 0123 would also try 123. Drop one leading 0 only when 6 to 9 follows, "00" only at 12 or more digits. Test "0123".
B5 "The next tap sends the new day again" is not what happens (cloud.ts:1303-1307, 1583-1589): the day is saved, the box stays open with an error. Extend `sameAnswer` to the same followUpOn; data/cloud.ts into the impact list; the exact result in task 3.3.
B6 "5 Days 3 Months" still gives 5 days: skip 1 to 7 days also when another match in months or years is in the name.
B7 A sole owner with no PIN and WhatsApp off has nobody to give a code: pass isOwner to signOutWords and use the panel's own help words (make yourself a code before you sign out, or email MettleUp; S auth/PeopleScreen.tsx:513).
C1 MemberFormSheet.tsx:137 already has `ask`: call the hook's result closeAsk. C2 the hook stands above the early returns (MemberFormSheet.tsx:474, SellMembershipSheet.tsx:882, CollectPaymentSheet.tsx:194). C3 Sheet remembers the last focused box in its body (a click on the cross moves the focus first). C4 Edit member: a typed pass company name is not in `form` (MemberFormSheet.tsx:166): add it to typed. C5 hide W4 when only "Imported plan" is listed. C6 Enquiries.tsx:1016: today is filled in, "Save date" changes nothing: start empty with afterContact.
Length table: every row of the design agrees with the rules. Other real names: 3 Mahine / 6 Mahina (add mahina, mahine, maheena, saal to step 7); 24×7 Monthly (add × to step 1); 12+1M = 13 (add m\b to step 3); 15 Days/Month = 1 month (step 5 also drops "N days / a / per month"); Morning Plan 6-7 Monthly = 1 month (solved by A1).

## Answers of the planner, round 2 (24 Dec 2026, each named line opened at commit 5c7934d48; nothing run, no script used)
A1 Repaired: D1 step 3 has the new separator, and a number must follow, so "Package 12 - Month" also stays 12. Both names are in the table, the spec and task 1.1. "Plan 2 - 6 Monthly" stays 6.
A2 Repaired: `boughtAfterArchive` (`createdAt > member.updatedAt`) decides the line W10a. The same rule now guards "Yes, close the request" and an Approve of a plan sold earlier, which had the same fault. Scenario "archived on purpose with a running plan". Known limit in D6: a later change of his details hides the line.
A3 Repaired, a little narrower than asked: W19 shows after each save with no answer (a sale with nothing received, a member, an enquiry), also with nothing typed. After a refusal "will be lost" is true: cloud.ts:1212-1213 throws before line 1227, so nothing waits. Line 1228 marks the error (`mayLand`). The user states have three rows now; two scenarios added.
B1 Repaired: W8 is hidden offline. W10a says it after the sale (its words "has a plan" would be untrue before the sale).
B2 Repaired: states `kept` and `mayLand`, set by the catch and never set back (D3); task 3.1 tests the second press.
B3 Repaired: both files are in task 3.5. In desk-money-true all three uses come after typing (247, 265/271, 391), so that helper needs no argument; desk-money-parts gets `typed`. desk-side-parts 269, 479 and 571 close forms with nothing typed: no change. Seven more places were read and need no change (listed in 3.5).
B4 Repaired: D9 has the two conditions; "0123" is in task 1.7 and has a scenario.
B5 Repaired: `sameAnswer` knows the same day (D7, with a table of each result); data/cloud.ts is in the impact list; new task 1.8, exact result in 3.3, two scenarios.
B6 Repaired: D1 step 8, second round; "5 Days 3 Months" = 3. Step 1 now turns a comma after a word into a space, so "5 Days, 3 Months" works too.
B7 Repaired, with one correction: `isOwner` is passed (W13b, W14b), but the advice "make yourself a code before you sign out" is not used, because a code works for 30 minutes only (auth/signin.ts:86, PeopleScreen.tsx:334). The words name another owner, another device, and contact@mettleup.fit.
C1 Repaired: the name is `closeAsk`; `ask` of line 137 stays.
C2 Repaired: D3 names the early return in each form (474, 882, 194).
C3 Repaired: `Sheet` keeps the last focused element of its body and takes `inert` off before it gives the focus back.
C4 Repaired: the pass company is compared too; scenario and task 3.1.
C5 Repaired: D2, W4 needs a plan with a name of the file; the scenario of the file with no plan column says it.
C6 Repaired: the date box starts empty with `afterContact`; scenario "a date of its own".
Length table: worked out again by hand, name by name, with all names of the critic (3 Mahine = 3, 6 Mahina = 6, 24×7 Monthly = 1, 12+1M = 13, 15 Days/Month = 1, Morning Plan 6-7 Monthly = 1) and "2 Saal" = 24, which was 12 before. The test of task 1.1 is the first run of these rules.
Scenarios now: 73 (import-plans 21, desk-messages 9, desk-forms 43).

## Critic round 3: READY after these edits (24 Dec 2026; edits made by the planner, by reading, nothing run)
B1 Done: D1 step 5 leaves "3 - 6 Monthly" and "3- 6 Monthly" alone (6 months); in the table, the spec and task 1.1. "Morning 6-7 Monthly" = 1, "Morning 6 - 7 Monthly" = 7 as today.
C1 Done: D1 step 1 has the new rule for a comma; "Gold 1500,3 Months" = 3; "1,500" and "1,00,000" stay one number; table and task 1.1.
C2 Done: D1 step 8, second round is left out for trial, pass and demo; "3 Days Trial - Monthly Batch" = 3 days; table and task 1.1.
C3 Done: D1 step 8 says "only when the unit is a day".
C4 Done: proposal.md, table of older screens: "Yes, close the request" brings him back only when the plan was sold after the archive.
