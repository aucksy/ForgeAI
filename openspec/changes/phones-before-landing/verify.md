# Verify: phones-before-landing (R-1067)

Task 6.4. A fresh reader checked every scenario of `specs/test-trust/spec.md` against the code on origin/main
e55d274b5 and the real GitHub runs (read with `gh api` and `gh run view --log`). The builder's notes were not trusted:
every run id in tasks.md was read back (title, event, result, branch, commit) and every log line quoted here was found
in the run's own log. Laptop: only `python -m unittest test_land` from scripts/ci (58 tests, OK, 8.8 s).

## Serious

- **FAIL (no proof): "Journeys busy".** The code is there (`start_phones` in scripts/ci/land.py checks `journeys_busy()`
  on every branch and a one-per-run `budget["journeys"]`), but no test exercises it (test_land.py has no test that
  calls `start_phones` with a journeys item, a busy journeys run or the budget), and no real branch has had a journeys
  item yet (land/flaky-fence and land/phones-proof planned none). Needed: a test in class PhonesBeforeLanding that
  patches `journeys_busy` True (no dispatch, "journeys wait" line) and one with two branches in one sweep (one dispatch).
- **Spec clause not met in the real runs (review finding C1): "the end of a phone run on a land/ branch SHALL start the
  robot".** No land.yml run started when the proof's phone runs ended (01:04:23, 02:48:31, 03:17:53 UTC on 17 Dec);
  the land.yml runs listed for 00:20-03:55 UTC are pushes, the timer, CI ends on main (job skipped) and hand starts.
  The likely cause is GitHub's rule that a run started with the workflow's own GITHUB_TOKEN raises no further
  workflow events. The landing itself was a hand start (run 49970831443, workflow_dispatch); without it the robot waits
  for the 30-minute timer. No scenario names this clause, so it is not in the count below, but the requirement text
  promises something GitHub does not do: either change the spec to "the timer (or a push) starts the robot after a
  phone run ends" or plan the token fix (review.md C1 is already "later work").

## Scenarios

### Requirement: The robot works out the phone tests a land branch touches

| Scenario | Built | Proof | Result |
|---|---|---|---|
| A change to an app screen | land.py `needs_phones` (PHONE_DIRS holds apps/mobile/src/), `phone_items` (partial `only=a,c`, profiles default and owner, api 34), `phone_plan` (flows_to_check.py `--json` from main's scripts on a worktree of the branch, FLOWS_ROOT) | test_land.py `test_a_branch_without_app_files_needs_no_phones`, `test_partial_items_on_both_phones`; live: land.yml run 49940639743 started `Device QA (partial p1, api 34, profile default) [land 796fb3a6f941]` and the same with `profile owner` (runs 49940840403, 49940843448) | PASS: same item shape in tests and in the real runs |
| A change that reaches most screens | land.py `phone_items` (`broad` or more than WHOLE_OVER = 12 parts gives two whole runs) | `test_broad_or_many_parts_make_whole_runs`; live: land/flaky-fence got `Device QA (Android emulator) [land 0d7300de3f97]` (run 49940420957) | PASS: whole-run titles on both phones |
| iPhone names that run alone | land.py `phone_items` (IOS_ALONE ios-r950, ios-r1014 alone; IOS_SKIP ios-store-shots dropped) | `test_iphone_items_alone_and_no_store_pictures`; live: land/flaky-fence trial `iPhone trial only=ios-full-workout,ios-rest-alert,ios-share-r858 [land 0d7300de3f97]` (run 49940427270) | PASS: exact titles asserted |
| still works: a branch with no app or phone-test file | land.py `phones_state` returns `none` (verdict pass) when `needs_phones` is False; `gate_phones` keeps `land` | `test_a_branch_without_app_files_needs_no_phones`, `test_state_without_phone_files_lands_as_before`; live with the new robot: run 49970831443 `**land/system-map: LANDED** 15f5715679c5` with no phone line (docs only). (6.1's own landing, run 49933618708, still ran main's old land.py, so it is not proof of the new code.) | PASS |
| still works: a release branch | land.py `needs_phones` (`is_release_branch` gives False); `state` passes `paused` False to `decide` for release branches | `test_a_release_branch_needs_no_phones` | PASS: test only (no release since the change) |

### Requirement: Runs carry the change key, and a clean rebase keeps it

| Scenario | Built | Proof | Result |
|---|---|---|---|
| A clean rebase | land.py `change_key` (12 characters of `git patch-id --stable` of the `-U0` code diff from the merge-base; paperwork, *.md, docs/, openspec/ left out) | `test_a_clean_rebase_keeps_the_change_key`; live: key ea04c53d51ed on 1352af683, the robot rebased to e7a21bbf3 (run 49951639388: "rebased to e7a21bbf3988 and CI started on it", CI 49963051638 green) and landed adbe29c67 (run 49970831443) with no new phone run: the only runs on land/phones-proof are the 4 listed in tasks.md | PASS: the passes of the old head counted after two rebases |
| The owner pushes a fix | land.py `change_key`, `stale_runs`, `start_phones` (cancels old-key runs still going, then starts missing items) | `test_stale_runs`, `test_item_results` ("missing" when only another key's run exists); live: the fix push 1352af683 gave key ea04c53d51ed (was 796fb3a6f941) and run 49947758752 (event push) started 2 new runs. No old-key run was still going, so the cancel call was not exercised live, and no test drives the `/cancel` call inside `start_phones` | PASS: key change and restart proven; the cancel path only by `stale_runs` |
| still works: runs started by hand or by the nightly | qa-device.yml `run-name` (adds ` [land <key>]` only when `key` is set); ios.yml, qa-journeys.yml the same; phone_gate.py `IOS_TRIAL_TITLE` accepts the ending | test_flows_gate.py `test_run_names_end_with_the_land_key`, `test_release_check_reads_land_run_names`; test_phone_gate.py in CI 49937922281 (success); live: run 49954327954 on main 1c72898a2 (after the change) is titled exactly `Device QA (owner phone, api 34)` | PASS |

### Requirement: The robot lands only after every phone item passes

| Scenario | Built | Proof | Result |
|---|---|---|---|
| All phone runs pass | land.py `state` (`gate_phones(action, phones["verdict"])`), `phones_verdict` | `test_phones_verdict`, `test_gate_phones`; live: runs 49948244413 (success) and 49948247015 (success, attempt 2), then run 49970831443: `**land/phones-proof: LANDED** adbe29c67eef (CI passed on e7a21bbf3988; ...)` | PASS |
| A phone run is red | land.py `item_result` (failure, timed_out, startup_failure = fail), `sweep` `phones_red` line | `test_sweep_starts_missing_items_and_names_phones_red`; live: run 49945907132: `**land/phones-proof: PHONES RED** on fcd1e9c9bb44 (change key 796fb3a6f941); main untouched, branch kept for its owner. android-default: run 49940840403 (https://github.com/aucksy/ForgeAI/actions/runs/49940840403); android-owner: run 49940843448 (...)`; main stayed at 128c85701 | PASS |
| A phone run is cancelled twice | land.py `item_result` (one cancelled = retry, two = fail); `sweep` adds ", cancelled twice" | `test_item_results` (two cancelled gives fail) | PASS: test only; the ", cancelled twice" words are code reading |
| A red canary cancels the whole run | land.py `phones_state` `red_ids` (cancelled runs with this key and a failed job, via `failed_jobs`), `item_result(..., red_ids)` | `test_a_red_canary_is_red_not_a_cancel` | PASS: test only |
| A change the phone tests cannot pass before it deploys | land.py `PHONES_SKIP_RE`, `phones_state` (returns verdict pass with `skip`, before `phone_plan`); `sweep` says `  <branch>: phone tests skipped: <reason>` | `test_fixes_red_and_phones_skip_pass_the_gate` (verdict pass, skip "needs the new server function", no items, `phone_plan` not called) | PASS: test for the verdict; the log line is code reading (matches the spec's words) |
| Phone runs still going | land.py `gate_phones` (`wait` turns land into `phones_wait`), `phone_line` (each item with its result and run) | `test_state_waits_for_phones_before_landing`; live: run 49940639743: `land/flaky-fence: wait (...) phones [0d7300de3f97]: android-default wait (run 49940420957), android-owner wait (run 49940423977), ios wait (run 49940427270)` | PASS |

### Requirement: Phone runs start early and one journeys run at a time

| Scenario | Built | Proof | Result |
|---|---|---|---|
| A new branch is pushed | land.yml `on: push: branches: ['land/**']`; land.py `state` works out phones when CI is `wait` or `pass`; `sweep` starts items when not paused | `test_land_yml_starts_on_pushes_and_phone_runs`; live: run 49940639743 (event push, 00:22:12) `land/phones-proof: started qa-device.yml "Device QA (partial p1, ...)"` then `- land/phones-proof: wait (CI wait on fcd1e9c9bb44)`: started while its CI run 49940639668 still ran (ended 00:55:33) | PASS |
| The nightly sees a land branch's journeys run | nightly.py (journeys runs on any branch, not completed, added before `journeys_decision`) | test_nightly.py `test_nightly_sees_a_land_branch_journeys_run`, in CI 49937922281 (success) | PASS: test only |
| Journeys busy | land.py `start_phones` (`journeys_busy()` over every branch, `budget["journeys"]`) | none: no test, no real run | **FAIL (no proof)**: see Serious |
| GitHub refuses one branch's phone start | land.py `api` (adds GitHub's answer to the error), `start_phones_safely` (says it, never raises), `sweep` calls it | `test_a_github_refusal_names_its_reason`, `test_a_failed_phone_start_is_that_branchs_alone`; live: run 49940639743: `- **land/r1007-bell: the phone tests could not start (HTTPError: HTTP Error 422: Unprocessable Entity: {"message":"Unexpected inputs provided: [\"key\"]", ...})**; the robot goes on with the other branches`, and the same run then started land/phones-proof's runs | PASS |

### Requirement: flows_to_check.py knows every iPhone trial and the Plus flows

| Scenario | Built | Proof | Result |
|---|---|---|---|
| A Plus flow changes | flows_to_check.py `MAESTRO_IOS`, the `.maestro/ios/` block in `report()`, `IOS_TRIAL["ios-r899-plus"]` (21 names, counted) | test_flows_gate.py `test_a_plus_flow_change_reaches_the_plus_trial`; CI 49937922281 `test_flows_gate.py`: "Ran 43 tests ... OK" | PASS |
| A new trial name without a map | test_flows_gate.py `test_every_ios_trial_name_is_mapped` (set equality: the failure lists the missing name) | same test, green in CI 49937922281 | PASS |
| still works: the R-895 check on a change without Plus words | flows_to_check.py `report()` `flows` keeps only apps/mobile/qa flows (Plus flows count only for `ios`) | the R-895 tests in test_flows_gate.py (classes before PhonesBeforeLanding), all 43 green in CI 49937922281 | PASS |

### Requirement: The pre-flight after landing does not repeat the branch runs

| Scenario | Built | Proof | Result |
|---|---|---|---|
| The robot lands a flow change | qa-autostart.yml: "Start the pre-flight on both phones" only when `inputs.live != 'true'`; new step "Pre-flight ran before landing" | `test_qa_autostart_skips_the_preflight_the_robot_ran`; live: the robot started qa-autostart.yml with live true after landing p1-plates.yaml (run 49970831443); qa-autostart run 49971202824 printed `The changed flows ran on the land branch before the robot landed it (R-1067, docs/LANDING.md); no pre-flight started.` and no qa-device.yml run started on main after it | PASS |
| still works: a version bump | qa-autostart.yml "Start the whole round on both phones and the journeys" (`mode == 'full'`, no `live` condition: unchanged) | test_qa_autostart.py in CI; no release since the change | PASS: code and tests, no live run |

## Completeness, correctness, coherence

| Dimension | Status |
|---|---|
| Completeness | 29 of 31 tasks ticked; open: 6.4 (this file) and 6.5 (card G3 to G6, status done), both expected after this check. 6 requirements, all found in code |
| Correctness | 22 of 23 scenarios proven; 1 without proof (Journeys busy); 1 spec clause not met live (C1) |
| Coherence | design.md followed: the task 3.1 and 6.1a blocks are in land.py as written (`start_phones_safely`, GitHub's reason in `api`); docs/LANDING.md has the section of task 4.1 |

Suggestions (not blocking): a test for the `/cancel` call inside `start_phones`, and one that reads the
`phone tests skipped:` and `, cancelled twice` words from `sweep`.

## Count

PASS 22, FAIL 1 (Journeys busy: no proof). Plus 1 requirement clause not met in the real runs (C1, phone-run end does not
start the robot), outside the scenario count.
