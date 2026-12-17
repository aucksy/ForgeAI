# Verify map: release-gate-per-test

One row per scenario of specs/test-trust/spec.md: the test that proves it (scripts/ci/test_phone_gate.py classes unless named) or the task 4.x proof in tasks.md "Build notes".

| # | Requirement | Scenario | Proved by |
|---|---|---|---|
| 1 | Whole rounds run every part to its end | a red part does not stop its piece | test_qa_shards.py test_the_workflow_builds_once_and_checks_every_shard (no QA_FAILFAST, fail-fast: false); test_phone_gate.py RoundParts.test_the_runner_prints_the_green_end_line_the_gate_reads; task 4.1 (first whole round on the new runner) |
| 2 | Whole rounds run every part to its end | a red canary still stops the round (still works) | test_qa_shards.py test_the_workflow_builds_once_and_checks_every_shard (the step "A red canary stops the round" is kept) |
| 3 | Each phone lane starts from its newest finished round | a red round is the base | NightlyLane.test_a_red_round_needs_its_red_and_cancelled_pieces_again; task 4.2 |
| 4 | Each phone lane starts from its newest finished round | a round made last on older code is not newer | RoundParts.test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary |
| 5 | Each phone lane starts from its newest finished round | a round whose build failed says nothing | RoundParts.test_round_pieces_of_the_real_round; RoundParts.test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary |
| 6 | Each phone lane starts from its newest finished round | a round with one odd piece still counts | RoundParts.test_round_pieces_of_the_real_round; NightlyLane.test_a_red_round_needs_its_red_and_cancelled_pieces_again |
| 7 | Each phone lane starts from its newest finished round | the newest round cannot be read | NightlyLane.test_an_unreadable_newest_round_blocks_naming_it_and_starts_nothing; IosRound.test_a_cancelled_job_with_no_log_counts_as_unread (a failed job's missing log still blocks) |
| 8 | Each phone lane starts from its newest finished round | a cancelled newer round | RoundParts.test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary; NightlyLane.test_a_cancelled_newer_round_asks_for_the_canary_again |
| 9 | Each phone lane starts from its newest finished round | a green whole round on the release commit (still works) | NightlyLane.test_green_base_and_a_partial_of_the_touched_part_passes |
| 10 | The red parts come from each part's own end line | only the red u-part | RoundParts.test_only_a_upart_with_its_own_green_end_counts; NightlyLane.test_only_the_red_part_of_a_failed_piece_runs_again |
| 11 | The red parts come from each part's own end line | a part that stopped halfway | RoundParts.test_only_a_upart_with_its_own_green_end_counts |
| 12 | The red parts come from each part's own end line | a failure outside the u-parts (the crash scan) | RoundParts.test_a_failure_outside_the_uparts_reruns_every_part |
| 13 | The red parts come from each part's own end line | a u-part whose function is missing | RoundParts.test_the_runner_prints_the_green_end_line_the_gate_reads (exit 127 line); RoundParts.test_a_failure_outside_the_uparts_reruns_every_part |
| 14 | The red parts come from each part's own end line | a function the runner cannot find outside upart | RoundParts.test_the_runner_prints_the_green_end_line_the_gate_reads (command_not_found_handle); RoundParts.test_a_failure_outside_the_uparts_reruns_every_part; task 1.4 (0 "command not found" in round 49760969607) |
| 15 | The red parts come from each part's own end line | a round older than this change | RoundParts.test_only_a_upart_with_its_own_green_end_counts; task 4.4 (rounds before this change: all parts of each red piece) |
| 16 | The red parts come from each part's own end line | a red chain part | RoundParts.test_a_red_chain_part_brings_the_whole_chain; task 4.4 round 49760994689 |
| 17 | The red parts come from each part's own end line | red only in the report job, a part that never ran | ReportJob.test_a_part_that_never_ran_reruns_only_that_part |
| 18 | The red parts come from each part's own end line | red only in the report job, too many start-state resets | ReportJob.test_resets_rerun_every_part_of_each_piece_that_had_one; ReportJob.test_round_reader_reads_the_report_and_every_piece_on_resets |
| 19 | The red parts come from each part's own end line | a piece red only because of its start-state resets | ReportJob.test_a_red_piece_whose_parts_all_passed_reruns_all_its_parts |
| 20 | The red parts come from each part's own end line | a red piece and a part that never ran in a green piece | ReportJob.test_a_red_piece_and_a_part_that_never_ran_in_a_green_piece |
| 21 | The red parts come from each part's own end line | red only in the report job, and its evidence did not arrive | ReportJob.test_evidence_that_did_not_arrive_needs_a_whole_round; ReportJob.test_a_green_piece_with_wrong_evidence_reruns_all_its_parts |
| 22 | The red parts come from each part's own end line | red only in the report job, and its log names no known cause | ReportJob.test_the_printed_step_script_is_not_the_part_check; ReportJob.test_an_unknown_report_cause_needs_a_whole_round; ReportJob.test_a_failed_report_step_the_log_does_not_explain_needs_a_whole_round |
| 23 | The red parts come from each part's own end line | a red piece, and the report job timed out | ReportJob.test_a_report_job_that_did_not_fail_or_pass_needs_a_whole_round |
| 24 | The red parts come from each part's own end line | red only in the report job, and its log cannot be read | NightlyLane.test_an_unreadable_newest_round_blocks_naming_it_and_starts_nothing (round_reader raises: "re-check"); task 4.6 |
| 25 | A test-runner edit re-runs only the parts it touches | a new test part is added to the runner | RunnerScope.test_a_new_part_reruns_only_that_part |
| 26 | A test-runner edit re-runs only the parts it touches | one test part's lines change | RunnerScope.test_one_parts_lines_rerun_only_that_part; task 4.5 (0b729d892) |
| 27 | A test-runner edit re-runs only the parts it touches | a helper only one part calls changes | RunnerScope.test_a_helper_only_one_part_calls_counts_as_that_part |
| 28 | A test-runner edit re-runs only the parts it touches | a runner edit asks for no iPhone or journeys run | RunnerScope.test_decide_asks_only_for_the_parts_and_never_for_journeys_or_iphone; task 4.5 (journeys [], ios_whole []) |
| 29 | A test-runner edit re-runs only the parts it touches | the runner's shared lines change | RunnerScope.test_shared_lines_need_the_whole_round_and_name_them; RunnerScope.test_a_function_nothing_calls_and_a_helper_many_parts_call_are_shared; task 4.5 (b413c757a) |
| 30 | A test-runner edit re-runs only the parts it touches | a part's start line changes | RunnerScope.test_a_changed_or_removed_start_line_is_shared |
| 31 | A test-runner edit re-runs only the parts it touches | a helper of the uat chain changes | RunnerScope.test_a_uat_chain_call_line_is_the_part_it_calls; RunnerScope.test_the_uat_chain_is_asked_as_uatc_never_uat |
| 32 | A test-runner edit re-runs only the parts it touches | the runner's diff cannot be read | RunnerScope.test_a_runner_diff_git_could_not_give_is_shared |
| 33 | A test-runner edit re-runs only the parts it touches | still works: an app file on the whole-run list changes | NightlyLane.test_shared_code_needs_the_whole_run; RunnerScope.test_decide_asks_only_for_the_parts_and_never_for_journeys_or_iphone |
| 34 | A partial run counts only for what it proved | a chain part brings in the earlier ones | RoundParts.test_a_partial_run_proves_the_chain_it_ran_minus_what_it_skipped |
| 35 | A partial run counts only for what it proved | a skipped part | RoundParts.test_a_partial_run_proves_the_chain_it_ran_minus_what_it_skipped |
| 36 | A partial run counts only for what it proved | a named u-part that never ran | RoundParts.test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line |
| 37 | A partial run counts only for what it proved | a protected part that passed only on its retry | RoundParts.test_covered_by_counts_what_a_run_proved_and_not_a_retry_for_strict_parts |
| 38 | The re-runs start side by side and the release waits for them | three runs | RoundParts.test_reruns_pack_into_at_most_three_runs_side_by_side; test_release_speed.py Preflight.test_several_partial_runs_start_side_by_side |
| 39 | The re-runs start side by side and the release waits for them | a fix-me blocker | test_release_speed.py Preflight.test_several_partial_runs_start_side_by_side; NightlyLane.test_a_blocked_round_names_its_lanes_for_the_release_helper |
| 40 | The re-runs start side by side and the release waits for them | the re-runs are still running | NightlyLane.test_the_release_waits_for_the_red_parts_partial_runs |
| 41 | The iPhone gate counts each group's newest result | one red group | IosRound.test_a_red_group_reruns_all_its_names; IosRound.test_ios_gate_asks_for_a_trial_of_the_red_group |
| 42 | The iPhone gate counts each group's newest result | a 15-minute set-up failure | IosRound.test_the_newest_complete_run_is_the_base; IosRound.test_a_cancelled_build_with_no_log_is_passed_over; task 4.3 (passed over 50024339001) |
| 43 | Journeys count from their newest finished run | a red journeys run | NightlyLane.test_journeys_lane_takes_the_newest_finished_run; NightlyLane.test_journeys_lane_needs_a_journeys_run_when_the_changes_reach_one |
