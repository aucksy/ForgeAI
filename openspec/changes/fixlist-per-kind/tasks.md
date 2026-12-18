# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium).

**Start only after change 4 (release-gate-per-test, R-1069) is on main.** Check:
`git fetch -q origin && git grep -c "def ios_groups_from_log" origin/main -- scripts/ci/phone_gate.py` must print
`origin/main:scripts/ci/phone_gate.py:1`. When it prints nothing, stop and write "change 4 not on main yet" under
"Open from build". Change 3 (faster-check) and change 7b (robot-starts-after-phones) may land before or after this
change: the edit script works with both (design.md D8, Appendix A).

Work in a fresh git worktree of origin/main on the branch `land/fixlist-per-kind`. Nothing heavy on the laptop: CI runs
in GitHub Actions; locally run one test file at a time, only the files named below. The code is in design.md
"Appendix A": save each block to your chat's scratchpad folder (never inside the repo), all in ONE folder (called
`<folder>` below), under the name its heading gives. The edit script stops with an AssertionError naming the text it
could not find when a file changed since this plan; then that task stops and the text goes under "Open from build".
Run every command from the worktree root in Git Bash. Commit with `git commit -F <file>`; every commit subject starts
with "R-1075:" (or the card id of task 0.2); end each message with the Co-Authored-By line. Never use --no-verify.

## 0. Change folder and card (app areas: openspec, docs)

- [x] 0.1 openspec: in the first commit on land/fixlist-per-kind add `openspec/changes/fixlist-per-kind/.openspec.yaml`
  with the two lines `schema: spec-driven` and `created: 2026-12-17` (the landing lock refuses this file on a direct
  push to main). Proof: `git show --stat HEAD` lists the file.
- [x] 0.2 docs: add `docs/changes/R-1075.json`. First check that `git ls-tree --name-only origin/main docs/changes/`
  and every `origin/land/*` branch hold no `R-1075.json`; when one does, write "R-1075 taken" under "Open from build"
  and stop (the code blocks, the workflow's commit message and the tests name R-1075). Content (replace `<your chat id>`; the file_boundary lists every file your commits change):

  ```json
  {
    "id": "R-1075",
    "title": "One fix list for phone, iPhone and admin panel tests",
    "lane": "standard",
    "family": "F406 part 6: second tries on iPhone and the admin panel were never recorded",
    "findings": ["openspec/changes/fixlist-per-kind", "F406"],
    "approved_by": "",
    "status": "active",
    "session_id": "<your chat id>",
    "dark": false,
    "file_boundary": [
      "openspec/changes/fixlist-per-kind/.openspec.yaml",
      "docs/changes/R-1075.json",
      "scripts/ci/fix_me.py",
      "scripts/ci/phone_gate.py",
      "scripts/ci/deploy_gate.py",
      "scripts/ci/test_fix_me.py",
      "scripts/ci/test_phone_gate.py",
      "scripts/ci/test_deploy_gate.py",
      ".github/workflows/fix-me.yml",
      "docs/system-map/features.json",
      "docs/qa/fix-me.json",
      "docs/review-approval.json",
      "openspec/changes/fixlist-per-kind/tasks.md",
      "openspec/changes/fixlist-per-kind/verify-map.md",
      "openspec/changes/fixlist-per-kind/verify.md"
    ],
    "screens": [],
    "neighbour_screens": [],
    "touches": [],
    "iphone": {"machine_tag": "", "tag": "none", "why": "test-tool scripts only; no app code", "parity": "",
               "real_iphone": []},
    "gates": {
      "G0_family": {"done": true, "evidence": "proposal.md Mentor view and design.md D2"},
      "G1_design": {"done": true, "evidence": "openspec/changes/fixlist-per-kind/design.md"},
      "G2_goldfish": {"done": true, "evidence": "openspec/changes/fixlist-per-kind/review.md (goldfish-critic, 17 Dec 2026)"},
      "G3_tests_first": {"done": false, "evidence": ""},
      "G4_build": {"done": false, "evidence": ""},
      "G5_review": {"done": false, "evidence": ""},
      "G6_uat": {"done": false, "evidence": ""},
      "G7_verify": {"done": false, "evidence": ""}
    }
  }
  ```

  When `docs/changes/_TEMPLATE.json` has a key this block lacks, copy that key with its template value. Proof: the card
  check step of the CI run on the branch passes.

## 1. The fix list per kind (app areas: scripts, .github, docs)

- [x] 1.1 scripts: save the five blocks of design.md "Appendix A" (c6_edit.py, c6_fixme_block.py, c6_tests_fix_me.py,
  c6_tests_phone_gate.py, c6_tests_deploy_gate.py) into `<folder>`. Proof:
  `python -c "import ast,sys;[ast.parse(open(f,encoding='utf-8').read()) for f in sys.argv[1:]]" <the five paths>`
  prints nothing.
- [x] 1.2 scripts (red before the fix): run `python <folder>/c6_edit.py . tests`, then, one at a time,
  `python -m unittest scripts/ci/test_fix_me.py`, `python -m unittest scripts/ci/test_phone_gate.py` and
  `python -m unittest scripts/ci/test_deploy_gate.py`. Proof: it prints "edited scripts/ci/test_fix_me.py", "edited
  scripts/ci/test_phone_gate.py" and "edited scripts/ci/test_deploy_gate.py"; the three runs end with
  "FAILED (failures=8, errors=22)", "FAILED (failures=2, errors=1)" and "FAILED (failures=1, errors=4)"; paste the
  three lines in the build notes. When a count differs (change 4 may have landed with other tests), the task still
  passes when every failing test is a new one: `python -m unittest scripts/ci/<file> 2>&1 | grep -E "^(ERROR|FAIL):" |
  grep -vcE "PerKind|KindReaders|KindRecords|FixListKinds|PanelFixList"` prints 0 for each file; else paste the names
  under "Open from build" and stop.
- [x] 1.3 scripts, .github, docs: run `python <folder>/c6_edit.py . code`, then, one at a time, the unittest runs of
  `scripts/ci/test_fix_me.py`, `test_phone_gate.py`, `test_deploy_gate.py`, `test_release_speed.py`, `test_land.py`
  and `test_ci_scope.py` (each `python -m unittest scripts/ci/<file>`). Proof: it prints the 5 lines "edited
  scripts/ci/fix_me.py", "edited scripts/ci/phone_gate.py", "edited scripts/ci/deploy_gate.py", "edited
  .github/workflows/fix-me.yml" and "edited docs/system-map/features.json"; each run ends "OK";
  `python -c "import yaml;yaml.safe_load(open('.github/workflows/fix-me.yml',encoding='utf-8'))"` prints nothing;
  `git grep -n "^def sweep\|^def record_other\|^def ios_record\|^def panel_record\|^SWEEP_FIRST_DAY" -- scripts/ci/fix_me.py`
  prints 5 lines; `git grep -n "def ios_fixme_blocks\|def fixme_problems\|cron: '41" -- scripts/ci .github/workflows`
  prints 4 lines (phone_gate.py, deploy_gate.py, fix-me.yml and the test's own check in test_fix_me.py); `git diff -- docs/system-map/features.json` adds one row whose name starts "Fix list of flaky
  tests, one part per kind".
- [x] 1.4 scripts (live replay, read-only, into a scratch file): run
  `PYTHONIOENCODING=utf-8 SSL_CERT_FILE="$(python -c 'import certifi;print(certifi.where())')" GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=aucksy/ForgeAI python scripts/ci/fix_me.py sweep --since 2026-12-17 --file <folder>/replay.json > <folder>/replay.txt; echo "exit $?"`
  (SSL_CERT_FILE: this laptop's Python does not trust GitHub without it; PYTHONIOENCODING: a test title with a
  character outside the Windows code page would stop the print; CI needs neither). It reads every run since 17 Dec and
  takes minutes (7.5 minutes for 69 runs on 17 Dec): start it as a background command. Proof: the output starts
  with "iphone: <N> finished run(s) on main and land/ branches since 2026-12-17" and holds a line "panel: <M>
  finished run(s) on main and land/ branches since 2026-12-17", it holds no "could not read" line, it ends "exit 0", and `git status --short docs/qa` prints
  nothing (the real list is untouched). Paste the first line, the "panel:" line and the count of "build check" lines.
  When a "could not read" line appears, paste it under "Open from build" and stop.
- [x] 1.5 .github: paste the output of `git grep -c "R-1077" -- .github/workflows/fix-me.yml` (a number when change 7b
  landed first, nothing when not). Either way task 1.3 printed "edited .github/workflows/fix-me.yml", which proves the
  sweep job and change 7b's wait step live side by side (scenario "still works: change 7b's start of the record job").
- [x] 1.6 scripts: commit tasks 0.1 to 1.3 as one commit "R-1075: one fix list for phone, iPhone and admin panel tests"
  with a body that names the owner words of proposal.md "Owner summary" and design.md D2 and D4. Proof:
  `git log -1 --stat` lists `.openspec.yaml`, docs/changes/R-1075.json, scripts/ci/fix_me.py, scripts/ci/phone_gate.py,
  scripts/ci/deploy_gate.py, scripts/ci/test_fix_me.py, scripts/ci/test_phone_gate.py, scripts/ci/test_deploy_gate.py,
  .github/workflows/fix-me.yml and docs/system-map/features.json, and nothing else.

## 2. Landing (app areas: .github, scripts)

- [x] 2.1 .github: push land/fixlist-per-kind and let the landing robot test and land it. If the robot starts phone
  runs, wait for them; never add a "Phones-skip:" line. Proof: the robot's line "landed" for this branch, and the CI
  run of the landed commit on main is green (`gh run list --workflow ci.yml --branch main --limit 3`).

## 3. Proof on real runs (UAT for this Standard-lane script change; no screen changes) (app areas: scripts, docs, .github)

- [x] 3.1 docs (first fill, design.md D11): in a fresh git worktree of origin/main (after task 2.1), from its root run
  `PYTHONIOENCODING=utf-8 SSL_CERT_FILE="$(python -c 'import certifi;print(certifi.where())')" GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=aucksy/ForgeAI python scripts/ci/fix_me.py sweep --since 2026-12-17 > <folder>/first-fill.txt; echo "exit $?"` (a background command: it takes minutes),
  then `python scripts/ci/fix_me.py report >> <folder>/first-fill.txt`, then commit only docs/qa/fix-me.json to main
  with the subject "R-1075: first fill of the iPhone and panel fix list (runs on main since 17 Dec)" and push. When
  the push is refused (a fix-me job pushed first), run `git fetch -q origin main && git reset -q --hard origin/main` in
  that worktree and repeat the sweep, the report and the commit (at most 3 times). Proof: first-fill.txt starts with
  "iphone: ", "exit 0" (or "exit 3" with each "could not read" line pasted under "Open from build"), and its report
  lines (the "Fix-me list" lines of each kind) are pasted in the build notes. Do not change any test or the list by
  hand because of a block line: blocks are for the owner's next release.
- [ ] 3.2 .github: take the first scheduled fix-me.yml run after task 3.1
  (`gh run list --workflow fix-me.yml --event schedule --limit 3`). Proof: the run is green, or red only because of
  "could not read" lines (each pasted under "Open from build", with the "Not read" lines of the report); `gh run view <id> --log`
  shows the lines "iphone: ... finished run(s) on main and land/ branches since" and "panel: ... finished run(s) on
  main and land/ branches since" (pasted
  in the build notes); the job `record` of that run was skipped.
- [x] 3.3 scripts (negative): in the same worktree run `python scripts/ci/fix_me.py report`. Proof: the output is
  "Fix-me list: empty." or one header per kind that has rows: "Fix-me list (" with no kind word for the phone part,
  "Fix-me list (iPhone) (" and "Fix-me list (admin panel) (" for the others (pasted); and
  `python -m unittest scripts/ci/test_deploy_gate.py` ends "OK" (an old phone or iPhone entry never stops a panel
  deploy: PanelFixList).

## 4. Checks (app areas: openspec, docs)

- [x] 4.1 openspec: open `openspec/changes/fixlist-per-kind/verify-map.md` (written with the plan). Add a row for any
  scenario added by an "Answer:" under "Open from build". Proof (from the worktree root):
  `grep -c "#### Scenario" openspec/changes/fixlist-per-kind/specs/fix-list-kinds/spec.md` equals
  `grep -c "^| " openspec/changes/fixlist-per-kind/verify-map.md` minus 1 (the header line; the line under it starts "|-").
- [ ] 4.2 docs: set in `docs/review-approval.json`, item 117 (F406, key "num"), the fix line that starts "6. " to
  "6. One fix list for iPhone and admin-panel tests, each blocking only its own release: built and landed (R-1075)."
  with `python -c "import json;p='docs/review-approval.json';d=json.load(open(p,encoding='utf-8'));it=next(i for i in d['items'] if i.get('num')==117);it['fix']='\n'.join(('6. One fix list for iPhone and admin-panel tests, each blocking only its own release: built and landed (R-1075).' if l.startswith('6. ') else l) for l in it['fix'].split('\n'));open(p,'w',encoding='utf-8',newline='\n').write(json.dumps(d,ensure_ascii=False,indent=1)+'\n')"`.
  Commit it straight to main (paperwork) with the subject "R-1075: F406 line 6 built". Proof: `git show --stat HEAD`
  lists only docs/review-approval.json, and `git diff HEAD~1 -- docs/review-approval.json` changes one line.
- [ ] 4.3 openspec: a fresh agent at high effort runs openspec-verify-change on this folder and writes verify.md (every
  scenario: built, proof, PASS). Then set card R-1075 gates G3 to G7 to done with the proofs of tasks 1.2, 2.1, 4.3
  (G5: the verify agent), 3.1 to 3.3 (G6) and verify.md (G7), and its status to "done". Proof: verify.md lists every
  scenario with PASS, and the card check passes.

## Build notes

Build chat 934d14cf-54bc-4a3a-b0ea-42336fae3446 (helper), 17 Dec 2026, worktree of origin/main 79a327b3b (change 4
landed: e34ff3e49, 79a327b3b), branch land/c6-fixlist-kinds (the name the build brief gave; tasks say
land/fixlist-per-kind).

- Start check: `git grep -c "def ios_groups_from_log" origin/main -- scripts/ci/phone_gate.py` printed
  `origin/main:scripts/ci/phone_gate.py:1`.
- Change 4's lines: c6_edit.py found every old text exactly once on 79a327b3b, in tests and code mode; no edit
  needed a change. The landed change 4 has 103 tests in test_phone_gate.py (the plan's base had 86), so the counts
  below are 106 where the plan says 89; test_ci_scope.py has 37 (plan: 18) from changes that landed since.
- 0.1: `.openspec.yaml` is in the build commit (task 1.6 list). The plan folder itself never reached main, so it rides
  as the branch's first commit d7112910a (byte-identical to cbd2e409a's folder: `git diff cbd2e409a HEAD --
  openspec/changes/fixlist-per-kind` empty after it).
- 0.2: no R-1075.json on origin/main or any origin/land/* branch. Card written with session_id of this chat and
  `"escapes": []` copied from docs/changes/_TEMPLATE.json (the only template key the block lacked);
  test_card_check.py OK.
- 1.1: the five blocks saved by a script that reads design.md (478, 285, 498, 76, 46 lines); the ast check printed
  nothing.
- 1.2 (red before): "edited scripts/ci/test_fix_me.py", "edited scripts/ci/test_phone_gate.py", "edited
  scripts/ci/test_deploy_gate.py". Ran 71 tests: FAILED (failures=8, errors=22). Ran 106 tests: FAILED (failures=2,
  errors=1). Ran 9 tests: FAILED (failures=1, errors=4). The name check printed 0 for each file. The two phone_gate
  FAILs fail for the right reason: nightly_path returned False on an old iPhone/panel entry; ios_gate returned 0
  where 1 was expected (its first half, no iPhone entry, already passed on change 4's code).
- 1.3: the 5 "edited" lines printed. test_fix_me 71 OK, test_phone_gate 106 OK, test_deploy_gate 9 OK,
  test_release_speed 44 OK, test_land 61 OK, test_ci_scope 37 OK. fix-me.yml parses. The first grep printed 5 lines
  (fix_me.py 504, 614, 665, 699, 729), the second 4 (fix-me.yml:13, deploy_gate.py:67, phone_gate.py:1196,
  test_fix_me.py:874). features.json adds one row, F-server-623, "Fix list of flaky tests, one part per kind ...".
- 1.4 (live replay, read-only, 17 Dec 2026 evening): "iphone: 10 finished run(s) on main and land/ branches since
  2026-12-17; 10 not read yet" and "panel: 106 finished run(s) on main and land/ branches since 2026-12-17; 106 not
  read yet; reading the oldest 60 now" (SWEEP_MAX: the rest the next sweep). 60 "build check" lines, 17 "iPhone
  run" lines (builds that did not pass, gym groups cancelled before they started), no FLAKY line recorded, no
  "could not read" line, "exit 0"; `git status --short docs/qa` printed nothing.
- 1.5: `git grep -c "R-1077" -- .github/workflows/fix-me.yml` printed nothing (change 7b not landed yet); 1.3 printed
  "edited .github/workflows/fix-me.yml".
- 1.6: build commit f204ab53b, `git log -1 --stat` lists exactly the 10 files of the task.

- 2.1 (checked 18 Dec by the post-landing helper): the build commits 2f9521d, 7b00584 and 3e313b3 are on main
  (pushed 17 Dec 21:35 UTC as land/c6-fixlist-kinds f883c6953); CI run 50163324230 on 3e313b3 green; latest main CI
  50234307780 green. The robot run's "landed" line was not re-read (log reads of finished runs are blocked for
  helpers by the helper guard); the commits on main are the proof.
- 3.1 (18 Dec, fresh clone of origin/main 18177cd): three sweeps, each "exit 0", no "could not read" line.
  Sweep 1: "iphone: 16 finished run(s) on main and land/ branches since 2026-12-17; 1 not read yet" and "panel: 210
  finished run(s) on main and land/ branches since 2026-12-17; 150 not read yet; reading the oldest 60 now" (60 build
  check lines). Sweep 2: iphone 0 not read; panel 90 not read, reading the oldest 60 (60 lines). Sweep 3: "panel: 211
  finished run(s) on main and land/ branches since 2026-12-17; 31 not read yet" (no "reading the oldest 60"; 31 build
  check lines). No FLAKY line in any sweep. Report:
  "Fix-me list (admin panel) (1 flaky test(s); they block a panel deploy only when older than 7 days; they never block
  the app release):" with "bell-a-life-uat.spec.mjs > L3 offline for 3 minutes: ... (since 2026-12-17, runs
  50104567046, 50170241453, green days 2/5)"; and two Android BLOCKS lines (uat-r1014-declined.yaml,
  uat-rel-r482-d-swap.yaml; left as they are). Committed c4665a3 to main (its body says "60 + 60 + 30"; the third
  sweep read 31). The push went through on the first try.
- 3.3: the report above is the whole output: no phone-part header (the Android part has no rows, only BLOCKS lines),
  no iPhone header (no iPhone rows), "Fix-me list (admin panel) (" for the panel. `python -m unittest
  scripts/ci/test_deploy_gate.py`: Ran 9 tests, OK.
- 4.1: 40 scenarios in spec.md, 41 "| " lines in verify-map.md (40 + header); no "Answer:" added a scenario.
- 4.3: verify.md written (40 of 40 PASS). Card R-1075: G3, G4, G5 set done. G6_proven, G7_delivered and status
  "done" wait for task 3.2 (and 4.2 on the owner side).

## Open from build

- Some comments still say the iPhone and panel runs are read "on main" (fix_me.py header and the docstrings of
  record, record_other, ios_record and panel_record; fix-me.yml's two new comments; the features.json row name), while
  the code reads main and land/ branches (D4, critic A1; the new block's own header says so). Answer: built exactly as
  the tested plan (words only, no behaviour); the archive step rewrites them to "main and land/ branches" together
  with the system map journeys (critic C13).
- The card block of task 0.2 names gates G6_uat and G7_verify; the card check (pre-push hook and CI) wants the
  template's G6_proven and G7_delivered and refused the first push. Answer: renamed to G6_proven and G7_delivered
  (still not done, empty proof), as in docs/changes/_TEMPLATE.json and change 4's card R-1069; task 4.3's G6 and G7
  are these two.
- 3.2 open: no scheduled fix-me.yml run after the first fill yet (checked 06:13 UTC 18 Dec; the only scheduled run
  that day is 50203577129 at 01:43, so the 03:41 and 05:41 starts were dropped or late). Next: list the scheduled
  fix-me.yml runs, take the first one after 06:13 UTC 18 Dec, check it is green, its log has the "iphone: ..." and
  "panel: ..." lines, and job `record` was skipped; then set card G6_proven and G7_delivered and status "done".
- 4.2 open: the helper may not edit docs/review-approval.json (a tracker file). The one-line update is in the
  helper's report for the main chat.
