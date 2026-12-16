# UAT and proof log: keep-system-map-current (16 Dec 2026)

Lane: Standard. No Android or iPhone screen changes, so no phone pictures: the UAT is the real job on GitHub.
Builder: side session 09ae953c (not the verifier). Times are UTC.

## Build and land (tasks 1-2, 4.1)

| What | Result | Proof |
|---|---|---|
| Gap list tests on the laptop | 32 tests OK in 1.5 s (one small test file) | local run, 16 Dec |
| Laptop pre-push hook on the push of f29ee0d5b | "System map gap list tests ok 1.9s", "Build-check scope guard (R-887) ok", "prepush_fast (R-993): clean" | push to land/system-map-upkeep, 13:54 |
| Build check on the land branch (f29ee0d5b) | success, step "System map gap list tests" green | run 49812923276 |
| Job dry run on the land branch | success; 32 tests OK; "impact.json is up to date"; 1,799 app code files: 1,403 in the map, 333 linked, 63 need a person; 1 gone; push step skipped; "Dry run on land/system-map-upkeep: nothing pushed. Map files that would change: 2" | run 49812923493 |
| Broken tool turns the build check red | step "System map gap list tests" red; failed test test_a_file_whose_users_are_unknown_too_needs_a_person ("3 steps checked" != "4 steps checked"); run cancelled; branch proof/system-map-red deleted | run 49813221923 (commit 2ac5c5f92, made on GitHub); duplicate run 49813214535 cancelled |
| Broken tool stops the System map job before it writes | job started by hand on a throwaway branch with the same broken tool (commit 3ffd3cf3e): "Gap list tests" red with the same failed test; "Rebuild the connection index", "Write the gap list" and "Push" skipped; nothing pushed; branch proof/system-map-job-red deleted; its two build check runs (49833847969, 49833855194) cancelled | run 49833938865 |
| Robot: main moved by code (698f3c9df, 2e256c7dd) | "green on f29ee0d5b6cb, but main moved on (code); rebased to 660f32a3b63a and CI started on it" | robot run 49822243819 |
| Build check on the rebased commit 660f32a3b | success | run 49822416489 |
| Robot lands it | "land/system-map-upkeep: LANDED main 2e256c7dde3c -> 660f32a3b63a (the commit CI passed on); started system-map.yml on main" | robot run 49832552953 (started by hand: a robot-dispatched build check does not wake the robot; its timed sweep runs at :07 and :37) |

## Happy path: the first real run on main (task 4.2)

| What | Result | Proof |
|---|---|---|
| The robot's follow-up start on main | "Building from main at 660f32a3"; tests OK; "impact.json is up to date"; 1,799 / 1,403 / 333 / 63 / 1 | run 49832751410 |
| It pushed to land/system-map and started the build check | "Pushed c18b584d (built from main at 660f32a3b63a) to land/system-map and started the build check on it" | run 49832751410; build check run 49832909432 |
| The map commit holds only script-made files | c18b584d0 by github-actions[bot]: docs/system-map/GAPS.md and gaps.json only (impact.json unchanged, so not in it) | git show --stat c18b584d0 |

| Robot: main moved again (8ec25ac06, e0d0d19a1: CLAUDE.md, PROGRESS.md, docs/history; the robot counts them as code) | "land/system-map: green on c18b584d0dc1, but main moved on (code); rebased to 470107dd089e and CI started on it" | robot run 49842974837; build check run 49843147215 |
| Build check on the rebased map commit 470107dd0 | success (16:13-16:49) | run 49843147215 |
| Robot: main moved only by paperwork this time (ffa6c5c5e, 567e8d0d6, d2ec6657e: notes and CLAUDE.md, all paper by ci_scope) and main green (run 49849942482) | "land/system-map: LANDED 6afada583326 (CI passed on 470107dd089e; main had moved only by paperwork, which no test reads); ci.yml started on main for this commit"; no follow-up start of system-map.yml (the map files start nothing, so no loop) | robot run 49851262506 (started by hand, 16:50) |
| The map files on main | 6afada583 by github-actions[bot]: docs/system-map/GAPS.md and gaps.json only; GAPS.md says "1,799 app code files: 1,403 in the map, 333 linked, 63 need a person; 1 map entries name a file that is gone." | git show --stat 6afada583 |
| Main's build check on the landed commit (release gate) | success, 16:51-17:26 UTC | run 49851445860 |

## Negative: running it again reads the current main and pushes nothing (task 4.3)

| What | Result | Proof |
|---|---|---|
| Started by hand on main, not dry, right after the map landed | "Building from main at 6afada58"; tests OK; "impact.json is up to date"; 1,799 / 1,403 / 333 / 63 / 1; "The map is already current at 6afada583326: nothing to land."; no land/system-map branch made | run 49851691638 (16:52-16:53) |

## The job's push step, tested as written (task 2.3)

| What | Result | Proof |
|---|---|---|
| Three bash tests run the step's own `run:` block against a local origin | 35 tests OK on the laptop with SYSTEM_MAP_BASH_TESTS=1 (15.9 s); without it 32 run and 3 skip (1.7 s) | local runs, 16:23 |
| First laptop run | one red: "nothing new" went on to `git commit` ("nothing to commit"). Cause: the test's git, not the job. Git for Windows sets core.autocrlf=true in its own settings file, so `git status` saw a rewritten file with the same text as changed. The GitHub runner (Linux) has no such setting, and the real run 49832751410 left the unchanged impact.json out of its commit. Fix: the tests set core.autocrlf=false like the runner. | local run, 16:21; time-lost row: none (a new test, red on its first laptop run, never in CI) |
| Each test catches a real fault | four breaks of the step in a copy of the job file, each caught: no checkout of the newest main (test_main_moves_during_a_run); never building again when main moved (same test); keeping the older waiting branch (test_a_run_with_nothing_new_pushes_nothing_and_deletes_a_waiting_map_branch); pushing without starting the build check (test_something_new_is_one_commit_of_map_files_on_land_system_map_and_the_build_check_starts) | local run, 16:23 |
| The same tests on Linux, inside the job | "Ran 35 tests in 0.748s", "OK" (none skipped); then the dry run: 1,799 / 1,403 / 333 / 63 / 1, "Dry run on land/system-map-proofs: nothing pushed. Map files that would change: 2" | job run 49846304318 (push of d739b601b to land/system-map-proofs, 16:27) |

## Plans see the gap, and the archive waits for the map (tasks 5.1-5.3, added 16 Dec 2026)

| What | Result | Proof |
|---|---|---|
| Impact scan tests (D:/Brain/tools/openspec/test_impact_scan.py, a throwaway repo with a tiny map) | 4 tests OK: a file the map knows shows its features and journeys; without gaps.json a file the map does not know scans as before; with gaps.json it shows the coverage line, the linked file's likely features and how it was linked, and the robot file's reason; the header dates the map rows and the gap list by their own commits | local run, 22:13 IST |
| The same tests against the old scan (backup impact_scan.before-2026-12-16.py) | 2 of 4 red (the gap list and the header dates), 2 green (the "as before" ones): the tests catch the new behaviour | local run, 22:14 IST |
| The real scan on this repo with the land/system-map gap list (a copy, removed after) | gymFirst.ts: linked 1 step, 12 likely features; waCheckPhase.ts: linked 2 steps, 3 likely features; .github/workflows/system-map.yml: "build or test robot: a script cannot tell its features"; WelcomeScreen.tsx: its features as before; coverage "1403 of 1799 ... 333 more are linked by script; 63 need a person" | local run, 22:12 IST |
| Guard tests (~/.claude/hooks/test_openspec_guard.py, the whole file) | "RESULT: ALL PASS", 85 cases (7 new: refused while tasks.md names gap-list files, in tasks.md order; the refusal names the first 3 and counts the rest ("(and 1 more)"); passes once features.json names them; passes when no named file is listed, also for a longer or deeper path; design.md-only names never block; a hand move is refused too; no gaps.json, no check) | local runs, 22:16 IST and 22:35 IST (after the fresh check) |
| The guard on this change's own tasks.md (copies in a temporary folder, with the land/system-map gap list) | without the new map row: refused for .github/workflows/system-map.yml; with the row F-server-622: no gap | local run, 22:18 IST |
| The gap list tool with the new row (`--counts`, prints only) | "1,799 app code files: 1,404 in the map, 333 linked, 62 need a person; 1 map entries name a file that is gone" (was 1,403 and 63) | local run, 22:17 IST |

## A map edit starts a rebuild: the robot's own code

The robot's `followups()` (scripts/ci/land.py), asked with the job files of commit d739b601b, which workflows it starts
on main after it lands a commit:

| Landed change | Starts system-map.yml |
|---|---|
| docs/system-map/features.json | yes |
| docs/system-map/journeys/F-phone-1600.json | yes |
| the map branch itself (GAPS.md, gaps.json, impact.json) | no, so there is no loop |
| an app code file only (apps/mobile/src/onboarding/gymFirst.ts) | no (the Monday run covers it) |

A direct push to main with the same files starts the job through the same `paths` list in system-map.yml. The live
proof of the same path: the robot landed this change's tool and job and "started system-map.yml on main" (robot run
49832552953, job run 49832751410).

## Dry runs by hand and two starts at once

| What | Result | Proof |
|---|---|---|
| Two dry runs started on main back to back | the second showed "pending" while the first ran; first job 16:14:27-16:14:57, second job 16:15:00-16:15:44; neither cancelled | runs 49843312750 and 49843321505 |
| Each dry run | "Building from main at e0d0d19a" (the newest main); 1,799 / 1,403 / 333 / 63 / 1; "Dry run on main: nothing pushed. Map files that would change: 2"; land/system-map still at the robot's 470107dd0 | runs 49843312750 and 49843321505 |

## His case read against the code

- `apps/mobile/src/onboarding/gymFirst.ts` ("gym first" onboarding, R-917): linked, 1 step, 12 features, through
  MembershipCard.tsx, InviteScreen.tsx and WelcomeScreen.tsx (they import its shared words GYM_FIRST_WORDS) and the
  root layout (it calls gymFirstStart). Every link is a real import. The welcome screen's features (F-phone-1600,
  1602, 1608) rank above the root layout's (F-phone-100, 115, 116, 522), as the spec asks. Limit seen: the membership
  card's features (F-phone-306, 313, 314, 315) rank first because the card uses few files, though it imports only
  words; a person picks the right feature when adding the file to the map.
- `apps/mobile/src/onboarding/waCheckPhase.ts` (what the screen shows after the person comes back from WhatsApp to
  verify their number, R-658): linked, 2 steps, through WaCheckWaiting.tsx (not in the map) to find-gym.tsx
  (F-phone-117 Find my gym, F-phone-239) and WelcomePhone.tsx (F-phone-1604 Continue with your phone number). These
  are the sign-up journeys it serves.

## Regression and the second impact scan (tasks 4.5, 4.6)

- Impact scan (unchanged tool) on main 660f32a3b for WelcomeScreen.tsx, a file the map knows: shows F-phone-1600
  (64 journeys) and the other rows, as before.
- Impact scan on the files really changed: scripts/ci/system_map.py, test_system_map.py and system-map.yml are not
  in the map (the job and its tool: follow-up for the map's coordinator); ci.yml shows F-server-602, 603, 604 as
  before; RUNBOOK.md is not in the map (paperwork). The scan names apps/dashboard/test/legal/dataFlows.test.ts
  (reads findings.jsonl: already in the impact map), apps/mobile/qa/run-device-qa.sh and
  apps/mobile/test/tracker/r660Pack.test.ts (both only mention the map folder in comments). Nothing outside the
  job and its tool reads impact.json, gaps.json or GAPS.md. No new neighbour.
- The scan's header still says "map built 2026-11-21": it dates the map by impact.json's last commit, and a run that
  finds impact.json current commits nothing. The draft impact scan (owner's question 1) shows two dates instead.
- Other land/ branches: the robot runs 49822243819 and 49832552953 kept each red branch and the conflicting branch
  by the same rules, while this change's branch landed.
