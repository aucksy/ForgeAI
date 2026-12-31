# Check of the plan against the real films (31 Dec 2026, from 12:00)

Who: a fresh helper who drew nothing and did not write the plan. The words of the spec did not change since 03:35 today.
Short names (C, T, A) are those of design.md.

**Result: 15 PASS, 7 FAIL, 0 OPEN UNTIL JANUARY, 0 NOT PROVEN, of 22.** 8 of the PASS rows are taken over from 07:20 and were not checked again.

Look at this first: the new film cable_pull_through.v8 stands under "Finished", but its shoulders hang in front of the back line under load (row 10). The back itself is flat. In the films I saw, no movement is a clear danger for a beginner.

| # | Scenario | Result | Proof | Old result (07:20) |
|---|---|---|---|---|
| 1 | A repaired clip passes | PASS | Own script on READY: 402 films, 402 keys. 300 have an OK line for exactly this file (fingerprint, 9 points, reader is not the drawer, two sources), 101 are unchanged films of the first look, 1 is the same film under a newer number. The 24 new films (version 8) each have their OK of look 10 and stand in the folder "Finished". | PASS |
| 2 | The checker does not lean on the card of the drawer | FAIL | The order is right now: the logs of both readers of look 10 show app steps, own lines (own-lines.md), then sheet and card, for all 34 films. But the own lines must come from both source links. answers.jsonl says for 21 of the 34 films that the second link was not opened, and for the other 13 that it was "used again". None of the 34 is a one-expert film, so January does not excuse it. | FAIL |
| 3 | The film is judged, not five pictures | FAIL | deadlift, smith_machine_deadlift and hand_gripper are repaired (side pictures, 12 steps). New gaps in look 10: pendlay_row.v8 (camera 100/38), rack_pull.v8 (128/14), stiff_leg_deadlift.v8 (125/10), chest_supported_dumbbell_row.v8 (115/26) had no exact side view; no such picture was opened. muscle_up.v8, 6.9 s with phases, had 12 steps, not 24 (sheet26.jpg). | FAIL |
| 4 | A film made again under the same number | PASS | Not checked again; the result of 07:20 is taken over. | PASS |
| 5 | A doubt about a finished clip | PASS | Not checked again; the result of 07:20 is taken over. | PASS |
| 6 | A repaired clip does not pass | PASS | Not checked again; the result of 07:20 is taken over. | PASS |
| 7 | The one who drew it says OK | PASS | Not checked again; the result of 07:20 is taken over. | PASS |
| 8 | Only one expert is found | PASS | Not checked again; the result of 07:20 is taken over. | PASS |
| 9 | The app's steps and the experts differ | FAIL | Films that differ from a safe step of the app: pistol_squat (no post), cable_woodchop (ends beside the hip, app: opposite knee), plate_front_raise (shoulder height, app: eye level); task 7.20 is open. New, seen by eye, in no word list and no task: cross_body_cable_extension.v2 (pulley over the head, app: shoulder height, start by the opposite shoulder), single_dumbbell_skull_crusher.v1 (stays behind the head, app: above the chest), standing_barbell_overhead_extension.v1 (hands wide, app: close). The other new words wait for January. | FAIL |
| 10 | Back in a hinge | FAIL | Tested again by choice. cable_pull_through.v8, new today: the back is flat (5.0 degrees flatter), but the shoulder joints are 11.9 mm IN FRONT of the spine line at all 11 moments; the rule is at least 6 mm behind. With the old shoulder values (as in v5) the same tool, T/backflat.py, gives 7.1 mm behind. The change for row 12 broke it. rack_pull.v8 19.9, stiff_leg_deadlift.v8 43.2, kettlebell_swing 6.6 mm behind: right. The other hinges were not checked again. | PASS |
| 10b | Back in a squat | PASS | Not checked again; the result of 07:20 is taken over. | PASS |
| 11 | Cable near the neck | PASS | The recipes in which a cable crosses in front of the body did not change since the check of 07:20 (16.7 to 47.6 cm, limit 9), nor did the limit in bar_gaps.py. Of the new films with a cable, incline_cable_fly.v8 and cable_crunch.v8 changed one line (camera); in cable_pull_through.v8 the cable runs behind him between the legs. Not measured again. | PASS |
| 12 | Limits come from an expert | FAIL | Rack pull, calf raise and the source of swing and clean and press are repaired in the CARDS.md files. Not true yet: the films kettlebell_swing.v5 and kettlebell_clean_and_press.v5 were measured at 04:32 and 05:12 with the wider limits, the source came at 08:05; no newer measuring. The swing log still says FAIL (32.01 mm, limit 32). The wide pull-through limit (24 mm) left free_limits.py but still stands in flow_limits.py, the file of the cloud; the new film measures 10.5 mm. | FAIL |
| 13 | Flat, incline and decline bench | PASS | Own script with the formula of design.md on the recipe of every film in READY (for the 6 old films the older recipe): 133 films with a pad, no lying or leaning body over a limit. incline_cable_fly.v8 34 drawn 46, tate_press.v8 flat drawn 11 head-down, three chest-down benches 33 drawn 40 to 43, decline crunches 19 head-down. Six of them also looked at. Seats, rollers and copenhagen_plank (one leg on the bench) do not count. | FAIL |
| 14 | The main muscle is seen | FAIL | 43 films made into 3 pictures at 390 points, 34 of them judged by eye. FAIL: barbell_hip_thrust.v2 only (the plate leaves a thin edge half-way and at the end). The five new films pass, cable_crunch.v8 only just: clear at the start, small half-way, nothing at the end. Weak but seen: single_arm_cable_preacher_curl, superman, wrist_roller, single_arm_cable_front_raise.v1, seated_leg_curl. | FAIL |
| 15 | still works: the 125 clips that passed | FAIL | Better: Git is clean, exactly the 30 named recipes changed today, the two without a task are gone. Old against new bench check on 404 recipes: 376 the same, 28 only get new lines, 0 over a limit. Not true: eight drawing tools changed at 08:12 to 08:25, after the last proof (07:15), and I found no new building of their relatives. Own try in a scratch folder: dumbbell_calf_raise the same; dumbbell_hip_thrust gets another camera (57/6, recipe 90/10); deadlift differs at 64 places and fails 1 of 36 checks. Their films did not change. | FAIL |
| 16 | still works: the clip files for the app | PASS | Own script: 402 films = 402 keys of the app, each `<key>.v<N>.mp4`, square, no sound track. The 24 new films are 960 x 960 with a white edge, and for each the older version lies under parked. | PASS |
| 17 | still works: his folder | PASS | READY 402 = 402 + 0 + 0 in the three folders, the same films by fingerprint. The page says Finished (402), In check (0), Must be drawn again (0); all 402 links exist; the page is newer than the last line of again.jsonl. Read as text, not opened in a browser. | PASS |
| 18 | still works: other cloud work | PASS | Today's 4 runs read from GitHub (52898671410, 52901181934, 52905205066, 52908536437: 38 jobs), at most 8 machines at one time. Release exercise-clips: 20 files, newest 29 Oct. No film on main. The limit was broken on 27 and 28 Dec (23 and 26 machines, 22.8 minutes); that is past and can not be repaired. Since 29 Dec at most 12 (saved list of the chat that draws). | FAIL |
| 19 | Usage of the week reaches 80 percent | PASS | Not checked again; the result of 07:20 is taken over. | PASS |
| 20 | A picture of the other look is still in the app | PASS | Not checked again; the result of 07:20 is taken over. | PASS |
| 21 | One exercise, one film | PASS | 402 films, 402 keys. All 402 were seen by three fresh readers (all-answers.jsonl: 402 "same: yes", 45 sheets), the 24 new ones again in look 10. Own look at 35 films: exercise and equipment fit all. Six of them are done in another way than the steps say; that is row 9. | NOT PROVEN |

No row is "OPEN UNTIL JANUARY": in rows 2, 3 and 9 something else is not true as well, apart from the words of the app and the second expert.

## What changed since 07:20
The old count was 13 PASS, 8 FAIL, 1 NOT PROVEN.
- Better: 13 (all benches drawn right), 18 (the four runs of today used at most 8 machines), 21 (all 402 films were seen by fresh readers).
- Worse: 10 was PASS. The new cable_pull_through.v8 breaks the shoulder part of the rule.
- Still FAIL, but smaller: 2 (the order is right now, the second source is not opened), 3 (the three old films are repaired, five new ones have a gap), 12 (the sources are found, but later than the measuring), 14 (only barbell_hip_thrust is left), 15 (Git is right now; the relatives are not built again).
- Row 9: three more films that do not follow their steps.

## What I did not look at
- 367 of the 402 films by eye. I judged 35 as still pictures, not as running films, and not on a phone.
- The expert pages and videos themselves. For rows 2 and 3 I read the logs of the two readers of look 10, not those of the older looks of 31 Dec.
- Rows 4 to 8, 10b, 19 and 20. In row 10 only 4 hinges; in row 11 no new measuring.
- Row 15: 3 relatives were built, with the normal settings of the tools; the two that differ may have been built with special settings before. The relatives of the free_*.py tools were not built.
- Row 17: the page in a browser. Row 18: the machines of 27 to 30 Dec were not counted again.

## What is still open before a film may go into the app
1. cable_pull_through: draw it again with the shoulders behind the back line and the arms at most 1.2 cm into the chest (row 10). The old v5 has the shoulders right, but it was measured with an arm limit (2.4 cm) that has no source.
2. barbell_hip_thrust: a film in which the plate does not hide the glutes (row 14). The other five films that did not pass in look 10 keep their old film; those five are weak but pass row 14.
3. An exact side view at the lowest point for pendlay_row, rack_pull, stiff_leg_deadlift and chest_supported_dumbbell_row; 24 steps for muscle_up (row 3).
4. The second source opened before the own lines, in each look from now on (row 2).
5. Film or steps: pistol_squat, cable_woodchop, plate_front_raise (task 7.20), and cross_body_cable_extension, single_dumbbell_skull_crusher, standing_barbell_overhead_extension (no task yet) (row 9).
6. Measure kettlebell_swing and kettlebell_clean_and_press again with the source in place; take the 24 mm for the pull-through out of flow_limits.py (row 12).
7. Build the relatives of the eight changed tools again, and bring the tools and recipes of dumbbell_hip_thrust and deadlift together (row 15).
8. In January: the new words of 94 exercises (task 7.11) and the second expert for 64 names (task 7.4).
