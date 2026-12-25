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

## Third fresh review (26 Dec 2026, commit 0b20b6eb9, the second try of the red parts): 8 finds
| # | Place | Fault | Proven | Repair |
|---|---|---|---|---|
| 18 | land.OldRuns.settled | After a red first run and a green small second try, older runs were never read: the branch waited for ever | yes | a red with a newer green after it settles nothing; test with the real reader |
| 19 | only_red.small_try | A second run whose logs say nothing got a third try | yes | the earlier red is looked for before the reading |
| 20 | only_red.small_try | Asked two times for one red run, it started two small runs | yes | a later run of the same push refuses it |
| 21 | only_red.judge | "Not red" in place of "green" stayed green in the tests | yes | a test with a part that has no result |
| 22 | qa_label.only_red_parts | A start names a branch: a newer commit would be tested under the old name | suspected | then GitHub's own re-run, as before |
| 23 | qa_label.only_red_parts | An unusual read error ended the job with no second try | yes | any error: GitHub's own re-run |
| 24 | only_red.judge | "A red beside the only named part is lost" | no fault | the item then runs as planned, with the parts beside it (narrowed) |

## Left open, for MAIN
- change_key (the key in the run names, older than this change) has fault 6 too: a push that changes only a picture or a
  space keeps the old pass. Not touched: a new key makes every waiting branch run again.
- A run whose log GitHub refuses for ever (403, 5xx) makes its item wait for ever; the summary says "wait (run id)".
- dnd, longrest and anim run after part M in a round; a repair of M does not touch them.
