# Verify: faster-check (R-1068, task 6.4)

Fresh verify agent, 18 Dec 2026, on origin/main at 7d2de0e4f (the change landed as 51c364543). Verify only: no code,
task or card was changed. Local proof: `python -m unittest discover -s scripts/ci -p test_land.py` ran 85 tests, OK
(11 s). Everything else was read from finished GitHub runs.

## Summary

**27 scenarios: 27 PASS** (1 after a plan decision, below).

**"the check is fast": PASS after a plan decision.** The verify first marked it FAIL: the scenario said "at most 13
minutes from start to end", and the code runs since the landing took longer. The planning chat (decision, 18 Dec 2026)
chose option A: the scenario now says "each job's own time, with free machines, is at most 13 minutes". That is what
task 6.1 measured: CI run 50163350157 took 12 min 7 s, and each job's own time is 0.3 to 11 min.

In plain words: the start-to-end time of a build check is still 24 to 46 minutes today, because jobs wait for a free
machine. The account runs at most 20 jobs at once, shared with other land/ branches, phone runs and robot re-checks (at
02:10 UTC on 18 Dec, 17 runs were queued and 4 running). This wait is a separate problem. The F406 testing chat
(local_16e560bc) owns it.

| Run | What | Start to end | Last heavy job done | Why longer |
|---|---|---|---|---|
| 50173138139 | robot re-check of 51c364543 on main | 33 min (22:28:41 to 23:01:52) | 22:45:47 (17 min) | `journeys-pictures` (a 30 s merge) waited 15.5 min for a machine |
| 50184124600 | robot re-check of bfc37491f on main | 24 min (23:33:17 to 23:57:27) | 23:57:07 | journeys (1 of 3) waited 14 min, journeys (2 of 3) 10 min for a machine |
| 50174556865 | land/faster-proof (task 6.2) | 46 min (22:36:31 to 23:22:34) | 23:19:22 | most jobs waited 10 to 33 min for a machine |

**Warnings (no scenario fails on them):**
- Tasks 0.1, 0.2, 1.1, 1.2, 2.1, 2.3, 3.1, 4.1 and 5.1 to 5.4 are still unticked in tasks.md, but each is done
  (checked on main: `.openspec.yaml`, `docs/changes/R-1068.json` status "active", the ci.yml split, the guard test, the
  land.py budget code, the land.yml timer, `robot_runs_journeys`, `READS`, the LANDING.md section, the TIME-LOST line,
  the F-server-602 name; 5.4: the gap-register row names faster-check). Tick them before the archive.
- Task 6.4 expects this verify push to be a full run ("openspec/ is not paperwork"). Since R-1076, `ci_scope.py` counts
  openspec/ as paperwork (`PAPER_DIRS`), so this push runs light; 72c2907d9 (openspec only) already ran light in
  50174101733. Task 6.5's two-run check still works, both runs being light.
- Not caused by this change, seen in robot run 50183873982: land/r1007-bell's phone tests could not start (GitHub 422
  "Unexpected inputs provided: [key]" on qa-device.yml). The robot sends the phones-before-landing `key` input to an
  old branch whose qa-device.yml lacks it. Worth a card of its own.

## Scenarios

| Scenario | Built (file and what) | Proof | Result |
|---|---|---|---|
| a code push runs every heavy job | `.github/workflows/ci.yml`: jobs check, mobile, mobile-zones, panel, journeys (matrix shard 1-3, `--shard=N/3`), journeys-pictures, database, razorpay-test-mode, each with the heavy-job `if:` | Run 50174556865 (push adds apps/dashboard/e2e/zz-faster-proof.spec.mjs): every one of those jobs ran; run 50163350157: all green, "Panel tests that passed on the second try" ran in each of the 3 parts | PASS |
| still works: a light push inherits as before | ci.yml: heavy jobs run only when `scope.level != 'light'` or `inherit.ok != 'true'`; `inherit` carries `dashboard-dist` | Run 50174101733 (72c2907d9, notes only): check and inherit success, mobile, mobile-zones, panel, journeys, journeys-pictures, database, razorpay all "skipped"; its downloads list `dashboard-dist` | PASS |
| a red test in one journeys part makes the run red | ci.yml journeys matrix (`fail-fast` off, each part its own job); land.py RED line names failed jobs | Run 50174556865: "failure", only "journeys (3 of 3)" red (1 failed: zz-faster-proof.spec.mjs), every other part and job green; robot run 50183873982: "land/faster-proof: RED** on 597697f32f03 ... failed: journeys (3 of 3)" | PASS |
| no step was lost in the split | `scripts/ci/test_cloud_checks_guard_main.py`: `OLD_CHECK_STEPS`, `QUICK_TESTS`, tests `test_every_old_check_step_still_runs_in_some_job`, `test_every_quick_test_file_still_runs_in_check` | Run 50163350157, step "Build-check scope guard (R-887)": "Ran 14 tests ... OK" | PASS |
| the check is fast | ci.yml split (above) | 50163350157: 12 min 7 s (PASS once, task 6.1); 50173138139: 33 min; 50184124600: 24 min; 50174556865: 46 min, all from machine waits (table above); scenario reworded to each job's own time (planning chat, 18 Dec 2026) | PASS |
| two build checks side by side fit the account | test_cloud_checks_guard_main.py `test_one_run_uses_at_most_9_machines_at_once` | Same 14 tests OK in 50163350157 | PASS |
| two quick pushes to a land branch | ci.yml top-level `concurrency`: group `ci-<ref>` with `cancel-in-progress: true` for refs/heads/land/ | Run 50174539347 (commit A, land/faster-proof) "cancelled" after 8 s; run 50174556865 (commit B, pushed 6 s later) ran to its end | PASS |
| still works: main keeps every run | ci.yml: every other ref gets group `ci-run-<run_id>` (its own); guard test `test_only_a_land_branch_stops_its_own_older_run` | Main pushes 72c2907d9 (22:33:59) and c6d049fa3 (22:35:34): runs 50174101733 and 50174388536 both ran to "success" | PASS |
| still works: the deploy takes the built panel | ci.yml panel job uploads `dashboard-dist`; inherit job carries it | 50163350157 downloads: dashboard-dist, dashboard-uat-pictures; 50173138139: dashboard-dist; light run 50174101733: dashboard-dist | PASS |
| a red panel check keeps the build back | ci.yml "Keep the built dashboard for the deploy" has `if: success()`; guard test `test_the_deploy_takes_only_a_build_whose_panel_checks_passed` | Guard tests OK in 50163350157 (no red panel run since the landing to read live) | PASS |
| one set of pictures | ci.yml `journeys-pictures`: two `upload-artifact/merge@v4` steps, `include-hidden-files: true`, traces `separate-directories: true`, traces only when journeys failed; guard test `test_downloads_keep_their_names` | Red run 50174556865 downloads: one `dashboard-uat-pictures`, one `admin-journeys-traces`, `dashboard-dist`; green 50163350157: one `dashboard-uat-pictures`, no traces | PASS |
| a fault-log push | `scripts/ci/prepush_fast.py`: `READS["Test-fault log rows are valid (R-928)"] = docs/qa/test-faults.jsonl`, `pick_steps(..., files)` | test_prepush_fast.py `test_a_step_runs_when_the_push_changes_what_it_reads`; CI 50163350157 step "Landing robot and pre-push self-tests (R-929)": "Ran 33 tests ... OK" | PASS |
| still works: a notes push that changes nothing a check reads | prepush_fast.py `reads_changed()` false for docs/CLAUDE-NOTES.md, so the old time rule applies | Same test: files ["docs/CLAUDE-NOTES.md"] gives no step; 33 tests OK | PASS |
| a step that reads the change but hangs | prepush_fast.py `READS_CAP_S = 120`, note "left to land CI: it reads a file this push changes, but took ..." | test `test_a_step_that_reads_a_change_but_runs_long_is_left_to_land_ci_with_a_note`; 33 tests OK | PASS |
| a new docs file in a quick step's script | prepush_fast.py `NAMED_NOT_READ` | test `test_every_docs_file_a_quick_step_script_names_is_in_reads_or_named_not_read` (names script, step, path); 33 tests OK | PASS |
| R-687 again, on a land branch | `scripts/ci/flows_to_check.py`: `robot_runs_journeys()`, `gate(..., journeys=not robot)`, `gate_text()` note "Journeys that check what you changed: ... The landing robot runs them on this land branch before it lands" | test_flows_gate.py `FasterCheckJourneys` (7 tests, R-687 files and message): `test_the_build_check_lists_journeys_but_does_not_fail_on_them`, `test_the_note_names_the_journeys_and_the_robot`; CI 50163350157 step R-895: "Ran 50 tests ... OK" | PASS |
| a skip line keeps the old rule | `robot_runs_journeys` false for Phones-skip, Fixes red, land/release-* (land.py's own regexes) | `test_the_robot_runs_journeys_only_on_a_clean_land_branch_and_its_main_recheck`, `test_a_skip_line_keeps_the_old_fix_text`; same CI step OK | PASS |
| still works: a direct push to main keeps the old rule | `robot_runs_journeys("refs/heads/main", "push", ...)` is false | Same test (direct-to-main case); same CI step OK | PASS |
| the robot's re-check of a landed commit | `robot_runs_journeys("refs/heads/main", "workflow_dispatch", ...)` is true | Same test; `test_main_asks_the_robot_rules_before_it_turns_journeys_off` pins the wiring in `main()`; same CI step OK | PASS |
| still works: removed words still fail | `gate()` keeps the words and unit-test checks with `journeys=False` | `test_words_still_fail_with_journeys_off` ("these flows check words ..."); same CI step OK | PASS |
| many branches, one list | `scripts/ci/land.py`: `_GET_MEMO`, `workflow_runs()` one runs list per workflow | test_land.py `FasterCheckRobot.test_one_runs_list_serves_every_branch`, `test_a_get_is_read_once_per_robot_run_and_a_write_clears_it`; local 85 tests OK; CI 50163350157 "Ran 85 tests ... OK" | PASS |
| an old run is never started twice | land.py `branch_runs(..., alone=True)` before starting an item read as missing | `test_a_branch_missing_from_the_list_is_asked_for_alone`, `test_an_item_to_start_is_checked_against_the_branchs_own_runs_first`; 85 OK | PASS |
| an old branch on a low hour | land.py `parked()`, `PARK_BELOW_LEFT = 300`, `PARK_AFTER_S = 72 h`, `head_age()` read only when low; sweep prints "Parked (...)" | `test_sweep_parks_an_old_branch_only_on_a_low_budget_and_never_on_the_timer` (workflow_run, 50 left: land/old not read, listed parked); robot self-test in 50183873982 printed "Parked (no push for 72 h and 50 GitHub API calls left this hour ...): land/old". No live low hour yet | PASS |
| still works: an old branch with calls to spare | `parked()` false at or above 300 left | Same sweep test (900 left: land/old read); live 50183873982 (4838 left) and 50203297656 (4955 left): no "Parked (" line | PASS |
| still works: a release branch is never parked | `parked()` returns false for `is_release_branch` | `test_parked_branches` (land/release-0.86.0, 3x age, low budget: not parked); 85 OK | PASS |
| low budget | land.py `LOW_API_LEFT = 100`, `api_budget_low()`, `start_phones_safely(..., start=not low)` still cancels, landing path untouched; line "phone runs start at a later robot run: GitHub API budget low" | `test_low_budget`, `test_low_budget_starts_no_phone_run_but_still_cancels_old_ones` (5 left: `start=False`, line printed); `do_land` runs regardless of `low` (land.py sweep) | PASS |
| the timer | `.github/workflows/land.yml`: `cron: '7,22,37,52 * * * *'` | Schedule robot run 50203297656 (queued 01:41:48, ran 02:00, success), last report line "GitHub API: 47 calls in this robot run, 4955 left this hour"; workflow_run 50183873982 ends "GitHub API: 49 calls in this robot run, 4838 left this hour". Timer runs come late or are dropped, as the scenario allows | PASS |

## Verification report (openspec-verify-change)

| Dimension | Status |
|---|---|
| Completeness | 6/20 tasks ticked in tasks.md (14 open: 12 done but not ticked, 6.4 is this file, 6.5 waits for it). 6 of 6 requirements found in the code |
| Correctness | 6/6 requirements built; 26/27 scenarios proven; 1 scenario not met on live runs ("the check is fast") |
| Coherence | Design decisions 1 to 10 followed (split, heavy-job rule, mobile in 2, journeys in 3, download names, land-only concurrency, notes reads, journeys note, robot budget, 15-minute timer); 11 "not built" respected |

- CRITICAL: none in the code. Before the archive: tick the built tasks, and the owner decides the 13-minute promise
  (scenario reworded, or machine waits reduced).
- WARNING: "the check is fast" holds on free machines only (table above).
- SUGGESTION: the robot's 422 on old branches (`key` input) belongs on its own card (phones-before-landing, not this
  change).
