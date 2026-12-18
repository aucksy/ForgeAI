# Design: flaky fence and honest results

Facts read on main 6afada583 (16 Dec 2026); line numbers are from that commit. Critic answers: review.md.

## Decisions

1. **Panel tests (Playwright).** `apps/dashboard/playwright.config.mjs` gets two projects. Project `protected` holds
   the money and member-data specs that ci.yml lines 523-526 name (sell, collect, cancel receipt, renew, import,
   erase) with `retries: 0`. Project `panel` holds every other spec with `retries: process.env.CI ? 1 : 0`. The CI
   reporter adds `['json', { outputFile: 'e2e/.results/results.json' }]`. A test red twice stays red.
2. **Panel summary.** A new script lists tests whose outcome is "flaky" in the step summary and as `::warning::`
   lines. No ledger file in this change (review A3).
3. **iPhone second try.** The `maestro` wrapper in `.github/workflows/ios.yml` (lines 694-716) keeps its
   driver-startup retry. For any other red exit of a flow that is not in `IOS_NO_RETRY`, it moves the first try's log
   and pictures to `$RUNNER_TEMP/try1/<flow>/` (outside every picture folder), uninstalls and installs the built app
   on the wrapper's own device id (line 702), and runs the flow once more. A pass prints `FLAKY <flow>`; a second red
   prints `FAILED TWICE <flow>` and keeps the red exit code.
4. **iPhone do-not-retry list.** `IOS_NO_RETRY` (an env line at the top of the `flows` job) holds every protected
   flow (names matching `*verify*`, `*sell*`, `ios-rest-alert*`, `*plus*`, `*join*`, `*gate*`, `*signin*`, `*apple*`)
   and the flows that need the flow before them (`ios-r866-verify`, `r878-camera-b`). They run once, as today.
5. **iPhone honest verdict.** Each `flows` job gets a last step, "Verdict (every flow)", `if: always()`. It reads the
   outcomes of the job's flow steps and setup steps (as the trial step does, lines 2095-2136): a flow step with
   outcome failure, or a flow step skipped after a failed setup step, turns the job red and is named in the summary
   with its log file. Otherwise the summary says "Every flow ran and passed (second tries: <n>)". The 29
   `continue-on-error: true` lines stay; this step gives the job its true colour.
6. **Unexplained reds.** `scripts/ci/test_faults.py` gains `overdue_unknowns(rows, today)`: rows with verdict
   UNKNOWN, dated 2026-12-17 or later, and dated 2 or more days before today (UTC). The existing `overdue()` is not
   touched (land.py:231 uses it).
7. **Pre-push lock.** `scripts/ci/prepush_fast.py` fetches origin/main, reads `docs/qa/test-faults.jsonl` from it, and
   refuses a push to main or a land/ branch while `overdue_unknowns` is not empty, unless the pushed range changes
   `docs/qa/test-faults.jsonl`, or the push is exempt the same way land.py:232 exempts (red-main fixes, release
   branches). A chat can always settle a row by writing its verdict.
8. **Test Lab.** `.github/workflows/test-lab.yml` job `robo` runs only when the repo variable `TEST_LAB_READY` is
   `true` (skipped is grey). The "Not set up yet" step goes. A result other than 0 (passed) and 10 (crash found)
   writes "Not tested: <reason>" to the summary, cancels the run, waits 60 seconds and exits 1, so it can never end
   green. An empty result code is a failure. Job permissions: `contents: read` and `actions: write`.
   `docs/uat/TEST-LAB-SETUP.md` gains the step "set the repo variable TEST_LAB_READY to true".
9. **iPhone steps the simulator ignores.** A unit test fails when an iPhone flow uses airplane mode or the Back key.
10. **Not in this change** (review A3, A4, A8): fix_me.py, fix-me.yml and docs/qa/fix-me.json are not touched; live
    journeys get no re-run; unit tests get no retry. One fix list for every kind comes with change 4, where the
    release check reads it.

## Source of truth and refresh

The fault log `docs/qa/test-faults.jsonl` on origin/main (read by the pre-push hook after a fetch). Run results come
from GitHub. Nothing is cached.

## Android and iPhone

Android keeps R-1050's in-run second try unchanged. iPhone gains a second try for unprotected, independent flows, and
an honest red for every job.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| playwright.config.mjs projects and retries | the build check and the landing robot | still works: a branch whose panel tests pass the first time lands as before | CI run on land/flaky-fence |
| playwright.config.mjs | panel tests on the laptop | still works: laptop runs keep 0 retries | scripts/ci/test_test_trust.py |
| ios.yml wrapper and verdict step | iPhone trials and the release check (phone_gate.py 1006-1033) | still works: an iPhone flow that passes the first time runs once and its job stays green | ios.yml trial on land/flaky-fence |
| test_faults.py | land.py's owed-lock hold (overdue) | still works: the landing robot's owed-lock hold works as before | scripts/ci/test_test_faults.py and scripts/ci/test_land.py |
| prepush_fast.py | every push from every chat | still works: a push with nothing overdue goes through as before | scripts/ci/test_prepush_fast.py |
| test-lab.yml | the release build's follow-up trigger | still works: the Android release build is not touched | a dispatch of test-lab.yml ends skipped |

## Who sees what

| Role | What they see | What they can do |
|---|---|---|
| Owner | red runs only for real problems or a test red twice; summaries list tests that passed on a second try | nothing new |
| Claude chat | a pre-push refusal naming each unexplained red older than 2 days | write the verdict in the fault log |
| Landing robot | the CI result, green when an unprotected panel test passed on its retry | lands as before |
| Release check | an iPhone whole run that is red when any flow failed | as before, now with true colours |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A test passes only on its second try | the owner and the next chat reading the run | FLAKY lines and warnings | the run summary | when the run ends |
| An unexplained red reaches 2 days | any chat that pushes | the pre-push refusal with the row ids | the refusal message | at the next push (seconds) |
| An iPhone flow fails | the owner and Claude | a red job naming the flow and its log | the run summary and the red job | when the run ends |
