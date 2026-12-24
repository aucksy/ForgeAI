# Critic review

A fresh goldfish-critic, 24 Dec 2026, by reading. 16 finds, all answered in the plan. Each fact was checked again in the code before it was taken: all 16 are right. Task numbers are the new ones; the old number is in brackets.

| # | Find | Answer | Where repaired |
|---|---|---|---|
| 1 | The line for rest alerts that are on time is never shown | YES. Dropped: both words, both scenarios, the red cases and the flow step | proposal (Mentor view, not built), design A5 and word table, spec, tasks 1.2 (1.1), 1.8 (1.2), 4.2, card |
| 2 | Trouble with "Pay your gym" would show to members who owe nothing | YES. `missed`, its line and its button are gone. A known fee stays; the order lines stay | design D6 and word table, spec "a known fee, then a fault" and "still works: no fee is known and the payment read fails", tasks 2.1, 2.2; uat-rel-f79-pay does not change |
| 3 | "MettleUp hears about the fault" cannot happen | YES. The report, its scenario, its test case and both "Other side" rows are gone | proposal (Mentor view, not built), design D6, spec, task 2.1 |
| 4 | The caption of the switch conflicts with iphone-gym-alerts | YES. One line that names news, an offer and replies, and the Android kind names offers too. Checked: that plan has no text for this line; its texts are for the join boxes and the terms sheet (its R15), so the files do not meet. The iPhone flow has no caption step until that plan is on main | design word table and "Source of truth", spec "the switch in Settings" and "the kind in the phone's settings", tasks 1.8 (1.2), 4.2, "Open from build" |
| 5 | Taking a question back gets a false line | YES. "We could not take your question back. Try again in a moment." Also: the page reads the questions first, so no fault shows when it did work | design D3c, spec: two scenarios, task 1.7 (1.4) |
| 6 | "Write back" can reach the gym two times | YES. The conversation is read again, and the line says to look first. The lock is right now. A once-only id needs the server: handed over | design D3b, proposal lock and "Other side", spec "writing back with no answer", task 1.7 |
| 7 | A refusal reads as "did not answer" | YES. A removed member reads the line that the app has for this today. An unknown refusal and a server fault get a line of their own | design D3, spec: two scenarios, "Who sees what", task 1.7 |
| 8 | A bare 503 still says "not open yet" | YES. A 5xx with no known word gives 'NO_ANSWER'. Also: a 503 with TRY_AGAIN gave the false line too | design A2b and D4, spec "Find my gym while our server fails", task 1.6 |
| 9 | Payment refusals still say "not set up at this gym yet" | YES. Only `on: false`, or a 404 without NOT_FOUND, means off. Else "Ask the desk about this order." | design D6, spec "an order that the payment server refuses", tasks 2.1, 2.2 |
| 10 | The bring-back line is false on a new phone | YES. Its own line. Also for the line in Settings while the bring-back waits, and a line for a fault on the phone itself | design D14, spec: three scenarios, task 3.2 (3.3) |
| 11 | The Drive sign-in line can be a dead end on the welcome | YES, proven: after a failed restore the welcome has no sign-in button. A line of its own, and the button comes back. Also for "not in this version" | design D15, spec: three scenarios, task 3.3 |
| 12 | gymApi.ts line 776 turns 'NO_ANSWER' into 'OTHER' | YES. The line is named, with a test | design D4, task 1.6 |
| 13 | PhoneBackup.tsx shows the same words | YES | design D4 and impact map, spec "a number for the backup while our server fails", task 1.6 |
| 14 | "Try again" reads as if the tap saves | YES. "Tap "Try again" and keep the app open." | design word table, spec "a screen fails while saving fails", task 3.1 (3.2) |
| 15 | wear-build.yml covers the test folder already | YES. Only GymReading.kt is added | task 2.4 |
| 16 | Machine steps in pounds against member-choices-kept | YES. The code of R-1143 decides: the buttons, the warm-up sets and the watch use 5 lb or 10 lb; the suggested weights follow the logged weights. The old line said that the choice does nothing in pounds: false | design D13, spec: three scenarios, task 2.7 |

Found by this repair, which the critic left open: `askFail` in gymApi.ts drops the mark that says "no server reached". Without it each message with no internet would read "Your gym did not answer." It is in design A1b and D3, and in task 1.7 with a test.

Order of part A: the start-up page first (1.1, was 3.1), then the lines that need no other work (1.3 to 1.5, were 1.3, 1.5 and 1.7), then the repaired ones (1.6 to 1.8). The lane is Full for each part: part A touches the sign-in with a number.

Not checked by the critic, and still open to the builder's own tests: the badge rules, `routineFile.ts`, and the lines in `feedback.test.ts`.
