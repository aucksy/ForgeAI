# Review: faster-check

Critic: goldfish-critic (fresh, extra high effort), 17 Dec 2026. It read the change folder, phones-before-landing
(land/phones-before-landing at 3d8a6bc20), the system map, openspec/specs and the code (ci.yml, land.py,
flows_to_check.py, prepush_fast.py, ci_scope.py, card_check.py, land.yml and their tests). Result: 1 A, 9 B, 8 C.
Checked and correct by the critic: the split keeps every step, the R-887 light-push rule, the R-920 "every failure
shows" rule and the concurrency groups; the GitHub facts (artifact merge, matrix names, concurrency); the land.py
anchors match phones-before-landing; the GET memo is correct; the pre-push wiring. After the fixes the plan owner ran
every proof again on copies (red on the old code, green on the new): guard test 14, robot tests 10 (all 66 of
test_land.py pass), journeys tests 7, pre-push tests 4 (all 33 of test_prepush_fast.py pass).

## A (fixed in the plan before the build)

| # | Finding | Decision and where it is in the plan |
|---|---|---|
| A1 | With the journeys clause off everywhere, code that reaches a journey can land with no journey run: a tip with "Phones-skip:" or "Fixes red:", a release branch, a direct emergency push to main and the robot's own main re-check all skip the robot's phone tests | New pure `robot_runs_journeys(ref, event, tip)` (uses land.py's own `FIXES_RED_RE`, `PHONES_SKIP_RE`, `is_release_branch`): True only on a clean land/ branch and on main with `workflow_dispatch` (the robot re-checks a commit that passed on its land branch). Only then is the clause a note; everywhere else it fails with the old "Journeys-checked:" fix text. A self-test pins that every path that reaches a journey also starts the robot's phone tests (`PHONE_DIRS`). Design decision 8, code 3.1, tests 3.2 (7), spec "Journeys a push reaches are a note only where the landing robot runs them", ci.yml R-895 comment, LANDING.md section |

## B (fixed in the plan)

| # | Finding | Decision and where it is in the plan |
|---|---|---|
| B1 | Parking a branch for 72 h relies on the timer; GitHub drops or delays queued timer runs, so a parked branch can starve | Park only when GitHub says fewer than 300 calls are left this hour (`PARK_BELOW_LEFT`); `parked(branch, age_s, event, left)`; `head_age` is read only then. With calls to spare nothing is parked. The spec says the timer is "set to" minutes 7, 22, 37, 52, not promised. Decisions 9 and 10, code 2.1, test with 2 branches and 3 cases |
| B2 | The `dashboard-dist` upload ran when only the build passed; today it runs only after every earlier step passed | `if: success()` (code 1.1); guard test `test_the_deploy_takes_only_a_build_whose_panel_checks_passed`; spec scenario "a red panel check keeps the build back" |
| B3 | "About 8 minutes" was not backed for every job; the database and Razorpay jobs were not measured | Measured: database 1 min 28 s, Razorpay 19 s. All texts now say "about 8 to 10 minutes (estimate)"; task 6.1 records each job's minutes and machine wait; over 12 minutes fails |
| B4 | The 20-jobs-at-once limit is for the whole account, not the repo; 4 journeys parts make two checks need 20 machines | 3 parts (`--shard=N/3`, about 7.7 minutes, one machine fewer): at most 9 machines at once per check; guard test `test_one_run_uses_at_most_9_machines_at_once`; task 6.1 measures queue time |
| B5 | Task 6.4 expected the first docs push after the landing to be light; ci_scope reads only earlier push runs, so that push is full | Old 6.4 folded into the card push (now 6.5): the verify push (6.4, openspec/ is code to the scope) is full; the docs-only card push after it is light. docs/changes/ is not in `READ_BY_CODE`, checked |
| B6 | Task 6.2 did not say what the card check, the browser test lint and the laptop's pre-push hook do with the proof spec | 6.2 now states each: the card check passes (subject R-1068, card on main, no file-boundary rule in card_check.py); the lint passes (one plain `expect`); the pre-push hook runs only `*.test.mjs` under deploy/, scripts/, apps/hq/test/, so not the spec |
| B7 | `READS` missed "Stale-test guards (R-1050)" (reads docs/qa/fixed-dates-allow.json) and had no way to stay complete | Added; plus `NAMED_NOT_READ` (ci_scope.py's list of code-read files; release.py's pause file) and a self-test that reads each quick step's own scripts and fails on a docs/ path in neither map (code 4.1, test 4.2) |
| B8 | A step that reads the push's files runs whatever its time: a stuck step holds the push for minutes | `READS_CAP_S` = 120 s; over it the step is left to land CI with a note naming why (code 4.1, test 4.2) |
| B9 | The plan's ci.yml anchors were checked against a scratch copy that held the split already | Checked: the phones-before-landing commits change no line of ci.yml (`git diff 3d8a6bc20 origin/main -- .github/workflows/ci.yml` is empty; its rebase to 5f9332585 changed only docs). The scratch worktree was removed |

## C (answered)

| # | Finding | Decision |
|---|---|---|
| C1 | `journeys-pictures` used `always()`, so it ran in a cancelled run | `if: ${{ !cancelled() && needs.journeys.result != 'skipped' }}`; guard test |
| C2 | The merge steps lose the dot-folder files, and every trace part has its own `results.json` | Both merges `include-hidden-files: true`; the traces merge `separate-directories: true`; guard test |
| C3 | The shared list holds only the 100 newest runs; an older item run would read "missing" and start twice | Before starting an item read as missing or cancelled once, `phones_state` asks GitHub for the branch's own runs of that workflow (`branch_runs(..., alone=True)`); test |
| C4 | `journeys_busy` read the memo, so a journeys run another robot run just started was missed | `api(..., fresh=True)` reads again; test |
| C5 | `head_age` fetched every branch on every robot run | Covered by B1: read only when calls run low |
| C6 | Under a low budget the robot also skipped cancelling older phone runs, which keeps machines busy | `start_phones(..., start=False)` still cancels; the API line also prints when the robot stops on an error (`api_line`); test |
| C7 | Numbers and task numbers in texts were off (machines, parts, script docstrings, the Gate line) | Fixed: 9 machines at once, 3 parts, docstrings name tasks 1.1, 2.1, 3.1, 4.1, Gate line filled |
| C8 | The robot tests left the memo and the call count set for the next test | `tearDown` clears `_GET_MEMO` and resets `API` |

## Not built (judged sound by the critic)

- Landing several waiting branches together: revisit when robot re-tests pass 20 a day.
- A warn-only trial for every new checker: not built (proposal, Mentor view).
