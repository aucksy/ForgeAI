# Design: the release check counts each test's newest result (R-1069, F406 part 4)

## Context

The release check (scripts/ci/phone_gate.py, run by release-apk.yml and by `scripts/release.py`) asks, per phone
lane, for a base whole round and then for partial runs of what changed after it. Today (R-1050) the base must be the
newest whole round that was green on its FIRST try. Since 26 Nov only 6 of 22 default-phone rounds and 2 of 15
owner-phone rounds were (scratchpad data in proposal.md "Why"). So the base is often days old, the changes after it
often reach shared code (release_scope says "whole"), and the release waits for a new 3 to 4.5 hour round. Whole rounds
also stop a piece at its first red part (QA_FAILFAST, owner 11 Nov 2026), so a red round cannot say whether the later
parts of that piece pass; the T-13 path (R-885) then re-runs the failed part and every part after it.

Owner, 16 Dec 2026 (typed): "Everything should be optimized to take least amount of time during these cloud runs and
these testing without compromising the accuracy. So you have my permission to make changes to achieve this goal."

## Goals / Non-goals

Goals: after a red round, a release needs only the red parts again (about 30 to 60 minutes, up to about 2 hours when
the A..R chain is red), never a false green, and the same rule on the iPhone. Non-goals: the one fix list for iPhone,
panel and journeys tests (change 5); the AI explorer trial (own change, needs his key); any app or screen change.

## Decisions

| # | Decision | Why | Not chosen |
|---|---|---|---|
| D1 | Whole rounds stop using QA_FAILFAST (qa-device.yml no longer sets it). The red canary still cancels the round. | Every part runs, so a red round says which parts passed. A red piece now runs to its end instead of stopping early, so a red round can take as long as a green one (its longest piece, about 130 min); worst case a piece whose parts all fail twice takes about 260 min, under its 330 min limit (critic 8). | Keep fail fast and re-run "the failed part and every later part" (T-13): hours per red piece. |
| D2 | Base per phone = the newest FINISHED whole round on an ancestor (round_order: commit time, then run time), red, green or timed out. A cancelled round is never the base. Only a failed plan or build job (or no readable plan) makes a round say nothing; then the next older round is read (round_pieces, newest_round). | Newest code first. One odd piece must not drop a whole round's evidence (critic 4). | The qa-labels rows (critic 5: they name the Maestro folder, not the flow file, so they never map to parts). Parts read from "part X start" lines (written per test step too: false greens). |
| D3 | A piece that failed by itself on its first try, with a readable log, re-runs every part EXCEPT a u-part with its own green end line from upart() and no red one, and only when the runner's last lines say nothing outside the u-parts failed ("status outside the u-parts: 0", critic round 2 A1); otherwise, or when that leaves no part (every part green-ended), it re-runs ALL its parts (self-review 17). upart() now keeps the run's own status as it was when a u-part ends red (the part goes on UPART_REDS and the run still ends red), so that line is exact: the start-up (the owner phone's font scale), an old part, a fixture, the run's gyms and the end-of-run crash scan set it, and a runner that stopped early prints no such line. upart() prints "PART <U> PASSED on its first try" (new) or "FLAKY <U>:" when green, "PART <U> FAILED TWICE" or "NO RETRY <U>:" when red; a NO_RETRY part now ends with a line of its own too ("PART <U> PASSED on its first try (it never runs twice)" or "NO RETRY <U>: red on its only try"); a part function the runner cannot find (exit 127: moved below its call, renamed) is red (A3). A command or function the shell cannot find anywhere else in the run (a part function called straight, such as part_uat_core, part_lbl or part_mk; a helper inside a u-part) runs bash's command_not_found_handle, which prints "[qa] COMMAND NOT FOUND: <name>" and adds the name to not-found.txt; the run's end then sets status 1 before its "status outside the u-parts" line, so the piece re-runs all its parts and a partial run with it is not green; a log with that line proves nothing (critic round 3). Any other piece that did not pass (cancelled, timed out, no job, ran again; a cancelled or skipped job with no log) re-runs ALL its parts; a FAILED piece whose log cannot be read blocks the release as an unreadable round ("re-check", starts nothing; build find 4.3, verifier W1, 18 Dec 2026). | 78 of the 128 parts run through upart(); a runner check with no FAILED word still makes its u-part red, so a green end line is a real pass (critic 6). upart() judged each part by its own status only, so a red piece whose cause lay outside every part (a crash the end-of-run scan finds) kept its green end lines: critic round 2 A1, proven on the runner (bash harness, Appendix A). Audit, 17 Dec 2026 on origin/main 7ae8db8c7: every `return 1` and `return $rc` path of the 80 u-part functions sets status=1 first (u942, u1011 and u1023 checked by hand: their rc=1 comes from uat_flow, qa_gym or part_u942_life, which set it), so a function the shell cannot find was the one way a u-part could end green without running: exit 127 at the part's own call (A3) and the not-found line anywhere else (critic round 3: four parts call their function straight, and a helper inside a u-part ends in a plain call). The not-found line, not exit codes, because bash runs the handler in a subshell (it cannot set status) and a missing helper's 127 is lost after `|| true`. | "Began and no red end line" (false green after a crash). Reading every failure line of the log for its place (critic round 2's first idea): a check that sets status with no line of its own (`|| status=1` after notif.py) would be missed. |
| D4 | A red or unknown A..R chain part re-runs the whole chain (one run from part A, about 128 min). | The runner runs the chain on one phone in order: parts after a red one ran on its broken state (critic 2). | Re-running only the red chain part. |
| D5 | When a finished round's report job failed, round_reader keeps that job's log, its steps' conclusions (jobs API) and, when the log says more than 2 start-state resets, every piece's log; round_red_parts adds what the log names (report_red_parts): "parts never run: X" = X; "shard S ..." for a piece S that passed = all S's parts (a red piece is left to D3); "N start-state resets in this round (more than 2)" = all parts of each piece whose log has a "START-STATE RESET n:" line; "shard check: every shard finished green" = nothing more. None (a whole round) when: a report step before the check (Checkout, "Get every shard's evidence", "Gather it as qa-out/<shard>/") did not pass, or no piece's shard-done.txt arrived (critic round 2 B2: the check then names every shard and every part, which is no cause); the log holds no line of the part check itself, CHECK_OK or a "SHARD CHECK FAILED:" line (A2: GitHub prints each step's script in the job log, so "A shard failed (see its summary)" and "$n start-state resets" are there whenever the step started, and prove nothing); any other "SHARD CHECK FAILED" line. A round not green with no red piece and no failed report job = None (critic 1). A round not green whose report job timed out, was cancelled or is missing = None (critic round 3: its part check never ran, so a red piece alone does not say which parts never ran; round_reader keeps an empty report log, which names no cause). A failed report step other than the part check, the two uploads, or the reset step with its own count line = None (critic round 3: the reset step can fail before it prints its count, on a bad labels.json, and the check's green line then explains nothing). The 0- pieces (canary, affected) are no shards of the part check, so the "no piece's shard-done.txt" test leaves them out (critic round 3). An unreadable report log raises: the round is "re-check" (D10). Every None tells the reader that "Re-run failed jobs" on that round re-runs only its failed jobs (its report job in about 5 minutes) and may clear it. | Owner, 17 Dec 2026: "why a whole run is needed when the newest whole run broke only in its final report step? ... let's ensure that's not happening". The three causes are the report job's own checks (qa-device.yml `report`); a cause it cannot name could hide a part that never ran, so it still needs a whole round. The fixture is a real report job log (round 49954327954, 17 Dec 2026) with its printed script lines. | A whole round for every report-job red (16 Dec plan); reading "no red piece" as green; counting "A shard failed" as the check's answer (A2). |
| D6 | Every cancelled round newer than the base adds the canary parts (qa_shards.CANARY) to the red parts. | A red canary cancels the round, and its own job may then also read "cancelled" (critic 3). | Skipping cancelled rounds (today). |
| D7 | The round's red parts not passed again on the release commit go to NIGHT_BLOCK (block every path), as R-1050's red nightlies did. The fix-me list's "reported, not required" rule no longer covers a round's red parts; change 5 brings it back per kind of test. | Owner R-1050 (2): "a red nightly blocks the next release until fixed". | |
| D8 | A partial run counts only for the parts it PROVED: the parts its name lists, plus the A..R chain parts the runner runs first (run-device-qa.sh: only=r runs A ... R), minus a part it logged "PART X SKIPPED (partial run)", minus a u-part with no green end line of its own in the run's log (critic round 2 A3: a deleted or moved call line runs nothing and the run stays green; upart_names reads the u-parts from the checkout's runner). Unreadable log, or a log with a "[qa] COMMAND NOT FOUND" line (critic round 3: part_uat_core called straight and missing), = proves nothing. A protected part does not count from a run where it passed only on the runner's own retry ("FLAKY <U>:", critic 15). | Closes an old gap: R-1050 counted a partial run that skipped the asked part (a server function missing). | Proving a part by its name in the run's title (A3). |
| D9 | The parts to re-run go into at most RERUN_RUNS = 3 partial runs per phone, side by side (pack_runs): every A..R chain part in one run, the rest longest first onto the run that ends first (qa_shards.PART_MINUTES). Over 240 min in one run = ask for a whole round instead. | Each partial run builds the app; the account runs 20 jobs at once and a whole round already takes 11. | One run per part (too many builds); one run per phone (slow). |
| D10 | The gate's report gives a phone's runs as "only1;only2"; release_preflight.py starts one run per item; other kinds ("fix-me list", "owner recheck", "re-check") start nothing. REPORT["missing"] names the blocked lanes (was the word "nightly", which release_preflight turned into a run with profile "nightly"). A lane whose newest round could not be read is "re-check" (critic 9). | One command starts everything the release needs, and nothing it does not. | |
| D11 | gate() waits while a blocked lane's partial runs are queued or running on the release commit (up to PHONE_WAIT_SECONDS, as R-898 waits for whole runs). | A tag pushed while the re-runs run must not give a red release job (critic 7). | |
| D12 | iPhone: base = newest finished iPhone whole run on an ancestor whose build passed and whose every group job ended. A red, cancelled, timed-out or re-run group re-runs ALL its names; they and their IOS_NEEDS partner need a trial green on its first try on the release commit. | Today any red iPhone round blocks until a new whole round is green; 40 of 85 iPhone rounds were red, many from 15-minute set-up failures, which now say nothing. Groups hold 1 to 5 names, so all of them is cheap and never misses a name that did not run (critic 11). | Verdict lines per name. |
| D13 | Journeys: base = newest finished journeys run on an ancestor; red, green only after a re-run, or changes that reach the journeys = a green journeys run on the release commit (as today). | Same rule, newest code first. | |
| D15 | A runner edit re-runs only its parts (release_scope.runner_scope, decide(runner=...)): each changed line of `git diff -U0 base..head -- apps/mobile/qa/run-device-qa.sh` is placed in the runner it belongs to (base text for a removed line, head text for an added one, read with the file it sources, uat-wp4b.sh). Blank or comment line = nothing; a line in a function or part block that only calls one part (`part_u344`, `upart u1023 part_u1023`) = that part; a top-level `if qa_runs X` block or `qa_runs X ...` line = the parts it runs ("! qa_runs uat" excluded); a line of `part_<p>()` = p; a line of another function = every part whose code calls it, followed through its callers (more than RUNNER_PARTS_MAX = 12 parts, a top-level caller, or no caller by name = shared); a part list line that only adds names, the old ones kept in order = the added parts. Anything else = shared = the whole round, the block line naming up to 3 shared lines. Critic round 2: a removed or changed START line of a part (`if qa_runs X`, a top-level `qa_runs X ...` line) = shared, an added start line of parts the base runner did not have = those new parts (A3: a deleted block or a new condition stops a part while every partial run stays green); "uat" is never asked for: part_uat, part_uat_core and the helpers only they call = "uatc", the chain itself, as a whole round runs it (B1: only=uat runs the chain and every u-part, hours); no diff or no runner text from git = shared (B4); lines counted as git counts them (D17). Only run-device-qa.sh is read this way: an edit of the file it sources (uat-wp4b.sh, under apps/mobile/qa/*.sh in release_areas.json) still asks for a whole round, a journeys run and an iPhone run, as it did before this change (C1). A runner edit never adds to "journeys" or "ios_whole". nightly_lane prints "test-runner edits since <base>: N in named parts (...), M in shared lines, K comments only". | Owner, 17 Dec 2026: "if it keeps changing the test runner ... we are back into the full runs again and again". Only qa-device.yml runs this file (run-journeys.sh and ios.yml do not). Replay of the 30 runner commits of 10 to 17 Dec 2026 (each commit's own diff, read as release_scope reads it): 23 part-only, 6 shared, 1 comments only (Appendix A proof; the start-line rule changed none of them, and D17 fixed the parts two of them named). A part's own lines can change only its own test of the app; their side effects on later parts (state left on the phone) are test problems that the next nightly round shows, never a change in the app. | "Any runner edit = a whole round" (16 Dec plan: 31 whole rounds in 7 days); following helpers with no size limit (upart and adb reach every part: that is a whole round anyway, said plainly). |
| D16 | qa-device.yml: the report job's step "Every shard green, every part run" gets `if: ${{ !cancelled() }}` (critic round 2 C3: not always(); a cancelled round is never a base, D2). | Before, a failed reset check skipped it, so a report-job red for resets could not say whether every part ran (D5 needs both answers). | |
| D17 | Lines of the runner are counted as git counts them, at "\n" only (runner_scope `_lines`), and release_scope reads the runner's diff and texts as bytes (`git_raw`). | Self-review 19 (17 Dec 2026, found by the replay): a version of the runner had a literal carriage return inside `tr -d '<CR>'` on 5 lines; Python's line splitting and git's output read as text split there, so every later changed line was placed one line off per CR: 9a76c3528 named u458 and u951 and beb136ae6 named u951, which they never touched. Off by one line can also miss the part that changed (a false green). | |
| D14 | Removed: the T-13 path (t13_cover and its helpers) and R-1050's plain-green base (nightly_base, need_from_reds). Kept helpers other scripts use (failed_lines, run_jobs, matrix_from_plan_log, piece_parts, REMOVED_RECORD). t13_ok_partial is renamed usable_partial (critic 14). | One rule instead of three. | |

## Critic answers

review.md holds round 1 (the critic's 15 finds and one self-review find), the 17 Dec additions (the owner's two
decisions, D5 and D15, and self-reviews 17 and 18), critic round 2 (3 A, 6 B, 3 C) and round 3, each with the fix
taken. Self-review 17 (a failed piece whose every
part green-ended counted as passed) -> D3. Self-review 18 (the 16 Dec task 1.3 proof could not pass: its new test reads
the runner line that task 1.4 adds) -> tasks 1.2 to 1.6 run every edit script first, then the tests once. Round 1:
1 -> D5; 2 -> D4; 3 -> D6; 4 -> D2; 5, 6 and 16 -> D3; 7 -> D11; 8 -> D1; 9 -> D10; 10 -> task 4.4; 11 -> D12;
12 -> tasks name functions and tests, not line counts; 13 -> task 0.3; 14 -> D14; 15 -> D8.

Round 2 (goldfish-critic, 17 Dec 2026; answered the same day, proof in Appendix A "Proof, critic round 2"):
- A1 (a failure outside the u-parts left their green end lines standing) -> D3: upart() keeps the run's own status
  when a u-part ends red, and the runner ends with "status outside the u-parts: N"; a green end line of a red piece
  counts only when N is 0. Chosen over reading every failure line for its place: a `|| status=1` with no line of its
  own would be missed. Tests: test_a_failure_outside_the_uparts_reruns_every_part (crash scan, profile, no end line,
  two end lines), test_only_a_upart_with_its_own_green_end_counts (a runner that stopped mid-part).
- A2 ("A shard failed" is printed script text, so `known` was always true) -> D5: known only with CHECK_OK or a
  CHECK_LINE. Test: test_the_printed_step_script_is_not_the_part_check, on a real report job log (round 49954327954).
- A3 (a missing part function printed PASSED; a partial proved a part by its title) -> D3 (exit 127 is red, on both
  tries and for NO_RETRY parts, which now print end lines so a partial can prove them), D8 (a u-part counts from a
  partial only with its own green end line) and D15 (a removed or changed start line is shared). Tests:
  test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line, test_a_changed_or_removed_start_line_is_shared
  (a renamed part function, a deleted call line, a new condition), test_the_runner_prints_the_green_end_line_the_gate_reads.
- B1 (fn_parts returned "uat": hours, priced 10 min) -> D15 (`_one`: "uatc"). Test: test_the_uat_chain_is_asked_as_uatc_never_uat.
- B2 (a failed download made the check name every part, with no hint) -> D5 (evidence steps and "no piece's
  shard-done.txt" = None) and nightly_lane's words (the "Re-run failed jobs" hint names the missing evidence). Test:
  test_evidence_that_did_not_arrive_needs_a_whole_round, test_the_report_job_has_the_steps_the_gate_reads.
- B3 (tasks 4.4 and 4.6 contradicted D5) -> tasks 4.4 and 4.6 rewritten for both cases.
- B4 (git errors read as "no change") -> D15 (no hunk or no text = shared; git_raw gives "" on an error). Test:
  test_a_runner_diff_git_could_not_give_is_shared.
- B5 (the wait re-read round logs every 2 min for hours) -> round_reader reads each run attempt once (`_ROUNDS`,
  key: run id and attempt; "Re-run failed jobs" makes a new attempt). Test: in test_round_reader_reads_the_report_and_every_piece_on_resets.
- B6 (task 0.1 against 2.2) -> task 0.1 adds `.openspec.yaml` to the one commit of task 2.2.
- C1 (uat-wp4b.sh edits) -> D15 says they still ask for a whole round, journeys and iPhone, as before.
- C2 (task 1.6 hard-coded "Ran 86 tests") -> task 1.6 checks "OK" and pastes the "Ran N tests" line.
- C3 (always()) -> D16: `if: ${{ !cancelled() }}`.
- Also checked (the brief of this round): every u-part function's `return 1` paths (D3 audit: none passes without
  status=1); the iPhone path (a group job's own success proves its names; the only other job after build, `screens`,
  merges pictures with continue-on-error and tests nothing, so no A1 case there); the journeys path (a red run always
  needs a green journeys run on the release commit, so no partial counting to fool).
- Self-review 19 (the replay found it) -> D17.

Round 3 (goldfish-critic, 17 Dec 2026, on the A fixes only; answered the same day, proof in Appendix A "Proof, critic
round 3"): 2 A, 1 B.
- A (proven: a missing function was red only inside upart(); part_uat, part_uat_core, part_lbl and part_mk are called
  straight, and a helper inside a u-part is not checked) -> D3, D8: command_not_found_handle leaves a line and a
  not-found.txt entry; the run's end sets status 1 before "status outside the u-parts"; ran_parts and
  piece_red_parts read the line too. Chosen over counting the lines per part: a piece then re-runs whole (slower,
  never wrong) and upart() stays as round 2 left it. Real logs: no "command not found" line in 20 piece logs of 2
  rounds, so no command the runner uses today is missing (task 1.4 checks the newest green round again). Tests:
  test_the_runner_prints_the_green_end_line_the_gate_reads, test_a_failure_outside_the_uparts_reruns_every_part,
  test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line; bash harness.
- A (suspected: a report job that timed out or was cancelled was not read; a reset step that failed before its count
  line was explained by the check's green line) -> D5: such a report job = None; a failed report step outside the part
  check, the two uploads and the reset step with its count line = None. Tests:
  test_a_report_job_that_did_not_fail_or_pass_needs_a_whole_round,
  test_a_failed_report_step_the_log_does_not_explain_needs_a_whole_round.
- B (the "no piece's shard-done.txt" test also waited for the canary piece, which the check never names, so B2 could
  never fire) -> D5: the 0- pieces are left out. Test: in test_evidence_that_did_not_arrive_needs_a_whole_round.

## Impact map

| Journey or part | What touches it | Still works |
|---|---|---|
| Release (`scripts/release.py`, release-apk.yml "Phone test gate") | phone_gate.gate() order unchanged: owner recheck, then the R-1069 path (now with a wait), then cover() (a green whole run on the commit or a paperwork-only ancestor; R-375). | still works: a green whole round on the release commit is the newest round, so it is the base with nothing red (the Gate class tests keep passing). |
| `release_preflight.py --dispatch` | dispatch_plan splits "only1;only2"; unknown kinds start nothing. | still works: one partial or one whole run per phone as before when the report holds one item (test_dispatch_plan unchanged). |
| TestFlight upload (ios.yml upload job runs `phone_gate.py --ios`) | ios_gate rewritten. | still works: a plain-green newest iPhone run with no iPhone changes after it passes (test "the changes reach no iPhone flow"). |
| Nightly rounds (nightly.yml starts qa-device.yml whole rounds) | QA_FAILFAST no longer set; upart() prints one more log line per green u-part, a missing part function is red, and the runner prints "status outside the u-parts" before "done, status". | still works: the round report job, qa_shards check (shard-done.txt) and labels run as before; a piece now ends after its last part instead of after its first red one. qa_report.py reads only "PART X FAILED" lines, so the new PASSED line changes no report. |
| Every partial run (qa-device.yml with `only`) | the same new runner line. | still works: test_flow_tools.py and test_qa_shards.py pass with it. |
| Landing robot (land.py, change 2) and the build check (change 3) | none of their files change; land.py reads phone_gate.IOS_TRIAL_TITLE (unchanged). | still works: the edit scripts apply on main and on land/phones-before-landing (proved: test_phone_gate, test_land, test_nightly all OK there). |
| fix_me.py, red_flows.py | call pg.failed_lines, pg.job_log, pg.run_jobs (kept). | still works: test_fix_me.py, test_release_speed.py unchanged except one new test. |
| qa_dispatch.py message, qa-autostart.yml comment, qa_shards.py docstring | wording names R-1069 instead of T-13 and fail fast. | still works: words only. |
| test_qa_shards.py | asserted "QA_FAILFAST=" is in qa-device.yml. | still works: now asserts it is not (same commit, so no red run from a stale test). |
| release_scope.py decide() / scope() (D15) | the runner file is placed by runner_scope, not classify(); a new "runner" key in the result. | still works: decide() without `runner` treats the runner as before (a whole run); an app file on the whole-run list (src/db) still needs a whole round (RunnerScope test); the landing robot (land.py) does not call release_scope. |
| journeys lane and iPhone gate after a runner edit (D15) | a runner edit no longer adds to "journeys" or "ios_whole". | still works: an app file change still reaches them through flows_to_check and classify(), as before. |
| qa-device.yml report job (D16) | "Every shard green, every part run" runs unless the round was cancelled (`!cancelled()`). | still works: a green round passes it as before; a partial run (`only`) still decides by its own job. |

## Who sees what

| Who | Before | After |
|---|---|---|
| Aakash (owner) | A red round meant a new 3 to 4.5 hour round before a release. | A red round means up to 3 partial runs per phone (about 30 to 60 min; about 2 h when the A..R chain is red). He sees no new screen; the release chat reports the runs. |
| Claude chats running a release | "no whole run on main green on its first attempt covers this commit" | "round N on main is red in parts X; green partial runs on <sha> ... `only` = a; `only` = b fix it", and release_preflight starts them; the check waits while they run. |
| Members, gym owners, HQ | Nothing. | Nothing: no app, panel or server change. |

## Other side

| When this happens | The other side sees | How fast | How they are told |
|---|---|---|---|
| A whole round ends red | The release check names exactly its red parts | at the next release check | the check's summary and error line; release_preflight lists one line per run |
| A partial re-run goes green on the release commit | The release check counts those parts | as soon as it ends: the check waits for running re-runs (up to 5 h, polled every 2 min) | the summary "Phone test passed (R-1069)" |
| An iPhone whole run ends red | TestFlight upload names the trial to run | at the upload job | "::error::iPhone: no iPhone trial green on its first try on <sha> ran <names>: run ios.yml with `only` = ..." |

## The 6-point checklist (openspec/config.yaml)

1. Every state: no finished round (blocks, names it); plain green; red with a readable log (red pieces' parts with
   no green end line); a red piece whose runner says something outside its u-parts failed, or that has no end line
   (all its parts); red piece cancelled (with or without a log), timed out or re-run (all its parts); a failed piece
   with an unreadable log (blocks, "re-check", starts nothing); a red piece whose parts all
   green-ended (all its parts); red chain part (whole chain); a failed report job: a part never ran (that part),
   more than 2 resets (each reset piece's parts), a green piece with wrong evidence (its parts), an upload failure
   after the checks passed (nothing), evidence that did not reach the report job or no line of the part check itself
   (whole round, with the "Re-run failed jobs" hint), a cause it does not know or an unreadable report log (whole
   round / re-check);
   a runner edit: part lines (those parts), shared lines (whole round), comments (nothing); a newer cancelled round (canary parts); plan or
   build failed (says nothing, next older round); newest round unreadable (blocks, "re-check", starts nothing);
   partial run that skipped a part, or whose named u-part has no green end line (does not count for it); a part
   function or helper the runner cannot find anywhere in the run (red; all parts of its piece); a report job that
   timed out, was cancelled or is missing, or a failed report step the log does not explain (whole round); protected part green only after a retry (does not count).
2. The other side: see "Other side" above; members and gyms see nothing.
3. Each control's feedback: the release check's summary line, the wait line, release_preflight's lines, the
   ::error:: line.
4. Fresh data on retry: the check reads the run lists on every call and on every pass of its wait (per-run caches
   _ANC, _SCOPE, _HEADS, _PROVED and _ROUNDS live one process; _ROUNDS is keyed by run id and attempt, so "Re-run
   failed jobs" on a round is read afresh; a new partial run is a new run id).
5. Every platform: Android (both phones), journeys and iPhone in this change.
6. Words: no member words change.

## Risks

- A red piece with no green end lines (old rounds, the 50 parts outside upart()) re-runs whole (slower, never wrong).
- 3 partial runs per phone on both phones plus journeys can use about 18 jobs; the 20-job account limit queues the rest.
- run-device-qa.sh keeps its qa_failfast code (QA_FAILFAST unset = no effect); this change adds only one log line.
- This change edits upart() in run-device-qa.sh (the end lines, exit 127, UPART_REDS) and the runner's last lines, so
  D15 counts it as shared: the first release after this change lands needs a whole round (the nightly round gives it).
  Between u-parts the run's own status now holds only what failed outside the u-parts; nothing in the runner reads it
  there except qa_failfast (unset for every run after D1; it adds UPART_REDS first), and the run's exit code and
  shard-done.txt status are set after the merge, as before.
- An old part (no upart) whose own block lines are changed so that it no longer runs still counts from a green partial
  run, as a whole round counted it before this change (both read the part list, not what ran). D15 makes a removed or
  changed start line shared, which covers a deleted block and a new condition; a change inside the block is that
  part's own (owner, 17 Dec 2026: the next nightly round shows it).
- D15 reads calls by name. A function reached only through a name built at run time (upart's "part_$1" default is the
  one such case: it names a part's own function) would be missed; a function nothing calls by name is therefore shared.
- The not-found catcher (critic round 3) turns a run red for any command the shell cannot find, a missing tool
  too. The 20 piece logs of rounds 49954327954 and 49760969607 hold no "command not found" line, and the runner's
  lines that hide their errors (2>/dev/null) call no unknown command; task 1.4 checks the newest green round again
  before the build, and the red line names the command. A command another program starts (timeout, xargs,
  adb shell) is not caught: that program prints its own error, as today.
- A3's partial-run rule reads the u-parts from the checkout's runner (upart_names): a u-part whose call line a commit
  deleted is asked again and never proved, so the release blocks naming it until a whole round shows what runs (safe,
  slower).
- D5 depends on the report job's words ("parts never run:", "shard S ", "start-state resets in this round (more than
  2)", "shard check: every shard finished green"); ReportJob tests copy them, and a reworded check gives a cause the
  check does not know, so a whole round (slower, never wrong).

## Appendix A: the exact files (tested)

These are the files the proof ran (scratch worktree of origin/main 5acd56c9f; again on 17 Dec 2026 on origin/main
21702262f with the D5 and D15 additions, and on origin/main 7ae8db8c7 with the critic round 2 fixes, see "Proof,
critic round 2" below): the new code (new_block.py,
new_lane.py, new_ios.py), the tests (new_tests.py), and three edit scripts that apply every change to the repo. The
build writes each block to a scratch folder under the names given and runs the scripts (tasks.md section 1). Each
edit asserts its old text occurs exactly once, so a file changed since this plan stops the build with a clear error.

Proof, 17 Dec (origin/main 21702262f, tasks 1.2 to 1.6 in order): test_phone_gate.py before the edits = 1 failure +
48 errors (the new classes); after c4_pg_edit.py and c4_rs_edit.py but before c4_rp_edit.py = 1 failure
(test_the_runner_prints_the_green_end_line_the_gate_reads: self-review 18); after all four scripts: test_phone_gate.py
86 OK, test_qa_shards.py OK, test_release_speed.py OK, test_flow_tools.py OK. release_scope.py on real commits:
0b729d892 (u952 lines only) = parts ["u952"], no whole, journeys 0, ios_whole 0; e29e53fcf = runner parts ["u1023"],
no whole; b413c757a (adb() changed) = whole "run-device-qa.sh changed shared lines: line 22 in function adb() ...",
journeys 0, ios_whole 0. Replay of runner_scope over the 30 runner commits of 10 to 17 Dec 2026 (each commit's own
diff): 23 part-only, 6 shared (upart, adb, the start-up part list check, a part list that lost names, a top-level
variable, a block outside every part), 1 comments only.

Proof, critic round 3 (17 Dec 2026, a new worktree of origin/main 7ae8db8c7, tasks 1.1 to 1.7 in order, blocks
taken back out of this file): the nine blocks parse; after c4_test_edit.py alone test_phone_gate.py = Ran 96 tests,
FAILED (failures=2, errors=57), its ERROR lines include the four task 1.2 names; after all four scripts
test_phone_gate.py 96 OK, test_qa_shards.py 20 OK, test_release_speed.Preflight 3 OK, test_flow_tools.py 16 OK,
`bash -n` of the runner OK, the task 1.3 to 1.5 greps print what the tasks say, task 1.7's grep empty. The
not-found catcher in a bash harness (a u-part with a missing helper, part_uat_core called straight, a missing
command inside `$(...)` with 2>/dev/null, one with >/dev/null 2>&1): all four names reach not-found.txt (the two
hidden ones too), the u-part still prints PASSED, and the run ends "status outside the u-parts: 1" with exit 1, so
piece_red_parts re-runs every part of the piece and a partial run is not green. Real logs, read only: 0 "command not
found" lines in the 20 piece logs of rounds 49954327954 and 49760969607.

Proof, critic round 2 (17 Dec 2026, a fresh worktree of origin/main 7ae8db8c7, tasks 1.1 to 1.7 in order): the
nine blocks parse; after c4_test_edit.py alone test_phone_gate.py = Ran 94 tests, 2 failures + 55 errors (its ERROR
lines include the four task 1.2 names); after all four scripts test_phone_gate.py 94 OK, test_qa_shards.py 20 OK,
test_release_speed.Preflight 3 OK, test_flow_tools.py 16 OK, `bash -n` of the runner OK, task 1.7's grep empty.
release_scope.py: 0b729d892 = parts ["u952"], part_only 2, shared_n 0, whole [], journeys [], ios_whole [];
b413c757a = whole "run-device-qa.sh changed shared lines: line 22 in function adb() ...". The new upart() in a bash
harness (six fake parts: green, red, missing function, NO_RETRY red, NO_RETRY green, flaky): its log through
piece_red_parts re-runs exactly the red, the missing and the NO_RETRY red part when the end line says 0, and all six
when something outside the u-parts failed; ran_parts proves the NO_RETRY green part and not the missing one. Replay of
runner_scope over the 30 runner commits of 10 to 17 Dec 2026 (diff and texts read as bytes, as git_raw does): 23
part-only, 6 shared, 1 comments only; the old line count had named u458 and u951 in 9a76c3528 and u951 in beb136ae6
(D17). The report job fixture is the real log of job 154086105022 (round 49954327954).

Proof, 16 Dec: test_phone_gate.py 68 OK; test_qa_shards.py 20 OK; test_release_speed.Preflight OK;
test_flow_tools.py, test_fix_me.py, test_qa_label.py OK. Old code with the new tests: test_phone_gate.py 1 failure +
30 errors. On land/phones-before-landing (change 2, a2efaa8a7) the scripts apply too and test_phone_gate.py,
test_qa_shards.py, test_release_speed.py, test_flow_tools.py, test_land.py and test_nightly.py pass.

### new_block.py (the R-1069 helpers, inserted into phone_gate.py)

```python
# ------------------------------------------------------------------ R-1069: each part's newest result (F406 part 4)
# Owner, 16 Dec 2026: "Everything should be optimized to take least amount of time during these cloud runs and these
# testing without compromising the accuracy." A phone lane starts from its NEWEST finished whole round on an ancestor,
# green or red (R-1050 took the newest round green on its first try: 8 of 37 rounds since 26 Nov, so it was often days
# old and the changes after it needed a whole new round). Whole rounds run every part to its end (qa-device.yml no
# longer sets QA_FAILFAST), so a u-part's own green end line in a red piece's log says it passed (piece_red_parts);
# every other part of a red piece, a red chain part's whole chain, and the canary after a cancelled round run again.
# Those parts, and the parts the changes since the round touch (release_scope), must pass in partial runs on the
# release commit, at most RERUN_RUNS side by side per phone; every other part counts from the round. Replaces the
# plain-green base, the reds-after-base loop and the T-13 path (R-885).
SKIPPED_NAME = re.compile(r"\[qa\] PART (\S+) SKIPPED \(partial run\)")
FLAKY_NAME = re.compile(r"\[qa\] FLAKY ([A-Za-z0-9_-]+):")
RERUN_RUNS = 3  # partial runs per phone at once: each builds the app, and the account runs 20 jobs at once
RUN_MINUTES_MAX = 240  # one re-run longer than this (a piece stops at 330 min) = a whole round is quicker
# Minutes per part, to pack the re-runs: qa_shards.PART_MINUTES; for the whole run's own parts the shard times (the
# A..R chain ~128 min over its 22 parts, run from part A; shard 2's seven parts ~57 min; W 16 min).
CHAIN_MINUTES = 128.0
OLD_MINUTES = {"w": 16.0, **{p: 57.0 / 7 for p in "br inv invf p0 m uh ur".split()}}
UNKNOWN_MINUTES = 10.0


def round_order(run):
    """PURE. Sort key, newest code first: the round's commit time, then when the round was made."""
    return ((run.get("head_commit") or {}).get("timestamp") or "", run.get("created_at") or "")


# run-device-qa.sh upart() ends every u-part with one line of its own: green "PART <U> PASSED on its first try"
# (R-1069) or "FLAKY <U>:", red "PART <U> FAILED TWICE" or "NO RETRY <U>:". A part with no green end did not pass:
# it crashed, or it is a NO_RETRY part, or it is not a u-part, or the round is older than R-1069 (critic 5, 6).
UPART_GREEN = re.compile(r"\[qa\] (?:PART ([A-Za-z0-9_-]+) PASSED on its first try|FLAKY ([A-Za-z0-9_-]+):)")
UPART_RED = re.compile(r"\[qa\] (?:PART ([A-Za-z0-9_-]+) FAILED TWICE|NO RETRY ([A-Za-z0-9_-]+):)")
UPART_CALL = re.compile(r"\bupart (\w+) ")  # the parts the runner runs through upart() (upart_names)
# A1 (critic round 2, 17 Dec 2026): upart() leaves the run's own status as it was when a u-part ends red (the part goes
# on UPART_REDS instead), so the runner's last lines say whether anything OUTSIDE the u-parts failed: the start-up (the
# owner phone's font scale), an old part, a fixture, the run's gyms, the end-of-run crash scan. A green end line of a
# red piece is proof only when that line says 0; no such line = the runner did not finish (no crash scan ran).
OUTSIDE_LINE = re.compile(r"\[qa\] status outside the u-parts: (\d+)")
NOT_FOUND = re.compile(r"\[qa\] COMMAND NOT FOUND")  # critic round 3: the runner could not find a command or function
# D5 (owner, 17 Dec 2026: "let's ensure that's not happening"): a round whose report job failed re-runs the parts that
# job's log names, not a whole round. The report job (qa-device.yml `report`) fails on its own for: more than 2
# start-state resets in the round ("N start-state resets in this round (more than 2)": every part of each piece with a
# "START-STATE RESET n:" line runs again), a part no piece ran ("SHARD CHECK FAILED: parts never run: X Y"), and a
# piece whose evidence is wrong ("SHARD CHECK FAILED: shard S ..."; a piece that did not pass is left to
# piece_red_parts). "A shard failed" only repeats the red pieces; "shard check: every shard finished green" says its
# own checks passed (a later upload failed). Any other cause, or resets with no part check in the log (older rounds:
# that step ran only when the reset step passed), = only a whole round can tell.
# A2 (critic round 2): the job log also prints each step's script, so "A shard failed (see its summary)" is in the
# log whenever that step started; only the part check's own output (CHECK_OK or a CHECK_LINE) says it ran. B2: when a
# report step before the check failed (the evidence did not arrive), or no piece's shard-done.txt arrived, the check's
# lines name every part: that is no cause, so only a whole round (or "Re-run failed jobs" on the round) can tell.
REPORT_JOB = "report"
REPORT_LOG = "@report"  # round_reader's key for the report job's log (no piece is named with an "@")
REPORT_STEPS = "@report-steps"  # round_reader's key for {step name: conclusion} of the report job (jobs API)
EVIDENCE_STEPS = ("Checkout", "Get every shard's evidence", "Gather it as qa-out/<shard>/")
RESET_STEP = "At most 2 start-state resets in the round"
# Critic round 3: the report steps that may fail and still name their cause in the log (the part check's own lines;
# an upload after the checks); the reset step only with its own count line (RESETS_RED). Any other failed step = None.
MAY_FAIL_STEPS = ("Every shard green, every part run", "Upload the labels", "Upload all the evidence in one download")
RESETS_RED = re.compile(r"\d+ start-state resets in this round \(more than 2\)")
RESET_LINE = re.compile(r"\[qa\] START-STATE RESET \d+:")
CHECK_LINE = re.compile(r"SHARD CHECK FAILED: (.*?)\s*$", re.M)
NEVER_RAN = re.compile(r"^parts never run: (.+)$")
SHARD_BAD = re.compile(r"^shard (\S+) ")
NO_DONE = re.compile(r"^shard (\S+) has no shard-done\.txt")
CHECK_OK = "shard check: every shard finished green and ran every part"


def round_pieces(jobs, matrix):
    """PURE. (why the round says nothing, or None; {shard: (conclusion, ran again)}) from a finished whole round's
    latest jobs. Only a plan or build job that did not pass (or no readable plan) says nothing (critic 4). A piece
    with no job, or that ended another way, is "unknown": all its parts run again. 'ran again' = its latest job is a
    later attempt: its first try was red (plan review A8: red then green is never plain green)."""
    if not matrix:
        return "its plan job's log does not show the round's pieces", {}
    by = {j.get("name"): j for j in jobs}
    for name in ("plan", "build"):
        if (by.get(name) or {}).get("conclusion") != "success":
            return f"job {name} did not pass", {}
    out = {}
    for e in matrix:
        job = by.get(f"device-qa ({e.get('shard')})") or {}
        c = job.get("conclusion")
        out[e.get("shard")] = (c if c in ("success", "failure", "cancelled", "timed_out") else "unknown",
                               int(job.get("run_attempt") or 1) > 1)
    return None, out


def piece_red_parts(listed, concl, again, log):
    """PURE. The parts of one piece to run again. None when it passed on its first try. Else EVERY part of it, except
    a part with its own green end line and no red one, in a piece that failed by itself on its first try with a
    readable log. A runner check with no FAILED word still makes its u-part red, so a green end line is a real pass
    (critic 5, 6: the qa-labels rows cannot say this)."""
    held = {p.lower() for p in listed}
    if concl == "success" and not again:
        return set()
    if concl != "failure" or again or log is None:
        return held
    # A1 (critic round 2): the runner finished and nothing outside its u-parts failed (a crash scan finding, the
    # profile, a fixture), else no green end line is proof: every part runs again.
    if OUTSIDE_LINE.findall(log) != ["0"] or NOT_FOUND.search(log):
        return held
    green = {(m.group(1) or m.group(2)).lower() for m in UPART_GREEN.finditer(log)}
    red = {(m.group(1) or m.group(2)).lower() for m in UPART_RED.finditer(log)}
    # D3 (self-review 17, 17 Dec 2026): a piece that failed while every part shows its own green end failed outside
    # its parts (more than 2 start-state resets on its phone: the runner sets status=1): every part runs again.
    return (held - (green - red)) or held


def report_red_parts(log, pieces, matrix, logs):
    """PURE. D5: the parts a round's failed report job names, or None when only a whole round can tell: no log; a
    report step before the part check did not pass, or no piece's evidence arrived (B2: the check then names every
    part, which is no cause); no line of the part check itself (A2: the log also prints the step's script, so "A shard
    failed" proves nothing); a failed report step the log does not explain (critic round 3); a cause this check does
    not know. A piece that did not pass is left to piece_red_parts.
    logs: {shard: log} of the pieces (round_reader reads them all when the round had resets), plus REPORT_STEPS."""
    if log is None:
        return None
    steps = logs.get(REPORT_STEPS)
    if steps is not None and any(steps.get(s) != "success" for s in EVIDENCE_STEPS):
        return None
    for s, c in (steps or {}).items():  # critic round 3: a failed step the log does not explain
        if c not in ("success", "skipped") and s not in MAY_FAIL_STEPS and not (
                s == RESET_STEP and RESETS_RED.search(log)):
            return None
    by = {e.get("shard"): e for e in matrix}
    lines = [m.group(1) for m in CHECK_LINE.finditer(log)]
    if CHECK_OK not in log and not lines:
        return None
    # B2: no shard's evidence arrived (the 0- pieces, canary and affected, are no shards of the check: critic round 3)
    held = {s for s, e in by.items() if piece_parts(e) - {"none"} and not str(s).startswith("0-")}
    if held and held <= {m.group(1) for m in map(NO_DONE.match, lines) if m}:
        return None
    need = set()
    for line in lines:
        never, bad = NEVER_RAN.match(line), SHARD_BAD.match(line)
        if never:
            need |= {p.lower() for p in never.group(1).split()}
        elif bad and bad.group(1) in by:
            if pieces.get(bad.group(1)) == ("success", False):
                need |= piece_parts(by[bad.group(1)])
        else:
            return None
    if RESETS_RED.search(log):
        for e in matrix:
            plog = logs.get(e.get("shard"))
            if plog is None or RESET_LINE.search(plog):
                need |= piece_parts(e)
    return {p.lower() for p in need} - {"none"}


def round_red_parts(run, pieces, matrix, logs):
    """PURE. The parts a finished round needs again, or None when only a whole round can tell. When its report job
    failed (round_reader keeps that job's log under REPORT_LOG), the parts that log names are added (D5, owner 17 Dec
    2026); a cause it does not know = None. A round that is not green with no red piece and no failed report job =
    None (critic 1). A red or unknown part of the A..R chain brings the whole chain (later chain parts ran on its broken
    state, critic 2)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    need, explained = set(), False
    for e in matrix:
        c, again = pieces.get(e.get("shard"), ("unknown", False))
        need |= piece_red_parts(sorted(piece_parts(e)), c, again, logs.get(e.get("shard")))
    if REPORT_LOG in logs:
        rep = report_red_parts(logs[REPORT_LOG], pieces, matrix, logs)
        if rep is None:
            return None
        need |= rep
        explained = True
    if not need and not explained and run.get("conclusion") != "success":
        return None
    if need & set(ftc.CHAIN):
        need |= set(ftc.CHAIN)
    return need


def newest_round(runs, sha, anc, read):
    """(base round or None, (pieces, matrix, logs) / None when plain green / the error text when it could not be
    read, the canary parts stopped rounds add, notes) for one phone lane. The base is the newest round (round_order)
    on an ancestor of `sha` that ended green, red or timed out and whose plan and build jobs passed. Every cancelled
    round newer than the base adds the canary parts (its red canary may have stopped it; critic 3). read(run) ->
    (jobs, matrix, {shard: log})."""
    import qa_shards
    notes, canary = [], set()
    for r in sorted(runs, key=round_order, reverse=True):
        c = r.get("conclusion")
        if r.get("status") != "completed" or c not in ("success", "cancelled") + RED_END:
            continue
        if not anc(r.get("head_sha"), sha):
            continue
        if c == "cancelled":
            canary |= set(qa_shards.CANARY.split())
            notes.append(f"round {r.get('id')} was cancelled: {qa_shards.CANARY} must pass again")
            continue
        if plain_green(r):
            return r, None, canary, notes
        try:
            jobs, matrix, logs = read(r)
        except Exception as e:  # noqa: BLE001 the newest round cannot be skipped unread: the gate blocks, naming it
            return r, f"{type(e).__name__}: {e}", canary, notes
        why, pieces = round_pieces(jobs, matrix)
        if why:
            notes.append(f"round {r.get('id')}: {why}")
            continue
        return r, (pieces, matrix, logs), canary, notes
    return None, None, canary, notes


_ROUNDS = {}


def round_reader(run):
    """(jobs, matrix, {shard: log}) of a finished whole round: the logs of its pieces that did not pass; when its
    report job failed, that job's log (key REPORT_LOG), its steps' conclusions (key REPORT_STEPS) and, when that log
    says the round had more than 2 start-state resets, the logs of its other pieces too (D5). An unreadable log raises:
    the gate names the round as unreadable and starts nothing ("re-check", critic 9). Read once per run attempt (B5:
    the release check's wait reads again every PHONE_POLL_SECONDS for hours; a finished attempt never changes, and
    "Re-run failed jobs" makes a new attempt, read afresh)."""
    key = (run.get("id"), int(run.get("run_attempt") or 1))
    if key not in _ROUNDS:
        _ROUNDS[key] = _read_round(run)
    return _ROUNDS[key]


def _read_round(run):
    jobs = run_jobs(run["id"])
    plan = next((j for j in jobs if j.get("name") == "plan"), None)
    matrix = matrix_from_plan_log(job_log(plan["id"])) if plan else None
    logs = {}
    for j in jobs:
        m = PIECE.match(j.get("name") or "")
        if m and (j.get("conclusion") != "success" or int(j.get("run_attempt") or 1) > 1):
            logs[m.group(1)] = job_log(j["id"])
    rep = next((j for j in jobs if j.get("name") == REPORT_JOB), None)
    if run.get("conclusion") != "success" and rep and rep.get("conclusion") == "failure":
        logs[REPORT_LOG] = job_log(rep["id"])
        logs[REPORT_STEPS] = {s.get("name"): s.get("conclusion") for s in rep.get("steps") or []}
        if RESETS_RED.search(logs[REPORT_LOG]):
            for j in jobs:
                m = PIECE.match(j.get("name") or "")
                if m and m.group(1) not in logs:
                    logs[m.group(1)] = job_log(j["id"])
    elif run.get("conclusion") != "success" and (rep or {}).get("conclusion") != "success":
        # Critic round 3: a report job that timed out, was cancelled or is missing ran no part check this gate can
        # trust: an empty log names no cause (report_red_parts), so only a whole round can tell.
        logs[REPORT_LOG] = ""
        logs[REPORT_STEPS] = {s.get("name"): s.get("conclusion") for s in (rep or {}).get("steps") or []}
    return jobs, matrix, logs


def ran_parts(named, log, uparts=()):
    """PURE. The parts a GREEN partial run proved: the parts its name lists, plus every A..R chain part the runner
    ran first for a named chain part that cannot start alone (run-device-qa.sh: only=r runs A ... R; the same lists as
    flows_to_check CHAIN / ALONE, checked equal by test_flow_tools.py), minus the parts it skipped ("[qa] PART BR
    SKIPPED (partial run)": a server function missing), minus a u-part (`uparts`, upart_names) with no green end
    line of its own in the log (A3, critic round 2: a deleted or moved call line runs nothing and the run stays
    green). An unreadable log (None), or a skipped name that is not one of those parts, proves nothing."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    if log is None or NOT_FOUND.search(log):  # critic round 3: a command the runner could not find proves nothing
        return set()
    out = {p.lower() for p in named}
    for p in list(out):
        if p in ftc.CHAIN and p not in ftc.ALONE:
            out |= set(ftc.CHAIN[:ftc.CHAIN.index(p)])
    for m in SKIPPED_NAME.finditer(log):
        s = m.group(1).lower().replace("-", "")
        if s not in out:
            return set()
        out.discard(s)
    green = {(m.group(1) or m.group(2)).lower() for m in UPART_GREEN.finditer(log)}
    red = {(m.group(1) or m.group(2)).lower() for m in UPART_RED.finditer(log)}
    return {p for p in out if p not in uparts or (p in green and p not in red)}


def upart_names(text=None):
    """The parts the runner runs through upart() (lower case): the checkout's run-device-qa.sh unless `text`."""
    if text is None:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import flows_to_check as ftc
        text = (ftc.QA / "run-device-qa.sh").read_text(encoding="utf-8")
    return {n.lower() for n in UPART_CALL.findall(text)}


_PROVED = {}


def proved_parts(run):
    """(the parts a green partial run proved: ran_parts over its device-qa job logs; the parts that passed only on the
    runner's own second try: "FLAKY <U>:"), read once per run."""
    rid = run.get("id")
    if rid not in _PROVED:
        try:
            log = "".join(job_log(j["id"]) for j in run_jobs(rid) if (j.get("name") or "").startswith("device-qa"))
            ups = upart_names()
        except Exception as e:  # noqa: BLE001 an unreadable partial (or runner) proves nothing
            say(f"could not read partial run {rid} ({e}); it proves nothing")
            log, ups = None, ()
        _PROVED[rid] = (ran_parts(partial_parts(run.get("display_title")), log, ups),
                        {m.group(1).lower() for m in FLAKY_NAME.finditer(log or "")})
    return _PROVED[rid]


def pack_runs(parts, k=RERUN_RUNS):
    """PURE. The `only` lists that run these parts soonest, at most k side by side: every A..R chain part in ONE run
    (the runner runs the chain from part A up to the last one named), then every other part, longest first, onto the
    run that ends first. None when one run would take over RUN_MINUTES_MAX: a whole round is quicker then."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import qa_shards

    def minutes(p):
        return qa_shards.PART_MINUTES.get(p) or OLD_MINUTES.get(p) or UNKNOWN_MINUTES

    parts = sorted({p.lower() for p in parts}, key=_part_order)
    if not parts:
        return []
    runs = []  # [minutes, [parts]]
    chain = [p for p in parts if p in ftc.CHAIN]
    if chain:
        last = max(ftc.CHAIN.index(p) for p in chain)
        runs.append([CHAIN_MINUTES * (last + 1) / len(ftc.CHAIN), chain])
    for p in sorted((p for p in parts if p not in ftc.CHAIN), key=lambda p: (-minutes(p), _part_order(p))):
        if len(runs) < k:
            runs.append([minutes(p), [p]])
        else:
            low = min(runs, key=lambda r: r[0])
            low[0] += minutes(p)
            low[1].append(p)
    if max(r[0] for r in runs) > RUN_MINUTES_MAX:
        return None
    return [",".join(sorted(r[1], key=_part_order)) for r in runs]
```

### new_lane.py (journeys_lane, nightly_lane, nightly_path)

```python
def journeys_lane(sha):
    """R-1050, R-1069. The newest finished journeys run on an ancestor (round_order): green on its first try = the
    base. Red, green only after a re-run, or changes since it that reach the journeys = a green journeys run is needed
    on the release commit (or a paperwork-only commit just before it); a red one not fixed goes to NIGHT_BLOCK."""
    done = [r for r in lane_runs("journeys") if r.get("status") == "completed"
            and r.get("conclusion") in ("success",) + RED_END]
    base = next((r for r in sorted(done, key=round_order, reverse=True) if is_ancestor(r.get("head_sha"), sha)), None)
    if not base:
        return False, "journeys: no finished journeys run on main covers this commit"
    red = not plain_green(base)
    say(f"journeys: newest finished run {base['id']} on {base['head_sha'][:12]}: " + ("red" if red else "green"))
    sc = release_scope_of(base["head_sha"], sha)
    if not red and not sc["journeys"]:
        return True, base
    js = near(green_runs, sha, "journeys")
    if js:
        return True, js[0]
    if red:
        NIGHT_BLOCK.append(f"journeys: run {base['id']} on main is red; a green journeys run on {sha[:12]} fixes it")
    return False, "journeys: " + ("; ".join(sc["journeys"][:3]) or f"run {base['id']} is red") + ": run them on this commit"


def nightly_lane(sha, lane, fixme, cfg):
    """R-1050, R-1069. (True, run) when this lane covers the release commit, else (False, why). Red parts of the
    lane's newest finished round not passed again on the release commit go to NIGHT_BLOCK (they block every path).
    REPORT['partial'][lane] = the partial runs to start ("only1;only2", at most RERUN_RUNS), "" = a whole round."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import release_scope as rs
    if lane == "journeys":
        return journeys_lane(sha)
    base, info, canary, notes = newest_round(lane_runs(lane), sha, is_ancestor, round_reader)
    for n in notes[:6]:
        say(f"{lane}: passed over {n}")
    if not base:
        return False, f"{lane}: no finished whole round on main covers this commit"
    if isinstance(info, str):
        UNREAD.append(lane)
        NIGHT_BLOCK.append(f"{lane}: round {base['id']} ({base.get('html_url')}) on main could not be read ({info}); "
                           "run the release check again")
        return False, f"{lane}: round {base['id']} could not be read"
    pmap = ftc.part_map()
    red = set()
    if info:
        red = round_red_parts(base, *info)
    whole_round = red is None
    red = ((red or set()) | canary) - rs.RETIRED_PARTS
    known = set(ftc.expected_order())
    gone = sorted(p for p in red if known and p not in known)
    if gone:
        say(f"{lane}: red parts this commit no longer has (not needed): {', '.join(gone)}")
        red -= set(gone)
    say(f"{lane}: newest finished round {base['id']} on {base['head_sha'][:12]} ({base.get('html_url')}): "
        + ("red outside its pieces (its report job names no cause this check knows, or the pieces' evidence did not "
           "reach it): only a whole round can tell; "
           f"'Re-run failed jobs' on round {base['id']} re-runs only that job (about 5 minutes) and may clear it"
           if whole_round else
           "red parts " + ",".join(sorted(red, key=_part_order)) if red else "nothing red"))
    sc = release_scope_of(base["head_sha"], sha)
    rn = sc.get("runner")  # D15 (owner 17 Dec 2026): each check says how the test-runner edits since the base count
    say(f"{lane}: test-runner edits since {base['head_sha'][:12]}: " + (
        f"{rn['part_only']} in named parts ({', '.join(rn['parts']) or 'none'}), {rn['shared_n']} in shared lines, "
        f"{rn['comments']} comments only" + (f"; shared: {'; '.join(rn['shared'][:3])}" if rn["shared"] else "")
        if rn else "none"))
    partials = near(green_partials, sha, lane)
    for p in partials:
        p["proved"], p["flaky"] = proved_parts(p)
    strict = protected_parts(pmap, cfg)
    touched_fixme = [f for f in sc["flows"] if f in fixme]
    want = set(sc["parts"]) | red | {p for f in touched_fixme for p in pmap.get(f, set())}
    left = covered_by(want, partials, strict)
    runs = None if sc["whole"] or whole_round else pack_runs(left)
    REPORT["partial"][lane] = ";".join(runs or [])
    todo = ("green partial runs on " + sha[:12] + f" (profile {lane}), side by side: "
            + "; ".join(f"`only` = {x}" for x in runs) if runs else f"a green whole round on {sha[:12]} (profile {lane})")
    red_left = covered_by(red, partials, strict)
    if whole_round:
        NIGHT_BLOCK.append(f"{lane}: round {base['id']} on main is red outside its pieces (its report job names no "
                           f"cause this check knows, or the evidence did not reach it); {todo} fixes it ('Re-run failed "
                           f"jobs' on round {base['id']} re-runs only its failed jobs, its report job in about 5 "
                           "minutes, and may clear it)")
    elif red_left:
        why = (f"round {base['id']} on main is red in parts {','.join(red_left)}" if set(red_left) - canary else
               f"a newer round on main was cancelled, so its canary parts {','.join(red_left)} must pass again")
        NIGHT_BLOCK.append(f"{lane}: {why}; {todo} fix it")
    # G5 review: one retry then block is checked BEFORE anything can return (also when a whole run is needed).
    twice = protected_repeat(red_attempts(near(failed_partials, sha, lane), partials), cfg)
    if twice:
        NIGHT_BLOCK.append(f"{lane}: protected flow(s) red in two runs on {sha[:12]}: {', '.join(twice)}")
        return False, f"{lane}: protected flow(s) red twice on this commit: {', '.join(twice)}"
    if sc["whole"]:
        return False, f"{lane}: the changes since {base['head_sha'][:12]} need a whole run: " + "; ".join(sc["whole"][:4])
    if whole_round:
        return False, f"{lane}: round {base['id']} is red outside its pieces (its report job): a whole round is needed"
    if left:
        PARTIAL_NEEDED[lane] = (f"R-1069: run '{QA_WORKFLOW}' on {sha[:12]}: {todo} (the red parts of round "
                                f"{base['id']} and the parts the changes since {base['head_sha'][:12]} touch)")
        return False, f"{lane}: no green partial run on this commit ran {', '.join(left[:8])}"
    say(f"{lane}: the changes since {base['head_sha'][:12]} touch parts {', '.join(sorted(sc['parts'])) or 'none'}"
        f" (areas {', '.join(sc['areas']) or 'none'}; protected {', '.join(sc['protected']) or 'none'}); "
        + ("green partial runs on this commit ran them and the red parts" if want else "nothing to re-run"))
    return True, base


NIGHT_LANES = []  # the lanes that did not cover the release commit (the report names them: release_preflight starts
# their runs); a lane whose newest round could not be read is "re-check", which starts nothing (critic 9)
UNREAD = []


def nightly_path(sha):
    """R-1050. True when every nightly lane covers the release commit. Fills NIGHT_BLOCK / FIXME_BLOCK / NIGHT_LANES."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import fix_me
    import release_scope as rs
    NIGHT_BLOCK.clear()
    FIXME_BLOCK.clear()
    NIGHT_LANES.clear()
    UNREAD.clear()
    data = fix_me.load()
    for l in fix_me.report_lines(data, fix_me.today_ist()):
        say(l)
    FIXME_BLOCK.extend(fix_me.blockers(data, fix_me.today_ist()))
    cfg = rs.load_areas()
    fixme = fix_me.listed(data)
    ok = True
    for lane in NIGHTLY_LANES:
        good, what = nightly_lane(sha, lane, fixme, cfg)
        if not good:
            say(f"R-1050 path: {what}")
            NIGHT_LANES.append("re-check" if lane in UNREAD else lane)
            ok = False
    return ok and not NIGHT_BLOCK and not FIXME_BLOCK
```

### new_ios.py (the iPhone gate)

```python
def ios_gate(sha):
    """R-1050, R-1069, before TestFlight: the newest finished iPhone whole run (ios.yml) on an ancestor on main, red
    or green (was: green on its first try, and any red after it blocked: "fix it first"). Its red names, and every
    name the changes since it reach, need an iPhone trial green on its first try on the release commit (or a
    paperwork-only commit just before it); shared or native code needs a whole iPhone run there. Exit 0 = pass."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import flows_to_check as ftc
    import nightly
    runs = []
    for page in range(1, LANE_PAGES + 1):
        got = api(f"/repos/{REPO}/actions/workflows/{nightly.IOS_WORKFLOW}/runs?branch=main&per_page=100&page={page}"
                  ).get("workflow_runs", [])
        runs += [r for r in got if nightly.lane_of(r) == "iphone"]
        if len(got) < 100:
            break
    base, red, notes = ios_round(runs, sha, is_ancestor, ios_reader)
    for n in notes[:6]:
        say(f"iPhone: passed over {n}")
    if not base:
        say(f"::error::iPhone: no finished iPhone whole run on main covers {sha[:12]}")
        return 1
    if isinstance(red, str):
        say(f"::error::iPhone: whole run {base['id']} on main could not be read ({red}); run the check again")
        return 1
    red = set(red) | {ftc.IOS_NEEDS[n] for n in red if n in ftc.IOS_NEEDS}
    say(f"iPhone: newest finished whole run {base['id']} on {base['head_sha'][:12]}: "
        + ("red names " + ", ".join(sorted(red)) if red else "nothing red"))
    # G5 review: no unchecked code to TestFlight. What changed after that run decides what must run again.
    heads = paperwork_heads(sha)
    sc = release_scope_of(base["head_sha"], sha)
    ok, why = ios_cover(sc, heads, runs, ios_trials(heads), red)
    say(("" if ok else "::error::") + why)
    return 0 if ok else 1


IOS_GROUP_LINE = re.compile(r"^([a-z0-9-]+) ,([A-Za-z0-9,_-]*),\s*$")
STAMP = re.compile(r"^\d{4}-\d\d-\d\dT[\d:.]+Z ")


def ios_groups_from_log(text):
    """PURE. {group: [names]} as the build job's "Check groups (R-963)" step printed them ("gym ,ios-gate-qr,...,")."""
    out = {}
    for raw in (text or "").splitlines():
        m = IOS_GROUP_LINE.match(STAMP.sub("", raw.strip()))
        if m:
            out[m.group(1)] = [n for n in m.group(2).split(",") if n]
    return out


def ios_round_red(jobs, groups, logs):
    """PURE. (why the run says nothing, or None; the names to run again) for a finished iPhone whole run. It says
    nothing when its build job did not pass (the 15-minute set-up failures) or a group has no job or ended another
    way. A group that did not pass, or ran again, needs ALL its names (1 to 5 names; critic 11: a name can miss its
    verdict line when an earlier step it leans on failed)."""
    by = {j.get("name"): j for j in jobs}
    if (by.get("build") or {}).get("conclusion") != "success":
        return "its build job did not pass", set()
    if not groups:
        return "its build job's log does not show the check groups", set()
    need = set()
    for g, names in groups.items():
        job = by.get(f"checks ({g})") or {}
        c = job.get("conclusion")
        if c not in ("success", "failure", "cancelled", "timed_out"):
            return f"group {g} " + (f"ended '{c}'" if c else "has no job"), set()
        again = int(job.get("run_attempt") or 1) > 1
        if c == "success" and not again:
            continue
        need |= set(names)  # critic 11: a name can fail to run without a verdict line, so the whole group
    return None, need


def ios_round(runs, sha, anc, read):
    """(base run or None, red names / the error text when it could not be read, notes): the newest iPhone whole run
    (round_order) on an ancestor of `sha` that ended green, red or timed out and says something (ios_round_red).
    read(run) -> (jobs, groups, {group: log})."""
    notes = []
    for r in sorted(runs, key=round_order, reverse=True):
        if r.get("status") != "completed" or r.get("conclusion") not in ("success",) + RED_END:
            continue
        if not anc(r.get("head_sha"), sha):
            continue
        if plain_green(r):
            return r, set(), notes
        try:
            jobs, groups, logs = read(r)
        except Exception as e:  # noqa: BLE001 the newest run cannot be skipped unread: the gate blocks, naming it
            return r, f"{type(e).__name__}: {e}", notes
        why, red = ios_round_red(jobs, groups, logs)
        if why:
            notes.append(f"run {r.get('id')}: {why}")
            continue
        return r, red, notes
    return None, set(), notes


def ios_reader(run):
    """(jobs, groups, {group: log}) of a finished iPhone whole run: the logs of its groups that did not pass."""
    jobs = run_jobs(run["id"])
    build = next((j for j in jobs if j.get("name") == "build"), None)
    groups = ios_groups_from_log(job_log(build["id"])) if build else {}
    logs = {}
    for j in jobs:
        m = re.match(r"^checks \((.+)\)$", j.get("name") or "")
        if m and j.get("conclusion") != "success":
            logs[m.group(1)] = job_log(j["id"])
    return jobs, groups, logs
```

### c4_pg_edit.py (applies every phone_gate.py edit: python c4_pg_edit.py <file> <file>)

```python
"""C4 (R-1069) proof helper: apply the planned phone_gate.py edits to a copy. Usage: c4_pg_edit.py <src> <dst>."""
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
src, dst = Path(sys.argv[1]), Path(sys.argv[2])
t = src.read_text(encoding="utf-8")


def sub1(old, new):
    global t
    n = t.count(old)
    assert n == 1, (n, old[:80])
    t = t.replace(old, new)


def remove_top(kind, name):
    """Remove one top-level def or constant (and only it) by name."""
    global t
    lines = t.split("\n")
    pat = re.compile(rf"^def {re.escape(name)}\(" if kind == "def" else rf"^{re.escape(name)} = ")
    idx = [i for i, ln in enumerate(lines) if pat.match(ln)]
    assert len(idx) == 1, (name, idx)
    i = idx[0]
    j = i + 1
    while j < len(lines) and (lines[j] == "" or lines[j].startswith((" ", "\t", ")", "}", "]"))):
        j += 1
    del lines[i:j]
    t = re.sub(r"\n{4,}", "\n\n\n", "\n".join(lines))


# 1. Header: T-13 is gone, R-1069 named.
sub1('''     T-13 (R-885, owner 4 Dec 2026: "I just don't want time wasted in incorrect test cases"): when no GREEN whole
     run covers the commit, a FAILED whole run on such an ancestor counts too, when it failed ONLY on flows the
     phone-test-only change after it fixed, and green partial runs on the release commit re-ran every red and
     cancelled piece of it (one partial per piece, all its parts, same phone, API 34, no env row, no part skipped).
     See t13_cover().
''', '''     (T-13, R-885, the red-round path here, was folded into R-1069 on 17 Dec 2026: see nightly_lane().)
''')
sub1('''Each phone passes when ONE of these is true:''',
     '''R-1069 (owner, 16 Dec 2026, F406 part 4) comes first: each phone lane starts from its NEWEST finished whole round
on an ancestor, green or red; its red parts and the parts the changes since it touch must pass in partial runs on
the release commit (nightly_lane). The paths below still count when that path does not apply.

Each phone passes when ONE of these is true:''')

# 1b. The R-1050 section's own note: its base rules became R-1069's.
sub1("""#   - per lane (default phone, owner phone, journeys) the base is the newest WHOLE run on main, green on its first
#     attempt (a run made green by "Re-run failed jobs" is red then green, never plain green), on an ancestor;
#   - every finished whole run of that lane on main after the base that is red needs, on the release commit, a green
#     partial run (same phone) of the parts of exactly its red flows (journeys: a green journeys run); flows on the
#     fix-me list outside the protected areas are reported, not required; an unreadable red run blocks;
""", """#   - (R-1069, 17 Dec 2026: the base per lane is now its NEWEST finished whole round, green or red, and its red
#     parts must pass again on the release commit: see the R-1069 section below. Flows on the fix-me list outside
#     the protected areas are still reported, not required.)
""")

# 2. The T-13 section keeps only the helpers the R-1069 path and other scripts use.
sub1("# ------------------------------------------------------------------ T-13 (R-885): finish a red round\n",
     "# ------------------------------------------------------------------ reading a whole round's pieces and logs\n")
for kind, name in (("const", "YAML_REF"), ("const", "SKIPPED_PART"), ("def", "t13_pieces"), ("def", "removed_flows"),
                   ("def", "removal_record"), ("def", "t13_failures"),
                   ("const", "FAILED_PART"), ("def", "t13_rerun_parts"), ("def", "t13_left"),
                   ("def", "failed_whole_runs"), ("def", "t13_cover"), ("def", "nightly_base"),
                   ("def", "need_from_reds"), ("def", "nightly_lane"), ("def", "nightly_path"), ("def", "ios_gate")):
    remove_top(kind, name)
sub1('''    """PURE. A partial run that may stand in for a piece: same API 34 phone as named, no env row, no skipped part."""''',
     '''    """PURE. A partial run that may count: same API 34 phone as named, no env row, no skipped part (R-1069 reads
    the skipped parts from its log instead: proved_parts)."""''')

# 3. covered_by counts what a partial run proved.
sub1('''            got = {p.lower() for p in partial_parts(r.get("display_title"))}
            ran |= got''',
     '''            # R-1069: the parts the run PROVED when the gate read its log (the chain parts the runner ran first,
            # minus a part it skipped), else the parts its name lists.
            got = {p.lower() for p in (r["proved"] if "proved" in r else partial_parts(r.get("display_title")))}
            ran |= got''')

# 4. The R-1069 path: new helpers, lanes, nightly_path and the iPhone gate, before failed_partials.
block = (HERE / "new_block.py").read_text(encoding="utf-8")
lane = (HERE / "new_lane.py").read_text(encoding="utf-8")
ios = (HERE / "new_ios.py").read_text(encoding="utf-8")
sub1("\n\ndef failed_partials(sha, kind):", "\n\n" + block + lane + "\n\n" + ios + "\n\ndef failed_partials(sha, kind):")

# 5. ios_cover: the base run's red names need a trial too.
sub1('''def ios_cover(sc, heads, whole_runs, trials):
    """PURE. (ok, why) for the iPhone. Shared or native code, a file off the map, or an iPhone flow no trial name
    runs (sc['ios_whole']) needs an iPhone whole run green on its first attempt on the release commit or a
    paperwork-only commit just before it; otherwise every trial name the changes reach (sc['ios']) needs a trial
    run green on its first attempt there."""''',
     '''def ios_cover(sc, heads, whole_runs, trials, red=()):
    """PURE. (ok, why) for the iPhone. Shared or native code, a file off the map, or an iPhone flow no trial name
    runs (sc['ios_whole']) needs an iPhone whole run green on its first attempt on the release commit or a
    paperwork-only commit just before it; otherwise every trial name the changes reach (sc['ios']) and every red name
    of the base run (`red`, R-1069) needs a trial run green on its first attempt there."""''')
sub1('''    left = sorted(set(sc.get("ios") or []) - ran)''', '''    want = set(sc.get("ios") or []) | set(red)
    left = sorted(want - ran)''')
sub1('''    return True, ("iPhone: trial runs on this commit ran " + ", ".join(sorted(sc.get("ios") or [])) if sc.get("ios")
                  else "iPhone: the changes reach no iPhone flow")''',
     '''    return True, ("iPhone: trial runs on this commit ran " + ", ".join(sorted(want)) if want
                  else "iPhone: the changes reach no iPhone flow")''')

# 6. gate(): the report names the lanes to run; the words say what passed.
sub1("    # R-1050: the nightly-green path first; a red nightly not fixed and the fix-me list's blockers stop every path.",
     "    # R-1050, R-1069: the newest-round path first; a red round not fixed and the fix-me list's blockers stop every\n"
     "    # path.")
sub1('''        summary(True, "Phone test **passed** (R-1050): the newest nightly whole runs (default phone, owner phone, "
                      "journeys) are green on an ancestor, and green partial runs on this commit ran every part the "
                      "changes after them touch. Build check passed too.")''',
     '''        summary(True, "Phone test **passed** (R-1069): the newest finished whole rounds (default phone, owner "
                      "phone) and journeys run on an ancestor count, and green partial runs on this commit ran their "
                      "red parts and every part the changes after them touch. Build check passed too.")''')
sub1('''            summary(False, "**Blocked.** The nightly-green path passed, but the build check did not pass on this commit.")''',
     '''            summary(False, "**Blocked.** The newest-round path passed, but the build check did not pass on this commit.")''')
sub1('''        REPORT["missing"] = ["nightly"]''',
     '''        # R-1069: name the lanes, so release_preflight starts their runs ("fix-me list" starts nothing: it needs a fix).
        REPORT["missing"] = list(NIGHT_LANES) + (["fix-me list"] if FIXME_BLOCK else [])''')
sub1('''            parts.append(f"Or (R-1050, nightly-green path): {v}.")''',
     '''            parts.append(f"Or (R-1069, newest-round path): {v}.")''')

# 7. cover(): the T-13 call is gone (its case is the R-1069 path's).
sub1('''            say(f"{kind}: no passing phone test on {cur[:12]} ({step} back)")
            if kind in PHONES:
                red = failed_whole_runs(cur, kind)
                if red:
                    found = t13_cover(cur, sha, kind, red[0])
                    if found:
                        return found
            continue''',
     '''            say(f"{kind}: no passing phone test on {cur[:12]} ({step} back)")
            continue''')

# 8. Critic 15: a protected part does not count from a partial run where it passed only on the runner's own retry.
sub1("""            if first_try(r):
                ran_first |= got""", """            if first_try(r):
                ran_first |= got - {p.lower() for p in r.get("flaky", ())}""")

# 9. Critic 7: the release waits for the red parts' partial runs, as R-898 waits for whole runs.
sub1("""    if nightly_path(sha):
        if not ci_ok(sha):""", """    passed = nightly_path(sha)
    deadline = time.time() + PHONE_WAIT_SECONDS
    while (not passed and NIGHT_BLOCK and not FIXME_BLOCK and time.time() < deadline
           and any(running_runs(sha, lane) for lane in NIGHT_LANES if lane in NIGHTLY_LANES)):
        say(f"R-1069: partial runs are still going on {sha[:12]}; looking again in {PHONE_POLL_SECONDS} s")
        time.sleep(PHONE_POLL_SECONDS)
        PARTIAL_NEEDED.clear()
        REPORT["partial"] = {}
        passed = nightly_path(sha)
    if passed:
        if not ci_ok(sha):""")

# 9b. The block message names the rule that now makes it.
sub1('''        msg = "R-1050: " + "; ".join(NIGHT_BLOCK + FIXME_BLOCK)''',
     '''        msg = "R-1069: " + "; ".join(NIGHT_BLOCK + FIXME_BLOCK)''')

# 10. Critic 14: no t13_ name is left.
assert t.count("t13_ok_partial") >= 2
t = t.replace("t13_ok_partial", "usable_partial")

assert "t13_cover" not in t and "nightly_base" not in t and "need_from_reds" not in t, "a removed name is still used"
dst.write_text(t, encoding="utf-8", newline="\n")
print("phone_gate.py edited:", len(src.read_text(encoding="utf-8").splitlines()), "->", len(t.splitlines()), "lines")
```

### new_tests.py (new test classes RoundParts and IosRound)

```python
class RoundParts(unittest.TestCase):
    """R-1069 (owner 16 Dec 2026): each part's newest result, read from the runner's own u-part end lines. Real round
    47228675128 (0.81.0): pieces 1 and 2 cancelled, piece 3 failed."""

    PIECE9 = {"shard": "9-uat-f", "parts": "none", "only": "", "extra": "u750 u702 u439 clip"}
    LOG9 = ("2026-12-16T01:00:00.1Z [qa] gate part U750 begins\n"
            "2026-12-16T01:20:00.1Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n"
            "2026-12-16T01:21:00.1Z [qa] gate part U702 begins\n"
            "2026-12-16T01:40:00.1Z [qa] FLAKY U702: failed on the first try, passed when the whole part ran again\n"
            "2026-12-16T01:41:00.1Z [qa] gate part U439 begins\n"
            "2026-12-16T01:44:00.1Z [qa] PART U439 PASSED on its first try\n"
            "2026-12-16T01:45:00.1Z [qa] gate part CLIP begins\n")
    END9 = ("2026-12-16T02:00:00.1Z [qa] PART CLIP FAILED TWICE (the first try is kept in try1/)\n"
            "2026-12-16T02:01:00.1Z [qa] status outside the u-parts: 0 (red u-parts: u750 clip)\n")
    OUT0 = "2026-12-16T02:01:00.1Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n"

    def setUp(self):
        self.matrix = pg.matrix_from_plan_log(REAL_MATRIX_LINE)

    def test_the_runner_prints_the_green_end_line_the_gate_reads(self):
        import flows_to_check as ftc
        runner = (ftc.QA / "run-device-qa.sh").read_text(encoding="utf-8")
        self.assertIn('then log "PART $up PASSED on its first try"; UPART=""; status=$prev; return 0; fi', runner)
        self.assertIn('log "FLAKY $up: failed on the first try', runner)
        self.assertIn('log "PART $up FAILED TWICE', runner)
        self.assertIn('log "NO RETRY $up: the first try', runner)
        # Critic round 2: A1, the run's end says whether anything outside the u-parts failed (a red u-part keeps the
        # run's own status as it was); A3, a part function the runner cannot find is red, on each try.
        self.assertIn('log "status outside the u-parts: $status (red u-parts:${UPART_REDS:- none})"', runner)
        self.assertEqual(runner.count('UPART_REDS="$UPART_REDS $n"; status=$prev'), 3)
        self.assertEqual(runner.count('[ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not '
                                      'found (exit 127)"; }'), 3)
        self.assertIn('log "PART $up PASSED on its first try (it never runs twice)"', runner)
        self.assertIn('log "NO RETRY $up: red on its only try', runner)
        # Critic round 3: a command or function the shell cannot find anywhere leaves a line; the run's end turns red.
        self.assertIn('command_not_found_handle() {\n  echo "[qa] COMMAND NOT FOUND: $1"', runner)
        self.assertIn('if [ -s "$OUT/not-found.txt" ]; then\n  status=1; log "COMMAND NOT FOUND in this run:', runner)
        self.assertLess(runner.index('rm -f "$OUT/not-found.txt"'), runner.index("\nupart() {"))
        self.assertLess(runner.index('if [ -s "$OUT/not-found.txt" ]'), runner.index('log "status outside the u-parts:'))
        line = "2026-12-16T01:00:00.1Z [qa] PART U782B PASSED on its first try\n"
        self.assertEqual(pg.piece_red_parts(["u782b", "u750"], "failure", False, line + self.OUT0), {"u750"})

    def test_round_pieces_of_the_real_round(self):
        why, pieces = pg.round_pieces(REAL_JOBS, self.matrix)
        self.assertIsNone(why)
        self.assertEqual(pieces["3-uat-a"], ("failure", False))
        self.assertEqual(pieces["1-history-routines"], ("cancelled", False))
        jobs = [j for j in REAL_JOBS if j["name"] != "device-qa (4-workout)"]
        self.assertEqual(pg.round_pieces(jobs, self.matrix)[1]["4-workout"], ("unknown", False), "critic 4")
        bad = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        self.assertIsNotNone(pg.round_pieces(bad, self.matrix)[0])
        self.assertIsNotNone(pg.round_pieces(REAL_JOBS, None)[0])

    def test_only_a_upart_with_its_own_green_end_counts(self):
        listed = sorted(pg.piece_parts(self.PIECE9))
        # u750 red end; u702 FLAKY = passed; u439 green end; clip red end; the runner ended with nothing red outside.
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, self.LOG9 + self.END9), {"u750", "clip"})
        # A1: clip began and the runner stopped (no end-of-run line, so its crash scan never ran): every part again.
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, self.LOG9), set(listed))
        self.assertEqual(pg.piece_red_parts(listed, "success", False, ""), set())
        for concl, again, log in (("cancelled", False, self.LOG9), ("timed_out", False, self.LOG9),
                                  ("failure", True, self.LOG9), ("failure", False, None), ("success", True, "")):
            self.assertEqual(pg.piece_red_parts(listed, concl, again, log), set(listed), (concl, again))
        # A round older than R-1069 prints no green end line: every part of its red piece runs again.
        old = "[qa] gate part U439 begins\n[qa] gate part U702 begins\n[qa] PART U750 FAILED TWICE (x)\n"
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, old), set(listed))
        no_retry = "[qa] gate part U702 begins\n[qa] NO RETRY U702: the first try showed an APP BUG\n"
        self.assertEqual(pg.piece_red_parts(["u702"], "failure", False, no_retry), {"u702"})
        both = "[qa] PART U702 PASSED on its first try\n[qa] PART U702 FAILED TWICE (x)\n"
        self.assertEqual(pg.piece_red_parts(["u702"], "failure", False, both), {"u702"}, "a red end always wins")

    def test_a_failure_outside_the_uparts_reruns_every_part(self):
        # Critic round 2, A1: upart() judged each part by its own status, so the green end lines held while the piece
        # was red for a reason outside every part. Only the run's own end line says whether that happened.
        listed = ["u439", "u702", "u750"]
        parts = ("Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n"
                 "Z [qa] PART U439 PASSED on its first try\nZ [qa] PART U702 PASSED on its first try\n")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, parts + self.OUT0), {"u750"})
        crash = parts + ("Z FATAL EXCEPTION in com.mettleup.app (part-u439/logcat)\n"
                         "Z [qa] status outside the u-parts: 1 (red u-parts: u750)\n")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, crash), set(listed), "the end-of-run crash scan")
        profile = ("Z [qa] PROFILE owner FAILED: font scale not set\n" + parts
                   + "Z [qa] status outside the u-parts: 1 (red u-parts: u750)\n")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, profile), set(listed), "the phone set-up")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, parts), set(listed), "the runner did not finish")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, parts + self.OUT0 + self.OUT0), set(listed),
                         "two end lines are not one finished run")
        gone = parts.replace("PART U439 PASSED", "COMMAND NOT FOUND: tap_helper\nZ [qa] PART U439 PASSED")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, gone + self.OUT0), set(listed),
                         "critic round 3: a helper the runner could not find inside u439")

    def test_a_red_chain_part_brings_the_whole_chain(self):
        _, pieces = pg.round_pieces(REAL_JOBS, self.matrix)
        need = pg.round_red_parts({"conclusion": "failure"}, pieces, self.matrix, {})
        self.assertTrue(set(SHARD1.split()) <= need and set(SHARD2.split()) <= need and set(SHARD3.split()) <= need)
        one = {e["shard"]: ("success", False) for e in self.matrix}
        one["1-history-routines"] = ("failure", False)
        need = pg.round_red_parts({"conclusion": "failure"}, one, self.matrix, {"1-history-routines": "x"})
        self.assertEqual(need, set(SHARD1.split()), "critic 2: k..r ran on j's broken state")

    def test_a_red_round_with_no_red_piece_needs_a_whole_round(self):
        green = {e["shard"]: ("success", False) for e in self.matrix}
        self.assertIsNone(pg.round_red_parts({"conclusion": "failure"}, green, self.matrix, {}), "critic 1")
        self.assertEqual(pg.round_red_parts({"conclusion": "success"}, green, self.matrix, {}), set())

    def test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary(self):
        def run(i, sha, ts, c="failure"):
            return {"id": i, "head_sha": sha, "conclusion": c, "run_attempt": 1, "status": "completed",
                    "head_commit": {"timestamp": ts}, "created_at": "2026-12-0%dT00:00:00Z" % i}
        old_green = run(1, "A", "2026-12-01T00:00:00Z", "success")
        red = run(2, "B", "2026-12-02T00:00:00Z")
        stopped = run(3, "C", "2026-12-03T00:00:00Z", "cancelled")
        late_on_old = run(4, "A", "2026-12-01T00:00:00Z")  # made last, but on older code
        read = lambda r: (REAL_JOBS, self.matrix, {})
        yes = lambda a, b: True
        base, info, canary, _ = pg.newest_round([old_green, red, stopped, late_on_old], "D", yes, read)
        self.assertEqual((base["id"], canary), (2, {"u444", "u401"}))
        self.assertEqual(pg.newest_round([old_green], "D", yes, read)[:3], (old_green, None, set()))
        self.assertEqual(pg.newest_round([old_green, red], "D", lambda a, b: a != "B", read)[0]["id"], 1)
        bad = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        base, _, _, notes = pg.newest_round([old_green, red], "D", yes, lambda r: (bad, self.matrix, {}))
        self.assertEqual(base["id"], 1)
        self.assertTrue(any("build" in n for n in notes))

        def broken(r):
            raise OSError("api down")

        base, info, _, _ = pg.newest_round([old_green, red], "D", yes, broken)
        self.assertEqual(base["id"], 2)
        self.assertIn("api down", info)

    def test_a_partial_run_proves_the_chain_it_ran_minus_what_it_skipped(self):
        self.assertEqual(pg.ran_parts({"c"}, ""), {"c"})  # C starts alone
        self.assertEqual(pg.ran_parts({"d"}, ""), {"a", "b", "c", "d"})  # D brings in A, B and C first
        self.assertEqual(pg.ran_parts({"br", "u750"}, "x [qa] PART BR SKIPPED (partial run): no server\n"), {"u750"})
        self.assertEqual(pg.ran_parts({"invf"}, "x [qa] PART INV-f SKIPPED (partial run): y\n"), set())
        self.assertEqual(pg.ran_parts({"u750"}, "x [qa] PART U9 SKIPPED (partial run): y\n"), set(), "unknown skip")
        self.assertEqual(pg.ran_parts({"u750"}, None), set(), "unreadable log")

    def test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line(self):
        # Critic round 2, A3: a deleted or moved call line runs nothing and the partial run stays green; a part
        # function the runner cannot find ends red (exit 127). Only the part's own green end line proves it ran.
        ups = {"u750", "u702"}
        ok = "Z [qa] gate part U750 begins\nZ [qa] PART U750 PASSED on its first try\n"
        self.assertEqual(pg.ran_parts({"u750", "c"}, ok, ups), {"u750", "c"})
        self.assertEqual(pg.ran_parts({"u750", "c"}, "Z [qa] done, status 0\n", ups), {"c"})
        self.assertEqual(pg.ran_parts({"u702"}, "Z [qa] FLAKY U702: failed on the first try, passed\n", ups), {"u702"})
        missing = "Z [qa] PART U750 FAILED: its function part_u750 was not found (exit 127)\n"
        self.assertEqual(pg.ran_parts({"u750"}, missing, ups), set())
        # Critic round 3: part_uat_core is called straight (no upart), so a missing one shows only this line.
        self.assertEqual(pg.ran_parts({"uatc"}, "Z [qa] COMMAND NOT FOUND: part_uat_core\n", ups), set())
        self.assertEqual(pg.ran_parts({"uatc"}, "Z [qa] done, status 0\n", ups), {"uatc"})
        self.assertTrue({"u750", "u775", "u731", "u344"} <= pg.upart_names(), "the real runner's u-parts")
        self.assertNotIn("a", pg.upart_names(), "a chain part is not a u-part")

    def test_covered_by_counts_what_a_run_proved_and_not_a_retry_for_strict_parts(self):
        r = {"display_title": partial("d", "default"), "proved": {"a", "b", "c", "d"}}
        self.assertEqual(pg.covered_by({"b", "d", "e"}, [r]), ["e"])
        r = {"display_title": partial("br,u750", "default"), "proved": {"u750"}}
        self.assertEqual(pg.covered_by({"br", "u750"}, [r]), ["br"])
        r = {"display_title": partial("u750", "default"), "proved": {"u750"}, "flaky": {"u750"}}
        self.assertEqual(pg.covered_by({"u750"}, [r], strict={"u750"}), ["u750"], "critic 15")
        self.assertEqual(pg.covered_by({"u750"}, [r]), [])

    def test_reruns_pack_into_at_most_three_runs_side_by_side(self):
        self.assertEqual(pg.pack_runs([]), [])
        self.assertEqual(pg.pack_runs(["j", "c", "u750"]), ["c,j", "u750"])
        runs = pg.pack_runs(["uatc", "u725", "u344", "u701", "u942", "w"])
        self.assertEqual(len(runs), 3)
        self.assertEqual(runs[0], "uatc")  # the longest part opens the first run
        self.assertEqual(sorted(p for r in runs for p in r.split(",")), sorted(["uatc", "u725", "u344", "u701", "u942", "w"]))
        big = ["uatc", "u725", "u344", "u788", "u792", "u366", "u952", "u673", "u576", "u782", "u194", "u454", "u891"]
        self.assertIsNone(pg.pack_runs(big, k=1), "one run over 240 min: a whole round instead")
        self.assertIsNotNone(pg.pack_runs(big), "three runs of ~116 min")


class IosRound(unittest.TestCase):
    """R-1069 on the iPhone: the newest finished whole run counts; its red names need a trial on the release."""

    LOG = ("2026-12-16T01:00:00.1234567Z launch ,ios-first-screens,ios-save-to-gallery,ios-rest-alert,\n"
           "2026-12-16T01:00:00.2234567Z gym ,ios-gate-qr,ios-share-r858,ios-r783-cards,ios-r862-help,ios-r878-camera,\n"
           "2026-12-16T01:00:00.3234567Z plus ,ios-r899-plus,\n")

    def jobs(self, **c):
        return [{"name": "build", "conclusion": "success"}] + [
            {"name": f"checks ({g})", "conclusion": c.get(g, "success")} for g in ("launch", "gym", "plus")]

    def test_groups_are_read_from_the_build_log(self):
        g = pg.ios_groups_from_log(self.LOG)
        self.assertEqual(sorted(g), ["gym", "launch", "plus"])
        self.assertEqual(g["plus"], ["ios-r899-plus"])

    def test_a_red_group_reruns_all_its_names(self):
        groups = pg.ios_groups_from_log(self.LOG)
        log = "2026-12-16T02:00:00.1Z - FAILED: ios-share-r858 (step share_r858), log maestro-r858.log\n"
        self.assertEqual(pg.ios_round_red(self.jobs(gym="failure"), groups, {"gym": log}), (None, set(groups["gym"])))
        self.assertEqual(pg.ios_round_red(self.jobs(gym="timed_out"), groups, {"gym": log})[1], set(groups["gym"]))
        jobs = self.jobs()
        jobs[2]["run_attempt"] = 2
        self.assertEqual(pg.ios_round_red(jobs, groups, {})[1], set(groups["gym"]))

    def test_a_failed_build_or_a_missing_group_says_nothing(self):
        groups = pg.ios_groups_from_log(self.LOG)
        jobs = self.jobs()
        jobs[0]["conclusion"] = "failure"
        self.assertIsNotNone(pg.ios_round_red(jobs, groups, {})[0])
        self.assertIsNotNone(pg.ios_round_red(self.jobs()[:2], groups, {})[0])
        self.assertIsNotNone(pg.ios_round_red(self.jobs(), {}, {})[0])

    def test_the_newest_complete_run_is_the_base(self):
        def run(i, ts, c):
            return {"id": i, "head_sha": "S%d" % i, "conclusion": c, "run_attempt": 1, "status": "completed",
                    "head_commit": {"timestamp": ts}}
        groups = pg.ios_groups_from_log(self.LOG)

        def read(r):
            if r["id"] == 3:  # the 15-minute set-up failure
                return [{"name": "build", "conclusion": "failure"}], {}, {}
            return self.jobs(gym="failure"), groups, {"gym": "- FAILED: ios-gate-qr (step gate_qr), log x\n"}

        runs = [run(1, "2026-12-01", "success"), run(2, "2026-12-02", "failure"), run(3, "2026-12-03", "failure")]
        base, red, notes = pg.ios_round(runs, "T", lambda a, b: True, read)
        self.assertEqual((base["id"], red), (2, set(groups["gym"])))
        self.assertTrue(any("build" in n for n in notes))
        self.assertEqual(pg.ios_round(runs[:1], "T", lambda a, b: True, read)[:2], (runs[0], set()))

    def test_red_names_need_a_green_first_try_trial(self):
        sc = {"ios_whole": [], "ios": []}
        t = {"display_title": "iPhone trial only=ios-gate-qr,ios-r783-cards", "status": "completed",
             "conclusion": "success", "run_attempt": 1}
        self.assertFalse(pg.ios_cover(sc, ["R"], [], [], {"ios-gate-qr"})[0])
        self.assertTrue(pg.ios_cover(sc, ["R"], [], [t], {"ios-gate-qr"})[0])
        self.assertFalse(pg.ios_cover(sc, ["R"], [], [dict(t, run_attempt=2)], {"ios-gate-qr"})[0])

    def test_ios_gate_asks_for_a_trial_of_the_red_group(self):
        names = ("api", "is_ancestor", "ios_reader", "paperwork_heads", "release_scope_of", "ios_trials", "say")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        said = []
        red = {"id": 2, "head_sha": "B", "conclusion": "failure", "run_attempt": 1, "status": "completed",
               "path": ".github/workflows/ios.yml", "display_title": "iPhone build (simulator)"}
        groups = pg.ios_groups_from_log(self.LOG)
        pg.api = lambda path: {"workflow_runs": [red]}
        pg.is_ancestor = lambda a, b: True
        pg.ios_reader = lambda r: (self.jobs(gym="failure"), groups, {"gym": "- FAILED: ios-r783-cards (step r783)\n"})
        pg.paperwork_heads = lambda sha: [sha]
        pg.release_scope_of = lambda base, sha: {"ios_whole": [], "ios": []}
        pg.ios_trials = lambda heads: []
        pg.say = said.append
        self.assertEqual(pg.ios_gate("R"), 1)
        gym = ",".join(sorted(groups["gym"]))
        self.assertTrue(any("`only` = " + gym in s for s in said), said)
        pg.ios_trials = lambda heads: [{"display_title": "iPhone trial only=" + gym,
                                        "status": "completed", "conclusion": "success", "run_attempt": 1}]
        self.assertEqual(pg.ios_gate("R"), 0)


RUNNER_OLD = """#!/bin/bash
log() {
  echo "[qa] $*"
}
install_app() {
  adb install app.apk
}
upart() {  # $1 = u-part name, $2 = its function
  local n="$1" fn="${2:-part_$1}"
  "$fn"
}
OLD_PARTS="a b"
GATE_PARTS="u461 u702 uat"
part_u461() {
  log "u461 starts"
  u461_helper
}
u461_helper() {
  log "u461 helper"
}
part_u702() {
  log "u702"
}
part_uat() {
  part_u702
}
install_app
if qa_runs a; then
  log "part a"
fi
qa_runs u461 && ! qa_runs uat && { upart u461 part_u461; }
qa_runs u702 && ! qa_runs uat && { upart u702 part_u702; }
qa_runs uat && part_uat
"""


class RunnerScope(unittest.TestCase):
    """R-1069 D15 (owner, 17 Dec 2026: "if it keeps changing the test runner ... we are back into the full runs again
    and again. So let's ensure that's not happening"): a runner edit re-runs only the parts its lines belong to."""

    def scope(self, new, old=RUNNER_OLD):
        import difflib
        import release_scope as rs
        patch = "\n".join(difflib.unified_diff(old.splitlines(), new.splitlines(), "a", "b", n=0, lineterm=""))
        return rs.runner_scope(patch, old, new)

    def test_a_new_part_reruns_only_that_part(self):
        new = RUNNER_OLD.replace('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u461 u702 u1051 uat"').replace(
            "install_app\n", 'part_u1051() {\n  log "u1051"\n}\ninstall_app\n').replace(
            "qa_runs uat && part_uat", "qa_runs u1051 && ! qa_runs uat && { upart u1051 part_u1051; }\n"
                                       "qa_runs uat && part_uat")
        r = self.scope(new)
        self.assertEqual((r["parts"], r["shared"]), ({"u1051"}, []))
        self.assertGreaterEqual(r["part_only"], 1)

    def test_one_parts_lines_rerun_only_that_part(self):
        r = self.scope(RUNNER_OLD.replace('log "u461 starts"', 'log "u461 starts again"'))
        self.assertEqual((r["parts"], r["shared"], r["part_only"], r["shared_n"]), ({"u461"}, [], 1, 0))

    def test_a_helper_only_one_part_calls_counts_as_that_part(self):
        self.assertEqual(self.scope(RUNNER_OLD.replace('log "u461 helper"', 'log "u461 helper 2"'))["parts"], {"u461"})

    def test_a_uat_chain_call_line_is_the_part_it_calls(self):
        new = RUNNER_OLD.replace("part_uat() {\n  part_u702\n}", "part_uat() {\n  part_u702\n  part_u461\n}")
        self.assertEqual(self.scope(new)["parts"], {"u461"}, "never the whole uat chain")

    def test_a_changed_or_removed_start_line_is_shared(self):
        # Critic round 2, A3: each of these can stop a part from running while every partial run of it stays green;
        # only a whole round's part check shows it. ("! qa_runs uat" is not part uat: the new-part test above.)
        for old, new in (("{ upart u702 part_u702; }", "{ upart u702 part_u702 || true; }"),
                         ("qa_runs u702 && ! qa_runs uat && { upart u702 part_u702; }\n", ""),
                         ("if qa_runs a; then", 'if qa_runs a && [ -n "${X:-}" ]; then'),
                         ("part_u461() {", "part_u461b() {")):  # renamed: its call finds no function (exit 127)
            r = self.scope(RUNNER_OLD.replace(old, new))
            self.assertTrue(r["shared"], new or old)
            self.assertEqual(r["shared_n"], 1, new or old)

    def test_the_uat_chain_is_asked_as_uatc_never_uat(self):
        # Critic round 2, B1: only=uat runs the chain AND every u-part (hours); a whole round runs the chain as uatc.
        old = (RUNNER_OLD.replace("part_uat() {\n  part_u702\n}",
                                  'part_uat() {\n  part_uat_core\n  part_u702\n}\npart_uat_core() {\n  core_helper\n}\n'
                                  'core_helper() {\n  log "core"\n}')
               .replace('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u461 u702 uat uatc"')
               .replace("qa_runs uat && part_uat", 'qa_runs uat && part_uat\n'
                        'qa_runs uatc && ! qa_runs uat && { log "gate part UATC begins"; part_uat_core; }'))
        for a, b in (('log "core"', 'log "core 2"'),
                     ("part_uat() {\n  part_uat_core\n", "part_uat() {\n  log x\n  part_uat_core\n")):
            r = self.scope(old.replace(a, b), old)
            self.assertEqual((r["parts"], r["shared"]), ({"uatc"}, []), b)

    def test_a_runner_diff_git_could_not_give_is_shared(self):
        # Critic round 2, B4: release_scope.git() returns "" on an error; no diff must never mean "no change".
        import release_scope as rs
        for patch, old, new in (("", RUNNER_OLD, RUNNER_OLD + "x\n"), ("@@ -1 +1 @@\n-a\n+b\n", "", RUNNER_OLD),
                                ("@@ -1 +1 @@\n-a\n+b\n", RUNNER_OLD, "")):
            self.assertTrue(rs.runner_scope(patch, old, new)["shared"], (patch, len(old), len(new)))

    def test_shared_lines_need_the_whole_round_and_name_them(self):
        for old, new in (("adb install app.apk", "adb install -r app.apk"),            # install (shared)
                         ("install_app\nif", "install_app\nsleep 5\nif"),               # a top-level wait
                         ('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u702 u461 uat"')):  # list order moved
            r = self.scope(RUNNER_OLD.replace(old, new))
            self.assertTrue(r["shared"], new)
            self.assertEqual(r["shared_n"], 1, new)
        # A helper a few parts call counts for each of them (the real upart() has more than RUNNER_PARTS_MAX callers).
        r = self.scope(RUNNER_OLD.replace('local n="$1" fn="${2:-part_$1}"', 'local n="$1" fn="$2"'))
        self.assertEqual((r["parts"], r["shared"]), ({"u461", "u702"}, []))

    def test_a_function_nothing_calls_and_a_helper_many_parts_call_are_shared(self):
        self.assertTrue(self.scope(RUNNER_OLD.replace("install_app\n", 'orphan() {\n  log x\n}\ninstall_app\n',
                                                      1))["shared"], "only a name built at run time reaches it")
        many = "".join(f'part_u9{i:02d}() {{\n  common\n}}\nqa_runs u9{i:02d} && {{ upart u9{i:02d} part_u9{i:02d}; }}\n'
                       for i in range(13))
        old = RUNNER_OLD + 'common() {\n  log "c"\n}\n' + many
        import release_scope as rs
        self.assertGreater(13, rs.RUNNER_PARTS_MAX)
        self.assertTrue(self.scope(old.replace('log "c"', 'log "c2"'), old)["shared"])

    def test_comments_and_blank_lines_change_nothing(self):
        r = self.scope(RUNNER_OLD.replace("install_app\n", "# a note\n\ninstall_app\n", 1))
        self.assertEqual((r["parts"], r["shared"], r["comments"]), (set(), [], 1))

    def test_the_real_runner_reads(self):
        import flows_to_check as ftc
        import release_scope as rs
        text = (ftc.QA / "run-device-qa.sh").read_bytes().decode("utf-8")  # no newline translation (_lines)
        regions = rs.runner_regions(text)
        lines = rs._lines(text)
        self.assertEqual(len(regions), len(lines))
        self.assertEqual(len(lines), text.count("\n"))
        uparts = [i for i, l in enumerate(lines) if l.startswith("qa_runs u") and "{ upart " in l]
        self.assertGreater(len(uparts), 30)
        for i in uparts:
            self.assertEqual(regions[i][0], "part", lines[i])
            self.assertNotIn("uat", regions[i][1], lines[i])
        names = rs.runner_part_names(text)
        self.assertTrue({p.lower() for p in ftc.expected_order()} <= names)

    def test_lines_are_counted_as_git_counts_them(self):
        # Replay of 9a76c3528 (17 Dec 2026): a literal CR inside a line split it in two, so a changed line further
        # down was read one line off per CR and could land in the part before it.
        import difflib
        import release_scope as rs
        old = RUNNER_OLD.replace('log "u461 helper"', "x=$(echo a | tr -d '\r') y=$(echo b | tr -d '\r')")
        new = old.replace('log "u702"', 'log "u702 b"')
        patch = "\n".join(difflib.unified_diff(old.split("\n"), new.split("\n"), "a", "b", n=0, lineterm=""))
        self.assertEqual(rs.runner_scope(patch, old, new)["parts"], {"u702"})

    def test_decide_asks_only_for_the_parts_and_never_for_journeys_or_iphone(self):
        import release_scope as rs
        cfg, rep = rs.load_areas(), {"parts": [], "flows": {}, "broad": [], "unmapped": [], "ios": []}
        part_only = self.scope(RUNNER_OLD.replace('log "u702"', 'log "u702 b"'))
        d = rs.decide([rs.RUNNER], cfg, rep, {}, runner=part_only)
        self.assertEqual((d["whole"], d["parts"], d["journeys"], d["ios_whole"]), ([], ["u702"], [], []))
        self.assertEqual(d["runner"]["parts"], ["u702"])
        shared = self.scope(RUNNER_OLD.replace("adb install app.apk", "adb install -r app.apk"))
        d = rs.decide([rs.RUNNER], cfg, rep, {}, runner=shared)
        self.assertTrue(d["whole"] and rs.RUNNER in d["whole"][0])
        self.assertEqual((d["journeys"], d["ios_whole"]), ([], []))
        self.assertTrue(rs.decide([rs.RUNNER], cfg, rep, {})["whole"], "no runner scope: a whole run, as before")
        self.assertTrue(rs.decide(["apps/mobile/src/db/repos/sets.ts"], cfg, rep, {})["whole"], "still works")


class ReportJob(unittest.TestCase):
    """R-1069 D5 (owner, 17 Dec 2026: "why a whole run is needed when the newest whole run broke only in its final
    report step? ... let's ensure that's not happening"): a failed report job re-runs only the parts it names."""

    M = [{"shard": "8-x", "parts": "u750 u439", "only": "", "extra": ""},
         {"shard": "9-y", "parts": "u702 u461", "only": "", "extra": ""},
         {"shard": "10-z", "parts": "u344 u355", "only": "", "extra": ""}]
    GREEN = {"8-x": ("success", False), "9-y": ("success", False), "10-z": ("success", False)}
    RED = {"conclusion": "failure"}
    OK = "Z shard check: every shard finished green and ran every part of the whole run (120 parts) and its extras\n"
    # A real report job log (round 49954327954, report job 154086105022, 17 Dec 2026): its two check steps as the jobs
    # API gives them, with the script lines GitHub prints before each step's output (env lines left out).
    REAL = "\n".join([
        "2026-12-17T06:04:59.5824187Z ##[group]Run [ -f qa-labels/labels.json ] || exit 0",
        "2026-12-17T06:04:59.5824669Z \x1b[36;1m[ -f qa-labels/labels.json ] || exit 0\x1b[0m",
        "2026-12-17T06:04:59.5825242Z \x1b[36;1mn=$(python3 -c 'import json; print(json.load(open(\"qa-labels/labels.json\"))"
        ".get(\"resets\", 0))')\x1b[0m",
        "2026-12-17T06:04:59.5825823Z \x1b[36;1mecho \"start-state resets in this round: $n\"\x1b[0m",
        "2026-12-17T06:04:59.5826517Z \x1b[36;1m[ \"$n\" -le 2 ] || { echo \"::error::$n start-state resets in this round "
        "(more than 2): parts keep starting away from the home tabs\"; exit 1; }\x1b[0m",
        "2026-12-17T06:04:59.5859650Z shell: /usr/bin/bash -e {0}",
        "2026-12-17T06:04:59.5860505Z ##[endgroup]",
        "2026-12-17T06:04:59.6117172Z start-state resets in this round: 1",
        "2026-12-17T06:04:59.6177479Z ##[group]Run if [ -n \"\" ]; then",
        "2026-12-17T06:04:59.6177859Z \x1b[36;1mif [ -n \"\" ]; then\x1b[0m",
        "2026-12-17T06:04:59.6178288Z \x1b[36;1m  echo \"Partial run: one piece; its own job decides the result.\"\x1b[0m",
        "2026-12-17T06:04:59.6178744Z \x1b[36;1m  [ \"failure\" = \"success\" ]\x1b[0m",
        "2026-12-17T06:04:59.6179076Z \x1b[36;1melse\x1b[0m",
        "2026-12-17T06:04:59.6179509Z \x1b[36;1m  python3 scripts/ci/qa_shards.py check qa-out \"\" | tee qa-out/shard-check.txt"
        "\x1b[0m",
        "2026-12-17T06:04:59.6180032Z \x1b[36;1m  [ \"${PIPESTATUS[0]}\" -eq 0 ] || exit 1\x1b[0m",
        "2026-12-17T06:04:59.6180560Z \x1b[36;1m  [ \"failure\" = \"success\" ] || { echo \"::error::A shard failed (see its "
        "summary).\"; exit 1; }\x1b[0m",
        "2026-12-17T06:04:59.6181048Z \x1b[36;1mfi\x1b[0m",
        "2026-12-17T06:04:59.6209901Z shell: /usr/bin/bash -e {0}",
        "2026-12-17T06:04:59.6210753Z ##[endgroup]",
        "2026-12-17T06:04:59.6530404Z SHARD CHECK FAILED: shard 8-uat-e ended with a failure (parts=none extra=u482 u709 "
        "u344 u436 u858 u878 u203 u729 u705 upic status=1 stopped=fail-fast)",
        "2026-12-17T06:04:59.6577579Z ##[error]Process completed with exit code 1.", ""])

    def test_a_part_that_never_ran_reruns_only_that_part(self):
        log = "2026-12-17T01:00:00.1Z SHARD CHECK FAILED: parts never run: u702\n"
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), {"u702"})

    def test_resets_rerun_every_part_of_each_piece_that_had_one(self):
        log = ("Z start-state resets in this round: 3\n"
               "Z ##[error]3 start-state resets in this round (more than 2): parts keep starting away\n" + self.OK)
        logs = {pg.REPORT_LOG: log, "8-x": "Z [qa] START-STATE RESET 1: f did not begin on the home tabs\n",
                "9-y": "Z [qa] START-STATE RESET 1: g did not begin\nZ [qa] START-STATE RESET 2: h did not begin\n",
                "10-z": "Z [qa] PART U344 PASSED on its first try\n"}
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, logs), {"u750", "u439", "u702", "u461"})
        self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log.replace(self.OK, "")}),
                          "resets with no part check (an older round): only a whole round can tell")

    def test_a_red_piece_and_a_part_that_never_ran_in_a_green_piece(self):
        pieces = dict(self.GREEN, **{"8-x": ("failure", False)})
        logs = {"8-x": "Z [qa] PART U750 FAILED TWICE (x)\nZ [qa] PART U439 PASSED on its first try\n"
                       "Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n",
                pg.REPORT_LOG: "Z ##[error]A shard failed (see its summary).\n"
                               "Z SHARD CHECK FAILED: shard 8-x ended with a failure (status=1)\n"
                               "Z SHARD CHECK FAILED: parts never run: u461\n"}
        self.assertEqual(pg.round_red_parts(self.RED, pieces, self.M, logs), {"u750", "u461"})

    def test_a_green_piece_with_wrong_evidence_reruns_all_its_parts(self):
        log = "Z SHARD CHECK FAILED: shard 10-z has no shard-done.txt (it did not finish, or its evidence is missing)\n"
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), {"u344", "u355"})

    def test_a_red_piece_whose_parts_all_passed_reruns_all_its_parts(self):
        log = ("Z [qa] PART U439 PASSED on its first try\nZ [qa] PART U750 PASSED on its first try\n"
               "Z [qa] START-STATE RESETS FAILED: 3 resets on this emulator (more than 2)\n")
        self.assertEqual(pg.piece_red_parts(["u439", "u750"], "failure", False, log), {"u439", "u750"})

    def test_an_unknown_report_cause_needs_a_whole_round(self):
        for log in ("Z ##[error]Unable to download artifact(s): Artifact not found\n",
                    "Z SHARD CHECK FAILED: part u9 is in more than one shard\n"):
            self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), log)

    def test_the_printed_step_script_is_not_the_part_check(self):
        # Critic round 2, A2: GitHub prints each step's script in the job log, so "A shard failed (see its summary)"
        # is there whenever the step started; only the part check's own output says it ran.
        m = [{"shard": "8-uat-e", "parts": "none", "only": "", "extra": "u482 u709"},
             {"shard": "9-y", "parts": "u702 u461", "only": "", "extra": ""}]
        pieces = {"8-uat-e": ("failure", False), "9-y": ("success", False)}
        steps = {s: "success" for s in pg.EVIDENCE_STEPS}
        self.assertEqual(pg.report_red_parts(self.REAL, pieces, m, {pg.REPORT_STEPS: steps}), set(),
                         "the real check ran and named only the red piece (left to piece_red_parts)")
        script_only = "\n".join(l for l in self.REAL.splitlines() if "SHARD CHECK FAILED" not in l)
        self.assertIn("A shard failed (see its summary)", script_only)
        self.assertIsNone(pg.report_red_parts(script_only, pieces, m, {pg.REPORT_STEPS: steps}),
                          "the check printed nothing (Checkout failed, qa_shards.py crashed): a whole round")
        self.assertIsNone(pg.RESETS_RED.search(self.REAL), "the printed '$n start-state resets' is no count")

    def test_evidence_that_did_not_arrive_needs_a_whole_round(self):
        # Critic round 2, B2: after a failed download or gather the check names every shard and every part: no cause.
        steps = {s: "success" for s in pg.EVIDENCE_STEPS}
        one = "Z SHARD CHECK FAILED: parts never run: u702\n"
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: steps}),
                         {"u702"})
        for s in pg.EVIDENCE_STEPS:
            bad = dict(steps, **{s: "failure"})
            self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: bad}), s)
        self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: {}}),
                          "a renamed step: no proof the evidence arrived")
        gone = "".join(f"Z SHARD CHECK FAILED: shard {e['shard']} has no shard-done.txt (it did not finish, or its "
                       "evidence is missing)\n" for e in self.M) + "Z SHARD CHECK FAILED: parts never run: u344 u355\n"
        self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: gone, pg.REPORT_STEPS: steps}))
        # Critic round 3: the canary and affected pieces are no shards of the part check: never a shard-done line.
        m0 = [{"shard": "0-canary", "parts": "", "only": "u444 u401", "extra": ""},
              {"shard": "0-affected", "parts": "", "only": "u750", "extra": ""}] + self.M
        g0 = dict(self.GREEN, **{"0-canary": ("success", False), "0-affected": ("success", False)})
        self.assertIsNone(pg.round_red_parts(self.RED, g0, m0, {pg.REPORT_LOG: gone, pg.REPORT_STEPS: steps}))

    def test_the_report_job_has_the_steps_the_gate_reads(self):
        import flows_to_check as ftc
        wf = (ftc.QA.parents[2] / ".github" / "workflows" / "qa-device.yml").read_text(encoding="utf-8")
        rep = wf[wf.index("\n  report:"):]
        for s in pg.EVIDENCE_STEPS:
            self.assertIn(f"- name: {s}\n", rep)
        self.assertIn("- name: Every shard green, every part run\n        if: ${{ !cancelled() }}\n", rep, "C3")

    def test_an_upload_failure_after_the_checks_passed_needs_nothing(self):
        log = "Z start-state resets in this round: 1\n" + self.OK + "Z ##[error]Failed to upload the artifact\n"
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), set())

    def test_round_reader_reads_the_report_and_every_piece_on_resets(self):
        saved = {n: getattr(pg, n) for n in ("run_jobs", "job_log", "matrix_from_plan_log")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        jobs = [{"id": 1, "name": "plan", "conclusion": "success"}, {"id": 2, "name": "build", "conclusion": "success"},
                {"id": 3, "name": "device-qa (8-x)", "conclusion": "success"},
                {"id": 4, "name": "device-qa (9-y)", "conclusion": "success"},
                {"id": 5, "name": "report", "conclusion": "failure"}]
        texts = {1: "plan", 3: "[qa] START-STATE RESET 1: f\n", 4: "",
                 5: "##[error]3 start-state resets in this round (more than 2): x\n" + self.OK}
        read = []
        pg._ROUNDS.clear()
        self.addCleanup(pg._ROUNDS.clear)
        pg.run_jobs = lambda rid: jobs
        pg.matrix_from_plan_log = lambda log: self.M[:2]
        pg.job_log = lambda jid: read.append(jid) or texts[jid]
        _, _, logs = pg.round_reader({"id": 9, "conclusion": "failure"})
        self.assertEqual(sorted(k for k in logs), sorted([pg.REPORT_LOG, pg.REPORT_STEPS, "8-x", "9-y"]))
        texts[5] = "##[error]A shard failed (see its summary).\n"
        read.clear()
        pg._ROUNDS.clear()
        _, _, logs = pg.round_reader({"id": 9, "conclusion": "failure"})
        self.assertEqual((sorted(logs), sorted(read)), ([pg.REPORT_LOG, pg.REPORT_STEPS], [1, 5]),
                         "no resets: no green piece log")
        jobs[4]["conclusion"] = "success"
        pg._ROUNDS.clear()
        self.assertEqual(pg.round_reader({"id": 9, "conclusion": "success"})[2], {})
        # B5 (critic round 2): the wait's later passes read nothing again; a new attempt is read afresh.
        read.clear()
        pg.round_reader({"id": 9, "conclusion": "success"})
        self.assertEqual(read, [], "same run, same attempt: read once")
        pg.round_reader({"id": 9, "run_attempt": 2, "conclusion": "success"})
        self.assertEqual(read, [1], "'Re-run failed jobs' made attempt 2: read again")

    def test_a_failed_report_step_the_log_does_not_explain_needs_a_whole_round(self):
        # Critic round 3: the reset step can fail before it prints its count (a bad labels.json); the part check's
        # own green line then explains nothing.
        steps = {s: "success" for s in pg.EVIDENCE_STEPS + ("Why the round failed", pg.RESET_STEP) + pg.MAY_FAIL_STEPS}
        logs = {"8-x": "Z [qa] START-STATE RESET 1: f\n", "9-y": "", "10-z": ""}
        count = ("Z start-state resets in this round: 3\n"
                 "Z ##[error]3 start-state resets in this round (more than 2): parts keep starting away\n")
        reset_red = dict(steps, **{pg.RESET_STEP: "failure"})
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M,
                                            dict(logs, **{pg.REPORT_LOG: count + self.OK, pg.REPORT_STEPS: reset_red})),
                         {"u750", "u439"}, "the reset step failed with its count: its pieces again")
        self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M,
                                             dict(logs, **{pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: reset_red})),
                          "the reset step failed with no count line")
        for s in ("Why the round failed", "Set up job", "Complete job"):
            bad = dict(steps, **{s: "failure"})
            self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M,
                                                 {pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: bad}), s)
        for s in pg.MAY_FAIL_STEPS:
            ok = dict(steps, **{s: "failure"})
            self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M,
                                                {pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: ok}), set(), s)

    def test_a_report_job_that_did_not_fail_or_pass_needs_a_whole_round(self):
        # Critic round 3: a report job that timed out, was cancelled or is missing never ran its part check, so a
        # red piece alone does not say which parts never ran.
        saved = {n: getattr(pg, n) for n in ("run_jobs", "job_log", "matrix_from_plan_log")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        self.addCleanup(pg._ROUNDS.clear)
        pg.matrix_from_plan_log = lambda log: self.M
        red8 = ("Z [qa] PART U750 FAILED TWICE (x)\nZ [qa] PART U439 PASSED on its first try\n"
                "Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n")
        pg.job_log = lambda jid: {1: "plan", 3: red8}.get(jid, "")
        pieces = dict(self.GREEN, **{"8-x": ("failure", False)})
        for i, rep in enumerate(({"conclusion": "timed_out"}, {"conclusion": "cancelled"}, None)):
            jobs = [{"id": 1, "name": "plan", "conclusion": "success"},
                    {"id": 3, "name": "device-qa (8-x)", "conclusion": "failure"}]
            if rep is not None:
                jobs.append(dict(rep, id=5, name="report", steps=[{"name": "Checkout", "conclusion": "success"}]))
            pg.run_jobs = lambda rid, jobs=jobs: jobs
            _, matrix, logs = pg.round_reader({"id": 20 + i, "conclusion": "failure"})
            self.assertEqual(logs[pg.REPORT_LOG], "", rep)
            self.assertIsNone(pg.round_red_parts({"conclusion": "failure"}, pieces, matrix, logs), rep)
        pg.run_jobs = lambda rid: [{"id": 1, "name": "plan", "conclusion": "success"},
                                   {"id": 3, "name": "device-qa (8-x)", "conclusion": "failure"},
                                   {"id": 5, "name": "report", "conclusion": "success"}]
        _, matrix, logs = pg.round_reader({"id": 30, "conclusion": "failure"})
        self.assertNotIn(pg.REPORT_LOG, logs, "a green report job: the pieces alone")
        self.assertEqual(pg.round_red_parts({"conclusion": "failure"}, pieces, matrix, logs), {"u750"})
```

### c4_test_edit.py (applies every test_phone_gate.py edit)

```python
"""C4 (R-1069) proof helper: apply the planned test_phone_gate.py edits to a copy. Usage: c4_test_edit.py <src> <dst>."""
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
src, dst = Path(sys.argv[1]), Path(sys.argv[2])
t = src.read_text(encoding="utf-8")


def sub1(old, new):
    global t
    n = t.count(old)
    assert n == 1, (n, old[:80])
    t = t.replace(old, new)


def block_end(lines, i, indent):
    j = i + 1
    while j < len(lines) and (lines[j].strip() == "" or len(lines[j]) - len(lines[j].lstrip()) > indent):
        j += 1
    return j


def remove_class(name):
    global t
    lines = t.split("\n")
    i = [k for k, ln in enumerate(lines) if ln.startswith(f"class {name}(")]
    assert len(i) == 1, name
    del lines[i[0]:block_end(lines, i[0], 0)]
    t = re.sub(r"\n{4,}", "\n\n\n", "\n".join(lines))


def remove_test(name):
    global t
    lines = t.split("\n")
    i = [k for k, ln in enumerate(lines) if ln.startswith(f"    def {name}(")]
    assert len(i) == 1, name
    j = block_end(lines, i[0], 4)
    while j > i[0] and lines[j - 1].strip() == "":
        j -= 1
    del lines[i[0]:j + 1 if j < len(lines) and lines[j].strip() == "" else j]
    t = "\n".join(lines)


# 1. T13Pure keeps its tests of the helpers R-1069 reads with; the T-13-only tests go with T-13.
sub1("class T13Pure(unittest.TestCase):", "class RoundLogs(unittest.TestCase):")
for n in ("test_a_deleted_flow_counts_as_reached_but_a_kept_one_does_not", "test_a_deleted_flow_not_on_record_explains_nothing",
          "test_only_the_removal_list_puts_a_deletion_on_record", "test_a_red_piece_reruns_only_the_failed_part_and_after",
          "test_the_real_run_is_red_only_in_pieces_1_2_3", "test_a_failed_build_or_a_missing_piece_is_not_eligible",
          "test_failures_must_be_on_changed_flows", "test_each_red_piece_needs_one_partial_with_all_its_parts",
          # NightlyPath: nightly_base and need_from_reds are gone (round_pieces / red_round_parts, RoundParts below).
          "test_base_is_the_newest_plain_green_ancestor_and_reds_after_it_are_listed", "test_a_rerun_green_is_never_plain_green",
          "test_cancelled_running_and_non_ancestor_runs_say_nothing",
          "test_red_fixme_flow_outside_protected_areas_is_reported_not_required",
          "test_a_red_flow_no_part_runs_can_never_be_covered", "test_large_text_parts_are_never_asked_for",
          # NightlyLane: the red-after-base cases become the newest-round cases below.
          "test_a_red_nightly_after_the_base_blocks_until_its_flows_rerun_green",
          "test_an_unreadable_red_nightly_blocks_naming_the_run"):
    remove_test(n)
remove_class("T13Gate")

# 2. NightlyLane fakes the new readers too.
sub1('''        saved = {n: getattr(pg, n) for n in ("lane_runs", "is_ancestor", "release_scope_of", "green_partials",
                                             "failed_partials", "run_red_flows", "say", "green_runs",
                                             "paperwork_heads")}''',
     '''        saved = {n: getattr(pg, n) for n in ("lane_runs", "is_ancestor", "release_scope_of", "green_partials",
                                             "failed_partials", "run_red_flows", "say", "green_runs",
                                             "paperwork_heads", "proved_parts", "round_reader", "run_jobs")}''')
sub1('''        pg.paperwork_heads = lambda sha: [sha]
        pg.say = lambda m: None
        pg.NIGHT_BLOCK.clear()''',
     '''        pg.paperwork_heads = lambda sha: [sha]
        pg.say = lambda m: None
        # R-1069: a partial proves the parts its name lists (and the chain parts the runner runs first); the newest
        # round is the real 0.81.0 round (piece 3 red, pieces 1 and 2 cancelled) with self.logs as its red pieces' logs.
        pg.proved_parts = lambda run: (pg.ran_parts(pg.partial_parts(run.get("display_title")), ""), set())
        self.logs = {}
        pg.round_reader = lambda run: (REAL_JOBS, pg.matrix_from_plan_log(REAL_MATRIX_LINE), self.logs)
        pg.run_jobs = lambda rid: []
        pg.UNREAD.clear()
        pg.NIGHT_BLOCK.clear()''')

lane_tests = '''
    def asked(self):
        return [r for r in pg.REPORT["partial"]["default"].split(";") if r]

    def test_a_red_round_needs_its_red_and_cancelled_pieces_again(self):
        import release_scope as rs
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure"), self.green(1)]
        self.logs = {"3-uat-a": REAL_FAILED_LOG}  # older than R-1069: no green end line, so all of piece 3 again
        ok, _ = pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertFalse(ok)
        self.assertTrue(any("round 2 on main is red" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        runs = self.asked()
        self.assertLessEqual(len(runs), 3)
        self.assertEqual({p for r in runs for p in r.split(",")},
                         (set(SHARD1.split()) | set(SHARD2.split()) | set(SHARD3.split()) | {"ulook"}) - rs.RETIRED_PARTS)
        self.assertNotIn("w", {p for r in runs for p in r.split(",")}, "piece 4 passed: it counts from the round")
        # Negative: the same partial runs on the release commit, green, clear it.
        pg.NIGHT_BLOCK.clear()
        self.green_partials = [{"id": 50 + i, "display_title": partial(r, "default")} for i, r in enumerate(runs)]
        self.assertTrue(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(pg.NIGHT_BLOCK, [])

    def test_only_the_red_part_of_a_failed_piece_runs_again(self):
        matrix = [{"shard": "0-canary", "parts": "", "only": "u444 u401", "extra": ""},
                  {"shard": "9-uat-f", "parts": "", "only": "", "extra": "u750 u702 u439"}]
        jobs = [{"name": "plan", "conclusion": "success"}, {"name": "build", "conclusion": "success"},
                {"name": "device-qa (0-canary)", "conclusion": "success"},
                {"name": "device-qa (9-uat-f)", "conclusion": "failure"}]
        log = ("[qa] PART U750 FAILED TWICE (the first try is kept in try1/)\\n[qa] PART U702 PASSED on its first try\\n"
               "[qa] FLAKY U439: failed on the first try, passed when the whole part ran again\\n"
               "[qa] status outside the u-parts: 0 (red u-parts: u750)\\n")
        pg.round_reader = lambda run: (jobs, matrix, {"9-uat-f": log})
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure")]
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(sorted(self.asked()), ["u750", "ulook"])

    def test_a_round_red_only_in_its_report_job_needs_a_whole_round(self):
        jobs = [dict(j, conclusion="success") if j["name"].startswith("device-qa") else j for j in REAL_JOBS]
        pg.round_reader = lambda run: (jobs, pg.matrix_from_plan_log(REAL_MATRIX_LINE), {})
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure")]
        ok, why = pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertFalse(ok)
        self.assertIn("whole round", why)
        self.assertEqual(pg.REPORT["partial"]["default"], "")
        self.assertTrue(any("red outside its pieces" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)

    def test_a_cancelled_newer_round_asks_for_the_canary_again(self):
        self.lanes["default"] = [dict(self.green(3, "C"), conclusion="cancelled"), self.green(1)]
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(sorted(p for r in self.asked() for p in r.split(",")), ["u401", "u444", "ulook"])
        self.assertTrue(any("cancelled" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)

    def test_an_unreadable_newest_round_blocks_naming_it_and_starts_nothing(self):
        self.lanes["default"] = [dict(self.green(7, "C"), conclusion="failure"), self.green(1)]

        def broken(run):
            raise OSError("api down")

        pg.round_reader = broken
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertTrue(any("round 7" in b and "could not be read" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        self.assertEqual(pg.UNREAD, ["default"], "critic 9: the report says re-check, not a whole round")

    def test_journeys_lane_takes_the_newest_finished_run(self):
        self.lanes["journeys"] = [dict(self.green(2, "C"), conclusion="failure"), self.green(1)]
        self.assertFalse(pg.nightly_lane("D", "journeys", {}, self.cfg)[0])
        self.assertTrue(any("journeys: run 2" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        pg.green_runs = lambda sha, kind: [{"id": 9}] if kind == "journeys" else []
        self.assertTrue(pg.nightly_lane("D", "journeys", {}, self.cfg)[0])

    def fake_gate(self):
        names = ("ci_runs", "owner_recheck", "nightly_path", "summary", "running_runs", "ci_ok", "PHONE_POLL_SECONDS")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        self.addCleanup(lambda: [x.clear() for x in (pg.NIGHT_LANES, pg.NIGHT_BLOCK, pg.FIXME_BLOCK)])
        pg.ci_runs = lambda sha: [{"id": 1}]
        pg.owner_recheck = lambda sha: None
        pg.summary = lambda ok, headline: None
        pg.ci_ok = lambda sha: True
        pg.PHONE_POLL_SECONDS = 0

    def test_a_blocked_round_names_its_lanes_for_the_release_helper(self):
        self.fake_gate()

        def path(sha):
            pg.NIGHT_LANES[:] = ["default", "journeys"]
            pg.NIGHT_BLOCK[:] = ["default: red"]
            pg.FIXME_BLOCK[:] = ["fix-me: u750 listed 8 days"]
            return False

        pg.nightly_path = path
        self.assertEqual(pg.gate("B"), 1)
        self.assertEqual(pg.REPORT["missing"], ["default", "journeys", "fix-me list"])

    def test_the_release_waits_for_the_red_parts_partial_runs(self):
        self.fake_gate()
        calls = []

        def path(sha):
            calls.append(sha)
            pg.NIGHT_LANES[:] = [] if len(calls) == 3 else ["default"]
            pg.NIGHT_BLOCK[:] = [] if len(calls) == 3 else ["default: round 2 on main is red in parts u750"]
            return len(calls) == 3

        pg.nightly_path = path
        pg.running_runs = lambda sha, lane: [{"id": 7, "status": "in_progress"}] if lane == "default" else []
        self.assertEqual(pg.gate("B"), 0, "critic 7: it waits, as R-898 waits for whole runs")
        self.assertEqual(len(calls), 3)
        # Negative: nothing running = no wait, the gate blocks at once.
        calls.clear()
        pg.running_runs = lambda sha, lane: []
        self.assertEqual(pg.gate("B"), 1)
        self.assertEqual(len(calls), 1)
'''
sub1('''    def test_a_touched_fixme_flow_must_still_run(self):''', lane_tests.lstrip("\n") + '''
    def test_a_touched_fixme_flow_must_still_run(self):''')

# 3. The new classes go before G5Review.
sub1("class G5Review(unittest.TestCase):", (HERE / "new_tests.py").read_text(encoding="utf-8") + "class G5Review(unittest.TestCase):")
for gone in ("t13_", "nightly_base", "need_from_reds", "removed_flows", "removal_record", "failed_whole_runs"):
    assert gone not in t, gone
dst.write_text(t, encoding="utf-8", newline="\n")
print("test_phone_gate.py edited:", len(src.read_text(encoding="utf-8").splitlines()), "->", len(t.splitlines()), "lines")
```

### c4_rp_edit.py (release_preflight.py, test_release_speed.py, qa-device.yml, test_qa_shards.py, qa_dispatch.py, qa-autostart.yml, qa_shards.py, run-device-qa.sh: python c4_rp_edit.py <worktree>)

```python
"""C4 (R-1069) proof helper: release_preflight.py and its test, plus qa-device.yml. Usage: c4_rp_edit.py <repo root>."""
import sys
from pathlib import Path

root = Path(sys.argv[1])


def edit(rel, pairs):
    p = root / rel
    t = p.read_bytes().decode("utf-8").replace("\r\n", "\n")  # a lone CR in the runner stays a CR (runner_scope)
    for old, new in pairs:
        assert t.count(old) == 1, (rel, t.count(old), old[:70])
        t = t.replace(old, new)
    p.write_text(t, encoding="utf-8", newline="\n")
    print("edited", rel)


edit("scripts/ci/release_preflight.py", [
    ('''def dispatch_plan(report: dict) -> list[tuple]:
    """R-898. PURE. What to start for a phone-gate report: ("ci",), ("qa", only, profile), ("journeys",)."""
    out = []
    if report.get("ci") == "none":
        out.append(("ci",))
    for kind in report.get("missing") or []:
        if kind == "journeys":
            out.append(("journeys",))
        else:
            out.append(("qa", (report.get("partial") or {}).get(kind, ""), kind))
    return out''',
     '''PHONE_KINDS = ("default", "owner")


def partial_runs(report: dict, kind: str) -> list[str]:
    """PURE. R-1069: the partial runs one phone needs ("only1;only2": up to 3, side by side); [] = one whole run."""
    return [x for x in str((report.get("partial") or {}).get(kind) or "").split(";") if x]


def dispatch_plan(report: dict) -> list[tuple]:
    """R-898, R-1069. PURE. What to start for a phone-gate report: ("ci",), ("qa", only, profile) once per partial
    run (or once with only "" for a whole run), ("journeys",). Other kinds (the fix-me list, the owner recheck) need a
    fix, not a run: nothing starts for them."""
    out = []
    if report.get("ci") == "none":
        out.append(("ci",))
    for kind in report.get("missing") or []:
        if kind == "journeys":
            out.append(("journeys",))
        elif kind in PHONE_KINDS:
            out += [("qa", only, kind) for only in partial_runs(report, kind)] or [("qa", "", kind)]
    return out'''),
    ('''        else:
            parts = (report.get("partial") or {}).get(kind)
            out.append(f"phone run, profile {kind}: " + (f"a green partial run with only={parts}" if parts else
                                                          "a green whole run on API 34 covering this commit"))
    return out''',
     '''        elif kind in PHONE_KINDS:
            runs = partial_runs(report, kind)
            out += ([f"phone run, profile {kind}: a green partial run with only={only}" for only in runs] or
                    [f"phone run, profile {kind}: a green whole run on API 34 covering this commit"])
        else:
            out.append(f"{kind}: needs a fix first (the release check's summary says what)")
    return out'''),
])

edit("scripts/ci/test_release_speed.py", [
    ('''    def test_missing_lines_say_exactly_what(self):''',
     '''    def test_several_partial_runs_start_side_by_side(self):
        # R-1069: the gate asks for up to 3 partial runs per phone ("only1;only2"); a fix-me blocker starts nothing.
        rep = {"ci": "pass", "missing": ["default", "owner", "fix-me list"], "partial": {"default": "c,j;u750", "owner": ""}}
        self.assertEqual(rp.dispatch_plan(rep), [("qa", "c,j", "default"), ("qa", "u750", "default"), ("qa", "", "owner")])
        self.assertEqual(rp.missing_lines(rep), [
            "phone run, profile default: a green partial run with only=c,j",
            "phone run, profile default: a green partial run with only=u750",
            "phone run, profile owner: a green whole run on API 34 covering this commit",
            "fix-me list: needs a fix first (the release check's summary says what)"])

    def test_missing_lines_say_exactly_what(self):'''),
])

edit(".github/workflows/qa-device.yml", [
    ('''# Fail fast (R-884, 4 Dec 2026): a red canary cancels the whole round; a red part anywhere else stops only
# its own piece (the emulator stops before its next part, QA_FAILFAST) and the other shards run on.''',
     '''# Fail fast (R-884, 4 Dec 2026): a red canary cancels the whole round. R-1069 (17 Dec 2026, F406 part 4): a red
# part anywhere else no longer stops its piece (QA_FAILFAST is not set): every part runs to its end, so the release
# gate re-runs only the red parts (phone_gate.py), not every part after them. A red piece now runs to its end
# instead of stopping early, so a red round can take as long as a green one (its longest piece, about 130 min).'''),
    ('''      # now only a red canary does (its last step below); a red part stops only its own piece (QA_FAILFAST), so
      # the green shards keep their evidence and a test-only fix reruns just the red pieces (R-885). Last night''',
     '''      # now only a red canary does (its last step below); a red part stops nothing (R-1069: every part runs), so
      # the green shards keep their evidence and a test-only fix reruns just the red parts. Last night'''),
    ('''          script: QA_FAILFAST="${{ (inputs.only == '' || inputs.only == null) && '1' || '' }}" QA_ONLY=''',
     '''          script: QA_ONLY='''),
    ('''      # so the rest would fail too). A red part in any other piece stops only that piece (QA_FAILFAST); the
      # other shards run on, so a test-only fix reruns just the red pieces (R-885). A canary that is red only''',
     '''      # so the rest would fail too). A red part in any other piece stops nothing (R-1069); the other shards
      # run on, so a test-only fix reruns just the red parts. A canary that is red only'''),
])

edit("scripts/ci/test_qa_shards.py", [
    ('''        self.assertIn("QA_FAILFAST=", wf)''',
     '''        # R-1069 (17 Dec 2026): every part of a whole round runs to its end; the gate re-runs only the red parts.
        self.assertNotIn("QA_FAILFAST=", wf)'''),
])
edit("scripts/ci/qa_dispatch.py", [
    ("the release gate accepts that (R-375, T-13). ", "the release gate accepts that (R-375, R-1069). "),
])
edit(".github/workflows/qa-autostart.yml", [
    ("the gate's own tests (T-13 on the real 0.81.0 run)", "the gate's own tests (R-1069 on the real 0.81.0 round)"),
])
edit("scripts/ci/qa_shards.py", [
    ("(R-884: only the canary; another red piece stops only itself)",
     "(R-884: only the canary; R-1069: a red part elsewhere stops nothing)"),
])
edit("scripts/ci/test_qa_shards.py", [
    ("        # R-884: only a red canary stops the round; a red part elsewhere stops only its own piece.",
     "        # R-884, R-1069: only a red canary stops the round; a red part elsewhere stops nothing."),
])
# Self-review 16: a u-part that passes prints its own green end line, so the gate never reads "no red line" (a crash
# halfway, a NO_RETRY part, QA_RETRY=0) as a pass. Critic round 2 (17 Dec 2026): A1, a red u-part keeps the run's own
# status as it was and the run's end says whether anything outside the u-parts failed; A3, a part function the runner
# cannot find (exit 127) is red; the NO_RETRY parts end with a line of their own too. Critic round 3: a command or
# function the shell cannot find ANYWHERE (a part function called straight, such as part_uat_core, or a helper inside
# a u-part) leaves a line, and the run's end turns red on it.
edit("apps/mobile/qa/run-device-qa.sh", [
    ('''log() {
  case "$*" in "part "*" start"*|"gate part "*" begins"*) qa_failfast ;; esac
  echo "[qa] $*" | tee -a "$OUT/timeline.txt"
}
''', '''log() {
  case "$*" in "part "*" start"*|"gate part "*" begins"*) qa_failfast ;; esac
  echo "[qa] $*" | tee -a "$OUT/timeline.txt"
}
# R-1069 (critic round 3): bash runs this when it cannot find a command or function (a part or helper function moved
# below its call, renamed or deleted). It runs in a subshell, so it cannot set status: it leaves a line in
# not-found.txt, and the run's end turns red on it (the last lines of this file).
rm -f "$OUT/not-found.txt"
command_not_found_handle() {
  echo "[qa] COMMAND NOT FOUND: $1" | tee -a "$OUT/timeline.txt" >&2
  echo "$1" >> "$OUT/not-found.txt"
  return 127
}
'''),
    ('''qa_failfast() {
  [ "${QA_FAILFAST:-}" = 1 ] && [ "${status:-0}" != 0 ] || return 0
  # R-884 (T-03): inside a u-part that may still run again whole (upart below), fail fast waits for its end.
  [ -z "${UPART:-}" ] || return 0''',
     '''qa_failfast() {
  [ "${QA_FAILFAST:-}" = 1 ] || return 0
  # R-884 (T-03): inside a u-part that may still run again whole (upart below), fail fast waits for its end.
  [ -z "${UPART:-}" ] || return 0
  # R-1069: a red u-part keeps status as it was and goes on UPART_REDS (upart below)
  [ -z "${UPART_REDS:-}" ] || status=1
  [ "${status:-0}" != 0 ] || return 0'''),
    ('''upart() {  # $1 = u-part name, $2 = its function''',
     '''UPART_REDS=""  # R-1069: the u-parts that ended red (upart); the run ends red when any did (its last lines)
upart() {  # $1 = u-part name, $2 = its function'''),
    ('''  local n="$1" fn="${2:-part_$1}" up prev first f w0
''', '''  local n="$1" fn="${2:-part_$1}" up prev first f w0 rc
'''),
    ('''  case " $NO_RETRY " in *" $n "*) "$fn"; return ;; esac
''', '''  # R-1069: a NO_RETRY part runs once, with its own status like any u-part, and ends with a line of its own
  case " $NO_RETRY " in *" $n "*)
    prev=$status; status=0
    "$fn"; rc=$?
    [ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not found (exit 127)"; }
    if [ "$status" = 0 ]; then log "PART $up PASSED on its first try (it never runs twice)"; status=$prev; return 0; fi
    log "NO RETRY $up: red on its only try (this part never runs twice)"
    UPART_REDS="$UPART_REDS $n"; status=$prev; return 1 ;;
  esac
'''),
    ('''  "$fn"
  if [ "$status" = 0 ]; then UPART=""; status=$prev; return 0; fi''',
     '''  "$fn"; rc=$?
  # R-1069 (critic round 2, A3): a part function the runner cannot find (moved below its call, renamed) is red
  [ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not found (exit 127)"; }
  # R-1069: the release gate counts a u-part of a red piece only from this green end line (or FLAKY below)
  if [ "$status" = 0 ]; then log "PART $up PASSED on its first try"; UPART=""; status=$prev; return 0; fi'''),
    ('''    UPART=""; status=1; return 1
  fi''', '''    UPART=""; UPART_REDS="$UPART_REDS $n"; status=$prev; return 1
  fi'''),
    ('''  "$fn"
  UPART=""
''', '''  "$fn"; rc=$?
  [ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not found (exit 127)"; }
  UPART=""
'''),
    ('''  log "PART $up FAILED TWICE (the first try is kept in try1/)"
  status=1
  return 1''', '''  log "PART $up FAILED TWICE (the first try is kept in try1/)"
  # R-1069 (critic round 2, A1): status stays what it was outside the u-parts; the run ends red through UPART_REDS
  UPART_REDS="$UPART_REDS $n"; status=$prev
  return 1'''),
    ('''log "done, status $status"
''', '''# R-1069 (critic round 2, A1): a red u-part left status as it was (upart), so this line says whether anything OUTSIDE
# the u-parts failed (start-up, an old part, a fixture, the crash scan above): the release gate counts a green u-part
# end line of a red piece only when it says 0. Then the run ends red when any u-part was red. Critic round 3: a
# command the shell could not find anywhere in the run counts as outside the u-parts (every part of the piece again).
if [ -s "$OUT/not-found.txt" ]; then
  status=1; log "COMMAND NOT FOUND in this run: $(sort -u "$OUT/not-found.txt" | tr '\\n' ' ')"
fi
log "status outside the u-parts: $status (red u-parts:${UPART_REDS:- none})"
[ -z "${UPART_REDS:-}" ] || status=1
log "done, status $status"
'''),
])
```

### runner_scope.py (D15: inserted into release_scope.py by c4_rs_edit.py)

```python
# ------------------------------------------------------------------ R-1069 D15: a runner edit re-runs only its parts
# Owner, 17 Dec 2026: "if it keeps changing the test runner ... we are back into the full runs again and again. So
# let's ensure that's not happening." apps/mobile/qa/run-device-qa.sh changed 31 times from 10 to 17 Dec 2026, mostly
# to add or change one test part. Only qa-device.yml runs it (the journeys run run-journeys.sh, the iPhone ios.yml),
# so a runner edit never asks for a journeys or iPhone run. Each changed line of the base..head diff is placed in the
# runner it belongs to (the base runner for a removed line, the head runner for an added line), read together with
# the file the runner sources (uat-wp4b.sh), the same way flows_to_check.part_map reads them:
#   - a blank or comment line changes nothing;
#   - a line inside a function or a part block that only calls one part (`part_u344`, `upart u1023 part_u1023`
#     inside the uat chain) is that part's;
#   - a line of a top-level `if qa_runs X` block (to its `fi`) or a top-level line that starts `qa_runs X ` belongs
#     to the parts that line runs ("! qa_runs uat" excludes uat);
#   - a line of function part_<p>() is part <p>'s; a line of any other function belongs to every part whose code
#     calls that function (followed through the functions that call it); a function nothing calls by name is shared
#     (only a name built at run time could reach it);
#   - a line of a part list (OLD_PARTS, UAT_PARTS, GATE_PARTS, ALONE_PARTS) that only ADDS names, the old names
#     still there in the same order, belongs to the added parts (a new test part);
#   - every other line is shared: start-up, install, waits, start-state reset, a part list that lost or moved a
#     name, a top-level line outside every part, a function more than RUNNER_PARTS_MAX parts call. Shared = the
#     whole round, naming the shared lines;
#   - a part's START line (`if qa_runs X`, a top-level `qa_runs X ...` line) that is removed or changed is shared: a
#     deleted block or a new condition can stop the part from running while every run stays green, and only a whole
#     round's own part check shows it (A3, critic round 2); an ADDED start line of parts the base runner did not have
#     is those new parts' own;
#   - "uat" (the opt-in chain: uatc and then every u-part, hours) is never asked for: part_uat, part_uat_core and
#     the helpers only they call are "uatc", the chain itself, as a whole round runs it (B1, critic round 2);
#   - a runner diff or text that git did not give (an error) is shared (B4, critic round 2);
#   - lines are counted as git counts them, at "\n" only: the runner has a literal carriage return inside
#     `tr -d '<CR>'` on 5 lines, and Python's line splitting or git's output read as text split there too, which put
#     every later changed line one line off per CR (replay of 9a76c3528, 17 Dec 2026: u458 named, never touched).
# Only run-device-qa.sh is read this way: an edit of the file it sources (uat-wp4b.sh, apps/mobile/qa/*.sh in
# release_areas.json) still asks for a whole round, a journeys run and an iPhone run, as before (C1, critic round 2).
RUNNER = "apps/mobile/qa/run-device-qa.sh"
RUNNER_SOURCED = "apps/mobile/qa/uat-wp4b.sh"  # sourced by the runner (". "$QA_DIR/uat-wp4b.sh"): one program
RUNNER_PARTS_MAX = 12  # a function more parts than this call is shared code (upart, adb, the feel_ helpers)
PART_LISTS = ("OLD_PARTS", "UAT_PARTS", "GATE_PARTS", "ALONE_PARTS")
HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")
FUNC_START = re.compile(r"^(\w+)\(\)\s*\{(.*)$")
RUNS_NAME = re.compile(r"(?<!! )\bqa_runs (\w+)")  # the parts a line runs; "! qa_runs uat" excludes uat
LIST_LINE = re.compile(r'^(%s)="([^"]*)"' % "|".join(PART_LISTS), re.M)
START_LINE = re.compile(r"^(?:if )?qa_runs \w+")  # a part's start line (A3)
CALL_LINE = re.compile(r"^\s*(?:upart\s+(\w+)(?:\s+part_\w+)?|part_(\w+))\s*(?:\|\|\s*true)?\s*;?\s*$")
WORD = re.compile(r"[A-Za-z_]\w*")


def git_raw(*args):
    """git's output as git wrote it (no newline translation, see _lines); "" when git fails (B4: then shared)."""
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True)
    return r.stdout.decode("utf-8", errors="replace") if r.returncode == 0 else ""


def _lines(text):
    """PURE. The lines as git numbers them: split at "\n" only (a lone CR is not a line break for git)."""
    out = (text or "").split("\n")
    if out and out[-1] == "":
        out.pop()
    return out


def _one(p):
    """B1: the uat chain is asked for as "uatc" (the chain itself), never as "uat" (the chain and every u-part)."""
    return "uatc" if p == "uat" else p


def runner_regions(text):
    """PURE. One entry per line (index 0 = line 1): ("part", (p, ...)) | ("list", name) | ("free", None) |
    ("fn", name). A function runs from `name() {` at the line start to the next `}` at the line start; a top-level
    `if qa_runs X` block runs to the next `fi` at the line start (flows_to_check.part_map reads them the same way)."""
    out, fn, part = [], None, None
    for ln in _lines(text):
        if fn is not None:
            out.append(("fn", fn))
            if re.match(r"^\}", ln):
                fn = None
            continue
        m = FUNC_START.match(ln)
        if m:
            out.append(("fn", m.group(1)))
            if not m.group(2).rstrip().endswith("}"):
                fn = m.group(1)
            continue
        if part is not None:
            out.append(("part", part))
            if re.match(r"^fi\b", ln):
                part = None
            continue
        if re.match(r"^if qa_runs \w+", ln):
            part = tuple(RUNS_NAME.findall(ln))
            out.append(("part", part))
            if re.search(r";\s*fi\s*$", ln):
                part = None
            continue
        if re.match(r"^qa_runs \w+ ", ln):
            out.append(("part", tuple(RUNS_NAME.findall(ln))))
            continue
        m = LIST_LINE.match(ln)
        out.append(("list", m.group(1)) if m else ("free", None))
    return out


def runner_part_names(text):
    """PURE. Every part name the runner knows: its part lists and every `upart <name>` call (lower case)."""
    names = set()
    for m in LIST_LINE.finditer(text or ""):
        names |= set(m.group(2).split())
    names |= set(re.findall(r"\bupart (\w+)", text or ""))
    return {n.lower() for n in names}


def _list_of(text, name):
    m = re.search(r'^%s="([^"]*)"' % name, text or "", re.M)
    return m.group(1).split() if m else []


def _added_only(old, new):
    """PURE. The names `new` adds when it keeps every name of `old` in the same order, else None."""
    it = iter(new)
    if not all(any(n == o for n in it) for o in old):
        return None
    return [n for n in new if n not in old]


class _RunnerSide:
    """The runner (and the file it sources) at one commit: its lines, regions and who calls each function."""

    def __init__(self, text, sourced):
        self.lines = _lines(text) + _lines(sourced)
        self.regions = runner_regions(text) + runner_regions(sourced)
        self.names = runner_part_names((text or "") + "\n" + (sourced or ""))
        funcs = {w for k, w in self.regions if k == "fn"}
        self.sites, self.memo = {}, {}
        for i, ln in enumerate(self.lines):
            if ln.lstrip().startswith("#"):
                continue
            k, w = self.regions[i]
            for word in set(WORD.findall(ln)):
                if word in funcs and not (k == "fn" and w == word):
                    self.sites.setdefault(word, []).append(i)

    def call_part(self, line):
        m = CALL_LINE.match(line)
        q = (m.group(1) or m.group(2)).lower() if m else None
        return q if q in self.names else None

    def fn_parts(self, f, path=()):
        """The parts whose code reaches function f, or None when shared code reaches it (or nothing names it)."""
        if f.startswith("part_") and f[5:].lower() in self.names:
            return {_one(f[5:].lower())}
        if f in self.memo:
            return self.memo[f]
        if f in path or not self.sites.get(f):
            return None
        out = set()
        for i in self.sites[f]:
            k, w = self.regions[i]
            q = self.call_part(self.lines[i]) if k in ("fn", "part") else None
            if q:
                out.add(_one(q))
            elif k == "part":
                out |= {_one(p.lower()) for p in w}
            elif k == "fn":
                r = self.fn_parts(w, path + (f,))
                if r is None:
                    out = None
                    break
                out |= r
            else:
                out = None
                break
        if out is not None and len(out) > RUNNER_PARTS_MAX:
            out = None
        self.memo[f] = out
        return out


def runner_scope(patch, old_text, new_text, old_sourced="", new_sourced=""):
    """PURE. {"parts": set, "shared": [why], "part_only": n, "shared_n": n, "comments": n} for the -U0 diff of the
    runner between two commits (`patch`), the runner's text at each end and the sourced file's text at each end.
    A changed place (a diff hunk) is shared when one changed line in it is shared; part-only when its changed lines
    belong to named parts; comments when every changed line is blank or a comment."""
    old, new = _RunnerSide(old_text, old_sourced), _RunnerSide(new_text, new_sourced)
    n_old, n_new = len(_lines(old_text)), len(_lines(new_text))
    out = {"parts": set(), "shared": [], "part_only": 0, "shared_n": 0, "comments": 0}
    lists_done = set()
    born = new.names - old.names  # parts the base runner did not have

    def owner(side, n, i):
        """('skip', None) | ('parts', [p]) | ('shared', why) for runner line i (0-based) of one side."""
        if i >= n:
            return "shared", f"line {i + 1}: past the end of the runner"
        text = side.lines[i]
        if not text.strip() or text.lstrip().startswith("#"):
            return "skip", None
        kind, what = side.regions[i]
        if kind == "part" and START_LINE.match(text):
            names = {p.lower() for p in what}
            if side is old or not names or not names <= born:
                return "shared", f"line {i + 1}: a part's start line ({text.strip()[:60]}): only a whole round shows " \
                                 "that part still runs"
            return "parts", sorted(names)
        q = side.call_part(text) if kind in ("fn", "part") else None
        if q:
            return "parts", [_one(q)]
        if kind == "part":
            return "parts", [_one(p.lower()) for p in what]
        if kind == "fn":
            r = side.fn_parts(what)
            if r is not None:
                return "parts", sorted(r)
            return "shared", f"line {i + 1} in function {what}() (shared: start-up, waits or a helper many parts use)"
        if kind == "list":
            if what in lists_done:
                return "parts", []
            lists_done.add(what)
            added = _added_only(_list_of(old_text, what), _list_of(new_text, what))
            if added is not None:
                return "parts", [p.lower() for p in added]
            return "shared", f"the part list {what} lost or moved a name"
        return "shared", f"line {i + 1} at the top level: {text.strip()[:80]}"

    hunks = 0
    for ln in (patch or "").split("\n"):
        m = HUNK.match(ln)
        if not m:
            continue
        hunks += 1
        a, b = int(m.group(1)), int(m.group(2) if m.group(2) is not None else 1)
        c, d = int(m.group(3)), int(m.group(4) if m.group(4) is not None else 1)
        kinds = [owner(old, n_old, a - 1 + k) for k in range(b)] + [owner(new, n_new, c - 1 + k) for k in range(d)]
        shared = [w for k, w in kinds if k == "shared"]
        if shared:
            out["shared_n"] += 1
            out["shared"] += [s for s in shared if s not in out["shared"]]
        elif any(k == "parts" for k, _ in kinds):
            out["part_only"] += 1
            out["parts"] |= {p for k, w in kinds if k == "parts" for p in w}
        else:
            out["comments"] += 1
    if not hunks or not (old_text or "").strip() or not (new_text or "").strip():
        out["shared_n"] += 1  # B4: git gave no diff or no runner text (an error): only a whole round is safe
        out["shared"].append("the runner's diff or text could not be read from git")
    return out
```

### c4_rs_edit.py (release_scope.py and qa-device.yml: python c4_rs_edit.py <worktree>)

```python
"""R-1069 D15 and D5: applies the release_scope.py and qa-device.yml edits. python c4_rs_edit.py <repo root>
(runner_scope.py, the block it inserts, sits next to this script). Stops with an AssertionError naming the text it
could not find when a file changed since the plan."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = Path(sys.argv[1]).resolve()


def edit(rel, pairs):
    p = ROOT / rel
    s = p.read_bytes().decode("utf-8").replace("\r\n", "\n")  # a lone CR stays a CR (runner_scope _lines)
    for old, new in pairs:
        assert s.count(old) == 1, f"{rel}: expected once, found {s.count(old)}: {old[:80]!r}"
        s = s.replace(old, new)
    p.write_text(s, encoding="utf-8", newline="\n")
    print("edited", rel)


BLOCK = (HERE / "runner_scope.py").read_text(encoding="utf-8")

edit("scripts/ci/release_scope.py", [
    # 1. The module note names the runner rule.
    ('''  - large-text parts are retired (owner 13 Dec 2026: "No large text test"): never asked for.
''', '''  - large-text parts are retired (owner 13 Dec 2026: "No large text test"): never asked for;
  - the test runner (apps/mobile/qa/run-device-qa.sh) asks only for the parts its changed lines belong to, and never
    for a journeys or iPhone run; changed shared lines = the whole run (R-1069 D15, owner 17 Dec 2026).
'''),
    # 2. The runner block goes before area_parts.
    ('''def area_parts(area, cfg, pmap):''', BLOCK.rstrip("\n") + "\n\n\ndef area_parts(area, cfg, pmap):"),
    # 3. decide() takes the runner's own scope.
    ('''def decide(files, cfg, rep, pmap, app_json_patch=None, journeys_hit=None):''',
     '''def decide(files, cfg, rep, pmap, app_json_patch=None, journeys_hit=None, runner=None):'''),
    ('''             "ios_whole": [reasons], "ios": [...], "flows": [...]}"""''',
     '''             "ios_whole": [reasons], "ios": [...], "flows": [...], "runner": runner_scope(...) or None}
    runner = runner_scope() of the test runner's diff (R-1069 D15); None = the runner counts as a whole-run file."""'''),
    ('''        kind, what = classify(path, cfg)
        if kind == "whole":''', '''        if path == RUNNER and runner is not None:
            if runner["shared"]:
                whole.append(f"{RUNNER} changed shared lines: " + "; ".join(runner["shared"][:3]))
            continue
        kind, what = classify(path, cfg)
        if kind == "whole":'''),
    ('''    parts = set(rep.get("parts", [])) - RETIRED_PARTS
''', '''    parts = set(rep.get("parts", [])) - RETIRED_PARTS
    if runner is not None:
        parts |= set(runner["parts"]) - RETIRED_PARTS
'''),
    ('''            "journeys": journeys, "ios_whole": ios_whole, "ios": list(rep.get("ios", [])), "flows": sorted(hits)}''',
     '''            "journeys": journeys, "ios_whole": ios_whole, "ios": list(rep.get("ios", [])), "flows": sorted(hits),
            "runner": dict(runner, parts=sorted(runner["parts"])) if runner is not None else None}'''),
    # 4. scope() reads the runner's diff and its text at both ends.
    ('''    return decide(files, load_areas(), rep, ftc.part_map(), patch, jhit)''',
     '''    runner = None
    if RUNNER in files:
        runner = runner_scope(git_raw("diff", "-U0", f"{base}..{head}", "--", RUNNER),
                              git_raw("show", f"{base}:{RUNNER}"), git_raw("show", f"{head}:{RUNNER}"),
                              git_raw("show", f"{base}:{RUNNER_SOURCED}"), git_raw("show", f"{head}:{RUNNER_SOURCED}"))
    return decide(files, load_areas(), rep, ftc.part_map(), patch, jhit, runner)'''),
])

# D5: the part check runs even when the reset check failed, so a failed report job always says which parts it saw.
edit(".github/workflows/qa-device.yml", [
    ('''      - name: Every shard green, every part run
        run: |''', '''      # R-1069 D5: runs unless the round was cancelled (C3), so a report job red for start-state resets still says
      # which parts never ran.
      - name: Every shard green, every part run
        if: ${{ !cancelled() }}
        run: |'''),
])
```
