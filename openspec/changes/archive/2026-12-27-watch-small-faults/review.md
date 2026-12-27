# Review: watch-small-faults

Reviewer: goldfish-critic, 24 Dec 2026, 9 finds: 0 P0 or P1, 1 P2, 4 P3, 4 P4. Each claim was checked in the code of 053378ab9 before the answer. All 9 are right; the answers to 1 and 8 say what is different from the proposal of the critic. Nothing was built or run.

| # | Size | Find | Answer | Where changed |
|---|---|---|---|---|
| 1 | P2 | With 5 + 4 buttons the old place of "9" saves "9.5" by habit, and the first line gets middles only 30 dp apart | Right (the old "9" starts at 231, there "9.5" would stand). Now 4 + 5 with the proposed numbers. The ends of the second line stay 7.5 px (384 px) to 9.3 px (480 px) from the ring, 7.0 px at the largest text. One thing stays: the old middle of "9" (273) is now the gap between 9 (to 266) and 9.5 (from 274), and the right half of the old "9" is 9.5. No line of five avoids it: its middle button stands at 228 | design 2.2 and T2, X2, owner summary, Risk |
| 2 | P3 | A set is still lost when the phone is away: a failure is an answer too and deletes the kept set | Right (`fail` calls `onResult(false)`). Only a message that reached the phone deletes it, or OK on "Not saved" | design 2.5, 2.6, T5; X5 |
| 3 | P3 | X6 is not true when the watch's copy is old: `resume` ran before the stored items were read | Right (`refresh` answers later than `load`). `resumeHeld` runs after `refresh`, or 2 seconds after the start | design 2.6, T6; X6; impact map |
| 4 | P3 | `K-done-killed` can go red from a faulty test | Right. It copies the loop of `K-done-home`. An app that is ended writes no "stop" line, so the check writes its own mark in the log and measures from it. The part "one more start" is gone | design 2.8 |
| 5 | P3 | X4 cannot be done as written: with no rest running the phone ignores "+15 s" | Right (`RestCard.add` and `addSec` return). The phone's rest still runs in the new words | X4 |
| 6 | P4 | The limit of 5 seconds is not in the middle | Right: 7.5 seconds; what stays on both sides of it is written down | design 2.3, Known limits, T3, T4; spec |
| 7 | P4 | A late answer can delete the kept set of the next Done; a refused text stays on the storage | Right. `drop` compares the Done time, and `read` deletes what it refuses | design 2.4, 2.5, T6 |
| 8 | P4 | The red form of T5 proves nothing | Right: `K-done-killed` on the old app is the red proof. It needs an own run before the red unit tests: a red unit test ends the job `build`, and the watches (`needs: build` in wear-build.yml) then never start | tasks 1.1 and 1.2, T5, Cloud time |
| 9 | P4 | The design width is 456, not 454; the impact map misses a test; two comments name the old grid | Right. The sizes are worked out again from 456 | design 2.2, 2.9, impact map |
