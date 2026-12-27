# Tasks (scripts/ci, scripts/githooks, .github, docs)

## 1. The tool

- [x] 1.1 `scripts/ci/quick_check.py`: the command, the proof (`missing_proof`), the upload log. Proof: `scripts/ci/test_quick_check.py`.
- [x] 1.2 `.github/workflows/quick-check.yml`: one Linux job on `check/**`, read only, no secret. Proof: class Workflow; run 51597968560.
- [x] 1.3 `scripts/ci/prepush_fast.py`: `--cloud`, `--cloud-js`, and the question for a proof after the fault log's holds. Proof: classes Hook and Cloud.
- [x] 1.4 `scripts/ci/behind_main.py`: a check/ branch is never a source branch. Proof: `test_a_check_copy_is_never_a_source`.
- [x] 1.5 `.github/workflows/ci.yml`: leaves check/ out, and runs the new tests. Proof: `test_lab_and_try_do_not`, `scripts/ci/test_step_reads.py`.
- [x] 1.6 `scripts/githooks/pre-push`: the time when the push began. Proof: `test_the_hook_says_when_the_push_began`.
- [x] 1.7 The tests bite: an old base, another kind of branch and a red result were each let through on purpose, and each made `test_quick_check.py` red (24 Dec 2026, 19:12). The file was put back.

## 2. Real runs, 24 Dec 2026

- [x] 2.1 Green: run 51597968560, commit 7b78a1825 on check/quick-cloud-check. 53 seconds in the cloud (checks 32). Answer 61 seconds after the upload; the upload took 154 seconds. No other run started on that commit. The base in the note is the one that the laptop finds.
- [x] 2.2 Red on purpose: run 51601027010 on check/quick-cloud-fault. 154 seconds (npm 73, checks 52). It named both faults: the wrong test, and a missing change card.
- [x] 2.3 The real hook on 7b78a1825 for land/, nothing sent: "clean in the cloud (run 51597968560)", exit 0. The same commit for lab/ and for land/release-9.9.9: the steps run on the laptop. The red commit for land/: the steps run on the laptop.
- [x] 2.4 Fault found by 2.2: the command could not show the red log, because gh refuses a log with colours. Repair in `scripts/ci/quick_check.py` (`gh_text`, `failed_part`). Proof: `test_a_log_with_colours_is_read_with_the_flag_that_gh_asks_for`, `test_the_failed_part_of_a_log`; read once on the real log of 2.2.

- [x] 2.5 Finds 1, 2, 3 and 10 of the critic: `scripts/ci/quick_check.py` sends with `--no-thin`, refuses a topic with a slash, and shows the faults of every failed step. Proof: `test_pass_pushes_only_to_check_and_prints_the_next_push`, `test_a_wrong_name_or_goal_pushes_nothing`, `test_the_failed_part_of_a_log`, and build/x in `test_shared_branches_still_match`.

## 3. Papers

- [x] 3.1 `docs/LANDING.md`: how to use the cloud check, and `git push --no-thin` as a trial. `docs/OWNER-INBOX.md`: row F614. Proof: git diff.

## 4. Put it on main (the main chat)

- [ ] 4.1 Run `python scripts/ci/quick_check.py quick-cloud-check` on the last commit. The commit of 2.1 is replaced, so its proof does not count. Proof: PASS and its run id, written here.
- [ ] 4.2 At a quiet time, tell the five chats in CLOUD-SLOTS.md that each open branch must join main one time after this landing (`ci.yml` and `scripts/ci` change). Then push that commit to land/quick-cloud-check with the printed command. Proof for "the second push with a proof": the hook's line "clean in the cloud (run ...)" and the minutes, written here.
- [ ] 4.3 Read the GitHub Actions result of land/quick-cloud-check. Proof for "still works: the full build check": the run id of ci.yml and the commit on main.
- [ ] 4.4 One day later run `python scripts/ci/quick_check.py --report 2026-12-25`. The report leaves out three things: the wait for a cloud check when the laptop checked after all, a new start after main was joined in, and a refusal by `behind_main.py`. Compare with the start and UP lines of CLOUD-SLOTS.md. Proof: the middle minutes of laptop and cloud, written here and in row F614 of `docs/OWNER-INBOX.md`.
- [ ] 4.5 Add `scripts/ci/quick_check.py` and `.github/workflows/quick-check.yml` to row F-server-602 of `docs/system-map/features.json`. Proof: git diff and the map's test in ci.
- [ ] 4.6 Delete the copies check/quick-cloud-check and check/quick-cloud-fault on GitHub after the landing. Proof: `git ls-remote origin "refs/heads/check/*"` lists neither, written here for verify.md.
- [ ] 4.7 A fresh agent runs openspec-verify-change and writes `verify.md` in this folder, one row per scenario. A cancelled run and no internet in real life stay marked as proven by tests only.

## 5. The gym panel too (question 17, 26 Dec 2026)

- [x] 5.1 `scripts/ci/prepush_fast.py` PANEL, needs_panel, --cloud-panel; `.github/workflows/quick-check.yml` step "Typecheck (gym panel)". Reason: runs 51862726031 and 51870917962 stopped for this and cost 52 minutes. Proof: test_quick_check.py, 3 new tests
- [x] 5.3 The same workflow, step "Unit tests (gym panel)" (Websites, 26 Dec 2026: 2 red unit tests in 4618c698f showed only in a big run). The job may take 18 minutes. Proof: test_quick_check.py
- [x] 5.2 Two real tries of `.github/workflows/quick-check.yml` on check/: (a) commit f8cf6d2e6 (the red one of run 51870917962) plus this change, on check/quick-panel-bad: red at "Typecheck (gym panel)"; (b) this branch, no panel file changed: both panel steps are skipped and the job is green. Proof: both run ids, written on this line. Done 26 Dec 2026: (a) run 51891858381 (f7bf90d44) is red at "Typecheck (gym panel)" with the real fault (gymFull.test.ts 490, setMemberArchived is missing), 1 minute 48 seconds after its start, and the other steps still ran; (b) run 51891858747, second try (c8b60abad), is green in 53 seconds and skipped both panel steps

## Open from build
