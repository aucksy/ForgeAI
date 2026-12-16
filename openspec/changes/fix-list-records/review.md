# Review: fix-list-records (R-1070)

goldfish-critic, extra high effort, 17 Dec 2026. It got this folder, the code applied in a scratch worktree, the system
map and the scripts. Verdict: "do not build as written. Fix finds 1 to 4 first". All 17 finds were checked against
the code by the plan owner; every one is answered below, and the plan, the code in design.md "Appendix A" and the
spec now follow these answers. Proof after the fixes: test_fix_me.py 41 OK, test_qa_label.py 33 OK,
test_phone_gate.py 73 OK; on the old code the 18 new tests fail (14 in test_fix_me.py, 4 in test_qa_label.py).

| # | Sev | Find (short) | Checked | Fix taken (where) |
|---|---|---|---|---|
| 1 | A | fix-me.yml pipes `record` through `tee` without pipefail, so a failed read ends the job green and the "job turns red" promise is false | Proven: GitHub's default step shell is `bash -e`, no pipefail | `set -o pipefail`; `record ... \| tee ... \|\| rc=$?`; the list is pushed first, then `exit $rc`. fix_me.py main prints `::error::` and returns 2 (this run unreadable, nothing saved) or 3 (saved; an older red run unreadable). Test: test_the_fix_me_job_ends_red_when_a_record_fails_and_never_drops_a_run runs the step's own line under `bash -e`; test_a_read_that_failed_ends_the_job_red_and_names_the_run. fix-me.yml is in the file boundary (D2, D7) |
| 2 | A | Information-only checks (info-w3l1f) become protected red flows | Proven: row `where` = "info-w3l1f" in run 49652586959 | is_info(row) (where starts with "info-"): never a red flow, a flake or a protected red (row_flow, red_rows_flows, flaky_events). Test: test_information_only_checks_are_never_red_flows (D3) |
| 3 | A | A flaky part's "first" is the shard's LAST WHY line, which can be an earlier part's flow | Proven: runner `grep WHY timeline \| tail -1` | Fixed at the source: upart() counts the WHY lines before the first try and takes "first" only from the lines after (empty = "part X", protected). The critic's part-map check was not taken: 168 of 519 flows have no part in part_map (loops such as uat-rel-r482-$fl.yaml), so it would drop correct names. Test: test_the_runner_names_only_this_parts_first_try runs the real upart() text in bash (D3b) |
| 4 | A | The release check gets looser on red nightlies: unnamed red rows are dropped when another row names a flow | Proven | red_rows_flows returns None when any red row (not CLOUD, not info) names no flow, so run_red_flows blocks naming the run, as it does today; record uses all_named=False for its counts and gives no green night from such a red night. phone_gate.py is untouched. Tests: test_a_red_row_that_names_no_flow_keeps_the_red_flows_unknown, test_a_red_night_with_an_unnamed_red_row_gives_no_green_night (D3c) |
| 5 | B | One flake counted twice when two green runs on a commit re-read the same red run | Proven by code | Each protected row keeps `red_run`; one red run counts once. Test: test_one_red_run_is_counted_once (D8) |
| 6 | B | Cloud-machine faults count as flakes once the cloud-fault re-run works | Proven by chain | attempt_red_rows leaves out a job qa_label.label_job labels CLOUD MACHINE (the same test the re-run uses). Test: test_a_cloud_broken_piece_never_counts_against_a_flow (D9). The re-run itself is in the owner summary and D6 |
| 7 | B | A dormant release block switches on: a protected flow red in two partial runs on the release commit | Proven; it is the agreed rule (owner answer 3) | Told in the owner summary and D6; no code change |
| 8 | B | The concurrency group drops a waiting record when a third run arrives | Proven (GitHub keeps one waiting run per group) | Group removed; 5 push tries with a random 5-24 s wait; a record is safe to repeat. Test pins no `concurrency:` (D7) |
| 9 | B | A cut download (IncompleteRead) crashes the report before labels.json is written | Suspected | labels_of_run treats http.client.HTTPException as a read error (None, or strict: raise). Test: test_a_broken_download_is_a_read_error_and_the_newest_labels_are_read (D1) |
| 10 | B | "No back-fill" rests on a false reason; skipping it waives his rule | Proven (labels live 14 days) | Decision reversed: a `backfill --since 2026-12-13` command records every finished run since 13 Dec, oldest first (record is safe to repeat), run once after landing (task 3.2). Dry run on the real runs in design.md D4. Test: test_backfill_records_every_finished_run_oldest_first |
| 11 | B | test_qa_label.py never runs before landing | Proven | ci.yml runs it next to test_fix_me.py (and so the pre-push check does). Checked: change 3's ci.yml edit script still applies and keeps the line. Test pins it |
| 12 | C | The new tests need live flow files | Proven | RealLabels uses its own temp folder of flow files. The area map stays live on purpose: the whole of test_fix_me.py tests the real map |
| 13 | C | Strict reads of older runs abort this run's record; rate limits | Suspected | Older red runs: one unreadable run is named, skipped, and the job ends red (rc 3) after it saves the rest. Rate limits: the error names the run and the job is red; re-run by hand. Test: test_an_older_red_run_it_cannot_read_is_named_and_the_rest_is_kept |
| 14 | C | A re-run run may hold two qa-labels; the first may be the older | Suspected | The newest by created_at is read. Same test as find 9 |
| 15 | C | A timed-out piece's job-level row may name an earlier flow | Suspected | row_flow gives no flow for a job-level row (it has "job"), so the run's red flows stay unknown (find 4) |
| 16 | C | The live-proof run expires; wrong task references | Proven | Task 1.4 names a fallback (the newest run with labels). The Root cause cites task 1.4. Task 0.2's G2 evidence is this file, which is on main before the build starts |
| 17 | C | iPhone and journeys runs get re-run too (Mac slots) | Proven | Told in D6 and the owner summary |

The plan owner's own find while fixing these: a red nightly whose labels could not be read counted a green night for
every listed flow whose part ran (an empty red set). Fixed with find 4: no labels or an unnamed red row = no green
night that night.
