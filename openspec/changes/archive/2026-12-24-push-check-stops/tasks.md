# Tasks (scripts/ci, docs)

- [x] 1.1 `scripts/ci/test_prepush_fast.py`: new class `ACrashNeverMeansYes` with one test for each scenario of the spec that has no test yet. Proof: red on the old script, output in this file.
  Red on the old script, 23 Dec 2026: `test_a_crash_before_the_branch_is_known_is_red: AssertionError: 0 != 1`; `test_a_push_line_is_never_skipped: Lists differ: [] != [{...}]`; the other 9 stop on the missing functions.
- [x] 1.2 `scripts/ci/prepush_fast.py`: D1 to D8, and the docstring line "Exit 0 = push" says the new rule. Proof: the test file is green.
  `Ran 70 tests in 29.334s OK` (after the code review).
- [x] 1.3 `docs/LANDING.md`: two sentences after "runs each new or changed test file alone": what a crash does on main and on a branch; and the sentence on the after-merge hook says that the laptop's hook folder does not hold it. Proof: git diff.
  Done.
- [x] 1.4 Real run on the laptop: `pf.COPY_TIMEOUT = 0.01` and `pf.main(['--sha', <a notes commit of main>, '--ref', 'refs/heads/main', '--no-fetch'])`, then the same with a land/ ref. Proof: exit codes and last lines here.
  main: `CRASHED: RuntimeError: could not make a clean copy of the pushed commit (over 0.01 s). The push to main is stopped: run it again.` exit 1. land/x: `CRASHED, push allowed: ... Land CI runs the checks before main moves.` exit 0.
- [x] 1.5 `docs/qa/test-faults.jsonl` or `D:/Brain/Dev-Framework/misses-log.md`: one line for the fault; one row in `D:/Brain/Dev-Framework/gap-register.md` that names push-check-stops. Proof: the lines.
  Both written.

- [x] 2.1 (23 Dec 2026, after the red landing 51347890756) `scripts/ci/tryout_plan.py`, `scripts/ci/test_tryout_plan.py`: the try-out runs `apps/dashboard/test/legal/dataFlows.test.ts` with every change of a file that this test reads (`read_by_it`): it reads all files of the apps and the Workers, so no import leads to it. Proof: test_the_test_that_reads_every_file_runs_with_a_worker_change; 35 tests OK in 45 s.
- [x] 1.6 `scripts/ci/behind_main.py`, `scripts/ci/test_behind_main.py` (main manager, ANSWERS 19:45): the push is refused too when the FOLDER that types it holds old push check files (scripts/ci, scripts/githooks), at HEAD or on disk, because the laptop hook runs the push check from that folder. An own edit of the check, a tag, a delete and a release branch go. Proof: class OldFolder, 9 tests: new commit + old folder refused; new commit + new folder goes; a branch that edits the check goes.
  Red before the code: the old file has no folder check, so "new commit + old folder" gave 0 (2 tests run on the old file: both red; f0b678979 on 23 Dec is the real case). Green after: 9 of 9.
- [x] 1.7 `scripts/ci/test_app_key.py` (24 Dec 2026): this test gives each helper script 300 seconds, not 60. With two pushes and three new work folders at one time the laptop was too slow, and two pushes stopped at 60 seconds (Mobile 10:06, Watch 10:18). The limit only catches a script that hangs. Proof: the test file is green; the next push of a branch that changes it.

## Open from build
