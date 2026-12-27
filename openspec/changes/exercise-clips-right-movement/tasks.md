# Tasks: every exercise clip teaches the right movement
Short names (C, T, A) and the groups: design.md. "Way" = decision 2 there. Each clip task ends with: laptop checks PASS on all frames, cloud stills looked at, film in C/READY as the next version (older film in C/parked), independent look OK in C/REVIEW-2026-12-27/again.jsonl. Cloud runs only with T/run.py (decision 8).

## 1. The folder tells the truth, checks get wider
- [ ] 1.1 A/pipeline/forgeanim/bar_gaps.py (hinge_frame, hinge_checks), A/pipeline/bar_check.py, T/hinge.py: two new numbers. (a) "back bulge against standing (m)": skin points of the back with |x| under 15 mm between the hip joint and the base of the neck; largest distance from the straight line through the first and the last of them; minus the same number of the body in its rest pose. (b) "shoulders forward against standing (m)": shoulder joint in front of the line hip to neck, minus the same number in the rest pose. Print both for the 9 old recipes of group A, for good_morning.v1 and barbell_row.v1 (their backs passed), and for a standing body with the blades at -10 and at -18. Limit = the middle between the worst passed one and the best flagged one, written into T/../hinge/CARDS.md before the repairs. Then the limits run unchanged on 4 recipes that did not set them: pendlay_row, smith_machine_row, reverse_grip_barbell_row, dumbbell_bent_over_row; a FAIL there goes to task 2.0. When the two sets overlap, the number becomes a print without a limit and the side picture of task 2.1 is the only judge. Proof: test output with 15 lines, FAIL on the old recipes, PASS on the two passed ones. Scenario: Back in a hinge
- [ ] 1.2 A/pipeline/forgeanim/bar_gaps.py (one function camera_checks, called for each recipe with a lying or leaning pad: bench_checks, ext_checks, pulley_checks, seat_checks), A/pipeline/bar_check.py, T/presses.py, T/pulleys.py: camera of the recipe goes in; lines with the formula of design decision 6: "bench drawn more upright than it is, at most 17 deg", "flat bench drawn head-down, at most 31 deg", "decline drawn head-down, at least 10 deg", "chest to the camera, at least 0.2" (only when the main muscle is the chest). Proof: test run on commit 123774717 says FAIL for every clip of groups B, D and E; on 3b7329fcb FAIL for wide_grip_bench_press, dumbbell_floor_press and the 4 declines with a chest; FAIL for flat_bench_cable_fly and incline_cable_fly, which task 3.9 draws with a lower camera. Scenario: Flat, incline and decline bench
- [ ] 1.3 A/pipeline/forgeanim/bar_gaps.py (pulley_frame, pulley_checks), T/pulleys.py: "cable that crosses the body in front, to the skin of the neck, nearest, over 0.09 m". Crosses = x of wheel and x of hand have different signs in that frame, and the crossing point is in front of the trunk. Proof: test output with this number for all recipes of T/pulleys.py; FAIL for cross_body_cable_extension, cable_rear_delt_fly and single_arm_cable_reverse_fly. A passed clip that fails goes to task 2.0. Scenario: Cable near the neck
- [ ] 1.4 C/make_folder.py: rules of design decision 10 (fingerprint, by, drawn_by, two sources, LOOK, newest version only). C/REVIEW-2026-12-27/sha-27dec.json holds the fingerprints of the 125 passed films. The line of alternating_dumbbell_curl.v1 in again.jsonl gets the new fields. lateral_raise.v1 passed: its film goes to READY again as v7 with its OK, and v1 to C/parked (design decision 2). Proof: test run says 125 finished before the LOOK lines; with a changed film, a line without drawn_by and a second version: each one lands in "In check now". Scenario: A film made again under the same number
- [ ] 1.5 T/compare_checks.py (new, short): runs A/pipeline/forgeanim/bar_gaps.py of commit 123774717 and the new one on all passed recipes that use hinge_checks, bench_checks, ext_checks and pulley_checks (background run, check=4, one after the other). Proof: test output: same lines, only the new ones added. Scenario: still works: the 125 clips that passed

## 2. Repairs, DANGER
- [ ] 2.0 Second look at finished clips with an open doubt: dumbbell_squat, air_squat, box_squat, diamond_push_up, incline_dumbbell_skull_crusher (drawn 21 degrees too upright), barbell_preacher_curl, single_arm_cable_pushdown, dumbbell_bent_over_row, dumbbell_upright_row, dumbbell_pullover, and each passed clip that fails 1.1 to 1.3. LOOK lines in C/REVIEW-2026-12-27/again.jsonl first, so the folder shows them "In check now"; then an exact side view of the lowest point and an independent look. A clip that is not OK joins its group of section 3. Proof: lines in again.jsonl and side pictures. Scenario: A doubt about a finished clip
- [ ] 2.1 Group A: T/hinge.py and T/smith.py, recipes A/specs/<key>.json of the 9 clips, numbers of design decisions 4 and 5. Proof: checks PASS, exact side picture of each at the bottom shows a straight back
- [ ] 2.2 Group B: CAM_ in T/presses.py, turn values in T/smith.py, A/specs of the 6 clips, camera of design decision 6 (4 at 115/10, 2 at 60/8). When the arm or the post hides the chest of a bar clip in the still, 120/10. Proof: cloud pictures show the head under the hips and an orange chest, for the skull crushers an orange triceps
- [ ] 2.3 Group C: T/pulleys.py (field lift0, limits table) and A/specs/cable_chest_press.json. Proof: checks PASS, both cables get longer in the picture
- [ ] 2.4 Group M: T/pulleys.py and T/cables.py, A/specs of the 3 clips. Proof: check of 1.3 PASS and pictures from the front

## 3. Repairs, FIX
- [ ] 3.1 Group D: CAM_ in T/presses.py, turn values in T/smith.py, A/specs of the 9 clips, camera of design decision 6; T/relatives.py for wide_grip_bench_press, T/presses.py for the pose of dumbbell_floor_press. Proof: check of 1.2 PASS, cloud pictures show a level bench, elbow angle of A/pipeline/measure_press.py in the test output
- [ ] 3.2 Group E: CAM_ in T/presses.py, turn values in T/smith.py, A/specs of the 5 clips, camera of design decision 6. Proof: check of 1.2 PASS and cloud pictures
- [ ] 3.3 Group F: T/hipthrust.py, A/specs of the 4 clips; the place where the back touches the bench is measured first. Proof: test output "bench edge to shoulder blade" and pictures
- [ ] 3.4 Group G: side picture first (design decision 9), then T/presses.py, T/shoulders.py, T/smith.py, A/specs of the 6 clips. Proof: test output elbow in front of the shoulder line and forearm off upright under 12 degrees, pictures
- [ ] 3.5 Group H: T/pushups.py, A/specs of the 4 clips. Proof: test output chest lower than the face at the bottom, pictures
- [ ] 3.6 Groups I and J: T/hinge.py, calf limits of the table, A/specs of the 6 clips. Proof: test output foot angles and place of the bar, pictures
- [ ] 3.7 Groups K, N and O: T/pulleys.py, T/pullups.py, T/hinge.py, A/specs of the 8 clips. Proof: test output hands meet, trunk angle; pictures
- [ ] 3.8 Group L: A/specs of the 8 clips, repair words in C/REVIEW-2026-12-27/expert-*.jsonl; pendlay_row with a side picture first (design decision 9). Proof: checks PASS and pictures
- [ ] 3.9 The 5 clips in check now and the 14 recipes that exist without a film (stars in C/NOT-DRAWN.md; section 4 leaves them out). Proof: cards in C/REVIEW-2026-12-27/experts/new.md and pictures

## 4. Missing clips (list and numbers: C/NOT-DRAWN.md)
- [ ] 4.0 The 46 clips of our programs without a recipe (list at the end of C/NOT-DRAWN.md; zottman_curl is in 3.9), in the order of that list: A/specs, cards in C/REVIEW-2026-12-27/experts/new.md. Proof: checks PASS, pictures. The tasks below are what is left of each group after this one
- [ ] 4.1 Machines and calves for the legs: A/specs, cards in experts/new.md. Proof: checks PASS, pictures
- [ ] 4.2 Squat, lunge and step: A/specs, cards in experts/new.md. Proof: checks PASS, pictures
- [ ] 4.3 Hinge and row, back extension: A/specs, cards in experts/new.md. Proof: checks PASS with 1.1, pictures
- [ ] 4.4 Hanging from a bar, dips: A/specs, cards in experts/new.md. Proof: checks PASS, pictures
- [ ] 4.5 Machines for the upper body: A/specs, cards in experts/new.md. Proof: checks PASS, pictures
- [ ] 4.6 Cables, triceps and press: A/specs, cards in experts/new.md. Proof: checks PASS with 1.3, pictures
- [ ] 4.7 Curl and forearm: A/specs, cards in experts/new.md. Proof: checks PASS, pictures
- [ ] 4.8 Crunch and sit-up, hips and legs on the floor: A/specs, cards in experts/new.md. Proof: checks PASS, pictures
- [ ] 4.9 Plank and push-up: A/specs, cards in experts/new.md. Proof: checks PASS, pictures
- [ ] 4.10 Carry, whole body and cardio: A/specs, cards in experts/new.md. Proof: checks PASS, pictures

## 5. Close
- [ ] 5.1 C/make_folder.py after each group. Proof: its run line in C/last-count.txt (test: the three numbers add up to the newest films in READY). Scenario: still works: his folder
- [ ] 5.2 A page for his own look, each clip beside its expert video with "Right" and "Wrong": D:/Apps/Exercise Animations/WATCH ALL.html. Proof: picture of the page
- [ ] 5.3 docs/system-map/gaps.json: tools/exercise-anim is known. Proof: the archive check (ci)
- [ ] 5.4 A fresh agent runs openspec-verify-change and writes verify.md, one row for each scenario. Proof: review with PASS rows

## Open from build
