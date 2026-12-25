# Review: R-1154, a simpler exercise card (goldfish-critic, 24 Dec 2026)

**After this review (24 Dec 2026) the plan was split in two.** Part 4, the rule for the reps, is the change `one-rule-best-of-three` (R-1155). The answers to A1, A2, A3, B8, B9, C1, C2, C3 and C5, and the notes R1 to R12, now live there. For R-1154 count: A4, A5, A6, B1 to B7, B10 and C4. A3 counts here for the switch-off box only ("Previous 800 kg for 2 sets"). Two texts changed with the split: a step back says "so the weight goes down." and the X and the "i" can stand together when a tip is open and a reason about one set still waits (design X6).

Verdict of the critic: not ready. 6 A, 10 B, 5 C. Each point was checked in the code of this folder on 24 December 2026. The answers stand in proposal, design, spec, tasks and examples.md.

| # | Finding | Answer |
|---|---|---|
| A1 | A step back after a new rep range asks for the impossible: 100 kg × 5, 5, 5 twice, range 12 to 20, gives 90 kg × 12 | True once the block "R-660 (B)" is gone (today that block gives 90 × 8). Repaired: each set aims for the smaller of the range bottom and the predicted reps (R3b, rows 40, 42, 43, 44) |
| A2 | `bestSets` leaves out every pyramid, also the newest workout; an assisted pyramid with no help gives NaN or a crash | True (rule A2zero reaches `plusOne` with a pyramid; other pyramids never do). Repaired: the newest workout always counts (R2, rows 48 to 50, a test on every goal) |
| A3 | Previous counts only the sets on the card, and there is no yes for it | **Wrong about the yes:** removal question 2 told him "their Previous will count only the sets on the card", and he said yes on 12 Dec 2026. Right about the words: the box now says "for 2 sets", "Previous total beaten!" never shows with fewer sets, and the plan always reads the whole previous workout (R7, T17 to T19, row 51) |
| A4 | Switch off, but the rows still suggest after a tick (`sameSetHint`) | True, and the repair needs one step more: without `sameSetOf` the row copies the row above (11 in place of 9). So with the switch off a row returns its own previous set (S3, rows 72 and 73) |
| A5 | Six kinds of tips have no key, so they cannot be closed | True: when such a reason covers every set, `boxWhy` makes it a note of the box. All 12 kinds have a key, and a new kind without one stops the type check (X3) |
| A6 | "Weight step" and "Reps to aim for" are hidden with the switch off | True, against D28. Both stay visible; the caption says that Weight step waits (S9, T12) |
| B1 | The squat at 9, 9, 9 in 12 to 20 hits the old one-workout rule, so the phone flow never sees its words | True (9 is under 12 − 2). The fixture has 11, 11, 11, and the old rule gets its own new words until part 4 (T21) |
| B2 | Task 1.4 misses two flows; the search finds no heads | True. Both are named with their lines, and also `uat-rel-r791-c-after-life.yaml` and line 100 of `ios-r951-active.yaml`. A second search reads every head |
| B3 | `tinyDateWithYear` adds the year; the pattern of the test does not allow it | True. The pattern allows it, and the spec has a scenario |
| B4 | The coach's card loses "off" and could say "increase" | True. `off` travels with the saved card, the action becomes "hold" (the tool says "none"), and the offline coach lists the exercises (S6, S8) |
| B5 | The phone widget drops free Targets, so its lines vanish | True. A line with the previous numbers alone, and `refreshWidgets()` on the switch (S11, T25) |
| B6 | "New weight 105 kg" would stand under "TOTAL OF ALL SETS" in See exercises | True. The weight has its own line above the heading (W6, T7) |
| B7 | Profile "Next" uses only the 'up' value and says "450 kg less than previous" | True. Every `lower` value counts, and new words with no arrow down (W7, R8, T23) |
| B8 | `lower` is decided before the rows are added up | True. `planOnCard` decides it last, from the rows on the card (R8) |
| B9 | No test that an open row never passes its planned goal | True; the code does it already with `Math.min(goal, ...)`. Test in task 4.3 |
| B10 | An X inside an accessible block cannot be tapped on an iPhone | True. The label and the test name stand on the text blocks, the X beside them; an iPhone step taps it (X8, task 2.5) |
| C1 | `best:` keys push other closed tips out | True. Only the newest one is kept (X4) |
| C2 | Two notes go away that his yes does not name | True. "2 sets planned, 3 in the previous workout, ..." stays with a true ending (T19); "The sets left can't reach the target ..." stays word for word, at the same moments (R6, R10). So the card has seven kinds of tips, not five |
| C3 | No words for the coach's reason after a bad day; "Add 4 reps to sets 1, 2 and 3" | True. T22 (R12) |
| C4 | The "i" opens reasons about some sets, but nothing hides them again | True. The X hides them, the "i" is back (X6) |
| C5 | The 6-week end of the 3 workouts is a decision of mine that he cannot see | True. It stands in the owner summary with its reason |

**Added while checking the points:** assisted moves and added weight have no known body weight, so R3b counts one step as 2 reps there (question 5 for the coach); the bounce-back line also shows on a move without totals (`targetWhy`); one more note goes with removal 2, "Even with 2 extra reps a set ...", because it speaks of the removed reps.

**Not decided here:** the two questions in the owner summary, and his yes to the look.

## 25 December 2026: the pictures

The main manager and this chat read the 14 pictures of run 51767855143. Four small faults, each answered in design.md: W8 (a word alone on a line), W9 (two words for one thing), X10 (the "i" takes room from the head), S12 (a sentence that says more than the page shows). No number and no journey changes with them, so no second critic ran.
