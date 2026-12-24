# Verify: push-check-stops (F557, R-1222)

Fresh verifier, 24 Dec 2026, 05:20 IST, on commit 298ce97c1. Each named test was opened and read. The scripts are the same as on origin/main (46d0f2c23), so this plan is in use today.

Short names for the proof:

- **CI** = run 51460357725, job "check", on commit b65e07d1b. No file of this plan changed after it.
- **pf** = scripts/ci/test_prepush_fast.py, class ACrashNeverMeansYes. CI: "Ran 70 tests, OK".
- **folder** = scripts/ci/test_behind_main_folder.py, class OldFolder, 9 tests. CI: "Ran 24 tests, OK" together with the 15 of test_behind_main.py.
- **run here** = a short call of `behind_main.py` on this laptop, no push.

The laptop hook (D:/Brain/tools/githooks/mettleup/pre-push) runs two checks: first `behind_main.py`, then `prepush_fast.py`. This plan changed both. Both are judged.

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | A crash before the direct-to-main check | scripts/ci/test_prepush_fast.py `test_a_crash_before_the_direct_check` (green in CI run 51563104224): every git call times out; main gives 1 and "run it again" | PASS |
| 2 | The folder step fails on main | scripts/ci/test_prepush_fast.py, pf `test_the_folder_step_fails`: main gives 1 with "run it again" and "clean copy" | PASS |
| 3 | A half-made folder is not a good folder | scripts/ci/test_prepush_fast.py, pf `test_a_half_made_folder_is_not_good` (the folder exists, git answers 128: error; a timeout: error). `make_copy` stands before every check in `check_push` (read), and scenario 2 proves the answer | PASS |
| 4 | The push lines cannot be read | scripts/ci/test_prepush_fast.py, pf `test_a_crash_before_the_branch_is_known_is_red`: the real script gets "one-word", exit 1, "run it again" | PASS |
| 5 | A crash of the check mode is red | scripts/ci/test_prepush_fast.py, the same test: the real script with `--ci-steps` and no base, exit 1 | PASS |
| 6 | Git answers an error | scripts/ci/test_prepush_fast.py, pf `test_a_git_error_is_never_clean`: errors of `diff` and `merge-base` give 1 and nothing is remembered; the real `must_git` raises on a real wrong commit | PASS |
| 7 | A push line with spaces in the local name | `behind_main.py` now reads the line from the right. scripts/ci/test_behind_main_folder.py `test_a_local_name_with_spaces_is_judged_too`: `HEAD^{/fix a bug}` to main from an old folder gives 1 (before, the line was skipped and gave 0). `prepush_fast.py`: scripts/ci/test_prepush_fast.py `test_a_push_line_is_never_skipped` | PASS |
| 8 | The pushed fault log cannot be read | scripts/ci/test_prepush_fast.py, pf `test_a_pushed_fault_log_that_cannot_be_read`: main 1 and the file is named, also when main's own copy is broken | PASS |
| 9 | A full disk | scripts/ci/test_prepush_fast.py, pf `test_a_full_disk_does_not_stop_a_clean_push`: `remember` does not raise when its file cannot be written; "clean" and 0 come after it (read) | PASS |
| 10 | Clean-up is slow | scripts/ci/test_prepush_fast.py, pf `test_clean_up_never_changes_the_answer`: the git part of the clean-up times out; 0 stays 0 and 1 stays 1 | PASS |
| 11 | Still works: a crash on a land/ push | scripts/ci/test_prepush_fast.py, pf `test_a_crash_before_the_direct_check` and `test_the_folder_step_fails`: land/x gives 0 with "CRASHED, push allowed". lab/ uses the same rule (`crash_code`, read) | PASS |
| 12 | Still works: a clean push to main | scripts/ci/test_prepush_fast.py, pf `test_still_works_a_clean_push_and_a_refused_one`: 0 and "clean". The steps are stand-ins and no file is changed; no real notes push was watched | PASS |
| 13 | Still works: code straight to main is refused | scripts/ci/test_prepush_fast.py, the same test: the direct check says 2, the push gives 2 | PASS |
| 14 | Still works: the after-merge hook | scripts/ci/test_prepush_fast.py, `test_after_merge_prints_a_failing_check_and_exits_0` (prints the problem, 0) and `test_the_post_merge_hook` (the hook ends in `\|\| true`) | PASS |
| 15 | A new commit pushed from an old folder | scripts/ci/test_behind_main_folder.py, folder: old commit in the folder, old file on disk, missing file, push typed in a subfolder: all 1; the file and `git merge origin/main` or `git checkout HEAD --` are in the words | PASS |
| 16 | Still works: a branch that changes the push check | scripts/ci/test_behind_main_folder.py, folder: an own edit in a commit, and one not in a commit: 0 | PASS |

16 PASS, 0 NOT PROVEN, 0 LIVE LATER.

## Finds

1. **A crash of `behind_main.py` still says "allowed", also for a push to main.** scripts/ci/behind_main.py:226-228 catches every error and returns 0. Run here, with a push line to main and git that cannot answer: "behind_main CRASHED, allowed", exit 0. This is the fault type of this plan (CRASH-MEANS-YES) in the check that the plan added in task 1.6. The second check still runs, but from the folder. So with an old folder and one git error, the old check judges a push to main again, which is the case of f0b678979. The requirement says that a crashed check stops a push to main. No scenario names this script, and no test covers it. Its git calls also have no time limit (`run_git`).
2. **Scenario 7: `behind_main.py` skips a push line with spaces.** scripts/ci/behind_main.py:187-189. The same fault was repaired in `parse_pushes` of `prepush_fast.py` and stayed here. Missing: read the line from its end, stop when it cannot be read, and one test for each.
3. Known and open, not new: the laptop hook says "allowed" when git cannot name the folder, or when `input=$(cat)` fails. Both are on the yes list (review.md).

## Third look (24 Dec 2026, a fresh verifier, on commit 0bdc680be)

- Row 7 is PASS now. Both test files ran green in CI run 51563104224 (job "check"). Find 1 (a crash says "allowed" for main) is repaired too: `test_a_crash_stops_a_push_to_main_only`.
