# Review: welcome-comes-once

goldfish-critic, 24 Dec 2026, 10:21 IST. It read the plan, the code of the gym alerts and the tests. No serious find. The first code was written while it read; every point below was then put into the plan and the code.

| # | Point | Size | Answer |
|---|---|---|---|
| 1 | A change of gym without a leave loses a welcome that never came | MUST | Taken: design D1 "Write", a new scenario, a test |
| 2 | The 7 days looked at the present day, so a welcome that was set could go away the next morning | MUST | Taken: the day of the join in the app counts (D2), a new scenario, a test |
| 3 | A test outside the list still gives `memberId`, so the type check goes red | MUST | Gone: `memberId` stays, it is used by point 6 |
| 4 | A leave and a quick new join: the new join day can be deleted | SHOULD | Taken: `noteAppJoin` runs in the same queue, a test |
| 5 | Update from 0.86.0, a leave before the first set, then a new member entry: one more welcome | SHOULD | Known limit in design.md: the app sets its alerts at each start, so it needs a leave in the first seconds after the update |
| 6 | "Extra days added" can be silent for a second person on the phone | SHOULD | Taken: the keys of all one-offs but the welcome end with the member entry, a test |
| 7 | The owner summary promises too much after "Erase all data" | SHOULD | Taken: two lines in the summary, the limit in the spec |
| 8 | Two map rows | SMALL | Taken: task 3.1 names both |
| 9 | "more than 7 days" against "7 days ago or more" | SMALL | Taken: one wording |
| 10 | No test for "extra days added" | SMALL | Taken |
| 11 | The kept form when an old one stays | SMALL | Taken: D1 names it |

Not checked by the critic: the server's rules, and the statement about two apps on one phone. I read the second in the alarm code of expo-notifications (`ExpoSchedulingDelegate.kt`).
