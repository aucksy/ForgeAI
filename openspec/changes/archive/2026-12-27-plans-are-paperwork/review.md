# Review: plans-are-paperwork (R-1076)

Goldfish-critic, extra high effort, 17 Dec 2026 (agent a4a12e70b89f9b995). It read the four plan files, the code they
edit and their callers, and change 3's plan (faster-check). Each find below has its answer; every fix is in the plan
files and in the two scripts of design.md Appendix A, tried again on origin/main 21702262f.

Note: while the critic read the worktree, the 7b trial (run_end.py and the tell-robot jobs) was applied in it for a
test. So the critic saw 7b's files and wrote that 7b "is already on main" and that 9 files name openspec. Both are
wrong for main: `git grep -l openspec origin/main -- scripts .github apps packages deploy supabase tools package.json`
lists only land.py, test_land.py and test_flows_gate.py (checked again on 21702262f). Its other finds do not depend on
that and are real.

## A: must fix before build

| Find | Answer | Where |
|---|---|---|
| A1. A second branch can land untested: actions are worked out once per robot run; after the first "rebase and land at once", a second one rebases onto the new main and lands with no check of the two together (old bug; plan pushes would make it common). | Fixed. `sweep()` keeps `start_main`; pure `after_move()` turns "rebase_land" into "rebase" once the run has moved main. "land" needs nothing (a fast-forward push fails when main moved). Test test_a_second_branch_never_lands_untested_on_a_main_this_run_moved; scenario "Two branches wait at one plan push"; task 3.5. | design D8; land.py edits 8-9 |

## B: should fix

| Find | Answer | Where |
|---|---|---|
| B1. The savings are wrong: each "rebase and land at once" starts a full check on main, so machine time is the same; a plan push borrows only a push run, and robot landings start none, so task 3.3(a) could not pass. | Agreed. Owner summary and design now say the gain is waiting time, not machine time. `ci_scope.decide` also borrows full runs started by hand or by the robot (workflow_dispatch), never a pull-request run. Task 3.3 accepts "full" for the first plan push after a plain fast-forward landing and asks for "light" on a second push. Follow-up named in Risks: a light check for the robot's check of a landed paperwork-drift commit. | proposal "Time and money"; design Context, D10; spec scenarios; task 3.3 |
| B2. Waiting can be slower: nothing wakes the robot when main's check ends. | Fixed. land.yml's job also runs on a passed CI run on main (workflow_run, head branch main, conclusion success). The robot's own dispatched check on main raises no such event: change 7b's tell-robot job starts the robot for it. | design D7; land.yml edit 1; task 3.3(b) |
| B3. A no-check paperwork commit skips the quick checks that read it (store-truth.json is read by the store-claims check). | Fixed. The robot looks past only `docs/qa/fix-me.json` (`WALK_PAST`); a store-claims save is tested again as before. | design D5; test test_only_the_fix_list_is_looked_past; scenario "still works: a store-claims save is tested again" |
| B4. Merge conflict with change 3: the main_check block sat where change 3 inserts code; the "only the help text" claim was wrong. | Fixed. The block now goes after `dispatch()`. Claim corrected. Proof: a three-way merge (`git merge-file`) of this change's land.py, land.yml and LANDING.md with change 3's copies gives 0 conflicts; the merged land.py parses. | design D14; proposal mentor view |
| B5. Task 1.5's grep could not match LANDING.md (backtick). | Fixed: `git grep -n -F "openspec/**"` prints exactly 2 lines (tried). | task 1.5 |
| B6. Task 3.3 / 4.2 proof was circular (verify.md cited its own push). | Fixed: task 3.3 uses two plan pushes before verify.md; verify.md never cites its own push. | tasks 3.3, 4.2 |
| B7. The guard could go red over a note at the end of a line or a test title. | Fixed for notes: `PLAN_NOTE` drops ` # ...`, ` // ...` and `/* ... */` (after a space or `{`) before plan reads are counted; a glob such as `'openspec/**/*.md'` is still a read. A test title still counts (fails loud, the safe side), and the guard now prints a hint: cite the card number instead; list a plan in READ_BY_CODE only when code truly reads it. Docs rules unchanged. | design D2; 6 new asserts; scenarios "A note at the end...", "A line that only cites a plan in a title" |
| B8. The stage fix covered 1 of 3 lists; the "fails before" claim was inexact. | Fixed. New test: every `ci_scope.PAPER_DIRS` folder is paperwork in phone_gate (both rules) and release_scope. `notes/` added to those lists so they agree. Root cause proof restated: the new tests fail before ("FAILED (failures=5, errors=11)", "FAILED (failures=4)") and the live guard on a scratch tree names a new folder (task 3.1). | design D4; proposal Root cause |
| B9. `*/wear/*` in the whole-run list matched `openspec/specs/wear/spec.md`. | Fixed: `release_scope.classify` sorts docs/, notes/ and openspec/ to "skip" before the whole-run list. The watch code still needs the whole run (asserted). | design D4; scenario "A plan about the watch asks for no whole run" |

## C: minor

| Find | Answer |
|---|---|
| C1. The cache did nothing (`setdefault` evaluated main_check every time). | Fixed: `if main_sha not in _MAIN_CHECK`. |
| C2. Renames could fool the paperwork test. | Fixed: `--no-renames` in state()'s drift diff and in `fix_list_parent`. Scenario "A file moved from code into the notes is code". |
| C3. Red phones hidden as "wait" while main's check runs. | Fixed: `decide()` is unchanged; `hold_for_main()` runs after `gate_phones`, so "phones_red" stays. Test asserts it. |
| C4. Wrong facts (9 files; 7b on main; "paperwork rule unchanged"; the code-commit scenario). | The first two came from the 7b trial in the worktree (see the note above). The wait is now called new behaviour; the scenario now describes a code commit below a fix-me list save. |
| C5. Impact map missed qa_dispatch (pg.only_paperwork) and change 3's pre-push self-test. | Added: qa_dispatch now refuses a new whole run that would cancel a running one after a plan-only push (scenario "A plan push never cancels a running whole phone run"; tests test_nightly.py, test_release_speed.py). Change 3's pre-push self-test tries only docs/ paths: no change needed. |
| C6. Stale words (ci.yml header, phone_gate docstrings, land.py docstring). | phone_gate.py and land.py docstrings updated. ci.yml's header is left: change 3 rewrites that header; it points to ci_scope.py for the list (design D12). |
| C7. Task 3.1's scratch path has a space. | Quoted, with a note. |
| C8. The robot's self-test did not run the paperwork tests. | land.yml's self-test also runs test_ci_scope.py (no network, no git, under a second). ci.yml already runs it and is not edited. |

## Checked and found fine (by the critic)

Every edit anchor matched main; the test counts were right; the guard passes today; change 3 adds no `openspec` text
to ci.yml.

## After the fixes

Tried on origin/main 21702262f (17 Dec): before the code edit the new tests fail ("FAILED (failures=5, errors=11)",
"FAILED (failures=4)"); after it test_ci_scope.py runs 37 tests OK; test_phone_gate.py, test_land.py, test_fix_me.py,
test_cloud_checks_guard_main.py, test_flows_gate.py (43), test_qa_shards.py, test_release_cmd.py and
test_whole_run_flows.py are OK; the guard prints "52 named paths read, 0 not covered" and "0 top-level folders in
neither list (R-1076)". The trial edits were undone.
