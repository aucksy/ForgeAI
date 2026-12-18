# Review: fixlist-per-kind (R-1075)

goldfish-critic, extra high effort, 17 Dec 2026, given the change folder, the system map, openspec/specs, the code
after change 4 and this plan (scratch worktree), and change 7b's edit script. Verdict before fixes: 2 A, 7 B, 13 C.
After the fixes below: red 30 new tests on the old code, 71 + 89 + 9 OK on the new code, and a read-only replay of
69 real runs on main and land/ branches with 0 failed reads (design.md Appendix A).

| # | Find | Answer |
|---|---|---|
| A1 | Main only misses most second tries: the robot's iPhone trials run only on land/ branches (10 trial-only flows), and a branch that lands with no rebase gets no build check on main. | Fixed (D4): the sweep reads main and land/ branches (never pull requests, preview/ or plan/). Tests: test_only_main_and_land_branches_are_read, the sweep test (a preview/ run is skipped). Replay: 69 real runs, 4 of them iPhone runs, read with 0 failures. Owner summary, spec and design say so. |
| A2 | The panel block stops every deploy of the panel Worker (also the app's server calls, join pages, website, timed jobs) with no way out; fixing the test does not clear the entry. | Fixed (D12): the owner summary names what the Worker serves and asks question 1 (my pick: block, 13 Dec rule); every iPhone and panel stop ends with the way-out line (fix, then delete the row in a commit that names the fix, or wait 5 green days). Tests: PanelFixList and FixListKinds check the last line. |
| B1 | A red run turned green by "Re-run failed jobs" is never read again; for the 14 do-not-retry iPhone flows and protected panel tests that is the only flaky signal, so the proposal's "13 Dec rule holds on iPhone" is too wide. | Part fixed (D14): runs are read per try ("<id>.<try>"), so a re-run's new FLAKY lines are recorded, and reading the same FLAKY run again never clears green days (test added). Counting red-then-green across tries is a follow-up, stated in the proposal (Mentor view, Out of scope) and the claim is narrowed. |
| B2 | All 44 iPhone flows are protected, so the iPhone entries list always looks empty; the examples (an unprotected ios-r951 entry) cannot happen. | Fixed (D15): the iPhone and panel report parts show their protected reds of 7 days. Test: test_the_report_shows_protected_iphone_reds_and_runs_not_read. The proposal example now shows the protected block; the unprotected scenario stays as the rule for a flow that gets an unprotected area later (its test uses a made-up area map on purpose). |
| B3 | A run the sweep cannot read leaves the 3-day window and is dropped quietly. | Fixed (D13): it is kept under "unread" with its reason, every report shows "Not read (...)", and a later read removes it. Tested in the sweep test. |
| B4 | ios-release.yml started by hand never runs phone_gate.py --ios, so the TestFlight block can be bypassed. | Not changed here (it holds for change 4's check too). Wording fixed: "the TestFlight upload started by the release command"; follow-up 2 in the proposal. Reported to the planning chat. |
| B5 | The verdict check compared zero with non-zero only. | Fixed (D6): N must equal the FLAKY names. Test: a log with 1 name and "second tries: 2" stops the read. |
| B6 | Task 1.3's grep prints 4 lines, not 3. | Fixed: 4 lines, each named. |
| B7 | Up to 12 pushes a day to main add main CI runs after rebased landings. | Kept, reasons in design.md Risks: main already moves by paperwork many times a day; the remedy, if seen, is a longer cron. |
| C1 | Task 0.2 "next free number" clashes with R-1075 in the code. | Fixed: stop and write "R-1075 taken". |
| C2 | Task 1.2's exact counts depend on change 4 landing as planned. | Fixed: a name check (every failing test is a new class) passes the task when counts differ. |
| C3 | Task 4.1's grep path and "table rows" were unclear. | Fixed: full paths, "minus 1 (the header line)". |
| C4 | Task 3.2 demanded green with no room for a real "could not read". | Fixed: red only with pasted "could not read" lines. |
| C5 | The 7b scenario's proof cannot fail when 7b lands after this change. | Accepted: 7b's own edit script asserts each old text once; Appendix A ran both orders on 7b's real plan (abc159b44). |
| C6 | cp1252 print crash on the laptop for a title outside the code page. | Fixed in tasks 1.4 and 3.1: PYTHONIOENCODING=utf-8. |
| C7 | Push retries re-read every log; a long first sweep may pass 20 minutes. | Fixed: a sweep reads at most 60 runs of each kind, oldest first (SWEEP_MAX; the rest the next sweep), and pushes what it read; the first fill runs on the laptop (task 3.1). |
| C8 | deploy_gate ignores a failed fetch and may read an old list offline. | Kept: tree_problems already needs origin/main current; noted as a follow-up for deploy_gate itself. |
| C9 | A FLAKY run read after newer green runs clears earned green days. | Kept: the error keeps an entry longer, never removes it early (design.md Risks). |
| C10 | TestFlight printed each block twice. | Fixed: "BLOCKS:" lines are left out; each block is said once as the error line. Tested. |
| C11 | A cancelled admin-journeys step was called "a light run". | Fixed: "no admin journeys ran to the end (a light run, or they were cancelled)". |
| C12 | UTC dates against the India day: a block up to 5.5 hours early. | Kept: same as the Android part today (design.md Risks). |
| C13 | journeys/F-server-613.json and F-server-615.json are not updated. | Kept for the archive step (openspec-archive-change updates the system map journeys); the feature row is added now. |
| Weak proofs | "two jobs push at once" and "landing while the sweep commits" are text checks only; the unprotected iPhone flow uses a made-up area map. | Accepted: the push loop is the record job's proven loop (change 5); the paperwork rule has its own tests in test_land.py; the made-up map is on purpose (no unprotected iPhone flow exists today). |

Checks that found nothing (critic): run_kind reads the workflow path like nightly.lane_of; the record job is skipped on
the schedule; 7b's edits find their text once; change 3's journeys jobs keep the step name; fix-me.json is paperwork;
no workflow runs `fix_me.py check`; listed() has one caller; FLAKY lines reach the log through the Verdict step;
every early return of ios_gate returns 1; paging and the read-list size are fine.
