# Review: watch-weight-reps-always

Reviewer: goldfish-critic, 23 Dec 2026, 10 finds, each with file and line. Answers by the coordinator the same hour. All 10 are right. Nothing was built or run.

| # | Size | Find | Answer | Where changed |
|---|---|---|---|---|
| 1 | Blocker | The red test would be green on the old code: the phase stays SENDING until the screen confirms the set | The test calls `LogFlow.confirmed` after the phone took the set, answers the effort question, and compares all four weights at once, so one red does not hide the others | design.md 5, S1 and S2 |
| 2 | Blocker | `RestTapTest` passes `onGo`; `WatchLogRenderTest` uses the fields that go away: no watch test would compile | Both files are in the task | tasks 1.4 |
| 3 | Fix | "Not saved" also hides the boxes, and it stays when he logs that set on the phone | Taken: it goes when the phone names another set or the workout closes | design.md 2 point 8; W11; S7 |
| 4 | Fix | The arrow took a late second tap; now it could log the first set of the new exercise, also after Skip on the effort question | Taken: Done does nothing for one second after "Saved" | design.md 2 point 9; W5; S5 |
| 5 | Fix | "Set 1 of 3" to "Set 1 of 4" loses the words; an unticked set of the old exercise gets them | Taken: the names seen in this workout are kept, and only the part before " of " counts | design.md 2 points 3 and 4; N6 |
| 6 | Fix | The dot was planned inside the set line, whose words must not change | The dot is its own line | design.md 2 point 6 |
| 7 | Fix | Two neighbour specs name the screen that goes | New task | tasks 1.7 |
| 8 | Fix | The requirement was too strong ("Rest over", lock, questions, phone out of reach) | Reworded; the table of screens is complete; two things of today are named as limits | spec.md; design.md 2 and 3 |
| 9 | Fix | No test for W4, W5 and the number that Done sends | S4, S5, S6 | design.md 5 |
| 10 | Note | `LogMath.setsDone` and two comments are left over | They go | design.md 2 point 10 |

Clean answers of the critic: the cause is right (no weight is read); the bottom line of the rest screen and the crown cannot log a set; the line fits by its estimate (275 px, or 315 px with the pill, of about 410 px), and the pictures L48 and L49 must prove it.
