# Review of the plan (goldfish-critic, 27 Dec 2026, 20:20 to 20:25)
First verdict: not ready, 16 finds. I checked each find in the files before I changed the plan.

| # | Find | Checked | Answer in the plan |
|---|---|---|---|
| 1 | The drawer writes the card that the checker uses | true | design 3: the checker learns from both sources first; spec scenario |
| 2 | Five pictures are not the film | true (clip 069 was judged wrong from 5 pictures) | design 3: 12 or 24 frames and a side view; spec scenario |
| 3 | No back line exists in the checks; its limit came from another clip | true | task 1.1: two numbers against the standing body, limit between passed and flagged clips, with a rule for the case that it does not separate them |
| 4 | Doubts about clips that count as finished | true: 6 safety doubts of the blind look, and the squats drawn from the round deadlift | task 2.0: LOOK first, then a second look; spec scenario |
| 5 | A cloud run publishes by its own default | true for a run by hand; T/run.py always sent publish=false | design 8, spec "other cloud work" |
| 6 | Two repairs go against the tool's numbers | true (overhead press 35 against 10 degrees; Pendlay row 11 cm against touch) | design 9: side picture first |
| 7 | More limits stand in the way | true for calves, lifted weights, low-to-high fly | design, table "Limits that change with a source"; sumo and the others stay |
| 8 | A height limit of 15 fails passed clips | true | design 6: the drawn slope counts (17 degrees); all bench recipes measured |
| 9 | Task 1.3 named the wrong function | true | task 1.3: pulley_checks, cables that cross the body, number printed for all |
| 10 | "Still works" proved nothing | true | task 1.5 and impact map: relatives built again, old and new checks compared |
| 11 | The folder script takes an OK from anyone | true | design 10, task 1.4 |
| 12 | The old cause is still in the brief of the drawers | true | GROUP-BRIEF.md changed on 27 Dec, 20:28: expert card in place of "normal coaching knowledge" |
| 13 | The program clips had no list | true, and the right number is 47 | list in NOT-DRAWN.md, task 4.0; clips with a recipe only in 3.9 |
| 14 | 57 passed clips name one source | true | design 10: second source before a clip goes to the app |
| 15 | Version numbers | true | design 2: two keys go on at v7 |
| 16 | The yes is older than the page; cost too low | true | The Gate says it openly; about 16 million tokens. MAIN told me to use these words; the owner gets the page and can stop it at any time |

## Second round (20:31 to 20:33): "pass after the changes"
Closed: 1, 2, 4, 5, 7, 8, 9, 12, 13, 14. What it still wanted, and what I did:

| Point | Answer |
|---|---|
| 3: the limit is proven by the clips that set it | 4 other recipes test it unchanged (task 1.1); one wording in spec and task |
| 6: tool right, then the pose must stay | design 9 |
| 10: a tool writes a recipe only when all checks pass | impact map: zero FAIL and Error lines for every relative |
| 11: the one old line in again.jsonl | task 1.4 |
| 15: lateral_raise never becomes v7 | task 1.4 |
| 16: the owner has not read the page | stays open and is said in the Gate; he gets the page with the next report. The work itself is his own order (two quotes, typed by him). MAIN told me to go on |
| New 1: 65 for flat dumbbells hides the chest | true: 130/13, proven by a picture |
| New 2: CAM_ in presses.py writes the old angles back | tasks 2.2, 3.1, 3.2 name CAM_ and smith.py |
| New 3: benches in other checks | task 1.2: one function for all four checks |
| New 4: flat bench head-down | limit 31 |
| New 5: floor press has no camera | 130/13 on a mat |
| New 6: count is not enough for the release | names, sizes and dates |
| New 7: calf degrees are our reviewer's | said in the table |

Cameras of commit 3b7329fcb: squeeze press and the two decline skull crushers stay; barbell and Smith flat bench stay; the other 13 get new values (design 6).

## Found while building (27 Dec, 20:50)
Task 1.1 wanted the back measured "against the same body standing upright". That can never fail: the old deadlifts have exactly the standing trunk (no spine bone is moved). What looks round is the normal curve of the upper back together with shoulders that hang forward. So the two numbers are absolute now. The five rows have the same trunk, so they join the second look (task 2.0).
