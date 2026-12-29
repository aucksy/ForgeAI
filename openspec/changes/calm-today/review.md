# Review of calm-today (R-1415): one fresh critic (goldfish-critic), 29 Dec 2026

The critic read the plan, the system map, the specs and the code of commit 226e5a238. No picture and no test was run by the critic.

## The four questions of the main chat

| Question | Answer of the critic | What follows |
| --- | --- | --- |
| 1. Is there a line whose way is dead today? | "Money to give back" cannot come while online payments are off. The line "join request for a later day" opened nothing | The first stays, it comes back with the payments. The second goes to Enquiries now (find 4) |
| 2. Is a usual job missing? | Join, "add me" and renewal have a line. Fees that are late have only the closed row | See find 7. Three more jobs with no line are for later, decided by the main chat |
| 3. Does each button do the next step for exactly that person? | Mostly. A message, a question and a shop order open the whole page; "Collect" opens the member | Kept. Find 8 was a real gap |
| 4. Can a line stay after the job is done, or go before it is done? | Both could happen | Finds 14 and 15 (stays), 1 and 5 (goes) |

## Finds and answers

| # | Find | Answer |
| --- | --- | --- |
| 1 | P1. "Nobody is waiting for you" showed when one of the lists was not answered | Repaired: a look that was not answered in full is known (freshness.ts `markFailed`). The page says "Could not look for new requests." with "Try again", and asks that list again at each look. Test: today-calm.spec.mjs, freshness.test.ts |
| 2 | P1. A half-filled form went out of sight when an alert of another job opened its line | Repaired: the line of the alert opens only after the form is closed (RequestLander.tsx). Test: today-jobs.spec.mjs |
| 3 | P1. The 7-day rule also named people who come on Tuesday and Thursday: their middle gap is 2 days | Repaired: the average gap counts, a holiday left out (attendance.ts `usualGap`), and the line says "Usually comes 2 times a week". Test: attendance.test.ts, todayCalm.test.ts |
| 4 | "1 join request for a later day" opened nothing: its row is not on Today before that day | Repaired: a line of its own that opens Enquiries. Test: today-calm.spec.mjs |
| 5 | A renewal that says "paid by UPI", and a join paid online after "Call later", stand only under a quiet line | Not now: online payments are off. On the list of things to do before they start, as a P1 |
| 6 | In the first days of a register, members of last year who never checked in stand on the list | Repaired: they are judged from the 14th day of the register. Test: attendance.test.ts |
| 7 | Fees that are late have no line, only the closed row "Fees to collect" | Kept: the old page had them there too, and the closed row says how many people and how much. A line that never goes away hides the new jobs |
| 8 | "Review" opened the membership form for a person who has a plan already | Repaired: only the row opens, it offers "Close the request". Who paid online is still approved. Test: openRequest.test.ts, today-jobs.spec.mjs |
| 9 | "Every member with a running plan is coming as usual" can be false: a plan that ends in 7 days is not on this list | Repaired on Today: "Nobody stopped coming. If a plan ends in the next 7 days, look in “Plans to renew”." |
| 10 | The days of a freeze and closed days were in the number of the line | Repaired: the line shows the days that put the member on the list. The ready message keeps the true days since the last visit |
| 11 | D14 was wrong: the number on the menu is the bell's number | The plan is corrected. No code |
| 12 | A complaint can stand behind "Show 3 more" | Repaired: under the button the first two hidden jobs are named. With one more line, that line just shows |
| 13 | The front desk got "Answer" on a pause that only the owner can approve | Repaired: "Open", and "Only the owner can approve a pause." |
| 14 | "Plan ends today" stayed after the desk wrote to the member | Repaired: it goes for 3 days, as in "Stopped coming" |
| 15 | Words: an old record, a first plan called "renewal", "A member" in Hinglish, D1, D9 and the list of changed files | Repaired |

## Found by the old browser tests (29 Dec 2026, run 52507706697: 227 red on the older code)
Nearly all looked for a card that now stands in a closed row; the tests open the row first. Three were true finds in the new page:

| # | Find | What was done |
|---|---|---|
| 16 | A gym with no records did not see the answer to "Get the alerts on this device" | Repaired. Test: alerts-uat.spec.mjs |
| 17 | The line of ONE person ("came in today", "fees due today", "plan ends today") did not warn that a payment of theirs is not saved on this device (R-1183) | Repaired. Test: offline-money-said.spec.mjs |
| 18 | The row "Latest from your members" kept this name while it held a line from MettleUp (R-1224, R-1235) | Repaired. Tests: r1003-uat.spec.mjs, pay-mettleup-uat.spec.mjs |

## Found by the critic of the daily alert (29 Dec 2026)

| # | Find | What was done |
|---|---|---|
| 19 | A gym where only some members scan the QR: from the 14th day on, each member who never scanned stood in "Stopped coming" (90 of 100, for a gym that began on 23 Dec: on 6 Jan) | Repaired in the one rule (attendance.ts `fewAreCheckedIn`): when fewer than half of 10 or more members with a running plan were checked in in 8 weeks, only a member with 4 visits or more is judged. The empty list says why. Test: attendance.test.ts |
