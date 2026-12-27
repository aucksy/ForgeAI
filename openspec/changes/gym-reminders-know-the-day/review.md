# Review

goldfish-critic, 27 Dec 2026, read the plan against the code at 1db44cf7e. 12 findings, all taken in.

| # | Weight | Finding | Answer |
|---|---|---|---|
| 1 | serious | The pause was read from `requests`; it is gone after "Got it" | D2 reads the key `pause` of the server (0199, live) and keeps a list |
| 2 | serious | Each renewal with no gap would start the count again, and some members would never get the reminder | D3.2: only a plan after a gap counts; scenario "Renewed with no gap" |
| 3 | must | A reminder due before the pause would come on the first morning after it | D3.3 and its scenario |
| 4 | must | Two approved pauses | a list, scenario "One pause runs, another is booked" |
| 5 | must | A moved reminder could come after the end of the plan or the offer | D1 `latest`, scenario "The plan or the offer ends first" |
| 6 | must | Some scenarios stood at a test that cannot see them | tasks 1.1 to 1.5 name each scenario and its test file |
| 7 | must | The phone proof could not work | tasks 2.1 and 2.2: three new commands and an own part `u1344` |
| 8 | should | The hours can come after the reminders were planned | D1: one ask under way is shared |
| 9 | should | "Check in and train today" also came in a pause | both reminders respect the pause |
| 10 | should | Three states had no answer | rows in "Who sees what" and the cost line in D3 |
| 11 | should | More calls to the server, and a leave during the ask | one time in 60 minutes, and `stillMine()` before keeping |
| 12 | small | The What's new line said too much | new words in task 3.1 |
