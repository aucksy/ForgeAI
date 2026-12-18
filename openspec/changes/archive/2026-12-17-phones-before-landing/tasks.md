# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). Start only after `git ls-remote origin refs/heads/land/flaky-fence` prints nothing and origin/main holds `scripts/ci/playwright_flaky.py` (flaky-fence-honest-results has landed). Work in a fresh git worktree of origin/main on the branch land/phones-before-landing. Nothing heavy on the laptop: tests, builds and phone runs run in GitHub Actions; locally at most one small test file. Line numbers are from origin/main at 69dedeb07: find each place by its quoted text. Commit with `git commit -F <file>`; every commit subject starts with the card id of task 0.2; end each message with the Co-Authored-By line.

## 0. Change folder and card (app areas: openspec, docs)

- [x] 0.1 openspec: in the first commit on land/phones-before-landing add `openspec/changes/phones-before-landing/.openspec.yaml` with the two lines `schema: spec-driven` and `created: 2026-12-16` (the landing lock refuses it on a direct push to main). Proof: the CI run on land/phones-before-landing (run id). **Done:** Built: .openspec.yaml added in the first commit. CI run: see 6.1.
- [x] 0.2 docs: add `docs/changes/R-1067.json` copied from `docs/changes/_TEMPLATE.json` (use R-1067 when `git ls-tree --name-only origin/main docs/changes/` and every `origin/land/*` branch hold no `R-1067.json`; otherwise the lowest free number above it, and write that number in every place this file says R-1067), with: id; title "The phone tests a change touches run before it lands"; lane "standard"; family "Changes broke phone tests that nobody ran until the nightly or the release round (gap type TEST-NOT-RUN-BEFORE-LANDING)"; findings ["openspec/changes/phones-before-landing", "F406", "docs/TIME-LOST/rca-2026-12-16.md: 14 cases, 39 h"]; status "active"; dark false; approved_by ""; session_id = your chat id; file_boundary = every file your commits change; screens []; neighbour_screens []; escapes []; "touches": []; "iphone": {"machine_tag": "", "tag": "none", "why": "test workflows and scripts only; no app code", "parity": "", "real_iphone": []}; G0_family done with evidence "proposal.md Root cause", G1_design done with "openspec/changes/phones-before-landing/design.md", G2_goldfish done with "review.md (goldfish-critic, 16 Dec 2026)", G3 to G7 done false with evidence "" until tasks 6.1 to 6.5 give real proof (G3 = the test names of 1.5 and 3.4, G4 = the CI run id, G6 = verify.md). Proof: the card check step in the CI run on the branch passes. **Done:** Built: docs/changes/R-1067.json (R-1067 was free on main and every land/ branch). CI card check: see 6.1.

## 1. Which tests a change touches (app area: scripts)

- [x] 1.1 scripts: in `scripts/ci/flow_scroll_lint.py` replace line 57 `ROOT = Path(__file__).resolve().parents[2]` with `ROOT = Path(os.environ["FLOWS_ROOT"]).resolve() if os.environ.get("FLOWS_ROOT") else Path(__file__).resolve().parents[2]` and put the comment line `# R-1067: the landing robot points this at a land branch's worktree (FLOWS_ROOT); unset = this repo, as before.` above it (`os` is already imported). Proof: test `test_flows_root_moves_the_root` of task 1.5. **Done:** Built. Laptop: test_flows_root_moves_the_root passes.
- [x] 1.2 scripts: in `scripts/ci/flows_to_check.py` replace the whole `IOS_TRIAL = {...}` dict (lines 255-264) with the 21-name map in the table "IOS_TRIAL map" at the end of this file, in that order; keep `IOS_NEEDS` as it is; and in `ios_list()`, right after the loop `for n in list(want):` and its body, add the 3 lines in "Code for task 1.2" at the end of this file (the R-1060 rule ios.yml enforces). Proof: test `test_r862_with_gate_qr_brings_share_r858` and tests `test_every_ios_trial_name_is_mapped`, `test_every_mapped_file_exists` and `test_every_ios_flow_file_is_mapped` of task 1.5. **Done:** Built. Laptop: the four named tests pass.
- [x] 1.3 scripts: in `scripts/ci/flows_to_check.py` (a) add `MAESTRO_IOS = ROOT / ".maestro" / "ios"` on the line after `LIVE = ROOT / "apps" / "dashboard" / "e2e-live"`; (b) in `report()` change `flows = sorted(p for p in QA.glob("*.yaml") if p.name != L.SCREENS.name)` to `flows = sorted(p for p in QA.glob("*.yaml") if p.name != L.SCREENS.name) + sorted(MAESTRO_IOS.glob("*.yaml"))`; (c) in `report()`, right after the block that starts `if path.startswith("apps/mobile/qa/") and path.endswith(".yaml"):` and ends with its `continue`, add the block in "Code for task 1.3" at the end of this file; (d) in `flow_strings_with_steps()` change `sp = QA / sub` to `sp = QA / sub if (QA / sub).is_file() else (path.parent / sub).resolve()`; (e) in the return of `report()` change the tuple `("xc-", "xj-", "ios-")` to `("xc-", "xj-", "ios-", "plus-", "apple-")`, and change `"flows": hits,` to `"flows": {k: v for k, v in hits.items() if (QA / k).is_file() or not (MAESTRO_IOS / k).is_file()},` (the Plus flows count only for `ios`; the release scope reads `flows`). Proof: test `test_a_plus_flow_change_reaches_the_plus_trial` of task 1.5. **Done:** Built. Laptop: test_a_plus_flow_change_reaches_the_plus_trial passes.
- [x] 1.4 scripts: in `scripts/ci/flows_to_check.py` `main()`, right before the line `if "--ios" in args:` add the 4 lines in "Code for task 1.4" at the end of this file, and add the line `       --json                                         print the plan for the landing robot: {"parts", "broad", "ios", "journeys"} (R-1067)` to the Usage list in the file's docstring under the `--ios` line. Proof: test `test_json_prints_the_plan` of task 1.5. **Done:** Built. Laptop: test_json_prints_the_plan passes.
- [x] 1.5 scripts: in `scripts/ci/test_flows_gate.py` add the class `PhonesBeforeLanding` with the 11 tests listed in "Tests for task 1.5" at the end of this file (seconds; no network; it already runs in ci.yml's step "Flows and journeys that check what you changed (R-895)"). Proof: `python -m unittest discover -s scripts/ci -p test_flows_gate.py` passes on the laptop (one small test file) and in the CI run. **Done:** Built. Laptop: test_flows_gate.py 43 tests OK (85 s).
- [x] 1.6 scripts: in `scripts/ci/test_r874_test_guards.py` line 135 change `self.assertEqual(rep["ios"], ["ios-gate-qr"])` to `self.assertEqual(rep["ios"], ["ios-gate-qr", "ios-r866"])` (ios-r866-verify.yaml runs step-ios-numpad-close.yaml, and the 21-name map now knows ios-r866). Proof: `test_r874_test_guards.py` passes in the CI run (ci.yml line 214). **Done:** Built. CI: see 6.1.

## 2. Run names and robot triggers (app areas: .github, scripts)

- [x] 2.1 .github: in `.github/workflows/qa-device.yml` add under `workflow_dispatch:` `inputs:`, after the `env:` input, the input `key:` with `description: "Set only by the landing robot (R-1067): the change key of a land/ branch; the run name then ends with [land <key>]. Empty for every other run."`, `required: false`, `default: ""`; and in `run-name:` (lines 67-71) change the opening `${{ ((inputs.only` to `${{ format('{0}{1}', ((inputs.only` and the closing `|| 'Device QA (Android emulator)') }}` to `|| 'Device QA (Android emulator)'), (inputs.key != '' && inputs.key != null) && format(' [land {0}]', inputs.key) || '') }}`. Proof: test `test_run_names_end_with_the_land_key` of task 1.5 and the run titles of task 6.2. **Done:** Built. Laptop: test_run_names_end_with_the_land_key passes; all 5 workflows parse as YAML.
- [x] 2.2 .github: in `.github/workflows/ios.yml` add under `workflow_dispatch:` `inputs:`, after the `mac:` input, the same `key:` input as task 2.1; and replace line 2 with `run-name: ${{ format('{0}{1}', inputs.only && format('iPhone trial only={0}', inputs.only) || 'iPhone build (simulator)', inputs.key && format(' [land {0}]', inputs.key) || '') }}`. Proof: test `test_run_names_end_with_the_land_key` and the iPhone run title of task 6.2. **Done:** Built (same proof as 2.1).
- [x] 2.3 .github: in `.github/workflows/qa-journeys.yml` replace the line `  workflow_dispatch:` (line 20) with `  workflow_dispatch:` followed by `    inputs:` and the same `key:` input as task 2.1 (indented under `inputs:`); and replace `run-name: Cross-role journeys (owner phone, api 34)` with `run-name: ${{ format('Cross-role journeys (owner phone, api 34){0}', inputs.key && format(' [land {0}]', inputs.key) || '') }}`. Proof: test `test_run_names_end_with_the_land_key`. **Done:** Built (same proof as 2.1).
- [x] 2.4 .github: in `.github/workflows/land.yml` (a) under `on:` add `  push:` with `    branches: ['land/**']` above `  workflow_run:`; (b) change `workflows: ["CI"]` to `workflows: ["CI", "Device QA (Android emulator)", "iPhone build (simulator)", "Cross-role journeys (phone + admin app + server)"]`; (c) change `timeout-minutes: 15` to `timeout-minutes: 30`; (d) add the comment line `# R-1067: a push to a land/ branch and the end of its phone runs start the robot at once; it starts and waits for the phone tests the branch touches (scripts/ci/land.py, docs/LANDING.md).` above `on:`. Proof: test `test_land_yml_starts_on_pushes_and_phone_runs` of task 1.5. **Done:** Built. Laptop: test_land_yml_starts_on_pushes_and_phone_runs passes.
- [x] 2.5 .github: in `.github/workflows/qa-autostart.yml` change the `if:` of the step "Start the pre-flight on both phones" to `if: steps.plan.outputs.mode == 'preflight' && inputs.live != 'true'`, and right after that step add the step `- name: Pre-flight ran before landing` with `if: steps.plan.outputs.mode == 'preflight' && inputs.live == 'true'` and `run: echo "The changed flows ran on the land branch before the robot landed it (R-1067, docs/LANDING.md); no pre-flight started." | tee -a "$GITHUB_STEP_SUMMARY"`. Proof: test `test_qa_autostart_skips_the_preflight_the_robot_ran` of task 1.5, and `python -m unittest discover -s scripts/ci -p test_qa_autostart.py` still passes in CI. **Done:** Built. Laptop: test_qa_autostart_skips_the_preflight_the_robot_ran passes; test_qa_autostart.py: CI, see 6.1.
- [x] 2.6 scripts: in `scripts/ci/phone_gate.py` change line 1035 `IOS_TRIAL_TITLE = re.compile(r"^iPhone trial only=(.+)$")` to `IOS_TRIAL_TITLE = re.compile(r"^iPhone trial only=(.+?)(?: \[land [0-9a-f]{12}\])?$")` and add the comment line `# R-1067: a trial the landing robot started ends with " [land <key>]"; the names never include it.` above it. Proof: test `test_release_check_reads_land_run_names` of task 1.5, and `test_phone_gate.py` still passes in CI. **Done:** Built. Laptop: test_release_check_reads_land_run_names passes; test_phone_gate.py: CI, see 6.1.
- [x] 2.7 scripts: in `scripts/ci/nightly.py`, right after the statement that sets `runs = pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.JOURNEY_WORKFLOW}/runs?branch=" ...)` (about line 160), add the 3 lines in "Code for task 2.7" at the end of this file, so a journeys run going on any branch (a land branch's) stops the nightly from starting a second one. Proof: test `test_nightly_sees_a_land_branch_journeys_run` added to `scripts/ci/test_nightly.py` (the text in "Code for task 2.7"), passing in the CI run. **Done:** Built, with test_nightly_sees_a_land_branch_journeys_run. CI: see 6.1.

## 3. The landing robot (app area: scripts)

- [x] 3.1 scripts: in `scripts/ci/land.py` add `import urllib.parse` after `import urllib.error`, and paste the whole block of "Code for the builder (land.py, task 3.1)" in design.md right above the line `# ------------------------------------------------------------------------------------------------- git and GitHub`. Proof: test class `PhonesBeforeLanding` of task 3.4. **Done:** Built (block pasted as written).
- [x] 3.2 scripts: in `scripts/ci/land.py` `state()`, make the two edits for `state()` in "Code for the builder (land.py, tasks 3.2 and 3.3)" in design.md: the 4 lines right after the call that sets `action` (it ends with `retries=retries, head_age_s=age)`), and `"phones": phones` in the dict that `state()` returns. Proof: tests `test_state_waits_for_phones_before_landing` and `test_state_without_phone_files_lands_as_before` of task 3.4. **Done:** Built. Laptop: both named tests pass.
- [x] 3.3 scripts: in `scripts/ci/land.py` `sweep()`, make the five edits for `sweep()` in "Code for the builder (land.py, tasks 3.2 and 3.3)" in design.md, and add the paragraph in "Docstring for task 3.3" at the end of this file to the module docstring, right before the line `Every run looks at EVERY land/ branch, so a run that GitHub drops from the one-at-a-time queue loses nothing.`. Proof: test `test_sweep_starts_missing_items_and_names_phones_red` of task 3.4. **Done:** Built. Laptop: test_sweep_starts_missing_items_and_names_phones_red passes.
- [x] 3.4 scripts: in `scripts/ci/test_land.py` add the class `PhonesBeforeLanding` with the 17 tests listed in "Tests for task 3.4" at the end of this file (seconds; the git test makes its own temporary repo; no network: every `api`, `dispatch` and `phone_plan` call is replaced with `unittest.mock.patch.object(land, ...)`). Proof: `python -m unittest discover -s scripts/ci -p test_land.py` passes on the laptop (one small test file) and in the CI run (ci.yml runs it, and land.yml's self-test). **Done:** Built. Laptop: test_land.py 56 tests OK (8 s). Build note: test 15's "Phones-skip: x" case also patches change_key to None, so the test never calls real git on made-up commits.

## 4. Words and docs (app area: docs)

- [x] 4.1 docs: in `docs/LANDING.md` add a section with the heading `## Phone tests before landing (R-1067, 16 Dec 2026)` and, under it, the text in "Section for task 4.1" at the end of this file, right before the file's last `## ` section. Proof: the CI run on the branch passes (docs lints). **Done:** Built. Build note: docs/LANDING.md has no `## ` section, so the new section is the file's first `## ` section, at its end.
- [x] 4.2 docs: in `docs/TIME-LOST/README.md` add the line `- 16 Dec 2026 (R-1067, openspec/changes/phones-before-landing): the landing robot runs the phone, iPhone and journey tests a change touches on its branch, on both phone sizes, and lands it only after they pass.` at the end of its list of fixes (after the line that task 5.1 of flaky-fence-honest-results added). Proof: the CI run on the branch passes. **Done:** Built. Build note: flaky-fence-honest-results added a paragraph, not a list line; the new line follows that paragraph.

## 5. Gap register and system map (app area: docs)

- [x] 5.1 docs: nothing to edit; the plan owner already added "(change phones-before-landing)" to the TEST-NOT-RUN-BEFORE-LANDING row of D:/Brain/Dev-Framework/gap-register.md on 16 Dec 2026. Tick this task; do not edit D:/Brain. Proof: the row's text names the change (`grep -n phones-before-landing D:/Brain/Dev-Framework/gap-register.md`). **Done:** Checked: grep finds "(change phones-before-landing)" in the TEST-NOT-RUN-BEFORE-LANDING row. D:/Brain not edited.
- [x] 5.2 docs: in `docs/system-map/features.json` add `".github/workflows/land.yml:11"` to the `entry` list of the feature with id `F-server-602` and `".github/workflows/qa-autostart.yml:16"` to the `entry` list of `F-server-613` (both files are listed in `docs/system-map/gaps.json` as needing a person; 11 and 16 are the line numbers of `on:` after tasks 2.4 and 2.5: check them with `grep -n "^on:"` and write the real numbers); keep the file valid JSON with its own indentation. Proof: `python -m unittest discover -s scripts/ci -p test_system_map.py` passes in the CI run, and the archive step is not refused for these two files. **Done:** Built: land.yml:11 and qa-autostart.yml:16 (grep -n "^on:" gives 11 and 16). CI: see 6.1.

## 6. Checks (app areas: .github, docs)

- [x] 6.1 .github: push land/phones-before-landing; the CI run on it passes; the robot log (land.yml run) shows `land/phones-before-landing: ... phones: none needed` or lands it without a phone wait, because it changes no app or phone-test file. Write the CI run id and the land.yml run id here. Proof: both run ids, green. **Done:** CI green on the first push (run 49876078603, head 3d8a6bc20) and on each robot rebase (runs 49883930399, 49896572869, 49905497665, 49918602561, 49927208325); main moved by code 5 times while it waited. The robot landed it: land.yml run 49933618708 (event workflow_dispatch, started by hand because the 30-minute timer was late) says `**land/phones-before-landing: LANDED** main d49f9866bad3 -> b1bb104725df`, with no phone wait (that run still used main's old land.py).
- [x] 6.1a scripts: (answer to "Open from build", 17 Dec 2026) in a fresh git worktree of origin/main (detached; no land/ branch for this fix), apply block 4 of design.md "Code for the builder (land.py and test_land.py, task 6.1a)" to scripts/ci/test_land.py, run `python -m unittest test_land` from scripts/ci and paste its "FAILED (" line (red before the fix); then apply blocks 1 to 3 to scripts/ci/land.py. Proof: `python -m unittest test_land` from scripts/ci ends "OK". **Done:** Red before the fix: `FAILED (failures=1, errors=1)` (58 tests); after blocks 1-3: `Ran 58 tests ... OK`.
- [x] 6.1b .github: commit the two files of 6.1a (both are already in the file_boundary of docs/changes/R-1067.json) as ONE commit with the subject "R-1067: the robot says GitHub's reason, and one branch never stops it" and this exact body line: `Direct to main because: the landing robot crashes on every run since 16 Dec 23:41 UTC (GitHub refuses phone starts on land/ branches cut before b1bb10472), so no land/ branch can land, not even this fix.` Then `git fetch origin`, `git rebase origin/main` and `git push origin HEAD:main` (the robot cannot land it: see design.md "How it reaches main"; do not push it to a land/ branch). If the pre-push hook refuses, paste its words under "Open from build" and stop. Proof: the push is accepted; ci.yml on that main commit ends success (`gh run list --workflow ci.yml --branch main --limit 3`); the next land.yml run on main (started by that CI run, or by the half-hour schedule) ends success, and its summary shows "the phone tests could not start (HTTPError: HTTP Error 422: ...)" lines with GitHub's reason instead of a crash. Paste both run ids and one such line. **Done:** Pushed straight to main as 5709297f5 (the pre-push hook said "prepush_fast (R-993): clean"; the first push met a moved main and was rebased once). ci.yml on 5709297f5: run 49937922281, success. Next land.yml run on main: run 49940175429 (event push, from land/flaky-fence), success; one of its lines: `- **land/r1007-bell: the phone tests could not start (HTTPError: HTTP Error 422: Unprocessable Entity: {"message":"Unexpected inputs provided: [\"key\"]", ...})**; the robot goes on with the other branches`. The same run went on and started the phone runs of land/flaky-fence.
- [x] 6.1c .github: only after the land.yml run of 6.1b ended success, do 6.2 from its start (push land/phones-proof again with the same one-commit change, cut from the new origin/main, so its qa-device.yml has the `key` input). Proof: the robot starts the phone runs (6.2 goes on), or its summary shows "land/phones-proof: the phone tests could not start (...)"; then paste that whole line, with GitHub's reason, under "Open from build" and stop. Until 6.2 passes, push no other land/ branch that changes app or phone-test files. Keep the R-927 phone-run guard as it is. **Done:** After land.yml run 49940175429 ended success, land/phones-proof was pushed again, cut from main 128c85701 (commit fcd1e9c9b). The robot started its phone runs (6.2 goes on).
- [x] 6.2 .github: after the robot lands 6.1, UAT negative case with a real red: first run `python scripts/ci/flows_to_check.py --json --files apps/mobile/qa/p1-plates.yaml` and see `"parts": ["p1"]` (part p1 runs alone); then from origin/main push the branch `land/phones-proof` with one commit (subject "R-1067 proof: a phone test that fails keeps the branch") that adds, as the last step of `apps/mobile/qa/p1-plates.yaml`, the line `- assertTrue: ${1 == 2}` with the comment line `# R-1067 proof: fails on purpose; the robot must not land this.` above it. Expected: the land.yml run started by the push (event `push`) starts `Device QA (partial p1, api 34, profile default) [land <key>]` and the same with `profile owner`; both end failure; the robot run after them says `**land/phones-proof: PHONES RED**` naming a run; main does not move (`git ls-remote origin refs/heads/main` unchanged). A build check red on this commit for a flow lint is a plan surprise: write it under Open from build and stop. Proof: the 2 red run ids, the land.yml run id with PHONES RED and the event of the land.yml run that started the phone runs. **Done:** `flows_to_check.py --json --files apps/mobile/qa/p1-plates.yaml` printed `{"parts": ["p1"], "broad": [], "ios": [], "journeys": []}`. The push of fcd1e9c9b started land.yml run 49940639743 (event `push`), which started `Device QA (partial p1, api 34, profile default) [land 796fb3a6f941]` (run 49940840403) and the same with `profile owner` (run 49940843448). Both ended failure on the planted step ("Assertion is false: false is true"). The branch build check passed (run 49940639668: no flow-lint red). Robot run 49945907132 (event workflow_run) says `**land/phones-proof: PHONES RED** on fcd1e9c9bb44 (change key 796fb3a6f941); main untouched, branch kept for its owner. android-default: run 49940840403 (...); android-owner: run 49940843448 (...)`. Main stayed at 128c85701.
- [x] 6.3 .github: UAT happy path and regression: on land/phones-proof push a second commit (subject "R-1067 proof: the fixed phone test passes, then it lands") that removes the `assertTrue` line and changes the comment line to `# R-1067 proof (16 Dec 2026): the landing robot ran this flow on both phones before it landed.`; expected: the robot cancels any old-key run still going, starts the 2 new runs, both green, then `**land/phones-proof: LANDED**`; the comment line on main is a test-file comment only (no app file changes). Then run a 3rd robot check: a land.yml run with event `workflow_run` started by the end of one of these phone runs (write its id; if every robot run in that hour came from the timer, write that: it is review finding C1). Proof: the run ids, all green, the LANDED line with its land.yml run id, and the workflow_run event id. **Done:** The push of 1352af683 started land.yml run 49947758752 (event `push`): a new change key ea04c53d51ed, so it started `Device QA (partial p1, api 34, profile default) [land ea04c53d51ed]` (run 49948244413) and the same with `profile owner` (run 49948247015); no old-key run was still going, so none was cancelled. Run 49948244413 passed on its first try. Run 49948247015's first try failed before any test: the app build could not download a Gradle plugin (cloud fault, no file change); `gh run rerun 49948247015 --failed` passed on attempt 2 (the robot log marks such a pass FLAKY). Main moved twice meanwhile; the robot rebased the branch to e7a21bbf3 and its CI passed (run 49963051638), and the change key held, so the phone passes still counted. land.yml run 49970831443 (event workflow_dispatch, started by hand) says `**land/phones-proof: LANDED** adbe29c67eef (CI passed on e7a21bbf3988; main had moved only by paperwork, which no test reads)`. On main the proof left only the comment line in apps/mobile/qa/p1-plates.yaml. Third robot check (C1): no land.yml run started when either phone run ended (02:48:31 and 03:17:53 UTC); every robot run in that hour came from the timer, a land/ push, a build check that GitHub itself started, or a hand start. This is review finding C1.
- [x] 6.4 docs: a fresh agent at high effort (start_session, effort high, context fresh, brief = this folder + "verify only") runs openspec-verify-change and writes `openspec/changes/phones-before-landing/verify.md`: every scenario in specs/test-trust/spec.md with built, proof and PASS. Proof: verify.md on the branch or on main. **Done:** verify.md on main a65346df5: PASS 22, FAIL 1 (see Open from build). Build note: start_session was refused (this build session was started by another session while the owner works over Remote Control), so a fresh general-purpose helper at high effort, given only this folder and "verify only", wrote it.
- [x] 6.4b scripts: on a land/ branch cut from origin/main (name `land/r1067-journeys-test`), paste the code block of design.md "Code for the builder (test_land.py, task 6.4b)" into `scripts/ci/test_land.py` right above `if __name__ == "__main__":`, then from `scripts/ci` run `python -m unittest test_land`. Commit only that file as "R-1067: tests prove the journeys wait (verify.md Journeys busy)", push, and let the robot land it. Proof: the unittest line "OK" with 3 more tests than before, and the landing commit on main. **Done:** class JourneysBusy pasted; `python -m unittest test_land`: `Ran 61 tests ... OK` (58 before). Branch land/r1067-journeys-test (df84ec329), CI 49973700857 green; the robot rebased it to 1f5ba3105 (CI 49982901568 green) and robot run 49988625538 (started by hand: the timer was late) says `**land/r1067-journeys-test: LANDED** main 37058dee2398 -> 1f5ba3105a06`.
- [x] 6.4c docs: in `openspec/changes/phones-before-landing/verify.md` change the "Journeys busy" row to PASS with the proof "test_land.py JourneysBusy (task 6.4b, <landing commit>)", remove the "FAIL (no proof)" and the "Spec clause not met" paragraphs (the spec words now say the timer starts the robot), and set the totals to PASS 23, FAIL 0. Proof: `grep -c "FAIL (no proof)" verify.md` prints 0. **Done:** "Journeys busy" row is PASS with "test_land.py JourneysBusy (task 6.4b, 1f5ba3105)"; the Serious section now says none; totals PASS 23, FAIL 0. `grep -c "FAIL (no proof)" verify.md` prints 0.
- [x] 6.5 docs: fill the card's G3, G4, G5 and G6 with the proof of 1.5, 3.4, 6.1 to 6.4, and set the card status "done", and set G7 done with the evidence "live on main <landing commit of 6.4b>: workflows and scripts only, no app release" (planning answer 17 Dec 2026). Proof: the card check passes in the CI run of that commit. **Done:** G3 to G7 done with evidence (G7: "live on main 1f5ba3105: workflows and scripts only, no app release"), status "done". Local `card_check.card_problems` on the card: []. CI run 49989100855 on main 6e853613e: step "No Gaps card check" success.

## IOS_TRIAL map

| Trial name | Flow files |
|---|---|
| ios-first-screens | ios-first-screens.yaml |
| ios-full-workout | ios-full-workout.yaml |
| ios-save-to-gallery | ios-save-to-gallery.yaml |
| ios-rest-alert | ios-rest-alert.yaml, ios-rest-alert-open.yaml, ios-rest-alert-closed.yaml, ios-rest-alert-denied.yaml |
| ios-store-shots | ios-store-a1.yaml, ios-store-a2.yaml, ios-store-b.yaml, ios-store-c.yaml, ios-store-c2.yaml, ios-store-d1.yaml, ios-store-d2.yaml, ios-store-d3.yaml |
| ios-gate-qr | ios-gate-qr.yaml, ios-r1060-door-light.yaml |
| ios-share-r858 | ios-share-r858-a.yaml, ios-share-r858-b.yaml, ios-share-r858-life.yaml, ios-share-r858-life-lock.yaml, ios-share-r858-life-swipe.yaml |
| ios-r783-cards | ios-r783-cards.yaml |
| ios-r862-help | ios-r862-help.yaml, ios-r862-life.yaml, ios-r862-life-turn.yaml |
| ios-r878-camera | ios-r878-camera.yaml, ios-r878-camera-b.yaml |
| ios-r899-plus | plus-monthly.yaml, plus-yearly.yaml, plus-lifetime.yaml, plus-restore.yaml, plus-life.yaml |
| ios-r917 | ios-r917-join.yaml |
| ios-r942 | ios-r942-backup.yaml |
| ios-r951 | ios-r951-active.yaml |
| ios-r791 | ios-r791-ranges.yaml |
| ios-r985 | ios-r985-whole-words.yaml |
| ios-r950 | ios-r950-not-on-list.yaml |
| ios-r1014 | ios-r1014-declined.yaml |
| ios-r1023 | ios-r1023-join.yaml |
| ios-r998 | ios-r998-returning.yaml |
| ios-r866 | ios-r866-new-person.yaml, ios-r866-verify.yaml |

Not mapped on purpose: `ios-r908-terms.yaml` (no ios.yml step runs it today) and every `ios-sub-*.yaml` (sub-flows: their callers are mapped).

## Code for task 1.2

```python
    # R-1060 (ios.yml refuses it otherwise): ios-r862-help after ios-gate-qr needs ios-share-r858's clean install.
    if "ios-r862-help" in want and "ios-gate-qr" in want:
        want.add("ios-share-r858")
```

## Code for task 2.7

In `scripts/ci/nightly.py`:

```python
    going = pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.JOURNEY_WORKFLOW}/runs?per_page=30").get("workflow_runs", [])
    # R-1067: a journeys run going on any branch (a land branch's) counts too: two at once collide on the live server.
    runs = runs + [r for r in going if r.get("status") != "completed" and r not in runs]
```

In `scripts/ci/test_nightly.py`, class `NeverCancelNeverRepeat`:

```python
    def test_nightly_sees_a_land_branch_journeys_run(self):
        land_run = {"id": 9, "path": ".github/workflows/qa-journeys.yml", "status": "in_progress", "head_sha": "b" * 40,
                    "display_title": "Cross-role journeys (owner phone, api 34) [land 0123456789ab]"}
        go, why = n.journeys_decision([land_run], "a" * 40)
        self.assertFalse(go)
        self.assertIn("still running", why)
        src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "nightly.py"), encoding="utf-8").read()
        self.assertIn("R-1067: a journeys run going on any branch", src)
```

## Code for task 1.3

```python
        if path.startswith(".maestro/ios/") and path.endswith(".yaml"):
            # R-1067: the iPhone Plus flows live in .maestro/ios; a changed one reaches itself and every flow there
            # that names it (its callers).
            name = path.rsplit("/", 1)[-1]
            if (MAESTRO_IOS / name).is_file():
                add(name, "changed itself")
            for q in sorted(MAESTRO_IOS.glob("*.yaml")):
                if q.name != name and name in q.read_text(encoding="utf-8", errors="replace"):
                    add(q.name, f"runs the changed sub-flow {name}")
            seen_files.append(path)
            continue
```

## Code for task 1.4

```python
    if "--json" in args:  # R-1067: the landing robot's plan for a land branch
        print(json.dumps({"parts": rep["parts"], "broad": rep["broad"], "ios": rep["ios"],
                          "journeys": sorted(journeys_reached(rep["files"], rep["flows"]))}))
        return 0
```

## Tests for task 1.5

Class `PhonesBeforeLanding` in `scripts/ci/test_flows_gate.py`; `ROOT = Path(F.ROOT)`; each test name and what it asserts:
| # | Test | What it asserts |
|---|---|---|
| 1 | `test_every_ios_trial_name_is_mapped` | the names in `.github/workflows/ios.yml` between the line containing `groups = [` and the next line whose `.strip()` is `]` (regex `"(ios-[a-z0-9-]+)"`) equal the keys of `F.IOS_TRIAL` as sets. |
| 2 | `test_every_mapped_file_exists` | every file in `F.IOS_TRIAL` values exists in `apps/mobile/qa/` or `.maestro/ios/`. |
| 3 | `test_every_ios_flow_file_is_mapped` | every `apps/mobile/qa/ios-*.yaml` whose name does not start with `ios-sub-` and is not `ios-r908-terms.yaml` is in some `F.IOS_TRIAL` value. |
| 4 | `test_a_plus_flow_change_reaches_the_plus_trial` | `rep = F.report("", "HEAD", files=[".maestro/ios/plus-monthly.yaml"])`: `rep["ios"]` contains `ios-r899-plus`, and `plus-monthly.yaml` is not a key of `rep["flows"]`. |
| 5 | `test_json_prints_the_plan` | `subprocess.run([sys.executable, "scripts/ci/flows_to_check.py", "--json", "--files", "apps/mobile/qa/ios-gate-qr.yaml"], cwd=ROOT, capture_output=True, text=True)` exits 0; its last stdout line parses as JSON with exactly the keys `parts`, `broad`, `ios`, `journeys`, and `ios` contains `ios-gate-qr`. |
| 6 | `test_flows_root_moves_the_root` | with a `tempfile.TemporaryDirectory()` d, `subprocess.run([sys.executable, "-c", "import flow_scroll_lint as L; print(L.ROOT)"], cwd=ROOT / "scripts" / "ci", env={**os.environ, "FLOWS_ROOT": d}, capture_output=True, text=True).stdout.strip()` equals `str(Path(d).resolve())`; without FLOWS_ROOT it equals `str(ROOT.resolve())`. |
| 7 | `test_run_names_end_with_the_land_key` | the text of `.github/workflows/qa-device.yml`, `ios.yml` and `qa-journeys.yml` each contains `format(' [land {0}]', inputs.key)` and a line that is `      key:` (qa-journeys: indented under `inputs:`). |
| 8 | `test_land_yml_starts_on_pushes_and_phone_runs` | `.github/workflows/land.yml` contains `branches: ['land/**']`, `"Device QA (Android emulator)"`, `"iPhone build (simulator)"`, `"Cross-role journeys (phone + admin app + server)"` and `timeout-minutes: 30`. |
| 9 | `test_qa_autostart_skips_the_preflight_the_robot_ran` | `.github/workflows/qa-autostart.yml` contains `steps.plan.outputs.mode == 'preflight' && inputs.live != 'true'` and `- name: Pre-flight ran before landing`. |
| 10 | `test_release_check_reads_land_run_names` | `import phone_gate`; `phone_gate.IOS_TRIAL_TITLE.match("iPhone trial only=ios-gate-qr,ios-r783-cards [land 0123456789ab]").group(1) == "ios-gate-qr,ios-r783-cards"`; `phone_gate.IOS_TRIAL_TITLE.match("iPhone trial only=ios-gate-qr").group(1) == "ios-gate-qr"`; `phone_gate.IOS_TRIAL_TITLE.match("iPhone trial only=ios-gate-qr, ios-r783-cards").group(1) == "ios-gate-qr, ios-r783-cards"`; `phone_gate.partial_parts("Device QA (partial a,c, api 34, profile owner) [land 0123456789ab]") == {"a", "c"}`; `phone_gate.partial_kind(...)` of that title is `"owner"`; `phone_gate.run_kind("Device QA (owner phone, api 34) [land 0123456789ab]") == "owner"`. |
| 11 | `test_r862_with_gate_qr_brings_share_r858` | `F.ios_list({"ios-gate-qr.yaml": ["x"], "ios-r862-help.yaml": ["x"]})` contains `ios-share-r858`; `F.ios_list({"ios-r862-help.yaml": ["x"]})` does not. |
## Tests for task 3.4

Class `PhonesBeforeLanding` in `scripts/ci/test_land.py`; K = "0123456789ab"; each test name and what it asserts:
| # | Test | What it asserts |
|---|---|---|
| 1 | `test_a_branch_without_app_files_needs_no_phones` | `land.needs_phones("land/x", ["scripts/ci/land.py", "docs/LANDING.md"])` is False; with `["apps/mobile/src/app/settings/about.tsx"]` True; with `[".maestro/ios/plus-monthly.yaml"]` True. |
| 2 | `test_a_release_branch_needs_no_phones` | `land.needs_phones("land/release-0.86.0", ["apps/mobile/src/app/settings/about.tsx"])` is False. |
| 3 | `test_partial_items_on_both_phones` | `land.phone_items({"parts": ["a", "c"], "broad": [], "ios": [], "journeys": []}, K)` gives 2 items with titles `Device QA (partial a,c, api 34, profile default) [land 0123456789ab]` and `Device QA (partial a,c, api 34, profile owner) [land 0123456789ab]` and inputs `{"only": "a,c", "api": "34", "profile": ..., "key": K}`. |
| 4 | `test_broad_or_many_parts_make_whole_runs` | with `broad` = ["x"] (and again with 13 parts) the 2 Android titles are `Device QA (Android emulator) [land 0123456789ab]` and `Device QA (owner phone, api 34) [land 0123456789ab]` and no input `only`. |
| 5 | `test_iphone_items_alone_and_no_store_pictures` | `{"parts": [], "broad": [], "ios": ["ios-gate-qr", "ios-r950", "ios-store-shots"], "journeys": []}` gives exactly the titles `iPhone trial only=ios-gate-qr [land 0123456789ab]` and `iPhone trial only=ios-r950 [land 0123456789ab]`. |
| 6 | `test_journeys_item` | `{"journeys": ["J4"]}` gives one item with workflow `qa-journeys.yml`, inputs `{"key": K}` and title `Cross-role journeys (owner phone, api 34) [land 0123456789ab]`. |
| 7 | `test_item_results` | for an item with title T, `item_result` gives `pass` for a run `{"display_title": T, "status": "completed", "conclusion": "success"}`; `wait` for `status` "in_progress"; `fail` for conclusion "failure"; `retry` for one "cancelled"; `fail` for two "cancelled"; `missing` for no run; `missing` when the only run's title has another key. |
| 8 | `test_phones_verdict` | `{"a": ("pass", r), "b": ("wait", r)}` -> `wait`; any `fail` -> `fail`; all `pass` -> `pass`; `{}` -> `pass`; `missing` and `retry` count as `wait`. |
| 9 | `test_gate_phones` | `gate_phones("land", "wait") == "phones_wait"`; `("rebase_land", "wait") -> "phones_wait"`; `("rebase", "wait") -> "rebase"`; `("land", "fail") -> "phones_red"`; `("rebase", "fail") -> "phones_red"`; `("land", "pass") -> "land"`; `("red", "wait") -> "red"`; `("land", "none") -> "land"`. |
| 10 | `test_stale_runs` | a running run titled `... [land fedcba987654]` is stale for key K; the same run completed is not; a running run titled `... [land 0123456789ab]` is not; a running run with no `[land` ending is not. |
| 11 | `test_a_clean_rebase_keeps_the_change_key` | in a `tempfile.TemporaryDirectory()` repo (`git init -q -b main`, user name and email set): commit `a.txt` "1\n2\n3\n" (base); branch `land/x` changes line 3 to "three" (head1); main commits a new file `b.txt` (main2); rebase `land/x` onto main (head2). `land.change_key(base, head1, cwd=d) == land.change_key(main2, head2, cwd=d)`, it has 12 characters, and a further commit on `land/x` that changes line 1 gives another key; `land.change_key(head1, head1, cwd=d)` is None. Second repo, same steps with a.txt of 7 lines "1\n2\n3\n4\n5\n6\n7\n": the branch changes line 5, main changes line 2 (3 lines away), and a later branch commit adds only `docs/notes.md`: the key is the same before the rebase, after it, and after the docs commit. |
| 12 | `test_state_waits_for_phones_before_landing` | patch with `unittest.mock.patch.object(land, name, ...)`: `git` = `def fake_git(*a, **k)` that returns "1700000000" when `a` contains "--format=%ct" and "" otherwise (it must take `**k`: `state()` passes `check=False`); `git_ok` returning True; `ci_runs` returning `[{"status": "completed", "conclusion": "success", "event": "push"}]`; `log_at` returning `[]`; `owed_hold` returning None; `phones_state` returning `{"key": K, "items": [item], "results": {"android-default": ("wait", None)}, "verdict": "wait", "stale": []}` (item = the first item of test 3). Then `land.state("land/x", "h" * 40, "m" * 40, False, 1700000600)["action"] == "phones_wait"`; with `"verdict": "fail"` it is `"phones_red"`. |
| 13 | `test_state_without_phone_files_lands_as_before` | the same patches with `phones_state` returning `{"key": None, "items": [], "results": {}, "verdict": "pass", "stale": []}` give action `"land"`; and with `ci_runs` returning `[]` and `now` = 1700000300 (no CI run, the head 300 seconds old) `phones_state` is not called (assert the mock was not called) and the action is `"wait"`. |
| 14 | `test_sweep_starts_missing_items_and_names_phones_red` | patch `git` (returns "m" * 40 when its arguments contain "rev-parse", "" otherwise), `git_ok` (returns False), `branches` (returns `[("land/x", "h" * 40)]`), `write_summary` (does nothing), `api` (returns `{"workflow_runs": []}`), `dispatch` (a Mock) and `state` (returns st). With st = `{"branch": "land/x", "head": "h" * 40, "verdict": "pass", "action": "phones_wait", "age": 10, "retries": 0, "red_run": None, "hold": None, "phones": {"key": K, "items": [item], "results": {"android-default": ("missing", None)}, "verdict": "wait", "stale": []}}`, `land.sweep()` calls `dispatch` exactly once with `("qa-device.yml", "land/x", item["inputs"])`; with `land.sweep(dry=True)` it is not called; with st action `"phones_red"` and results `{"android-default": ("fail", {"id": 7, "html_url": "u", "conclusion": "failure"})}` the returned lines contain `**land/x: PHONES RED**` and `run 7`, and `dispatch` is not called. |
| 15 | `test_fixes_red_and_phones_skip_pass_the_gate` | patch `git` with `def fake_git(*a, **k)` returning "m" * 40 for "merge-base", "apps/mobile/src/app/settings/about.tsx" for "--name-only", and the tip text for "--format=%B"; patch `phone_plan` with a Mock. Tip "Phones-skip: needs the new server function": `land.phones_state("land/x", "h" * 40, "m" * 40)` has verdict "pass", `skip` "needs the new server function", no items, and `phone_plan` was not called; tip "Fixes red: #12" gives verdict "pass" and a `skip`; tip "Phones-skip: x" (under 3 characters) gives no `skip`. |
| 16 | `test_a_red_canary_is_red_not_a_cancel` | for an item with title T and one run `{"id": 9, "display_title": T, "status": "completed", "conclusion": "cancelled"}`: `item_result(item, runs)` is ("retry", run) and `item_result(item, runs, {9})` is ("fail", run). |
| 17 | `test_a_pass_on_a_rerun_is_logged_flaky` | `land.phone_line({"key": K, "items": [item], "results": {item["id"]: ("pass", {"id": 3, "run_attempt": 2})}})` contains "FLAKY"; with `run_attempt` 1 it does not. |
## Docstring for task 3.3

```
  phone tests (R-1067)                 -> a branch whose own diff touches apps/mobile/src, apps/dashboard/src,
                                         apps/mobile/qa or .maestro/ios: flows_to_check.py --json (from main, on the
                                         branch's files) names its Android parts (both phones; a whole run when broad
                                         or over 12 parts), iPhone trials and journeys; the robot starts them on the
                                         branch with the change key in the run name, cancels runs of an older push,
                                         and lands only when every one passed (a red one: PHONES RED, branch kept;
                                         cancelled twice: red). Never for land/release-* (the release round follows);
                                         a tip with "Fixes red:" or "Phones-skip: <reason>" passes, logged.
```

## Section for task 4.1

```
A land/ branch that changes app screens (apps/mobile/src, apps/dashboard/src) or phone tests (apps/mobile/qa,
.maestro/ios) lands only after the phone tests it touches pass on the branch:

- Android: the parts flows_to_check.py names, on both phones (default and owner), API 34. A change that reaches most
  screens, or more than 12 parts, runs the whole round on both phones.
- iPhone: the trials flows_to_check.py names (ios-r950 and ios-r1014 alone; never ios-store-shots).
- Journeys: when the change reaches one (one journeys run at a time on the whole repo).

The robot starts them at once, at the same time as the build check, with the branch's change key in each run's name
("[land <key>]"). A clean rebase keeps the key and the results. A new push changes the key: the robot cancels the old
runs and starts new ones. What you do:

- PHONES RED in the robot log: open the named run. An app bug: fix the app. A wrong test: fix the test in the same
  branch. Then push; the robot runs the tests again.
- A runner fault with no file change (no Mac, a lost emulator): `gh run rerun <id> --failed`; the robot reads the new
  result.
- Waiting: the robot log names each item and its run.
- A change the phone tests cannot pass before it deploys (a new server function the journeys or gym flows call): put a
  line `Phones-skip: <the reason>` in the branch's newest commit message; the robot lands it without phone runs and
  writes the reason in its log. A `Fixes red:` line does the same for a fix of a red main.
- Do not start iPhone trials by hand on a land/ branch: ios.yml cancels an older trial with the same names on the
  same branch, so a hand trial and the robot's trial cancel each other.

Release branches (land/release-*) and branches without app or phone-test files land as before.
```

## Open from build

- 17 Dec 2026, tasks 6.4 and 6.5 (three questions; the card stays "active"; Answer: below):
  1. verify.md (a65346df5) gives FAIL to the scenario "Journeys busy": the code is in `start_phones` (`journeys_busy()`,
     `budget["journeys"]`), but no test and no real run proves it. Should a test be planned (journeys already busy; two
     branches in one robot run), and does the card wait for it?
  2. Task 6.5 says status "done" with G7 open, but `scripts/ci/card_check.py` refuses a standard-lane card marked
     "done" while G7_delivered is not done with evidence (LANE_DONE["standard"] holds G7). Which one: status "waiting"
     until G7, or G7 done with "live on main" evidence (no app release: workflows and scripts only)?
  3. verify.md also says the spec promises that a phone run's end starts the robot, and the real runs show it does not
     (review finding C1, logged in tasks 6.3 and docs/TIME-LOST/other-time-lost.md). Change the spec words, or plan
     the token fix?
  Answer: (planning chat 934d14cf, 17 Dec 2026 ~10:00 IST)
  1. Yes, a test, and the card waits for it: task 6.4b adds class JourneysBusy (3 tests: a running journeys run makes the
     branch wait; two branches in one robot run start the journeys once; a later robot run starts them). The code is
     in design.md "Code for the builder (test_land.py, task 6.4b)", proved on main 970d2d0f5 (3 OK; 2 fail with the
     busy check removed). Then verify.md gets the scenario as PASS (task 6.4c).
  2. G7 done with "live on main" evidence: this change is workflows and scripts only, so it is delivered the moment the
     robot lands it; no app release. Status "done".
  3. Change the spec words (done in specs/test-trust/spec.md): the timer or the next push starts the robot after a phone
     run ends. The faster start (a last step in the phone workflows that starts land.yml by workflow_dispatch, which
     GitHub allows from the robot's own key) is planned in its own change, not here.
- 17 Dec 2026, task 6.2 (SERIOUS: the robot crashes; Answer: below): land/phones-proof (commit 01b9dcc9a on main b1bb10472) was
  pushed. The land.yml run the push started (run 49934042187, event push, main's new land.py) worked out the plan, then
  `start_phones` -> `dispatch("qa-device.yml", "land/phones-proof", {"only": "p1", "api": "34", "profile": "default",
  "key": <key>})` got `HTTP Error 422: Unprocessable Entity` from GitHub, and the whole robot run failed. Two open
  questions for the plan:
  1. Why GitHub refuses the start. Unknown: `api()` does not print GitHub's answer, and I could not repeat the call by
     hand (the R-927 phone-run guard hook allows qa-device.yml starts only through qa_dispatch.py; I did not get round
     it). The qa-device.yml inputs on the branch were only, extra, api (choice), profile (choice), env and key; the
     values sent fit them. A dispatch of ci.yml by the same robot works.
  2. The crash: an error in `start_phones` is not caught per branch (only `state()` errors and `LandError` are), so one
     branch whose phone start fails stops the robot for EVERY land/ branch, on every run, while that branch exists.
  What I did: cancelled its CI run 49934042106 and deleted the branch land/phones-proof from GitHub, so the robot runs
  again for everyone (the commit stays in my local worktree). 6.2 to 6.5 are not done; main is unchanged by the proof.
  Also seen (no change needed for this plan): each plan push that changed openspec/config.yaml or other files ci_scope
  does not count as paperwork made the robot rebase this branch and run CI again (5 extra CI runs, about 3 hours).
  Answer: (planning chat 934d14cf, 17 Dec 2026 ~05:15 IST)
  1. The crash was not on land/phones-proof. Both crashed robot runs (49934042187, 49934649778) crashed right after
     "land/r914-board: RED", on the next-oldest branch (the robot works oldest first). 14 of the 15 waiting land/
     branches were cut before b1bb10472: their own qa-device.yml has no `key` input, and GitHub refuses (422) an input
     the branch's workflow file does not have. So every robot run crashes, and deleting land/phones-proof did not help.
     Task 6.1a makes the robot print GitHub's reason and go on; 6.1b puts it on main through the emergency door
     (the robot cannot land it while it crashes); 6.1c redoes 6.2 on a branch cut from the new main.
  2. SERIOUS, fixed by tasks 6.1a and 6.1b: `start_phones_safely` catches any error per branch (a refused start or a
     refused cancel), prints an ::error:: line and a bold summary line, and the robot goes on with the other branches.
     That branch waits (its runs are missing) and the next robot run tries again; after 24 h it is on the stuck list. The R-927 phone-run guard stays as it is.
  3. The extra CI runs from plan pushes: logged in docs/TIME-LOST/other-time-lost.md; the lasting fix (openspec/ counts
     as paperwork for the robot) is its own planned change. No change to this plan.
