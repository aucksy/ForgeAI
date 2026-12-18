# test-trust (delta: wait-guard)

## Purpose

An owed test lock (a fault-log row whose check is not built yet) puts pressure only where its fault can come back:
on land branches that change the files that fault comes back through. Robot, workflow, doc and plan work keeps
landing.

User states (new, returning, signed out, verified, paused, offline, second phone and the rest) do not apply: this is
the landing robot in GitHub Actions; no member, owner, staff or HQ screen changes.

## ADDED Requirements

### Requirement: An owed lock expires after 7 days (today)

test_faults.owed_due SHALL be the row's date (or 11 Dec 2026 for older rows) plus 7 days, India dates. A row is
overdue when its lock starts "owed:" and its due day is before today (India time). R-993, owner 11 Dec 2026.

#### Scenario: a row due 18 Dec
- **WHEN** a row dated 2026-12-11 has lock "owed:R-932"
- **THEN** it is not overdue on 2026-12-18 and is overdue on 2026-12-19 (from 18 Dec 18:30 UTC)

### Requirement: Exemptions from the hold (today)

A release branch (land/release-*), a branch whose tip message has "Fixes red: <run id>", and a branch whose fault
log gives any overdue row a lock commit SHALL never be held by an owed lock.

#### Scenario: still works: a release branch lands
- **WHEN** a lock is overdue and land/release-0.86.0 is green
- **THEN** the robot lands it

#### Scenario: still works: a red-main fix lands
- **WHEN** a lock is overdue and a branch's tip says "Fixes red: 4812345"
- **THEN** the robot lands it

#### Scenario: still works: a branch that builds an overdue lock lands
- **WHEN** a lock is overdue and the branch's fault log gives one overdue row a lock commit
- **THEN** the robot lands it, whatever files it changes

### Requirement: Each row has a lock area

test_faults.lock_area SHALL give each row one area. A test fault (flow-scroll, flow-timing,
part-leans-on-earlier-part, new-test-not-run-alone, fixture-fixed-date, test-expects-old-words,
test-missing-native-stub, test-typecheck, outside-service-blip) of a phone workflow (qa-device.yml, qa-journeys.yml,
ios.yml, ios-release.yml) SHALL be "phone"; the same causes of any other workflow "tests"; card-paperwork "cards";
checker-reads-system-ui, checker-wrong-rule and whole-run-cancelled "checks"; every other cause "all".

#### Scenario: the areas of the real rows
- **WHEN** lock_area reads TF-071 (qa-device.yml, test-expects-old-words), TF-097 (ci.yml, fixture-fixed-date),
  TF-099 (ios-release.yml, card-paperwork) and an app-bug row
- **THEN** it gives "phone", "tests", "cards" and "all"

### Requirement: Each area names the files its fault comes back through

test_faults.in_area SHALL match: "phone": apps/mobile/src/, apps/dashboard/src/, apps/dashboard/e2e-live/,
apps/mobile/qa/ and .maestro/ (every folder in land.PHONE_DIRS); "tests": apps/, deploy/, packages/, supabase/ and any
.test or .spec JS or TS file; "cards": docs/changes/; "checks": test_faults.is_check_path; "all": every file.

#### Scenario: the phone area keeps up with the robot's phone folders
- **WHEN** test_land.py checks every folder in land.PHONE_DIRS
- **THEN** in_area("phone", ...) is true for each

#### Scenario: robot tests are not in the tests area
- **WHEN** in_area("tests", "scripts/ci/test_land.py") runs
- **THEN** it is false (robot tests are checks)

### Requirement: An overdue lock holds only the branches it touches

land.owed_hold SHALL hold a branch only for overdue rows whose area matches at least one of the branch's own changed
files (merge-base with main to the branch head). When those files are not known, every overdue row SHALL hold it.
The held line SHALL name only the rows that touch the branch, each with its area.

#### Scenario: a phone-test lock holds a branch that changes app code or phone tests
- **WHEN** TF-071 (qa-device.yml) is overdue and a green branch changes apps/mobile/src/app/a.tsx,
  apps/dashboard/src/x.tsx, apps/dashboard/e2e-live/support.mjs, apps/mobile/qa/uat-x.yaml or .maestro/ios/ios-x.yaml
- **THEN** the robot holds it with "held: 1 fault-log lock(s) owed past 7 days touch this branch: TF-071 (... holds
  branches that change app code or phone tests (...))"

#### Scenario: a phone-test lock lets other work land
- **WHEN** TF-071 is overdue and a green branch changes only scripts/ci, .github/workflows, deploy/panel/worker.js,
  docs or openspec files
- **THEN** the robot lands it as if no lock were overdue

#### Scenario: an iPhone fault holds both phone-test folders
- **WHEN** TF-119 (ios.yml, flow-timing) is overdue
- **THEN** a branch that changes apps/mobile/qa/sub-inuse-close.yaml or .maestro/ios/sub-ios-inuse-close.yaml is
  held

#### Scenario: a unit-test lock holds branches that change app or server code or a JS test
- **WHEN** a ci.yml fixture-fixed-date row is overdue
- **THEN** a branch that changes deploy/panel/payBudget.test.mjs, deploy/panel/pay.js, apps/mobile/src/a.ts or
  supabase/migrations/1.sql is held, and one that changes only scripts/ci/land.py and scripts/ci/test_land.py lands

#### Scenario: a card lock holds branches that change a card
- **WHEN** a card-paperwork row is overdue
- **THEN** a branch that changes docs/changes/R-1.json is held and a branch that changes only scripts lands

#### Scenario: a checker lock holds branches that change checks
- **WHEN** a checker-wrong-rule row is overdue
- **THEN** a branch that changes scripts/ci/tap_lint.py, .github/workflows/ci.yml or apps/mobile/qa/r705_narrow.py
  is held, and one that changes only apps/mobile/src or docs/qa/test-faults.jsonl lands

#### Scenario: a cause with no area still holds every branch
- **WHEN** a lint-not-run-before-push, doc-list-missing-row, app-bug or unknown row is overdue
- **THEN** every branch is held, as before this change

#### Scenario: files not known keep the old rule
- **WHEN** owed_hold gets no file list (paths None), or state() finds no merge base, or its git diff fails
- **THEN** every overdue row holds the branch

#### Scenario: the robot passes the branch's own files
- **WHEN** state() checks a green branch for an owed-lock hold
- **THEN** owed_hold gets the files of `git diff --name-only <merge-base> <head>`

#### Scenario: the replay on the real branches
- **WHEN** build/replay_hold.py runs after the edits for 19, 20, 21, 23 and 25 Dec
- **THEN** the old rule holds every waiting branch, and the new rule holds only branches with a phone or tests
  count above 0 (17 Dec plan run: 19 of 19 against 8 of 19 on 19 Dec)

### Requirement: Locks that already exist are written down

docs/qa/test-faults.jsonl SHALL give these rows their lock and add the proof to "what": TF-087, TF-095, TF-096:
ad982cbdc (R-1050 fixed-dates guard); TF-099, TF-100: 1ced2e0fd (R-1050 card_ready.py first in a release); TF-085
(verdict APP_BUG): "n/a: app bug". TF-070 and TF-097 SHALL stay owed: their named commits do not catch their fault.

#### Scenario: the log stays valid
- **WHEN** `python scripts/ci/test_faults.py check --ref WORKTREE` runs after the log edit, and `--ref HEAD` after
  the commit
- **THEN** each prints "ok": every lock commit exists and changes a check

#### Scenario: TF-070 and TF-097 stay owed
- **WHEN** the log edit has run
- **THEN** TF-070 still says "owed:R-932" and TF-097 "owed:R-1048"

#### Scenario: the branch lands before the deadline
- **WHEN** land/wait-guard is green before 18 Dec 18:30 UTC
- **THEN** the robot lands it under the old rule (no lock is overdue yet)

### Requirement: The fault report names what a late lock holds

test_faults.py report SHALL print "OVERDUE: the landing robot holds land branches that change <area>" on an overdue
owed row, and `test_faults.py overdue` SHALL add "; it holds land branches that change <area>". docs/LANDING.md SHALL
say the same rule.

#### Scenario: still works: the release check prints the fault report
- **WHEN** release_preflight.py prints the fault report as information
- **THEN** each OWED line still names the row, its card and due day, and an overdue one names its area

#### Scenario: still works: the pre-push hook
- **WHEN** prepush_fast.py checks a push (it imports land.LAND_PREFIX, land.is_release_branch, land.FIXES_RED_RE)
- **THEN** it works as before (test_prepush_fast.py passes)

#### Scenario: still works: the robot's other rules
- **WHEN** test_land.py runs (landing, rebasing, paperwork drift, phone tests before landing, direct-check)
- **THEN** every existing test passes unchanged
