# Verify: fix-list-records (R-1070)

Fresh agent, high effort, 17 Dec 2026 (openspec-verify-change, task 4.2). Checked on a worktree of origin/main
d75ee9d03 (the change landed as 2ec136280 and 70d09ab5c; back-fill 89f52bfc3). Nothing was dispatched, re-run, pushed
or committed; the only file written is this one.

## Serious find (top)

**The fix list still does not fill by itself (finding C1, proven live).** Phone run 50026746104 was started by
`github-actions[bot]` (`gh api .../runs/50026746104`: actor and triggering_actor both github-actions[bot]), finished
red at 10:42:31 UTC, and no `workflow_run` fix-me job followed. The only fix-me run since 16 Dec 00:37 is the hand start
50034287884 (workflow_dispatch, 10:43 UTC). Since R-1067 the robot starts every phone run, so from landing until change 7
ships, every phone run is missed unless someone starts fix-me.yml by hand or re-runs the back-fill. qa-labels live 14
days, so a back-fill can still recover them. The reader itself works; only the trigger is missing. The planning chat
moved the trigger fix to change 7 (robot speed). Until then the release check reads a list that is out of date.

## Evidence used

- Local: `python -m unittest test_qa_label test_fix_me` from scripts/ci in Git Bash: **Ran 74 tests, OK** (33 + 41, no
  skips; bash present, so the two bash-driven tests really ran).
- CI of the landed commit, run 50004467893 (land/fix-list-records, all jobs green): test_fix_me.py "Ran 41 tests ... OK"
  (log line 1617), test_phone_gate.py "Ran 73 tests ... OK", test_qa_label.py "Ran 33 tests ... OK" (log line 1762).
  This also proves ci.yml now runs test_qa_label.py (ci.yml line 313; `on: push: branches: ['**']`).
- fix-me run 50034287884 (green, workflow_dispatch, run_id=50026746104), log:
  `2026-12-17T10:58:20.4075065Z labels of run 50026746104: 0 red row(s), 0 second-try pass(es)`.
  (That phone run failed at "Build an emulator APK"; no device piece ran, so 0 rows is correct. The release check turns
  an empty red set into "cannot tell": `phone_gate.run_red_flows` returns `flows or None`.)
- docs/qa/fix-me.json before (89f52bfc3^) and after (89f52bfc3, same at HEAD): nights 3 -> 17, all unique, the 3 old
  nights (49579825759, 49652014278, 49652586959) kept once; protected_reds 0 -> 82, 11 red-then-green, no duplicate
  rows; dates 2026-12-13 to 2026-12-17; entries 0.
- Area map: scripts/ci/release_areas.json puts `*r1023*` in area `login`, protected true.

## Scenarios (16)

| # | Scenario | Built (where) | Proof | Result |
|---|---|---|---|---|
| 1 | an artifact download is redirected to the file store | qa_label.py `_KeyStaysOnGitHub.redirect_request` (drops Authorization when netloc changes); `api()` opens through `_OPENER` | test_qa_label KeyStaysOnGitHub.test_the_key_never_follows_a_redirect_to_another_host OK, test_api_downloads_through_that_handler OK (local and CI 50004467893). "Labels are read" live: fix-me run 50034287884 printed "labels of run 50026746104: 0 red row(s), 0 second-try pass(es)" in CI; back-fill read 81 runs with "exit 0" (build notes 3.2) | PASS |
| 2 | a redirect on GitHub itself (still works) | same handler: same host keeps the header | test_the_key_never_follows_a_redirect_to_another_host asserts `Authorization == "Bearer t"` on the api.github.com redirect: OK | PASS |
| 3 | the labels of the run cannot be read | qa_label.py `labels_of_run(strict=True)` (3 tries, then RuntimeError naming the run); fix_me.py `main` prints `::error::...` and returns 2 before `save`; fix-me.yml `set -o pipefail`, `... \| tee ... \|\| rc=$?`, `git diff --quiet ... && exit $rc` | test_a_strict_read_never_returns_nothing OK (4 tries, message "could not read the qa-labels of run 1"); test_a_read_that_failed_ends_the_job_red_and_names_the_run OK (rc 2, "::error::could not read the qa-labels of run 5", file not written); test_the_fix_me_job_ends_red_when_a_record_fails_and_never_drops_a_run OK (the yml's own line under `bash -e` gives rc=2) | PASS |
| 4 | an older red run on the same commit cannot be read | fix_me.py `record` catches RuntimeError per older run, appends "could not read the qa-labels of older red run N", saves; `main` prints `::error::` + line, returns 3; fix-me.yml commits and pushes, then `exit $rc` | test_an_older_red_run_it_cannot_read_is_named_and_the_rest_is_kept OK (rc 3, "::error::could not read the qa-labels of older red run 4", the run's own protected row saved) | PASS |
| 5 | a cut download | qa_label.py `labels_of_run` catches `http.client.HTTPException`; qa_label `report` 7-day loop skips a None (`if d:`) | test_a_broken_download_is_a_read_error_and_the_newest_labels_are_read OK (non-strict None; strict raises with "IncompleteRead"; only the newest artifact is fetched) | PASS |
| 6 | a run with no labels (still works) | fix_me.py `record` first line "run N has no qa-labels (its report job did not run, or they expired)"; `main` returns 0 | test_a_run_with_no_labels_says_so_and_records_nothing OK. Note: task 3.1's run had labels (0 rows), so it is not proof of this scenario; on the automatic path a cancelled run skips the job (`if:` success/failure only), which is also not red | PASS |
| 7 | a second-try pass from the runner | fix_me.py `flow_named` (runner's "<name>: ..." form), `flaky_events`, `add_flaky` -> protected_reds | test_flow_named_reads_the_runner_and_label_forms OK, test_a_real_second_try_pass_is_kept OK (protected, row flow uat-rel-r1023-c-offline.yaml); area login from release_areas.json (`*r1023*`, protected); live: back-fill row (uat-rel-r1023-c-offline.yaml, run 49652586959, green_after) in docs/qa/fix-me.json | PASS |
| 8 | an information-only check is red | fix_me.py `is_info`; `row_flow`, `red_rows_flows`, `flaky_events` skip it | test_information_only_checks_are_never_red_flows OK (row_flow None, red_rows_flows set(), flaky_events []) | PASS |
| 9 | a part fails on a shell check and passes on its second try | run-device-qa.sh `upart()`: `w0` counts WHY lines before the first try; `first` = `tail -n +$((w0 + 1)) \| tail -1` | test_the_runner_names_only_this_parts_first_try OK (runs the real upart text in bash: rows [("a",""),("b","uat-b-own: ...")]); live: back-fill kept "part u891", "part u750", "part u725" as protected rows. The runner has no `set -e`, so `grep -c` finding nothing cannot stop it | PASS |
| 10 | a red run with a crash row (still works) | fix_me.py `red_rows_flows(all_named=True)` returns None on an unnamed red row; phone_gate.py `run_red_flows` (unchanged) returns None, and `?run <id>` blocks | test_a_red_row_that_names_no_flow_keeps_the_red_flows_unknown OK (`red_rows_flows([NAMED, crash])` is None); test_phone_gate test_a_red_run_with_no_readable_flow_is_unknown_not_empty OK in CI 50004467893 (73 OK) | PASS |
| 11 | a red nightly with an unnamed red row | fix_me.py `record`: `known` false -> `night(..., ran=None)`; says "red rows that name no flow (no green nights from this run)" | test_a_red_night_with_an_unnamed_red_row_gives_no_green_night OK (green_nights stays 2, line printed) | PASS |
| 12 | two green runs read the same red run | fix_me.py `add_flaky(..., red_run)` keeps one protected row per red run | test_one_red_run_is_counted_once OK (one row, no blocker; a second red run then blocks) | PASS |
| 13 | a re-run after a cloud fault | fix_me.py `attempt_red_rows` skips a job `qa_label.label_job` labels CLOUD MACHINE; `flaky_events` skips CLOUD rows | test_a_cloud_broken_piece_never_counts_against_a_flow OK (only uat-a2.yaml, not brand-theme.yaml) | PASS |
| 14 | a real run with a second-try pass | fix_me.py `record` prints "labels of run N: x red row(s), y second-try pass(es)" | Build notes 1.4 (replay, read-only): "labels of run 49051917125: 4 red row(s), 1 second-try pass(es)", "uat-rel-r439-b-same-set.yaml: protected". Independently on main: fix-me.json holds (uat-rel-r439-b-same-set.yaml, run 49051917125, green_after). test_record_keeps_what_the_labels_show_and_says_what_it_read OK. The exact printed line rests on the build notes (I may not replay live) | PASS |
| 15 | three phone runs finish within a minute | fix-me.yml: no `concurrency:`; 5 push tries, each `git reset --hard origin/main` and record again; record safe to repeat | Proven: test_the_fix_me_job_ends_red_when_a_record_fails_and_never_drops_a_run OK (no `concurrency:`); repeat-safety shown by the back-fill (3 old nights kept once, no duplicate rows). NOT proven: the THEN "three fix-me jobs run". GitHub starts no fix-me job after a phone run started by the robot's GITHUB_TOKEN (C1); since R-1067 the robot starts every phone run, so today zero jobs start, not three (run 50026746104, bot-started, finished 10:42:31 UTC, no workflow_run fix-me after it; 3.1 had to be started by hand). No evidence of three jobs at once either | PARTIAL |
| 16 | the back-fill after landing | fix_me.py `backfill` (finished success/failure runs since the date, oldest first, names each unreadable run) | test_backfill_records_every_finished_run_oldest_first OK; commit 89f52bfc3 (docs/qa/fix-me.json only): protected rows dated 13 to 17 Dec, 11 red-then-green; nights 3 -> 17, all unique, the 3 old nights not added again; build notes: "back-fill since 2026-12-13: 81 finished run(s)", "exit 0" | PASS |

## Completeness

- Tasks: 15 of 16 done; 4.2 is this verify (open until this file lands).
- Requirements: 7 ADDED requirements, each found in code (qa_label.py, fix_me.py, run-device-qa.sh, fix-me.yml,
  ci.yml). No REMOVED or RENAMED requirements.

## Coherence (design.md D1 to D10)

All followed: D1 redirect handler and newest artifact; D2 strict read, rc 2 and 3, pipefail; D3 flow_named, row_flow,
is_info; D3b upart count; D3c all_named; D4 back-fill (result differs from the dry run: 2 blocks, not 1, because
uat-r1014-declined.yaml was red then green again on 17 Dec, run 49940423977, after the dry run); D5 printed line; D7 no
concurrency group, 5 tries, 5 to 24 s wait; D8 red_run; D9 CLOUD jobs skipped; D10 ci.yml line.

## Issues

- WARNING (scenario 15, finding C1): automatic start after robot-started phone runs. Planned for change 7 (each phone
  run ends by starting fix-me.yml). Until then, start fix-me.yml by hand per finished phone run or re-run
  `fix_me.py backfill` before any release, inside the 14-day label life.
- WARNING: main's CI went red after the back-fill (run 50014044831: test_release_speed and test_phone_gate read the
  live docs/qa/fix-me.json). Fixed in e59200dc0 (TF-122); the first main CI run after it (50026849551 on 21702262f) was
  still running when this was written, so main is not yet proven green again.
- SUGGESTION: the new tests leave files open (ResourceWarning in test_fix_me.py lines 353, 367, 375). Harmless; use
  `with open(...)` next time the file is touched.
- Note (agreed rule, not a defect): the list now blocks a release: uat-rel-r482-d-swap.yaml (13 Dec, twice) and
  uat-r1014-declined.yaml (13 and 17 Dec). Both clear by themselves on 21 Dec unless they are flaky again.

## Summary

16 scenarios: 15 PASS, 1 PARTIAL (three phone runs finish within a minute: no concurrency group and repeat-safety
proven; the automatic start after robot-started phone runs is not, finding C1, moved to change 7), no failures.
