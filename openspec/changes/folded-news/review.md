# Review: folded-news

A fresh reader (goldfish-critic, no context) read the plan, the code and the tests on 28 Dec 2026, before the first cloud run. It ran no test. Its verdict: good to go after points 1 and 2.

| # | Find | Answer |
| --- | --- | --- |
| 1 | "3 updates since you last looked" is a wrong number when more than 3 came. Now more can come together. | Repaired: `readNews` gives all of them. A unit test (5, not 3) and the browser test ask for the true number. |
| 2 | When a job waits, the bell gives no sign of news. The summary said the opposite. | The words are corrected. The rule stays (R-1007): the number is about the gym's work, and an update is never urgent. The dot stands at the line. |
| 3 | The first news line says "Tap the line to read it", and a person reads it only after that tap. | Repaired: last line of its entry, in other words. |
| 4 | The help article does not name the dot. | Repaired in the same change. |
| 5 | The check "moved into view" can not fail with an empty list. | Repaired: the phone test now has 15 lines above it. |
| 6 | Three old comments tell of the old bell. | Repaired. |

Read and found good: the other tests that open the bell (r561, r1320, bell-inbox, today-handled, J150).
