# Review: wait-guard (goldfish-critic, extra high effort, 17 Dec 2026)

The critic read the change folder, land.py, test_faults.py, their tests, the fault log, ci_scope.py,
fixed_dates_guard.py, payBudget.test.mjs, R-994.json and LANDING.md (read-only, no shell). Result: 5 A, 8 B, 4 C.
Every A is fixed in the plan; each fix was re-proved on main 21702262f (see "Checked").

| # | Sev | Find | Checked | Fix taken |
|---|---|---|---|---|
| A1 | A | The phone area (apps/mobile/qa/, .maestro/ only) let through the branches that bring phone-test faults back: the log shows they come back through app changes (TF-084, TF-071, TF-088, TF-081) or the calendar | True: TF-084 "R-985 made a sheet 102 px shorter", TF-071 "What's new pushed a link out" | Areas now follow where a fault comes back (design D1): phone = land.PHONE_DIRS + apps/dashboard/e2e-live/ + .maestro/; tests = apps/, deploy/, packages/, supabase/, JS test files; checks = is_check_path. A test keeps the phone area in step with PHONE_DIRS. Replay: 8 of 19 held on 19 Dec (was 3), every one changes app code or phone tests. The suggested 14-day all-stop is rejected (D1: app work already waits; a blanket stop is the fault being fixed) |
| A2 | A | TF-097's lock ad982cbdc does not catch TF-097 (its clock read was in pay.js; the guard passes a test that never reads the clock) | True: fixed_dates_guard.py lines 15 to 21; TF-097 row text | TF-097 stays owed (D3). It is in the "tests" area, which no longer holds robot tests (scripts/**/test_*.py), so robot and doc work still lands from 21 Dec |
| A3 | A | TF-070's lock was recorded on 11 Dec and later set back to owed | True: 79cc5931a (R-994, 14:33 UTC) recorded 6559291d3; 5b2c33955 (R-932, 18:03 UTC) added the u858 flow d fault and set it to owed on purpose | TF-070 stays owed (D3). The deadline is now hard: the branch must land before 18 Dec 18:30 UTC, or it waits until 21 Dec (D5); the builder stops and reports at 17:30 UTC. Follow-up: a check that a lock never goes back to owed without a new fault |
| A4 | A | build/ scripts are not paperwork, so a direct push to main refuses them and the builder's fresh worktree has no script | True (ci_scope paper dirs) | The plan goes on plan/c8-wait-guard, not main (planning chat, 17 Dec 15:15 IST); the builder starts land/wait-guard from that branch, so the plan and its scripts land with the build (tasks preamble) |
| A5 | A | Task 1.4's proof parsed each features.json line alone; every line ends in "}," so it always fails | True (ran it: "Extra data") | Proof parses the whole file (`json.load`), run and passing |
| B6 | B | `test_faults.py check` defaults to origin/main, so it proved nothing about the edit | True (`--ref` default origin/main; WORKTREE supported) | 1.1 uses `--ref WORKTREE`, 1.5 `--ref HEAD` |
| B7 | B | Rows edited here sit next to still-owed rows, so lock builders for TF-071, 084, 088, 101 get a rebase conflict | True (adjacent lines) | D5: lock builders start from main after this lands; said in the report to the planning chat |
| B8 | B | Change 1 (land/flaky-fence) stalls from 19 Dec and TF-071's lock has no owner | True (replay) | Report to the planning chat: the 7 owed locks with due dates need owners now; flaky-fence must land before 18 Dec 18:30 UTC or carry a lock |
| B9 | B | qa-journeys' e2e-live and the qa/ screen checkers were outside their areas | True | Phone area adds apps/dashboard/e2e-live/; checks area uses is_check_path |
| B10 | B | The edit script was not all or nothing and could insert twice on a re-run; asserts vanish under -O | True | apply(): checks every edit first, refuses text already present, raises SystemExit "STOP: ..."; a second run tested: it stops and writes nothing |
| B11 | B | The replay used [] for no merge base (robot uses None), split paths on spaces, and task 2.1's "/H" test matched nothing | True | None when no base, splitlines(), task 2.1 checks "/H(" with the phone or tests count |
| B12 | B | docs/LANDING.md still says "holds every other land branch" | True (lines 38 to 42) | c8_edit.py code mode rewrites that paragraph; proof in task 1.3 |
| B13 | B | Any commit-shaped lock opens the "builds an overdue lock" exemption; CI's shallow checkout skips the commit check | True; older than this change | Not needed for this change any more (it no longer lands late through that exemption on 19 or 20 Dec, and it records only commits checked here). Follow-up for the planning chat (design Risks) |
| C14 | C | TF-085's note wrongly said both wrong tests are TF-084's | True: U1014 try 2 is a flow-scroll fault | Note now: U198 and U1014 try 1 in TF-084; U1014 try 2 in the flow-scroll family with TF-101 and TF-114. TF-085 keeps "n/a: app bug" (an APP_BUG row; recording it stops an "all"-area row from holding every branch from 20 Dec, found in the re-run replay) |
| C15 | C | LockAreas landed inside OwedLocksExpire, moving 2 tests | True | Anchor is now the last line of test_a_lock_commit_must_touch_a_check |
| C16 | C | `land.py status` is neither read-only nor light | True | Task 3.2 reads the land.yml run log instead |
| C17 | C | ad982cbdc and 1ced2e0fd appear in no doc; card_ready.py runs only through scripts/release.py; a failed diff gave an empty file list | True | Task 1.1 pastes `git show --stat` of both; D3 names the release.py limit; state() turns a failed diff into None (held, old rule), with a test |

## Checked (17 Dec 2026, scratch worktree of origin/main 21702262f)

- log mode: "edited docs/qa/test-faults.jsonl: 6 rows"; `test_faults.py check --ref WORKTREE`: ok.
- tests mode, new classes before the code: "FAILED (failures=3, errors=18)" (21 tests).
- code mode, `python -m unittest test_land test_test_faults`: "Ran 109 tests ... OK".
- A second run of tests or code mode: "STOP: ... already in the file", nothing written.
- On a copy of origin/land/faster-check: all edits apply, the 21 new tests pass.
- Replay (build/replay-plan-17dec.txt): held old/new 18 Dec 0/0; 19 Dec 19/8; 20 Dec 19/8; 21 Dec 19/8; 23 Dec 19/8;
  25 Dec 18/7.
