# Verify: release-gate-per-test (R-1069)

Fresh verifier, 18 Dec 2026, openspec-verify-change. Worktree D:/Apps/ForgeAI/wt-c4, branch c4-notes (origin/main plus
one notes commit; the code landed as e34ff3e49 and 79a327b3b, both ancestors of HEAD). The code read is HEAD's, which
also holds later changes (R-1068, R-1073 to R-1077) to the same files.

## Summary

| Dimension | Status |
|---|---|
| Completeness | 20/21 tasks ticked; the open one is 5.2 (this verify). 7 ADDED requirements, all found in the code. |
| Correctness | 7/7 requirements built; 43/43 scenarios PASS (3 with a weaker proof, see Warnings). |
| Coherence | Design D1 to D17 followed, except one wording gap between D3/the spec and the code on an unreadable failed-piece log (W1). |

Tests run locally (once each): `python -m unittest scripts.ci.test_phone_gate`: `Ran 106 tests` `OK`;
`python -m unittest scripts.ci.test_qa_shards`: `Ran 20 tests` `OK`. Every test named below exists in those files or
in scripts/ci/test_release_speed.py (Preflight, read, not run).

Live check of task 4.1 (reads only): nightly round 50184139090 (head bfc37491f, holds 79a327b3b, finished, failure):
77 `PASSED on its first try` lines, no fail-fast stop line, 0 `COMMAND NOT FOUND`, 0 `command not found`; every piece
prints `status outside the u-parts`, 0 except 2-gym-backup (1); in 2-gym-backup `PART INV-e FAILED` (log line 568) is
followed by INV-f1 to INV-f3 and `part P0 start`, so the red piece ran on. Its report job: `start-state resets in this
round: 1`, `SHARD CHECK FAILED: shard 2-gym-backup ended with a failure`. Matches the build notes.

## Scenarios

Files: pg = scripts/ci/phone_gate.py, rs = scripts/ci/release_scope.py, rp = scripts/ci/release_preflight.py,
runner = apps/mobile/qa/run-device-qa.sh, wf = .github/workflows/qa-device.yml. Tests: test_phone_gate.py classes
unless named.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | a red part does not stop its piece | wf sets no QA_FAILFAST (qa_failfast() in runner returns at once); runner upart() prints "PART $up PASSED on its first try" | test_qa_shards.py test_the_workflow_builds_once_and_checks_every_shard (assertNotIn "QA_FAILFAST="); RoundParts.test_the_runner_prints_the_green_end_line_the_gate_reads; task 4.1 (re-read live above) | PASS |
| 2 | a red canary still stops the round (still works) | wf step "A red canary stops the round" (if: failure() && matrix.shard == '0-canary', cancels the run) | test_qa_shards.py test_the_workflow_builds_once_and_checks_every_shard (asserts the if line and the cancel URL) | PASS |
| 3 | a red round is the base | pg newest_round, round_red_parts, nightly_lane (want = changed parts + red) | test_phone_gate.py NightlyLane.test_a_red_round_needs_its_red_and_cancelled_pieces_again; NightlyLane.test_only_the_red_part_of_a_failed_piece_runs_again; task 4.2 | PASS |
| 4 | a round made last on older code is not newer | pg round_order (commit time, then created_at), newest_round | test_phone_gate.py RoundParts.test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary (late_on_old run 4 loses to run 2) | PASS |
| 5 | a round whose build failed says nothing | pg round_pieces ("job build did not pass"), newest_round notes; nightly_lane says "passed over ..." | test_phone_gate.py RoundParts.test_round_pieces_of_the_real_round; RoundParts.test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary (bad build: base 1, note names build) | PASS |
| 6 | a round with one odd piece still counts | pg round_pieces (missing job = "unknown"), piece_red_parts (unknown = all parts) | test_phone_gate.py RoundParts.test_round_pieces_of_the_real_round ("critic 4": 4-workout unknown); NightlyLane.test_a_red_round_needs_its_red_and_cancelled_pieces_again | PASS |
| 7 | the newest round cannot be read | pg newest_round (except: error text), nightly_lane (UNREAD, "could not be read"), nightly_path ("re-check"), rp dispatch_plan (only phone kinds and journeys start runs) | test_phone_gate.py NightlyLane.test_an_unreadable_newest_round_blocks_naming_it_and_starts_nothing; IosRound.test_a_cancelled_job_with_no_log_counts_as_unread; the "re-check" name and "starts nothing" by code reading (no direct test, W2) | PASS |
| 8 | a cancelled newer round | pg newest_round (cancelled round on an ancestor adds qa_shards.CANARY = "u444 u401") | test_phone_gate.py RoundParts.test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary; NightlyLane.test_a_cancelled_newer_round_asks_for_the_canary_again | PASS |
| 9 | a green whole round on the release commit (still works) | pg newest_round (plain_green: info None), nightly_lane (want empty: "nothing to re-run", returns True) | test_phone_gate.py NightlyLane.test_green_base_and_a_partial_of_the_touched_part_passes (the same path with one touched part covered); the zero-change case by code reading (W2) | PASS |
| 10 | only the red u-part | pg piece_red_parts (UPART_GREEN minus UPART_RED, only with "status outside the u-parts: 0") | test_phone_gate.py RoundParts.test_only_a_upart_with_its_own_green_end_counts; NightlyLane.test_only_the_red_part_of_a_failed_piece_runs_again (asks u750 and the touched ulook only) | PASS |
| 11 | a part that stopped halfway | pg piece_red_parts (a part with no end line stays in held; no end-of-run line = every part) | test_phone_gate.py RoundParts.test_only_a_upart_with_its_own_green_end_counts (LOG9 without END9 = all, clip included); RoundParts.test_the_runner_prints_the_green_end_line_the_gate_reads (u750 with no end line returned) | PASS |
| 12 | a failure outside the u-parts (the crash scan) | runner end: crash scan sets status, then `log "status outside the u-parts: $status ..."`; pg piece_red_parts (OUTSIDE_LINE != ["0"] = all) | test_phone_gate.py RoundParts.test_a_failure_outside_the_uparts_reruns_every_part (crash, profile, no end line, two end lines) | PASS |
| 13 | a u-part whose function is missing | runner upart(): `[ "$rc" != 127 ] \|\| { status=1; log "PART $up FAILED: its function $fn was not found (exit 127)"; }` (3 places), then FAILED TWICE / NO RETRY; command_not_found_handle also makes the end-of-run status 1 | test_phone_gate.py RoundParts.test_the_runner_prints_the_green_end_line_the_gate_reads (count 3); RoundParts.test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line (exit-127 line proves nothing); task 1.4 | PASS |
| 14 | a function the runner cannot find outside upart | runner command_not_found_handle (line 37) and the end block (`COMMAND NOT FOUND in this run`, status=1, before the outside line); pg NOT_FOUND in piece_red_parts and ran_parts | test_phone_gate.py RoundParts.test_the_runner_prints_the_green_end_line_the_gate_reads (text and order); RoundParts.test_a_failure_outside_the_uparts_reruns_every_part ("tap_helper"); RoundParts.test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line (part_uat_core: proves nothing); task 1.4, task 4.1 (0 lines live) | PASS |
| 15 | a round older than this change | pg piece_red_parts (no outside line = all parts) | test_phone_gate.py RoundParts.test_only_a_upart_with_its_own_green_end_counts ("old" log); task 4.4 (3 old rounds: every part of each red piece) | PASS |
| 16 | a red chain part | pg round_red_parts (need & ftc.CHAIN = whole CHAIN); pack_runs puts the chain in one run | RoundParts.test_a_red_chain_part_brings_the_whole_chain; task 4.4 round 49760994689 (all 22 chain parts) | PASS |
| 17 | red only in the report job, a part that never ran | pg _read_round (report log and steps), report_red_parts (NEVER_RAN) | test_phone_gate.py ReportJob.test_a_part_that_never_ran_reruns_only_that_part | PASS |
| 18 | red only in the report job, too many start-state resets | pg _read_round (reads every piece on RESETS_RED), report_red_parts (RESET_LINE per piece) | test_phone_gate.py ReportJob.test_resets_rerun_every_part_of_each_piece_that_had_one (1 + 2 resets: both pieces, not 10-z); ReportJob.test_round_reader_reads_the_report_and_every_piece_on_resets | PASS |
| 19 | a piece red only because of its start-state resets | pg piece_red_parts (`(held - (green - red)) or held`; no outside-0 line = all) | test_phone_gate.py ReportJob.test_a_red_piece_whose_parts_all_passed_reruns_all_its_parts (passes through the outside-line branch, not the `or held` branch: W3) | PASS |
| 20 | a red piece and a part that never ran in a green piece | pg round_red_parts + report_red_parts ("shard 8-x ..." of a red piece left to piece_red_parts) | test_phone_gate.py ReportJob.test_a_red_piece_and_a_part_that_never_ran_in_a_green_piece ({u750, u461}) | PASS |
| 21 | red only in the report job, and its evidence did not arrive | pg report_red_parts (EVIDENCE_STEPS, NO_DONE for every non-0- piece = None); nightly_lane block line "red outside its pieces ... 'Re-run failed jobs' on round ... may clear it" | test_phone_gate.py ReportJob.test_evidence_that_did_not_arrive_needs_a_whole_round; NightlyLane.test_a_round_red_only_in_its_report_job_needs_a_whole_round (block line) | PASS |
| 22 | red only in the report job, and its log names no known cause | pg report_red_parts (no CHECK_OK and no CHECK_LINE = None; unknown CHECK_LINE = None; failed step not in MAY_FAIL_STEPS = None) | ReportJob.test_the_printed_step_script_is_not_the_part_check (real log 49954327954); ReportJob.test_an_unknown_report_cause_needs_a_whole_round; ReportJob.test_a_failed_report_step_the_log_does_not_explain_needs_a_whole_round | PASS |
| 23 | a red piece, and the report job timed out | pg _read_round (report not success/failure: empty REPORT_LOG), report_red_parts("") = None; nightly_lane block line with "Re-run failed jobs" | test_phone_gate.py ReportJob.test_a_report_job_that_did_not_fail_or_pass_needs_a_whole_round (timed_out, cancelled, missing; green report = pieces alone) | PASS |
| 24 | red only in the report job, and its log cannot be read | pg _read_round (job_log(report) raises), newest_round (error text), nightly_lane (UNREAD), nightly_path ("re-check") | test_phone_gate.py NightlyLane.test_an_unreadable_newest_round_blocks_naming_it_and_starts_nothing (reader raises); report-log raise by code reading; task 4.6 | PASS |
| 25 | a new test part is added to the runner | rs runner_scope (born names: a new start line and list addition = the new part), decide(runner=) | test_phone_gate.py RunnerScope.test_a_new_part_reruns_only_that_part | PASS |
| 26 | one test part's lines change | rs runner_scope (region "part") | test_phone_gate.py RunnerScope.test_one_parts_lines_rerun_only_that_part; task 4.5 (0b729d892: parts ["u952"], part_only 2, shared_n 0) | PASS |
| 27 | a helper only one part calls changes | rs runner_scope (kind "fn": fn_parts) | test_phone_gate.py RunnerScope.test_a_helper_only_one_part_calls_counts_as_that_part | PASS |
| 28 | a runner edit asks for no iPhone or journeys run | rs decide (RUNNER with runner scope skips classify: never adds to journeys or ios_whole) | test_phone_gate.py RunnerScope.test_decide_asks_only_for_the_parts_and_never_for_journeys_or_iphone; task 4.5 (both commits: journeys [], ios_whole []) | PASS |
| 29 | the runner's shared lines change | rs runner_scope ("shared" reasons), decide ("... changed shared lines: <up to 3>") | test_phone_gate.py RunnerScope.test_shared_lines_need_the_whole_round_and_name_them; RunnerScope.test_a_function_nothing_calls_and_a_helper_many_parts_call_are_shared (RUNNER_PARTS_MAX = 12); task 4.5 (b413c757a) | PASS |
| 30 | a part's start line changes | rs runner_scope owner() (START_LINE on the old side or of a known part = shared) | test_phone_gate.py RunnerScope.test_a_changed_or_removed_start_line_is_shared (delete, new condition, rename) | PASS |
| 31 | a helper of the uat chain changes | rs runner_scope (_one: uat chain = "uatc") | test_phone_gate.py RunnerScope.test_the_uat_chain_is_asked_as_uatc_never_uat; RunnerScope.test_a_uat_chain_call_line_is_the_part_it_calls | PASS |
| 32 | the runner's diff cannot be read | rs runner_scope (no hunk or empty text = shared "the runner's diff or text could not be read from git"); scope reads with git_raw | test_phone_gate.py RunnerScope.test_a_runner_diff_git_could_not_give_is_shared | PASS |
| 33 | still works: an app file on the whole-run list changes | rs decide/classify ("whole"); pg nightly_lane (sc["whole"] = a whole run) | test_phone_gate.py NightlyLane.test_shared_code_needs_the_whole_run; RunnerScope.test_decide_asks_only_for_the_parts_and_never_for_journeys_or_iphone ("still works": src/db/repos/sets.ts) | PASS |
| 34 | a chain part brings in the earlier ones | pg ran_parts (CHAIN before a part not in ALONE) | test_phone_gate.py RoundParts.test_a_partial_run_proves_the_chain_it_ran_minus_what_it_skipped (d proves a, b, c, d) | PASS |
| 35 | a skipped part | pg ran_parts (SKIPPED_NAME) | test_phone_gate.py RoundParts.test_a_partial_run_proves_the_chain_it_ran_minus_what_it_skipped (br, u750 = u750) | PASS |
| 36 | a named u-part that never ran | pg ran_parts (a u-part needs its own green end line), proved_parts, covered_by | test_phone_gate.py RoundParts.test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line | PASS |
| 37 | a protected part that passed only on its retry | pg covered_by (strict parts count from first-try runs minus FLAKY), proved_parts (FLAKY_NAME) | test_phone_gate.py RoundParts.test_covered_by_counts_what_a_run_proved_and_not_a_retry_for_strict_parts ("critic 15") | PASS |
| 38 | three runs | pg pack_runs, nightly_lane (REPORT["partial"] = ";".join); rp partial_runs, dispatch_plan | RoundParts.test_reruns_pack_into_at_most_three_runs_side_by_side (["c,j", "u750"]); test_release_speed.py Preflight.test_several_partial_runs_start_side_by_side ("c,j;u750" = 2 runs) | PASS |
| 39 | a fix-me blocker | pg gate (REPORT["missing"] + "fix-me list"); rp dispatch_plan (starts nothing), missing_lines ("fix-me list: needs a fix first (the release check's summary says what)") | test_release_speed.py Preflight.test_several_partial_runs_start_side_by_side; NightlyLane.test_a_blocked_round_names_its_lanes_for_the_release_helper | PASS |
| 40 | the re-runs are still running | pg gate (first while loop: running_runs on NIGHT_LANES, sleep PHONE_POLL_SECONDS, up to PHONE_WAIT_SECONDS) | test_phone_gate.py NightlyLane.test_the_release_waits_for_the_red_parts_partial_runs (passes on the 3rd look; nothing running = blocks at once) | PASS |
| 41 | one red group | pg ios_round_red (all names of a red group), ios_gate (IOS_NEEDS partner), ios_cover | test_phone_gate.py IosRound.test_a_red_group_reruns_all_its_names; IosRound.test_ios_gate_asks_for_a_trial_of_the_red_group; IosRound.test_red_names_need_a_green_first_try_trial | PASS |
| 42 | a 15-minute set-up failure | pg ios_round_red ("its build job did not pass"), ios_round (next older run), ios_reader (no log read for a build that did not pass) | IosRound.test_the_newest_complete_run_is_the_base; IosRound.test_a_cancelled_build_with_no_log_is_passed_over; task 4.3 (passed over 50024339001) | PASS |
| 43 | a red journeys run | pg journeys_lane (red base = NIGHT_BLOCK until a green journeys run on the release commit) | test_phone_gate.py NightlyLane.test_journeys_lane_takes_the_newest_finished_run; NightlyLane.test_journeys_lane_needs_a_journeys_run_when_the_changes_reach_one | PASS |

43 PASS, none failed.

## Open from build: are the answers sound?

- 0.3: sound. Tasks 1.2 to 1.5 applied with no AssertionError and the tests are green on HEAD (106 and 20 OK).
- 2.1: sound. The task's proof command was wrong for a pretty-printed file; `json.load` of F-server-613.json loads
  (checked) and `git grep -o "QA_FAILFAST not set"` gives 2 hits (checked).
- 4.3: sound and a real fix. job_log_or_none returns None only for a cancelled or skipped job with HTTP 404, and every
  reader treats None as "all its parts or names run again". A failed job whose log cannot be read still raises, so its
  round is "re-check" (see W1).
- 3.1: sound as a decision, with a gap noted: a runner edit makes the landing robot start no phone run, so the new
  runner was first run by the nightly round. The live check above confirms that round behaves as the plan says.

## Issues

### CRITICAL
None.

### WARNING
- W1. Spec and design wording differ from the code on an unreadable log of a FAILED piece. The requirement "The red
  parts come from each part's own end line" and D3 say a piece whose log cannot be read re-runs ALL its parts; the
  code (pg _read_round with job_log_or_none) blocks the whole lane as "re-check" instead, and re-runs all parts only
  for a cancelled or skipped job with no log. The code is the safer side (it never passes a release wrongly), but a
  failed job whose log is gone for good would hold the lane until a newer round finishes. Recommendation: say this in
  the spec at archive (openspec-update-change: "a failed piece whose log cannot be read makes the round unreadable,
  re-check"), or return None for a 404 on a failed job too.
- W2. Scenarios 7 and 9 have no test of their exact case: nightly_path turning UNREAD into "re-check" (and
  release_preflight starting nothing for it), and a plain-green base with no changes returning True with nothing to
  re-run. Both are proven by code reading only. Recommendation: add NightlyLane tests for both.
- W3. The D3 branch "a failed piece, every part green-ended, outside line 0 = all parts" (pg piece_red_parts,
  `or held`) has no test; scenario 19's test reaches the same answer through the missing outside line. Recommendation:
  add OUT0 to that test's log.

### SUGGESTION
- S1. For a red piece with a timed-out report job (scenario 23) the block line says the round is "red outside its
  pieces", which is not quite what happened; the "Re-run failed jobs" advice is right. Consider a separate wording.
- S2. flows_to_check names no phone run for a runner edit, so runner edits land unproven on a phone (Open 3.1).
  Consider having the landing robot run the parts runner_scope names.

## Final assessment

No critical issues. 3 warnings and 2 suggestions to consider. Ready for archive (with noted improvements); task 5.2
can be ticked with this file as its proof.
