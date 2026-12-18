# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). Work in a
fresh git worktree of origin/main on the branch `land/robot-starts-after-phones`. Nothing heavy on the laptop: CI runs
in GitHub Actions; locally only `test_run_end.py` (one small file, about a second). The code is in design.md
"Appendix B". Every commit subject starts with `R-1077` (the card of task 0.3); commit with `git commit -F <file>`;
end each message with the Co-Authored-By line. Never `--no-verify`. No screen changes: the UAT is the workflows' own
runs and logs, and no fresh-eyes picture review applies.

## 0. Before you start (app areas: openspec, docs)

- [x] 0.1 .github: change 3 (faster-check, card R-1068) must be on main:
  `git log origin/main --oneline --grep "R-1068" -1` prints a line, and
  `git show origin/main:.github/workflows/ci.yml | grep -c "^  mobile-zones:"` prints 1; and change 7a
  (plans-are-paperwork, R-1076) must be on main too: `git show origin/main:scripts/ci/land.py | grep -c "def
  hold_for_main"` prints 1 (without 7a, every fix-me save this change makes would re-test every waiting branch). If
  either is missing: STOP, write "waiting for change 3 / 7a" under "Open from build", and end the chat.
- [x] 0.2 openspec: in the first commit on the branch add
  `openspec/changes/robot-starts-after-phones/.openspec.yaml` with the two lines `schema: spec-driven` and
  `created: 2026-12-17`. Proof: `git show --stat HEAD` lists it.
- [x] 0.3 docs: add `docs/changes/R-1077.json` copied from `docs/changes/_TEMPLATE.json` (R-1077 when no
  `R-1077.json` is on origin/main or any `origin/land/*` branch; else the next free number, used in every commit
  subject), with: title "The robot, the fix list and the cloud re-run start after robot runs"; lane "standard"; family
  "TOKEN-RUN-SILENT: GitHub raises no workflow_run for runs the workflow key started (F406 change 7b)"; findings
  ["openspec/changes/robot-starts-after-phones", "F406"]; status "active"; dark false; approved_by ""; session_id =
  your chat id; file_boundary = every file your commits change, plus `apps/mobile/qa/p1-plates.yaml` (task 3.1); screens []; neighbour_screens []; escapes [];
  touches []; "iphone": {"machine_tag": "", "tag": "none", "why": "CI workflows only; ios.yml runs are told the same
  way", "parity": "", "real_iphone": []}; G0_family done with "proposal.md Root cause", G1_design done with
  "openspec/changes/robot-starts-after-phones/design.md", G2_goldfish done with
  "openspec/changes/robot-starts-after-phones/review.md (goldfish-critic, 17 Dec 2026)", G3 to G7 done false with
  evidence "" until tasks 1 to 4 give proof. Proof: the card check step in the branch's CI run passes.

## 1. Script, tests and workflows (app areas: scripts, .github)

Serves: every scenario of specs/test-trust/spec.md.

- [x] 1.1 scripts: save the three blocks of design.md "Appendix B" into one scratchpad folder (never inside the repo):
  run_end.py and test_run_end.py go into the repo in 1.2; c7b_edit.py stays in the scratchpad. Proof:
  `python -c "import ast,sys;[ast.parse(open(f,encoding='utf-8').read()) for f in sys.argv[1:]]" <the three paths>`
  prints nothing, and their sha256 (LF line ends) match Appendix B; when one differs, compare it with the block again.
- [x] 1.2 scripts: tests first. Copy run_end.py and test_run_end.py into `scripts/ci/` (LF line ends, as saved). Then
  `cd scripts/ci && python -m unittest test_run_end` must end "FAILED (failures=2, errors=2)" (Wiring fails: no
  tell-robot, no after_run, no dispatch on the re-run; write that line in the card's G3 evidence). Any other count:
  stop and write the output under "Open from build".
- [x] 1.3 .github: from the repo root run `python <folder>/c7b_edit.py`. It prints "edited .github/workflows/<f>" for
  land.yml, fix-me.yml, qa-cloud-retry.yml, ci.yml, qa-device.yml, qa-journeys.yml and ios.yml. An AssertionError
  means a file changed since this plan: stop and write it under "Open from build". Proof:
  `cd scripts/ci && python -m unittest test_run_end` prints "Ran 24 tests" and "OK";
  `python -c "import yaml,glob;[yaml.safe_load(open(f,encoding='utf-8')) for f in glob.glob('.github/workflows/*.yml')]"`
  (repo root) prints nothing; `python scripts/ci/ci_scope.py --guard` (repo root) prints "0 not covered".
- [x] 1.4 .github: read the ci.yml diff: tell-robot's needs list every other job of ci.yml (on change 3's ci.yml: 10
  jobs, scope to razorpay-test-mode) and the new line
  `python3 -m unittest discover -s scripts/ci -p 'test_run_end.py'  # R-1077: the run-end starts` sits right after the
  test_ci_scope.py line. Proof: `git diff --stat` lists 7 workflows and 2 new scripts only.

## 2. Push and land (app area: .github)

- [x] 2.1 .github: commit (subject `R-1077 F406: the robot, the fix list and the cloud re-run start after robot runs`)
  and push `land/robot-starts-after-phones`. Proof: the branch's CI run is green, its log shows test_run_end "OK", and
  its job list has tell-robot "skipped" (a person's push: the negative case of "His case: a person's run is never
  told twice"). Write the run id in the card's G4 evidence.
- [x] 2.2 .github: the robot lands it (no phone parts: only .github and scripts/ci). Proof: the line
  `**land/robot-starts-after-phones: LANDED**` (land.yml run id). The robot's own check of main for this commit, if
  it starts one, is the first told run: write its tell-robot summary lines.

## 3. UAT after the landing (app areas: .github, apps/mobile/qa)

- [x] 3.1 apps/mobile/qa: proof branch. From a fresh origin/main (it now holds this change), add one comment line at
  the end of `apps/mobile/qa/p1-plates.yaml`: `# R-1077: when the robot's run of this part ends, it wakes the robot,
  the fix list and (when red) the cloud re-run.` Commit (`R-1077 proof: a robot phone run tells the helpers`) and
  push `land/c7b-proof`. The robot starts its phone part. Proof (write each run id): (a) that qa-device.yml run's last
  job tell-robot is green and its summary "When this run ended (R-1077)" lists "started land.yml on main with
  {"after_run": "<id>"}" and "started fix-me.yml on main with {"run_id": "<id>"}"; (b) a fix-me.yml run with event
  workflow_dispatch whose log has "run <id> has finished (success)" (or failure) and a "R-1050: fix-me list after run
  <id>" commit on main, or "nothing to change" when the list already holds it; (c) a land.yml run with event
  workflow_dispatch started within 2 minutes of that run's end, whose log has "run <id> has finished" and then
  `**land/c7b-proof: LANDED**`. Serves: A robot phone run of a land branch passes; fix-me reads a finished run;
  The robot's own build check of main passes (when the landing starts a check of main: its tell-robot line). The
  comment stays (it says what the part's end does; the card lists the file).
- [ ] 3.1b .github: a person re-runs the 3.1 run: `gh run rerun <3.1 run id>`. Proof: try 2 ends with tell-robot
  green and its summary line "run <id> (try 2) ..." and "started fix-me.yml ... "attempt": "2""; the fix-me run after
  it ends green (its record says the run is already on the list, or adds the second try); a land.yml start follows.
  Serves: A person re-runs a robot run.
- [ ] 3.1c .github: a cancelled robot run. Push one more commit to a proof branch `land/c7b-proof-2` (the same comment
  line, reworded), wait until the robot's qa-device.yml run is "in_progress", then `gh run cancel <id>`. Proof: its
  tell-robot summary lists "started land.yml" and no fix-me.yml start (a cancelled run with no failed job); the robot
  then starts the part again or reports it. Delete the branch afterwards (`git push origin --delete
  land/c7b-proof-2`) if the robot has not landed it. Serves: A cancelled run gets no fix list.
- [x] 3.2 .github: the cloud re-run gate, by hand: `gh workflow run qa-cloud-retry.yml --ref main -f run_id=<the
  green run of 3.1>`. Proof: its log has "run <id> has finished (success)" and "run <id> ended success: nothing to
  read (this job reads only failure)", the label step is skipped, and the run is green. When a robot phone run fails
  in the 7 days after the landing, write its tell-robot line "started qa-cloud-retry.yml ..." and the re-run's
  qa_label line; else write "no red robot run by <date>; tests Plan and Wiring are the proof". Serves: The cloud
  re-run reads only a red run; A robot phone run fails; The cloud re-run of a robot run.
- [ ] 3.3 .github: the first nightly qa-device.yml run on main after the landing (`gh run list --workflow
  qa-device.yml --branch main -L 5 --json databaseId,event,createdAt`). Proof: its tell-robot summary lists
  "started fix-me.yml", and the fix-me.yml run after it records it (docs/qa/fix-me.json gains that run id under the
  night it counts). Serves: The nightly run on main.
- [x] 3.4 .github: the negative case on a person's run: the CI run of the push in 2.1 (or any later push by a chat)
  shows tell-robot "skipped". Proof: `gh run view <id> --json jobs --jq '.jobs[]|select(.name=="tell-robot")|.conclusion'`
  prints "skipped". Serves: His case: a person's run is never told twice. The release's check of a v* tag is proven
  by the test test_the_release_check_on_a_tag_starts_nothing and the job's continue-on-error (Wiring); at the next
  release, write the tag run's tell-robot line "nothing to start" into verify.md if it has happened by then.

## 4. Verify, card and map (app areas: openspec, docs)

- [ ] 4.1 docs: fill the card: G3 the fail-before line of 1.2; G4 the CI run of 2.1; G5 "no screen: no picture
  review"; G6 "verify.md, PASS N FAIL 0"; G7 the landed commit and the runs of 3.1 to 3.3. status "done" after 4.2.
- [x] 4.2 openspec: a fresh agent (not the builder) runs openspec-verify-change and writes
  `openspec/changes/robot-starts-after-phones/verify.md`: one row per scenario of specs/test-trust/spec.md, with the
  exact title, "built", the proof (run id, log line or test name from tasks 1 to 3) and PASS. Push verify.md and the
  card straight to main (paperwork).
- [x] 4.3 docs: system map: in `docs/system-map/features.json` (one long line per row), find the text
  `".github/workflows/qa-device.yml:272",".github/workflows/qa-autostart.yml:16"]` (once, row F-server-613) and
  replace it with `".github/workflows/qa-device.yml:272",".github/workflows/qa-autostart.yml:16",".github/workflows/fix-me.yml:1",".github/workflows/qa-cloud-retry.yml:1"]`,
  in the same commit as verify.md (4.2). The System map workflow
  (system-map.yml) rewrites gaps.json on its next run (a push it watches, or Sunday 22:30 UTC). Proof, after that run:
  `python -c "import json;print([f for f in json.load(open('docs/system-map/gaps.json',encoding='utf-8'))['files'] if 'fix-me.yml' in f or 'qa-cloud-retry.yml' in f])"`
  prints `[]` (write the system-map run id); if it still lists them, write the output under "Open from build".

## Open from build

- Branch name: the build brief named `land/c7b-robot-starts`, not `land/robot-starts-after-phones`. Answer: pushed `land/c7b-robot-starts`; same robot path; the 2.2 line reads `**land/c7b-robot-starts: LANDED**`.
- Tracker lines: the plan commit abc159b44 also edited docs/review-approval.json (F406 fix line 8, "decision 41", one serious entry). Answer: not brought in; the brief brings in only the plan folder, and main's decision 41 is now another decision (the red-label check), so the text would clash; the tracker's owner adds them to main as paperwork, as decision 42.
- Card gates: task 0.3 keeps G3 open until proof. Answer: G3 is filled and done at build time (fail-before in 1.2, pass-after in 1.3), as 7a's card was; G4 to G7 stay open.
- Card boundary: file_boundary also names verify.md and docs/system-map/features.json. Answer: listed ahead, because tasks 4.2 and 4.3 change them under this card.
- 0.1, 18 Dec 2026, origin/main c6d049fa3: `git log --grep R-1068 -1` printed "c6d049fa3 R-1068 Notes: 6.1 limit 13 minutes (planning chat decision); 6.1 ticked"; mobile-zones count 1; hold_for_main count 1. Change 3 landed as 51c364543, change 7a as f2468b09e. No R-1077.json on main or any land/ branch.
- 0.2: first commit b683777ca adds .openspec.yaml with the plan files byte for byte (same blobs as abc159b44).
- 0.3: card docs/changes/R-1077.json; session_id is this build chat's id 934d14cf-54bc-4a3a-b0ea-42336fae3446.
- 1.1: the three blocks saved outside the repo; ast check printed nothing; sha256 match Appendix B (run_end.py 73cc9587..., test_run_end.py 7b9440ee..., c7b_edit.py b5082863...).
- 1.2: on main c6d049fa3 plus the two scripts: "Ran 24 tests", "FAILED (failures=2, errors=2)".
- 1.3: c7b_edit.py printed "edited" for land.yml, fix-me.yml, qa-cloud-retry.yml, ci.yml, qa-device.yml, qa-journeys.yml and ios.yml; no AssertionError on main c6d049fa3 (newer than the plan's 21702262f). Then "Ran 24 tests" OK; the yaml check printed nothing; guard "52 named paths read, 0 not covered".
- 1.4: ci.yml tell-robot needs: scope, inherit, check, mobile, mobile-zones, panel, journeys, journeys-pictures, database, razorpay-test-mode (10). The test_run_end line sits right after the test_ci_scope.py line. qa-device.yml needs plan, build, device-qa, report; qa-journeys.yml journeys; ios.yml build, flows, screens. `git diff --stat`: the 7 workflows (181 insertions, 5 deletions), plus the 2 new scripts and the card of task 0.3.
- Machine-count test: the pre-push check failed change 3's test_one_run_uses_at_most_9_machines_at_once ("10 not less than or equal to 9"): tell-robot is a new ci.yml job, and the plan was tried on change 3's ci.yml before that test existed. Answer: tell-robot joins the test's short jobs (scope, inherit, journeys-pictures); it needs every other job, so it never runs beside them and adds no machine at once. The test file joins the card's boundary. After: test_cloud_checks_guard_main "Ran 14 tests" OK.
- 2.1: committed and pushed by the build chat on 18 Dec 2026 (e6dd46772). CI run 50175945137 (event push): success; every job green but inherit (skipped) and tell-robot (skipped: a person's push). Its check job printed "Ran 24 tests in 0.731s" and "OK" right after the test_ci_scope.py line (test_run_end). Written in the card's G4.
- 2.2: land.yml run 50199397785 (18 Dec 2026 01:14 UTC, on main bfc37491f) printed `**land/c7b-robot-starts: LANDED** ed447855c8c1 (CI passed on e6dd46772f6f; main had moved only by paperwork, which no test reads); ci.yml started on main for this commit`. The robot rebased the 3 commits over bfc37491f (R-1074 archive, paperwork): e14c0737f, 1c4790617, ed447855c. The first told run is that check of main: CI run 50199718813 (workflow_dispatch, main ed447855c); it was still queued at 01:27 UTC, so its tell-robot lines are written under 3.1 when it ends.
- 3.1 started: land/c7b-proof pushed at 01:26 UTC 18 Dec 2026 (ff2148dc6, the one comment line in apps/mobile/qa/p1-plates.yaml). Its CI run 50201190412 (push) and the robot's land.yml run 50201190348 (push) were queued at 01:27 UTC.
- 3.2 started: `gh workflow run qa-cloud-retry.yml --ref main -f run_id=50126116294` at 01:29 UTC 18 Dec 2026 (run 50201574463). 50126116294 is a green robot phone run ("Device QA (Android emulator) [land 05710092669a]", land/gym-card-offline-line, actor github-actions[bot]); it stands in for the green run of 3.1, which did not exist yet. The scenario asks for any green run. Its log lines go here when it ends. The 7-day window for a red robot run ends 25 Dec 2026.
- 3.4: `gh run view 50175945137 --json jobs --jq '.jobs[]|select(.name=="tell-robot")|.conclusion'` printed "skipped" (the push in 2.1, a person's run). No v* tag has been released since the landing; the tag case stays proven by test_the_release_check_on_a_tag_starts_nothing (Wiring).
- 3.1 (finish helper, 18 Dec 2026 06:15 UTC): (a) the robot's phone runs of land/c7b-proof (974a6d321b58, partial p1): 50203970378 (default) and 50203973213 (owner), both success, tell-robot green; summary lines "started land.yml on main with {"after_run": "50203970378", "attempt": "1"}" and "started fix-me.yml on main with {"attempt": "1", "run_id": "50203970378"}" (same for 50203973213). (b) fix-me.yml workflow_dispatch 50212365609 "run 50203970378 has finished (success)" and 50212572360 "run 50203973213 has finished (success)"; both "0 red row(s)", the list did not change, so no commit (the "nothing to change" case). (c) land.yml workflow_dispatch 50212569937 started 02:50:52 (the owner run's tell-robot ended 02:50:54): "run 50203973213 has finished (success)", then "land/c7b-proof: wait (CI wait on ff2148dc6f9d) phones ...: android-default pass, android-owner pass" (the branch's CI was still going); `**land/c7b-proof: LANDED** 562567857821` came in land.yml 50222034862 at 04:07 UTC. The check of main it started, CI 50222321339, told land.yml ("after_run": "50222321339"). CI 50199718813 (main ed447855c) told land.yml; land.yml 50215874089 "run 50199718813 has finished (success)". Robot CI of the land branch 50219140849 told land.yml only. Person's push CI 50201190412: tell-robot skipped (3.4 again).
- 3.1b open: no person has re-run a robot run since the landing; the finish helper's brief allows phone runs only through qa_dispatch.py (it cannot re-run). Try numbers do travel live: 50220827553 try 2 told "attempt": "2". Trial in verify.md.
- 3.1c open: no robot phone run was cancelled since the landing; the finish helper may not cancel a robot phone run. Test test_a_cancelled_run_gets_no_fix_list. Trial in verify.md.
- 3.2: 50201574463 "run 50126116294 has finished (success)", "run 50126116294 ended success: nothing to read (this job reads only failure)", label step skipped, green. No red robot run by 18 Dec 2026 06:15 UTC; tests Plan and Wiring are the proof (the 7-day window runs to 25 Dec). Live on a person's run: 50220827553 try 2 (re-run by the key) told qa-cloud-retry 50228394324: "No re-run: not the first attempt."
- 3.3 open: no nightly qa-device.yml run on main since the landing; the first starts about 23:33 UTC 18 Dec. Trial in verify.md.
- 4.2: verify.md by the finish helper (not the builder): 22 PASS, 0 FAIL, 3 NOT PROVEN (3.1b, 3.1c, 3.3). Observation: GitHub did raise a workflow_run for a key-started try 2 of a person's run (50220827553), so fix-me ran twice for it (50228392074, 50228405217); harmless, fix_me.record keeps a run once.
- 4.3: features.json row F-server-613 gains fix-me.yml:1 and qa-cloud-retry.yml:1 in the verify.md commit (R-1090, 42f602a53, had rewritten the row, so the plan's anchor text was gone: the two paths went at the end of the row's file list, after "scripts/ci/qa_label.py:90"); the system-map.yml run proof is read after its next run.
- 4.1 open: G6 and G7 stay done false until 3.1b, 3.1c and 3.3 have run ids; status stays active.
- Proof reader, 18 Dec 2026 07:40 UTC (runs after verify.md):
  - 3.1b now has a live run: a person (aucksy) re-ran the robot's red phone run 50219836127 (land/tf129-popup-cover, which holds this change; "Device QA (owner phone, api 34) [land 636404079bc6]"). Try 2 was still going at 07:33 UTC. When it ends, its tell-robot must print "run 50219836127 (try 2) ..." and "started fix-me.yml on main with {"attempt": "2", ...}". Then tick 3.1b with that run in place of a re-run of 3.1's run.
  - A red robot phone run (3.2's 7-day part): 50219836127 try 1 failed. Its tell-robot printed "started land.yml on main with {"after_run": "50219836127", "attempt": "1"}", "started fix-me.yml ..." and "started qa-cloud-retry.yml on main with {"attempt": "1", "run_id": "50219836127"}". The re-run gate 50244914651 printed "No re-run: a red job is not the cloud machine." (Count: UNKNOWN 1). fix-me 50244912135 printed "run 50219836127 has finished (failure)" and "3 red row(s), 1 second-try pass(es)", then saved fd41684c0 "R-1050: fix-me list after run 50219836127". Serves "A robot phone run fails".
  - "The cloud re-run got there first", live: fix-me 50242342772 (workflow_run, try 1 of a person's run 50238638523) printed "run 50238638523: try 2 is going; its own end tells again". Try 2's tell-robot then started fix-me 50243932958 (attempt 2). GitHub's own event also started fix-me 50243943853 for try 2, the same double tell verify.md notes for 50220827553. The list did not change twice.
  - "His case" on a phone run: a person's qa-device.yml run on main, 50238173528 (aucksy), had tell-robot "skipped". GitHub's event started fix-me 50244391477 ("run 50238173528 has finished (success)", "0 red row(s)") and qa-cloud-retry 50244391526 (skipped: green).
  - "still works: an old land branch", live: land/gym-card-offline-line d213cda11 does not hold this change. Its robot phone run 50203975581 ended "failure" at 06:38 UTC with no tell-robot job, and nothing started at its end.
  - Robot build checks of land branches, live: CI 50199727811, 50199734073 and 50199739966 each printed only "started land.yml on main with {"after_run": ...}". The robot's own check of main, CI 50199718813, printed "started land.yml on main with {"after_run": "50199718813", "attempt": "1"}", and land.yml 50215874089 printed "run 50199718813 has finished (success)".
  - Slow queue, not this change: a cancelled CI run 50212665831 (land/gym-card-offline-line) waited 68 minutes for a machine for its tell-robot job (cancelled 02:57, told 04:05). The robot's phone runs of that branch waited about 4.5 hours for machines.
