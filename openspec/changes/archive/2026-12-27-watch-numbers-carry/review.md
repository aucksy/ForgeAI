# Review: watch-numbers-carry

Reviewer: goldfish-critic, 24 Dec 2026: 1 P1, 3 P2, 4 P3, 2 P4, and one part too big. Each find was checked in the code of 23e84fe60 before the answer. All are right. The rule was run beside the app's real functions (design 8); no build and no test ran.

| # | Size | Find | Answer | Where it stands |
|---|---|---|---|---|
| 1 | P1 | Pyramid 75x8, 80x7, 85x6: after 75x7 the rule gives 75x7 for the next set, not 80x7; the same in a pyramid down | Right. At the planned weight nothing is carried when the next row has another planned weight | design 2 `carried`; C16, C17, C20 |
| 2 | P2 | After a correction to 57.5 the button "Complete set" in the watch's rest notification still saves 60 x 8 | Right (`run` returns before `setDoneTarget`). A correction sets the button again and sends the rest that runs again, with the same start and end | design 2, T5; N11 |
| 3 | P2 | Added weight left empty: null is not 0, so pull-ups show 13, not 9 | Right. An empty weight counts as 0 | design 2 `same`; C23 |
| 4 | P2 | Pyramid down, they stay at 100 in place of 102.5: set 2 must stay 90x8 | Right. A row that is planned lighter than the set above it takes nothing. The open app hints 100x6 there; the closed app is better | design 2; C21, C22 |
| 5 | P3 | Light dumbbells: 8 kg x 15 after a plan of 10 kg x 12: open 15, closed 12 | Right. The Target's weight is one more fact (`target`), with the sum of the open app. C6 and C25 are now equal | design 2; C6, C25 |
| 6 | P3 | The part `hold` (F515) can lose or double a set | Taken out of this change: card R-1175 (plan to write), with the three points of the critic | design 3 |
| 7 | P3 | "Removed or hidden: nothing" was not true: after a changed set the button would be gone | Right for the old plan. The cheaper way works: the button carries the new numbers (about 10 lines on the phone, no watch code: `parseDone` reads `log` already). So nothing goes away | design 2 `restRow`, `doneLog`; T5 |
| 8 | P3 | The tests need decisions: fields of the file, `Next.open` on the old code, the old `take` checks | Right. The file has `plan` and `from`; the red tests read `doneJson`; tests of new Kotlin functions come with the code; the `take` checks stay | design 8 |
| 9 | P4 | An ended rest can hide a longer one | Right. The end is kept too, and `sameEnd` decides | design 5, T7 |
| 10 | P4 | Neighbours missing: the app alive in the background, a routine with the rest off | Added | design, impact map |
| 11 | size | A watch check for boxes whose code does not change | Left out (old task 4.2). The phone part uf510 stays | design 8 |

**Why the critic was needed:** the test plan of the closed app tried a pyramid only with the planned numbers and with another weight, never with the planned weight and other reps, because its cases were worked out by hand from the rule and not run beside the open app.

**Found on the way, not part of this change:** with the phone app OPEN, a pyramid down with another weight in the first set (Target 102.5x6, done 100x6) hints 100x6 for each lighter set, in place of 90x8 and 80x10 (`pyramidFill` in activeWorkoutStore.ts). Run with the real function: C21, C22. It has a row of its own: F516.
