# Review: hq-says-what-stopped

A fresh helper read the commit 50e8206ea and the plan on 30 Dec 2026. No serious find. 10 points, and what I did:

| # | Point | Answer |
| --- | --- | --- |
| 1 | The answer of "Needs you" always had two empty fields, and two old tests compare the whole answer | Repaired: a field is left out when there is nothing to say |
| 2 | A payment look that asked nobody counted as good | Repaired, with a test |
| 3 | The same when no payment company could be reached | Repaired: when none of them could be reached. A link that a company refuses is no fault of the look |
| 4 | The line "AI money is used up" stayed after the limit was raised | Repaired: the first question that passes takes it away |
| 5 | The library look did not count a package that a stranger took over | Repaired, with a test |
| 6 | A price below zero looked broken on the gym page | Repaired: it never goes below zero |
| 7 | The list of accepted notes is public | Stays: it holds only public notes that cannot reach a user |
| 8 | "The list did not answer" opened the same issue as a real find | Repaired: a red run, no issue. A new find is a comment on the open issue |
| 9 | One refused link could raise the billing line | Repaired as in point 3 |
| 10 | Two writes of the AI cost in one second could lose one | Repaired: one write |

Fine without a change: the month in India, each order of the two deploys, the 50 calls for each run, the other readers of the table, the answers of the billing job, the order in the English helper.
