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

## Round 2 (goldfish-critic, 17 Dec 2026, on D5, D15, D16, tasks 1.2-1.6): NOT YET ANSWERED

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
