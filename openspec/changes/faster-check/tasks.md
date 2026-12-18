# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). Start only after `git ls-remote origin refs/heads/land/phones-before-landing` prints nothing and `git grep -n "def start_phones_safely" origin/main -- scripts/ci/land.py` prints a line (phones-before-landing and its robot fix, task 6.1a, are on main). Work in a fresh git worktree of origin/main on the branch land/faster-check. Nothing heavy on the laptop: CI, builds and phone runs run in GitHub Actions; locally at most one small test file. Each "Code for task" block is in design.md: save it to a file in your chat's scratchpad folder (never inside the repo) and run it as the task says; an edit script exits 2 and writes nothing when an anchor is missing, and then the task stops and the anchor goes under "Open from build". Commit with `git commit -F <file>`; every commit subject starts with the card id of task 0.2; end each message with the Co-Authored-By line.

## 0. Change folder and card (app areas: openspec, docs)

- [ ] 0.1 openspec: in the first commit on land/faster-check add `openspec/changes/faster-check/.openspec.yaml` with the two lines `schema: spec-driven` and `created: 2026-12-17` (the landing lock refuses it on a direct push to main). Proof: the CI run on land/faster-check (run id).
- [ ] 0.2 docs: add `docs/changes/R-1068.json` copied from `docs/changes/_TEMPLATE.json` (use R-1068 when `git ls-tree --name-only origin/main docs/changes/` and every `origin/land/*` branch hold no `R-1068.json`; otherwise the lowest free number above it, and write that number in every place this folder says R-1068), with: id; title "The build check runs as parallel jobs in about 8 to 10 minutes"; lane "standard"; family "Slow guarding runs: one 35-39 minute build check job, paid again after every rebase (F406 part D)"; findings ["openspec/changes/faster-check", "F406", "docs/TIME-LOST/rca-2026-12-16.md part D"]; status "active"; dark false; approved_by ""; session_id = your chat id; file_boundary = every file your commits change; screens []; neighbour_screens []; escapes []; "touches": []; "iphone": {"machine_tag": "", "tag": "none", "why": "test workflows and scripts only; no app code", "parity": "", "real_iphone": []}; G0_family done with evidence "proposal.md Root cause", G1_design done with "openspec/changes/faster-check/design.md", G2_goldfish done with "review.md (goldfish-critic, 17 Dec 2026)", G3 to G7 done false with evidence "" until tasks 6.1 to 6.5 give real proof. Proof: the card check step in the CI run on the branch passes.

## 1. The build check as parallel jobs (app areas: .github, scripts)

- [ ] 1.1 .github: run "Code for task 1.1" (design.md) as `python <saved file> .github/workflows/ci.yml` from the repo root; it splits the `check` job into check, mobile, mobile-zones, panel, journeys (3 parts) and journeys-pictures, adds the land-branch concurrency, splits the R-898 step, moves "Live claims match the store" before "Set up Node" and rewrites the R-895 comment. Then `git diff --stat .github/workflows/ci.yml` shows only that file. Proof: the tests of task 1.2 pass.
- [ ] 1.2 scripts: if `git diff --quiet 4219ea48a origin/main -- scripts/ci/test_cloud_checks_guard_main.py` exits 0, replace `scripts/ci/test_cloud_checks_guard_main.py` with the whole text of "Code for task 1.2" (design.md); if it exits 1, write "test_cloud_checks_guard_main.py changed on main" under Open from build and stop. Proof: `python -m unittest discover -s scripts/ci -p test_cloud_checks_guard_main.py` prints OK with 14 tests (one small test file, under 2 seconds).

## 2. The landing robot's API budget (app areas: scripts, .github)

- [ ] 2.1 scripts: run "Code for task 2.1" (design.md) as `python <saved file> scripts/ci/land.py`; it adds `API`, `_GET_MEMO`, `LOW_API_LEFT`, `PARK_BELOW_LEFT`, `PARK_AFTER_S`, `api_budget_low()`, `parked()`, `head_age()`, `workflow_runs()` and `api_line()`, and changes `api()`, `branch_runs()`, `phones_state()`, `journeys_busy()`, `start_phones()`, `start_phones_safely()` and `sweep()`. Proof: the tests of task 2.2.
- [x] 2.2 scripts: in `scripts/ci/test_land.py` add `import json` and `import time` under `import os` when the file lacks them, and paste the class in "Code for task 2.2" (design.md) right above the line `if __name__ == "__main__":`; and in the class `OneBranchNeverStopsTheRobot` replace the line `        self.assertIn("start_phones_safely(st, lines, budget)", src)` with `        self.assertIn("start_phones_safely(st, lines, budget, start=not low)", src)`. Proof: `python -m unittest discover -s scripts/ci -p test_land.py` prints OK (one small test file; the 10 new tests and every earlier one).
- [ ] 2.3 .github: in `.github/workflows/land.yml` change `    - cron: '7,37 * * * *'` to `    - cron: '7,22,37,52 * * * *'` and the comment line above it from `  # A safety sweep: a run GitHub dropped from the queue below, or a lost CI event, is picked up within 30 minutes.` to `  # A safety sweep: a run GitHub dropped from the queue below, or a lost CI event, is picked up at the next timer run, set to every 15 minutes (R-1068; it also reads the parked branches).`. Proof: `grep -n "7,22,37,52" .github/workflows/land.yml` prints the line, and the timer run of task 6.3.

## 3. Journeys a push reaches are a note where the robot runs them (app area: scripts)

- [ ] 3.1 scripts: run "Code for task 3.1" (design.md) as `python <saved file> scripts/ci/flows_to_check.py`; it adds `robot_runs_journeys()` and `journeys=True` to `gate()`, rewrites `gate_text()` (the "Journeys-checked:" fix text stays for journey problems), makes `main()` call `gate(..., journeys=not robot)` and print the journeys as a note only when the robot runs them, and updates the `--gate` line of the docstring. Proof: the tests of task 3.2.
- [x] 3.2 scripts: in `scripts/ci/test_flows_gate.py` paste the class in "Code for task 3.2" (design.md) right above the line `if __name__ == "__main__":`. Proof: from scripts/ci, `python -m unittest test_flows_gate.FasterCheckJourneys` prints OK with 7 tests (about 10 seconds); the whole file takes about 100 seconds, so it runs only in the CI run of task 6.1, where the step "Flows and journeys that check what you changed (R-895)" passes.

## 4. A push runs the quick check that reads what it changes (app area: scripts)

- [ ] 4.1 scripts: run "Code for task 4.1" (design.md) as `python <saved file> scripts/ci/prepush_fast.py`; it adds `READS`, `NAMED_NOT_READ`, `READS_CAP_S`, `covers()`, `reads_changed()` and the `files` argument of `pick_steps()`, and passes the push's files from `run_steps()`. Proof: the tests of task 4.2.
- [x] 4.2 scripts: in `scripts/ci/test_prepush_fast.py` paste the class in "Code for task 4.2" (design.md) right above the line `if __name__ == "__main__":`. Proof: from scripts/ci, `python -m unittest test_prepush_fast` prints OK (one small test file, about 4 seconds; the 4 new tests and every earlier one).

## 5. Docs and the system map (app area: docs)

- [ ] 5.1 docs: in `docs/LANDING.md` add the section in "Section for task 5.1" at the end of this file right before the file's last `## ` section. Proof: the CI run of task 6.1 passes (docs lints).
- [ ] 5.2 docs: in `docs/TIME-LOST/README.md` add the line `- 17 Dec 2026 (R-1068, openspec/changes/faster-check): the build check runs as parallel jobs (about 8 to 10 minutes, was 35-39), a notes push runs the check that reads it, and the landing robot stays inside GitHub's API budget.` at the end of its list of fixes (after the line of phones-before-landing). Proof: the CI run of task 6.1 passes.
- [ ] 5.3 docs: in `docs/system-map/features.json`, in the feature with id `F-server-602`, replace the `name` value with `Checks on every push, in parallel jobs: quick lints (check), phone app typecheck and unit tests (mobile; India and New York time in mobile-zones), admin panel, panel Worker and HQ tests, build and page crawl (panel), admin journeys in 3 parts with UAT pictures (journeys)` and keep the file valid JSON with its own indentation. Proof: `python -m unittest discover -s scripts/ci -p test_system_map.py` passes in the CI run of task 6.1.
- [ ] 5.4 docs: nothing to edit; the plan owner added "(change faster-check)" to the TEST-NOT-RUN-BEFORE-LANDING row of D:/Brain/Dev-Framework/gap-register.md on 17 Dec 2026. Tick this task; do not edit D:/Brain. Proof: `grep -n faster-check D:/Brain/Dev-Framework/gap-register.md` prints the row.

## 6. Checks (app areas: .github, docs)

- [x] 6.1 .github: push land/faster-check; its CI run passes with the jobs check, mobile, mobile-zones, panel, journeys (1 of 3) to journeys (3 of 3), journeys-pictures, database and razorpay-test-mode; `gh run view <id> --json createdAt,updatedAt` shows at most 13 minutes from start to end (was 12; planning chat decision, 17 Dec 2026); `gh run view <id> --json jobs --jq '.jobs[] | [.name, .startedAt, .completedAt] | @tsv'` gives each job's minutes and its wait for a machine (startedAt minus the run's createdAt), written into the card's G4 evidence; `gh api repos/aucksy/ForgeAI/actions/runs/<id>/artifacts --jq '.artifacts[].name'` lists `dashboard-dist` and `dashboard-uat-pictures`; the step "Panel tests that passed on the second try" ran in every part. Over 13 minutes: write the minutes per job under Open from build and stop. Proof: the run id, its minutes per job and the artifact names.
- [x] 6.2 .github: after the robot lands land/faster-check, UAT negative and concurrency on land/faster-proof: from origin/main commit A (subject "R-1068 proof: a red journey test in one part keeps the branch") adding `apps/dashboard/e2e/zz-faster-proof.spec.mjs` with the text in "Proof spec for task 6.2" at the end of this file, push, and within 60 seconds push commit B (`git commit --allow-empty`, subject "R-1068 proof: a newer push stops the older check"). Expected on the way: the pre-push hook on the laptop does not run the spec (its NODE_TEST pattern runs only `*.test.mjs` under deploy/, scripts/ and apps/hq/test/); in CI the card check passes (the subject starts with R-1068, whose card is on main, and card_check.py has no file-boundary rule) and the browser test lint passes (the spec has one plain `expect`). Expected at the end: A's CI run ends "cancelled"; B's CI run is red in exactly one job "journeys (N of 3)" and green in every other job; the robot run after it says `**land/faster-proof: RED**` naming that job; main does not move. Then delete the branch with `git push origin --delete land/faster-proof`. Proof: both run ids with their conclusions, the land.yml run id with the RED line, and `git ls-remote origin refs/heads/main` unchanged.
- [x] 6.3 .github: read 3 land.yml runs after the landing: one started by the timer (event `schedule`, at minute 7, 22, 37 or 52), one started by a CI run's end (event `workflow_run`); each report's last line starts `GitHub API:`; the schedule report has no `Parked (` line; the workflow_run report has one only when its API line shows under 300 calls left and a land/ branch with no push for 72 hours exists. Proof: the run ids and the lines.
- [ ] 6.4 docs: a fresh agent at high effort (start_session, effort high, context fresh, brief = this folder + "verify only") runs openspec-verify-change and writes `openspec/changes/faster-check/verify.md`: every scenario in specs/test-trust/spec.md with built, proof and PASS. Its push to main is a full run (openspec/ is not paperwork). Proof: verify.md on main and that push's CI run id.
- [ ] 6.5 docs: fill the card's G3, G4, G5 and G6 in `docs/changes/R-1068.json` with the proof of 1.2, 2.2, 3.2, 4.2 and 6.1 to 6.4, and set the card status "done" (G7 stays open: no release). Push it to main as a docs-only commit after task 6.4's CI run has ended. Expected for this push (UAT happy path of a light push): `check` green; mobile, mobile-zones, panel and journeys "skipped"; `inherit` green; `dashboard-dist` in its artifacts. Then check that both CI runs on main (6.4 and 6.5) ran to their end (none "cancelled"). Proof: both run ids, the job list and artifact names of the 6.5 run, and the card check passing in it.

## Section for task 5.1

```markdown
## Faster build check (R-1068, 17 Dec 2026)

- The build check runs as parallel jobs: `check` (quick lints), `mobile`, `mobile-zones`, `panel`, `journeys (1 of 3)`
  to `journeys (3 of 3)` and `journeys-pictures`. It takes about 8 to 10 minutes. A RED line from the robot names the
  job.
- On a land/ branch a newer push stops the older build check of that branch. Push again freely; only the newest
  commit can land.
- On a land/ branch with no "Phones-skip:" or "Fixes red:" line, no "Journeys-checked:" line is needed: the build
  check lists the journeys a change reaches, and the robot runs them on the branch before it lands (phone tests
  before landing, above). A release branch, a skip line or a direct push to main still needs the journey updated or
  a "Journeys-checked:" line.
- The pre-push check always runs a quick step when the push changes a file that step reads (the fault log, the
  tracker, the cards, the fixed-dates allow list), however long it took on the laptop before, up to 2 minutes.
- The robot reports its GitHub API calls. Under 300 calls left in the hour, a branch with no push for 3 days is
  "parked": only the robot's timer runs (set to every 15 minutes) read it. Under 100 calls left, the robot starts no
  phone run until a later run; it still cancels phone runs that test an older push.
```

## Proof spec for task 6.2

```js
// R-1068 proof (faster-check task 6.2): fails on purpose in exactly one journeys part. Never lands: the branch is
// deleted after the proof.
import { test, expect } from '@playwright/test';

test('R-1068 proof: one red test turns its journeys part red', async () => {
  expect(1).toBe(2);
});
```

## Open from build
- Gate format (build chat 0e43ed9c): the commit guard wanted this chat's id on 'Chat:', the planning chat's id on 'Owner yes:' (his words are in that chat) and still-works scenarios written 'Scenario: still works: <name>'. Answer: added both ids; renamed the 8 '(still works)' scenarios to that form, same words and meaning.
- 2.2, 3.2, 4.2 proof: the `check` job of CI run 50163350157 (land/faster-check at c13a56ec2, green) ran test_land.py, test_flows_gate.py (step R-895 passed) and test_prepush_fast.py; on the laptop test_land.py printed "Ran 85 tests ... OK" after the rebase onto wait-guard (R-1073). Answer: done.
- Landed: robot run 50172649383 "LANDED** 51c3645436a0 (CI passed on c13a56ec2850 ...)", 17 Dec 2026 22:31 UTC. Answer: done.
- 6.1 STOP (over 12 minutes, by 7 seconds): CI run 50163350157 took 12 min 7 s (21:35:59 to 21:48:06 UTC), all green, artifacts dashboard-dist and dashboard-uat-pictures, "passed on the second try" step in every part. Minutes per job (wait for a machine in brackets): scope 0.1 (0.1), check 3.6 (0.2), mobile 6.9 (0.5), mobile-zones 7.3 (0.6), panel 4.9 (0.2), database 1.3 (0.8), razorpay-test-mode 0.3 (0.2), journeys 1 of 3 8.9 (0.2), 2 of 3 8.3 (0.2), 3 of 3 10.8 (0.8), journeys-pictures 0.5 (after journeys). The slowest part is journeys (3 of 3) at 10.8 min. Earlier runs on this branch took 82 and 165 minutes: other land/ branches held the account's machines (runs 50080575593, 50045088480; job minutes the same). Question for the plan owner: accept 12 min 7 s for 6.1 (or move the limit to 13 minutes) and go on with 6.2 to 6.5? Answer: option A (planning chat, F406 decision 39, 17 Dec 2026): the limit is 13 minutes; 6.1 passes at 12 min 7 s; go on with 6.2 to 6.5.
- 6.2 proof (17 Dec 2026): land/faster-proof, commit A bd4d43f69 pushed 22:36:24 UTC, commit B 597697f32 (empty) pushed 22:36:30 UTC. A's CI run 50174539347 ended "cancelled". B's CI run 50174556865 ended "failure", red only in "journeys (3 of 3)", every other job green, inherit skipped. Robot run 50183873982 printed "land/faster-proof: RED** on 597697f32f03; main untouched, branch kept ... failed: journeys (3 of 3)". Main never got A or B (it moved only by bfc37491f, R-1074 archive from another session). Branch deleted with `git push origin --delete land/faster-proof`.
- 6.3 proof: workflow_run robot run 50183873982, last line "GitHub API: 49 calls in this robot run, 4838 left this hour", no "Parked (" line (over 300 calls left, as expected). Schedule robot run 50203297656 (event schedule, success; GitHub queued it at 01:41:48 UTC and ran it at 02:00, so timer runs come late or are dropped, as review.md B1 said), last line "GitHub API: 47 calls in this robot run, 4955 left this hour", no "Parked (" line. No schedule run between the landing and 01:41 UTC: GitHub dropped them.
