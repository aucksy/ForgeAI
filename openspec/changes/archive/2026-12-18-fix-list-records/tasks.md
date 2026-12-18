# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). It does not wait for changes 2 to 4 (phones-before-landing, faster-check, release-gate-per-test): checked 17 Dec, no edit text is shared (change 3's ci.yml edit script still applies after this change and keeps its new line; change 4's one runner edit is a line this change does not touch). Work in a fresh git worktree of origin/main on the branch land/fix-list-records. Nothing heavy on the laptop: CI runs in GitHub Actions; locally at most the two small test files named below. The code is in design.md "Appendix A": save each block to your chat's scratchpad folder (never inside the repo), all in ONE folder, under the name its heading gives. The edit script stops with an AssertionError naming the text it could not find when a file changed since this plan; then that task stops and the text goes under "Open from build". Commit with `git commit -F <file>`; every commit subject starts with the card id of task 0.2; end each message with the Co-Authored-By line.

## 0. Change folder and card (app areas: openspec, docs)

- [x] 0.1 openspec: in the first commit on land/fix-list-records add `openspec/changes/fix-list-records/.openspec.yaml` with the two lines `schema: spec-driven` and `created: 2026-12-17` (the landing lock refuses this file on a direct push to main). Proof: `git show --stat HEAD` lists the file.
- [x] 0.2 docs: add `docs/changes/R-1070.json` copied from `docs/changes/_TEMPLATE.json` (use R-1070 when `git ls-tree --name-only origin/main docs/changes/` and every `origin/land/*` branch hold no `R-1070.json`; else the next free number, used in every commit subject), with: id; title "The fix list really records flaky tests"; lane "standard"; family "CHECKER-READS-NOTHING: the fix list read nothing from 13 to 17 Dec (F406 part 5)"; findings ["openspec/changes/fix-list-records", "F406"]; status "active"; dark false; approved_by ""; session_id = your chat id; file_boundary = every file your commits change; screens []; neighbour_screens []; escapes []; "touches": []; "iphone": {"machine_tag": "", "tag": "none", "why": "test-tool scripts only; no app code", "parity": "", "real_iphone": []}; G0_family done with evidence "proposal.md Root cause", G1_design done with "openspec/changes/fix-list-records/design.md", G2_goldfish done with "openspec/changes/fix-list-records/review.md (goldfish-critic, 17 Dec 2026)", G3 to G7 done false with evidence "" until tasks 3.1 to 4.2 give real proof. Proof: the card check step in the CI run on the branch passes.

## 1. The reader (app area: scripts)

- [x] 1.1 scripts: save the three blocks of design.md "Appendix A" (c5_edit.py, new_qa_label_tests.py, new_fix_me_tests.py) into one scratchpad folder. Proof: `python -c "import ast,sys;[ast.parse(open(f,encoding='utf-8').read()) for f in sys.argv[1:]]" <the three paths>` prints nothing.
- [x] 1.2 scripts: from the repo root run `python <folder>/c5_edit.py . tests`, then from `scripts/ci` run `python -m unittest test_qa_label test_fix_me`. Proof (red before the fix): it prints "edited scripts/ci/test_qa_label.py" and "edited scripts/ci/test_fix_me.py", the test run ends with a "FAILED (" line, and its "ERROR: test_the_key_never_follows_a_redirect_to_another_host" and "FAIL: test_the_runner_names_only_this_parts_first_try" lines are pasted in the build notes (the second needs bash: run the tests from Git Bash).
- [x] 1.3 scripts: run `python <folder>/c5_edit.py . code`, then from `scripts/ci` run `python -m unittest test_qa_label test_fix_me` (from Git Bash). Proof: it prints the 5 lines "edited scripts/ci/qa_label.py", "edited scripts/ci/fix_me.py", "edited apps/mobile/qa/run-device-qa.sh", "edited .github/workflows/ci.yml" and "edited .github/workflows/fix-me.yml"; the test run ends "OK" with no "skipped" in its last line; `bash -n apps/mobile/qa/run-device-qa.sh` prints nothing; `git grep -n "class _KeyStaysOnGitHub\|^def flow_named\|^def row_flow\|^def is_info\|^def backfill\|strict=True)" -- scripts/ci/qa_label.py scripts/ci/fix_me.py` prints 6 lines.
- [x] 1.4 scripts: replay the new reader on a real run, read-only, into a scratch file: from the repo root run `SSL_CERT_FILE="$(python -c 'import certifi;print(certifi.where())')" GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=aucksy/ForgeAI python scripts/ci/fix_me.py record --run 49051917125 --file <folder>/replay.json` (SSL_CERT_FILE: this laptop's Python does not trust GitHub's file store without it; CI needs nothing). Proof: it prints "labels of run 49051917125: 4 red row(s), 1 second-try pass(es)" and "uat-rel-r439-b-same-set.yaml: protected", and `git status --short docs/qa` prints nothing (the real list is untouched). When it prints "run 49051917125 has no qa-labels" instead (its labels expire about 27 Dec), run the same command with the id that `gh run list --workflow qa-device.yml --status completed --limit 1 --json databaseId -q ".[0].databaseId"` prints, and paste its "labels of run" line. If certifi is missing, paste the error under "Open from build" and stop.
- [x] 1.5 scripts: commit tasks 0.2 to 1.3 as one commit "R-1070: the fix list really records flaky tests" with a body that names the owner words of proposal.md "Owner summary". Proof: `git log -1 --stat` lists `.openspec.yaml` (task 0.1), docs/changes/R-1070.json, scripts/ci/qa_label.py, scripts/ci/fix_me.py, scripts/ci/test_qa_label.py, scripts/ci/test_fix_me.py, apps/mobile/qa/run-device-qa.sh, .github/workflows/ci.yml and .github/workflows/fix-me.yml, and nothing else.

## 2. Landing (app areas: .github, scripts)

- [x] 2.1 .github: push land/fix-list-records and let the landing robot test and land it. No phone runs are expected (flows_to_check.py names no flow for this runner change, checked 17 Dec); if the robot starts phone runs, wait for them, and never add a "Phones-skip:" line. Proof: the robot's line "landed" for this branch, and the CI run of the landed commit on main is green (`gh run list --workflow ci.yml --branch main --limit 3`).

## 3. Proof on real runs (app areas: scripts, .github, docs)

- [x] 3.1 .github: after the landing, take the first fix-me.yml run that read a qa-device run finished after the landing (`gh run list --workflow fix-me.yml --limit 5`). Proof: `gh run view <id> --log` shows a line "labels of run <N>: ... red row(s), ... second-try pass(es)" or "run <N> has no qa-labels", pasted in the build notes; when that qa-device run had a `[qa] FLAKY` line, `git log -1 -- docs/qa/fix-me.json` on main is that job's commit and the file holds the flow.
- [x] 3.2 docs: back-fill the runs the broken reader missed. In a fresh git worktree of origin/main (after task 3.1), from its root run `SSL_CERT_FILE="$(python -c 'import certifi;print(certifi.where())')" GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=aucksy/ForgeAI python scripts/ci/fix_me.py backfill --since 2026-12-13 > <folder>/backfill.txt; echo "exit $?"`, then `python scripts/ci/fix_me.py report >> <folder>/backfill.txt`, then commit only docs/qa/fix-me.json to main with the subject "R-1070: back-fill the fix list from 13 Dec (the reader read nothing until now)" and push. When the push is refused (a fix-me job pushed first), run `git fetch -q origin main && git reset -q --hard origin/main` in that worktree and repeat the back-fill, the report and the commit (at most 3 times). Proof: backfill.txt starts with "back-fill since 2026-12-13:", "exit 0" (or "exit 3" with each "could not read" line pasted under "Open from build"), and the report lines are pasted in the build notes. Do not change any test or the list by hand because of a block line: blocks are for the owner's next release.

## 4. Checks (app area: openspec)

- [x] 4.1 openspec: write `openspec/changes/fix-list-records/verify-map.md` with one table row per scenario of specs/fix-list/spec.md naming the test that proves it (test_qa_label.py KeyStaysOnGitHub; test_fix_me.py RealLabels; test_phone_gate.py for "a red run with a crash row") or the task 1.4, 3.1 or 3.2 proof. Proof: every "#### Scenario" heading of the spec appears once in the table (`grep -c "#### Scenario" specs/fix-list/spec.md` equals the table's row count).
- [x] 4.2 openspec: a fresh agent at high effort runs openspec-verify-change on this folder and writes verify.md (every scenario: built, proof, PASS). Proof: verify.md lists every scenario with PASS.

## Build notes (build chat 2d3d86a2, 17 Dec 2026)

- 0.1, 1.5: commit "R-1070: the fix list really records flaky tests" lists exactly the 9 files of task 1.5.
- 0.2: R-1070 was free on origin/main and every origin/land/* branch. Card check: see task 2.1 CI run.
- 1.1: the ast.parse check printed nothing for c5_edit.py, new_qa_label_tests.py, new_fix_me_tests.py.
- 1.2: "edited scripts/ci/test_qa_label.py", "edited scripts/ci/test_fix_me.py"; run ended "FAILED (failures=6, errors=12)" (74 tests), with
  "ERROR: test_the_key_never_follows_a_redirect_to_another_host (test_qa_label.KeyStaysOnGitHub...)" and
  "FAIL: test_the_runner_names_only_this_parts_first_try (test_fix_me.RealLabels...)" (run from Git Bash).
- 1.3: the 5 "edited" lines printed; "Ran 74 tests" "OK" (no skipped); `bash -n` printed nothing; the git grep printed 6 lines.
  test_phone_gate also OK (unchanged).
- 1.4: "labels of run 49051917125: 4 red row(s), 1 second-try pass(es)", "uat-rel-r439-b-same-set.yaml: protected"
  (also "uat-r1014-declined.yaml: protected first-try red kept", "uat-rel-r951.yaml: protected first-try red kept");
  `git status --short docs/qa` printed nothing.

- 2.1: robot line "**land/fix-list-records: LANDED** main 76f7bbf1de5a -> 70d09ab5cdc3 (the commit CI passed on)" (08:37 UTC);
  CI of the landed commit 70d09ab5c green: run 50004467893. No phone runs ("phones: none needed"). It took 4 CI runs:
  main moved 3 times while CI ran, so the robot rebased 3 times (about 4 hours, not a test fault).
- 4.1: verify-map.md has 16 rows; `grep -c "#### Scenario" specs/fix-list/spec.md` = 16.

- 3.1: STARTED BY HAND (finding C1: fix-me.yml never starts after a phone run the robot started; see "Open from build").
  First phone run finished after the landing: 50026746104 (land/start-as-new-member, failure, 10:42 UTC; no "[qa] FLAKY"
  line). fix-me.yml run 50034287884 (workflow_dispatch, run_id=50026746104) is green and printed
  "labels of run 50026746104: 0 red row(s), 0 second-try pass(es)"; nothing new to record, so no fix-me commit.
- 3.2: back-fill in a worktree of origin/main dcc63c554: backfill.txt starts "back-fill since 2026-12-13: 81 finished
  run(s)", "exit 0". Committed docs/qa/fix-me.json only: 89f52bfc3 "R-1070: back-fill the fix list from 13 Dec (the
  reader read nothing until now)". Report lines:
  Fix-me list: empty.
  BLOCKS: protected flow uat-r1014-declined.yaml was red then green 2 times in 7 days (runs 49112342583, 49940423977): find the cause before releasing
  BLOCKS: protected flow uat-rel-r482-d-swap.yaml was red then green 2 times in 7 days (runs 49088208127, 49112342583): find the cause before releasing
  The plan expected one block (u482); uat-r1014-declined also passed only on a second try twice in 7 days (15 Dec run
  49112342583 and 17 Dec run 49940423977). Not changed by hand: blocks are for the owner's next release.
  Side effect: the back-fill turned main's CI red (run 50014044831): test_release_speed.Waits and test_phone_gate.Gate
  read the real docs/qa/fix-me.json. The planning chat fixes those tests (they will use an empty list).

- 4.2: a fresh agent (high effort, openspec-verify-change) wrote verify.md: 16 scenarios, 15 PASS, 1 PARTIAL, 0 FAIL.
  PARTIAL = "three phone runs finish within a minute": no concurrency group and safe repeat are proven; that three
  fix-me jobs start is not, because of finding C1 (moved to change 7 by the planning chat's answer below).

## Open from build

- 3.1 (17 Dec 2026, build chat 2d3d86a2): SERIOUS. fix-me.yml never runs after a phone run the robot started. GitHub
  fires no `workflow_run` when the finished run was started with GITHUB_TOKEN (actor github-actions[bot]). fix-me ran
  only after phone runs started by aucksy (last: 16 Dec 00:37); no fix-me run exists after any bot-started phone run
  (15 Dec 13:36, 15:11, 16:10; 16 Dec 11:58, 12:03; 17 Dec 05:41, 06:06, 07:55). Since R-1067 the robot starts all
  phone runs, so 3.1 cannot happen as written. Asked the planning chat: A (pick) dispatch fix-me.yml by hand for the
  first phone run after landing, run 3.2 now, trigger fix as a new change; B stop and fold the trigger fix in here.
  Answer (planning chat 934d14cf, 17 Dec 2026): A. Start fix-me.yml by hand for the first phone run after landing as
  the 3.1 proof, write the run id with a note that it was started by hand, and name finding C1. Run 3.2 now. Do not
  build the trigger fix: it goes into change 7 (robot speed), where each phone run will end by starting land.yml and
  fix-me.yml.
