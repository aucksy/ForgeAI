# Design: faster-check

Measured on 16 Dec 2026 (run 49861256399, job `check`, 34 min 48 s; run 49858004030 took 38 min 44 s): lints about
3 min; npm ci 44 s; promise ratchet 45 s; unit tests (mobile) 176 s, 171 s and 175 s (UTC, India, New York); panel
typecheck, tests, build about 70 s; page crawl 109 s (Playwright install about 20 s of it); admin journeys 1,125 s
(454 tests, 2 workers, 2,220 test-seconds). The `database` job took 1 min 28 s and `razorpay-test-mode` 19 s (same
run). No branch protection or ruleset names a required check (`gh api repos/aucksy/ForgeAI/rulesets` is empty), so
new job names need no setting.

## Decisions

1. **Parallel jobs.** `check` keeps only the quick steps (everything before "Set up Node", then "Set up Node" without
   the npm cache, then "Help library covers every screen"). The heavy steps move, unchanged in name and command, into
   `mobile`, `mobile-zones`, `panel` and `journeys`. Each heavy job does its own checkout, Node 22, `npm ci` and
   exercise pictures (about 1 minute). Expected wall time: about 8 to 10 minutes. That is an estimate from the step
   times above (a journeys part: about 1.5 min set-up plus 2,220 / 6 test-seconds; mobile-zones: about 1 min plus 2 x
   3 min), not a measurement: task 6.1 measures every job and the queue time, and a run over 13 minutes fails it (was 12; planning chat decision, 17 Dec 2026). The promise is each job's own time with free machines (planning chat decision, 18 Dec 2026): the start-to-end time also holds the wait for a free machine, a separate problem.
2. **Heavy-job rule.** Every heavy job has `needs: [scope, inherit]` and the database job's `if:` (a light push whose
   last full run passed skips them; they show "skipped", never green). The `HEAVY` env switch of `check` goes away.
   Inside a job, a step after the set-up runs even after an earlier failure (R-920), with the same
   `steps.install.outcome == 'success'` rule as today.
3. **Mobile split in 2, not 3.** `mobile` (UTC suite plus typecheck, promise ratchet, Expo doctor: about 5.5 min) and
   `mobile-zones` (India and New York: about 7 min). Both end before the journeys parts; a third job would save
   nothing and take one more of the 20 jobs GitHub runs at once for the whole account (every repo together).
4. **Admin journeys in 3 parts.** `npx playwright test --shard=N/3` with a matrix `shard: [1, 2, 3]` and
   `fail-fast: false`: about 7.7 minutes. The config has `fullyParallel: true`, so Playwright splits by test, and
   every test runs in exactly one part. Each part builds the panel itself (16 s), because `vite preview` serves the
   build. Workers stay at 2 per machine (the config's CI value). The protected and second-try projects of
   flaky-fence keep their rules. 4 parts would save about 1.5 minutes and take one more machine: at most 9 machines
   run at once for one build check (check, mobile, mobile-zones, panel, 3 journeys parts, database, razorpay), so two
   build checks side by side still fit in the account's 20 (plan review B4).
5. **Downloads keep their names.** The panel job uploads `dashboard-dist` only when every panel step before it
   passed (`if: success()`, as today's step did with `env.HEAVY == 'true'`); the deploy and the light-push carry-over
   take it by that name. Each journeys part uploads `dashboard-uat-pictures-N` and, after a failure,
   `admin-journeys-traces-N`; the job `journeys-pictures` (`if: !cancelled()` and journeys not skipped) joins them
   into `dashboard-uat-pictures` and `admin-journeys-traces` with `actions/upload-artifact/merge@v4`. Both joins set
   `include-hidden-files: true` (the parts' folder `.results` starts with a dot); the traces join sets
   `separate-directories: true`, because every part has its own `results.json`. The join is not a check:
   `continue-on-error`, and a failed join leaves the 3 part downloads.
6. **A newer push stops the older check, on land/ branches only.** Workflow `concurrency` group
   `ci-<ref>` for refs under `refs/heads/land/` with `cancel-in-progress: true`; every other run gets the group
   `ci-run-<run id>`, so a main, tag or pull request run is never stopped or dropped (the release check and the
   red-main guard read main's runs). The robot reads only the branch head's runs, so a stopped older run changes no
   decision.
7. **Notes pushes run the check that reads them.** The fault-log test (`test_test_faults.py`) leaves the R-898 step
   and becomes the step "Test-fault log rows are valid (R-928)"; the robot and pre-push self-tests become "Landing
   robot and pre-push self-tests (R-929)"; "Live claims match the store" moves before "Set up Node". In
   prepush_fast.py a `READS` map names the files 4 steps read (the fault log, the store claims, the cards, the
   fixed-dates allow list), and `pick_steps` runs such a step whenever the push changes one of them, whatever its time
   on the laptop, up to `READS_CAP_S` = 120 seconds; a slower one is left to land CI with a note. `NAMED_NOT_READ`
   lists the docs/ paths a quick step's script names but whose change cannot turn it red (ci_scope.py's list of
   files code reads; release.py's pause file). A self-test reads every quick step's own scripts and fails on a docs/
   path that is in neither map, so a new one is a choice, never a gap (plan review B7, B8).
8. **R-895 journeys: a note only where the robot runs them.** `gate()` gets `journeys=True` (the library keeps its
   behaviour and its tests). The new pure `robot_runs_journeys(ref, event, tip)` says True only for a land/ branch
   that is not a release branch and whose tip has no "Phones-skip:" or "Fixes red:" line (the robot's own rules,
   imported from land.py), and for `refs/heads/main` with event `workflow_dispatch` (the robot's re-check of a commit
   it landed; that commit passed this check on its land branch). Then the build check calls `gate(...,
   journeys=False)` and lists `journeys_reached(...)` as a note: "The landing robot runs them on this land branch
   before it lands (R-1067)". Everywhere else (a release branch, a skip line, a direct push to main, any other
   branch) the journeys clause still fails, with the old "Journeys-checked:" fix text (plan review A1). Every path
   that can reach a journey (apps/mobile/src/, apps/dashboard/src/, apps/mobile/qa/, .maestro/ios/) starts the
   robot's phone tests (land.py `PHONE_DIRS`; a self-test pins it), and the robot's plan names the same journeys
   (flows_to_check.py `--json` uses `journeys_reached`). The words check and the unit-test pin check still fail
   everywhere.
9. **Robot API budget.** `api()` keeps a per-run memo of GET answers (emptied at the start of each sweep and after any
   write), counts calls and reads `X-RateLimit-Remaining`; `fresh=True` reads again (`journeys_busy()` uses it,
   because another robot run may have just started a journeys run). `branch_runs()` reads the 100 newest runs of a
   workflow once for every branch, and asks for one branch alone when that branch has none there or `alone=True`.
   `phones_state()` reads, for a workflow no item of the branch uses, only the shared list (old-key runs there are
   still cancelled); before an item is started (read as missing or cancelled once), it asks GitHub for the branch's
   own runs of that workflow, so a run older than the newest 100 is never started twice. Only when fewer than 300
   calls are left this hour is a branch with no push for 72 hours "parked": robot runs started by a push or a run's
   end skip it, the timer runs (event `schedule`) read it, a release branch is never parked. With calls to spare
   nothing is parked, because GitHub may drop or delay a timer run (plan review B1). Under 100 calls left a robot run
   starts no phone run (landing, rebasing and cancelling older runs go on). Every robot report ends with "GitHub API:
   N calls in this robot run, M left this hour", also when it stops on an error.
10. **Timer set to every 15 minutes.** land.yml `cron: '7,22,37,52 * * * *'`: a robot run GitHub does not start
    (critic C1 of phones-before-landing: the token's chain rules) is made up for at the next timer run. GitHub may
    start a timer run late or drop it when busy, so nothing relies on its exact minute. With the memo, 4 timer runs
    an hour cost fewer calls than 2 did before.
11. **Not built:** landing several branches together; a warn-only trial for new checkers (proposal, Mentor view).

## Source of truth and refresh

ci.yml is the only source of the checks; prepush_fast.py reads its quick steps from it (R-993), and
test_cloud_checks_guard_main.py pins the heavy jobs and every old step name. land.py reads GitHub's runs lists once
per robot run; a robot run starts at every push to a land/ branch, at the end of every build check and phone run, and
at the timer (set to every 15 minutes).

## Android and iPhone

No app change: no Android or iPhone screen, build or test flow changes. The Android and iPhone phone tests that
phones-before-landing starts are unchanged; only how often the robot reads their lists changes.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| ci.yml `check` job | prepush_fast.py (reads its quick steps), the red-main guard hook (names failed jobs) | still works: the pre-push check runs the same quick steps plus the 2 new ones, read from ci.yml | test_prepush_fast.py DerivedFromCi and ReadsWhatThePushChanges |
| ci.yml heavy steps, now jobs | the release check (phone_gate.py reads the run's conclusion), card_fill.py G4 proof, ci_scope.py run_kind | still works: a red step in any heavy job makes the CI run red; a light push still shows its heavy work as skipped | test_cloud_checks_guard_main.py test_1 and FasterCheck; the CI runs of tasks 6.1 and 6.5 |
| `dashboard-dist` download | the deploy (wrangler deploy of the built panel), the `inherit` job of a light push | still works: the panel job uploads it under the same name, only after every panel step passed; a light push carries it over | test_downloads_keep_their_names, test_the_deploy_takes_only_a_build_whose_panel_checks_passed; the light-push run of task 6.5 |
| `dashboard-uat-pictures` download | people and chats reading UAT pictures (the e2e specs name it) | still works: one download of that name after the join | test_downloads_keep_their_names; the artifact list of task 6.1 |
| ci.yml concurrency | the robot's verdict (head runs only), main's runs (release check, red-main guard) | still works: main, tag and pull request runs are never stopped | test_only_a_land_branch_stops_its_own_older_run; task 6.2 |
| flows_to_check.py `gate()`, `main()` | the R-895 step of `check`; the library tests of test_flows_gate.py | still works: a push that removes words a flow expects still fails; a push to main, a release branch or a tip with a skip line that reaches a journey still fails without "Journeys-checked:" | test_flows_gate.py FasterCheckJourneys, Journeys and Words |
| land.py `api()`, `branch_runs()`, `phones_state()`, `sweep()` | every land/ branch; phones-before-landing's phone plan | still works: a fresh branch lands as before; a release branch is never parked; with calls to spare nothing is parked | test_land.py FasterCheckRobot and every earlier class |
| land.yml timer | the robot's safety sweep | still works: one robot at a time (group land), now set to every 15 minutes | test_land.py self-test in land.yml; task 6.3 robot log |
| prepush_fast.py `pick_steps()` | every push from the laptop (the pre-push hook) | still works: a step over 60 s that reads nothing the push changed is still left to land CI | test_prepush_fast.py PickSteps and ReadsWhatThePushChanges |
| docs/system-map/features.json F-server-602 | the system map and the OpenSpec archive check | still works: test_system_map.py passes; the feature names the parallel jobs | test_system_map.py |

## Who sees what

| Role | What they see | What they can do |
|---|---|---|
| Owner | changes land about 25 minutes sooner; nothing new on any screen | nothing new |
| Claude chat (branch owner) | a build check of about 8 to 10 minutes, with jobs check, mobile, mobile-zones, panel, journeys (1 of 3) to journeys (3 of 3); an older run of its branch shown "cancelled" after a newer push; on a land branch the robot tests, the journeys its push reaches listed as a note | push again; read the failed job's name in the robot's RED line |
| Landing robot | the same verdicts; its report ends with the API call count; parked branches listed when calls run low | land, rebase, start phone runs (not under 100 calls left), cancel older phone runs (always) |
| Release check and deploy | the CI run's conclusion and the `dashboard-dist` download, as before | as before |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A heavy job goes red on a land branch | the branch's owner chat | `**<branch>: RED** ... failed: journeys (2 of 3)` (the job name) | the land.yml run log and summary | at the robot run the CI run's end starts (minutes), else at the next timer run |
| A newer push stops the older check | the branch's owner chat | the older CI run "cancelled"; the newer one running | the Actions run list | at once |
| A push with "Phones-skip:" reaches a journey | the branch's owner chat | the R-895 step red with `journey J4 checks what you changed` and the "Journeys-checked:" fix text | the CI run's log and summary | at the end of the build check |
| The API budget runs low | the branch's owner chat | `<branch>: phone runs start at a later robot run: GitHub API budget low (N calls left this hour)` | the land.yml run log | at that robot run; the next robot run tries again |
| A branch is parked | its owner chat | `Parked (no push for 72 h and N GitHub API calls left this hour; the next timer run reads them): <branches>` | the land.yml run log | only when under 300 calls are left, at robot runs that are not timer runs |

## Code for task 1.1 (ci.yml edit script)

Run from the repo root: `python <saved file> .github/workflows/ci.yml`. Checked by the plan owner on ci.yml at 4219ea48a: yaml parses, no step and no command line of the old `check` job is lost (only comments move and the journeys line gains `--shard`), prepush_fast.py reads the quick steps from it.

```python
"""faster-check (R-1068) task 1.1: split ci.yml's `check` job. Usage: python c3_ci_edit.py .github/workflows/ci.yml
Exit 2 (nothing written) when an anchor is missing or not unique: then stop and write it under Open from build."""
import sys

P = sys.argv[1]
t = open(P, encoding="utf-8").read()


def one(old, new):
    global t
    n = t.count(old)
    if n != 1:
        print(f"anchor found {n} times (want 1): {old[:80]!r}")
        sys.exit(2)
    t = t.replace(old, new)


def cut(start, end):
    """Remove from `start` (included) to `end` (kept); return the removed text."""
    global t
    if t.count(start) != 1 or t.count(end) != 1 or t.index(start) > t.index(end):
        print(f"cut anchors wrong: {start[:60]!r} .. {end[:60]!r}")
        sys.exit(2)
    i, j = t.index(start), t.index(end)
    gone = t[i:j]
    t = t[:i] + t[j:]
    return gone


CONCURRENCY = """  workflow_dispatch:

# F406 part 3 (faster-check, R-1068): on a land/ branch a newer push stops the older build check of that branch (its
# commit can never land). Every other run has a group of its own, so no main, tag or pull request run is ever stopped.
concurrency:
  group: ${{ startsWith(github.ref, 'refs/heads/land/') && format('ci-{0}', github.ref) || format('ci-run-{0}', github.run_id) }}
  cancel-in-progress: true

jobs:
"""

HEAVY_IF = ("${{ !cancelled() && (needs.scope.outputs.level != 'light' || (needs.inherit.result == 'success' && "
            "needs.inherit.outputs.ok != 'true')) }}")

FAULT_AND_ROBOT_STEPS = """      # R-928 (F406 part 3, R-1068): the test-fault log's tool, and every committed row valid (fixed verdicts and
      # causes, fix + lock). Its own step, so the pre-push check runs it on every push that changes the log (on 16 Dec
      # a wrong row reached main inside a step the laptop leaves to land CI). Seconds.
      - name: Test-fault log rows are valid (R-928)
        if: ${{ !cancelled() && steps.checkout.outcome == 'success' }}
        run: python3 -m unittest discover -s scripts/ci -p 'test_test_faults.py'

      # R-929 / R-993 / F406: the landing robot's rules (and the guard that every workflow a push to main starts is
      # still started after a robot landing), the pre-push hook that runs every quick step of this job (read from this
      # file), the panel second try and the iPhone flow steps the simulator ignores. Seconds.
      - name: Landing robot and pre-push self-tests (R-929)
        if: ${{ !cancelled() && steps.checkout.outcome == 'success' }}
        run: |
          python3 -m pip install --quiet pyyaml || true
          python3 -m unittest discover -s scripts/ci -p 'test_land.py'
          python3 -m unittest discover -s scripts/ci -p 'test_prepush_fast.py'
          python3 -m unittest discover -s scripts/ci -p 'test_test_trust.py'
          python3 -m unittest discover -s scripts/ci -p 'test_ios_flow_lint.py'

      # R-898 (owner, 4 Dec 2026: "optimize everything")"""

R898_OLD_TAIL = """          # R-928: the test-fault log's tool, and every committed row valid (fixed verdicts and causes, fix + lock).
          python3 -m unittest discover -s scripts/ci -p 'test_test_faults.py'
          # F406 part 1: the panel second try (projects, FLAKY lines) and the iPhone flow steps the simulator ignores.
          python3 -m unittest discover -s scripts/ci -p 'test_test_trust.py'
          python3 -m unittest discover -s scripts/ci -p 'test_ios_flow_lint.py'
          # R-993: the pre-push hook runs every quick step of this job, read from this file.
          python3 -m unittest discover -s scripts/ci -p 'test_prepush_fast.py'
          # R-929: the landing robot's rules, and the guard that every workflow a push to main starts is still started
          # after a robot landing.
          python3 -m pip install --quiet pyyaml || true
          python3 -m unittest discover -s scripts/ci -p 'test_land.py'
"""

LIVE_CLAIMS = """      # R-667 (family D-01): a backlog row may say Live + "Released in vX" only when Google Play really serves vX
      # to every member (docs/release/store-truth.json, written only by store-truth.yml from the public Play page
      # and Play's track list). A missing, stale or unknown store read is a notice and passes. Seconds. It runs even
      # after a failure, so a wrong claim never hides the other checks' results; it sits before "Set up Node", so
      # the pre-push check runs it on every push that changes the tracker (F406 part 3, R-1068).
      - name: Live claims match the store
        if: ${{ !cancelled() && steps.checkout.outcome == 'success' }}
        run: |
          python3 -m unittest discover -s scripts/ci -p 'test_store_truth.py'
          if [ -f scripts/ci/store_truth.py ]; then python3 scripts/ci/store_truth.py --check-claims; fi

"""

SETUP = """    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Set up Node
        uses: actions/setup-node@v4
        with:
          # 22 (23 Oct 2026): on Node 20 the Anthropic SDK call in deploy/panel/aiMatch.test.mjs never settles.
          node-version: 22
          cache: npm
      - name: Install JS dependencies
        id: install
        run: npm ci
      - name: Exercise pictures (RepDB, fetched at build time)
        id: pictures
        if: ${{ !cancelled() && steps.install.outcome == 'success' }}
        uses: ./.github/actions/exercise-pictures
"""

OK = "${{ !cancelled() && steps.install.outcome == 'success' }}"
BUILT = "${{ !cancelled() && steps.install.outcome == 'success' && steps.pictures.outcome == 'success' }}"

JOBS = f"""  # F406 part 3 (faster-check, R-1068, 17 Dec 2026; owner, 16 Dec: "Everything should be optimized to take least amount
  # of time during these cloud runs ... without compromising the accuracy"): the heavy checks ran inside `check`, one
  # after another (35-39 minutes). Each heavy part is now its own job, all at the same time (about 8 to 10 minutes). Every
  # step keeps its name, its command and its rule. `if:` is the database job's: a light push whose last full run
  # passed skips them (shown "skipped", never green); any other push runs them all. A step still runs after an
  # earlier failure in its job (R-920), as long as the setup it needs succeeded.
  mobile:
    needs: [scope, inherit]
    if: {HEAVY_IF}
    # Pinned 10 Nov 2026: ubuntu-latest moved to 26.04 (see `check`).
    runs-on: ubuntu-24.04
    timeout-minutes: 30
{SETUP}
      # Audit toolkit pick 4 (15 Oct 2026): type-aware ESLint for promise errors nobody sees
      # (never awaited, async handler whose rejection is dropped, empty catch). The count per
      # workspace may only go down (scripts/ci/promise_baseline.json).
      - name: Promise ratchet
        if: {OK}
        run: node scripts/ci/promise_ratchet.mjs

      # Audit v2 B3 (16 Oct 2026): Expo's own project check (duplicate native modules, SDK
      # regressions, config drift). WARN only for now: it never fails the build; what it finds is
      # printed here and as warnings on the run page. The plan's next step makes it fail.
      - name: Expo doctor (mobile, warn only)
        if: {OK}
        working-directory: apps/mobile
        continue-on-error: true
        timeout-minutes: 10
        run: |
          if npx --yes expo-doctor > "$RUNNER_TEMP/expo-doctor.txt" 2>&1; then
            cat "$RUNNER_TEMP/expo-doctor.txt"
            echo "expo-doctor: every check passed"
          else
            cat "$RUNNER_TEMP/expo-doctor.txt"
            echo "::warning::expo-doctor: $(grep -c '^✖' "$RUNNER_TEMP/expo-doctor.txt") check(s) failed (warn only, see the 'Expo doctor' step's log)"
            grep '^✖' "$RUNNER_TEMP/expo-doctor.txt" | sed 's/^✖ */::warning::expo-doctor: /' || true
          fi

      - name: Typecheck (mobile)
        if: {OK}
        working-directory: apps/mobile
        run: npm run typecheck

      - name: Unit tests (mobile)
        if: {OK}
        working-directory: apps/mobile
        run: npm test

  # Time-zone matrix (audit QA-14 / H12). The runner is UTC; members are in India
  # (+5:30, a half-hour offset) and a daylight-saving zone catches DST bugs that neither
  # UTC nor IST can. Same suite. A test red in only one of these is a real date bug, not a flake.
  mobile-zones:
    needs: [scope, inherit]
    if: {HEAVY_IF}
    runs-on: ubuntu-24.04
    timeout-minutes: 30
{SETUP}
      - name: Unit tests (mobile, TZ=Asia/Kolkata)
        if: {OK}
        working-directory: apps/mobile
        env:
          TZ: Asia/Kolkata
        run: npm test

      - name: Unit tests (mobile, TZ=America/New_York)
        if: {OK}
        working-directory: apps/mobile
        env:
          TZ: America/New_York
        run: npm test

  # The admin panel (CRM), its Workers and HQ: typecheck, unit tests, the build the deploy takes, and the page crawl.
  panel:
    needs: [scope, inherit]
    if: {HEAVY_IF}
    runs-on: ubuntu-24.04
    timeout-minutes: 30
{SETUP}
      - name: Typecheck (dashboard/CRM)
        if: {OK}
        working-directory: apps/dashboard
        run: npm run typecheck

      # Money maths, calendar maths, membership state and the storage adapter.
      - name: Unit tests (dashboard/CRM)
        if: {OK}
        working-directory: apps/dashboard
        run: npm test

      # Launch H7 (21 Oct 2026): the panel Worker's own code ("Send feedback", deploy/panel).
      - name: Panel Worker tests
        if: {OK}
        # Node 22 takes files, not a folder (a folder is run as a script and fails).
        # #34 alerts: the outage and crash watch scripts (.github/workflows/watch.yml) run with them.
        # Backup (3 Nov 2026): the restore file maker (scripts/backup); the real round trip is the database job.
        run: node --test deploy/panel/*.test.mjs scripts/watch/*.test.mjs scripts/backup/*.test.mjs

      # ForgeAI HQ (#51): the system owner's panel Worker (sign-in, API, clean-up) and its page logic.
      - name: HQ Worker and page tests
        if: {OK}
        run: node --test deploy/hq/*.test.mjs apps/hq/test/*.test.mjs

      # A build failure here is a shipping failure — the CRM is served as static
      # files, so `vite build` succeeding IS the deployability check.
      - name: Build (dashboard/CRM)
        id: build
        if: {BUILT}
        working-directory: apps/dashboard
        run: npm run build

      # Owner rule (nothing heavy on his laptop): the deploy takes this built copy, so the laptop
      # only uploads it (deploy/panel: npx wrangler deploy). Small; kept 3 days. A light push's `inherit` job
      # carries it over under the same name. Only when every panel step before it passed (plan review B2).
      - name: Keep the built dashboard for the deploy
        if: success()
        uses: actions/upload-artifact@v4
        with:
          name: dashboard-dist
          path: apps/dashboard/dist
          retention-days: 3

      # Audit toolkit pick 9 (15 Oct 2026): every panel page of a demo gym at 390 px and 1280 px,
      # dark theme; fails on a page error, console error, sideways overflow or a critical axe finding.
      - name: Panel crawl (every page, phone + computer, dark theme)
        if: ${{{{ !cancelled() && steps.build.outcome == 'success' }}}}
        working-directory: apps/dashboard
        run: |
          bash ../../scripts/ci/install_playwright.sh
          node scripts/crawl.mjs

  # UAT work package 5 (17 Oct 2026): the admin app driven the way an owner and a front-desk
  # person use it on a phone (390 x 844, touch, en-IN, India time, clock fixed at 17 Oct 2026
  # 10:00). Real taps and typing on the real forms: sell, collect, cancel a receipt, renew,
  # freeze, enquiries, expenses, check-in, import + undo, load demo / erase, staff limits,
  # receipt. The server is faked like the crawl (apps/dashboard/e2e/support.mjs).
  # F406 part 3: 3 parts on 3 machines (Playwright --shard; the config runs every test on its own, fullyParallel), each
  # with its own build of the panel. Every test runs in exactly one part (test_cloud_checks_guard_main.py pins it).
  journeys:
    needs: [scope, inherit]
    if: {HEAVY_IF}
    name: journeys (${{{{ matrix.shard }}}} of 3)
    runs-on: ubuntu-24.04
    timeout-minutes: 30
    strategy:
      fail-fast: false
      matrix:
        shard: [1, 2, 3]
{SETUP}
      - name: Build (dashboard/CRM)
        id: build
        if: {BUILT}
        working-directory: apps/dashboard
        run: npm run build

      - name: Admin journeys (phone, real forms)
        if: ${{{{ !cancelled() && steps.build.outcome == 'success' }}}}
        working-directory: apps/dashboard
        run: |
          bash ../../scripts/ci/install_playwright.sh
          npx playwright test --shard=${{{{ matrix.shard }}}}/3

      # F406 part 1 (flaky-fence-honest-results, 16 Dec 2026): an unprotected panel test gets one second try in CI
      # (apps/dashboard/playwright.config.mjs, project "panel"); each pass on that try is listed here as FLAKY.
      - name: Panel tests that passed on the second try
        if: always()
        run: python3 scripts/ci/playwright_flaky.py apps/dashboard/e2e/.results/results.json

      - name: Admin journeys - traces of a failure
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: admin-journeys-traces-${{{{ matrix.shard }}}}
          path: apps/dashboard/e2e/.results
          retention-days: 3
          if-no-files-found: ignore
          # The folder's name starts with a dot: without this nothing was ever uploaded (17 Oct 2026).
          include-hidden-files: true

      # Owner rule R-314 (3 Nov 2026): UAT pictures of every changed owner screen, phone and computer,
      # for a person to read (e2e/launch-uat.spec.mjs writes them). Kept whether the run passed or not.
      - name: Admin journeys - UAT pictures
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: dashboard-uat-pictures-${{{{ matrix.shard }}}}
          path: apps/dashboard/e2e/.results/uat
          retention-days: 7
          if-no-files-found: ignore
          include-hidden-files: true

  # F406 part 3: the 3 parts' pictures (and, after a failure, traces) become one download each, under the names the
  # specs and people use: dashboard-uat-pictures and admin-journeys-traces. Not a check: a failed merge leaves the
  # 3 part downloads in place. Each trace part keeps its own folder (its results.json would clash).
  journeys-pictures:
    needs: journeys
    if: ${{{{ !cancelled() && needs.journeys.result != 'skipped' }}}}
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - name: One set of UAT pictures (dashboard-uat-pictures)
        continue-on-error: true
        uses: actions/upload-artifact/merge@v4
        with:
          name: dashboard-uat-pictures
          pattern: dashboard-uat-pictures-*
          retention-days: 7
          include-hidden-files: true
          delete-merged: true
      - name: One set of failure traces (admin-journeys-traces)
        if: needs.journeys.result == 'failure'
        continue-on-error: true
        uses: actions/upload-artifact/merge@v4
        with:
          name: admin-journeys-traces
          pattern: admin-journeys-traces-*
          retention-days: 3
          include-hidden-files: true
          separate-directories: true
          delete-merged: true

"""

# 1. concurrency, right after the `on:` block
one("  workflow_dispatch:\n\njobs:\n", CONCURRENCY)
# 2. check: no HEAVY switch any more
one("""    runs-on: ubuntu-24.04
    env:
      # R-887: 'false' only when the last full run, whose code this is, passed (see `scope` above).
      HEAVY: ${{ needs.scope.outputs.level != 'light' || needs.inherit.outputs.ok != 'true' }}
""", """    runs-on: ubuntu-24.04
    # F406 part 3 (faster-check, R-1068): only the quick checks run here (about 3 minutes); the heavy ones are the jobs
    # mobile, mobile-zones, panel and journeys below, at the same time.
""")
# 3. the R-898 step: the fault-log test and the robot's self-tests become their own steps, before it
one(R898_OLD_TAIL, "")
one('      # R-898 (owner, 4 Dec 2026: "optimize everything")', FAULT_AND_ROBOT_STEPS)
# 4. Live claims: out of the end of the job ...
cut("      # R-667 (family D-01): a backlog row may say Live", "  # Audit toolkit pick 6 (15 Oct 2026)")
# 5. ... the heavy steps out of `check` ...
cut("      - name: Install JS dependencies\n", "  # Audit toolkit pick 6 (15 Oct 2026)")
# 6. ... Live claims in again after the stale-test guards (before Set up Node), and no npm cache where nothing installs
one('          python3 scripts/ci/fixed_dates_guard.py --base "$base"\n\n',
    '          python3 scripts/ci/fixed_dates_guard.py --base "$base"\n\n' + LIVE_CLAIMS)
one("          node-version: 22\n          cache: npm\n\n      # R-319 item 10",
    "          node-version: 22\n\n      # R-319 item 10")
# 7. the help-coverage step is the last of `check` now: one blank line, then the new jobs before the database job
one("        run: node scripts/ci/help_coverage.mjs\n\n", "        run: node scripts/ci/help_coverage.mjs\n\n" + JOBS)

# 8. the R-895 comment: journeys are a note now (flows_to_check.py, task 3.1)
one("""      # FAILS a push that changes app or admin-app code a journey step uses without touching that journey (or naming
      # it in "Journeys-checked: J4 run <id>"), and a push that removes words a phone flow or spec still expects.
""", """      # FAILS a push that removes words a phone flow, spec or unit test still expects, or changes a line a unit test
      # pins, and a push that changes app or admin-app code a journey step uses without touching that journey (or
      # naming it in "Journeys-checked: J4 run <id>"). Where the landing robot runs those journeys before the push
      # lands (a land/ branch with no "Phones-skip:" or "Fixes red:" line, not a release branch), they are listed
      # only (R-1067; F406 part 3, R-1068).
""")

open(P, "w", encoding="utf-8", newline="\n").write(t)
print("ci.yml edited: check split into check, mobile, mobile-zones, panel, journeys (3 parts), journeys-pictures")
```

## Code for task 1.2 (the whole new test_cloud_checks_guard_main.py)

The whole file. Checked by the plan owner: 14 tests pass on the edited ci.yml; on the old ci.yml 2 fail and 6 error.

```python
"""R-994: the lock for the faults only the cloud can see (test-typecheck TF-004; doc-list-missing-row TF-019, TF-039,
TF-058) is the landing gate, and this pins every link of it.

Why not on the laptop: the owner's rule (no heavy work on this laptop: type checks and test suites run in the cloud),
and most checkouts here have no test runner installed. Instead main can only move to a commit whose cloud check job
passed, and that job always runs the typecheck and the unit tests (which hold the data-flow and backup-coverage list
tests) for any change those checks read. Each link below broke once, or could:
  1. the heavy steps exist in ci.yml's heavy jobs (mobile, mobile-zones, panel, journeys; F406 part 3 split them out
     of `check`), which run whenever the change is not paperwork and never soft-fail;
  2. every path those checks read counts as code, never as paperwork (so the scope stays full);
  3. a code path can never go straight to main (the pre-push hook's land.py direct-check reads is_paper);
  4. the landing robot lands only a passed run (a paperwork-only drift lands only on a green main).
"""
import os
import sys
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ci_scope  # noqa: E402
import land  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
HEAVY_JOBS = {  # F406 part 3 (R-1068): the job each heavy step runs in, at the same time as the others
    "mobile": ("Typecheck (mobile)", "Unit tests (mobile)"),
    "mobile-zones": ("Unit tests (mobile, TZ=Asia/Kolkata)", "Unit tests (mobile, TZ=America/New_York)"),
    "panel": ("Typecheck (dashboard/CRM)", "Unit tests (dashboard/CRM)", "Build (dashboard/CRM)"),
    "journeys": ("Admin journeys (phone, real forms)",),
}
HEAVY_IF = ("needs.scope.outputs.level != 'light' || (needs.inherit.result == 'success' && "
            "needs.inherit.outputs.ok != 'true')")
# Every step the one `check` job had on 16 Dec 2026 (before faster-check split it). Each must still run in some job.
OLD_CHECK_STEPS = (
    "Checkout", "Push range (R-929)", "Phone-test files parse", "Phone-test scroll lint", "Phone-test fault lint",
    "Every phone flow is in the whole run (R-932)", "Phone-test words still in the app (TF-031)",
    "Phone-test alarm-wait lint", "Phone-test tap lint (R-874)", "Phone flows to check",
    "Flows and journeys that check what you changed (R-895)", "Silent-catch ratchet", "Busy-reset ratchet",
    "Busy-reset ratchet tests", "Test gyms go by their mark, never their name", "System map gap list tests",
    "No Gaps card check", "Release-speed scripts and the release-ready count (R-898)", "Build-check scope guard (R-887)",
    "Browser test lint (R-887)", "Apple basics scripts", "Release notes scripts", "iPhone parity gate",
    "Stale-test guards (R-1050)", "Set up Node", "Help library covers every screen", "Install JS dependencies",
    "Exercise pictures (RepDB, fetched at build time)", "Promise ratchet", "Expo doctor (mobile, warn only)",
    "Typecheck (mobile)", "Unit tests (mobile)", "Unit tests (mobile, TZ=Asia/Kolkata)",
    "Unit tests (mobile, TZ=America/New_York)", "Typecheck (dashboard/CRM)", "Unit tests (dashboard/CRM)",
    "Panel Worker tests", "HQ Worker and page tests", "Build (dashboard/CRM)", "Keep the built dashboard for the deploy",
    "Panel crawl (every page, phone + computer, dark theme)", "Admin journeys (phone, real forms)",
    "Panel tests that passed on the second try", "Admin journeys - traces of a failure", "Admin journeys - UAT pictures",
    "Live claims match the store",
)
# Each test file the old R-898 step ran, and the fault log test: still run by some step of `check`.
QUICK_TESTS = ("test_release_speed.py", "test_release_cmd.py", "test_nightly.py", "test_fix_me.py", "test_phone_gate.py",
               "test_test_faults.py", "test_test_trust.py", "test_ios_flow_lint.py", "test_prepush_fast.py",
               "test_land.py", "test_store_truth.py")
# What the typecheck and the list tests read (apps/dashboard/test/legal/dataFlowsScan.ts, backupCoverage.test.ts).
READ_BY_THE_CHECKS = (
    "apps/mobile/src/backup/backupCoverage.ts", "apps/mobile/src/lib/feedback.ts", "apps/mobile/test/db/x.test.ts",
    "apps/mobile/android/app/src/main/AndroidManifest.xml", "apps/mobile/plugins/x.js", "apps/mobile/package.json",
    "apps/dashboard/src/x.tsx", "apps/dashboard/test/legal/dataFlows.test.ts", "apps/dashboard/tsconfig.json",
    "apps/hq/x.js", "deploy/panel/wrangler.jsonc", "deploy/panel/migrations/0001.sql", "deploy/hq/x.js",
    "supabase/migrations/0150_x.sql", "supabase/functions/x/index.ts", "packages/theme/x.ts", "package.json",
    "package-lock.json", "docs/legal/data-flows.json", "docs/legal/data-flows-allow.json",
    "docs/system-map/findings.jsonl",
)


class CloudChecksGuardMain(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            self.ci = yaml.safe_load(f)

    def test_1_the_heavy_steps_run_on_every_code_change(self):
        jobs = self.ci["jobs"]
        for job, names in HEAVY_JOBS.items():
            self.assertIn(job, jobs, f"ci.yml lost the job {job!r}")
            self.assertIn(HEAVY_IF, jobs[job].get("if", ""), f"{job} must run whenever the change is not paperwork")
            self.assertEqual(jobs[job].get("needs"), ["scope", "inherit"], job)
            self.assertNotIn("continue-on-error", jobs[job], f"{job} may never soft-fail")
            steps = {s.get("name"): s for s in jobs[job]["steps"]}
            for name in names:
                self.assertIn(name, steps, f"ci.yml job {job} lost the step {name!r}")
                self.assertNotIn("continue-on-error", steps[name], f"{name} may never soft-fail")
        self.assertNotIn("HEAVY", jobs["check"].get("env") or {}, "the HEAVY switch is gone: heavy work is per job")

    def test_2_what_the_checks_read_is_code(self):
        for p in READ_BY_THE_CHECKS:
            self.assertEqual(ci_scope.classify([{"filename": p, "status": "modified"}])[0], "full", p)

    def test_3_none_of_it_can_go_straight_to_main(self):
        for p in READ_BY_THE_CHECKS:
            self.assertFalse(ci_scope.is_paper(p), f"{p} would pass as paperwork straight to main")

    def test_4_the_robot_lands_only_a_passed_run(self):
        for verdict in ("fail", "red", "failure", "timed_out", "cancelled", "wait", "none"):
            for inside in (True, False):
                for drift in (True, False):
                    a = land.decide(verdict, inside, drift, True, False, 99, 10 ** 6)
                    self.assertNotIn(a, ("land", "rebase_land"), (verdict, inside, drift))
        self.assertEqual(land.decide("pass", False, True, False, False, 0, 0), "rebase")  # main red: test again


class FasterCheck(unittest.TestCase):
    """F406 part 3 (faster-check, R-1068): the split of the one `check` job lost no check and kept every name."""

    def setUp(self):
        with open(os.path.join(ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8") as f:
            self.text = f.read()
        self.ci = yaml.safe_load(self.text)
        self.jobs = self.ci["jobs"]

    def steps(self, job):
        return {s.get("name"): s for s in self.jobs[job].get("steps", [])}

    def test_every_old_check_step_still_runs_in_some_job(self):
        names = {s.get("name") for j in self.jobs.values() for s in j.get("steps", [])}
        for name in OLD_CHECK_STEPS:
            self.assertIn(name, names, f"the split lost the step {name!r}")

    def test_every_quick_test_file_still_runs_in_check(self):
        runs = "\n".join(s.get("run", "") for s in self.jobs["check"]["steps"])
        for f in QUICK_TESTS:
            self.assertIn(f"-p '{f}'", runs, f"{f} no longer runs in the quick checks")

    def test_check_installs_nothing_and_has_no_heavy_step(self):
        heavy = {n for names in HEAVY_JOBS.values() for n in names}
        for name, s in self.steps("check").items():
            self.assertNotIn(name, heavy)
            self.assertNotIn("npm ci", s.get("run", ""), name)

    def test_every_journey_part_runs_and_each_test_once(self):
        j = self.jobs["journeys"]
        shards = j["strategy"]["matrix"]["shard"]
        self.assertEqual(shards, list(range(1, len(shards) + 1)))
        self.assertIs(j["strategy"].get("fail-fast"), False, "one red part must not stop the others")
        run = self.steps("journeys")["Admin journeys (phone, real forms)"]["run"]
        self.assertIn("--shard=${{ matrix.shard }}/%d" % len(shards), run)
        with open(os.path.join(ROOT, "apps", "dashboard", "playwright.config.mjs"), encoding="utf-8") as f:
            self.assertIn("fullyParallel: true", f.read(), "--shard splits by test only when fullyParallel is on")

    def test_jobs_that_test_the_panel_build_it_first(self):
        for job in ("panel", "journeys"):
            names = list(self.steps(job))
            self.assertLess(names.index("Build (dashboard/CRM)"), names.index(
                "Panel crawl (every page, phone + computer, dark theme)" if job == "panel" else
                "Admin journeys (phone, real forms)"), job)

    def test_downloads_keep_their_names(self):
        up = self.steps("panel")["Keep the built dashboard for the deploy"]["with"]
        self.assertEqual(up["name"], "dashboard-dist")  # the deploy and the inherit job take it by this name
        inherit = {s.get("name"): s for s in self.jobs["inherit"]["steps"]}
        self.assertEqual(inherit["Take its built dashboard"]["with"]["name"], "dashboard-dist")
        part = self.steps("journeys")["Admin journeys - UAT pictures"]["with"]["name"]
        self.assertEqual(part, "dashboard-uat-pictures-${{ matrix.shard }}")
        merged = {s.get("name"): s for s in self.jobs["journeys-pictures"]["steps"]}
        m = merged["One set of UAT pictures (dashboard-uat-pictures)"]["with"]
        self.assertEqual((m["name"], m["pattern"]), ("dashboard-uat-pictures", "dashboard-uat-pictures-*"))
        tr = merged["One set of failure traces (admin-journeys-traces)"]["with"]
        self.assertEqual((tr["name"], tr["pattern"]), ("admin-journeys-traces", "admin-journeys-traces-*"))
        for w in (m, tr):  # the parts' folders start with a dot (.results): without this the merge keeps nothing
            self.assertIs(w.get("include-hidden-files"), True, w["name"])
        self.assertIs(tr.get("separate-directories"), True, "each part's results.json keeps its own folder")
        self.assertTrue(self.jobs["journeys-pictures"]["if"].startswith("${{ !cancelled()"), "a cancelled run stops")

    def test_the_deploy_takes_only_a_build_whose_panel_checks_passed(self):
        self.assertEqual(self.steps("panel")["Keep the built dashboard for the deploy"]["if"], "success()")

    def test_one_run_uses_at_most_9_machines_at_once(self):
        # GitHub runs at most 20 jobs at once for the whole account (plan review B4): two runs side by side still fit.
        small = ("scope", "inherit", "journeys-pictures")  # seconds long, before or after the others
        n = sum(len(j.get("strategy", {}).get("matrix", {}).get("shard", [1])) for k, j in self.jobs.items()
                if k not in small)
        self.assertLessEqual(n, 9, n)

    def test_only_a_land_branch_stops_its_own_older_run(self):
        c = self.ci["concurrency"]
        self.assertIs(c["cancel-in-progress"], True)
        self.assertIn("startsWith(github.ref, 'refs/heads/land/')", c["group"])
        self.assertIn("github.run_id", c["group"], "main, tags and pull requests each keep a group of their own")

    def test_fault_log_and_store_claims_are_quick_steps_the_laptop_runs(self):
        names = list(self.steps("check"))
        node = names.index("Set up Node")
        for name in ("Test-fault log rows are valid (R-928)", "Live claims match the store"):
            self.assertLess(names.index(name), node, f"{name} must sit before Set up Node (the pre-push reads those)")


if __name__ == "__main__":
    unittest.main()
```

## Code for task 2.1 (land.py edit script)

Run from the repo root: `python <saved file> scripts/ci/land.py`. Written against land.py of main 5709297f5 (R-1067 with its task 6.1a: GitHub's reason in `api()` and `start_phones_safely()`); re-proved 17 Dec 2026: every test of test_land.py passes on the result with the edited ci.yml (task 2.2).

```python
"""faster-check (R-1068) task 2.1: the robot's API thrift. Usage: python c3_land_edit.py scripts/ci/land.py
Exit 2 (nothing written) when an anchor is missing or not unique."""
import sys

P = sys.argv[1]
t = open(P, encoding="utf-8").read()


def one(old, new):
    global t
    n = t.count(old)
    if n != 1:
        print(f"anchor found {n} times (want 1): {old[:90]!r}")
        sys.exit(2)
    t = t.replace(old, new)


# 3.1 a: the API budget, the GET memo and the parked rule, right above api()
one('''def api(path, body=None, method=None):
    tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    req = urllib.request.Request("https://api.github.com" + path, method=method or ("POST" if body is not None else "GET"),
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
                                          "User-Agent": "land-robot", **({"Authorization": f"Bearer {tok}"} if tok else {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        # R-1067 task 6.2: GitHub's answer says WHY it refused (a 422 names the input or the ref)
        body = (e.read() or b"").decode("utf-8", "replace")[:500]
        print(f"::error::GitHub {e.code} on {req.get_method()} {path.split('?')[0]}: {body}", flush=True)
        e.msg = f"{e.msg}: {body}"
        raise
''', '''# F406 part 3 (faster-check, R-1068): GitHub gives this robot's token about 1,000 API calls an hour for the whole repo,
# and a robot run starts at every push to a land/ branch and at the end of every build check and phone run. So one
# robot run reads each GET once (the memo, emptied at the start of every sweep and after any write), counts its calls,
# keeps the "left this hour" number GitHub sends, and starts no phone run when that number is low.
API = {"calls": 0, "left": None}
_GET_MEMO = {}
LOW_API_LEFT = 100  # under this many calls left this hour a robot run starts no phone run (landing goes on)
PARK_BELOW_LEFT = 300  # under this many calls left, a land branch with no push for 3 days waits for a timer run
PARK_AFTER_S = 72 * 3600


def api(path, body=None, method=None, fresh=False):
    """fresh=True: read GitHub again even when this robot run read the same list before (a run another robot run
    may have just started)."""
    m = method or ("POST" if body is not None else "GET")
    if m == "GET" and not fresh and path in _GET_MEMO:
        return _GET_MEMO[path]
    if m != "GET":
        _GET_MEMO.clear()  # a write can change what the next read says
    tok = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
    req = urllib.request.Request("https://api.github.com" + path, method=m,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers={"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
                                          "User-Agent": "land-robot", **({"Authorization": f"Bearer {tok}"} if tok else {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            API["calls"] += 1
            left = str((getattr(r, "headers", None) or {}).get("X-RateLimit-Remaining") or "")
            if left.isdigit():
                API["left"] = int(left)
            raw = r.read()
            out = json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        # R-1067 task 6.2: GitHub's answer says WHY it refused (a 422 names the input or the ref); it still costs a call
        API["calls"] += 1
        body = (e.read() or b"").decode("utf-8", "replace")[:500]
        print(f"::error::GitHub {e.code} on {req.get_method()} {path.split('?')[0]}: {body}", flush=True)
        e.msg = f"{e.msg}: {body}"
        raise
    if m == "GET":
        _GET_MEMO[path] = out
    return out


def api_budget_low():
    """True when GitHub said fewer than LOW_API_LEFT calls are left this hour."""
    return API["left"] is not None and API["left"] < LOW_API_LEFT


def parked(branch, age_s, event, left):
    """PURE. Only when GitHub says fewer than PARK_BELOW_LEFT calls are left this hour: a land branch with no push for
    PARK_AFTER_S is read only by the timer's robot runs (event "schedule"), so the robot runs that every push, build
    check and phone run start keep their calls for the branches people are working on. With calls to spare nothing is
    parked, because GitHub may drop or delay a timer run (plan review B1). A release branch is never parked."""
    return (event != "schedule" and left is not None and left < PARK_BELOW_LEFT and not is_release_branch(branch)
            and age_s >= PARK_AFTER_S)


def head_age(branch, head, now):
    """Seconds since the branch tip's commit (a robot rebase makes a new commit, so it counts as fresh). Read only
    when the budget is low (it fetches the branch)."""
    git("fetch", "--quiet", "origin", f"+refs/heads/{branch}:refs/remotes/origin/{branch}")
    return now - int(git("log", "-1", "--format=%ct", head) or now)
''')

# 3.1 b: one runs list per workflow for every branch
one('''def branch_runs(branch, workflow):
    q = urllib.parse.quote(branch, safe="")
    return api(f"/repos/{REPO}/actions/workflows/{workflow}/runs?branch={q}&per_page=100").get("workflow_runs", [])
''', '''def workflow_runs(workflow):
    """The 100 newest runs of one workflow: one API call per robot run, shared by every branch (the GET memo)."""
    return api(f"/repos/{REPO}/actions/workflows/{workflow}/runs?per_page=100").get("workflow_runs", [])


def branch_runs(branch, workflow, alone=False):
    """This branch's runs of one workflow, from the 100 newest runs of that workflow. A branch with none there, or
    alone=True, is asked for on its own (its runs are older than the newest 100, or it has none yet)."""
    mine = [] if alone else [r for r in workflow_runs(workflow) if r.get("head_branch") == branch]
    if mine:
        return mine
    q = urllib.parse.quote(branch, safe="")
    return api(f"/repos/{REPO}/actions/workflows/{workflow}/runs?branch={q}&per_page=100").get("workflow_runs", [])
''')

# 3.1 c: a workflow none of the branch's items uses is read from the shared list only (its old-key runs are still
# cancelled); 3.1 d: the journeys check reads the shared list too
one('''    runs = {wf: branch_runs(branch, wf) for wf in (QA_WF, IOS_WF, JOURNEYS_WF)}
    red_ids = {r["id"] for rs in runs.values() for r in rs if r.get("conclusion") == "cancelled"
               and (r.get("display_title") or "").endswith(f"[land {key}]") and failed_jobs(r["id"])}
    results = {i["id"]: item_result(i, runs[i["workflow"]], red_ids) for i in items}
''', '''    used = {i["workflow"] for i in items}
    runs = {wf: branch_runs(branch, wf) if wf in used else [r for r in workflow_runs(wf) if r.get("head_branch") == branch]
            for wf in (QA_WF, IOS_WF, JOURNEYS_WF)}

    def read(runs):
        red_ids = {r["id"] for rs in runs.values() for r in rs if r.get("conclusion") == "cancelled"
                   and (r.get("display_title") or "").endswith(f"[land {key}]") and failed_jobs(r["id"])}
        return {i["id"]: item_result(i, runs[i["workflow"]], red_ids) for i in items}

    results = read(runs)
    # R-1068 (plan review C3): an item read as missing or cancelled once is about to be started, and the shared list
    # holds only the 100 newest runs of a workflow; so first ask GitHub for this branch's own runs of that workflow.
    again = {i["workflow"] for i in items if results[i["id"]][0] in ("missing", "retry")}
    if again:
        runs.update({wf: branch_runs(branch, wf, alone=True) for wf in again})
        results = read(runs)
''')
one('''    rs = api(f"/repos/{REPO}/actions/workflows/{JOURNEYS_WF}/runs?per_page=30").get("workflow_runs", [])
''', '''    # R-1068 (plan review C4): read fresh; another robot run may have started a journeys run a moment ago
    rs = api(f"/repos/{REPO}/actions/workflows/{JOURNEYS_WF}/runs?per_page=30", fresh=True).get("workflow_runs", [])
''')

# C6: a low budget still cancels the runs that test an older push
one('''def start_phones(st, lines, budget):
    """Cancel old-key runs, then start every missing or cancelled-once item; one journeys start per robot run."""
    ph, b = st["phones"], st["branch"]
    for r in ph["stale"]:
        api(f"/repos/{REPO}/actions/runs/{r['id']}/cancel", {})
        say(lines, f"  {b}: cancelled run {r['id']} ({r.get('display_title')}): it tests an older push")
    for it in ph["items"]:
''', '''def start_phones(st, lines, budget, start=True):
    """Cancel old-key runs, then (start=True) start every missing or cancelled-once item; one journeys start per robot
    run. start=False (the API budget is low, R-1068): cancel only."""
    ph, b = st["phones"], st["branch"]
    for r in ph["stale"]:
        api(f"/repos/{REPO}/actions/runs/{r['id']}/cancel", {})
        say(lines, f"  {b}: cancelled run {r['id']} ({r.get('display_title')}): it tests an older push")
    if not start:
        return
    for it in ph["items"]:
''')
# R-1067 task 6.1a made each branch's phone start safe (start_phones_safely); the low-budget flag passes through it
one('''def start_phones_safely(st, lines, budget):
''', '''def start_phones_safely(st, lines, budget, start=True):
''')
one('''        start_phones(st, lines, budget)
        return True
''', '''        start_phones(st, lines, budget, start=start)
        return True
''')

# 3.2: sweep() - a fresh budget, parked branches, no phone start on a low budget, the API line
one('''def sweep(dry=False, only=None):
    lines = []
''', '''def sweep(dry=False, only=None):
    lines = []
    _GET_MEMO.clear()
    API.update(calls=0, left=None)
    event = os.environ.get("GITHUB_EVENT_NAME", "")
''')
one('''    states = []
    for b, head in found:
        try:
            states.append(state(b, head, main_sha, paused, now, deadline))
        except Exception as e:  # one broken branch never stops the others
            say(lines, f"- {b}: could not read its state ({type(e).__name__}: {e})")
''', '''    states, parked_list = [], []
    for b, head in found:
        try:
            low = API["left"] is not None and API["left"] < PARK_BELOW_LEFT  # known after the first branch's reads
            if only is None and low and parked(b, head_age(b, head, now), event, API["left"]):
                parked_list.append(b)
                continue
            states.append(state(b, head, main_sha, paused, now, deadline))
        except Exception as e:  # one broken branch never stops the others
            say(lines, f"- {b}: could not read its state ({type(e).__name__}: {e})")
    if parked_list:
        say(lines, f"Parked (no push for {PARK_AFTER_S // 3600} h and {API['left']} GitHub API calls left this hour; "
                   "the next timer run reads them): " + ", ".join(parked_list))
''')
one('''        if ph and ph["key"] and ph["items"] and not dry and not paused:
            start_phones_safely(st, lines, budget)
''', '''        if ph and ph["key"] and ph["items"] and not dry and not paused:
            low = api_budget_low()
            if low:
                say(lines, f"  {b}: phone runs start at a later robot run: GitHub API budget low "
                           f"({API['left']} calls left this hour)")
            start_phones_safely(st, lines, budget, start=not low)
''')
one('''            say(lines, f"- **{b}: ROBOT ERROR** {e}")
            write_summary(lines)
            raise
    write_summary(lines)
    return lines
''', '''            say(lines, f"- **{b}: ROBOT ERROR** {e}")
            api_line(lines)
            write_summary(lines)
            raise
    api_line(lines)
    write_summary(lines)
    return lines


def api_line(lines):
    say(lines, f"GitHub API: {API['calls']} calls in this robot run"
               + (f", {API['left']} left this hour" if API["left"] is not None else ""))
''')

open(P, "w", encoding="utf-8", newline="\n").write(t)
print("land.py edited: GET memo, API count, one runs list per workflow (own list before a start), parked branches only on a low budget, low-budget hold that still cancels old runs")
```

## Code for task 2.2 (class for test_land.py)

Checked by the plan owner: the 10 tests pass on the edited land.py; on land.py of phones-before-landing they go red (1 fails, the rest error).

```python
class FasterCheckRobot(unittest.TestCase):
    """F406 part 3 (faster-check, R-1068): the robot stays inside GitHub's API budget."""

    def tearDown(self):  # plan review C8: no memo or count leaks into the next test
        land._GET_MEMO.clear()
        land.API.update(calls=0, left=None)

    def fake_urlopen(self, lists, left="900"):
        from unittest import mock
        seen = []

        class Resp:
            def __init__(self, url):
                self.url, self.headers = url, {"X-RateLimit-Remaining": left}

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self):
                body = next((v for k, v in lists.items() if k in self.url), {})
                return json.dumps(body).encode()

        def opener(req, timeout=30):
            seen.append(req.full_url)
            return Resp(req.full_url)
        land._GET_MEMO.clear()
        land.API.update(calls=0, left=None)
        return mock.patch.object(land.urllib.request, "urlopen", opener), seen

    def test_a_get_is_read_once_per_robot_run_and_a_write_clears_it(self):
        p, seen = self.fake_urlopen({"/x": {"a": 1}})
        with p:
            self.assertEqual(land.api("/x"), {"a": 1})
            land.api("/x")
            self.assertEqual((land.API["calls"], land.API["left"]), (1, 900))
            land.api("/y", {"k": 1})
            land.api("/x")
        self.assertEqual(land.API["calls"], 3)
        self.assertEqual(len(seen), 3)

    def test_one_runs_list_serves_every_branch(self):
        runs = {"workflow_runs": [{"id": 1, "head_branch": "land/a"}, {"id": 2, "head_branch": "land/b"}]}
        p, seen = self.fake_urlopen({"qa-device.yml/runs?per_page=100": runs})
        with p:
            self.assertEqual([r["id"] for r in land.branch_runs("land/a", land.QA_WF)], [1])
            self.assertEqual([r["id"] for r in land.branch_runs("land/b", land.QA_WF)], [2])
        self.assertEqual(len(seen), 1, seen)

    def test_a_branch_missing_from_the_list_is_asked_for_alone(self):
        p, seen = self.fake_urlopen({"runs?branch=land%2Fc": {"workflow_runs": [{"id": 9, "head_branch": "land/c"}]},
                                     "runs?per_page=100": {"workflow_runs": [{"id": 1, "head_branch": "land/a"}]}})
        with p:
            self.assertEqual([r["id"] for r in land.branch_runs("land/c", land.QA_WF)], [9])
        self.assertEqual(len(seen), 2)
        self.assertIn("branch=land%2Fc", seen[1])

    def test_a_branch_asked_for_alone_skips_the_shared_list(self):
        p, seen = self.fake_urlopen({"runs?branch=land%2Fa": {"workflow_runs": [{"id": 7, "head_branch": "land/a"}]},
                                     "runs?per_page=100": {"workflow_runs": [{"id": 1, "head_branch": "land/a"}]}})
        with p:
            self.assertEqual([r["id"] for r in land.branch_runs("land/a", land.QA_WF, alone=True)], [7])
        self.assertEqual(len(seen), 1)

    def test_an_item_to_start_is_checked_against_the_branchs_own_runs_first(self):
        from unittest import mock
        key = "k" * 12
        it = {"id": "android-default", "workflow": land.QA_WF, "title": f"t [land {key}]", "inputs": {}}
        mine = {"id": 7, "head_branch": "land/x", "display_title": it["title"], "status": "completed",
                "conclusion": "success", "created_at": "2026-12-17T00:00:00Z"}
        p, seen = self.fake_urlopen({"runs?branch=land%2Fx": {"workflow_runs": [mine]},
                                     "runs?per_page=100": {"workflow_runs": [{"id": 1, "head_branch": "land/x",
                                                                              "display_title": "other"}]}})

        def fake_git(*a, **k):
            if a[0] == "merge-base":
                return "b" * 40
            if a[0] == "diff":
                return "apps/mobile/src/x.tsx"
            return "R-1 x"
        with p, mock.patch.object(land, "git", fake_git), mock.patch.object(land, "change_key", lambda *a: key), \
                mock.patch.object(land, "phone_plan", lambda *a: {}), \
                mock.patch.object(land, "phone_items", lambda *a: [it]):
            ph = land.phones_state("land/x", "h" * 40, "m" * 40)
        self.assertEqual(ph["results"]["android-default"][0], "pass")
        self.assertTrue(any("branch=land%2Fx" in u for u in seen), seen)

    def test_the_journeys_check_reads_github_fresh(self):
        p, seen = self.fake_urlopen({"qa-journeys.yml/runs?per_page=30": {"workflow_runs": [{"status": "completed"}]}})
        with p:
            land.journeys_busy()
            land.journeys_busy()
        self.assertEqual(len(seen), 2)

    def test_parked_branches(self):
        old, low = land.PARK_AFTER_S, land.PARK_BELOW_LEFT - 1
        self.assertTrue(land.parked("land/x", old, "workflow_run", low))
        self.assertTrue(land.parked("land/x", old, "push", low))
        self.assertFalse(land.parked("land/x", old, "workflow_run", land.PARK_BELOW_LEFT))  # calls to spare
        self.assertFalse(land.parked("land/x", old, "workflow_run", None))  # nothing read yet
        self.assertFalse(land.parked("land/x", old, "schedule", low))  # the timer reads every branch
        self.assertFalse(land.parked("land/release-0.86.0", old * 3, "push", low))  # a release branch never waits
        self.assertFalse(land.parked("land/x", old - 1, "push", low))

    def test_low_budget(self):
        for left, low in ((None, False), (land.LOW_API_LEFT, False), (land.LOW_API_LEFT - 1, True), (0, True)):
            land.API["left"] = left
            self.assertIs(land.api_budget_low(), low, left)
        land.API["left"] = None

    def test_sweep_parks_an_old_branch_only_on_a_low_budget_and_never_on_the_timer(self):
        from unittest import mock

        def fake_git(*a, **k):
            if "rev-parse" in a:
                return "m" * 40
            if "--format=%ct" in a:
                return str(int(time.time()) - 4 * 86400)
            return ""
        for event, left, parks in (("workflow_run", 50, True), ("schedule", 50, False), ("workflow_run", 900, False)):
            read = []

            def st(b, *a, **k):
                read.append(b)
                land.API["left"] = left  # the first branch's reads tell how many calls are left
                return {"branch": b, "head": "h" * 40, "verdict": "fail", "action": "red", "age": 4 * 86400,
                        "retries": 0, "red_run": None, "hold": None, "phones": None}
            with mock.patch.dict(os.environ, {"GITHUB_EVENT_NAME": event}), \
                    mock.patch.object(land, "git", fake_git), mock.patch.object(land, "git_ok", lambda *a, **k: False), \
                    mock.patch.object(land, "branches", lambda *a, **k: [("land/a", "h" * 40), ("land/old", "h" * 40)]), \
                    mock.patch.object(land, "write_summary", lambda *a, **k: None), \
                    mock.patch.object(land, "failed_jobs", lambda *a, **k: []), \
                    mock.patch.object(land, "state", st):
                text = "\n".join(land.sweep())
            self.assertEqual(read, ["land/a"] if parks else ["land/a", "land/old"], (event, left))
            self.assertEqual("Parked (no push for 72 h" in text, parks, text)
            self.assertIn("GitHub API: 0 calls in this robot run", text)

    def test_low_budget_starts_no_phone_run_but_still_cancels_old_ones(self):
        from unittest import mock
        it = {"id": "android-default", "workflow": "qa-device.yml", "title": "t", "inputs": {}}
        st = {"branch": "land/x", "head": "h" * 40, "verdict": "pass", "action": "phones_wait", "age": 10, "retries": 0,
              "red_run": None, "hold": None,
              "phones": {"key": "k" * 12, "items": [it], "results": {"android-default": ("missing", None)},
                         "verdict": "wait", "stale": []}}
        sp = mock.Mock()

        def fake_api(*a, **k):
            land.API["left"] = 5
            return {}
        with mock.patch.object(land, "git", lambda *a, **k: "m" * 40 if "rev-parse" in a else ""), \
                mock.patch.object(land, "git_ok", lambda *a, **k: False), \
                mock.patch.object(land, "branches", lambda *a, **k: [("land/x", "h" * 40)]), \
                mock.patch.object(land, "write_summary", lambda *a, **k: None), \
                mock.patch.object(land, "state", lambda *a, **k: (fake_api(), st)[1]), \
                mock.patch.object(land, "start_phones", sp):
            text = "\n".join(land.sweep())
        self.assertEqual(sp.call_args.kwargs, {"start": False})  # old runs are still cancelled (plan review C6)
        self.assertIn("GitHub API budget low (5 calls left this hour)", text)
```

## Code for task 3.1 (flows_to_check.py edit script)

Run from the repo root: `python <saved file> scripts/ci/flows_to_check.py`. Written against flows_to_check.py of land/phones-before-landing (3d8a6bc20, unchanged at 5f9332585).

```python
"""faster-check (R-1068) task 3.1: the R-895 journeys clause becomes a note where the landing robot runs the journeys. Usage: python c3_ftc_edit.py scripts/ci/flows_to_check.py"""
import sys
P = sys.argv[1]
t = open(P, encoding="utf-8").read()


def one(old, new):
    global t
    if t.count(old) != 1:
        print(f"anchor found {t.count(old)} times (want 1): {old[:90]!r}")
        sys.exit(2)
    t = t.replace(old, new)


one('''       --gate                                         R-895: FAIL when a journey or flow checks what changed and
                                                      was not updated (or, for a journey, named as checked)
''', '''       --gate                                         R-895: FAIL when a flow, spec or unit test checks words or
                                                      lines this push changed and was not updated; a journey that
                                                      checks what changed FAILS too (update it or name it as
                                                      checked), except where the landing robot runs it before the
                                                      push lands: then it is only listed (R-1068, robot_runs_journeys)
''')
one('''         gone=None, fstr=None, spec_texts=None, unit_texts=None) -> list[str]:
    """Problems that fail the push (empty = pass)."""
''', '''         gone=None, fstr=None, spec_texts=None, unit_texts=None, journeys=True) -> list[str]:
    """Problems that fail the push (empty = pass). journeys=False (the build check since F406 part 3, R-1068): a
    journey the push reaches is no problem, because the landing robot runs it on the land branch before it lands."""
''')
one('''    reached = journeys_reached(rep["files"], rep["flows"], jmap, steps)
''', '''    reached = journeys_reached(rep["files"], rep["flows"], jmap, steps) if journeys else {}
''')
one('''def gate_text(problems: list[str], reached_js: list[str]) -> str:
    out = ["## Flows and journeys that check what you changed (R-895)", ""]
    if not problems:
        out.append("Pass: no journey or flow checks code or words this push changed without being updated or named.")
        return "\\n".join(out) + "\\n"
    out += [f"- {p}" for p in problems]
    out += ["", "Fix: update those flows / journey steps in this push. For a journey whose words did not change but "
            "whose story might (the desk's Yes now checks the member in), run qa-journeys.yml on this commit and add "
            "to the commit message: `Journeys-checked: " + " ".join(reached_js or ["J4"]) + " run <run id>`, or, "
            "when it truly cannot change what the journey sees: `Journeys-checked: J4 unaffected: <why>`."]
    return "\\n".join(out) + "\\n"
''', '''def robot_runs_journeys(ref: str, event: str, tip: str) -> bool:
    """PURE. F406 part 3 (faster-check, R-1068; plan review A1): True only where the landing robot runs the journeys
    a push reaches before that push lands, so this check lists them and does not fail on them: a land/ branch that is
    not a release branch and whose tip has no "Phones-skip:" or "Fixes red:" line (the robot's own rules, land.py
    phones_state), and the robot's own re-check of a landed commit on main (workflow_dispatch; that commit passed this
    check on its land branch). Everywhere else (a release branch, a skip line, a direct push to main, any other branch)
    the R-895 rule stays: update the journey or name it in "Journeys-checked:"."""
    import land  # here, not at the top: only the --gate mode needs the robot's rules
    if ref == "refs/heads/main":
        return event == "workflow_dispatch"
    if not ref.startswith("refs/heads/" + land.LAND_PREFIX):
        return False
    tip = tip or ""
    return not (land.is_release_branch(ref[len("refs/heads/"):]) or land.FIXES_RED_RE.search(tip)
                or land.PHONES_SKIP_RE.search(tip))


def gate_text(problems: list[str], journeys=()) -> str:
    """journeys = the journeys the landing robot runs for this push (listed, never a problem; R-1068)."""
    out = ["## Flows and journeys that check what you changed (R-895)", ""]
    if journeys:
        out += ["Journeys that check what you changed: " + ", ".join(journeys) + ". The landing robot runs them on "
                "this land branch before it lands (R-1067); update their steps in this push when their words or story "
                "change. No \\"Journeys-checked:\\" line is needed here (F406 part 3, R-1068).", ""]
    if not problems:
        out.append("Pass: no journey, flow, spec or unit test checks what this push changed without being updated "
                   "or named.")
        return "\\n".join(out) + "\\n"
    out += [f"- {p}" for p in problems]
    fix = "Fix: update those flows, specs, unit tests and journey steps in this push."
    js = sorted({p.split()[1] for p in problems if p.startswith("journey ")})
    if js:
        fix += (" For a journey whose words did not change but whose story might (the desk's Yes now checks the member "
                "in), run qa-journeys.yml on this commit and add to the commit message: `Journeys-checked: "
                + " ".join(js) + " run <run id>`, or, when it truly cannot change what the journey sees: "
                "`Journeys-checked: " + js[0] + " unaffected: <why>`. A land/ branch with no \\"Phones-skip:\\" or "
                "\\"Fixes red:\\" line needs neither: the landing robot runs its journeys (R-1068).")
    out += ["", fix]
    return "\\n".join(out) + "\\n"
''')
one('''        problems = gate(base, head, rep, msgs, all_files)
        reached_js = sorted({p.split()[1] for p in problems if p.startswith("journey ")})
        txt = gate_text(problems, reached_js)
''', '''        robot = robot_runs_journeys(os.environ.get("GITHUB_REF", ""), os.environ.get("GITHUB_EVENT_NAME", ""),
                                    git("log", "-1", "--format=%B", head))
        problems = gate(base, head, rep, msgs, all_files, journeys=not robot)
        txt = gate_text(problems, sorted(journeys_reached(rep["files"], rep["flows"])) if robot else ())
''')
open(P, "w", encoding="utf-8", newline="\n").write(t)
print("flows_to_check.py edited: on a land branch the robot tests, the journeys a push reaches are a note; everywhere else, and words and pins everywhere, still fail")
```

## Code for task 3.2 (class for test_flows_gate.py)

Checked by the plan owner: the 7 tests pass on the edited flows_to_check.py; on the old one 6 go red (2 fail, 4 error; the PHONE_DIRS guard passes on both).

```python
class FasterCheckJourneys(unittest.TestCase):
    """F406 part 3 (faster-check, R-1068): where the landing robot runs the journeys a push reaches, the build check
    lists them; everywhere else (release branches, skip lines, direct pushes to main) the R-895 rule still fails."""

    def test_the_build_check_lists_journeys_but_does_not_fail_on_them(self):
        self.assertEqual(len(F.gate("", "", rep(R687_FILES), [R687_MSG], R687_FILES, gone={})), 2)  # the library
        self.assertEqual(F.gate("", "", rep(R687_FILES), [R687_MSG], R687_FILES, gone={}, journeys=False), [])

    def test_words_still_fail_with_journeys_off(self):
        fstr = {"u1.yaml": ["Old words here"]}
        problems = F.gate("", "", rep([]), [], [], gone={"Old words here": "apps/mobile/src/x.tsx"}, fstr=fstr,
                          spec_texts={}, unit_texts={}, journeys=False)
        self.assertTrue(problems and all(p.startswith("these flows check words") for p in problems), problems)

    def test_the_robot_runs_journeys_only_on_a_clean_land_branch_and_its_main_recheck(self):
        r = F.robot_runs_journeys
        self.assertTrue(r("refs/heads/land/rest-timer", "push", "R-1 Rest timer\n"))
        self.assertTrue(r("refs/heads/land/rest-timer", "workflow_dispatch", "R-1 Rest timer\n"))  # after a rebase
        self.assertTrue(r("refs/heads/main", "workflow_dispatch", "R-1 Rest timer\n"))  # the robot's re-check
        self.assertFalse(r("refs/heads/land/rest-timer", "push", "R-1 x\n\nPhones-skip: the emulator is down today\n"))
        self.assertFalse(r("refs/heads/land/rest-timer", "push", "R-1 x\n\nFixes red: 49861256399\n"))
        self.assertFalse(r("refs/heads/land/release-0.86.0", "push", "Release 0.86.0\n"))
        self.assertFalse(r("refs/heads/main", "push", "R-1 x\n\nDirect to main because: the panel is down\n"))
        self.assertFalse(r("refs/heads/feature-x", "push", "R-1 x\n"))
        self.assertFalse(r("", "", ""))

    def test_a_skip_line_keeps_the_old_fix_text(self):
        txt = F.gate_text(["journey J4 checks what you changed: x"])
        self.assertIn("Journeys-checked: J4 run <run id>", txt)
        self.assertIn("Journeys-checked: J4 unaffected: <why>", txt)
        self.assertNotIn("Journeys that check what you changed:", txt)

    def test_the_note_names_the_journeys_and_the_robot(self):
        txt = F.gate_text([], ["J4", "J5"])
        self.assertIn("Journeys that check what you changed: J4, J5", txt)
        self.assertIn("landing robot runs them", txt)
        self.assertIn("Pass:", txt)
        words = F.gate_text(["these flows check words you changed: x"], ["J4"])
        self.assertIn("Fix: update those flows", words)
        self.assertNotIn("run <run id>", words)

    def test_every_path_that_reaches_a_journey_also_starts_the_robots_phone_tests(self):
        import land
        for prefix in ("apps/mobile/qa/", ".maestro/ios/") + F.APP_DIRS + F.PANEL_DIRS:
            self.assertTrue(prefix.startswith(land.PHONE_DIRS), prefix)

    def test_main_asks_the_robot_rules_before_it_turns_journeys_off(self):
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "flows_to_check.py"), encoding="utf-8") as f:
            src = f.read()
        self.assertIn('robot = robot_runs_journeys(os.environ.get("GITHUB_REF", ""), '
                      'os.environ.get("GITHUB_EVENT_NAME", ""),', src)
        self.assertIn("gate(base, head, rep, msgs, all_files, journeys=not robot)", src)
```

## Code for task 4.1 (prepush_fast.py edit script)

Run from the repo root: `python <saved file> scripts/ci/prepush_fast.py`.

```python
"""faster-check (R-1068) task 4.1: a step always runs before the push when the push changes a file it reads.
Usage: python c3_prepush_edit.py scripts/ci/prepush_fast.py"""
import sys
P = sys.argv[1]
t = open(P, encoding="utf-8").read()


def one(old, new):
    global t
    if t.count(old) != 1:
        print(f"anchor found {t.count(old)} times (want 1): {old[:90]!r}")
        sys.exit(2)
    t = t.replace(old, new)


one('''def pick_steps(steps, times, paper, node):
    """(steps to run, [(name, why) skipped and printed], [names skipped for no node]). PURE."""
    todo, notes, no_node = [], [], []
    for s in steps:
        took = times.get(s["name"], 0)
        if s["needs"] == "node" and not node:
            no_node.append(f"{s['name']} (node not found)")
''', '''# F406 part 3 (faster-check, R-1068): a step always runs before the push when the push changes a file it reads, whatever
# its time here, so a notes push never reaches main past the check that reads it (16 Dec 2026: a wrong fault-log row
# did, inside a step the laptop leaves to land CI). Keys are ci.yml step names (test_prepush_fast.py pins them).
READS = {
    "Test-fault log rows are valid (R-928)": ("docs/qa/test-faults.jsonl",),
    "Live claims match the store": ("docs/OWNER-INBOX.md", "docs/release/store-truth.json"),
    "No Gaps card check": ("docs/changes/",),
    "Stale-test guards (R-1050)": ("docs/qa/fixed-dates-allow.json",),
}
# Paperwork a quick step's own script names but whose change cannot turn that step red. With READS this covers every
# docs/ path those scripts name (test_prepush_fast.py checks it, so a new one is a choice: READS or here, with why).
NAMED_NOT_READ = {
    # ci_scope.py's READ_BY_CODE list: the guard reads the code that opens these files, not the files.
    "Build-check scope guard (R-887)": ("docs/",),
    # release.py writes and reads the landing pause file only while a release runs; this step runs its tests.
    "Release-speed scripts and the release-ready count (R-898)": ("docs/LAND-PAUSED.md",),
}
# A step that reads a changed file still runs whatever its time here, up to this many seconds; a slower one is left to
# land CI with a note, so a stuck step never holds a push for minutes (plan review B8).
READS_CAP_S = 120


def covers(paths, files):
    """PURE. True when one of `files` is one of `paths` (a path ending in / covers its whole folder)."""
    return any(f == r or (r.endswith("/") and f.startswith(r)) for f in files for r in paths)


def reads_changed(name, files):
    """PURE. True when `files` (the push's changed paths) holds a file the step `name` reads (READS)."""
    return covers(READS.get(name, ()), files)


def pick_steps(steps, times, paper, node, files=()):
    """(steps to run, [(name, why) skipped and printed], [names skipped for no node]). PURE."""
    todo, notes, no_node = [], [], []
    for s in steps:
        took = times.get(s["name"], 0)
        if s["needs"] == "node" and not node:
            no_node.append(f"{s['name']} (node not found)")
        elif reads_changed(s["name"], files) and took <= READS_CAP_S:
            todo.append(s)  # the push changes what it reads: never left to land CI for its time alone
        elif reads_changed(s["name"], files):
            notes.append((s["name"], f"left to land CI: it reads a file this push changes, but took {took:.0f} s here "
                                     f"last time (over {READS_CAP_S} s)"))
''')
one('''    todo, notes, no_node = pick_steps(quick_steps(os.path.join(work, ".github", "workflows", "ci.yml")), times,
                                      paper, node)
''', '''    todo, notes, no_node = pick_steps(quick_steps(os.path.join(work, ".github", "workflows", "ci.yml")), times,
                                      paper, node, list(files))
''')
open(P, "w", encoding="utf-8", newline="\n").write(t)
print("prepush_fast.py edited: READS, NAMED_NOT_READ, READS_CAP_S")
```

## Code for task 4.2 (class for test_prepush_fast.py)

Checked by the plan owner: all 33 tests of test_prepush_fast.py pass with the edited prepush_fast.py and ci.yml; on the old prepush_fast.py the 4 new tests error.

```python
class ReadsWhatThePushChanges(unittest.TestCase):
    """F406 part 3 (R-1068): a step runs before the push when the push changes a file it reads, whatever its time."""
    NAME = "Test-fault log rows are valid (R-928)"

    def test_a_step_runs_when_the_push_changes_what_it_reads(self):
        steps = [{"name": self.NAME, "needs": "python"}]
        slow = {self.NAME: pf.HEAVY_S + 1}
        todo, notes, _ = pf.pick_steps(steps, slow, paper=True, node="node", files=["docs/qa/test-faults.jsonl"])
        self.assertEqual([s["name"] for s in todo], [self.NAME])
        todo, notes, _ = pf.pick_steps(steps, slow, paper=True, node="node", files=["docs/CLAUDE-NOTES.md"])
        self.assertEqual(todo, [])
        self.assertTrue(pf.reads_changed("No Gaps card check", ["docs/changes/R-1068.json"]))
        self.assertFalse(pf.reads_changed("No Gaps card check", ["docs/changesX.md"]))

    def test_every_reads_name_is_a_quick_step(self):
        names = {s["name"] for s in pf.quick_steps()}
        for n in pf.READS:
            self.assertIn(n, names, f"READS names {n!r}, which is not a quick step of ci.yml's check job")

    def test_a_step_that_reads_a_change_but_runs_long_is_left_to_land_ci_with_a_note(self):
        steps = [{"name": self.NAME, "needs": "python"}]
        todo, notes, _ = pf.pick_steps(steps, {self.NAME: pf.READS_CAP_S + 1}, paper=True, node="node",
                                       files=["docs/qa/test-faults.jsonl"])
        self.assertEqual(todo, [])
        self.assertIn("reads a file this push changes", notes[0][1])

    def test_every_docs_file_a_quick_step_script_names_is_in_reads_or_named_not_read(self):
        import re
        lit = re.compile(r"""["'](docs/[\w./-]*)["']""")
        for s in pf.quick_steps():
            for m in sorted(set(re.findall(r"scripts/(?:ci/)?[\w./-]+\.(?:py|mjs)", s.get("run", "")))):
                with open(os.path.join(ROOT, m), encoding="utf-8", errors="replace") as f:
                    for p in lit.findall(f.read()):
                        ok = pf.covers(pf.READS.get(s["name"], ()) + pf.NAMED_NOT_READ.get(s["name"], ()), [p])
                        self.assertTrue(ok, f"{m} (step {s['name']!r}) names {p}: add it to READS or NAMED_NOT_READ")
```
