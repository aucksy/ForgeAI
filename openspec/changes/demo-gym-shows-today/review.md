# Review of the plan (R-1400, F646)

A fresh critic (goldfish-critic, extra high) read the plan of commit 29faebe2e on 28 Dec 2026. Each point was then looked up in the code of this branch. 18 points: 18 true. All 18 are repaired in the plan. No code was written.

| # | Point | True? | What was changed |
|---|---|---|---|
| 1 | Part 0 covers only /demo. The practice gym that "Start demo" opens has the same buttons, and a sign-in that stopped half-way still shows "Finish going online" for it | True | New part 0B: spec "The practice gym of a new owner opens WhatsApp with the text only" and "The practice gym stays in this browser", design D0B.1 to D0B.3, tasks 0B.1 to 0B.7 |
| 2 | "Call later" on an online join request leaves a finished job in the bell | True | D1.6 row `called` (only for `selfJoin`), two spec scenarios, cases in 1.1 |
| 3 | The number after the bell was opened is one lower than the test said | True | Spec, "Who sees what", D1.6 "After the bell was opened", tests 1.1 and 1.7: 13, 12, 11 and 10, 9 |
| 4 | Two WhatsApp buttons have no text | True | D0.2: the text is then "Hello"; spec scenario; table 0.4; 0.7 asks for a text that is not empty |
| 5 | No test for the addresses that the page opens itself | True | 0.7 (a) and (e): a recorder in place of `window.open`, with the app link, the member card and the list |
| 6 | An iPhone makes call links from numbers in plain text | True | D0.2 step 5, spec scenario, check 0.7 (f) |
| 7 | The proof for "Turn on alerts" was weak | True | 1.7 sets the permission to "not asked yet" in the demo; 1.6 adds one check in a real gym; new "still works" scenario |
| 8 | A device that allows alerts could get a pop-up from the demo | True | D1.3 `offHere`, spec scenario, check in 1.7 |
| 9 | At 5 in the morning two join requests are still to come | True | D1.4 has a block for the enquiries, also for the questions from the web page; 1.2 has no exception now |
| 10 | A deleted enquiry gets a new time at each read | True | D1.6: the time of the first read that did not find it; alerts are made from the start list; case in 1.1 |
| 11 | The pages still show the numbers as text | True | "Decided" 5, as a known remainder |
| 12 | Task 1.4 named tests that do not exist | True | 1.4 adds the case "the lock" to `demoBell.test.ts` |
| 13 | The cases share one server that changes its rows | True | 1.1: each case makes its own sample gym and server |
| 14 | The list of facts for the pinned value was open | True | 0.2 lists each field, with no `createdAt`, and says how the value is made |
| 15 | It was not said what the observer reads | True | D0.2 step 1 |
| 16 | `soFar` with 0 minutes was not clear | True | D1.4: called only when `minAgo > 0` |
| 17 | A new person in the app is urgent on the server | True | D1.6 row `member_joined`: urgent true; check in 1.1 |
| 18 | An enquiry could draw a number of the staff | True | D0.1 block, spec, check in 0.1 |

## Looked up besides the 18 points

| Question | Answer | In the plan |
|---|---|---|
| Does the QR code on the member card hold a phone number? | No: the member's id only. The card shows the mobile with hidden digits | D0.3, checks in 0.1 |
| Does a message text of the demo hold a phone number? | No. The sample gym has no UPI ID either. The paper receipt shows the gym's and the member's number, both of the one kind after part 0 | D0.3, check in 0.7 (b) |
| Does the link step of part 0B touch MettleUp's own WhatsApp? | It would, if it changed every number: the sign-in form can be opened from the practice gym | D0B.1: only the people of the practice gym; "still works" scenario; checks in 0B.1 and 0B.5 |
| Which present browser tests read a number in a link of the practice gym? | Three | D0B.3 and task 0B.4 |
