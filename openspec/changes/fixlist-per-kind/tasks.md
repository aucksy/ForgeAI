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

- [ ] 0.1 openspec: in the first commit on land/fixlist-per-kind add `openspec/changes/fixlist-per-kind/.openspec.yaml`
  with the two lines `schema: spec-driven` and `created: 2026-12-17` (the landing lock refuses this file on a direct
  push to main). Proof: `git show --stat HEAD` lists the file.
- [ ] 0.2 docs: add `docs/changes/R-1075.json`. First check that `git ls-tree --name-only origin/main docs/changes/`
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

- [ ] 1.1 scripts: save the five blocks of design.md "Appendix A" (c6_edit.py, c6_fixme_block.py, c6_tests_fix_me.py,
  c6_tests_phone_gate.py, c6_tests_deploy_gate.py) into `<folder>`. Proof:
  `python -c "import ast,sys;[ast.parse(open(f,encoding='utf-8').read()) for f in sys.argv[1:]]" <the five paths>`
  prints nothing.
- [ ] 1.2 scripts (red before the fix): run `python <folder>/c6_edit.py . tests`, then, one at a time,
  `python -m unittest scripts/ci/test_fix_me.py`, `python -m unittest scripts/ci/test_phone_gate.py` and
  `python -m unittest scripts/ci/test_deploy_gate.py`. Proof: it prints "edited scripts/ci/test_fix_me.py", "edited
  scripts/ci/test_phone_gate.py" and "edited scripts/ci/test_deploy_gate.py"; the three runs end with
  "FAILED (failures=8, errors=22)", "FAILED (failures=2, errors=1)" and "FAILED (failures=1, errors=4)"; paste the
  three lines in the build notes. When a count differs (change 4 may have landed with other tests), the task still
  passes when every failing test is a new one: `python -m unittest scripts/ci/<file> 2>&1 | grep -E "^(ERROR|FAIL):" |
  grep -vcE "PerKind|KindReaders|KindRecords|FixListKinds|PanelFixList"` prints 0 for each file; else paste the names
  under "Open from build" and stop.
- [ ] 1.3 scripts, .github, docs: run `python <folder>/c6_edit.py . code`, then, one at a time, the unittest runs of
  `scripts/ci/test_fix_me.py`, `test_phone_gate.py`, `test_deploy_gate.py`, `test_release_speed.py`, `test_land.py`
  and `test_ci_scope.py` (each `python -m unittest scripts/ci/<file>`). Proof: it prints the 5 lines "edited
  scripts/ci/fix_me.py", "edited scripts/ci/phone_gate.py", "edited scripts/ci/deploy_gate.py", "edited
  .github/workflows/fix-me.yml" and "edited docs/system-map/features.json"; each run ends "OK";
  `python -c "import yaml;yaml.safe_load(open('.github/workflows/fix-me.yml',encoding='utf-8'))"` prints nothing;
  `git grep -n "^def sweep\|^def record_other\|^def ios_record\|^def panel_record\|^SWEEP_FIRST_DAY" -- scripts/ci/fix_me.py`
  prints 5 lines; `git grep -n "def ios_fixme_blocks\|def fixme_problems\|cron: '41" -- scripts/ci .github/workflows`
  prints 4 lines (phone_gate.py, deploy_gate.py, fix-me.yml and the test's own check in test_fix_me.py); `git diff -- docs/system-map/features.json` adds one row whose name starts "Fix list of flaky
  tests, one part per kind".
- [ ] 1.4 scripts (live replay, read-only, into a scratch file): run
  `PYTHONIOENCODING=utf-8 SSL_CERT_FILE="$(python -c 'import certifi;print(certifi.where())')" GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=aucksy/ForgeAI python scripts/ci/fix_me.py sweep --since 2026-12-17 --file <folder>/replay.json > <folder>/replay.txt; echo "exit $?"`
  (SSL_CERT_FILE: this laptop's Python does not trust GitHub without it; PYTHONIOENCODING: a test title with a
  character outside the Windows code page would stop the print; CI needs neither). It reads every run since 17 Dec and
  takes minutes (7.5 minutes for 69 runs on 17 Dec): start it as a background command. Proof: the output starts
  with "iphone: <N> finished run(s) on main and land/ branches since 2026-12-17" and holds a line "panel: <M>
  finished run(s) on main and land/ branches since 2026-12-17", it holds no "could not read" line, it ends "exit 0", and `git status --short docs/qa` prints
  nothing (the real list is untouched). Paste the first line, the "panel:" line and the count of "build check" lines.
  When a "could not read" line appears, paste it under "Open from build" and stop.
- [ ] 1.5 .github: paste the output of `git grep -c "R-1077" -- .github/workflows/fix-me.yml` (a number when change 7b
  landed first, nothing when not). Either way task 1.3 printed "edited .github/workflows/fix-me.yml", which proves the
  sweep job and change 7b's wait step live side by side (scenario "still works: change 7b's start of the record job").
- [ ] 1.6 scripts: commit tasks 0.1 to 1.3 as one commit "R-1075: one fix list for phone, iPhone and admin panel tests"
  with a body that names the owner words of proposal.md "Owner summary" and design.md D2 and D4. Proof:
  `git log -1 --stat` lists `.openspec.yaml`, docs/changes/R-1075.json, scripts/ci/fix_me.py, scripts/ci/phone_gate.py,
  scripts/ci/deploy_gate.py, scripts/ci/test_fix_me.py, scripts/ci/test_phone_gate.py, scripts/ci/test_deploy_gate.py,
  .github/workflows/fix-me.yml and docs/system-map/features.json, and nothing else.

## 2. Landing (app areas: .github, scripts)

- [ ] 2.1 .github: push land/fixlist-per-kind and let the landing robot test and land it. If the robot starts phone
  runs, wait for them; never add a "Phones-skip:" line. Proof: the robot's line "landed" for this branch, and the CI
  run of the landed commit on main is green (`gh run list --workflow ci.yml --branch main --limit 3`).

## 3. Proof on real runs (UAT for this Standard-lane script change; no screen changes) (app areas: scripts, docs, .github)

- [ ] 3.1 docs (first fill, design.md D11): in a fresh git worktree of origin/main (after task 2.1), from its root run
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
- [ ] 3.3 scripts (negative): in the same worktree run `python scripts/ci/fix_me.py report`. Proof: the output is
  "Fix-me list: empty." or one header per kind that has rows: "Fix-me list (" with no kind word for the phone part,
  "Fix-me list (iPhone) (" and "Fix-me list (admin panel) (" for the others (pasted); and
  `python -m unittest scripts/ci/test_deploy_gate.py` ends "OK" (an old phone or iPhone entry never stops a panel
  deploy: PanelFixList).

## 4. Checks (app areas: openspec, docs)

- [ ] 4.1 openspec: open `openspec/changes/fixlist-per-kind/verify-map.md` (written with the plan). Add a row for any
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

## Open from build
