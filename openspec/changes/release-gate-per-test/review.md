# Review: goldfish-critic, 17 Dec 2026 (extra high effort)

Read against main (old code) and a scratch copy with the plan's edits applied. Verdict: do not build as written.

| # | Sev | Find | Fix taken (see design.md "Critic answers") |
|---|---|---|---|
| 1 | A | A round red only from its report job (more than 2 start-state resets, or qa_shards check: a part never ran) has every piece green, so the gate saw "nothing red". | A finished round that is not green and has no red piece needs a whole round (report job red = unknown). |
| 2 | A | Chain parts after a red chain part (k..r after j) passed on broken state but counted. | A red or unknown A..R chain part re-runs the whole chain (one ~128 min run). |
| 3 | A | A canary-stopped round may end with its canary job "cancelled", so it read as "replaced" and its canary evidence was dropped. | Every cancelled round newer than the base adds the canary parts. |
| 4 | A | A newer round with one odd piece was skipped whole; its red pieces were lost. | Only a failed plan or build job means "says nothing"; an odd piece re-runs all its parts. |
| 5 | A | qa-labels rows name the Maestro folder ("uat-a2"), not "uat-a2.yaml", so rows never map to parts; the tests used a row shape the labeller never writes. | Rows are no longer used. A part of a red piece counts from the round only with its own green end line from upart() ("PART <U> PASSED on its first try", new, or "FLAKY <U>:") and no red one; every other part of a red piece re-runs. |
| 6 | B | Runner checks without the word FAILED leave no row, so a piece with one mapped row lost its other reds. | Same as 5: no rows; a part counts green only when its own green end line proves it. |
| 7 | B | NIGHT_BLOCK returned before the R-898 wait, so a tag pushed while the re-runs ran gave a red release job. | gate() waits while partial runs of a blocked lane are queued or running (PHONE_WAIT_SECONDS). |
| 8 | B | "A round takes the same time" is false for red rounds (each red u-part runs twice, plus look checks). | Words fixed: a red piece may run longer (up to its 330 min limit); measured in task 4.1. |
| 9 | B | An unreadable newest round made release_preflight start a whole round. | Such a lane is reported as "re-check", which starts nothing. |
| 10 | B | The proposal named a replay task 5.3 that did not exist. | Task 4.4 replays the new rule on 3 real red rounds against a person's reading of their logs. |
| 11 | B | iPhone verdict lines may miss a name that never ran. | A red iPhone group re-runs all its names (groups hold 1 to 5 names). |
| 12 | C | Expected line counts depend on the base branch. | Proofs check named functions, not line counts. |
| 13 | C | The edit scripts may not apply after faster-check lands. | Task 0.3 re-runs the scripts on main first; an AssertionError goes under "Open from build". |
| 14 | C | t13_ok_partial kept the t13_ name; old fail-fast comments in qa_shards.py and test_qa_shards.py. | Renamed usable_partial; comments fixed. |
| 15 | C | A protected part re-run green only after the runner's own retry (FLAKY) counted as first-try green. | A strict part does not count from a partial run whose log has "FLAKY <part>:". |
| 16 | B (self-review after the critic) | Reading "began, no red end line" as green gives a false green when the runner dies halfway through a u-part, for a NO_RETRY part, or with QA_RETRY=0. | upart() prints a green end line; only a green end line counts (D3). A round older than this change has none, so its red pieces re-run whole (slower, never wrong). |

## Round 2 (goldfish-critic, 17 Dec 2026, on D5, D15, D16, tasks 1.2-1.6): ANSWERED 17 Dec 2026 (table below)

Verdict: do not build yet; 3 A false greens, all cheap to fix in the plan.
- A1 (proven): D3 `(held - (green - red)) or held` loses a piece's red from outside its parts (end-of-piece crash scan, run-device-qa.sh ~6328; "PROFILE owner FAILED: font scale not set" ~411) when another part is FAILED TWICE: upart resets status per part (~5537), so crashed-app parts print PASSED. Fix: green end lines count only when every failure line of the piece log sits inside a u-part that ended red; any failure line outside (scan, profile, fixture, gym, reset) = all parts. Test: one FAILED TWICE + PASSED rest + crash-scan line = all parts.
- A2 (proven by code): "A shard failed (see its summary)" is literal script text of the check step (qa-device.yml ~429); GitHub prints step scripts in the job log, and D16 always() runs it, so `known` is always true: a report job failing at Checkout/qa_shards crash counts as passed. Fix: known only with CHECK_OK or a CHECK_LINE; use a real report-job log as fixture.
- A3: upart checks only $status, not the function's exit code (~5541): a missing/misplaced part function = "command not found", status 0, "PASSED" (trap noted at ~2253). ran_parts proves a part by its name in the run title. D15 calls such edits part-only (moving part_uX below its call, deleting a qa_runs line, a condition on `if qa_runs a`). Fix: upart treats exit 127 as red; ran_parts counts a named u-part only with its own PASSED/FLAKY line in the partial's log; RunnerScope test with a renamed part function.
- B1: fn_parts returns "uat" (part_ prefix + GATE_PARTS) for part_uat/part_uat_core helpers: only=uat = whole chain + ~78 u-parts (hours, past 330 min), priced 10 min by pack_runs. Fix: map part_uat/part_uat_core and their helpers to "uatc" only; test.
- B2: "Gather it as qa-out/" lacks always(): after a failed download the D16 check names every shard and ~140 parts: a whole-round ask with no re-run hint. Fix: empty/missing qa-out or failed download/gather = unknown cause with the "Re-run failed jobs" hint.
- B3: tasks 4.4/4.6 contradict D5 (4.4 stops when a success piece's part is listed; WHOLE ROUND on pre-D16 reset rounds reads as failure in 4.6). Write both cases.
- B4: release_scope.git() swallows errors: an empty/unreadable runner diff = no change (false green). Fix: runner in files but no hunk read = shared.
- B5: the wait loop re-reads round logs every 2 min for up to 5 h (API limit ~1,000/h). Cache round_reader by run id like _PROVED.
- B6: task 0.1 (".openspec.yaml in the first commit") contradicts 2.2 (one commit lists it).
- C1: uat-wp4b.sh edits still go whole + journeys + iPhone; say so in D15 or apply the rule. C2: task 1.6 hard-codes "Ran 86 tests" (faster-check may add tests). C3: D16 use `!cancelled()` rather than always().

### Round 2 answers (17 Dec 2026; detail in design.md "Critic answers", Round 2; proof in "Proof, critic round 2")

| Find | Fix in the plan | Test |
|---|---|---|
| A1 | upart keeps the status from outside the u-parts; the runner ends with "status outside the u-parts: N"; piece_red_parts uses a piece's green end lines only when that line says 0, else all parts (D3) | test_a_failure_outside_the_uparts_reruns_every_part; bash harness (outside 0: only the red, missing and never-run u-parts; outside 1: all) |
| A2 | the report log counts as known only with the check's own "shard check:" or "SHARD CHECK FAILED:" line (D16); fixture is the real report job log 154086105022 (round 49954327954) with its echoed script | test_the_printed_step_script_is_not_the_part_check |
| A3 | upart: exit 127 is red (first try, retry, NO_RETRY); ran_parts counts a named u-part only with its own green end line and no red one; a changed or removed part start line is shared (D15) | test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line; test_a_changed_or_removed_start_line_is_shared; the runner-string test |
| B1 | runner_scope never returns "uat": part_uat, part_uat_core and their helpers ask for "uatc" | test_the_uat_chain_is_asked_as_uatc_never_uat |
| B2 | a report step before the check not "success", or every shard "has no shard-done.txt" = whole round with the "Re-run failed jobs" hint | test_evidence_that_did_not_arrive_needs_a_whole_round |
| B3 | tasks 4.4 and 4.6 name both D5 cases (WHOLE ROUND with its reason, or the list with its log lines) | task text |
| B4 | runner diffs read as bytes (git_raw); runner in the changed files with no hunk or no text = shared | test_a_runner_diff_git_could_not_give_is_shared |
| B5 | round_reader cached by (run id, attempt) | the round_reader test: the same attempt is read once, attempt 2 again |
| B6 | task 0.1 leaves .openspec.yaml uncommitted; task 2.2 stages it with the rest | task text |
| C1 | D15 says uat-wp4b.sh edits still ask for a whole round, journeys and iPhone (not in this change) | none |
| C2 | task 1.6 checks "OK" and pastes "Ran N tests" as printed | none |
| C3 | the check step runs `if: ${{ !cancelled() }}` | test_the_report_job_has_the_steps_the_gate_reads |
| Self-review | lone CR bytes in older runner versions shifted line numbers (splitlines) and named wrong parts in the 30-commit replay (9a76c3528, beb136ae6): lines now counted as git counts them (D17) | test_lines_are_counted_as_git_counts_them |

## Round 3 (goldfish-critic, 17 Dec 2026, on the A fixes of round 2 only): ANSWERED 17 Dec 2026

Verdict: the three A fixes work as described; no fake end line (the echoed script never matches the check's own
lines, the status-outside line or the green end lines). Three finds next to A2 and A3:
- A (proven by code): a missing function is red only inside upart(). part_uat, part_uat_core, part_lbl and part_mk are
  called straight, and a helper inside a u-part is not checked: moving part_uat_core below its call is part-only
  (uatc), the partial `only=uatc` prints "command not found", ends green, and ran_parts counts uatc from the title.
  D3's "exit 127 is the one way" was not true outside upart(). Fix: a command_not_found_handle line; the run's end
  turns red on it; ran_parts gives no credit; check real green logs first.
- A (suspected): the report job is read only when it ends "failure": a report job that timed out or was cancelled is
  never read, and the round is judged by its pieces alone. Also a reset step that fails before printing its count
  (`n=$(python3 ...)` on a bad labels.json) is explained by the check's green line. Fix: such a report job = whole
  round; a failed step other than the reset step with its count line, the part check or the uploads = whole round.
- B (proven by code): the "every piece has no shard-done.txt" test includes 0-canary, which the check never names,
  so B2 never fires (a whole round with no "Re-run failed jobs" hint). Fix: leave out the 0- pieces.

### Round 3 answers (detail in design.md "Critic answers", Round 3; proof in "Proof, critic round 3")

| Find | Fix in the plan | Test |
|---|---|---|
| A (not found outside upart) | runner: command_not_found_handle prints "[qa] COMMAND NOT FOUND: <name>" and writes not-found.txt; the run's end sets status 1 before "status outside the u-parts"; phone_gate: piece_red_parts and ran_parts give no credit to a log with that line (D3, D8). 0 "command not found" lines in 20 piece logs of rounds 49954327954 and 49760969607; task 1.4 checks the newest green round again | runner-string test; test_a_failure_outside_the_uparts_reruns_every_part; test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line; bash harness (4 missing names caught, 2 behind 2>/dev/null; run exit 1, outside 1) |
| A (report job not failed, not green; unexplained failed step) | round_reader keeps an empty report log for a report job that timed out, was cancelled or is missing; report_red_parts returns None for a failed step other than the part check, the two uploads, or the reset step with its count line (D5) | test_a_report_job_that_did_not_fail_or_pass_needs_a_whole_round; test_a_failed_report_step_the_log_does_not_explain_needs_a_whole_round |
| B (B2 never fired) | the 0- pieces are left out of the "no shard-done.txt" test (D5) | in test_evidence_that_did_not_arrive_needs_a_whole_round |
