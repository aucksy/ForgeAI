# Review 1 (goldfish-critic, 24 Dec 2026)

I read the plan, the code it changes and the member app code that reads the changed answer. Nothing was run. Four faults must be repaired before the build. Two of them make the app or the desk say something wrong about money.

## A: repair before build

**1. A paid renewal disappears from the app, and the app says "Renew at the desk" (proven by code)**
- **Case A:** Asha once had a plain "Monthly". She now runs "Quarterly + PT" and has paid for the next "Quarterly + PT". `_plan_counts` answers false for every pack once any gym plan that is not cancelled exists, even one from years ago. So `next` becomes null. She gets the "plan ends" reminders and the Workout tab card.
- **Case B:** her gym plan ended and a pack runs, with the next pack already bought. The result is the same.
- **Case C:** her plan ended and her new "Quarterly + PT" starts Monday. The app says "Your plan has ended" where today it says "Starts Monday".
- **Plus:** the phone's Plus unlock reads `next`, then `current`, then `lastEndedOn`. In case C the paid member loses gym Plus once the 7-day grace after the old end date is over. This reader is missing from the impact map.
- **Likely / bad:** likely at gyms that sell combined plans. The existing test 0023 uses exactly this shape. Bad for trust and renewals.
- **Evidence:**
  - design D1a, swap 2
  - `D:\Apps\ForgeAI\wt-admin-f484\supabase\tests\0023_member_membership.sql:41-46`
  - `D:\Apps\ForgeAI\wt-admin-f484\apps\mobile\src\shop\autoReminders.ts:393`
  - `D:\Apps\ForgeAI\wt-admin-f484\apps\mobile\src\shop\planEnds.ts:16`
  - `D:\Apps\ForgeAI\wt-admin-f484\apps\mobile\src\plan\memberPlan.ts:156`
- **Repair:** for `next`, skip a booked pack only while a gym plan runs: `and (not _is_pack(r.data) or cur is null or _is_pack(cur))`, ordered by `_is_pack(r.data), startsOn`. Add cases A to C to the table in task 1.1. Add memberPlan.ts and its test to the impact map.

**2. Members vanish from the "plan ending" list although their phone will not remind them (proven by code)**
- **Case:** Ravi joined in the app in October and has not opened it since, or removed it. His plan ends in 5 days. Today says "The app reminds them" and the row is gone. Nobody reminds him.
- **Why:** D4 reuses the birthday rule and says it "is the same on the server for both reminders". The phone treats them differently. A birthday has no time limit. A plan reminder is set only for a morning within 48 hours of the last plan read. `autoWishIds` never looks at when the member was last seen.
- **Likely / bad:** likely, and these are the members most at risk of not renewing. The gym loses money. Owner question 1 mentions only switched-off reminders, so his answer would rest on half the facts.
- **Evidence:**
  - `D:\Apps\ForgeAI\wt-admin-f484\apps\mobile\src\lib\freshness.ts:16`
  - `D:\Apps\ForgeAI\wt-admin-f484\apps\mobile\src\shop\autoReminders.ts:290-315, 473-480`
  - `D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\logic\autoWish.ts:49-57`
- **Repair:** for plan ends, count a member as covered only when `lastSeen` (`D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\shop\logic.ts:139`) is within 2 days. Check first that background reads move it. Add this limit to question 1.

**3. Cash saved through the AI assistant never closes the request, even with internet (proven by code)**
- **Case:** the owner tells the assistant "Asha paid 1,500 cash" and confirms. "Pay your gym ₹1,500" stays in her app for up to 30 days, and she can pay again.
- **Why:** the assistant calls `recordPayment` directly, and nothing in the assistant folder calls the closing step. The proposal's "With internet, the panel already takes the request away" is therefore wrong, and no task touches this path.
- **Likely / bad:** occasional. Bad: a member can pay twice.
- **Evidence:** `D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\assistant\execute.ts:167-183`; only CollectPaymentSheet and ShopScreen use `useBeforeDeskMoney`.
- **Repair:** in `record_payment`, call the closing step before the save and stop if it answers "paid online". Add a test and a scenario, and correct the proposal.

**4. A late retry closes a new, correct request from another desk (proven by code)**
- **Case:** desk A takes ₹500 without internet and the note waits. Desk B sees ₹1,000 left and asks for it in the app. Desk A's next try, a minute or a day later, closes B's request. B believes it was sent; Asha never sees it.
- **Why:** the plan protects only a new request made on the same device. The server closes every open request for that plan, whatever its age.
- **Likely / bad:** needs two desks. Money is not asked for, silently.
- **Evidence:** `D:\Apps\ForgeAI\wt-admin-f484\deploy\panel\pay.js:1226-1237`. The proposal allows only helpArticles in deploy/panel, so the file boundary is too small.
- **Repair:** send the note's age with the retry, and let `settle` close only requests older than that. Add pay.js and its test to the boundary, plus a two-desk scenario.

## B: repair

**5. A second press on Save can stop the request from ever closing (proven by code, if the newest note wins)**
- **Case:** the first press saves the payment but shows "No internet". The second press writes a newer note and gets back the first receipt, whose `createdAt` is older than the note. The step then answers "wait" for 30 days.
- **Evidence:** `D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\data\local.ts:818-827`. D2 says "one for each plan" but not which time is kept.
- **Repair:** `noteFeeAsk` keeps the earliest time. Add that test to 2.1.

**6. The double message stays one tap behind the tile (proven by code)**
- **Case:** the tile says "The app reminds 3 of them". The tap opens a Members list with the button "WhatsApp all 5, one by one". The birthday list does the same. The assistant's "Send them a renewal reminder" also covers everyone.
- **Evidence:** `D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\ui\screens\Members.tsx:171-180, 338-345`; `D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\assistant\answer.ts:296-301`.
- **Repair:** use the same split and "Add them" line on that button and that follow-up, or list both under "Not in it" for his yes.

**7. Notes to one member now always ring (proven by the note's own rule)**
- **Case:** the owner sends 8 notes to Asha alone in a day. None counts, so all 8 ring. Today the third is silent.
- **Evidence:** D1b. Question 2 does not tell him this.
- **Repair:** make a one-member note quiet from the 3rd one-member note of the day, or state it in question 2.

**8. The 3,000-line limit can be passed (proven by the note's own rule)**
- **Case:** any gym key sends `p_ago_s = 259200`. The line is dated 3 days back, so the 24-hour count never sees it, and the table can grow without end. The nightly copy refuses to run above 450 MB.
- **Evidence:** D1c; `D:\Apps\ForgeAI\wt-admin-f484\supabase\migrations\0188_backup_in_pieces.sql:159-165`.
- **Repair:** count lines of the last 4 days, or add a `made_at` column and count on that.

**9. The app can give a wrong "ended" date after a combined plan (proven by code)**
- **Case:** "Quarterly + PT" ended 2 days ago and an old "Monthly" ended a year ago. The app says the plan ended a year ago, no "plan ended" reminder comes, and the 7-day Plus grace is lost. D1a lists the rule as known but not these effects.
- **Repair:** count a pack as the ended plan when no gym plan was running on its first day. Add a table row.

**10. The builder must still decide things**
- **Refused lines:** what the panel does with `{"ok": false}` (member not yet synced, or limit reached). Resending forever and dropping are both possible. Pick: drop it and keep the line on this device.
- **Age format:** `agoS` must be a whole number, or the call may be refused at every retry (suspected).
- **Impact scan:** it is still open and moved into task 1.0, where the builder adds neighbours himself. Run it now; finding 1 shows what it can miss.
- **Backup:** task 1.4 says "stop" if the backup test names the new table. The copy already takes every public table, so the plan should say "the lines are in the nightly copy".

**11. A new call every 60 seconds from each open panel (suspected cost)**
- An earlier change moved a 2-minute check to 5 minutes because of 720 calls a day per panel. This one makes twice that number.
- **Evidence:** `D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\pay\paidOnlineJob.tsx:24`.
- **Repair:** read at screen open and box open, then every 5 minutes. Change the "60 seconds" promise in the spec.

## C: nice

**12. "One database step" may be wrong (suspected).** 0191 says "NOT APPLIED LIVE" in this checkout, and 0196 says "Apply after 0191". Check live, and name every waiting step to the owner.

**13. Lock order (suspected, rare).** The file locks `gyms` for the new table and then `crm_records` for the triggers, while a desk save can take them the other way round. Make the two triggers first, and paste the file at a quiet hour.

**14. A scenario title that cannot happen (proven by code).** "The plan was cancelled without internet": cancelling is not kept offline (`D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\data\cloud.ts:1534`). Rename it to "closing got no answer after the cancel".

**15. Staff names are kept longer than needed.** The line shows for 3 days but is stored for 30. Keep 7 days.

**16. One missing exclusion.** The payment link sent on WhatsApp (`D:\Apps\ForgeAI\wt-admin-f484\apps\dashboard\src\crm\pay\CollectOnline.tsx:200`) writes no line and is not under "Not in it". Add it there.

## Not checked
- Which migrations are live
- Whether `lastSeen` moves on a background read
- The full list of old browser tests in task 5.2

**NOT READY.** Repair 1 to 4, rewrite questions 1 and 2 with findings 2 and 7, then put the plan to the owner.

## Answers to review 1

Read again in the code on 24 Dec 2026 (folder wt-admin-callme). No find was wrong as a fault; three repairs differ from the proposed one, with the reason.

1. Repaired, D1a, rows 11 to 14, spec "The app's plan is the gym plan". One step further than proposed: a booked pack that starts after the running gym plan's last day also stays the next plan. With the proposed rule a member with "Monthly" who paid for "Quarterly + PT" from the day after would still read "Renew at the desk". memberPlan.ts, askTrainer.ts and planRequest.ts are in the impact map.
2. Repaired, D4 `planEndIds`: only members seen in the last 48 hours count as reminded by the app. Looked up: `lastSeen` moves at opening the app, at a check-in and at an order; the background reading does not move it, so the error goes to the safe side (two messages, nobody forgotten). In question 1.
3. Repaired, D2, tasks 2.1b and 4.1, two scenarios; the proposal is corrected.
4. Repaired, D2, task 2.1a, scenario "another desk asks for the rest". It is a few lines in pay.js, so it is not split out.
5. Repaired, D2. The note keeps two times: the first finds the payment, the newest goes to the server. With the first time alone, an old note would stop find 4's repair from closing a request made since.
6. Repaired for the Members button (D4, W11 to W13). The assistant's renewal reminder is moved to "Not in it", with the reason.
7. Repaired in another way, D1b: a note to one member keeps today's rule (silent from the 3rd message of the day). Nothing gets louder, and question 2 says it.
8. Repaired, D1c: column `made_at`; the limit and the clean-up count on it.
9. Repaired in another way: `lastEndedOn` does not change at all (rows 5 and 15). It is read only when nothing runs, and the app showed the pack as the plan until that day.
10. Repaired: refused lines are dropped and stay on the device, `agoS` is a whole number, the backup words are in D1c and task 1.4. The readers were looked up by hand; the scan tool was not run now (no scans allowed in this repair) and stays in task 1.0 as a check with a stop.
11. Repaired, D3: at opening a page or box, at Refresh, and every 5 minutes. Closing a request still tries every 60 seconds, but it calls the server only when an item is ready.
12. Taken in, task 5.6. 0196 needs nothing of 0191 or 0192.
13. Taken in, D1: triggers first, quiet hour.
14. Taken in, the scenario has a new title.
15. Taken in: 7 days.
16. Taken in, "Not in it".

## Review 2 (D1a, D2 and D4 read again, 24 Dec 2026) and its answers

- **A1. A combined plan and an extra pack look the same in the data; let the last day decide.** Right, and it takes away the step back of the first repair. Done: D1a with a table of cases, rows 1, 3, 8 and 16 to 20, the scenarios, "Know this", the R-1186 row, the help words, `planEndIds`. This replaces answer 1 of review 1. Two changes to the proposed text: (a) `::date` fails on a day that is not real, and then the member gets no answer at all, so swap 4 uses `_iso_day` (0018); (b) swap 3 could not stay: with two packs that end later it took the one that starts first, and gym Plus became shorter than today; with no gym plan running, a gym plan booked for next month went ahead of a pack that starts on Monday.
- **A2. A late close can leave a request that is too high.** Right. Done: D2 `leftP`, task 2.1a, scenario "another desk asks for too much". `unpaidForMembership` does not give 0 for a cancelled plan, so the plan sets 0 itself.
- **B1. Count from the payment.** Right. Done; the note has one time again. This replaces answer 5 of review 1. 'close' is tested before 'drop', so an old note never loses a payment.
- **B2. No reminder still to come.** Right. Done: D4, task 2.3, scenario.
- **C1.** Done, D4. The queue stands outside that condition today, and stays there.
- **C2.** Done, one line under "Not in it".

## Code review, 24 Dec 2026

By a fresh reviewer, by reading, on commits 0fac94f01, 3553722c4 and ac17c12f2. No P1. Each find was read again in the code before the repair; none was wrong. The new tests have not run yet.

1. **The late try trusts records that are not fresh.** Right, for all three cases. Repaired: `closeWaitingFeeAsks` reads the server's records at that moment (`freshRecords`) and only they decide; a payment that still waits on the device is not counted. Stronger than the proposed repair ("a reading succeeded since the page became visible"), because a computer that wakes up does not always tell the page. One test for each case, one for no answer, one for another branch.
2. **Up to 4 ordinary pop-ups a day for one member.** Accepted. Design D1b and the owner summary say it, with the automatic message to one winner.
3. **No test for the code that notes the plan.** Repaired: `closeFeeAsk` and `forgetFeeAsk` are plain functions with tests; one test reads that CollectOnline, MemberDetail and paidOnlineJob call them in the right place. The screens themselves are proven by task 4.1, still open.
4. **A note from later than now.** Repaired: it is replaced. The other half of the wrong clock is accepted, with the example in design D2.
5. **"Gym closed" rings at any number.** Repaired: only while fewer than 10 messages stand on that day. The panel's line follows. Tests in both.
6. **A small gym plan hides a big one.** Repaired with `_is_extra_pack`; rows 25 to 27. All rows of the table worked out by hand again: rows 1 to 24 give the same as before the repair.
7. **One transaction, the table before its triggers.** Repaired. crm_records is locked first, so the lock order stays.
8. **The round stops at each error.** Repaired: only at no internet, BAD_KEY and 503.
9. **A second note during a late try gets lost.** Repaired: `last` and `finishFeeAsk`.
10. **50 plans.** Now 500.
11. **How to get the "red before" log.** Two lines in the head of the test file.
12. **"Personal training running low" may come once more.** Accepted, in design D1a.
13. **The payment state of one gym under another (from the builder).** Right, and one step more: the screens that listen, and the state that a screen holds, did not look at the gym key either. Repaired in all three places, with a test for the reading.
14. **A cancelled plan while online payments are known to be off (from the builder).** Repaired: no note and no call.
Papers: 5.6 has the order with 0198, 5.7 comes only after 0196 is live, "Open from build" has the legal texts and the line for the new table.

## Code review 2, 24 Dec 2026

By a fresh reviewer, by reading. No P1. Only the finds that touch this change stand here. Each was read again in the code before the repair; none was wrong. The changed file and its test have not run yet.

- **A1. The lock also stopped reading.** Repaired: `share row exclusive`, and `create or replace trigger` in place of drop and create (the test database and `supabase/config.toml` have version 17; the command needs 14). Saves still wait until the end of the file.
- **A2. The nightly jobs take the tables the other way round.** Repaired: the head of 0196 and D1 say not to run it near them, and to run it again after a deadlock.
- **A3. One row is less good than today.** Accepted, no money is lost. Corrected in D1a (the table and "No row is worse than today"), the proposal and the spec; row 28 of the test holds it.
- **A4. A desk whose clock runs ahead.** Accepted, with the example in D2: a right request is closed and the desk sends it again.
