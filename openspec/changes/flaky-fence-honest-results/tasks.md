# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). Work in a fresh git worktree of origin/main on the branch land/flaky-fence. Nothing heavy on the laptop: tests, builds and phone runs run in GitHub Actions; locally at most one small test file. Line numbers are from main 6afada583; find the quoted text when lines moved. Answers to the critic: review.md.

## 0. Change folder (app area: openspec)

- [x] 0.1 openspec: in the first commit on land/flaky-fence add `openspec/changes/flaky-fence-honest-results/.openspec.yaml` with the two lines `schema: spec-driven` and `created: 2026-12-16` (the landing lock refuses it on a direct push to main). Proof: the CI run on land/flaky-fence (run id).

## 1. Panel tests (app areas: apps/dashboard, scripts, .github)

- [x] 1.1 apps/dashboard: in `apps/dashboard/playwright.config.mjs` replace the single test run with two projects: `protected` (testMatch = the spec files that `.github/workflows/ci.yml` lines 523-526 name for sell, collect, cancel receipt, renew, import and erase; `retries: 0`) and `panel` (testIgnore = the same files; `retries: process.env.CI ? 1 : 0`); keep `workers`, `timeout` and `outputDir`; add `['json', { outputFile: 'e2e/.results/results.json' }]` to the CI reporter list beside `['list']` and `['github']`. Proof: test 1.3 checks the projects, both retries and the reporter; the CI run on land/flaky-fence runs every spec once or twice.
- [x] 1.2 scripts: write `scripts/ci/playwright_flaky.py`: read a Playwright JSON report (argument 1); for each test whose outcome is "flaky" print `::warning::FLAKY <file> > <title> passed on its second try` and add the line `FLAKY <file> > <title>` to `$GITHUB_STEP_SUMMARY` (when set); finish with `Panel tests that passed on the second try: <n>`; a missing report prints "No panel report" and exits 0; it always exits 0. Proof: test 1.3.
- [x] 1.3 scripts: write `scripts/ci/test_test_trust.py` (unittest, seconds, sample files only): a sample report with one flaky, one passed and one failed test prints exactly one FLAKY line; a missing report exits 0; `apps/dashboard/playwright.config.mjs` holds the `protected` project with `retries: 0`, the `panel` project with `retries: process.env.CI ? 1 : 0` and the json reporter; `apps/dashboard/e2e-live/live.config.mjs` still holds `retries: 0`. Proof: the test passes in the CI build check (run id).
- [x] 1.4 .github: in `.github/workflows/ci.yml`, job `check`, right after the step "Admin journeys (phone, real forms)" (lines 527-530), add the step "Panel tests that passed on the second try" with `if: always()` running `python scripts/ci/playwright_flaky.py apps/dashboard/e2e/.results/results.json`; add `scripts/ci/test_test_trust.py` and `scripts/ci/test_ios_flow_lint.py` to the list of test files the step at lines 311-315 runs. Rename or move no other step (`scripts/ci/prepush_fast.py` reads steps by name). Proof: the CI run on land/flaky-fence shows the new step and both tests; `scripts/ci/test_prepush_fast.py` still passes.

## 2. iPhone (app areas: .github, scripts)

- [x] 2.1 .github: in `.github/workflows/ios.yml`, job `flows`, add the env line `IOS_NO_RETRY` holding the patterns `*verify* *sell* ios-rest-alert* *plus* *join* *gate* *signin* *apple* ios-r866-verify r878-camera-b`. Proof: the ios.yml trial on land/flaky-fence (run id) shows the env line in its log; test 2.4 checks the patterns.
- [x] 2.2 .github: in `.github/workflows/ios.yml`, the `maestro` wrapper (lines 694-716): keep the retry for `iOS driver not ready in time|IOSDriverTimeoutException|MaestroDriverStartupException`; for any other red exit of a flow whose name matches no `IOS_NO_RETRY` pattern, move its log and pictures to `$RUNNER_TEMP/try1/<flow>/`, run `xcrun simctl uninstall <device id> <bundle id>` and `xcrun simctl install <device id> <built app>` with the device id the wrapper reads at line 702 and the bundle id from `apps/mobile/app.json` (`expo.ios.bundleIdentifier`), run the flow once more, print `FLAKY <flow>` on a pass and `FAILED TWICE <flow>` on a second red, and return the second exit code. Proof: the ios.yml trial on land/flaky-fence (run id) runs the wrapper; the whole run in 2.5 shows any FLAKY lines.
- [x] 2.3 .github: in `.github/workflows/ios.yml`, add a last step "Verdict (every flow)" with `if: always()` to the `flows` job (matrix at lines 374-387): read the outcome of every flow step and setup step of the job (`steps.<id>.outcome`, as the trial step does at lines 2095-2136; give a step an `id` where it has none); a flow step with outcome failure, or a flow step skipped after a failed setup step, writes the flow and its log file name to `$GITHUB_STEP_SUMMARY` and makes the step exit 1; otherwise write "Every flow ran and passed (second tries: <n FLAKY lines>)". Leave the 29 `continue-on-error: true` lines. Proof: the whole run in 2.5: a job with a failed flow is red and names it.
- [x] 2.4 scripts: write `scripts/ci/test_ios_flow_lint.py` (unittest, seconds): it fails, naming the file and the step, when any `apps/mobile/qa/ios-*.yaml` or `.maestro/ios/*.yaml` holds `setAirplaneMode`, `toggleAirplaneMode`, a `- back` step or `pressKey: back` (any case); a sample bad flow inside the test makes the check fail; today's files pass; `.github/workflows/ios.yml` holds `IOS_NO_RETRY` with `ios-r866-verify` and `r878-camera-b`. Proof: the CI run on land/flaky-fence (run id).
- [ ] 2.5 .github: start one whole iPhone run (ios.yml, input `only` empty) on land/flaky-fence after 2.1 to 2.3; for each red flow add a row to `docs/qa/test-faults.jsonl` (fields of `scripts/ci/test_faults.py`) with a verdict read from its log; a WRONG_TEST flow is fixed in this branch and gets its row in `docs/TIME-LOST/time-lost-to-faulty-tests.md` the same day; an APP_BUG flow stays red and goes under "Open from build" with its log line (the planning chat adds the tracker row), and the build goes on. Proof: the run id and the fault-log rows.

## 3. Unexplained reds (app area: scripts)

- [x] 3.1 scripts: in `scripts/ci/test_faults.py` add `overdue_unknowns(rows, today)` returning the ids of rows with verdict UNKNOWN whose `date` is on or after 2026-12-17 and 2 or more days before `today`; do not change `overdue()` (used by `scripts/ci/land.py` line 231). Proof: new cases in `scripts/ci/test_test_faults.py`: dated 2 days ago overdue, dated yesterday not, dated 2026-12-16 never, a verdict other than UNKNOWN never; the existing `overdue` cases still pass.
- [x] 3.2 scripts: in `scripts/ci/prepush_fast.py`, before the quick steps, run `git fetch origin main`, read `docs/qa/test-faults.jsonl` from `origin/main`, and call `test_faults.overdue_unknowns`; when a pushed ref is main or starts with `land/`, a row is overdue, the pushed range does not change `docs/qa/test-faults.jsonl`, and the push is not exempt by the rule `scripts/ci/land.py` line 232 uses, print "Unexplained test reds: <ids>. Write a verdict in docs/qa/test-faults.jsonl first." and exit 1. Proof: new cases in `scripts/ci/test_prepush_fast.py`: refused; allowed when the fault log changes; allowed when nothing is overdue; allowed for a ref that is not main or land/; allowed when exempt.

## 4. Test Lab (app areas: .github, docs)

- [x] 4.1 .github: in `.github/workflows/test-lab.yml`, job `robo` (lines 40-42): add `vars.TEST_LAB_READY == 'true'` to the job's `if:` with `&&`; delete the step "Not set up yet" (lines 50-54) and every later use of `HAS_KEY`; set the job's `permissions:` to `contents: read` and `actions: write`; for a result code other than 0 and 10 (lines 152-156), and for an empty result code, write "Not tested: <code and its meaning>" to `$GITHUB_STEP_SUMMARY`, run `gh run cancel ${{ github.run_id }}` with `GH_TOKEN: ${{ github.token }}`, then `sleep 60` and `exit 1`. Proof: a manual dispatch of test-lab.yml on land/flaky-fence ends skipped (run id).
- [x] 4.2 docs: in `docs/uat/TEST-LAB-SETUP.md`, after the step that adds the secrets (lines 28-30), add the step: "Set the repository variable TEST_LAB_READY to true (GitHub: Settings, Secrets and variables, Actions, Variables). Until then the robot is skipped." Proof: review of the diff.

## 5. Words and rules (app area: docs)

- [x] 5.1 docs: in `docs/TIME-LOST/README.md`, under the file table, add: "A panel test or iPhone flow that passes on its second try is not a red run: the run summary lists it as FLAKY. Protected tests get no second try. An unexplained red needs a verdict within 2 days, or pushes stop." Proof: review of the diff.
- [x] 5.2 docs: in `D:/Brain/Playbooks/quality.md` section 2, after the sentence that ends "with evidence.", add: "An unexplained red is settled within 2 days; the pre-push hook refuses pushes while one is overdue (owner's yes, 16 Dec 2026)." Proof: review (grep the sentence). (done by the plan owner, 16 Dec 2026)

## 6. Checks (app areas: .github, docs)

- [ ] 6.1 Push land/flaky-fence and read the CI build check result (run id); fix every red before the next step.
- [ ] 6.2 Start the ios.yml whole run of task 2.5 and a test-lab.yml dispatch on land/flaky-fence and read both results (run ids).
- [ ] 6.3 UAT for this lane: no screen changes, so read the run summaries instead of pictures: the CI step "Panel tests that passed on the second try", each iPhone "Verdict (every flow)" step and the skipped Test Lab run; write each run id in the verify proof.
- [ ] 6.4 A fresh agent (high effort, not the builder) runs openspec-verify-change for flaky-fence-honest-results and writes `openspec/changes/flaky-fence-honest-results/verify.md`: one row per scenario title with built, proof (run id or test name) and PASS.
- [ ] 6.5 After verify, the landing robot lands land/flaky-fence; read the robot's run (run id) and the first main CI after it.

## Open from build

- 5.2 is blocked (build chat 07c378ff, 16 Dec 2026): D:/Brain/Playbooks/quality.md is already over its 12,000-character
  cap (the size guard refuses the edit: 12,430 after the 2-line sentence). Room means removing or merging one of his
  rule lines there, which only he decides (global rule 9). Option A: he names a line to drop or shorten in
  quality.md, then 5.2 goes in as written. Option B: the sentence goes into docs/TIME-LOST/README.md only (already
  there by 5.1) and 5.2 is dropped. Pick: A, because the playbook is what every chat reads before a test.
  Answer: the plan owner did it: the 2-day sentence is merged into the existing red-test line of quality.md with no
  growth (16 Dec 2026). 5.2 ticked.

- 6.1 is blocked (build chat 07c378ff, 16 Dec 2026): the pre-push hook (and ci.yml) runs scripts/ci/card_check.py,
  which refuses any commit that changes an app file (here apps/dashboard/playwright.config.mjs) unless its subject
  names a card R-630 or later with docs/changes/R-<n>.json. This change has no card, and no OpenSpec change has landed
  app code yet, so the plan does not say which way. Option A: open card R-1066 (next free number) for this change, lane
  Standard, name it in the commit subject (minutes; keeps the card system as is). Option B: teach card_check.py that a
  commit naming an OpenSpec change (openspec/changes/<id>/ with a Gate) needs no card (a rule change: his yes, global
  rule 9). Pick: A now for this change; B as its own OpenSpec change if cards are retired.
  Answer: A. Card R-1066, the next free id on origin/main (checked again just before the push: free). One squashed
  commit for the branch names R-1066.

Build notes (decisions made from the plan's own words, no question needed):
- 1.1 protected specs: ci.yml's "Admin journeys" comment names journeys, not files. Sell, collect, cancel a receipt,
  renew = money.spec.mjs (J2-J5); import + undo = desk.spec.mjs (J9) and import.spec.mjs (J18-J19, payment imports);
  load demo / erase = settings.spec.mjs (J10b). Globs written as **/<file> so they match from any folder.
- 1.4 and the CI step use python3 (the other CI steps do; the runner's plain "python" is not promised).
- 2.2 the IOS_NO_RETRY patterns are matched against the flow name with and without its "ios-" start, so the plan's
  r878-camera-b protects ios-r878-camera-b; the pattern loop turns off file-name globbing.

