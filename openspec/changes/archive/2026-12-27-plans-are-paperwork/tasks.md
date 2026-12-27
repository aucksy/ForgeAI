# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). It builds now,
side by side with change 3 (faster-check, being built on land/faster-check): change 3 does not edit ci_scope.py,
phone_gate.py, release_scope.py or the two test files here; it edits land.py, land.yml and docs/LANDING.md in other
places, and a three-way merge of both changes' copies gives 0 conflicts (design.md D14). This change does not edit
ci.yml. Work in a fresh git worktree of
origin/main on the branch `land/plans-are-paperwork`. Nothing heavy on the laptop: CI runs in GitHub Actions; locally
only test_ci_scope.py and the one class test_phone_gate.PlansArePaperwork (each under a second), plus the guard (a
git grep, seconds). The code is in design.md
"Appendix A". Every commit subject starts with `R-1076` (the card of task 0.2); commit with `git commit -F <file>`;
end each message with the Co-Authored-By line. Never `--no-verify`. No screen changes: the UAT is the robot's and the
build check's own logs, and no fresh-eyes picture review applies.

## 0. Change folder and card (app areas: openspec, docs)

- [x] 0.1 openspec: in the first commit on `land/plans-are-paperwork` add `openspec/changes/plans-are-paperwork/.openspec.yaml`
  with the two lines `schema: spec-driven` and `created: 2026-12-17` (until this change lands, the landing lock
  refuses that file on a direct push to main). Proof: `git show --stat HEAD` lists it.
- [x] 0.2 docs: add `docs/changes/R-1076.json` copied from `docs/changes/_TEMPLATE.json` (use R-1076 when
  `git ls-tree --name-only origin/main docs/changes/` and every `origin/land/*` branch hold no `R-1076.json`; else the
  next free number, used in every commit subject), with: id; title "Plans are paperwork: a plan push never re-tests
  waiting changes"; lane "standard"; family "NEW-FOLDER-UNSORTED: openspec/ was code to every paperwork list (F406
  change 7a)"; findings ["openspec/changes/plans-are-paperwork", "F406"]; status "active"; dark false; approved_by "";
  session_id = your chat id; file_boundary = every file your commits change; screens []; neighbour_screens [];
  escapes []; touches []; "iphone": {"machine_tag": "", "tag": "none", "why": "CI scripts only; no app code",
  "parity": "", "real_iphone": []}; G0_family done with evidence "proposal.md Root cause", G1_design done with
  "openspec/changes/plans-are-paperwork/design.md", G2_goldfish done with
  "openspec/changes/plans-are-paperwork/review.md (goldfish-critic, 17 Dec 2026)", G3 to G7 done false with evidence ""
  until tasks 1.2 to 4.2 give real proof. Proof: the card check step in the CI run on the branch passes.

## 1. The lists, the guard and the robot (app areas: scripts, docs)

Serves: every scenario of specs/test-trust/spec.md.

- [x] 1.1 scripts: save the two blocks of design.md "Appendix A" (c7a_edit.py, c7a_tests.py) into one scratchpad
  folder (never inside the repo). Proof: `python -c "import ast,sys;[ast.parse(open(f,encoding='utf-8').read()) for f in sys.argv[1:]]" <the two paths>`
  prints nothing; their sha256 (LF line ends) match the two values in Appendix A; when a value differs, compare the
  file with the block again before going on.
- [x] 1.2 scripts: tests first. From the repo root run `python <folder>/c7a_tests.py`; it prints "edited
  scripts/ci/test_ci_scope.py (2 insert(s))" and "edited scripts/ci/test_phone_gate.py (1 insert(s))". Then
  `cd scripts/ci && python -m unittest test_ci_scope` must end "FAILED (failures=5, errors=11)" and
  `python -m unittest test_phone_gate.PlansArePaperwork` must end "FAILED (failures=4)" (the new tests fail on the old
  code: the fail-before proof; write both lines in the card's G3 evidence). Any other count: stop and write the
  output under "Open from build".
- [x] 1.3 scripts, docs: from the repo root run `python <folder>/c7a_edit.py`; it prints one "edited ..." line for
  scripts/ci/ci_scope.py (8 edits), scripts/ci/phone_gate.py (4), scripts/ci/release_scope.py (2), scripts/ci/land.py
  (10), .github/workflows/land.yml (2) and docs/LANDING.md (1). An AssertionError means the file changed since this
  plan: stop, and write the error under "Open from build". Proof: `cd scripts/ci && python -m unittest test_ci_scope`
  prints "Ran 37 tests" and "OK", and `python -m unittest test_phone_gate.PlansArePaperwork` prints "OK"; from the
  repo root (never from scripts/ci: git lists paths relative to the folder it runs in)
  `python scripts/ci/ci_scope.py --guard` prints "0 not covered" and "0 top-level folders in neither list (R-1076)"
  and exits 0; `python -c "import yaml;yaml.safe_load(open('.github/workflows/land.yml',encoding='utf-8'))"` prints
  nothing.
- [x] 1.4 docs: in `docs/TIME-LOST/other-time-lost.md`, section "## 17 Dec 2026 (night): plan pushes made three
  waiting branches build again", find the text `so a plan push would land at once instead of starting a build check
  on every waiting branch.` (exactly once) and add right after it: ` Planned as OpenSpec change plans-are-paperwork
  (card R-1076, 17 Dec 2026); it also lets the robot look past fix-me list saves, which start no build
  check.` Add no new row (the 5 runs are already the row "Change 2's builder counted 5 extra build checks").
  Proof: `git diff -- docs/TIME-LOST/other-time-lost.md` shows only that sentence added.
- [x] 1.5 docs: `git grep -n -F "openspec/**" -- docs/LANDING.md scripts/ci/land.py` prints exactly 2 lines: the
  paperwork line of docs/LANDING.md and the landing-lock help in scripts/ci/land.py. Proof: that output.

## 2. Push and land (app area: .github)

- [x] 2.1 .github: commit (subject `R-1076 F406: plans are paperwork; the robot waits for main, never lands two untested`)
  and push `land/plans-are-paperwork`. Proof: the CI run on the branch is green; in its check job the step
  "Build-check scope guard (R-887)" log shows "0 top-level folders in neither list (R-1076)"; the steps that run
  test_phone_gate.py, test_land.py, test_ci_scope.py, test_flows_gate.py, test_cloud_checks_guard_main.py and
  test_prepush_fast.py pass. Write the run id
  in the card's G4 evidence.
- [x] 2.2 .github: the branch touches no app or phone-test folder, so the robot starts no phone run for it. Proof:
  the robot's log line `**land/plans-are-paperwork: LANDED**` (land.yml run id). If change 3 lands first and the
  robot rebases this branch, its new CI run decides; a CONFLICT line: stop and write it under "Open from build".

## 3. UAT on main, after the landing (app areas: scripts, .github)

- [x] 3.1 scripts: live negative proof of the guard, without changing any branch. From a fresh checkout of
  origin/main (it now holds this change), in Git Bash:
  `export GIT_INDEX_FILE="<scratchpad>/c7a.index"; git read-tree HEAD; b=$(printf "const r = readFileSync(join(ROOT, 'openspec/config.yaml'), 'utf8');\n" | git hash-object -w --stdin); git update-index --add --cacheinfo 100644,$b,apps/dashboard/test/zz-plan-reader.test.ts; b2=$(printf "x\n" | git hash-object -w --stdin); git update-index --add --cacheinfo 100644,$b2,newfolder/a.txt; tree=$(git write-tree); unset GIT_INDEX_FILE; python scripts/ci/ci_scope.py --guard --rev $tree; echo "exit $?"`.
  Expected: the line "::error::openspec/config.yaml is read by ['apps/dashboard/test/zz-plan-reader.test.ts'] but a
  push changing only it would skip the heavy checks...", the line "::error::R-1076: a line above names a plan
  (openspec/)...", the line "::error::newfolder/ is a top-level folder in neither PAPER_DIRS nor CODE_DIRS...", and
  "exit 1". (The scratchpad path holds a space: keep the quotes.) Delete the scratch index file afterwards. Serves: A test that
  starts to read a plan is caught; A new top-level folder must be sorted.
- [x] 3.2 scripts: live proof of the landing lock, the same way: a scratch tree from origin/main plus
  `openspec/changes/plans-are-paperwork/.probe.yaml` (text `probe: 1`), then
  `c=$(git commit-tree $tree -p origin/main -m probe)`; `python scripts/ci/land.py direct-check --base origin/main --head $c; echo "exit $?"`
  prints "exit 0". Then the same with `apps/mobile/src/zz-probe.ts` added instead: it prints "LANDING LOCK" and
  "exit 2". Nothing is pushed; the scratch commits are left unreferenced. Serves: A plan's .openspec.yaml goes
  straight to main; still works: code is refused.
- [x] 3.3 .github: two plan-only pushes to main after the landing (critic B6: never the verify.md push). Push A:
  the card fill of task 4.1 so far plus the ticks of tasks.md (`docs/changes/R-1076.json`,
  `openspec/changes/plans-are-paperwork/tasks.md`). Wait until push A's ci.yml run has finished. Push B: tick 3.3 in
  tasks.md. Proof (write each sha and run id): (a) push B's ci.yml run summary says "Build check scope: **light**"
  and names the run it inherits; push A's says light or full with its reason (full is right when the robot last landed
  a branch by a plain fast-forward: "no earlier full run was found on main"). (b) a land.yml run with event
  `workflow_run` and head branch main started within 3 minutes after push A's ci.yml run passed
  (`gh run list --workflow land.yml -L 10 --json databaseId,event,headBranch,createdAt`). (c) in the land.yml runs
  after push A and push B, no line "green on ..., but main moved on (code); rebased to ... and CI started on it" for
  any branch; each green waiting branch shows "LANDED ... main had moved only by paperwork" or "wait (CI pass on
  ...)". When no land/ branch waits then, write "no green waiting branch at <time>" and give the tests
  PaperDriftLands and PlansArePaperwork as the proof for (c). Serves: A plan-only push to main is a light check; still
  works: the first plan push after a fast-forward landing; A plan push no longer re-tests waiting branches; A plan
  push while main's tip check is still running.
- [x] 3.4 .github: the first fix-me list save on main after the landing
  (`git log origin/main --author=github-actions --format='%h %s' -3 -- docs/qa/fix-me.json`). Proof: the next land.yml
  run lands a green waiting branch at once or shows it "wait"; no "CI started on it" line for paperwork drift (run id
  and lines). When none happens within 24 h, the proof is the tests
  test_a_fix_list_save_with_no_check_is_green_when_the_commit_below_passed and test_only_the_fix_list_is_looked_past.
  Serves: A fix-me list save with no build check of its own; still works: a store-claims save is tested again.
- [x] 3.5 .github: two waiting branches. When, in the 7 days after the landing, one land.yml run lands a branch and a
  second green branch with paperwork drift waits in the same run, its log shows for the second one "rebased to ... and
  CI started on it" (run id and lines). Otherwise the proof is the test
  test_a_second_branch_never_lands_untested_on_a_main_this_run_moved; write "did not happen by <date>". Serves: Two
  branches wait at one plan push.

## 4. Verify, card and map (app areas: openspec, docs)

- [x] 4.1 docs: fill the card: G3 the fail-before line of 1.2; G4 the CI run of 2.1; G5 "no screen: no picture
  review"; G6 "verify.md, PASS N FAIL 0"; G7 the landed commit and the robot run of 2.2, and the runs of 3.3. status "done" after 4.2.
- [x] 4.2 openspec: a fresh agent (not the builder) runs openspec-verify-change and writes
  `openspec/changes/plans-are-paperwork/verify.md`: one row per scenario of specs/test-trust/spec.md, with the
  scenario's exact title, "built", the proof (run id, log line or test name from tasks 1 to 3) and PASS. Push
  verify.md and the card straight to main (both are paperwork now). verify.md never cites its own push.
- [x] 4.3 docs: system map: none to add. The change edits only scripts/ci and docs files; docs/system-map/gaps.json
  tracks no scripts/ci file (checked 17 Dec). Proof: `python -c "import json;print([f for f in json.load(open('docs/system-map/gaps.json',encoding='utf-8'))['files'] if 'scripts/ci' in json.dumps(f)])"`
  prints `[]`.

## Open from build

- Branch name: the build used `land/c7a-paperwork` (name given in the build brief), not `land/plans-are-paperwork`. Same robot path.
- 2.1: CI run 50042666698 green on f2468b09e; guard log 'ci_scope guard: 0 top-level folders in neither list (R-1076)'.
- 2.2: land.yml run 50053364427: '**land/c7a-paperwork: LANDED** main 7ae8db8c7765 -> f2468b09ef52 (the commit CI passed on)'.
- 3.1: on origin/main f2468b09e: the three ::error:: lines (plan read by zz-plan-reader.test.ts; R-1076 cite hint; newfolder/ in neither list), 'exit 1'.
- 3.2: .probe.yaml under the plan folder: direct-check 'exit 0'; apps/mobile/src/zz-probe.ts: 'LANDING LOCK ...', 'exit 2'.
- 3.3 push A fae8b31ac: ci.yml run 50057001007 success; scope 'level=full: only paperwork, but since the last full run 50038254916 (7ae8db8c7765) code changed: code: .github/workflows/land.yml' (right: the robot landed this change by fast-forward). land.yml run 50077942934 (event workflow_run, main) created 14:37:52Z, 2 s after run 50057001007 passed (14:37:50Z).
- 3.3 push B 64be90a41: ci.yml run 50078171431 'level=light: only paperwork; its code was checked by run 50057001007 (fae8b31ac3c1)' (the run was later cancelled by a newer push to main). (c) land.yml run 50077942934 (after A): one rebase line, 'land/wait-guard: green on 9b828b81e54e, but main moved on (code)': right, its base 7ae8db8c7 is below this change's own code commit f2468b09e (git diff shows scripts/ci/*.py and land.yml). land.yml run 50082163118 (after B): no rebase line; 'land/release-gate-per-test: wait (CI pass on 56741ad33856) phones: none needed'.
- 3.4: no fix-me list save on main since the landing (last 637e21be7, 16 Dec 00:37 UTC; change 7b makes them start again). Proof by tests, 17 Dec 15:20 UTC: test_a_fix_list_save_with_no_check_is_green_when_the_commit_below_passed and test_only_the_fix_list_is_looked_past OK (and in CI runs 50042666698, 50057001007). Live watch stays open until 18 Dec 12:49 UTC.
- 3.5: did not happen by 17 Dec 15:20 UTC; proof test_a_second_branch_never_lands_untested_on_a_main_this_run_moved OK (same runs). Live window open until 24 Dec.
- 4.3: gaps.json check printed [] (17 Dec).
- Seen, not from this change: land.yml runs 50077942934 and 50082163118 log 'the phone tests could not start (HTTP 422: Unexpected inputs provided: ["key"])' for land/r953-gallery and land/r1007-bell: their old qa-device.yml has no `key` input (added by R-1067). The robot goes on with the other branches.
