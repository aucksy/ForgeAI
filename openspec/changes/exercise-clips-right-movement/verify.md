# Check of the plan against the real films (31 Dec 2026, 23:10 to 23:30)

Who: a fresh helper who drew nothing and did not write the plan. Short names (C, T, A, P) are those of design.md.

**Result: 19 PASS, 2 FAIL, 1 OPEN UNTIL THE APP, 0 NOT PROVEN, of 22.** 9 of the PASS rows rest in full (19, 20) or in part (5, 10, 10b, 11, 13, 14, 21) on the older checks; each says so.

Look at this first:
1. No film that I saw is a clear danger for a beginner. Both FAIL rows are missing proof, not a wrong movement that somebody saw.
2. seated_rear_delt_fly.v11: T/backflat.py measures a back that is 12 degrees ROUNDER than standing, with weights in the hands. It was so before today. No rule names this exercise and no reader called it a fault, but its back should be made flat (see row 10).
3. 114 films must not go into the app before their new words (row 9).

| # | Scenario | Result | Proof | Result at noon |
|---|---|---|---|---|
| 1 | A repaired clip passes | PASS | Own script on READY: 402 films. 344 have an OK line for exactly this file (first 16 signs of sha256, 9 points, two different sources, reader is not the drawer). 58 are unchanged films of the first look, with the fingerprint of 27 Dec and two links each. 0 problems. All 21 films that are new since noon (v9, v10, v11) are among the 344. | PASS |
| 2 | The checker does not lean on the card of the drawer | PASS | Read from the work logs of all 8 readers of looks 11 to 14, not from their own words: in each log the own lines (own-lines.md) are written before the first picture sheet or card is opened: 0 times too early. The logs show that each reader opened expert pages in the same session. T/sources_left.py: 0 films left. Small: for weighted_russian_twist.v3 (look 7b) the second page was opened for v2 and used again. | FAIL |
| 3 | The film is judged, not five pictures | FAIL | The five gaps of noon are closed: look 11 opened exact side pictures of pendlay_row, rack_pull, stiff_leg_deadlift and chest_supported_dumbbell_row, and muscle_up had 24 steps. The sheets have 12 steps. New gap: in looks 12, 13 and 14 no reader opened an exact side view (0 in 7 logs, none in the folders). Missing for the rows barbell_row.v11, reverse_grip_barbell_row.v11, dumbbell_bent_over_row.v10, smith_machine_row.v10, one_arm_dumbbell_row.v1, chest_supported_t_bar_row.v1, seated_cable_row.v1, straight_bar_cable_row.v1, wide_grip_cable_row.v1 and the squats smith_machine_squat.v10, dumbbell_squat.v2, dumbbell_split_squat.v1, smith_machine_split_squat.v1. Their cameras stand 25 to 50 degrees away from the side. | FAIL |
| 4 | A film made again under the same number | PASS | Checked again: all 402 fingerprints fit their OK. One film for each key. Two keys have a newer version that did not pass (cable_pull_through.v8, seated_knee_tuck.v11); neither is in READY. | PASS |
| 5 | A doubt about a finished clip | PASS | Taken over from noon; the rule in make_folder.py is the same. The 11 films that look 12 doubted are all replaced by a film with its own OK. | PASS |
| 6 | A repaired clip does not pass | PASS | Look 13 said FIX for 6 films, look 14 for 1. None of these 7 files is in READY. Six came back as v11 and were looked at again. seated_knee_tuck stays v10, which has its own OK of look 13. | PASS |
| 7 | The one who drew it says OK | PASS | Checked again by the script of row 1: in no line are "by" and "drawn_by" the same. | PASS |
| 8 | Only one expert is found | PASS | one-source.txt is empty, the page shows 0 films with one expert. Small: 23 cards in the folder experts still say ONE EXPERT SO FAR; that is old text now. | PASS |
| 9 | The app's steps and the experts differ | OPEN UNTIL THE APP (task 7.11) | The new steps are written: 156 steps of 114 exercises, the longest has 110 letters. The waiting list and the page name the same 114. The six films of noon (pistol_squat, cable_woodchop, plate_front_raise, cross_body_cable_extension, single_dumbbell_skull_crusher, standing_barbell_overhead_extension) seen by eye beside their new steps: they fit. So do the 8 films of row 14. The app still has the old steps. Task 7.11 says 154 steps of 112 exercises; that number is old. | FAIL |
| 10 | Back in a hinge | PASS | T/backflat.py today: cable_pull_through (v5 again) 5.0 degrees flatter, shoulders 7.1 mm behind; single_leg_romanian_deadlift 8.5; rack_pull 19.9; stiff_leg_deadlift 43.2; kettlebell_swing 6.6; kettlebell_clean_and_press 8.2 mm behind; no joint bent forward. Rows: their recipes bend no joint of the spine, the trunk only turns as one piece; the side pictures of the older check still count, because no spine value changed (reverse grip leans 5 degrees more). That no reader saw them from the side is row 3. Not in the list of this rule, but measured: seated_rear_delt_fly, 12.0 degrees rounder (4 at each of three joints), shoulders 22.6 mm in front. T/precheck.py does not look at this name. | FAIL |
| 10b | Back in a squat | PASS | New measure for the two squats that changed: smith_machine_squat 5.0 degrees flatter than standing, overhead_squat 0.0. The others are taken over from noon: their recipes did not change. | PASS |
| 11 | Cable near the neck | PASS | One film with a cable across the front is new, bent_over_cable_rear_delt_raise.v11: its log says the cable stays 18.3 cm from trunk and legs, and it runs low, far under the neck. The others are taken over from noon (unchanged). | PASS |
| 12 | Limits come from an expert | PASS | The sources of swing and clean and press stood in A/hinge/CARDS.md at 12:43, the new measuring is of 13:50 (run 52929904864). The 24 mm of the pull-through is gone from free_limits.py and from flow_limits.py. No file of the checks in Git changed since noon. Open and honest: the films miss some limits by a little (swing 32.08 mm, limit 32; clean and press 2 lines), and the arm of cable_pull_through.v5 lies 2.2 cm in the chest (general rule 1.2). The limits were not made wider for it. | FAIL |
| 13 | Flat, incline and decline bench | PASS | New since noon, by the formula of design.md: barbell_hip_thrust (76/7) flat bench drawn at 2 degrees; back pad of arnold_press and dumbbell_shoulder_press 84 for 80. All inside the limits, also by eye. The rest is taken over from noon. The recipe camera equals T/cameras.json for every name in that file. | PASS |
| 14 | The main muscle is seen | PASS | All 21 new films looked at by eye at the start, half-way and at the end, 8 of them at 390 points, 13 at 260. barbell_hip_thrust.v11: the glutes are seen in all three. seated_knee_tuck.v10: belly seen at the start and half-way, hidden at the end (two of three is enough). Seen but weak: bird_dog, lying_cable_curl, single_leg_romanian_deadlift, and the rear shoulder at the end of the three rear shoulder films. Films without a change are taken over from noon. | FAIL |
| 15 | still works: the 125 clips that passed | FAIL | The gap of noon was closed at 14:13: 247 recipes built again and compared (A/plan7/relatives-31dec.txt). After that ten drawing tools changed again, from 16:59 to 23:00: free_cables, free_clips, free_core, hinge, hipthrust, presses, pulleys, shoulders, smith, squats. No newer proof exists. Relatives take values from the changed ones (pendlay_row and smith_machine_row from barbell_row, two_arm_dumbbell_kickback from rear_delt_fly, smith_machine_hip_thrust from barbell_hip_thrust). The old values were written in by hand, which looks right, but nobody built them. Good: Git shows only recipes that a task names; one of them, seated_knee_tuck.json (camera back to 56/8), is not saved in Git yet. | FAIL |
| 16 | still works: the clip files for the app | PASS | 402 films = 402 keys of the app, each `<key>.v<N>.mp4`, 960 x 960, no sound track. For all 21 new films an older version lies in parked. White ground seen by eye. | PASS |
| 17 | still works: his folder | PASS | WATCH ALL.html read as text: 402 cards, all "finished", exactly two different links on each card, each film on the page is the film of READY by fingerprint. Folders 402, 0, 0. The page is newer than the last review line and the last words. Not opened in a browser. | PASS |
| 18 | still works: other cloud work | PASS | 11 film runs since noon, all green, never two at one time. The workflow lets at most 20 machines run at once (6, 20 and 12 in its three parts). Nothing of the drawing folder came to main. Release exercise-clips: 20 files, newest 29 Oct. The machines were not counted one by one. | PASS |
| 19 | Usage of the week reaches 80 percent | PASS | Taken over from noon: no new film can change it. | PASS |
| 20 | A picture of the other look is still in the app | PASS | Taken over from noon: no new film can change it. | PASS |
| 21 | One exercise, one film | PASS | 402 films, 402 keys. The 21 new films show the same exercise and equipment as the steps, by eye. The others are taken over from noon. | PASS |

## The 8 films that were looked at closely (390 points, film beside the steps)
- rear_delt_fly.v11: trunk nearly level, both arms go out to the sides. Fits the new steps. Right.
- bent_over_cable_rear_delt_raise.v11: machine beside him, far hand, arm goes away from it. Fits. Right.
- reverse_grip_barbell_row.v11: bent about halfway, near hand seen with the palm up, bar to the belly. Fits. The view still makes him look a little more upright than he is.
- barbell_hip_thrust.v11: the bench reads as flat and across behind him. The plate hides the near hand; step 2 says how to hold the bar.
- smith_machine_squat.v10: feet a little in front, thighs level, front thighs clear. From the front one can not see that the bar lies on the back and not on the neck; step 1 says it.
- reverse_crunch.v11: knees stay bent, the hips roll up from the mat. The lift is small but seen. Fits.
- arnold_press.v10: palms to him at the start, forward at the top, forearms upright half-way. Fits.
- seated_knee_tuck.v10: feet stay in the air, knees come to the chest. Fits.

## What would close the open rows
1. Row 3: exact side pictures (90/0) of the 13 named films at the lowest point, from the recipes, and a fresh reader who looks at them; a line for each in again.jsonl.
2. Row 15: build the relatives of the ten tools again, compare with T/relcheck.py, keep the output in A/plan7. Save seated_knee_tuck.json in Git.
3. Row 9: task 7.11, with the app. The number in the task must say 156 steps of 114 exercises.
4. Outside the rules, but better before the app: seated_rear_delt_fly with a flat spine (now +4 at spine01, spine02 and spine03), new film, new look; and its name added to T/precheck.py.

## What I did not look at
- 374 films by eye. I saw 28 (the 21 new ones, the six of row 9 and cable_pull_through) as still pictures, none as a running film on a phone.
- The expert pages themselves. I saw in the logs that they were opened, not if each quote is right.
- The relatives of row 15: I read the tools, I did not build.
