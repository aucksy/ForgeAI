# Design: every exercise clip teaches the right movement

C = D:/Brain/Projects/mettleup-exercise-clips. T = C/clips-2026-12-25/tools. A = tools/exercise-anim.
Detail that this plan links and does not repeat: C/REVIEW-2026-12-27/CHECKLIST.md (9 points), EXPERTS.md (how to learn a movement), experts/*.md (cards), expert-*.jsonl (each repair in words), C/NOT-DRAWN.md (the 203), C/clips-2026-12-25/GROUP-BRIEF.md (quality of a recipe).

## Decisions
1. **Order:** DANGER (groups A, B, C, M), then FIX, then the missing clips: first the 47 of our programs (list at the end of C/NOT-DRAWN.md), then group by group. Cardio and holds come last.
2. **Way of one clip:** expert card, numbers in the tool, laptop checks on all frames, recipe, cloud stills looked at in full size, film, READY as the next version, independent look, again.jsonl, make_folder.py. The older film moves to C/parked. Next version = the highest number that was ever used for the key, plus 1: `lateral_raise` and `incline_dumbbell_press` go on at v7 (the old look had v6), all others at v2.
3. **Who looks:** one helper with fresh eyes per group of at most 12 clips. It gets the app's steps, the two source links and the checklist. It reads the captions of both sources by itself and writes its own start, end and must-not lines. After that it opens the film (12 frames over the loop, 24 for a movement with phases such as a get-up, a clean and press, a burpee, 21s; and the exact side view at the lowest point for each loaded hinge, squat and row) and the card of the drawer. A difference = not OK. It never gets my opinion.
4. **Shoulder blades:** full pull-back (-18 degrees) when the bar lies on the back or hangs in front of a standing body; -10 degrees when the weight starts at the floor. With -18 the arms are about 4 cm too short: the trap bar hung 12 cm over the floor. The spine is straight in both.
5. **Limits:** they change only with a source (spec "Limits come from an expert"). The table below has each old limit that stands in the way of a repair.
6. **Camera for a bench:** what counts is how steep the bench is DRAWN. Formula with bench angle b, turn y, height p: slope = atan2(cos b * sin p * cos y + sin b * cos p, cos b * |sin y|), + = head up. Chest to the camera = sin b * cos y * cos p + cos b * sin p. Measured on all bench recipes on 27 Dec: every clip the experts sent back is drawn 20 to 53 degrees too upright, every passed clip but one at most 16. So the limit is 17, a flat bench at most 31 head-down, a decline at least 10 head-down, a chest clip at least 0.2 to the camera. The last number says where the chest points, not what stands before it: it never replaces the look at the picture (at 65/12 it passes, but the near dumbbell hides the chest). First values (turn/height), proven by the cloud stills; a hidden chest or triceps is a FAIL:

| Bench | Clips | Turn/height | Drawn | Chest to camera |
|---|---|---|---|---|
| Flat, bar | barbell, wide grip, Smith | 157/14 (clip 081, passed) | 30 head-down | 0.24 |
| Flat, dumbbells | press, neutral grip, single arm, fly, floor press (on a mat) | 130/13 | 11 head-down | 0.22 |
| Flat | squeeze press | 62/13 | 7 up | 0.22 |
| Decline 15 | bar, Smith (the post stands beside the chest) | 125/10 | 24 head-down | 0.31 |
| Decline 15 | dumbbell press, fly | 115/10 | 20 head-down | 0.28 |
| Decline 15, triceps | dumbbell and EZ skull crusher | 60/8 | 13 head-down | not asked |
| Incline 30 | bar, Smith, dumbbell, neutral grip | 65/11 | 36 up | 0.37 |
| Incline 30 | fly | 50/11 | 42 up | 0.48 |

Commit 3b7329fcb has 45/8 and 60/8 for the declines (the chest looks away there: -0.05 and 0.01), 157/14 for the flat dumbbells and 55 to 60 for the inclines. Laptop pictures of 27 Dec, 20:28 to 20:37, show it: from the foot side (60 to 77) the near dumbbell hides the chest at the bottom; from the head side (115 to 145) both halves of the chest are seen, and at 130 the bench still looks flat. A bar at 130 would stand behind the post of the rack, so the flat bar stays at 157. Tasks 2.2, 3.1 and 3.2 replace those numbers, in the recipe and in the table `CAM_` of T/presses.py and the turn values of T/smith.py, so the next build does not write the old angles back.
7. **Saving:** a plain `git commit -F <file>` with the files by name. No helper script commits. The head commit of a push has [skip ci]. One push at a time, on the board.
8. **Cloud runs never publish.** The workflow itself uploads to the public release when it is started by hand with its own values. So a run starts only with `T/run.py`, which always sends publish=false and asks for the version. After each film run the list of files in the release "exercise-clips" (name, size, date) is read and must be the same as before. The films of a run can be downloaded from GitHub by anybody who knows the run, because the code is public; nobody is shown the way there.
9. **When the tool and the expert say different things** (overhead press: the expert says the forearms lean 35 degrees, the tool measured 10; Pendlay row: the expert sees a gap of 11 cm, the tool says the bar touches): first an exact side picture of the old clip is drawn and the number printed. The repair follows the picture, and the reason is written in the CARDS.md of the tool. When the picture shows that the tool is right, the pose stays and only the camera changes.
10. **Fingerprint of an OK:** again.jsonl line = {"file", "sha" (first 16 of sha256 of the film), "verdict": OK, FIX, DANGER or LOOK, "by", "drawn_by", "sources": [two links], "points": 9}. make_folder.py takes an OK only with all of these, with by not equal drawn_by, with the sha of the film in READY, and only for the newest version of a key. LOOK = back to "In check now". The 125 clips that passed on 27 Dec keep their OK from the expert files; their sha is written down once. 57 of them name one source: a second source is added before a clip goes to the app (list in C/REVIEW-2026-12-27/one-source.txt).

11. **Pose tests run in the cloud too (added while building, 27 Dec 21:10).** The laptop does one pose test in about 2 minutes, one after the other; about 75 repairs and 203 new clips need more than 1,000 of them. The pose tools T are copied by T/cloudkit.py to A/posekit (no private words, checked by the script); mode "pose" of exercise-clips.yml runs a list of tests, 4 on each machine, at most 20 machines, no Blender, nothing published. The numbers are the same functions as before; one clip measured on both sides must give the same lines. The recipe that passes comes back with the log and is copied to A/specs.

## Limits that change with a source
| Check (bar_gaps.py) | Old limit | New limit | Source |
|---|---|---|---|
| Stiff leg (HANGS stiff) | lean 78 to 95, knees at most 14 and still within 5, bar 16 to 30 cm under the knee joint | lean 68 to 82, knees at most 22 and still within 5, bar 3 to 24 cm under the knee joint (just under the knee to mid-shin) | card "Romanian and stiff-leg deadlift" |
| Calf raise (calf_checks): heel at the start, at the top, whole way, body goes up | -4.5 to -1.5 cm; 5.5 to 9; 7 to 10; 4.5 to 10 | heel 15 to 20 degrees down and 35 to 40 up on a foot of 19 cm: -6.8 to -4.5; 10.5 to 12.6; 15 to 19.5; 8 to 16. From the flat floor: heels rise 10.5 to 12.6 | full stretch and full rise: experts/legs-hinge.md, calf raise (3 experts). The card gives no degrees; 15 to 20 and 35 to 40 are the numbers of our reviewer in expert-legs-hinge.jsonl |
| Cable fly and cable press (pulley_checks): "plates rise as much as the cable is pulled" | plates rest at the start | recipe field `lift0` = 0.06: the rise at the start is taken off, and a new line "plates off their rest at the start, 5 to 8 cm". Without the field nothing changes | cable_chest_press, cable_fly: J2FIT and expert-chest-press.jsonl |
| Cross-body extension (PULLEYS elbow_cross_one) | hand at shoulder height at the start and the end, cable level, elbow may move 24 cm | hand from 2 to 24 cm under the shoulder joint to 45 to 72 under it, pulley 15 to 60 degrees over the hand, elbow still within 4 cm | expert-arms.jsonl 046: Ryan Jewers, Elliott Upton |
| Push-ups (PUSHES): wide, close; new line for the forearm | wide: hand 16 to 30 cm outside the shoulder joint, elbow 58 to 85 degrees open; close: hand 6 to 15 cm inside it; forearm not measured | wide: 12 to 20 cm (hands 72 to 76 cm apart), 35 to 52 degrees; close: 0 to 5 cm inside (hands 36 to 40 cm apart). Forearm at the bottom at most 20 degrees off upright (wide and close 25), the head in front of the hands | expert-*.jsonl 135, 189, 193, 096 |
| Front raise (shoulder_checks): hand at the top | at most 5 cm over the shoulder joint | at most 15 cm over it (experts: 10 to 15 degrees over level) | expert-*.jsonl 086 |
| Curl behind the back (PULLEYS elbow_curl_behind): pulley against the hand | 5 to 88 degrees under the hand | 60 under to 20 over it (pulley at hand height) | expert-*.jsonl 071 |
| Low-to-high fly (PULLEYS fly_low, up1) | hand -22 to +2 cm against the shoulder joint | +5 to +18 cm (chin height) | expert-chest-press.jsonl |
| Rack pull (DEADS rack, lean) | 38 to 58 degrees, made for a bar at the knee | 38 to 67; the knees keep their limit of 56 | The bar starts 5 cm lower now (just under the kneecap, card "Rack pull"). With the arms straight and the shoulders over the bar the body has two ways only: more knee or more lean. 58 degrees would need knees of 65 (worked out from the lengths of legs, trunk and arms) |
| Calf raise at a wall (hand on the wall) | hand at most 10 cm over the shoulder joint | at most 16 cm (about the height of the mouth); wrist and elbow keep their limits | With the full way of the experts the body goes 13 cm up and down, the hand on the wall stays |
| Deadlift, Smith, sumo, trap bar, dumbbell deadlift | stay as they are | the pose is changed until it passes | |

## Repairs by shared cause
| Group | Cause and repair | Clips |
|---|---|---|
| A | DANGER. Round back in the hinge: straight spine, blades as in decision 4, camera from the side. Hips over the knees at the floor (deadlift, Smith); sumo lean about 45; trap bar on the floor; dumbbells to mid-shin; rack 5 cm lower | deadlift, smith_machine_deadlift, dumbbell_deadlift, sumo_deadlift, trap_bar_deadlift, romanian_deadlift, dumbbell_romanian_deadlift, stiff_leg_deadlift, rack_pull |
| B | DANGER. A decline looks like an incline: camera of decision 6 | decline_barbell_bench_press, smith_machine_decline_press, decline_dumbbell_press, decline_dumbbell_fly, decline_dumbbell_skull_crusher, decline_ez_bar_skull_crusher |
| C | DANGER. Front camera (turn 0 to 5, height 15 to 18), hands 5 to 10 cm apart at the end, one foot in front, weights lifted at the start | cable_chest_press |
| M | DANGER for the first. Cable near the throat: front camera and cable over the chest; body 25 cm behind the line of the pulleys | cross_body_cable_extension, cable_rear_delt_fly, single_arm_cable_reverse_fly |
| D | A flat bench looks like an incline: camera of decision 6. Wide grip: elbows at most 60 degrees out. Floor press: a mat, elbows 45 to 50 degrees | barbell_bench_press, wide_grip_bench_press, smith_machine_bench_press, dumbbell_bench_press, neutral_grip_dumbbell_press, single_arm_dumbbell_bench_press, dumbbell_fly, dumbbell_squeeze_press, dumbbell_floor_press |
| E | An incline looks too steep: camera of decision 6 | incline_barbell_press, smith_machine_incline_press, incline_dumbbell_press, incline_neutral_grip_dumbbell_press, incline_dumbbell_fly |
| F | Hip thrust: bench edge under the shoulder blades, camera from the side | barbell_hip_thrust, dumbbell_hip_thrust, smith_machine_hip_thrust, single_leg_hip_thrust |
| G | Overhead press: elbows 10 to 15 cm forward, under the hands; turn 35 to 40 | overhead_press, seated_barbell_shoulder_press, dumbbell_shoulder_press, standing_dumbbell_shoulder_press, single_arm_dumbbell_shoulder_press, smith_machine_shoulder_press |
| H | Push-up: body 10 to 15 cm more forward at the bottom, the chest arrives first | push_up, wide_push_up, close_grip_push_up, decline_push_up |
| I | Calf raise: heels 15 to 20 degrees down, 35 to 40 up; barbell from the flat floor | bodyweight_calf_raise, dumbbell_calf_raise, barbell_calf_raise, smith_machine_calf_raise |
| J | Good morning: bar 4 to 5 cm lower, on the rear shoulders | good_morning, smith_machine_good_morning |
| K | Cable fly: hands meet, weights lifted 5 to 8 cm at the start | cable_fly, low_to_high_cable_fly, single_arm_cable_fly |
| N | Grip too small to see: camera 1.4 times closer | reverse_grip_lat_pulldown, chin_up, weighted_chin_up |
| O | Kickback: trunk 15 to 20 degrees over level, upper arm along the ribs and level | cable_triceps_kickback, two_arm_dumbbell_kickback |
| L | One fault each, words in expert-*.jsonl | face_pull, leg_press, behind_the_back_cable_curl, dumbbell_front_raise, pendlay_row, single_arm_overhead_dumbbell_extension, single_arm_reverse_grip_pushdown, barbell_drag_curl |

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| The drawing tools in T (hinge, presses, smith, cables, pulleys, pushups, relatives) | the 125 clips that passed | still works: the 125 clips that passed | T/many.sh builds all relatives of the changed tool again; zero FAIL and zero Error lines for every relative (a tool writes a recipe only when all checks pass, so no difference in Git alone proves nothing); `git diff --stat` names only the recipes of the task |
| The checks in A/pipeline/forgeanim/bar_gaps.py | every clip of the same movement | still works: the 125 clips that passed | all passed recipes that use the changed function are measured with the old and the new file: same lines, only the new line is added |
| Films in C/READY | clip files for the app (plan clips-from-our-own-site takes them by name) | still works: the clip files for the app | names against the 402 keys, size and white border read by a script |
| C/make_folder.py and again.jsonl | his folder D:/Apps/Exercise Animations | still works: his folder | the run line of make_folder.py |
| Cloud machines | test runs and releases of the other chats | still works: other cloud work | max-parallel 20 in exercise-clips.yml, [skip ci] on the head commit; the release has the same files |

## Who sees what
none: no screen of the app, the panel or HQ changes; only the owner sees the folder.

## Other side
none: no action of a member, a gym or HQ is part of this change.

## Truth of the data
The number of exercises: the list in the app (402). Drawn: films in C/READY. Finished: again.jsonl and expert-*.jsonl, counted by make_folder.py. Nobody counts by hand.
