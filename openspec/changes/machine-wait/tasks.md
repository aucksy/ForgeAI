# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). Work in a
fresh git worktree on the branch land/machine-wait: start it from origin/main when `git ls-tree origin/main
openspec/changes/machine-wait/tasks.md` prints a line, and from origin/plan/c10-machine-wait when it prints nothing;
then run `git rebase origin/main`. Run every command in Git Bash from the worktree root. design.md holds every rule
and the exact code (sections C1 to C14); its line numbers come from the plan's copy of main, so find each place by
its quoted text. Nothing heavy on the laptop: CI runs in GitHub Actions; locally run only the one small test file a
task names (pure Python, seconds), one file at a time. Commit with `git commit -F <file>`; every commit subject
starts with the card number of task 0.1; end each message with the Co-Authored-By line. Never use --no-verify. A
quoted text that is not in its file, a rebase conflict on lines both sides changed, or a red run with an unclear
cause goes under "Open from build", and the build stops there.

## 0. Card and change folder (app areas: docs, openspec)

- [x] 0.1 docs: read the card number from the Gate line "Card: R-<n>" in `openspec/changes/machine-wait/proposal.md` (no such line: write "no Card line in the Gate" under Open from build and stop); add `docs/changes/R-<n>.json` copied from `docs/changes/_TEMPLATE.json` with: id "R-<n>"; title "Build checks stop waiting for machines; four causes of false reds go"; lane "standard"; family "CAPACITY-NOT-COUNTED, FLAKY-TEST-NO-SECOND-TRY, SHARED-NUMBER-PER-BRANCH, LIMIT-NOT-MEASURED (F406 change 10)"; findings ["openspec/changes/machine-wait", "F406"]; status "active"; dark false; approved_by ""; session_id = your chat id; file_boundary = every file your commits change; screens []; neighbour_screens []; escapes []; "touches": []; "iphone": {"machine_tag": "", "tag": "none", "why": "build-check workflow, phone-test runner, fault-log tools, landing robot, an iPhone workflow step and machine limits; no app code", "parity": "", "real_iphone": []}; G0_family done with evidence "proposal.md Root cause"; G1_design done with "openspec/changes/machine-wait/design.md"; G2_goldfish done with "openspec/changes/machine-wait/review.md (goldfish-critic)"; G3 to G7 done false with evidence "". Proof: `python -c "import json;json.load(open('docs/changes/R-<n>.json',encoding='utf-8'))"` prints nothing; the card check step of the CI run in task 8.3 passes.
- [x] 0.2 openspec: run `git ls-tree HEAD openspec/changes/machine-wait/.openspec.yaml`; when it prints nothing, add that file with the two lines `schema: spec-driven` and `created: 2026-12-18`. Proof: after the task 8.1 commit the same command prints one line.

## 1. The last journeys part joins the pictures (app areas: scripts, .github, docs, openspec)

- [x] 1.1 scripts: write `scripts/ci/test_journeys_last.py` with the 15 tests of design C1 (the table under "Tests"); from `scripts/ci` run `python -m unittest test_journeys_last`. Proof (red before the code): the run's last lines hold "ModuleNotFoundError: No module named 'journeys_last'" and "FAILED (errors=1)"; paste them in Build notes.
- [x] 1.2 scripts: write `scripts/ci/journeys_last.py` exactly as design C1; from `scripts/ci` run `python -m unittest test_journeys_last`. Proof: "Ran 15 tests" and "OK".
- [x] 1.3 scripts: make the 3 edits of design C3 in `scripts/ci/test_cloud_checks_guard_main.py`; from `scripts/ci` run `python -m unittest test_cloud_checks_guard_main` (it needs PyYAML; when the laptop has none, the CI run of task 8.3 is the proof). Proof (red before the workflow edit): a line starting "FAIL: test_the_last_journeys_part_joins_the_pictures (", a line starting "ERROR: test_downloads_keep_their_names (" (KeyError: the new step names are not in ci.yml yet) and "FAILED (failures=1, errors=1)"; paste them.
- [x] 1.4 .github: make the 5 edits of design C2 in `.github/workflows/ci.yml`; from `scripts/ci` run `python -m unittest test_cloud_checks_guard_main` again. Proof: it ends "OK"; `grep -c "journeys-pictures" .github/workflows/ci.yml` prints 0; `grep -c "scripts/ci/journeys_last.py\|-p 'test_journeys_last.py'\|-p 'test_machine_load.py'" .github/workflows/ci.yml` prints 3.
- [x] 1.5 docs: make the 2 edits of design C13 that name journeys-pictures: the line in `docs/LANDING.md`, and the scenario line in every file `grep -rl "a code push runs every heavy job" openspec --include=spec.md` prints. Proof: `grep -c "journeys-pictures" docs/LANDING.md` prints 0; `grep -rln "journeys-pictures" openspec --include=spec.md` prints only `openspec/changes/machine-wait/specs/test-trust/spec.md`.

## 2. A phone driver death before the first step gets its one more try (app areas: scripts, apps/mobile)

- [x] 2.1 scripts: add the 4 test groups of design C6 to `scripts/ci/test_qa_label.py` (the 2 imports; test_device_server_died_17_dec_is_a_cloud_fault in class CloudMachine; test_every_driver_death_word_is_in_the_runner_and_the_labeller and test_every_no_retry_part_names_itself in class RetryList; class MaestroWrapperRetries); from `scripts/ci` in Git Bash run `python -m unittest test_qa_label`. Proof (red before the code): a line starting "FAILED (failures=8"; FAIL: lines for exactly test_device_server_died_17_dec_is_a_cloud_fault, test_every_driver_death_word_is_in_the_runner_and_the_labeller, test_every_no_retry_part_names_itself, test_device_server_died_is_retried, test_failed_to_bind_is_retried, test_one_try_part_after_a_step_is_not_retried, test_one_try_part_before_any_step_is_retried and test_one_try_part_with_no_record_is_not_retried; paste them. With no bash on the machine the 6 MaestroWrapperRetries tests are skipped and the line starts "FAILED (failures=3".
- [x] 2.2 apps/mobile: in `apps/mobile/qa/run-device-qa.sh` replace design C4 block 1 with its new text and make C4 edits 2 and 3 (the part_u775 and part_u731 `local` lines). Proof: `grep -c "QA_ONE_TRY_PART" apps/mobile/qa/run-device-qa.sh` prints 6; `grep -cx "  part_u731\|  part_u775" apps/mobile/qa/run-device-qa.sh` prints 2; `bash -n apps/mobile/qa/run-device-qa.sh` prints nothing.
- [x] 2.3 scripts: make the 1-line edit of design C5 in `scripts/ci/qa_label.py`; from `scripts/ci` in Git Bash run `python -m unittest test_qa_label`. Proof: "OK" (when bash cannot run the wrapper cases here, the CI step that runs -p 'test_qa_label.py' in task 8.3 is the proof).

## 3. Fault numbers never clash across branches (app areas: scripts, docs, openspec)

- [x] 3.1 scripts: run `grep -n "^def git_out\|^def tf_number\|^def same_fault\|^def next_number\|^def id_problems\|^def rows_at\|^def land_refs\|^def taken_rows\|^def renumber\|^def rewrite_added_lines\|^RENUMBER\|^TF_REF" scripts/ci/test_faults.py` (a printed line goes under Open from build and the build stops); then add class FaultIds of design C9 to `scripts/ci/test_test_faults.py`; from `scripts/ci` run `python -m unittest test_test_faults.FaultIds`. Proof (red before the code): a "FAILED (errors=7)" line and 7 ERROR: lines naming the 7 FaultIds tests (the new names are missing); paste them.
- [x] 3.2 scripts: add the code of design C7 to `scripts/ci/test_faults.py` (imports, the block before `def scan_lines(`, the scan_lines signature and its `nxt =` line, `taken_rows()` in every other scan_lines call, the renumber branch and choice in main, the 2 check lines); from `scripts/ci` run `python -m unittest test_test_faults`. Proof: "OK"; `python scripts/ci/test_faults.py check --ref origin/main` prints "ok"; `python scripts/ci/test_faults.py renumber` prints "nothing to renumber".
- [x] 3.3 scripts: add class IdClashesStopPushes of design C9 to `scripts/ci/test_prepush_fast.py`, right after class UnexplainedRedsStopPushes; from `scripts/ci` run `python -m unittest test_prepush_fast.IdClashesStopPushes`. Proof (red before the code): a "FAILED (errors=6)" line and 6 ERROR: lines naming the 6 IdClashesStopPushes tests (no id_clash yet); paste them.
- [x] 3.4 scripts: add id_clash and the 2 call-site lines of design C8 to `scripts/ci/prepush_fast.py`; from `scripts/ci` run `python -m unittest test_prepush_fast`. Proof: "OK" (the UnexplainedRedsStopPushes tests pass unchanged).
- [x] 3.5 docs: append the section "A clash in the fault log's numbers" of design C13 to the end of `docs/LANDING.md`. Proof: `grep -c "keep both sides' lines, finish the rebase, run python3 scripts/ci/test_faults.py renumber" docs/LANDING.md` prints 1.
- [x] 3.6 openspec: replay the new check on the real land branches: `git fetch origin`, then `for r in $(git for-each-ref --format='%(refname:short)' refs/remotes/origin/land/); do echo "== $r"; python scripts/ci/test_faults.py check --ref "$r" | grep "BAD ROW id"; done > openspec/changes/machine-wait/clashes.txt`. Proof: paste the count of "BAD ROW id" lines in Build notes (the plan found 4 clashing numbers on 18 Dec; branches that landed since may hold fewer); every such line names a number and "renumber".

## 4. The iPhone share-picture step has room and puts the clock back (app areas: scripts, .github)

- [x] 4.1 scripts: add the 2 tests of design C10 to class IosFlowSteps in `scripts/ci/test_ios_flow_lint.py`; from `scripts/ci` run `python -m unittest test_ios_flow_lint`. Proof (red before the code): a "FAILED (failures=2)" line and FAIL: lines for test_the_share_step_has_45_minutes and test_the_clock_goes_back_after_the_share_step; paste them.
- [x] 4.2 .github: make the 4 share-step edits of design C10 in `.github/workflows/ios.yml`; from `scripts/ci` run `python -m unittest test_ios_flow_lint`. Proof: "OK"; `git diff origin/main -- .github/workflows/ios.yml | grep -c "^[-+] *max-parallel"` prints 0; the diff shows only the timeout line, the clock-ahead line, the new rm line and the new step.

## 5. Every limit sized for 40 jobs and 5 Macs (app areas: scripts, .github, docs)

- [x] 5.1 scripts: in `scripts/ci/test_phone_gate.py` pass `k=3` to the 3 pack_runs calls named in design C11 and add test_github_pro_allows_six_reruns_per_phone right after that test; from `scripts/ci` run `python -m unittest test_phone_gate`. Proof (red before the code): a line starting "FAIL: test_github_pro_allows_six_reruns_per_phone (" and "FAILED (failures=1)"; paste them.
- [x] 5.2 scripts: make the design C11 edits in `scripts/ci/phone_gate.py` (RERUN_RUNS 6 and its comment), `scripts/ci/release_preflight.py` (the docstring) and `scripts/ci/qa_shards.py` (the comment); from `scripts/ci` run `python -m unittest test_phone_gate`. Proof: "OK"; `grep -c "^RERUN_RUNS = 6" scripts/ci/phone_gate.py` prints 1.
- [x] 5.3 .github: make the design C11 edits in `.github/workflows/exercise-clips.yml` (line 3 only; max-parallel stays 20) and `.github/workflows/ios.yml` (the 5 Macs comment). Proof: `git diff origin/main --numstat -- .github/workflows/exercise-clips.yml` prints "1 1"; `grep -c "max-parallel: 20" .github/workflows/exercise-clips.yml` prints 1; `grep -c "GitHub Pro also runs 5 Macs at once" .github/workflows/ios.yml` prints 1.
- [x] 5.4 docs: make the design C11 edits in `docs/system-map/features.json` (F-server-602 name and 3 entries; F-server-613 2 entries). Proof: `python -c "import json;json.load(open('docs/system-map/features.json',encoding='utf-8'))"` prints nothing; `grep -c "GitHub Pro: 40 jobs at once, 5 Mac" docs/system-map/features.json` prints 1.
- [x] 5.5 openspec: make the 3 C13 limit edits (critic find 5) in each file `grep -rl "at most 9 machines\|at most 3 partial runs per phone\|the parts to re-run are c, j and u750$" openspec --include=spec.md` prints. Proof: `grep -rn "at most 9 machines\|at most 3 partial runs per phone" openspec --include=spec.md` prints nothing; `grep -rln "at most 11 machines, so two build checks" openspec --include=spec.md` prints 1 file.

## 6. The gain on 40 machines is measured (app area: scripts)

- [x] 6.1 scripts: write `scripts/ci/test_machine_load.py` with the 8 tests of design C12; from `scripts/ci` run `python -m unittest test_machine_load`. Proof (red before the code): the run's last lines hold "ModuleNotFoundError: No module named 'machine_load'" and "FAILED (errors=1)"; paste them.
- [x] 6.2 scripts: write `scripts/ci/machine_load.py` exactly as design C12; from `scripts/ci` run `python -m unittest test_machine_load`, then from the worktree root `python scripts/ci/machine_load.py 2026-12-17` (read-only GitHub reads). Proof: "Ran 8 tests" and "OK"; the tool prints 3 lines, the 3rd starting "before GitHub Pro"; paste the 3 lines.

## 7. Change 8 follow-ups: the robot's own-file list (app area: scripts)

- [x] 7.1 scripts: in `scripts/ci/test_land.py` add test_state_with_no_merge_base_keeps_the_old_rule of design C14 to class OwedLocksHoldOnlyWhatTheyTouch; from `scripts/ci` run `python -m unittest test_land.OwedLocksHoldOnlyWhatTheyTouch`. Proof: "OK" (this test pins today's rule, so it passes before and after the code).
- [x] 7.2 scripts: in `scripts/ci/test_land.py` add test_state_lists_both_paths_of_a_renamed_file and test_phones_state_lists_both_paths_of_a_renamed_flow of design C14; from `scripts/ci` run `python -m unittest test_land`. Proof (red before the code): FAIL: lines for test_state_lists_both_paths_of_a_renamed_file and test_phones_state_lists_both_paths_of_a_renamed_flow and "FAILED (failures=2)"; paste them.
- [x] 7.3 scripts: make the 2 line edits of design C14 in `scripts/ci/land.py`; from `scripts/ci` run `python -m unittest test_land`. Proof: "OK"; `grep -c '"diff", "--no-renames", "--name-only"' scripts/ci/land.py` prints 4; paste the output of `grep -n '"diff", "--name-only"' scripts/ci/land.py` in Build notes (the lines left without --no-renames, for the record).

## 8. Commit, land, UAT and close (app areas: .github, scripts, docs, openspec)

- [x] 8.1 scripts: commit tasks 0.1 to 7.3 as one commit "R-<n>: build checks stop waiting for machines; four causes of false reds go (machine-wait)" whose body says: "The last journeys part joins the pictures (the pictures job waited a median 5.4 min for a machine). Maestro's 'Device server died' and 'Failed to bind to address' get the driver retry; in a never-run-twice part (each names itself in a local) only when no step ran; the labeller calls them cloud faults. Fault numbers: the next number reads main and every land/ branch, a clash stops the push, test_faults.py renumber fixes it. iPhone share step 45 min and the Mac clock always put back. Limits for GitHub Pro: 6 phone re-runs per phone, build check guard 11; clips stay 20 (half of 40). machine_load.py measures the gain. Robot: a renamed file counts under both names; a branch with no merge base keeps the old hold rule. F406 change 10." Proof: `git log -1 --stat` lists exactly the files of design "Files" (with the C14 addition) and nothing else; `python scripts/ci/test_faults.py check --ref HEAD` prints "ok".
- [x] 8.2 .github: push the branch with `git push origin HEAD:land/machine-wait`. Proof: the push prints the new branch, and the pre-push hook passes (no --no-verify).
- [x] 8.3 .github: read the branch's CI run: `gh run list --workflow ci.yml --branch land/machine-wait --limit 3`, then `gh run view <id> --json jobs --jq '.jobs[] | [.name, .conclusion] | @tsv'` and `gh run view <id> --log | grep "journeys_last: part"`. Proof: every job is success or skipped; no job is named journeys-pictures; 3 "journeys_last: part" lines, at least one holding "ends last" or "ends together"; paste the 3 lines and the run id.
- [x] 8.4 .github: UAT (build check, Standard lane, no app screen): run `gh api repos/aucksy/ForgeAI/actions/runs/<id>/artifacts --jq '.artifacts[] | [.name, .size_in_bytes] | @tsv'` for the 8.3 run and for the newest ci.yml run on main whose conclusion is success and whose job list holds "journeys (1 of 3)". Proof (UAT): the branch run lists dashboard-uat-pictures once and no dashboard-uat-pictures-1, -2 or -3; its size is within 10% of main's dashboard-uat-pictures; paste both lines.
- [ ] 8.5 .github: UAT (Android phone run): read the first qa-device.yml run that ran this branch's commit, before landing or, when the robot started none, the first one on main after landing (`gh run list --workflow qa-device.yml --limit 10`), then `gh run view <id> --log | grep "PASSED on its first try\|NO RETRY\|phone driver died"`. Proof (UAT): for a partial run, the lines "PART U775 PASSED on its first try (it never runs twice)" and "PART U731 PASSED on its first try (it never runs twice)"; for a whole run, the uat job's conclusion success from `gh run view <id> --json jobs --jq '.jobs[] | [.name, .conclusion] | @tsv'`; paste them, any "phone driver died" line included.
- [x] 8.6 .github: let the landing robot land land/machine-wait; read `gh run list --workflow land.yml --limit 5`, then `gh run view <id> --log | grep -i machine-wait`. Proof: the robot's "LANDED" line for land/machine-wait, and the next ci.yml run on main is green. When main moved and the robot rebased, wait for its next run; never push to main by hand.
- [ ] 8.7 .github: UAT (iPhone run), extra to the test pins of task 4.2: read the first ios.yml run on main after landing that ran the share step (`gh run list --workflow ios.yml --branch main --limit 5`, then `gh run view <id> --log | grep "clock put back\|the share step left the clock as it was"`). Proof (UAT): one of the 2 lines; paste it in Build notes. When no ios.yml run has run the share step by task 8.9, write "no iPhone run yet" in Build notes (the task 4.2 test pins are the proof).
- [x] 8.8 scripts: the measurement (design D6), before task 8.9: run `python scripts/ci/machine_load.py <day>` once for the latest weekday (Monday to Friday, UTC) that has ended; write its 3 lines to `openspec/changes/machine-wait/pro-gain.md` under the heading "# The gain on 40 machines (<day>)"; when line 2's peak is 20 or less, add the line "The planning chat measures again on the first busy weekday."; commit it to main as paperwork ("R-<n> Notes: pro-gain.md"). Proof: pro-gain.md holds the 3 lines; the build chat's final report gives the owner these words: "Build checks on <day>: a median <m> minutes each over <n> checks (before GitHub Pro: 40.8). The most cloud machines in use at once: <peak> of 40." and, when the peak was 20 or less, "That day was quiet, so it does not show the full gain yet; the planning chat measures again on the first busy weekday."
- [ ] 8.9 openspec: a fresh agent at high effort runs openspec-verify-change on this folder and writes `openspec/changes/machine-wait/verify.md` with one row per scenario of specs/test-trust/spec.md (exact title, built, proof: a test name such as `test_journeys_last.py PartState.test_a_part_past_its_upload_means_wait`, a run id, a pasted line or the artifacts list, PASS). Proof: verify.md lists every "#### Scenario" title once, all PASS; commit it to main as paperwork ("R-<n> Notes: verify.md").
- [ ] 8.10 docs: in `docs/changes/R-<n>.json` set G3_tests_first (the red lines of 1.1, 1.3, 2.1, 3.1, 3.3, 4.1, 5.1, 6.1 and 7.2), G4_build (the 8.1 commit id), G5_review ("no screens: review.md and verify.md"), G6_proven (the 8.3 run id, the 8.6 LANDED run id and verify.md) and G7_delivered (the main commit that holds the change) to done with that evidence, and status "done". Proof: the card check step of the next CI run on main passes; commit it to main as paperwork ("R-<n> Notes: card done").
- [ ] 8.11 openspec: run openspec-archive-change for machine-wait on the branch `land/machine-wait-archive` (an archive carries .openspec.yaml, which only a land/ branch may bring). Proof: after the robot lands it, `git grep -c "The last journeys part joins the pictures" origin/main -- openspec/specs` prints 1 or more.

## Build notes

- Build chat 934d14cf (helper 1, 18 Dec 2026): worktree of origin/main ff646d4e0 on the branch land/c10-machine-wait;
  the plan folder came in unchanged from plan/c10-machine-wait 6271352ee as commit c2aca86b3.
- 0.1: card docs/changes/R-1090.json; json.load printed nothing. 0.2: .openspec.yaml was already in HEAD (the plan
  commit), so nothing was added.
- 1.1 red: "ModuleNotFoundError: No module named 'journeys_last'" and "FAILED (errors=1)". 1.2: "Ran 15 tests", "OK".
- 1.3 red: "FAIL: test_the_last_journeys_part_joins_the_pictures (test_cloud_checks_guard_main.FasterCheck...)",
  "ERROR: test_downloads_keep_their_names (test_cloud_checks_guard_main.FasterCheck...)" (KeyError: 'One set of UAT
  pictures (dashboard-uat-pictures)') and "FAILED (failures=1, errors=1)".
- 1.4: test_cloud_checks_guard_main "Ran 15 tests", "OK"; grep journeys-pictures ci.yml 0; the 3-name grep 3;
  test_run_end (tell-robot needs every job) "Ran 24 tests", "OK".
- 1.5: grep journeys-pictures docs/LANDING.md 0; only the machine-wait spec names journeys-pictures.
- Build helper 2 (18 Dec 2026) did tasks 2.1 to 3.6 in the same worktree; one test file at a time, with python.
- 2.1 red: "FAIL: test_device_server_died_17_dec_is_a_cloud_fault (test_qa_label.CloudMachine...)" (got 'UNKNOWN'),
  "FAIL: test_every_driver_death_word_is_in_the_runner_and_the_labeller (test_qa_label.RetryList...)",
  "FAIL: test_every_no_retry_part_names_itself (test_qa_label.RetryList...)", and in
  test_qa_label.MaestroWrapperRetries (bash ran them; the retry cases said "AssertionError: 1 != 2"):
  "FAIL: test_device_server_died_is_retried", "FAIL: test_failed_to_bind_is_retried",
  "FAIL: test_one_try_part_after_a_step_is_not_retried", "FAIL: test_one_try_part_before_any_step_is_retried",
  "FAIL: test_one_try_part_with_no_record_is_not_retried"; "Ran 42 tests", "FAILED (failures=8)".
  test_a_real_failed_step_is_never_retried passed, as planned.
- 2.2: grep -c QA_ONE_TRY_PART prints 6; the grep -cx of the 2 chain lines prints 2; bash -n printed nothing.
- 2.3: test_qa_label "Ran 42 tests", "OK" (bash ran the 6 wrapper cases on the laptop). Also green after the runner
  edit: test_fixed_dates_guard (Ran 11, OK), test_flow_fault_lint (Ran 17, OK), test_alarm_wait_lint (Ran 9, OK).
- 3.1: the name grep printed nothing (imports re and subprocess were already there). Red: "FAILED (errors=7)", with
  ERROR: lines for test_an_edited_main_row_is_not_renumbered, test_id_problems_names_each_clash,
  test_next_number_reads_every_list, test_renumber_after_a_rebase, test_renumber_stops_on_a_merge_marker,
  test_taken_rows_reads_main_and_land_branches and test_two_branch_rows_with_one_number (each "AttributeError: module
  'test_faults' has no attribute ..."). The C9 table became code: the rows A, B and C copied exactly, a temp git repo
  per test, and a small rmtree helper (it makes git's read-only object files writable first, for Windows).
- 3.2: the scan_lines callers outside the tests: test_faults.py main() got taken_rows(), release_preflight.py
  fault_log_check got tf.taken_rows(). test_test_faults "Ran 41 tests", "OK"; `test_faults.py check --ref
  origin/main` printed "ok"; `test_faults.py renumber` printed "nothing to renumber"; test_release_preflight
  "Ran 10 tests", "OK".
- 3.3 red: "FAILED (errors=6)", with ERROR: lines for test_a_new_number_passes,
  test_a_push_that_does_not_change_the_log_passes, test_a_push_to_a_plan_branch_passes,
  test_a_rebased_log_with_main_s_number_twice_stops, test_an_edited_main_row_passes and
  test_an_unrebased_row_with_main_s_number_stops ("AttributeError: module 'prepush_fast' has no attribute 'id_clash'").
- 3.4: test_prepush_fast "Ran 39 tests", "OK". id_clash sits right after unknown_hold, before the PY_TEST lines.
- 3.5: the grep prints 1 (see Open from build: one line break moved).
- 3.6: git fetch origin; 21 land branches, the same 21 that git ls-remote lists (none stale). 1 "BAD ROW id" line:
  origin/land/flaky-fence "TF-123 on this branch is another fault than TF-123 on main (check: previewApp.test.ts (e)
  expected an oauth_client ...): run python3 scripts/ci/test_faults.py renumber". That branch's TF-123 is the Razorpay
  429 fault (run 50013122060), which main does not hold. The plan's 4 clashes are down to 1.
- Build helper 3 (18 Dec 2026) did tasks 4.1 to 7.3 in the same worktree; one test file at a time, with python.
- 4.1 red: "FAIL: test_the_clock_goes_back_after_the_share_step (test_ios_flow_lint.IosFlowSteps...)",
  "FAIL: test_the_share_step_has_45_minutes (test_ios_flow_lint.IosFlowSteps...)" and "FAILED (failures=2)". Each
  new test first reads ios.yml the way test_ios_yml_keeps_the_do_not_retry_list does (the design's `text`).
- 4.2: test_ios_flow_lint "Ran 5 tests", "OK"; the max-parallel grep prints 0; the ios.yml diff against origin/main
  is 19 lines in, 2 out: the timeout line, the clock-ahead line, the new rm line and the new step (with one blank
  line before it). PyYAML reads the new step right after the share step, limit 2, if always() and not skipped.
- 5.1 red: "FAIL: test_github_pro_allows_six_reruns_per_phone (test_phone_gate.RoundParts...)" (AssertionError:
  3 != 6) and "FAILED (failures=1)".
- 5.2: test_phone_gate "Ran 107 tests", "OK" (after the NightlyLane fix under Open from build); `grep -c
  "^RERUN_RUNS = 6"` prints 1. Also green: test_release_preflight (Ran 10, OK), test_qa_shards (Ran 20, OK).
- 5.3: numstat of exercise-clips.yml prints "1 1"; "max-parallel: 20" 1; "GitHub Pro also runs 5 Macs at once" 1.
- 5.4: json.load printed nothing; the "GitHub Pro: 40 jobs at once, 5 Mac" grep prints 1. Both rows keep the
  file's compact one-line form (2 lines in, 2 out).
- 5.5: the "at most 9 machines / at most 3 partial runs per phone" grep prints nothing; the "at most 11 machines"
  grep lists 1 file (openspec/changes/faster-check/specs/test-trust/spec.md).
- 6.1 red: "ModuleNotFoundError: No module named 'machine_load'" and "FAILED (errors=1)".
- 6.2: test_machine_load "Ran 8 tests", "OK". `python scripts/ci/machine_load.py 2026-12-17` printed:
  "2026-12-17: full build checks: median 41.0 min, p90 82.4 min, over 21 checks"
  "2026-12-17: peak 39 jobs at once; 374 minutes with more than 20 jobs running"
  "before GitHub Pro (17-18 Dec): median 40.8 min over 14 checks (38.5 in the replay), peak 20 jobs at once"
- 7.1: test_land.OwedLocksHoldOnlyWhatTheyTouch "Ran 15 tests", "OK" before the land.py edit (it pins today's rule).
- 7.2 red: "FAIL: test_state_lists_both_paths_of_a_renamed_file (test_land.OwedLocksHoldOnlyWhatTheyTouch...)"
  (['tests/new_test.py'] only), "FAIL: test_phones_state_lists_both_paths_of_a_renamed_flow
  (test_land.PhonesBeforeLanding...)" ('--no-renames' not found) and "FAILED (failures=2)".
- 7.3: test_land "Ran 88 tests", "OK"; the --no-renames grep prints 4. Lines left without --no-renames:
  447 change_key (subprocess git diff base..head), 765 start_followups (main's changed files), 927 and 942
  direct_check (each commit's files, the touched cards).
- Verify helper (18 Dec 2026, fresh worktree of origin/main 80d80194b) did tasks 8.3 to 8.9 from real runs; tasks
  8.1 and 8.2 ticked from build helper 3's hand-over.
- 8.1: one commit 038867be2 (29 files, design "Files" with the C14 files, plus tasks.md); `test_faults.py check
  --ref HEAD` printed "ok". It landed on main as 42f602a53 on the plan commit 8702e19d2.
- 8.2: `git push origin HEAD:land/c10-machine-wait` printed "* [new branch] HEAD -> land/c10-machine-wait"; the
  pre-push hook passed (no --no-verify).
- 8.3: ci.yml run 50231428697 (038867be2): every job success, inherit and tell-robot skipped, no journeys-pictures
  job. Lines: "journeys_last: part 3 of 3 ends last: it joins the pictures", "journeys_last: part 1 of 3 is not the
  last to end: the last part joins the pictures", "journeys_last: part 2 of 3 is not the last to end: the last part
  joins the pictures". The rebased commit ae45f615c: run 50233178297, the same, part 1 ends last, tell-robot success.
- 8.4 (UAT): branch run 50231428697 "dashboard-dist 3874557", "dashboard-uat-pictures 353611313" (no -1, -2, -3);
  main run 50233805534 (newest green full check before landing, with journeys (1 of 3)) "dashboard-uat-pictures
  353540686": +0.02%. After landing, main run 50235966704 lists dashboard-uat-pictures 353510998 once.
- 8.5: no qa-device run ran 038867be2, ae45f615c or main after 42f602a53 (the robot said "phones: none needed").
  Started partial run 50238173528 (only=u775,u731, default phone, main 80d80194b) through qa_dispatch.py at
  2026-12-18T06:12:55Z. Not ticked: its log must show the two "PASSED on its first try" lines (verify.md row 20).
- 8.6: robot run 50235574130: "**land/c10-machine-wait: LANDED** 42f602a5361f (CI passed on ae45f615c16a; main had
  moved only by paperwork, which no test reads)"; the next ci.yml run on main, 50235966704, every job success
  (inherit skipped).
- 8.7: no iPhone run yet. No ios.yml run on main since 42f602a53; trial/g6-flows-never-ran (624adc9f6) does not hold
  the change. The task 4.2 test pins are the proof until then (verify.md row 48).
- 8.8: pro-gain.md holds 17 Dec's 3 lines (the latest ended weekday; task 6.2's run, peak 39) and 18 Dec so far
  (00:00 to 06:13 UTC, 211 runs): median 11.3 min over 56 checks, peak 40 jobs; split at the landing: before 11.4
  min over 50, after 10.5 min over 6 (3 with journeys run: 10.1, 11.3, 11.4). Closes with `python
  scripts/ci/machine_load.py 2026-12-21` on or after 22 Dec 00:00 UTC (the first whole weekday after landing).
- 8.9: verify.md written by the verify helper (not a builder): 76 scenarios, 70 PASS, 5 NOT PROVEN (rows 3, 6, 16,
  20, 48, each with its closing trial), 1 N/A (62). Not ticked until the 5 close.

## Open from build

- Branch name: tasks 0 and 8.2 say land/machine-wait; the build brief says land/c10-machine-wait. Answer: land/c10-machine-wait (the brief wins; decision 39). Tasks 8.3 to 8.6 read that branch's runs.
- 3.5: design C13 breaks the new LANDING.md paragraph between "finish" and "the rebase", so the task 3.5 grep printed 0. Answer: the same words, with that line break moved to just before "keep both sides' lines"; the grep prints 1.
- 3.2: test_release_preflight's fake tool Broken has no taken_rows, so fault_log_check now stops at tf.taken_rows() before its scan_lines raises. Answer: left as is. The test still passes ("could not be checked"), a broken fault-log tool still stops a release, and that file is outside the change's file list.
- 3.6: land/flaky-fence (tip 266de9ab8) holds TF-123 for another fault than main's TF-123. Answer: not fixed here (another chat's branch). That branch needs `python3 scripts/ci/test_faults.py renumber` before it lands; the hand-over names it.
- 5.2: test_phone_gate's NightlyLane test test_a_red_round_needs_its_red_and_cancelled_pieces_again pinned the old limit (`self.assertLessEqual(len(runs), 3)`); design C11 did not name it, and RERUN_RUNS = 6 turned it red ("AssertionError: 6 not less than or equal to 3"). Answer: it now reads `pg.RERUN_RUNS` (the per-phone limit); the rest of the test (the same parts, and green partials on the release commit clear it) passes unchanged. Same file, so the file list holds.
- 7.1 to 7.3: test_land.py's helper state_paths holds the fake git (the tests are one line each), and it matched the own-files call exactly (`a == ("diff", "--name-only", ...)`), so after the --no-renames edit the 2 old tests that use it would get an empty list. Answer: the helper's fake git ignores "--no-renames" when it matches a diff call and takes 2 new arguments, merge_base and own_files; the 2 new OwedLocksHoldOnlyWhatTheyTouch tests call it with those instead of copying it.
- 7.2: design C14 calls test_phones_state_lists_both_paths_of_a_renamed_flow "a copy of test_state_waits_for_phones_before_landing", but that test fakes phones_state itself, so no diff call of phones_state can be seen there. Answer: the new test calls land.phones_state directly (as test_fixes_red_and_phones_skip_pass_the_gate does) with a fake git that records every "diff" call and a recording needs_phones; it asserts the one diff call holds "--name-only" and "--no-renames" and that both flow paths reach needs_phones.
- 8.1: the commit also holds tasks.md (ticks and notes); design "Files" does not name it, the card's file_boundary does. Answer: kept in the commit. 8.1 and 8.2 are not ticked here (their proofs come after the commit); the hand-over holds them, and the next paperwork commit ticks them.
- 8.9 (row 56): release-gate-per-test was archived into openspec/specs/test-trust (1c2fcd136) 17 minutes before this change landed, so the change's RERUN_RUNS edit went to the archive copy and the live spec still said "at most 3 partial runs per phone". Answer: the verify paperwork commit changes that line to "at most phone_gate.RERUN_RUNS (6) partial runs per phone".
- 8.8: machine_load.py counts a light push's skipped placeholder job "journeys (${{ matrix.shard }} of 3)" as a journeys part, so light checks (3 to 6 min) count as full checks (18 Dec: 56 counted, 35 had journeys that ran; median 11.3 against 11.6). Answer: not fixed here (code, needs a land/ branch); the fix is to count a run only when a "journeys (" job's conclusion is not skipped, with a test. The 17 Dec baseline has the same flaw.
- 8.5: the robot landed this change with "phones: none needed" although it changes apps/mobile/qa/run-device-qa.sh (the maestro() wrapper every phone flow goes through): flows_to_check.py names no part for a runner change. Answer: not fixed here; the after-landing run 50238173528 covers this change. A runner change should plan a whole or partial phone run (planner gap for the main chat).
