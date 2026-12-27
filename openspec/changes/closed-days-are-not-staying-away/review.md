# Review of the plan: closed-days-are-not-staying-away

Fresh reviewer (goldfish-critic), 27 Dec 2026, 06:34 to 06:39 IST. It read the plan and the code, and ran nothing.

| # | Weight | Point | Answer |
| --- | --- | --- | --- |
| 1 | Must | Two branches: visits of A's members at B hide the closure of A | D1 step 1 leaves them out. Location check-ins count: somebody was there |
| 2 | Must | A register kept Monday to Thursday would lose each weekend | D1 step 3: at most 1 other empty stretch in the 8 weeks before |
| 3 | Must | The new needed argument breaks calls in four tests | The calls get an empty set; no expected number changes (task 2.1) |
| 4 | Must | "Not settled in" would lose the red tile | D3: red from 14 days away |
| 5 | Should | The half rule has an edge where everybody jumps to "Gone quiet" | The look is at the 56 days BEFORE the stretch, so a long closure has no edge |
| 6 | Should | Days 1 to 3 of a closure still count | Accepted and written in "Each state", with a test |
| 7 | Should | The assistant's headline becomes untrue | One more sentence in the headline when it matters; the AI review paper gets a line |
| 8 | Should | The new-member scenario passes today | Now 1 visit |
| 9 | Should | "Not back yet" after 10 closed days | Written in "Each state": true, so it stays |
| 10 | Note | Two gaps for the builder | D2 (the loop) and D3 (`planRuns`) |
| 11 | Note | A daily member's tile turns red at day 10 | In the owner summary |
