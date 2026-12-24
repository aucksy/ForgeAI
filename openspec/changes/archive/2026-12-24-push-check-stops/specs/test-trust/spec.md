# test-trust (delta: push-check-stops)

## ADDED Requirements

### Requirement: A crashed push check never lets a push reach main
The check before a push SHALL stop a push to main when the check itself fails. A push to another branch SHALL go on with a warning.

#### Scenario: a crash before the direct-to-main check
- WHEN a git question takes over its limit during a push to main
- THEN the push is refused with exit 1 and the words "run it again"

#### Scenario: the folder step fails on main
- WHEN the clean copy of the pushed commit cannot be made during a push to main
- THEN the push is refused with exit 1 and the words "run it again"

#### Scenario: a half-made folder is not a good folder
- WHEN `git worktree add` answers an error but the folder exists
- THEN the checks do not run on it, and the push gets the answer of a crash

#### Scenario: the push lines cannot be read
- WHEN the check crashes before it knows the branch
- THEN it exits 1

#### Scenario: a crash of the check mode is red
- WHEN `--ci-steps`, run by hand, crashes
- THEN it exits 1

#### Scenario: git answers an error
- WHEN git cannot list the changed files of a push to main
- THEN the push is refused; it is never "clean", and nothing is remembered

#### Scenario: a push line with spaces in the local name
- WHEN git gives a line whose local name holds spaces and whose target is main
- THEN the push gets every check of a push to main

#### Scenario: the pushed fault log cannot be read
- WHEN a push to main holds a fault log that is not readable
- THEN the push is refused

#### Scenario: a full disk
- WHEN the memory of clean checks cannot be written
- THEN the answer of the checks stands

#### Scenario: clean-up is slow
- WHEN the clean copy cannot be removed after the checks
- THEN the answer of the checks stands: 0 stays 0 and 1 stays 1

#### Scenario: still works: a crash on a land/ push
- WHEN the check crashes during a push to land/ or lab/
- THEN the push goes on with exit 0 and a line that starts with "prepush_fast (R-993) CRASHED, push allowed"

#### Scenario: still works: a clean push to main
- WHEN every check passes on a push of notes to main
- THEN the push goes on with exit 0

#### Scenario: still works: code straight to main is refused
- WHEN the direct-to-main check says no
- THEN the push is refused with exit 2

#### Scenario: still works: the after-merge hook
- WHEN the after-merge mode, where its hook is switched on, finds a problem
- THEN it prints it, and the merge stays

#### Scenario: a new commit pushed from an old folder
- WHEN the pushed commit is up to date, but the folder that types the push holds older files of scripts/ci or scripts/githooks than main
- THEN the push is refused with exit 1, the files are named, and the command that brings main in is shown

#### Scenario: still works: a branch that changes the push check
- WHEN the folder has main and an own edit of the push check, saved in a commit or not
- THEN the push goes on
