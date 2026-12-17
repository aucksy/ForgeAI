# Design: wait-guard (F406 change 8, card R-1073)

## Context

R-993 (owner, 11 Dec 2026, "go with all 5 of your picks"): a fault-log lock may stay owed 7 days; after that the
landing robot (scripts/ci/land.py, `owed_hold`) holds every land/ branch until a branch builds one overdue lock.
Release branches and "Fixes red:" tips are exempt. Read on 17 Dec 2026 from origin/main 21702262f:

- 13 rows say "owed:"; the oldest two (TF-070, TF-071, dated 11 Dec) are due 18 Dec and overdue from
  19 Dec 00:00 IST (18 Dec 18:30 UTC, `today_ist()`).
- 6 of them already have their lock (D3).
- land/flaky-fence (change 1, R-1066) adds TF-119 and TF-120 (owed:R-1066, due 24 Dec) and TF-121 (UNKNOWN).

## Decisions

### D1. Scope the hold by area (option A), not "the fix clears the lock" (option B)

B fails: every row already has a `fix`, so B clears every owed lock today; R-993 would never hold anything again
and the locks (the checks that stop a fault from coming back) would never be built. A keeps the pressure where the
fault can come back. The log shows how test faults come back: through app changes (TF-084: R-985 made a sheet 102 px
shorter; TF-071: the 0.83.0 What's new entry pushed a link out; TF-088: membershipRecheck.ts) or through the calendar
with fixed dates in tests and code (TF-087, TF-097). So an area is the files the fault comes back through, not only
test files (critic A1). Robot, workflow, doc and plan work changes none of those files, so it keeps landing, and it
is the work that builds the missing locks.

Area per row (`test_faults.lock_area`, `test_faults.in_area`):

| Row cause | Row workflow | Area | A branch is held when one of its own files matches |
|---|---|---|---|
| flow-scroll, flow-timing, part-leans-on-earlier-part, new-test-not-run-alone, fixture-fixed-date, test-expects-old-words, test-missing-native-stub, test-typecheck, outside-service-blip | qa-device.yml, qa-journeys.yml, ios.yml, ios-release.yml | phone | `^(apps/mobile/src/\|apps/dashboard/src/\|apps/dashboard/e2e-live/\|apps/mobile/qa/\|\.maestro/)`: every folder land.PHONE_DIRS runs phone tests for, plus the journeys' own tests (TF-081's fault was in e2e-live/support.mjs) |
| the same causes | any other (ci.yml, ...) | tests | `^(apps/\|deploy/\|packages/\|supabase/)` or a `.test`/`.spec` JS or TS file anywhere |
| card-paperwork | any | cards | `^docs/changes/` |
| checker-reads-system-ui, checker-wrong-rule, whole-run-cancelled | any | checks | `test_faults.is_check_path` (scripts/, .github/, apps/mobile/qa/ checkers, test files; not .md or .jsonl), the same rule that decides a real lock commit |
| every other cause (lint-not-run-before-push, doc-list-missing-row, app-bug, inherited-red, cloud-machine, unknown) | any | all | every file (the old rule) |

Python robot tests (`scripts/**/test_*.py`) are not in the "tests" area: they test the robots, live in scripts/ (the
checks area) and cannot bring back a fixed date in a panel test. A test in test_land.py keeps the phone area and
land.PHONE_DIRS in step.

Rejected: a 14-day stage that holds every branch again (critic A1 suggestion). With the areas above, all app work
already waits for the phone and test locks, so the pressure stays; a blanket stop is the fault this change removes.

### D2. Which files are the branch's own

`state()` computes `git merge-base <main> <head>` and `git diff --name-only <base> <head>`: the same files
phones_state() uses for the phone plan (R-1067). When the merge base is empty or the diff fails (LandError),
`paths` is None and every overdue row holds (the old rule). An empty list (a branch with no changes) is held only by
"all" rows.

### D3. Write down the 6 locks that already exist; keep 2 owed

| Row | Was | Lock | Proof (each commit on main changes a check; `test_faults.py check` verifies) |
|---|---|---|---|
| TF-087 (fixture-fixed-date, phone) | owed:R-1043 | ad982cbdc | the fixed-dates guard (R-1050) flags a QA fixture holding calendar dates no script shifts: qa-r951.csv, this fault |
| TF-095, TF-096 (fixture-fixed-date, phone) | owed:R-1043 | ad982cbdc | the same guard, TF-087's shape; their U1014 and U439 b parts are TF-088's, which stays owed |
| TF-099, TF-100 (card-paperwork) | owed:R-1043 | 1ced2e0fd | card_ready.py runs first in a release (scripts/release.py): an unfinished card stops the release in seconds, before the upload that refused it on 13 Dec. A release started another way skips it (critic C17; follow-up) |
| TF-085 (APP_BUG, app-bug) | owed:R-1042 | n/a: app bug | the row is the app bug F345; the log's rule gives an APP_BUG row "n/a: app bug". Its wrong tests stay owed in their own rows: U198 and U1014 try 1 in TF-084, U1014 try 2 (flow-scroll) in the same family as TF-101 and TF-114 |

Kept owed (critic A2, A3, checked 17 Dec):
- TF-070: R-994 recorded 6559291d3 on 11 Dec 14:33 UTC; R-932 (5b2c33955, 11 Dec 18:03 UTC) added a second fault to
  the row (u858 flow d: Profile kept its scroll place) and set it back to owed on purpose. The direction lint does
  not catch that part.
- TF-097: the fixed-dates guard passes a test that holds a fixed date but never reads the clock
  (fixed_dates_guard.py lines 15 to 21); TF-097's clock read was in pay.js, so the guard does not catch it.

Each recorded row's "what" gets one sentence naming the proof and "(recorded 17 Dec 2026, wait-guard R-1073)". No
other row or field changes. Still owed after this: TF-070 and TF-071 (due 18 Dec), TF-084 (19), TF-088 (20),
TF-097 (20, tests area), TF-101 (22), TF-114 (23), and on change 1's branch TF-119 and TF-120 (24). All but TF-097
are phone-area rows.

### D4. Proof that nothing else stops: the replay

build/replay_hold.py (read-only) runs, for every origin/land/* branch and the days 18, 19, 20, 21, 23 and 25 Dec, the
old rule (origin/main's log, no files) and the new rule (the checkout's log after the edits, the branch's own files;
None when they are not known, as the robot does), with land/flaky-fence's new rows added to both. Plan run, 17 Dec
2026 on main 21702262f (build/replay-plan-17dec.txt):

| Day | Held, old rule | Held, new rule |
|---|---|---|
| 18 Dec | 0 of 19 | 0 of 19 |
| 19 Dec | 19 of 19 | 8 of 19 |
| 20 Dec | 19 of 19 | 8 of 19 |
| 21 Dec | 19 of 19 | 8 of 19 |
| 23 Dec | 19 of 19 | 8 of 19 |
| 25 Dec | 18 of 19 | 7 of 19 |

The 8 are adm2-gym-details, flaky-fence, preview-phone-builds, r1007-bell, r1007-bell-a, r1008-topics, r953-gallery
and start-as-new-member: each has a phone count above 0 in the "touch" column. The other 11 (robot, workflow and
doc work: faster-check, r970-tracker-split, rel-design-ledger, r929-fixes, f408-firebase-config and 6 empty
branches) land on every day. The builder's run may list other branches (branches land and appear); the pass rule is:
every cell held by the new rule contains "/H(" only on a row whose phone or tests count is above 0, and the new count
is never above the old count.

### D5. Landing order and the 19 Dec deadline (hard)

land/wait-guard changes scripts, the fault log and docs only, so the robot starts no phone runs for it (PHONE_DIRS).
It must be on main before 18 Dec 18:30 UTC. Under the old rule it is held from then on: none of the rows it records
is overdue before 21 Dec (TF-087, 095, 096, 099 and 100 are due 20 Dec). On 21 Dec it lands again through the
"builds an overdue lock" exemption (its log gives TF-087 a lock commit). So a miss costs 2 days of no landing for
everyone. The builder stops and reports when the branch is not landed by 18 Dec 17:30 UTC; it never uses a direct
push. The pre-push stop for unexplained reds (prepush_fast.py, change 1) lets it through, because the push changes
docs/qa/test-faults.jsonl.

Lock builders for TF-071, TF-084, TF-088 and TF-101 edit rows next to rows this change edits (critic B7): they start
from main after this change lands, or the robot keeps their branch for a conflict.

### D6. Works with change 3 (land/faster-check, waiting to land)

faster-check changes land.py and test_land.py but not the R-993 block, owed_hold(), state() or the end of
OwedLocksHoldLanding. build/c8_edit.py was run on a copy of origin/land/faster-check (17 Dec): every edit applied and
all 21 new tests passed (the 6 Followups errors there come from workflow files the copy did not hold; they are the
same without the edits).

## Code

The build runs the files in this change's `build/` folder (sha256 first 16 hex: c8_edit.py 90ad57376b851cbc,
replay_hold.py 5fa2995c08fa85c7). `python build/c8_edit.py <repo root> tests|code|log` is all or nothing: every
edit's old text must be in its file once and its new text must not be there yet; it checks every edit of the mode
before it writes a file, and stops with "STOP: ..." naming the text (then the build writes it under "Open from build"
and stops). It handles Windows line ends. What it does:

- tests: test_land.py gets class OwedLocksHoldOnlyWhatTheyTouch (14 tests) after OwedLocksHoldLanding;
  test_test_faults.py gets class LockAreas (7 tests) after test_a_lock_commit_must_touch_a_check (the end of
  OwedLocksExpire).
- code: test_faults.py gets PHONE_AREA, TESTS_AREA, PHONE_WORKFLOWS, TEST_CAUSES, CHECK_CAUSES, AREA_NAMES,
  lock_area(), in_area() and holds() after overdue(); the report's OVERDUE text and the `overdue` command name the
  area; land.py's header, R-993 comment, owed_hold(..., paths=None) and state() (own files, None on failure);
  docs/LANDING.md's owed-lock paragraph.
- log: the 6 rows of D3 (it checks each row's old lock first).

Plan proof (17 Dec, scratch worktree of origin/main 21702262f): log, then `test_faults.py check --ref WORKTREE`
prints "ok"; before the code edit the 2 new classes give "FAILED (failures=3, errors=18)"; after it,
`python -m unittest test_land test_test_faults` gives "Ran 109 tests ... OK". A second run of a mode stops with
"STOP: ... already in the file" and writes nothing.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| land.py owed_hold() | every land/ branch, every robot run (land.yml) | still works: a release branch lands; still works: a red-main fix lands; still works: a branch that builds an overdue lock lands | test_land.py OwedLocksHoldLanding (unchanged) and OwedLocksHoldOnlyWhatTheyTouch |
| land.py state() | sweep(), `land.py status` (chats, helpers) | still works: the robot's other rules | test_land.py (all existing tests, incl. the phones-before-landing state tests) |
| land.py names imported by prepush_fast.py (LAND_PREFIX, is_release_branch, FIXES_RED_RE) | the laptop pre-push hook | still works: the pre-push hook | test_prepush_fast.py in ci.yml |
| test_faults.py report() and `overdue` | release_preflight.py (prints the fault report), chats | still works: the release check prints the fault report | test_test_faults.py LockAreas.test_report_says_which_branches_an_overdue_lock_holds; existing report tests |
| docs/qa/test-faults.jsonl (6 rows) | weekly repeats, LOCK LEAKED lines, the release preflight, owed_hold | the log stays valid | `python scripts/ci/test_faults.py check --ref WORKTREE` (before the commit) and `--ref HEAD` (after) print "ok" |
| docs/LANDING.md | chats that read how landing works | the doc says the rule the robot runs | task 1.3 proof (grep) |
| land.py (change 3 edits the same file) | land/faster-check | still works: the robot's other rules | c8_edit.py applied on a copy of origin/land/faster-check, 21 new tests pass (D6) |

## Who sees what

| Role or reader | What they see | What they can do |
|---|---|---|
| Owner | nothing new; robot, workflow and doc work keeps landing after 19 Dec; app work waits for the late test locks | nothing |
| Claude chats and builders | the robot's summary: a held branch's line names only the late locks whose area its files touch, with the area | build one of those locks, or wait |
| Members, owners, staff, trainers, HQ | nothing (no app, panel or HQ change) | nothing |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The robot holds a branch for a late lock | the branch's chat | "held: N fault-log lock(s) owed past 7 days touch this branch: ..." in the land.yml run summary | the run summary | the next robot run (every 30 minutes or after each CI run) |
| A late lock gets built and lands | every held branch's chat | the hold line is gone; the branch lands | the next robot run | the next robot run |

## Source of truth and refresh

The fault log on main (docs/qa/test-faults.jsonl) decides which locks are owed; the branch's own git diff decides
its files. The robot reads both on every run. No screens, so Android and iPhone do not differ.

## Risks

- App work (8 of 19 today) waits from 19 Dec until TF-070 and TF-071 get locks, then the next late phone and test
  locks. Accepted: that is where the faults come back. The report to the planning chat lists the 7 owed locks with
  due dates so each gets an owner.
- The "builds an overdue lock" exemption trusts any commit-shaped lock; CI's shallow checkout skips the commit check
  (critic B13). Older than this change; this change records only commits checked here. Follow-up: the robot runs
  lock_commit_problems on the rows a branch locks before it lets the branch through.
- An old copy of the fault log can set a recorded lock back (TF-070 shows a deliberate case). Follow-up: a check that
  a lock never goes from a commit back to "owed:" without a new fault in the same commit.
