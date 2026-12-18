# Tasks: tf129-popup-cover

Area: apps/mobile (apps/mobile/qa phone-test flows only) and docs/ (fault log, time-lost table).

- [x] 1.1 apps/mobile/qa/sub-settings-open.yaml: right before `- tapOn: "Settings"`, add the swipe of design D1 (start "50%, 12%", end "50%, 2%", duration 400) with a TF-129 comment. Proof: the file parses (yaml.safe_load_all).
- [x] 1.2 apps/mobile/qa/checkin-f1.yaml: before the first runFlow, add design D2's wait and "Stay at" branch, with `# in-view:` above the "Leave .+\?" wait (a dialog). Proof: the file parses.
- [x] 1.25 apps/mobile/qa/run-device-qa.sh: pass `-e CODE="$ci_code"` to every INV-f maestro step, and open and close the notification shade (cmd statusbar expand-notifications, sleep 2, collapse) right before the INV-f loop. Proof: `bash -n` passes.
- [x] 1.3 Lints, run once each on the laptop (seconds): flow_scroll_lint.py, flow_direction_lint.py, flow_fault_lint.py, alarm_wait_lint.py, stale_flow_words.py, tap_lint.py --base origin/main --head HEAD. Proof: each exits 0.
- [x] 1.4 Commit 1.1 to 1.2 as "R-1089 TF-129: phone tests get past the gym message pop-up and a gym left over from an earlier part".
- [x] 2.1 docs/qa/test-faults.jsonl: add the TF-129 row (next free id across origin/main and every origin/land/* branch: TF-123 to TF-128 are taken), runs [50184139090], verdict WRONG_TEST, cause flow-timing, fix and lock = the 1.4 commit. docs/TIME-LOST/time-lost-to-faulty-tests.md: the TF-129 row in "Every faulty-test case". Proof: `python scripts/ci/test_faults.py check` (or the module's own check) passes.
- [x] 3.1 Push land/tf129-popup-cover; the landing robot runs the phone flows that check the changed flows and lands it. Proof: the robot's LANDED line and the phone run ids. DONE 18 Dec 2026: robot run 50289590170 "land/tf129-popup-cover: LANDED 61a06e9e4114 (CI passed on 1ea6f24421a8)"; main commits 1a9a74403 (fix) and f2fce7294 (logs). Phone runs: android-default 50219834176 pass; android-owner 50219836127 pass on re-run attempt 2 (attempt 1 red only on the crash scan: the profile photo app error, TF-138, tracker row F443).
- [ ] 3.2 The next whole round runs INV-e and INV-f1 to INV-f3 green, or a red there is labelled with evidence. Proof: the run id and the PART lines.

## Build notes

- 1.1, 1.2: both flows parse (yaml.safe_load_all), after the critic fixes.
- 1.25: `bash -n apps/mobile/qa/run-device-qa.sh` passes.
- 1.3: flow_direction_lint, flow_fault_lint, alarm_wait_lint, stale_flow_words, tap_lint exit 0; flow_scroll_lint "23 bare checks, none above the baseline".
- 1.4: commit 8e43db613 (subject names card R-1089).
- 2.1: TF-129 (TF-123 to TF-128 taken on origin/main and every origin/land/* branch, checked 18 Dec 2026); fix and lock 8e43db613; `python scripts/ci/test_faults.py check` printed `ok`.
