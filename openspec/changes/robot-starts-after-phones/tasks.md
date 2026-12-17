# Tasks

Build at medium effort in a fresh chat that reads only this folder (hard rule plan-hard-build-medium). Work in a
fresh git worktree of origin/main on the branch `land/robot-starts-after-phones`. Nothing heavy on the laptop: CI runs
in GitHub Actions; locally only `test_run_end.py` (one small file, about a second). The code is in design.md
"Appendix B". Every commit subject starts with `R-1077` (the card of task 0.3); commit with `git commit -F <file>`;
end each message with the Co-Authored-By line. Never `--no-verify`. No screen changes: the UAT is the workflows' own
runs and logs, and no fresh-eyes picture review applies.

## 0. Before you start (app areas: openspec, docs)

- [ ] 0.1 .github: change 3 (faster-check, card R-1068) must be on main:
  `git log origin/main --oneline --grep "R-1068" -1` prints a line, and
  `git show origin/main:.github/workflows/ci.yml | grep -c "^  mobile-zones:"` prints 1; and change 7a
  (plans-are-paperwork, R-1076) must be on main too: `git show origin/main:scripts/ci/land.py | grep -c "def
  hold_for_main"` prints 1 (without 7a, every fix-me save this change makes would re-test every waiting branch). If
  either is missing: STOP, write "waiting for change 3 / 7a" under "Open from build", and end the chat.
- [ ] 0.2 openspec: in the first commit on the branch add
  `openspec/changes/robot-starts-after-phones/.openspec.yaml` with the two lines `schema: spec-driven` and
  `created: 2026-12-17`. Proof: `git show --stat HEAD` lists it.
- [ ] 0.3 docs: add `docs/changes/R-1077.json` copied from `docs/changes/_TEMPLATE.json` (R-1077 when no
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

- [ ] 1.1 scripts: save the three blocks of design.md "Appendix B" into one scratchpad folder (never inside the repo):
  run_end.py and test_run_end.py go into the repo in 1.2; c7b_edit.py stays in the scratchpad. Proof:
  `python -c "import ast,sys;[ast.parse(open(f,encoding='utf-8').read()) for f in sys.argv[1:]]" <the three paths>`
  prints nothing, and their sha256 (LF line ends) match Appendix B; when one differs, compare it with the block again.
- [ ] 1.2 scripts: tests first. Copy run_end.py and test_run_end.py into `scripts/ci/` (LF line ends, as saved). Then
  `cd scripts/ci && python -m unittest test_run_end` must end "FAILED (failures=2, errors=2)" (Wiring fails: no
  tell-robot, no after_run, no dispatch on the re-run; write that line in the card's G3 evidence). Any other count:
  stop and write the output under "Open from build".
- [ ] 1.3 .github: from the repo root run `python <folder>/c7b_edit.py`. It prints "edited .github/workflows/<f>" for
  land.yml, fix-me.yml, qa-cloud-retry.yml, ci.yml, qa-device.yml, qa-journeys.yml and ios.yml. An AssertionError
  means a file changed since this plan: stop and write it under "Open from build". Proof:
  `cd scripts/ci && python -m unittest test_run_end` prints "Ran 24 tests" and "OK";
  `python -c "import yaml,glob;[yaml.safe_load(open(f,encoding='utf-8')) for f in glob.glob('.github/workflows/*.yml')]"`
  (repo root) prints nothing; `python scripts/ci/ci_scope.py --guard` (repo root) prints "0 not covered".
- [ ] 1.4 .github: read the ci.yml diff: tell-robot's needs list every other job of ci.yml (on change 3's ci.yml: 10
  jobs, scope to razorpay-test-mode) and the new line
  `python3 -m unittest discover -s scripts/ci -p 'test_run_end.py'  # R-1077: the run-end starts` sits right after the
  test_ci_scope.py line. Proof: `git diff --stat` lists 7 workflows and 2 new scripts only.

## 2. Push and land (app area: .github)

- [ ] 2.1 .github: commit (subject `R-1077 F406: the robot, the fix list and the cloud re-run start after robot runs`)
  and push `land/robot-starts-after-phones`. Proof: the branch's CI run is green, its log shows test_run_end "OK", and
  its job list has tell-robot "skipped" (a person's push: the negative case of "His case: a person's run is never
  told twice"). Write the run id in the card's G4 evidence.
- [ ] 2.2 .github: the robot lands it (no phone parts: only .github and scripts/ci). Proof: the line
  `**land/robot-starts-after-phones: LANDED**` (land.yml run id). The robot's own check of main for this commit, if
  it starts one, is the first told run: write its tell-robot summary lines.

## 3. UAT after the landing (app areas: .github, apps/mobile/qa)

- [ ] 3.1 apps/mobile/qa: proof branch. From a fresh origin/main (it now holds this change), add one comment line at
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
- [ ] 3.2 .github: the cloud re-run gate, by hand: `gh workflow run qa-cloud-retry.yml --ref main -f run_id=<the
  green run of 3.1>`. Proof: its log has "run <id> has finished (success)" and "run <id> ended success: nothing to
  read (this job reads only failure)", the label step is skipped, and the run is green. When a robot phone run fails
  in the 7 days after the landing, write its tell-robot line "started qa-cloud-retry.yml ..." and the re-run's
  qa_label line; else write "no red robot run by <date>; tests Plan and Wiring are the proof". Serves: The cloud
  re-run reads only a red run; A robot phone run fails; The cloud re-run of a robot run.
- [ ] 3.3 .github: the first nightly qa-device.yml run on main after the landing (`gh run list --workflow
  qa-device.yml --branch main -L 5 --json databaseId,event,createdAt`). Proof: its tell-robot summary lists
  "started fix-me.yml", and the fix-me.yml run after it records it (docs/qa/fix-me.json gains that run id under the
  night it counts). Serves: The nightly run on main.
- [ ] 3.4 .github: the negative case on a person's run: the CI run of the push in 2.1 (or any later push by a chat)
  shows tell-robot "skipped". Proof: `gh run view <id> --json jobs --jq '.jobs[]|select(.name=="tell-robot")|.conclusion'`
  prints "skipped". Serves: His case: a person's run is never told twice. The release's check of a v* tag is proven
  by the test test_the_release_check_on_a_tag_starts_nothing and the job's continue-on-error (Wiring); at the next
  release, write the tag run's tell-robot line "nothing to start" into verify.md if it has happened by then.

## 4. Verify, card and map (app areas: openspec, docs)

- [ ] 4.1 docs: fill the card: G3 the fail-before line of 1.2; G4 the CI run of 2.1; G5 "no screen: no picture
  review"; G6 "verify.md, PASS N FAIL 0"; G7 the landed commit and the runs of 3.1 to 3.3. status "done" after 4.2.
- [ ] 4.2 openspec: a fresh agent (not the builder) runs openspec-verify-change and writes
  `openspec/changes/robot-starts-after-phones/verify.md`: one row per scenario of specs/test-trust/spec.md, with the
  exact title, "built", the proof (run id, log line or test name from tasks 1 to 3) and PASS. Push verify.md and the
  card straight to main (paperwork).
- [ ] 4.3 docs: system map: in `docs/system-map/features.json` (one long line per row), find the text
  `".github/workflows/qa-device.yml:272",".github/workflows/qa-autostart.yml:16"]` (once, row F-server-613) and
  replace it with `".github/workflows/qa-device.yml:272",".github/workflows/qa-autostart.yml:16",".github/workflows/fix-me.yml:1",".github/workflows/qa-cloud-retry.yml:1"]`,
  in the same commit as verify.md (4.2). The System map workflow
  (system-map.yml) rewrites gaps.json on its next run (a push it watches, or Sunday 22:30 UTC). Proof, after that run:
  `python -c "import json;print([f for f in json.load(open('docs/system-map/gaps.json',encoding='utf-8'))['files'] if 'fix-me.yml' in f or 'qa-cloud-retry.yml' in f])"`
  prints `[]` (write the system-map run id); if it still lists them, write the output under "Open from build".

## Open from build
