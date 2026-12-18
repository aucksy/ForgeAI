# Verify: robot-starts-after-phones (R-1077, F406 change 7b)

Fresh verifier (not the builder), 18 Dec 2026 about 06:15 UTC, on origin/main 18177cd9e. The code landed as
e14c0737f, 1c4790617, ed447855c (land.yml 50199397785); the proof branch landed as 562567857 (land.yml 50222034862).
Each row was checked against the code on main and against the run logs, not against the build notes.

Local: `python -m unittest test_run_end` (scripts/ci, main 18177cd9e): "Ran 24 tests", "OK". In the cloud the same file
runs in ci.yml's check job (CI 50175945137: "Ran 24 tests in 0.731s", "OK").

Runs read (all on 18 Dec 2026, UTC):
- Robot phone runs of land/c7b-proof (commit 974a6d321b58, partial p1): 50203970378 (default) and 50203973213 (owner),
  both success, last job tell-robot green.
- fix-me.yml by workflow_dispatch: 50212365609 (for 50203970378), 50212572360 (for 50203973213), 50228392074 (for
  50220827553 try 2). fix-me.yml by workflow_run: 50228405217 (the same run 50220827553 try 2; see Observation 1).
- land.yml by workflow_dispatch: 50212569937 (02:50:52, after 50203973213), 50215874089 (after CI 50199718813),
  50220430286 (after CI 50219140849); the landing run 50222034862.
- CI by the robot: 50199718813 (main ed447855c), 50222321339 (main 562567857), 50219140849 (land/c7b-proof).
- CI by a person: 50175945137 (land/c7b-robot-starts), 50201190412 (land/c7b-proof push).
- qa-cloud-retry.yml: 50201574463 (by hand, on green 50126116294), 50228394324 (told, 50220827553 try 2).
- Person's phone run 50220827553 (preview/pick-exercises-by-body-part, actor aucksy): try 1 red, tell-robot skipped
  (job 154902017941); try 2 started by the workflow key (qa-cloud-retry 50225225308), red, tell-robot green.
- Robot journeys run on main 50208486457 (success), tell-robot green.

| Scenario | Built (file and what) | Proof | Verdict |
|---|---|---|---|
| The fix list stays empty (his reported case, 17 Dec 2026) | The before state; fixed by tell-robot in qa-device.yml and the fix-me.yml run_id input | Before: test_run_end on main c6d049fa3 plus the two scripts "FAILED (failures=2, errors=2)" (task 1.2, Wiring: no tell-robot). After: the robot's run 50203970378 ends and fix-me 50212365609 (workflow_dispatch) reads it: "run 50203970378 has finished (success)", "labels of run 50203970378: 0 red row(s), 0 second-try pass(es)" | PASS |
| A robot phone run of a land branch passes | run_end.plan; qa-device.yml job tell-robot (needs plan, build, device-qa, report) | 50203970378 tell-robot: "run 50203970378 (try 1) of qa-device.yml on land/c7b-proof, started by github-actions[bot], has ended its jobs", "started land.yml on main with {"after_run": "50203970378", "attempt": "1"}", "started fix-me.yml on main with {"attempt": "1", "run_id": "50203970378"}"; no qa-cloud-retry line. Same three lines for 50203973213. Test test_a_robot_phone_run_on_a_land_branch_that_failed covers the plan | PASS |
| A robot phone run fails | run_end.plan: failed -> qa-cloud-retry.yml too | No red robot phone run between the landing and 18 Dec 06:15 UTC. Test test_a_robot_phone_run_on_a_land_branch_that_failed (land, fix-me and qa-cloud-retry). The same failed path ran live on 50220827553 try 2: "started fix-me.yml ... "run_id": "50220827553"" and "started qa-cloud-retry.yml ... "run_id": "50220827553"" (no land.yml: a preview branch) | PASS (test; live on a key-started try 2, not yet on a land branch) |
| An iPhone or journeys run | ios.yml (needs build, flows, screens) and qa-journeys.yml (needs journeys) tell-robot | Test test_iphone_and_journeys_runs_wake_the_robot_and_the_cloud_re_run_but_not_the_fix_list. Live: robot journeys run on main 50208486457 green: "nothing to start" (no fix-me.yml, as specified; main is not a land branch). Robot iPhone runs 50203980061 and 50203982274 (land/gym-card-offline-line) still running at 06:15 | PASS (test; live negative half) |
| The nightly run on main | run_end.plan: qa-device.yml on main -> fix-me.yml, no land.yml | Test test_a_nightly_on_main_that_passed_gets_the_fix_list_only. No nightly qa-device.yml run on main since the landing (the next starts about 23:33 UTC 18 Dec) | NOT PROVEN live. Trial (task 3.3): `gh run list --workflow qa-device.yml --branch main -L 5`, take the first run after 18 Dec 01:16 UTC; its tell-robot log must say "started fix-me.yml"; the fix-me run after it must print "run <id> has finished" and docs/qa/fix-me.json must gain <id> under that night |
| The robot's own build check of main passes | ci.yml tell-robot (needs all 10 jobs, continue-on-error) | CI 50199718813 (main ed447855c, robot) tell-robot: "started land.yml on main with {"after_run": "50199718813", "attempt": "1"}"; land.yml 50215874089: "run 50199718813 has finished (success)". Again on CI 50222321339 (main 562567857): "started land.yml on main with {"after_run": "50222321339", ...}" | PASS |
| A cancelled run gets no fix list | run_end.plan: cancelled and no failed job -> no fix-me.yml | Test test_a_cancelled_run_gets_no_fix_list. No robot phone run was cancelled since the landing; this verifier may not cancel a robot phone run | NOT PROVEN live. Trial (task 3.1c): push land/c7b-proof-2 (the comment reworded) from fresh main; once its robot qa-device.yml run is in_progress, `gh run cancel <id>` (needs a chat allowed to cancel a robot phone run); its tell-robot must list "started land.yml" and no "started fix-me.yml"; then delete the branch if not landed |
| A robot build check of a land branch | run_end.plan: ci.yml on land/ -> land.yml only | CI 50219140849 (land/c7b-proof, robot): "started land.yml on main with {"after_run": "50219140849", "attempt": "1"}" and nothing else; land.yml 50220430286: "run 50219140849 has finished (success)". Test test_a_robot_build_check_wakes_only_the_robot | PASS |
| His case: a person's run is never told twice | tell-robot `if:` needs actor or triggering_actor github-actions[bot] | tell-robot "skipped" on CI 50175945137 and CI 50201190412 (both a person's push), and on try 1 of the person's phone run 50220827553 (job 154902017941). Test test_his_case_a_person_s_run_never_gets_them_twice | PASS (see Observation 1 for a key-started try of a person's run) |
| A person re-runs a robot run | tell-robot runs on any try with actor github-actions[bot]; run_end passes GITHUB_RUN_ATTEMPT | Try numbers are passed live ("attempt": "2" on 50220827553 try 2). No person has re-run a robot run since the landing; this verifier may start phone runs only through qa_dispatch.py, which cannot re-run | NOT PROVEN live. Trial (task 3.1b): `gh run rerun 50203970378` (a chat allowed to); try 2's tell-robot must say "run 50203970378 (try 2)" and "started fix-me.yml ... "attempt": "2""; the fix-me run after it ends green; a land.yml start follows |
| The cloud re-run re-runs a person's run | tell-robot `if:` includes github.triggering_actor == github-actions[bot] | 50220827553 try 2 (triggering actor github-actions[bot], from qa-cloud-retry 50225225308): tell-robot "run 50220827553 (try 2) ... started by aucksy / github-actions[bot], has ended its jobs", "started fix-me.yml on main with {"attempt": "2", "run_id": "50220827553"}"; fix-me 50228392074: "run 50220827553 has finished (failure)", "labels of run 50220827553: 2 red row(s)" | PASS |
| The release's check of a tag | run_end.plan: a tag -> nothing; tell-robot continue-on-error: true, timeout 10 | Test test_the_release_check_on_a_tag_starts_nothing; ci.yml tell-robot has continue-on-error: true. No v* release since the landing | PASS (test and code; at the next release write the tag run's "nothing to start" line here) |
| A timer run is not told | tell-robot `if:` has github.event_name != 'schedule' (ci.yml, ios.yml, qa-device.yml, qa-journeys.yml) | Code read; Wiring tests pass. No ios.yml timer run since the landing | PASS (code and test) |
| GitHub refuses a start | run_end.start: 4xx not retried, 3 network tries, 90 s budget, `::warning::could not start <file> (...). Start it by hand: ...` | Tests test_a_refusal_is_not_tried_again, test_a_start_that_keeps_failing_is_a_warning_with_the_command, test_a_network_fault_is_a_warning_too, test_tell_keeps_inside_its_time, test_tell_never_raises_and_says_what_it_did. No refusal happened live | PASS (test) |
| still works: R-927, no new test run | run_end.STARTED holds only land.yml, fix-me.yml, qa-cloud-retry.yml | Test test_it_never_starts_a_test_run; every live tell-robot line above starts only those three files | PASS |
| still works: an old land branch | No tell-robot in a branch's own older workflow files | 14 land/ branches cut before ed447855c (e.g. land/r953-gallery, land/r1007-bell) have 0 tell-robot in their qa-device.yml; the robot reads them on its timer and push runs as before (land.yml 50199397785 handled land/r953-gallery and land/r1007-bell) | PASS |
| fix-me reads a finished run | fix-me.yml step "Wait until the run has finished (R-1077)" (run_end.py wait --max 900) | fix-me 50212365609 started 02:49:18 while 50203970378's tell-robot was ending: "run 50203970378 has finished (success)" at 02:50:04, then the record step ran ("labels of run 50203970378: 0 red row(s)"); the list did not change, so no commit (fix-me.yml exits on `git diff --quiet`). Same for 50212572360 and 50203973213 | PASS |
| fix-me never records a cancelled run | run_end.py wait --ends success,failure: "ended cancelled: nothing to read (this job reads only success, failure)" | Test test_fix_me_and_the_cloud_re_run_read_only_a_finished_run; the "nothing to read" line printed live on the green case (qa-cloud-retry 50201574463). No cancelled told run yet | PASS (test; the cancelled case closes with task 3.1c's trial) |
| The cloud re-run got there first | run_end.wait with --attempt: a newer try going -> "try N is going; its own end tells again" | Test test_a_newer_try_already_going_is_left_to_its_own_end. Not seen live | PASS (test) |
| The cloud re-run reads only a red run | qa-cloud-retry.yml wait --ends failure | qa-cloud-retry 50201574463 (by hand, run_id 50126116294): "run 50126116294 has finished (success)", "run 50126116294 ended success: nothing to read (this job reads only failure)"; step "Label every red job; re-run once ..." skipped; run green | PASS |
| The cloud re-run of a robot run | qa-cloud-retry.yml rerun job runs on workflow_dispatch; qa_label.py cloud-retry re-runs only try 1 | Test Plan/Wiring. Live second-failure rule: qa-cloud-retry 50228394324 (told by try 2 of 50220827553): "run 50220827553 has finished (failure)", "Cloud-fault re-run (R-884, T-05): run 50220827553, attempt 2", "No re-run: not the first attempt." No red robot phone run yet to show the first re-run | PASS (test; live on a person's run's try 2) |
| A burst of ends | land.yml concurrency group `land`, cancel-in-progress false; fix-me and qa-cloud-retry one start per run id | 02:47-02:51: land.yml starts 50212123305, 50212290440, 50212363526 were dropped (cancelled) as newer ones came, and 50212569937 ran and read every land/ branch ("land/c7b-proof: wait (CI wait on ff2148dc6f9d) phones [974a6d321b58]: android-default pass (run 50203970378), android-owner pass (run 50203973213)"); fix-me 50212365609 and 50212572360 each handled its own run | PASS |
| still works: the robot's timer and event starts | land.yml wait step `if: inputs.after_run != ''` | land.yml 50201190348 (event push): step "Wait for the run that started this robot (R-1077)" skipped; run success | PASS |
| A new job in ci.yml | test_run_end Wiring | test_every_told_workflow_ends_with_tell_robot_after_every_other_job, message "add every new job to tell-robot's needs, so it runs last"; runs in ci.yml's check job (CI 50175945137 OK) | PASS (test) |
| A new workflow waits for the phone runs | test_run_end Wiring | test_every_workflow_that_waits_for_a_told_run_can_be_started_by_tell, message "<file> waits for [...]: add it to run_end.plan and STARTED, or it never sees a run the robot started" | PASS (test) |

Count: 22 PASS (10 of them rest wholly or partly on tests or code, labelled in the row), 0 FAIL, 3 NOT PROVEN (tasks 3.1b, 3.1c, 3.3; each row names
its trial).

## Observations

1. GitHub did raise a workflow_run event for a try that the workflow key started on a person's run: 50220827553 try 2
   was told twice, by tell-robot (fix-me 50228392074, qa-cloud-retry 50228394324) and by GitHub's event (fix-me
   50228405217 recorded it again; qa-cloud-retry 50228405365 and land.yml 50228405213 were skipped by their own `if:`).
   Harmless: fix_me.record keeps a run once, and qa-cloud-retry re-runs only try 1. The spec line "GitHub raises no
   workflow_run for it" is not true for every key-started try; the same may hold for a person's re-run of a robot run
   (task 3.1b's trial will show it). No fix needed; the next plan that reads this should not rely on the event being
   absent.
2. The landing came later than task 3.1 (c) expected: land.yml 50212569937 started within seconds of the phone runs'
   end and read both as pass, but waited for the branch's own CI (push run 50201190412 ended 03:07, then the robot's CI
   re-checks 50216889297 and 50219140849 because main moved). `**land/c7b-proof: LANDED** 562567857821` came in
   land.yml 50222034862 at 04:07. The robot behaved as designed.
3. The "nothing to start" line on the robot's journeys run on main (50208486457) explains itself as "a person's run
   ... a tag or another branch needs no helper"; for a robot run on main the reason reads oddly. Words only, no
   behaviour change.
