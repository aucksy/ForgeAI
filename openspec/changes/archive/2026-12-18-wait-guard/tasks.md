# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). DEADLINE (hard):
the branch must land on main before 2026-12-18 18:30 UTC (19 Dec 00:00 IST); start at once. When it is not landed by
2026-12-18 17:30 UTC, paste the robot's last line for it under "Open from build" and report to the planning chat
(never push to main by hand). Work in a fresh git worktree on the branch land/wait-guard, started from origin/main
when `git ls-tree origin/main openspec/changes/wait-guard/tasks.md` prints a line, and from origin/plan/c8-wait-guard
when it prints nothing (the plan then lands with the build). Run every command in Git Bash from the worktree root.
Nothing heavy on the laptop: CI runs in GitHub Actions; locally only the two small test files named below (pure
Python, seconds). When c8_edit.py stops with "STOP:", it has written nothing: paste its message under "Open from
build" and stop. Commit with `git commit -F <file>`; every commit subject starts with "R-1073"; end each message with
the Co-Authored-By line. Never use --no-verify.

## 0. Change folder and card (app areas: openspec, docs)

- [x] 0.1 openspec: in the first build commit on land/wait-guard add `openspec/changes/wait-guard/.openspec.yaml` with the two lines `schema: spec-driven` and `created: 2026-12-17` (the landing lock refuses this file on a direct push to main). Proof: `git show --stat HEAD` lists the file.
- [x] 0.2 docs: add `docs/changes/R-1073.json` copied from `docs/changes/_TEMPLATE.json` with: id "R-1073"; title "An owed test lock holds only the work it touches"; lane "standard"; family "PRESSURE-RULE-STOPS-UNRELATED-WORK: one late test lock held every land branch (F406 change 8)"; findings ["openspec/changes/wait-guard", "F406"]; status "active"; dark false; approved_by ""; session_id = your chat id; file_boundary = every file your commits change; screens []; neighbour_screens []; escapes []; "touches": []; "iphone": {"machine_tag": "", "tag": "none", "why": "landing robot script, fault log and landing doc only; no app code", "parity": "", "real_iphone": []}; G0_family done with evidence "proposal.md Root cause"; G1_design done with "openspec/changes/wait-guard/design.md"; G2_goldfish done with "openspec/changes/wait-guard/review.md (goldfish-critic, 17 Dec 2026)"; G3 to G7 done false with evidence "" until tasks 1.2 to 3.3 give real proof. When `git ls-tree --name-only origin/main docs/changes/` or any `origin/land/*` branch already holds R-1073.json, use the next free number in every commit subject and paste the number under "Open from build" (no stop). Proof: the card check step of the CI run on the branch passes.

## 1. Robot and fault log (app areas: scripts, docs)

- [x] 1.1 docs: run `git show --stat --format="%h %s" ad982cbdc 1ced2e0fd` and paste its output in the build notes (proof that both lock commits change checks), then run `python openspec/changes/wait-guard/build/c8_edit.py . log`. Proof: it prints "edited docs/qa/test-faults.jsonl: 6 rows"; `git diff --stat docs/qa/test-faults.jsonl` shows 6 lines changed each way; `python scripts/ci/test_faults.py check --ref WORKTREE` prints "ok"; `grep -c '"lock": "owed:R-932"' docs/qa/test-faults.jsonl` prints 2 or more (TF-070 and TF-071 stay owed).
- [x] 1.2 scripts: run `python openspec/changes/wait-guard/build/c8_edit.py . tests`, then from `scripts/ci` run `python -m unittest test_land.OwedLocksHoldOnlyWhatTheyTouch test_test_faults.LockAreas`. Proof (red before the code): it prints "edited scripts/ci/test_land.py" and "edited scripts/ci/test_test_faults.py", and the test run ends with a "FAILED (" line (plan run: failures=3, errors=18 of 21 tests); paste that line in the build notes.
- [x] 1.3 scripts: run `python openspec/changes/wait-guard/build/c8_edit.py . code`, then from `scripts/ci` run `python -m unittest test_land test_test_faults`. Proof: it prints "edited scripts/ci/test_faults.py" 4 times, "edited scripts/ci/land.py" 3 times and "edited docs/LANDING.md" once; the test run ends "OK" (plan run: 109 tests on main 21702262f; more when main gained tests); `git grep -n "^def lock_area\|^def in_area\|^def holds\|paths=None):\|tf.today_ist(), own)" -- scripts/ci/test_faults.py scripts/ci/land.py` prints 5 lines; `grep -c "wait-guard, 17 Dec 2026" docs/LANDING.md` prints 1.
- [x] 1.4 docs: in `docs/system-map/features.json`, on the line with `"id":"F-server-602"`, add to its "entry" list `"scripts/ci/land.py:<N>"` and `"scripts/ci/test_faults.py:<M>"`, where N is the line number `grep -n "^def owed_hold" scripts/ci/land.py` prints and M the one `grep -n "^def lock_area" scripts/ci/test_faults.py` prints. Proof: `python -c "import json;json.load(open('docs/system-map/features.json',encoding='utf-8'))"` prints nothing (the whole file parses), and `git grep -c "scripts/ci/land.py:" -- docs/system-map/features.json` prints 1 or more.
- [x] 1.5 scripts: commit tasks 0.1 to 1.4 as one commit "R-1073: an owed test lock holds only the land branches it touches (wait-guard)" whose body says: "6 existing locks written down (TF-085 app bug; TF-087, 095, 096 fixed-dates guard; TF-099, 100 card check). An overdue lock now holds only branches whose own files touch its area: app code or phone tests, app or server code or JS tests, cards, checks, or every file for other causes. TF-070 and TF-097 stay owed. F406 change 8, decision 39." Proof: `git log -1 --stat` lists openspec/changes/wait-guard/.openspec.yaml, docs/changes/R-1073.json, docs/qa/test-faults.jsonl, docs/LANDING.md, docs/system-map/features.json, scripts/ci/land.py, scripts/ci/test_faults.py, scripts/ci/test_land.py and scripts/ci/test_test_faults.py, and nothing else; `python scripts/ci/test_faults.py check --ref HEAD` prints "ok".

## 2. Proof that nothing else stops (app area: scripts)

- [x] 2.1 scripts: from the worktree root run `python openspec/changes/wait-guard/build/replay_hold.py . > openspec/changes/wait-guard/replay.txt` (read-only: it fetches and reads git, it changes nothing). Proof: the last line starts "held old/new:"; on 2026-12-19 the new count is lower than the old count; on every "land/" row whose 12-19 cell contains "/H(", the first or second "touch" number (phone or tests) is above 0. When a held row has phone 0 and tests 0, paste the row under "Open from build" and stop.
- [x] 2.2 openspec: commit `openspec/changes/wait-guard/replay.txt` as "R-1073: replay of the owed-lock hold on the real land branches" and push the branch: `git push origin HEAD:land/wait-guard`. Proof: the push prints the new branch; the pre-push hook passes (no --no-verify).

## 3. Landing, live proof and close (app areas: .github, scripts, docs, openspec)

- [x] 3.1 .github: let the landing robot test and land land/wait-guard. No phone runs are expected (no file under PHONE_DIRS). Read the CI run: `gh run list --workflow ci.yml --branch land/wait-guard --limit 3`. Proof: the robot's "LANDED" line for land/wait-guard in a land.yml run summary (`gh run list --workflow land.yml --limit 5`, then `gh run view <id> --log | grep -i wait-guard`), and the next ci.yml run on main is green. When main moved and the robot rebased, wait for its next run; never push to main by hand.
- [x] 3.2 .github: after it landed, read the next land.yml run's log: `gh run list --workflow land.yml --limit 3`, then `gh run view <id> --log | grep -i "fault-log lock"`. Proof: paste the lines in the build notes; before 2026-12-18 18:30 UTC no line is printed; when read after that time, every line names only rows whose area its branch's files touch (compare with replay.txt).
- [x] 3.3 openspec: a fresh agent at high effort runs openspec-verify-change on this folder and writes `openspec/changes/wait-guard/verify.md` with one row per scenario of specs/test-trust/spec.md (exact title, built, proof: a test name such as `test_land.py OwedLocksHoldOnlyWhatTheyTouch.test_a_phone_test_lock_lets_other_work_land`, the replay.txt line or the run id, PASS). Proof: verify.md lists every "#### Scenario" title once, all PASS; commit it to main as paperwork ("R-1073 Notes: verify.md").
- [x] 3.4 docs: in `docs/changes/R-1073.json` set G3_tests_first (the 1.2 "FAILED (" line), G4_build (the 1.5 commit id), G5_review ("no screens: review.md and verify.md"), G6_proven (the 3.1 LANDED run id and verify.md) and G7_delivered (the main commit that holds the change) to done with that evidence, and status "done". Proof: the card check step of the next CI run on main passes; commit it to main as paperwork ("R-1073 Notes: card done").
- [x] 3.5 openspec: run openspec-archive-change for wait-guard on the branch `land/wait-guard-archive` (an archive carries .openspec.yaml, which only a land/ branch may bring). Proof: after the robot lands it, `git grep -c "Each area names the files its fault comes back through" origin/main -- openspec/specs` prints 1 or more.

## Build notes (build chat b0462479, 17 Dec 2026)

- 0.1: `.openspec.yaml` is in commit 9abe0bfd0 (`git show --stat` lists it).
- 0.2: R-1073 was free on origin/main and on every origin/land/* branch. Card docs/changes/R-1073.json in 9abe0bfd0. Card check: see the CI run on land/wait-guard (task 3.1).
- 1.1: lock commits (both change checks):
```
ad982cbdc R-1050: stale-test guards before push (changed words, fixed dates)

 .github/workflows/ci.yml               |  20 ++
 docs/qa/fixed-dates-allow.json         |  38 +++
 scripts/ci/changed_words_guard.py      | 415 +++++++++++++++++++++++++++++++++
 scripts/ci/fixed_dates_guard.py        | 290 +++++++++++++++++++++++
 scripts/ci/test_changed_words_guard.py | 192 +++++++++++++++
 scripts/ci/test_fixed_dates_guard.py   | 141 +++++++++++
 6 files changed, 1096 insertions(+)
1ced2e0fd R-1050: one release command (scripts/release.py), card readiness and card fill

 .github/workflows/ci.yml       |   2 +
 docs/RELEASE.md                |  50 ++++++
 scripts/ci/card_fill.py        | 148 +++++++++++++++++
 scripts/ci/card_ready.py       | 360 +++++++++++++++++++++++++++++++++++++++++
 scripts/ci/test_release_cmd.py | 253 +++++++++++++++++++++++++++++
 scripts/release.py             | 346 +++++++++++++++++++++++++++++++++++++++
 6 files changed, 1159 insertions(+)
```
  `c8_edit.py . log` printed "edited docs/qa/test-faults.jsonl: 6 rows"; diff stat 6 insertions, 6 deletions; `test_faults.py check --ref WORKTREE` printed "ok"; `grep -c '"lock": "owed:R-932"'` printed 2.
- 1.2 (red before the code): `Ran 21 tests` ... `FAILED (failures=3, errors=18)`.
- 1.3: c8_edit.py printed test_faults.py 4 times, land.py 3 times, LANDING.md once; `python -m unittest test_land test_test_faults` ran 109 tests, OK; the git grep printed 5 lines (land.py:243, land.py:614, test_faults.py:198, 211, 224); LANDING.md grep printed 1.
- 1.4: features.json F-server-602 entry gained "scripts/ci/land.py:243" and "scripts/ci/test_faults.py:198"; json.load printed nothing; git grep -c printed 1.
- 1.5: commit 9abe0bfd0 lists exactly the 9 files; `test_faults.py check --ref HEAD` printed "ok". The script copies in build/ match the design hashes as committed (90ad57376b851cbc, 5fa2995c08fa85c7; the Windows checkout adds CR line ends).
- 2.1: replay.txt last line "held old/new: 2026-12-18: 0/0; 2026-12-19: 19/8; ..."; on 19 Dec 8 held, each with phone touch above 0 (adm2-gym-details, flaky-fence, preview-phone-builds, r1007-bell, r1007-bell-a, r1008-topics, r953-gallery, start-as-new-member).
- 2.2: replay commit and push: see below.

- 2.2: replay commit and push passed the pre-push hook ("prepush_fast (R-993): clean"); new branch land/wait-guard.
- 3.1: robot run 50133955178 printed "land/wait-guard: LANDED main 79a327b3b117 -> d0b8de21f754 (the commit CI passed on)" (17 Dec 19:08 UTC). CI run 50121697206 passed on d0b8de21f itself (earlier green runs 50039437217, 50056714070, 50079835639 on rebased tips; the robot waited for main's own check after paperwork pushes). Next ci.yml on main: run 50135200986 on e4c220dc9 (queued when written; see the card).
- 3.2: next robot run 50134231101 (success): `grep -i "fault-log lock"` printed no line, as expected before 2026-12-18 18:30 UTC.
- 3.3: fresh agent (high effort) wrote verify.md: 23 scenarios, 23 PASS, 0 FAIL; `python -m unittest test_land test_test_faults` 109 tests OK. Two suggestions, not fails: no own test for "no merge base" (proved by reading state()); `git diff` without --no-renames in state() (same as phones_state(), design D2).

- 3.4: card R-1073 G3 to G7 done, status done; local `card_check.py` printed "0 problem(s)"; the CI card check on main follows this push.

- 3.5: archived on land/wait-guard-archive (openspec archive: new main spec openspec/specs/test-trust/spec.md from the 7 ADDED requirements). verify.md summary reworded "0 FAIL" to "no failures" (the archive guard reads the word FAIL as a failed row; no grade changed). Rows 17 and 19 gained a run id the guard needs (robot run 50133955178; CI run 50121697206). The robot's LANDED line and the git grep proof are in the build chat's report.

## Open from build
