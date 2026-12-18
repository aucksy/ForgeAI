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
- [x] 2.5 .github: start one whole iPhone run (ios.yml, input `only` empty) on land/flaky-fence after 2.1 to 2.3; for each red flow add a row to `docs/qa/test-faults.jsonl` (fields of `scripts/ci/test_faults.py`) with a verdict read from its log; a WRONG_TEST flow is fixed in this branch and gets its row in `docs/TIME-LOST/time-lost-to-faulty-tests.md` the same day; an APP_BUG flow stays red and goes under "Open from build" with its log line (the planning chat adds the tracker row), and the build goes on. Proof: the run id and the fault-log rows.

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

- [x] 6.1 Push land/flaky-fence and read the CI build check result (run id); fix every red before the next step.
  Done: CI run 49861256399 green (commit 92bb66212); "Panel tests that passed on the second try: 0".
- [x] 6.2 Start the ios.yml whole run of task 2.5 and a test-lab.yml dispatch on land/flaky-fence and read both results (run ids).
  Done: iPhone whole run 49861271417 (attempts 1-6; every group ran): join, gym, workout, plus "Every flow ran and
  passed (second tries: 0 FLAKY lines)"; plus red once (a cloud fault: other-time-lost.md, 17 Dec; first numbered TF-118); launch red on ios-rest-alert-denied (TF-119,
  WRONG_TEST, fixed 704564d2d). Test Lab dispatch 49861281182: skipped (TEST_LAB_READY not set), as planned.
- [x] 6.3 UAT for this lane: no screen changes, so read the run summaries instead of pictures: the CI step "Panel tests that passed on the second try", each iPhone "Verdict (every flow)" step and the skipped Test Lab run; write each run id in the verify proof.
  Done: CI 49940175395 (7a7839b4a) green, "Panel tests that passed on the second try: 0"; iPhone 49861271417: each
  group's Verdict step read (join, gym, workout, plus: "Every flow ran and passed (second tries: 0 FLAKY lines)";
  plus attempt 2 and launch attempt 6 red and named the flow); iPhone trial 49925314281 green after the TF-119 fix;
  Test Lab 49861281182 skipped (TEST_LAB_READY not set).
- [x] 6.4 A fresh agent (high effort, not the builder) runs openspec-verify-change for flaky-fence-honest-results and writes `openspec/changes/flaky-fence-honest-results/verify.md`: one row per scenario title with built, proof (run id or test name) and PASS.
  Done: verify.md by a fresh agent (17 Dec 2026): 20 rows, 17 PASS, 0 FAIL, 3 NOT PROVEN (built, never run); see
  "Open from build".
- [x] 6.4a .github: prove the iPhone second try. (a) Local, seconds: copy the WRAP script out of ios.yml and run it with a fake `maestro` that fails once then passes and a fake `xcrun` that logs its calls. Expected: it prints "FLAKY ios-full-workout", exits 0, flaky-lines.txt has that line, and the xcrun log shows uninstall then install. Run it again with a fake that always exits 1: "FAILED TWICE ios-full-workout" and exit 1. Run it again with the flow name ios-gate-qr: "is on the do-not-retry list", and the fake maestro was called once. (b) Cloud: from 5038e0a13 push a branch `proof/ios-second-try` (not land/) with one commit that adds `- assertTrue: ${1 == 2}` as the last step of ONE unprotected flow, with the comment line `# F406 proof: fails on purpose; never lands` above it. Pick a flow whose step in ios.yml comes BEFORE at least one other flow of the trial you start. Start ios.yml on that branch with `only` = that trial. If a CI run starts on the proof branch, cancel it. Expected: "<flow> failed on its first try ... installing the app again", "FAILED TWICE <flow>", the try1/<flow> folder, and every later flow of that trial passes (the app is back; nothing cascades). Then delete proof/ios-second-try. Proof: the 3 local outputs, the trial run id, and these lines; verify.md row (1) becomes PASS with that run id.
  Done (17 Dec 2026). (a) Local, all 3 as expected: "FLAKY ios-full-workout", EXIT 0, flaky-lines "FLAKY
  ios-full-workout", try1/ios-full-workout, xcrun log "simctl uninstall D x" then "simctl install D .../a.app";
  always-red fake: "FAILED TWICE ios-full-workout", EXIT 1, maestro called 2 times; ios-gate-qr: "ios-gate-qr is on
  the do-not-retry list (IOS_NO_RETRY): no second try", EXIT 1, maestro called once.
  (b) Cloud: proof/ios-second-try at 9ce7623f0 (ios-first-screens fails on purpose). iPhone trial 49966409343
  (attempt 2; attempt 1 got no Mac), only "ios-first-screens,ios-save-to-gallery", job checks (launch)
  154028212357: "ios-first-screens failed on its first try (exit 1); its log and pictures are in
  try1/ios-first-screens; installing the app again and trying once more", the assert failed twice, "FAILED TWICE
  ios-first-screens", then ios-save-to-gallery passed on the same simulator (F_GALLERY: success; nothing cascaded);
  Verdict "- FAILED: ios-first-screens (step first_screens), log maestro.log". The try1 folder sits in RUNNER_TEMP
  (outside the artifact by design), so the cloud log names it but does not list it; the local run lists it.
  A first trial 49948163887 (only "ios-first-screens,ios-full-workout") showed the same first-screens lines but proved
  no "later flow": ios-full-workout runs in the workout job, not after first-screens; its workout job was also red from
  a cloud fault (R-731 small iPhone: Maestro's driver did not start, simulator "Waiting on System App"). CI run
  49948154155 started on the proof branch and had finished (success) before it was seen, so it was not cancelled.
  proof/ios-second-try deleted (remote and local).
- [x] 6.5 After verify, the landing robot lands land/flaky-fence; read the robot's run (run id) and the first main CI after it.
  Done 18 Dec 2026: robot run 50230720270 landed main 3e774dd16 -> 9ff3b0185 (one squashed commit; own fault ids TF-119 to 121 and TF-135 to 137, renumbered from TF-123 to 125 because main's TF-123 is another fault). Pre-land CI 50229302279 green on 9ff3b0185. Phones for change key c8ea848635e1: Android default 50012002281 (green on re-run 2, TF-136, cloud), Android owner 50012005385 (green), iPhone 50012009862 (green on re-run 4, TF-137, cloud). First main CI after it: 50231443147 on 0575734cf, green.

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

- 2.5 is blocked (build chat 07c378ff, 17 Dec 2026): iPhone whole run 49861271417. Attempt 1: join green
  ("Every flow ran and passed (second tries: 0 FLAKY lines)"); launch, workout, gym, plus got no Mac (GitHub: "not
  acquired by Runner ... even after multiple attempts"), a cloud delay, not a test fault. Attempt 2: gym green; plus
  RED; launch and workout again got no Mac. The plus red: the Verdict step names "- FAILED: ios-r899-plus (step
  r899_plus)"; log line "plus-life (life) failed (exit 1)" at the assert "^Your plan$|^Get MettleUp Plus$|..." after
  Home and back after 90 s. The picture shows the Workout tab: the app was ended in the background and started fresh
  (new app process 97464, no crash report). I cannot prove why it was ended (simulator memory, or an app crash with no
  report), so the row is TF-118 UNKNOWN, not WRONG_TEST or APP_BUG. Attempt 4 re-runs launch, workout and plus.
  Question: what verdict and action for plus-life? Option A: if attempt 4 passes plus-life, call TF-118 CLOUD-like
  "simulator ended the app" and keep the flow as is (no change in this branch). Option B: treat it as WRONG_TEST: the
  flow assumes iOS keeps the app alive 90 s in the background, which iOS does not promise; change step 1 to accept the
  Workout tab after a fresh start, or shorten the wait (a test change in this branch, plus a time-lost row). Pick: B,
  since a real iPhone can also end the app; but the flow is R-899 money-screen proof, so the planning chat decides.
  Answer: (planning chat 934d14cf, 17 Dec 2026) neither A nor B; do not change the flow in this branch (plus-life is
  the R-899 money-screen proof). If attempt 4 passes plus-life, TF-118 is CLOUD (the simulator ended the app in the
  background); if it fails the same way, keep UNKNOWN with the second run id; go on with 6.2 to 6.5 either way.
  Result: attempt 4 passed plus-life ("ok plus-life (life)"), so TF-118 is CLOUD and the flow is unchanged.

- CI red on f55f519dd (build chat 07c378ff, 17 Dec 2026): CI run 49925303517, check "test_the_committed_log_is_valid"
  ("234 != 235"): a run id may be in only one fault-log row, and TF-118 (plus-life, CLOUD) and TF-119 (rest-alert-denied,
  WRONG_TEST, fixed 704564d2d) both name run 49861271417 (different attempts of one run). The fix itself is proven: iPhone
  trial 49925314281 (ios-rest-alert, ios-full-workout) green. Option A: remove row TF-118 and move its text to
  other-time-lost.md as a cloud delay (a CLOUD red is not a test fault; TF-119 keeps the run). Option B: one row for the
  run with both findings (mixes a CLOUD and a WRONG_TEST verdict). Option C: let a run be in two rows when the attempts
  differ (a change to a check: owner's yes). Pick: A.
  Answer: (planning chat 934d14cf, 17 Dec 2026) A, with this reason. The fault log keeps ONE row per red run: its
  hours count once, and test_test_faults.py refuses a run id in two rows. CLOUD rows themselves are allowed (CLOUD is
  one of the log's verdicts); a run whose only red is a cloud fault keeps a CLOUD row. Run 49861271417 ended red on
  attempt 6 because of the wrong test, so TF-119 owns the run. The cloud red of attempt 2 (plus-life) goes to
  docs/TIME-LOST/other-time-lost.md, where cloud delays belong. TF-119's lock stays owed:R-1066; the planning chat
  plans the guard for short waits on late screens as its own change, to land before 24 Dec.

- After verify (build chat 07c378ff, 17 Dec 2026): verify.md has 0 FAIL and 3 NOT PROVEN rows, all built as the plan
  says but never run: (1) the iPhone second try after a reinstall (no unprotected flow went red once in any run), (2)
  the "DID NOT RUN" verdict after a failed setup step, (3) Test Lab "Not tested" (waits for TEST_LAB_READY, as planned).
  Also: the spec scenario "A flow fails in a whole run" says ios-gate-qr fails "on both tries", but *gate* is on
  IOS_NO_RETRY (one try); the code is right, the scenario words need fixing before archive. Two money specs
  (owner-sell.spec.mjs, collections.spec.mjs) are outside the protected list, as the plan lists it.
  Question: land now (6.5) with (1) and (2) proven later, or prove (1) first? Option A: land now; plan a trial with a
  throwaway flow that fails only on its first try, as its own small change. Option B: before landing, add that throwaway
  flow to this branch, run one iPhone trial, then remove it (about 1.5 h, one more CI run). Pick: B, since the second
  try is the most complex new code and no run has proven it; but the plan did not list it, so the planning chat decides.
  Answer: (planning chat 934d14cf, 17 Dec 2026) B, on a throwaway branch: task 6.4a. (2) and (3) land NOT PROVEN;
  verify.md names what proves each one later. Fix the spec words of "A flow fails in a whole run" in the same push.

Build notes (decisions made from the plan's own words, no question needed):
- 1.1 protected specs: ci.yml's "Admin journeys" comment names journeys, not files. Sell, collect, cancel a receipt,
  renew = money.spec.mjs (J2-J5); import + undo = desk.spec.mjs (J9) and import.spec.mjs (J18-J19, payment imports);
  load demo / erase = settings.spec.mjs (J10b). Globs written as **/<file> so they match from any folder.
- 1.4 and the CI step use python3 (the other CI steps do; the runner's plain "python" is not promised).
- 2.2 the IOS_NO_RETRY patterns are matched against the flow name with and without its "ios-" start, so the plan's
  r878-camera-b protects ios-r878-camera-b; the pattern loop turns off file-name globbing.


- Open (builder, 17 Dec 2026, after 6.4a; blocks 6.5): CI 49977709724 green and Land 49977709702 green on ab5ba622b,
  but the robot holds land/flaky-fence: "wait ... phones [0d7300de3f97]: android-default fail (run 49940420957),
  android-owner pass (run 49940423977), ios fail (run 49940427270)". The phone hash is unchanged since 7a7839b4a, so
  the robot keeps these results.
  - ios 49940427270: build cancelled, "not acquired by Runner of type hosted" (no Mac; cloud).
  - android-default 49940420957, 3 red jobs:
    - 7-uat-d 153938156175: part UATR637 (uat-rel-r637-card-row.yaml), label "APP BUG ... the screen shows text 'Skip
      rest', which the flow says must not show": the flow taps "Skip rest" (line 235) and it is still there 10 s later.
      This is AFTER `sub-inuse-close.yaml` (TF-119 changed its optional wait from 2 s to 5 s); "Skip rest" was already
      found visible after that step, so I do not think TF-119 caused it, but I have not proven it.
    - 2-gym-backup 153938156125: "PART U1014 FAILED TWICE" (uat-r1014-declined.yaml) plus crash-scan lines
      "[ForgeErr] our server address https:...".
    - 5-uat-b 153938156051: crash scan "CAUGHT ERROR (UATR438B) ... '[ForgeErr] profile photo: start check failed'".
    None of these parts are in this change's files except the shared sub-inuse-close.yaml.
  Question: how do I get 6.5 unblocked? Option A: re-run only the failed jobs of 49940420957 and re-run 49940427270
  (about 1 to 2 h of cloud), then read them; if a part is red again, it gets a fault row and comes back here.
  Option B: first write a fault row for each red part from the logs above, then re-run. My pick: A (cheapest; the
  reds look unrelated to this change, and a second red still gets its row).
  Answer: (planning chat 934d14cf, 17 Dec 2026) A, then label. Re-run only the failed jobs of 49940420957 (Android
  default) and 49940427270 (iPhone) now. When they end: one fault row per red in docs/qa/test-faults.jsonl, one row
  per run id. The iPhone no-Mac = CLOUD. Each Android red that passes on the re-run: WRONG_TEST or CLOUD, with the log
  line as evidence. A red that fails again: check whether this change touched that flow's path (git diff
  origin/main...land/flaky-fence on run-device-qa.sh and the flow). If it did, it is this change's bug: fix it before
  landing. If it did not, it is UNKNOWN with both run ids, it does not block this change, and it goes on the fix list.
  Log the re-run time in docs/TIME-LOST (faulty-test reds in time-lost-to-faulty-tests.md, no-Mac in
  other-time-lost.md). Then land.
  Done (builder, 17 Dec 2026): re-runs read. iPhone 49940427270 attempt 2: launch red (ios-rest-alert, -open,
  -closed); gym and workout green. Cause: this change. TF-119's 5 s wait in the shared In use close step made each
  round of sub-ios-rest-short.yaml's "15 seconds less" loop take about 15 s, and the 90 s rest ran out. Fixed in
  357fb16e9: the shared steps (iPhone and Android) wait 2 s again; ios-rest-alert-denied waits 5 s for In use
  itself, once. Fault row TF-120 (WRONG_TEST, flow-timing); TF-119's fix now points to 357fb16e9. Android
  49940420957 attempt 2: 5-uat-b and 7-uat-d green; 2-gym-backup U1014 red again (uat-r1014-declined.yaml, not on
  this change's path): TF-121 UNKNOWN, on the fix list (a verdict is due by 19 Dec 2026 or pushes to land/ and main
  are held). Time in docs/TIME-LOST. The new phone hash makes the robot run the phones again; their ids go in 6.5.
