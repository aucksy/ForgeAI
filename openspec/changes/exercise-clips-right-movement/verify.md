# Check of the plan against the real films (31 Dec 2026, about 07:20 to 07:55)

Who: two fresh helpers, one after the other. Neither drew a film or wrote the plan. "Part 1" = the first helper, "part 2" = the second.
Short names (C, T, A) are those of design.md.
The spec now has 22 scenarios (21 before; the back rule was split into 10 and 10b).

**Result: 13 PASS, 8 FAIL, 1 NOT PROVEN.**

| # | Scenario | Result | Who | Proof | Old result (02:33) |
|---|---|---|---|---|---|
| 1 | A repaired clip passes | PASS | part 1 | Own script: 402 films for 402 keys. 297 have a full later OK (file, fingerprint, reader, drawer, sources), 104 are films of the first look, 1 is the same film as an older version. 0 films without a pass. | PASS |
| 2 | The checker does not lean on the card of the drawer | FAIL | part 1 | The rule covers every look from 31 Dec. The reader's own note says he saw close_grip_bench_press before he wrote his lines. Look 5y (hand_gripper, 02:25) used the old order. Spec words were changed on 31 Dec, openly and with the date; it fails by the new words too. | FAIL |
| 3 | The film is judged, not five pictures | FAIL | part 1 | deadlift and smith_machine_deadlift were judged on 31 Dec without an exact side view; side-view.png holds four other hinges. hand_gripper had 6 steps, not 12. Spec words were changed on 31 Dec, openly; it fails by the new words too. | FAIL |
| 4 | A film made again under the same number | PASS | part 1 | Test on a small copy: a changed film and a new version went to "In check now". | PASS |
| 5 | A doubt about a finished clip | PASS | part 1 | Same test: a LOOK line sent the clip to "In check now". | PASS |
| 6 | A repaired clip does not pass | PASS | part 1 | Same test: FIX and DANGER went to "Must be drawn again". | PASS |
| 7 | The one who drew it says OK | PASS | part 1 | Same test: an OK of the drawer alone stayed in "In check now". | PASS |
| 8 | Only one expert is found | PASS | part 1, tested by part 2 | All 47 films with one expert are on the list of 64, on the page and in the cards. "Safest version" was not judged by eye. swimming.v5 names the same organisation twice. Part 2 tested it again: 64 names, 0 films with one source missing on the list, 47 marks on the page. | FAIL |
| 9 | The app's steps and the experts differ | FAIL | part 1 | Some films do not follow safe app steps. The new words say pistol_squat is shown "without a post", but the app says to hold one. See also cable_woodchop and plate_front_raise. This comes from the word list, not from the films. | FAIL |
| 10 | Back in a hinge | PASS | part 1 + 2 | Part 1: all 15 hinge recipes pass (5.0 degrees flatter, shoulders 6.6 to 43 mm behind). Part 2: an exact side view at the lowest point exists for all 8 bent-over rows; each back is flat by eye. For one_arm_dumbbell_row, meadows_row and t_bar_row it is only a sketch, two of them older than the recipe; the spine values did not change since. | NOT PROVEN |
| 10b | Back in a squat (new since 02:33) | PASS | part 1 + 2 | Part 1: 33 recipes show 0.0 at the worst joint. Part 2: 40 squat, split squat, lunge, step-up and leg press recipes run again: 0.0. walking_lunge: backflat.py stops at its loop test (he walks 1 m forward), not at the back. Own script on its 5 poses: no spine joint is bent, 0.0. | part of row 10 |
| 11 | Cable near the neck | PASS | part 2 | Measured again with the tools and an own script. Cables that cross in front: rear delt fly 16.9 cm, Y raise 16.7, single-arm reverse fly 18.6, cross-body extension 30.1 (log), woodchop 37.8, seated rear delt fly 36.1, crossed lateral raises 47.6 or more. Limit 9 cm. Pallof press 28.0. Measured at 13 to 23 moments, not in every frame. | NOT PROVEN |
| 12 | Limits come from an expert | FAIL | part 1, tested by part 2 | Three arm-into-chest limits were loosened on 31 Dec: swing 22 to 32 mm, clean and press 20 to 30, pull-through 12 to 24. Part 2 read the same values in T/free_limits.py (03:14). The card is later and says the pull-through has "no own source". Task 7.6 does not name them. | FAIL |
| 13 | Flat, incline and decline bench | FAIL | part 2 | Own script with the formula of the plan on every recipe with a pad (130). Two films break it. incline_cable_fly.v2 (camera 20/20): a 34 degree bench is drawn at 70, 36 too upright (limit 17); by eye it looks like an upright chair. tate_press.v2 (150/24): 35 degrees head-down (limit 31). The rest holds; flat_bench_cable_fly is now 26, close_grip_bench_press 2. | FAIL |
| 14 | The main muscle is seen | FAIL | part 2 | Judged by eye: 24 films at 260 points, 4 of them also at 390. Fail: barbell_hip_thrust.v2 (plate hides the glutes half-way and nearly at the end), machine_lateral_raise.v2 (rollers hide the shoulder half-way and at the end). Very weak: cable_crunch.v7 and hip_adduction_machine.v1 (thin strips, nothing at its end). close_grip_bench_press.v5 is good now. | FAIL |
| 15 | still works: the 125 clips that passed | FAIL | part 2 | 0 of the 104 recipes of the first look changed since commit 123774717. Run again: drawing code 3 of 3 the same, checks 5 of 7; barbell_front_raise has a changed limit (5 to 15 cm, in design.md), bent_over_cable_rear_delt_raise ran on a newer tool recipe. Not true: smith_machine_row and single_arm_cable_pushdown differ in Git and no task names the change. | NOT PROVEN |
| 16 | still works: the clip files for the app | PASS | part 2 | Own script on all 402 films: 402 keys = 402 keys of the app, one film each, 960 x 960, white edge, no sound track. 37 replaced films (11 of 27 Dec, 26 with a later OK) are all under parked. 120 films have an older number that is not there; by the lists, those never stood in READY. | PASS |
| 17 | still works: his folder | PASS | part 2 | READY 402 = 402 + 0 + 0 in the three folders. The page says Finished (402), In check (0), Must be drawn again (0); its 402 film links all exist, and the 402 films are the same files as in READY (compared by finger print). The page was read as text, not opened in a browser. | PASS |
| 18 | still works: other cloud work | FAIL | part 2 | Counted again from the saved job list (202 runs, 2,626 jobs): 23 machines at one time on 27 Dec and 26 on 28 Dec, 22.8 minutes over the limit of 20; since 29 Dec at most 12. The rest holds: only exercise-clips in the last 400 runs of the branch, release exercise-clips has 20 files, newest 29 Oct, no film on main. | NOT PROVEN |
| 19 | Usage of the week reaches 80 percent | PASS | part 2 | The owner's words are in the saved chats: "Keep working till 99%" (29 Dec, 20:24). STATE.md: 80% at 18:27, no reader until 20:27; one cloud run began in between, from a list started at 79%. Groups are saved there. The exception was added to the spec on 31 Dec, after the work, with words and dates: honest. | FAIL |
| 20 | A picture of the other look is still in the app | PASS | part 2 | Tag v0.89.0 holds commit da71e6f78: 38 picture files of 13 exercises were replaced under the same names. I looked at the 25 start and end pictures from the tag: all in our own drawn style (here on dark, with an orange shirt), each fits its exercise. | PASS |
| 21 | One exercise, one film | NOT PROVEN | part 2 | 402 keys, 402 films. By script the equipment fits the app for all 402. Seen by eye: about 50 films, exercise and equipment fit. The other 350 rest on the looks of others. preacher_curl and machine_bicep_curl are the same film (both machine, fits both). overhead_squat shows the stick of step 1, not a barbell; pistol_squat shows no post. | PASS |

No movement that can hurt a beginner was found. Part 1 did not judge films by eye; part 2 saw about 50.

## What changed since 02:33
The old count was 9 PASS, 8 FAIL, 4 NOT PROVEN of 21.
- Better: 8, 10 (with the new row 10b), 11 and 19 are PASS now.
- Row 15 was NOT PROVEN and is FAIL. The passed films are safe: their recipes did not change. The reason is two changed recipes without a task.
- Row 18 was NOT PROVEN and is FAIL: the machines were counted, and there were too many on 27 and 28 Dec.
- Row 21 was PASS and is NOT PROVEN: this check asks for own proof for all films, and about 350 were not seen.
- Row 14: close_grip_bench_press is repaired. barbell_hip_thrust is a new find.
- Row 13: flat_bench_cable_fly is repaired. incline_cable_fly and tate_press are new finds; the first look for this row did not name them.
- Still FAIL: 2, 3, 9, 12.
- Words of the spec changed on 31 Dec so that they fit what was done: rows 2, 3, 10 and 10b, 12, 19. The text says so openly, with dates. Rows 2, 3 and 12 fail by the new words too.

## What we did not look at
- About 350 films by eye. The others were seen as 3 still pictures each, small (200 to 390 points), not as a running film.
- "The safest version" of the films with one expert (row 8), and the expert sources themselves.
- Row 11: 13 to 23 moments of a film, not every frame.
- Row 13: seats and pads that a script does not know by their name. Seated films (concentration curl, seated raises) are not counted as a lying or leaning body, nor copenhagen_plank (one leg on the bench, drawn 42 degrees head-down).
- Row 15: only 3 recipes with the drawing code and 7 with the checks; the full list of 104 was not run again. Whether all relatives of each changed tool were built again was not tested.
- Row 17: the page in a browser. Row 18: the job times come from a list that the chat that draws saved from GitHub; a guard on this laptop stopped the reading of single runs.
- Row 19: the usage after the reset of 30 Dec, 16:30.

## What is still open before a film may go into the app
1. New camera and new look: incline_cable_fly, tate_press (row 13); barbell_hip_thrust, machine_lateral_raise (row 14). Decide on cable_crunch and hip_adduction_machine.
2. Words and films that do not agree: pistol_squat, cable_woodchop, plate_front_raise (row 9), and overhead_squat (stick or barbell). The new words of 86 exercises must come with the films (task 7.11).
3. A second expert for the 64 names of one-source.txt (task 7.4).
4. An expert source, or the old limit, for the three limits of 31 Dec (swing, clean and press, pull-through), beside the two of task 7.6.
5. deadlift, smith_machine_deadlift: a look with an exact side view. hand_gripper: a look with 12 steps. close_grip_bench_press and hand_gripper: own lines before the film (rows 2 and 3).
6. The changes in smith_machine_row.json and single_arm_cable_pushdown.json: take them back or name them in a task (row 15).
7. Somebody who did not draw them looks at the 350 films for "same exercise, same equipment" (row 21).
