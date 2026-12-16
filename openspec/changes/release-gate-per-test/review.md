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
