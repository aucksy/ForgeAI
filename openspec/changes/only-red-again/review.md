# Review of part A by a fresh reader, 25 Dec 2026 (commits 5ff9848d1, d446cb634)
Read in the code. State: each repair is WRITTEN with a test in test_only_red.py; no test has run yet (see tasks.md 1.7).
"Sure" = the path was followed to the end in the code; it was not seen in a real run.

## A red or never-run test could count as passed
| # | Where (function) | How it goes wrong | Sure | Repair |
|---|---|---|---|---|
| 1 | land.phones_state, only_red.item_parts | The parts of a whole round came from main's qa_shards.py. A part that the BRANCH adds was in no list: red in the old round, forgotten after a repair | yes | the list is read (never run) from the branch's own file; not readable = nothing is kept |
| 2 | only_red.judge | A part that ran beside the named ones (piece 0-affected, or a chain part put first) and was red was forgotten; the repair run has noaffected | yes | a red run also gives these parts, and they join the list |
| 3 | land.OldRuns.names | `git diff` with check=False: a git fault read as "no flow changed", so all was kept | yes | the fault is raised, the branch waits |
| 4 | only_red.touched | A flow used outside the parts and changed by MAIN was not looked at (the design says main's flows count) | yes | keeps nothing, whoever changed it; the same for .maestro/ on the iPhone |
| 5 | flows_to_check.part_map | A deleted flow that the runner still names was left out of the map: its part kept its pass | yes | the map keeps the name |
| 6 | land.change_key as app key | A patch id does not see a changed space, and may not see a changed picture (binary file) | space: yes; picture: likely | own strict app_key(): each changed line as it is + the content of binary files |
| 7 | only_red.covers | A green whole round of an older commit "proved" parts that main added after it | yes | a round proves only the parts its own commit had |
| 8 | flows_to_check.part_flows | A..R chain: a repair of part b left r's pass, but r starts from what b leaves behind | yes | a leaning chain part has the flows of the parts before it (cost: up to the chain, about 2 h) |

## The aim is missed, or the robot does harm
| # | Where | How it goes wrong | Sure | Repair |
|---|---|---|---|---|
| 9 | land.OldRuns.same | A branch that changes ONLY flows had no app key: nothing was ever kept, the very case of the owner's words | yes | key "flows only" |
| 10 | only_red.states_of | A partial run has pieces of 12 parts and 0-affected. A part was "none" in each piece that did not hold it, so a red run of 2 or more pieces kept nothing | yes | read by round_reader / round_records with the plan's own pieces |
| 11 | land.OldRuns.same | A network fault at `git fetch` read as "another app": a good run that goes was CANCELLED and all started again | yes | the fault is raised, the branch waits |
| 12 | land.OldRuns.settled | A run of another phone or of the iPhone held back the reading of an Android red (1 to 2 hours) | yes | only a run of the same phone counts |
| 13 | land.OldRuns.read | Log reads were not counted in the 1,000 calls an hour (about 15 for each red round, each robot run) | yes | counted; under 300 left, red runs are read later |

## Looked at, no fault found
(a) the newest run that holds the part decides, an older green never wins; (b) a cancelled run proves nothing;
(c) two and three repairs; (d) an old run that still goes is waited for, and its red then starts that part only;
(e) shared sub-flow: all its callers; (f) flow and app together: all again; (g) iPhone group of 20; (h) noaffected is
taken by qa_shards.matrix, partial_kind and partial_parts; (i) Android part names are compared in small letters;
(j) a second attempt: the newest try of each job counts, as before; (k) rebase in between.

## Second fresh review (26 Dec 2026, commit 0f125dac1): 4 finds
| # | Place | Fault | Proven | Repair |
|---|---|---|---|---|
| 14 | only_red.check_only | test_faults.py is a tool that the phone runs import; by its name it counted as a test | yes | TOOLS, with a test on the real files |
| 15 | preview_parts_check.owner_profile | A run with its own phone setting (", env ...") counted as the owner's size | yes | it does not count |
| 16 | preview_parts_check.older_proof | No test of its own; two wrong changes stayed green | yes | OlderProof |
| 17 | preview_parts_check.decide | On the SAME commit a newer red does not beat an older green (older than this change) | yes | left open |

## Fourth fresh review (26 Dec 2026, commit 29fc38d58, task 1.11): MAY LAND, 4 finds
| # | Place | Fault | Proven | Repair |
|---|---|---|---|---|
| 25 | phone_gate.newest_round, judge_ios | A landing round can be newer than a red round on main and not hold it: that red was never read | on the function | other_lines: its reds need a row and run again; 2 tests (Android, iPhone) |
| 26 | phone_gate.judge | A landing round that the robot stopped for a newer push asked for the canary part again | read | with nothing red in it, it asks for nothing; 1 test |
| 27 | test_phone_gate.py | No test had two rounds on two lines | yes | the tests of 25 |
| 28 | phone_gate, two messages | They said "on main" when a landing counts too | yes | "on main or of a landing" |

## Fifth fresh review (26 Dec 2026, commit 7ca0aaa8e, tasks 1.14 and 1.15): MUST NOT LAND, 5 finds, all repaired
No path was found that lets a bad release through (16 made-up histories, 9 wrong changes tried in a copy).
| # | Place | Fault | Proven | Repair |
|---|---|---|---|---|
| 29 | phone_gate.only_paperwork | A new argument stopped 3 tests of test_release_speed.py | yes | no new argument: build_check="round" |
| 30 | the plain repair of 29 | A change of test_release_speed.py would drop the round again | yes | not needed after 29 |
| 31 | test_phone_gate.py | No test held ci_ancestor on the stricter list | yes | 1 new test |
| 32 | test_phone_gate.py | A file with the same name in another folder, or must_pass.json, was not tried | yes | 3 more cases |
| 33 | test_release_items.py | The test of the switched-off page passed with an empty list | yes | the name stands in the test |

## Left open, for MAIN
- change_key (the key in the run names, older than this change) has fault 6 too: a push that changes only a picture or a
  space keeps the old pass. Not touched: a new key makes every waiting branch run again.
- A run whose log GitHub refuses for ever (403, 5xx) makes its item wait for ever; the summary says "wait (run id)".
- dnd, longrest and anim run after part M in a round; a repair of M does not touch them.
