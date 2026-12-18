# Verify: machine-wait (R-1090, F406 change 10)

Verify helper (not a builder of this change), 18 Dec 2026 06:00 to 06:40 UTC, on a fresh worktree of origin/main
80d80194b (the change landed as 42f602a53 on the plan commit 8702e19d2). Judged from the code on main, the tests and
real cloud runs, not from the build notes alone.

Cloud runs read:
- Branch build check on the built commit 038867be2: ci.yml run 50231428697, every job success or skipped, no
  journeys-pictures job. On the rebased commit ae45f615c: run 50233178297, the same, tell-robot success.
- Landing robot run 50235574130: "**land/c10-machine-wait: LANDED** 42f602a5361f (CI passed on ae45f615c16a; main
  had moved only by paperwork, which no test reads)".
- Build check on main for 42f602a53: ci.yml run 50235966704, every job success (inherit skipped), tell-robot success.
  Its check job ran the change's test files in the cloud: test_journeys_last 15, test_machine_load 8,
  test_cloud_checks_guard_main 15, test_run_end 24, test_qa_label 42, test_test_faults 41, test_land 88,
  test_prepush_fast 39, test_ios_flow_lint 5, test_phone_gate 107; 42 "OK" lines, no "FAILED (".
- Light push on main after landing: ci.yml run 50237242391 (80d80194b).
- Local (one small file, seconds): the maestro() wrapper from run-device-qa.sh under bash with a fake maestro, through
  test_qa_label.MaestroWrapperRetries.wrapper: a console naming MaestroDriverStartupException gave 2 calls and
  "FREED"; "Assertion is false" plus DeviceServerDiedException gave 1 call.

Result: 76 scenarios. 70 PASS, 5 NOT PROVEN (each with the trial that closes it), 1 not applicable. Rows 56 and 76
carry a note.

## Scenarios (76)

| # | Scenario | Built | Proof | Result |
|---|----------|-------|-------|--------|
| 1 | still works: a light push skips the journeys | yes | run 50237242391 (main, after landing): "journeys (${{ matrix.shard }} of 3)" skipped, no join step ran, no journeys-pictures job | PASS |
| 2 | a full check with every part green | yes | run 50235966704 artifacts: dashboard-dist and dashboard-uat-pictures (353510998) once; no dashboard-uat-pictures-1, -2 or -3 | PASS |
| 3 | a check with a red part | yes | ci.yml step "One set of failure traces (admin-journeys-traces)" (pattern admin-journeys-traces-*); `test_journeys_last.py PartState.test_traces_only_after_a_failure`. No build check with a red journeys part has run since the landing | NOT PROVEN: the first ci.yml run after 42f602a53 with a red journeys part: `gh api repos/aucksy/ForgeAI/actions/runs/<id>/artifacts --jq '.artifacts[].name'` lists admin-journeys-traces once and dashboard-uat-pictures once |
| 4 | the last part joins | yes | run 50235966704: "journeys_last: part 3 of 3 ends last: it joins the pictures"; only part 3's "One set of UAT pictures" step ran (success), parts 1 and 2 skipped it; the download comes from part 3's own job, so no machine wait. Also run 50231428697 (part 3) and 50233178297 (part 1 ends last) | PASS |
| 5 | a part ends while another is still testing | yes | run 50235966704: "part 1 of 3 is not the last to end: the last part joins the pictures" and the same for part 2; `PartState.test_a_part_still_testing_means_not`, `test_main_not_last` | PASS |
| 6 | a red part gets one traces download | yes | `PartState.test_traces_only_after_a_failure`; ci.yml traces step runs only when `steps.last.outputs.traces == 'true'` | NOT PROVEN live: same trial as row 3 |
| 7 | a green check has no traces join | yes | run 50235966704 jobs API: "One set of failure traces (admin-journeys-traces)" skipped in journeys (1 of 3), (2 of 3) and (3 of 3) | PASS |
| 8 | still works: one set of pictures | yes | task 8.4: branch run 50231428697 "dashboard-uat-pictures 353611313", no part download; main run 50233805534 (newest green full check before landing) "dashboard-uat-pictures 353540686": +0.02% | PASS |
| 9 | still works: the robot is told after every job | yes | ci.yml tell-robot `needs: [scope, inherit, check, mobile, mobile-zones, panel, journeys, database, razorpay-test-mode]` (no journeys-pictures); run 50233178297 tell-robot success; robot run 50235574130 read it ("CI passed on ae45f615c16a") | PASS |
| 10 | two parts decide at once | yes | `PartState.test_both_at_the_decision_step_the_higher_part_joins` | PASS |
| 11 | a part whose join was skipped counts as ended | yes | `PartState.test_a_part_whose_join_was_skipped_counts_as_ended` | PASS |
| 12 | a part that joins or joined means this part joins nothing | yes | `PartState.test_a_joining_part_means_not`; run 50235966704: exactly one part ran the join | PASS |
| 13 | another part is between its upload and its decision | yes | `PartState.test_a_part_past_its_upload_means_wait`, `test_a_part_that_just_decided_means_wait`, `test_main_waits_then_joins`, `test_main_joins_after_60_seconds` | PASS |
| 14 | GitHub cannot be read | yes | `PartState.test_main_never_fails` (exit 0, output "last=false\ntraces=false", "could not read the run's jobs"); ci.yml step continue-on-error, 3 minutes | PASS |
| 15 | fewer parts found | yes | `PartState.test_fewer_than_two_other_parts_means_not` | PASS |
| 16 | still works: a cancelled run joins nothing | yes | ci.yml: the decision step and both joins have `if: ${{ !cancelled() ... }}`. No ci.yml run was cancelled after the landing (gh run list --status cancelled: none) | NOT PROVEN live: the first cancelled ci.yml run on a land/ branch after 42f602a53 (a newer push): `gh run view <id> -R aucksy/ForgeAI --json jobs` shows "Is this the last journeys part?" and both joins not run (skipped or cancelled) in every journeys part |
| 17 | the driver did not start | yes | local wrapper run (above): MaestroDriverStartupException console gave 2 maestro calls and "FREED"; the chain in run-device-qa.sh line 150 names it | PASS |
| 18 | still works: a real failed step is never retried | yes | `MaestroWrapperRetries.test_a_real_failed_step_is_never_retried` (CI run 50235966704) and the local run above (1 call) | PASS |
| 19 | still works: a busy port is a cloud fault | yes | `test_qa_label.py ... test_port_refused` reads "Failed to bind to address 0.0.0.0/0.0.0.0:7001" | PASS |
| 20 | still works: a green one-try part runs once | yes | phone run 50238173528 (qa-device.yml, partial u775,u731, default phone, main 80d80194b), started 2026-12-18T06:12:55Z through qa_dispatch.py, still running at this verify | NOT PROVEN: when run 50238173528 ends, `gh run view 50238173528 -R aucksy/ForgeAI --log \| grep "PASSED on its first try\|NO RETRY\|phone driver died"` must show "PART U775 PASSED on its first try (it never runs twice)" and "PART U731 PASSED on its first try (it never runs twice)" |
| 21 | the 17 Dec line in a normal part | yes | `MaestroWrapperRetries.test_device_server_died_is_retried` (2 calls, "FREED", "freeing it and running the part once more") | PASS |
| 22 | the labeller calls the 17 Dec line a cloud fault | yes | `test_device_server_died_17_dec_is_a_cloud_fault`; qa_label.py line 91 holds "Device server died" | PASS |
| 23 | a busy port | yes | `MaestroWrapperRetries.test_failed_to_bind_is_retried` | PASS |
| 24 | the words stay together | yes | `test_every_driver_death_word_is_in_the_runner_and_the_labeller` | PASS |
| 25 | a one-try part whose flow took no step | yes | `MaestroWrapperRetries.test_one_try_part_before_any_step_is_retried` | PASS |
| 26 | a one-try part whose flow took a step | yes | `MaestroWrapperRetries.test_one_try_part_after_a_step_is_not_retried`; the cloud-fault label: `test_driver_death_in_a_flow_is_cloud` | PASS |
| 27 | a one-try part with no step record | yes | `MaestroWrapperRetries.test_one_try_part_with_no_record_is_not_retried` | PASS |
| 28 | every one-try part names itself | yes | `test_every_no_retry_part_names_itself`; run-device-qa.sh: `local rc=0 QA_ONE_TRY_PART=u775` (part_u775) and `... QA_ONE_TRY_PART=u731` (part_u731); NO_RETRY="u775 u731" | PASS |
| 29 | a one-try part in a whole phone run | yes | the local sits in the part function itself, so a chain call gets it as upart does; pinned by `test_every_no_retry_part_names_itself` | PASS |
| 30 | two rows with one number | yes | `test_test_faults.py ... test_the_committed_log_is_valid` ("ids are unique"); its CI step "Test-fault log rows are valid (R-928)" ran 41 tests OK in run 50235966704 | PASS |
| 31 | still works: the check of main's log | yes | `python scripts/ci/test_faults.py check --ref origin/main` on 80d80194b printed "ok" (18 Dec) | PASS |
| 32 | the next number sees the other branches | yes | `FaultIds.test_next_number_reads_every_list`, `test_taken_rows_reads_main_and_land_branches` | PASS |
| 33 | the replay on the real branches | yes | task 3.6: 21 land branches, 1 clash named (land/flaky-fence TF-123, plan found 4 earlier); replay again 18 Dec: 21 branches, 0 clash lines (land/flaky-fence is gone); `FaultIds.test_id_problems_names_each_clash` | PASS |
| 34 | a push that reuses main's number stops | yes | `IdClashesStopPushes.test_an_unrebased_row_with_main_s_number_stops`, `test_a_rebased_log_with_main_s_number_twice_stops` | PASS |
| 35 | an edited row is not a clash | yes | `IdClashesStopPushes.test_an_edited_main_row_passes`; `FaultIds.test_an_edited_main_row_is_not_renumbered` | PASS |
| 36 | a push to a plan branch goes on | yes | `IdClashesStopPushes.test_a_push_to_a_plan_branch_passes` | PASS |
| 37 | still works: the overdue-unknown hold | yes | `UnexplainedRedsStopPushes.test_refused` and its 4 `test_allowed_*` cases (test_prepush_fast 39 OK in run 50235966704); id_clash sits after unknown_hold | PASS |
| 38 | still works: a push that does not change the fault log | yes | `IdClashesStopPushes.test_a_push_that_does_not_change_the_log_passes` | PASS |
| 39 | renumber after a rebase | yes | `FaultIds.test_renumber_after_a_rebase` | PASS |
| 40 | two branch rows with one number | yes | `FaultIds.test_two_branch_rows_with_one_number` | PASS |
| 41 | nothing to renumber | yes | `python scripts/ci/test_faults.py renumber` on main 80d80194b printed "nothing to renumber"; `git status` clean after | PASS |
| 42 | the landing guide says what to do | yes | docs/LANDING.md "## A clash in the fault log's numbers (machine-wait, 18 Dec 2026)"; task 3.5 grep prints 1 | PASS |
| 43 | still works: every share flow still runs | yes | ios.yml diff of the change: 19 lines in, 2 out (the old step limit and the old clock-ahead line, both replaced); flows a, b, life, life-lock, push, life-swipe untouched; `test_ios_yml_keeps_the_do_not_retry_list` | PASS |
| 44 | a red share flow never turns the iPhone run red | yes | the share step keeps continue-on-error (unchanged line) | PASS |
| 45 | a slow share run finishes | yes | ios.yml share step `timeout-minutes: 45` (line 1138); `test_the_share_step_has_45_minutes` | PASS |
| 46 | the pin of the limit | yes | `IosFlowSteps.test_the_share_step_has_45_minutes` (red before, task 4.1) | PASS |
| 47 | the limit stops the share step | yes | ios.yml: clock-ahead line touches $RUNNER_TEMP/r858-clock-ahead; the next step "Put the Mac clock back after the share step (R-858)" puts it back and prints "clock put back: <date>"; `test_the_clock_goes_back_after_the_share_step` | PASS (pinned by test; a live run that hits the 45-minute limit has not happened) |
| 48 | a share step that ended by itself | yes | ios.yml prints "the share step left the clock as it was" when no marker. No ios.yml run on main has run the share step since the landing (newest main-based runs are trials on other branches) | NOT PROVEN live (task 8.7): the first ios.yml run on main after 42f602a53 that runs the share step: `gh run list -R aucksy/ForgeAI --workflow ios.yml --branch main --limit 5`, then `gh run view <id> --log \| grep "clock put back\|the share step left the clock as it was"` shows one of the 2 lines |
| 49 | a skipped share step | yes | the clock step runs only when the share step was not skipped; pinned by `test_the_clock_goes_back_after_the_share_step` | PASS |
| 50 | the pin of the clock step | yes | `IosFlowSteps.test_the_clock_goes_back_after_the_share_step` (red before, task 4.1) | PASS |
| 51 | phone re-runs per phone | yes | phone_gate.py `RERUN_RUNS = 6`; `RoundParts.test_github_pro_allows_six_reruns_per_phone` | PASS |
| 52 | the build check's machine guard | yes | `test_cloud_checks_guard_main.py ... test_one_run_uses_at_most_11_machines_at_once` | PASS |
| 53 | still works: Mac groups stay 5 | yes | `git diff 8702e19d2 42f602a53 -- .github/workflows/ios.yml \| grep -c max-parallel` prints 0 | PASS |
| 54 | still works: the release check's partial runs | yes | `test_reruns_pack_into_at_most_three_runs_side_by_side` (explicit 3) and the 6 test; test_release_preflight and test_phone_gate (107) OK in run 50235966704 | PASS |
| 55 | still works: exercise clips render 20 at once | yes | exercise-clips.yml `max-parallel: 20`, comment "half of GitHub Pro's 40, so build checks keep the rest" | PASS |
| 56 | the open specs say the new limits | yes, fixed in this verify | faster-check spec line 42: "at most 11 machines ... in the 40 jobs GitHub ...". release-gate-per-test was archived into openspec/specs/test-trust (1c2fcd136, 05:38 UTC) 17 minutes before this change landed, so the change's edit went to the archive copy and the live spec still said "at most 3 partial runs per phone". This verify's paperwork commit changes that line to "at most phone_gate.RERUN_RUNS (6) partial runs per phone" (the archive copy's words). A grep of openspec/specs, LANDING.md, scripts and workflows finds no other old limit | PASS (after the fix) |
| 57 | a day with no full build check | yes | `test_machine_load.py Main.test_main_with_no_full_check` | PASS |
| 58 | an end and a start in the same second | yes | `Peak.test_an_end_sorts_before_a_start` | PASS |
| 59 | a job listed twice | yes | `Peak.test_dedupe_counts_a_job_once` | PASS |
| 60 | a wrong day | yes | `Main.test_main_refuses_a_wrong_day` | PASS |
| 61 | a busy day on 40 machines | yes | pro-gain.md: 17 Dec's 3 lines (peak 39, above 20), plus 18 Dec so far (peak 40) | PASS |
| 62 | a quiet day | yes | 17 Dec's peak was 39 and 18 Dec's so far 40, so the quiet-day line is not needed | N/A |
| 63 | a renamed phone flow | yes | `PhonesBeforeLanding.test_phones_state_lists_both_paths_of_a_renamed_flow` | PASS |
| 64 | still works: the robot's other rules | yes | test_land "Ran 88 tests", OK in run 50235966704 | PASS |
| 65 | still works: a branch without phone files lands as before | yes | robot run 50237761797 (after landing): land/r1050-archive, land/r1067-archive and land/system-map "phones: none needed", each waiting only on its build check | PASS |
| 66 | a phone-test lock holds a branch that changes app code or phone tests | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_a_phone_test_lock_holds_a_branch_that_changes_app_code_or_phone_tests` | PASS |
| 67 | a phone-test lock lets other work land | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_a_phone_test_lock_lets_other_work_land` | PASS |
| 68 | an iPhone fault holds both phone-test folders | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_an_iphone_row_holds_both_phone_test_folders` | PASS |
| 69 | a unit-test lock holds branches that change app or server code or a JS test | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_a_unit_test_lock_holds_branches_that_change_app_server_or_test_code` | PASS |
| 70 | a card lock holds branches that change a card | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_a_card_lock_holds_branches_that_change_a_card` | PASS |
| 71 | a checker lock holds branches that change checks | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_a_checker_lock_holds_branches_that_change_checks` | PASS |
| 72 | a cause with no area still holds every branch | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_a_cause_with_no_area_still_holds_every_branch` | PASS |
| 73 | files not known keep the old rule | yes | `test_files_not_known_hold_as_the_old_rule`, `test_state_with_no_merge_base_keeps_the_old_rule`, `test_a_failed_file_list_holds_as_the_old_rule` | PASS |
| 74 | the robot passes the branch's own files | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_state_hands_the_branch_own_files_to_the_hold`; land.py's own-files call uses --no-renames (task 7.3 grep 4) | PASS |
| 75 | a renamed test | yes | `OwedLocksHoldOnlyWhatTheyTouch.test_state_lists_both_paths_of_a_renamed_file` (red before, task 7.2) | PASS |
| 76 | the replay on the real branches | yes | replay again 18 Dec with main's land.py (`python openspec/changes/archive/2026-12-18-wait-guard/build/replay_hold.py .`): "held old/new: 2026-12-18: 0/0; 2026-12-19: 21/8; 2026-12-20: 21/8; 2026-12-21: 21/8; 2026-12-23: 21/8; 2026-12-25: 21/21". 19 to 23 Dec: only branches with a phone or tests count above 0 are held. 25 Dec: TF-133 (cause lint-not-run-before-push, owed R-1081, due 24 Dec) is a cause with no area, so it holds every branch, as row 72 says | PASS (25 Dec explained by TF-133) |

## Other checks

- Card check: the "No Gaps card check" step passed in run 50235966704 (87 tests OK).
- Fault numbers: `test_faults.py check --ref origin/main` "ok"; the change's own commit check (task 8.1) "ok".
- What still closes this change: rows 3, 6, 16, 20 and 48 (above), then task 8.10 (card done) and 8.11 (archive).
