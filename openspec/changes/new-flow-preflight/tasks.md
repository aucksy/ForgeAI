# Tasks: new-flow-preflight (F406 change 12a, R-1099)

Read first: design.md (the rules, parts A1 to A6) and specs/test-trust/spec.md (the scenarios). Every place in the
code is named by its quoted text; the line numbers in brackets were read on plan base 52bd83bdd (18 Dec 2026) and
move, so find each place by its quoted text. Lane: Full-lane care (this change rules what reaches every shared run):
every test named below is written, and the fresh-eyes review at the end reads all of it.

Build order (proposal and design Context): A5, A6, A3, A1, A2, then A4. The sections below are numbered by part
(1 = A1, 2 = A2, 3 = A3; 4 to 6 = A4 to A6, written by the next planning helper), so build section 5, then 6, then 3,
then 1, then 2, then 4. Inside a section, build the tasks in their order.

Cloud runs: push or start the run, end the turn, and read the finished run in a later turn; never wait for a run in
the foreground.

Laptop rule: nothing heavy. Locally run at most one small test file at a time (`python -m unittest discover -s
scripts/ci -p '<one file>'`, seconds) or one of the cheap replay commands written in a task (git and Python only).
Builds, phone runs and the full suites run in GitHub Actions. Commit with `git commit -F <file>` (message file
without a byte-order mark), author simpleapps108@gmail.com, ending `Co-Authored-By: Claude Opus 5.5
<noreply@anthropic.com>`. Stage by path, never `git add -A`. Commit each new test file before the code it tests
(the test is red first: ModuleNotFoundError or a failed case), then the code (green).

Every new `scripts/ci/test_*.py` file gets its own line in .github/workflows/ci.yml, right after the line
`python3 -m unittest discover -s scripts/ci -p 'test_stale_flow_words.py'` [198], in the same form:
`python3 -m unittest discover -s scripts/ci -p '<file name>'`.

PyYAML note for every workflow test: `yaml.safe_load` reads the key `on:` as the boolean True, so a test reads
`wf.get("on", wf.get(True))`.

## 0. Start

- [ ] 0.1 Make a fresh worktree of origin/main on branch land/new-flow-preflight (never D:\Apps\ForgeAI\Codebase) and
      copy openspec/changes/new-flow-preflight/ from origin/plan/c12-new-flow-preflight into it unchanged. Proof:
      `git diff --stat origin/plan/c12-new-flow-preflight -- openspec/changes/new-flow-preflight` prints nothing, and
      `git merge-base --is-ancestor 52bd83bdd HEAD` exits 0.
      landing-train must be archived on main before 12a is archived (design Context, "Archive order"); building may
      start before that.

## 1. A1 Try-out lane for phone tests (.github/workflows, scripts/ci, apps/mobile/qa, .maestro/ios)

Built after A3 (section 3): the kept app and the install-maestro action exist when these tasks start.

- [ ] 1.1 First A1 task, probe on lab/probe-wrap (proof: the probe run's commands.json, recorded here): Maestro
      writes the wrapper's label (design A1.10).
      Spec: "A try-out softens steps only in its own copy, in sections" (scenarios "one missed step no longer wrecks
      the rest" and "no second try inside a round"); "The try-out report names every fault in text first". Rows it
      protects: F438 reds 2 to 6 (one round can name them all only when the wrapper keeps going).
      (a) Branch lab/probe-wrap from the build branch. It is never merged and is deleted at the end of this task.
      (b) In .github/workflows/ci.yml change `branches: ['**']` [11] to `branches: ['**', '!lab/**', '!try/**']`
          (the same edit as task 1.2), so this push starts no ci.yml run.
      (c) New file apps/mobile/qa/tryout-samples/probe-wrap.yaml, exactly:

```yaml
# Try-out probe (12a task 1.1): never merged. T1 passes, T2 to T4 warn, T5 is skipped, T6 warns after a reset.
appId: com.mettleup.app
---
- evalScript: ${output.tw = 0}
- evalScript: ${output.tw = (output.tw || 0) + 1}
- runFlow:
    when:
      true: ${output.tw <= 3}
    label: "T1 launchApp"
    optional: true
    commands:
      - launchApp
      - evalScript: ${output.tw = 0}
- evalScript: ${output.tw = (output.tw || 0) + 1}
- runFlow:
    when:
      true: ${output.tw <= 3}
    label: "T2 probe words the app never shows"
    optional: true
    commands:
      - assertVisible: "Tryout probe words the app never shows"
      - evalScript: ${output.tw = 0}
```

          then the same 9-line block (from `- evalScript: ${output.tw = (output.tw || 0) + 1}` to the closing
          `- evalScript: ${output.tw = 0}`) three more times with labels "T3 probe words the app never shows", "T4
          probe words the app never shows" and "T5 probe words the app never shows" and the same assertVisible; then
          one line `- evalScript: ${output.tw = 0}` (the section reset); then the block once more with label "T6 tap a
          missing id" and the inner command `- tapOn:` with `id: "tryout-probe-no-such-id"` on the next line.
      (d) In apps/mobile/qa/run-device-qa.sh, right before the line `if qa_runs uh; then` that follows the comment
          `# UH: a past workout logged from Calendar and saved, edited and saved, deleted (uat-h.yaml).`, insert:
          `if qa_runs uh; then gate_flow tryoutprobe tryout-samples/probe-wrap.yaml || true; fi`
      (e) Commit (b) to (d), push lab/probe-wrap, then start the run:
          `gh workflow run qa-device.yml --ref lab/probe-wrap -f only=uh -f api=34 -f profile=default`.
          The branch starts with lab/, so the time-lost hook skips the run (task 1.14 proves it).
      (f) When the run ends, download its qa-out artifact (`gh run download <id> -n qa-out-partial -D <scratch>`) and
          print each entry of the probe's commands json:
          `python -c "import json,glob,sys; f=glob.glob(sys.argv[1]+'/**/part-tryoutprobe/**/commands*.json',recursive=True)[0]; [print(e.get('metadata',{}).get('depth'), e.get('metadata',{}).get('status'), (e.get('command',{}).get('runFlowCommand') or {}).get('label'), ((e.get('metadata',{}).get('error') or {}).get('message') or '')[:60]) for e in json.load(open(f))]" <scratch>`
          Expected: labels T1 to T6 printed on runFlow entries; T1 COMPLETED; T2, T3, T4 WARNED, each followed by a
          deeper FAILED entry whose message starts `Assertion is false: "Tryout probe words`; T5 SKIPPED; T6 WARNED
          with a deeper FAILED entry starting `No visible element found: id: tryout-probe-no-such-id` (or the
          `Element not found` form).
      (g) Write under this task, as plain lines: "Probe result (<date time>): run <id>: label written yes|no;
          optional + when + label on an inline runFlow work yes|no; the 4th step skipped yes|no". Copy the probe's
          commands json to scripts/ci/tryout_fixtures/probe-commands.json (used by task 1.12). Delete the branch:
          `git push origin --delete lab/probe-wrap`.
      (h) Label written "no": the wrapper's first inner command becomes `- evalScript: ${output.tstep = 'T<n>'}`
          (design A1.10 fallback). Tasks 1.8 and 1.12 then follow their "Probe fallback" lines. Optional, when or the
          skip shows "no": write the probe result under "## Open from build" and stop.

- [ ] 1.2 Trigger and name: new .github/workflows/qa-tryout.yml and the ci.yml ignore line; proof: new test
      scripts/ci/test_tryout_workflow.py, red before (no file), green after.
      Spec: "A lab/ push starts a try-out round for the phone tests it touches" (scenarios "a lab/ push makes no build
      check the robot could count", "a new Android flow"); "The runs around the try-out keep working" (scenario
      "still works: the build check on shared branches"). Rows: TF-031 (the round runs before any shared run).
      (a) ci.yml: `branches: ['**']` [11] becomes `branches: ['**', '!lab/**', '!try/**']` (one key; GitHub refuses
          `branches` with `branches-ignore`).
      (b) qa-tryout.yml top: `name: Try-out`; `on: push: branches: ['lab/**']` and `workflow_dispatch:` with input
          `ref` (string, required false, default ""); `run-name: ${{ format('Try-out ({0})', github.ref_name) }}`;
          `concurrency: group: tryout-${{ github.ref }}` with `cancel-in-progress: true`; top-level `permissions:
          contents: read, actions: read`. Jobs, in this order: `plan`, `android-app` (needs plan), `android-owner`
          and `android-default` (both need android-app), `ios` (needs plan), `code` (needs plan), `report` (needs
          all, `if: always()`, `permissions: contents: write, actions: read`). This task writes the job shells with
          `runs-on: ubuntu-latest` and one `run: echo "<job> (filled by task 1.16)"` step each; task 1.16 fills them.
      (c) test_tryout_workflow.py cases: run-name holds "Try-out ({0})" and none of "Device QA (", "(partial",
          "iPhone trial"; ci.yml push branches equal `['**', '!lab/**', '!try/**']`; ci.yml has no
          `branches-ignore`; the group starts "tryout-" and cancel-in-progress is true; only `report` has
          `contents: write`; a branch matcher written with fnmatch (`**` = any characters) says main, land/x and
          preview/x still match ci.yml and lab/x and try/x do not.

- [ ] 1.3 Planner keys, additive: scripts/ci/flows_to_check.py `--json` gains "flows" and "specs"; proof: a new
      case in scripts/ci/test_tryout_plan.py plus the existing test_flow_tools.py and test_flows_gate.py unchanged
      and green.
      Spec: "The runs around the try-out keep working" (scenario "still works: the phone planner"); "A lab/ push
      starts a try-out round ..." (scenario "an app change that affects old flows"). Rows: TF-071, TF-084.
      In the `print(json.dumps({"parts": rep["parts"], "broad": rep["broad"], "ios": rep["ios"], ...` call [996] add
      the keys `"flows": sorted(rep["flows"])` and `"specs": sorted(rep["specs"])` (both are dicts in the report
      that `def report(base, head, files)` returns [397-483]; the JSON lists their keys, the repo paths). Change nothing else in that
      print. New test case: for a temp
      report dict, the printed JSON holds every key it held before, with the same values, plus the 2 new keys.

- [ ] 1.4 The plan script: new scripts/ci/tryout_plan.py (design A1.2); proof: scripts/ci/test_tryout_plan.py,
      red before, green after.
      Spec: "A lab/ push starts a try-out round for the phone tests it touches" (scenarios "a new Android flow", "a
      changed flow", "a changed Android shared step", "a changed iPhone shared step", "a phone-test tool edit", "an
      app change that affects old flows", "a test-only change", "an untouched flow is not run"). Rows: TF-031,
      TF-071, TF-084, TF-119, TF-120, TF-088.
      Pure functions (each tested), then `main()` that runs git and prints the JSON:
      `new_and_changed(name_status: str) -> list[str]` keeps A and M lines for `apps/mobile/qa/*.yaml` and
      `.maestro/ios/*.yaml` (sub-folders included);
      `stage1_callers(callers: dict[str, int], part_of: dict[str, str]) -> list[str]` ranks callers by their
      runFlow count for the sub-flow (high first, ties by file name), takes the top caller of each part in rank order
      until 5, and fills to 3 from the next-ranked callers when fewer than 3 parts exist;
      `changed_steps(hunk_lines: list[int], manifest_steps: list[dict]) -> list[str]` returns the T labels whose
      line range overlaps a changed line;
      `refusal(test: str, file_id: str, records: list[dict], today: str) -> str | None` returns the exact words
      "3 rounds today for this version: read the whole test against the app, change it, then try again" when 3
      records of today (UTC date) hold that test and that file id.
      Output keys exactly: `android_parts, android_flows, ios_trials, ios_flows, whole_android, whole_ios_sub, code,
      refused, changed_steps, lane_changed` (`code` is `{}` until task 2.1; `lane_changed` is filled by task 1.15).
      Base: `git merge-base origin/main HEAD`; affected flows from `flows_to_check.py --base <base> --head HEAD
      --json` key "flows"; shared steps from `callers_of` and `sub_flows`; a phone-test tool edit (`land.is_phone_tool`)
      sets `whole_android: true`; iPhone stage 2 (`whole_ios_sub`) = every other iPhone flow that runs the changed
      sub-flow. A flow that is neither new, changed nor in "flows" is absent from the output.
      Test cases, one per scenario above, on hand-made inputs (no git): a new flow lands in android_flows and its part
      in android_parts; a changed shared sub-flow with 7 callers in 4 parts gives 4 stage-1 callers; one with 2
      callers in 1 part gives 2; a tool path from PHONE_TOOLS gives whole_android true; an unchanged, unaffected flow
      is absent; a 4th round gives the exact refusal words above and the other tests still run.

- [ ] 1.5 Replays of the selection rows through tryout_plan.py: TF-027, TF-071, TF-084, TF-119, TF-120; proof: the
      replay record written under this task (row, run, base, head, the flow the plan printed).
      Spec: "A lab/ push starts a try-out round ..." (scenarios "a changed iPhone shared step", "an app change that
      affects old flows"); "Each flow runs in its real place on every phone it has" (scenario "a part that leans on an
      earlier part").
      For each row: read its run id from docs/qa/test-faults.jsonl (`"id": "TF-0xx"`, key "runs"); read the run's
      head sha and created time: `gh api repos/aucksy/ForgeAI/actions/runs/<run> --jq '.head_sha+" "+.created_at'`;
      M=`git rev-list -1 --first-parent --before="<created_at>" origin/main`; B=`git merge-base $M <sha>`; make a
      temp worktree of <sha> in the scratch folder, copy the built scripts/ci/tryout_plan.py and
      scripts/ci/flows_to_check.py into it, and run there `python scripts/ci/tryout_plan.py --base $B --head <sha>
      --no-history` (`--no-history` skips the result lookups). Expected: the flow named in the row's "what" is in
      android_flows or ios_flows (TF-119 and TF-120: in whole_ios_sub or the stage-1 callers; TF-027: its part and
      the earlier part it leans on both in android_parts). Remove the temp worktree after each row. A row whose flow
      is absent: write it under "## Open from build" and stop.

- [ ] 1.6 qa-device.yml try-out inputs (design A1.3); proof: new cases in scripts/ci/test_tryout_workflow.py.
      Spec: "Each flow runs in its real place on every phone it has" (scenarios "Android on both profiles", "a part
      that leans on an earlier part", "no large-text profile"); "Try-out rounds stay cheap, private and watched"
      (scenario "kept 7 days"); "The runs around the try-out keep working" (scenarios "still works: the nightly",
      "still works: the labeller"). Rows: TF-033, TF-070, TF-101, TF-114 (owner phone), TF-027 (with what it leans
      on).
      (a) `workflow_call:` [65] gains inputs `only` (string), `profile` (string), `api` (string), `tryout` (boolean,
          default false), `tryout_flows` (string), `build_only` (boolean, default false), `app_key` (string), each
          `required: false` with an empty default.
      (b) device-qa job gets `if: ${{ !inputs.build_only }}`; the report job gets the same.
      (c) concurrency [80-81]: when `inputs.tryout` is true the group is `format('qa-tryout-{0}-{1}', github.run_id,
          inputs.profile)`; every other case keeps today's expression unchanged (wrap today's expression as the
          false branch).
      (d) every `actions/upload-artifact` `name:` in the device-qa and report jobs gains
          `${{ inputs.tryout && format('-tryout-{0}', inputs.profile) || '' }}` at its end, and its
          `retention-days:` becomes `${{ inputs.tryout && 7 || <today's number> }}`.
      (e) new step "Try-out copy" right before "Run the workout QA on an emulator" [303], `if: ${{ inputs.tryout }}`:
          `python3 scripts/ci/tryout_soften.py --flows "$TRYOUT_FLOWS" --base "$(git merge-base origin/main HEAD)"
          --out "$RUNNER_TEMP/tryout"` with env `TRYOUT_FLOWS: ${{ inputs.tryout_flows }}`, then append to
          `$GITHUB_ENV` the 3 lines `QA_RUNNER=$RUNNER_TEMP/tryout/apps/mobile/qa/run-device-qa.sh`, `QA_RETRY=0`,
          `QA_NO_RESET=1`.
      (f) in "Run the workout QA on an emulator", `bash apps/mobile/qa/run-device-qa.sh "$GITHUB_WORKSPACE/qa.apk"`
          [313] becomes `bash "${QA_RUNNER:-apps/mobile/qa/run-device-qa.sh}" "$GITHUB_WORKSPACE/qa.apk"`.
      (g) the report job's qa_label.py call gains `--tryout` when `inputs.tryout` is true (task 1.14 adds the flag).
      Test cases: the 7 inputs exist with those types; the run line holds the QA_RUNNER default; with every input
      empty, the run-name and the non-try-out concurrency expression equal the text on origin/main (read with
      `git show origin/main:.github/workflows/qa-device.yml`); every upload name in device-qa and report carries the
      try-out suffix; qa-tryout.yml passes `profile` only as 'owner' or 'default' (never a font scale above 1.3).

- [ ] 1.7 The copy layout: scripts/ci/tryout_soften.py `--out` writes `<out>/apps/mobile/qa/` (the whole qa folder),
      `<out>/.maestro/ios/` (the whole folder) and the symlinks `<out>/scripts`, `<out>/apps/mobile/app.json`,
      `<out>/apps/mobile/src` to the workspace; proof: new test scripts/ci/test_tryout_copy.py.
      Spec: "A try-out softens steps only in its own copy, in sections" (scenario "git stays as pushed"). Rows: F438
      reds 2 to 6.
      test_tryout_copy.py: (a) greps every `$QA_DIR/..` path in apps/mobile/qa/run-device-qa.sh, resolves each
      against the copy layout, and fails naming any target the copy does not hold (the runner reads 4 today:
      scripts/ci/qa_label.py, apps/mobile/app.json, apps/mobile/src/shop/staffDoor.ts, scripts/ci/qa_label_selftest);
      (b) runs the copy builder on a temp folder holding 2 flows and checks `git status --porcelain` of the repo is
      unchanged and the original flow files are byte for byte the same.

- [ ] 1.8 The wrap (design A1.5): scripts/ci/tryout_soften.py softens each tried flow and writes
      tryout-manifest.json; proof: new test scripts/ci/test_tryout_soften.py.
      Spec: "A try-out softens steps only in its own copy, in sections" (scenarios "one missed step no longer wrecks
      the rest", "an unchanged shared sub-flow stays strict inside", "a changed shared sub-flow is softened inside",
      "a step Maestro cannot soften", "no second try inside a round"); "The try-out report names every fault in text
      first" (scenario "designed optional steps are not faults"). Rows: F438 reds 2 to 6, TF-031, TF-088.
      Read each flow with `yaml.compose_all` (document 1 config, document 2 steps; `start_mark.line` + 1 is a step's
      line) and the raw text for comments. Each softened step S becomes the 9-line block of task 1.1 (c) with S as
      the first inner command and label `T<n> <S's own label, or S's first 40 characters>`; a sub-flow's labels read
      `<file name> T<n>`. Treatment table (design A1.5): a command step is wrapped; a step already `optional: true`
      is left as is and gets no T number; `evalScript` and `runScript` stay strict, unwrapped; `repeat` and `retry`
      are wrapped whole; an inline `runFlow` with `commands:` and no `file:` keeps its `when:` and its commands are
      softened one by one; a `runFlow` with `file:` is wrapped as one step, and its file is softened in the copy only
      when it is in the round's new or changed list. Every `runFlow` file path in the copy must resolve inside the
      copy; otherwise print `not tried (the softener could not find <path>)` and exit 3.
      Manifest per flow: for each T label, its line, section number and name, the first 80 characters of the step,
      `changed` (from tryout_plan.py's changed_steps) and the `when:` of its container.
      Probe fallback (only when task 1.1 recorded "label written no"): the wrapper's first inner command is
      `- evalScript: ${output.tstep = 'T<n>'}` and the manifest records that marker text.
      Test cases: a 3-step flow gives T1 to T3 in file order; an `optional: true` tap stays unwrapped; an
      `evalScript` and a `runScript` stay strict; a `repeat` is wrapped whole and its inner step is not; the F438
      fixture's 3 top-level `runFlow: when: ${STEP == ...}` blocks keep their `when:` and their inner steps get T
      labels; a `runFlow: file:` of an unchanged sub-flow is one wrapper and that sub-flow file is copied unchanged;
      the same sub-flow listed as changed is softened with `<file> T<n>` labels; a missing runFlow file gives exit 3
      and the exact words above. Fixture: `git show f1ea21116:apps/mobile/qa/uat-rel-f438a-pick.yaml >
      scripts/ci/tryout_fixtures/f438a-pick-f1ea2111.yaml` (1131 lines; the fixtures folder is outside every flow
      glob).

- [ ] 1.9 Sections and the 3-warning stop (design A1.6) in scripts/ci/tryout_soften.py; proof: section cases in
      scripts/ci/test_tryout_soften.py.
      Spec: "A try-out softens steps only in its own copy, in sections" (scenarios "a flow with no section marks",
      "iPhone sections", "one missed step no longer wrecks the rest"). Rows: F438 reds 2 to 6.
      Mark regex `^\s*# section: (.+)$`; header regex `^\s*# -{10,} (.+)$`, splitting only when the header's first
      following step is `launchApp`, `openLink`, `stopApp` or a `runFlow` of `sub-back-to-tabs.yaml`. At each section
      start insert `- evalScript: ${output.tw = 0}` right before the section's first step. A flow with neither is one
      section. Test cases (design A1.6 test record): on the F438 fixture the header regex matches exactly the 19 lines
      37, 142, 190, 239, 308, 352, 382, 406, 453, 510, 529, 717, 742, 831, 911, 970, 1017, 1041, 1086, and the split
      happens at exactly 37, 510 and 1017; mark hand lines `# section: (i) the tab` at column 0 and indented match,
      `#section: x`, `# sections: x` and `  - tapOn: "# section: x"` do not; header hand lines `# ---------- x`
      matches, 9 dashes, dashes with no name and `  - assertVisible: "# ---------- x"` do not; an iPhone flow from
      .maestro/ios with a `# section:` line gets the reset at that line.

- [ ] 1.10 iPhone (design A1.4), proof by the new test scripts/ci/test_tryout_ios.py: .github/workflows/ios.yml
      `workflow_call` inputs, the wrapper filter, the `ios-tryout` trial and the `# needs:` header in
      scripts/ci/flows_to_check.py.
      Spec: "Each flow runs in its real place on every phone it has" (scenarios "an iPhone flow runs alone with what
      it leans on", "a new iPhone flow needs no workflow edit", "a feature with an Android and an iPhone flow",
      "still works: the 21 iPhone trial names"). Rows: TF-119, TF-120, F438 reds 3 and 5.
      (a) ios.yml `on:` gains `workflow_call:` with inputs `only` and `tryout_flows` (strings, required false,
          default ""); the build and flows jobs read them as env `ONLY` (the dispatch input `only` keeps its meaning:
          `ONLY: ${{ inputs.only || github.event.inputs.only }}`) and `TRYOUT_FLOWS: ${{ inputs.tryout_flows }}`.
      (b) In the wrapper written by `cat > "$RUNNER_TEMP/mwrap/maestro" <<'WRAP'` [719], after it finds the flow
          name: when `TRYOUT_FLOWS` is set and the flow is neither in TRYOUT_FLOWS nor in its lean-on list, print
          `try-out: skipped <flow>` and `exit 0`; when the flow is in TRYOUT_FLOWS, swap the flow argument to
          `$RUNNER_TEMP/tryout/<the same repo path>`. With TRYOUT_FLOWS empty the wrapper does exactly what it does
          today.
      (c) A new trial name `ios-tryout` (group "tryout", trial only, never in a whole run) whose step runs each tried
          flow with no trial name on the big and then the small iPhone with `-e TAG=big` and `-e TAG=small`, and
          first makes a test gym the way the R-1023 step does (`gym_create_online`, `-e CODE=...`) when the flow
          holds `${CODE}`. One ios.yml call per round: `only=<trial names>,ios-tryout`.
      (d) flows_to_check.py: a flow's lean-on list = IOS_NEEDS [288] + the R-1060 rule [309-311] + every
          `# needs: <file>.yaml` header line in the flow (regex `^# needs: (\S+\.yaml)$`).
      (e) ios.yml's tell-robot already holds `contains(github.workflow_ref, '/.github/workflows/ios.yml')` [2341];
          the test pins it.
      Test cases: the wrapper text holds `try-out: skipped`; a flow with a `# needs: ios-gate-qr.yaml` line gets
      ios-gate-qr in its lean-on list; ios_trial_name gives the same result as on origin/main for each of the 21
      trial names (still works); `ios-tryout` is in no whole-run list; tell-robot holds the workflow_ref guard.

- [ ] 1.11 Masking (design A1.9): new scripts/ci/tryout_mask.py `<dir>`; proof: new test
      scripts/ci/test_tryout_mask.py.
      Spec: "Try-out rounds stay cheap, private and watched" (scenarios "a real number in a screen tree", "only test
      gyms"). Rows: none (privacy rule).
      Rewrites every screen-tree JSON under `<dir>`: phones matching
      `(?<![\d.:/-])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\d.:/-])` become "[masked phone]", emails matching
      `[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}` become "[masked email]", unless the value is
      a phone or email literal found in apps/mobile/qa/**, .maestro/** or scripts/ci/qa_*. Prints `masked <n>
      values`. Test cases: `+91 98765 43210`, `9876543210` and `qa+owner@mettleup.fit` (when not a test literal) are
      masked; bounds `[0,0][1080,2400]`, a time `12:30:45`, a weight `62.5` and a gym id
      `7990a942-57f3-4154-bbaf-935bab0aa342` are not; a phone literal copied from a qa flow is kept.

- [ ] 1.12 The report (design A1.7): new scripts/ci/tryout_report.py; proof: new test
      scripts/ci/test_tryout_report.py.
      Spec: "The try-out report names every fault in text first" (scenarios "the pilot's faults in one round",
      "designed optional steps are not faults", "a machine fault", "a clean round", "the state a step saw", "a slow
      screen", "few pictures", "green with warnings is not a pass"). Rows: F438 reds 2 to 6, F438 red 7 (with A6),
      TF-031, TF-088.
      Inputs: every `commands*.json` under the round's qa-out folders (found as `qa_label.find_commands` does),
      `tryout-manifest.json`, and A6's variants file `{flow: {line: [variant words]}}` when present. Children of an
      entry = the following entries with a larger `metadata.depth`, up to the next entry at its depth or less. A
      wrapper = a runFlowCommand whose label starts `T<digits>` or `<file> T<digits>` (Probe fallback: the entry
      whose first child is the `output.tstep` evalScript). Status table: COMPLETED passed; WARNED = a fault, read
      from the deepest FAILED child with `error.message`, its SCREEN_HIERARCHY and SCREENSHOT; SKIPPED = not run (3
      warnings in a row before it); absent while its container ran = "not reached". A depth-0 FAILED entry that is no
      wrapper = the flow stopped there: name that step and list the sections not tried.
      WANT_PATTERNS exactly as design A1.7 (look, look-id, find, find-id, old-find), first line of the message only; no
      match = print the raw first line, "(Maestro gave no message)" when empty; a fault is never dropped.
      What the screen showed: every non-empty `text`, `accessibilityText`, `hintText`; the title = the visible text
      nearest the top; the 3 texts closest to the wanted words (difflib ratio on lower case, with `^ $ . * ( ) [ ] ? +
      | \` removed); with a variants entry for that step, add "<word> is one of <n> variants".
      Fault line format, exactly: `T41 (j) a routine, started twice, line 598: wanted "Up next: .*" visible; the
      screen showed "Done: New routine" (title "Workout"); pictures: T41.png, before-T41.png`.
      Counting: a warning counts as a fault when it is its section's first wrapper or the wrapper before it in the
      same section passed; a warning right after a warning in the same section is listed under it as "then failed
      after it", not counted. At most 2 pictures per fault (its screenshot and the newest earlier one of the same flow run).
      Verdicts per flow and profile, exactly: "clean"; "<N> faults found, first at step T<n> (<section name>), line
      <l>"; "not tried (machine)"; "not tried (report found no softened steps)"; "not tried (an earlier part it leans
      on went red: <part>)". The word "PASSED" never appears in the report or the summary.
      Test cases: every line of openspec/changes/new-flow-preflight/evidence/maestro-error-lines.txt matches a
      pattern other than raw; the hand lines of design A1.7 (old-find, a 2-line message read as its first line, "is
      not visible", find-id, an empty message, an unknown text); scripts/ci/tryout_fixtures/probe-commands.json (task
      1.1) with a hand-made manifest scripts/ci/tryout_fixtures/probe-manifest.json (T1 to T5 in section 1 "one", T6
      in section 2 "two") gives "2 faults found, first at step T2 (one)": T2 counted, T3 and T4 listed under it as
      "then failed after it", T5 listed as skipped, T6 counted as the first wrapper of section 2; a hand-made commands json where the only WARNED entry is an
      `optional: true` tap with no T label gives "clean"; no commands json gives "not tried (machine)"; a commands json
      with no T label gives "not tried (report found no softened steps)"; a variants file with `Up next` and `Done`
      gives the "is one of 2 variants" text; the output never holds "PASSED".

- [ ] 1.13 Results kept by exact versions (design A1.8): new scripts/ci/tryout_results.py (`add` and `lookup`);
      proof: new test scripts/ci/test_tryout_results.py.
      Spec: "Try-out results are kept by exact versions" (scenarios "the same file on another branch", "a changed
      sub-flow", "a changed app", "other versions", "a code test's result"). Rows: none of its own (A4's gate reads
      it; F438 red 7 and TF-148 in A4.11).
      Store: orphan branch `tryout-results`, one file per round `results/<YYYY-MM-DD>/<run_id>-<attempt>.json` (a
      list of records); `add` writes the file, deletes record files older than 30 days, commits and pushes with up
      to 3 tries of `git pull --rebase`. Record keys exactly: `test, kind, profile, verdict, faults, first_step,
      file_ids, app_key, maestro, image, runtime, branch, sha, run_id, round, minutes, date` (`minutes` =
      `{build, setup, tests, wait}`); `file_ids` = the blob id (`git rev-parse HEAD:<path>`) of the test and of every
      sub-flow from `sub_flows`. `lookup --test <path> --file-ids <json> --app-key <K> --versions <json>` runs
      `git fetch --depth=1 origin tryout-results` and prints the newest matching record as JSON, or nothing; a record
      matches only when every file id, the app key and all three versions (maestro, image, runtime) are equal.
      Test cases (a temp git repo with a local bare remote): a record from branch lab/x matches a lookup from land/x
      with the same ids; a changed sub-flow blob, app key or runtime gives no match; two rounds write two files and
      never edit one; a 31-day-old file is deleted by the next `add`.

- [ ] 1.14 Counted apart (design A1.9 and A1.3): scripts/ci/test_faults.py, scripts/ci/qa_label.py `--tryout`, and
      the time-lost hook check; proof: new cases in scripts/ci/test_test_faults.py and scripts/ci/test_qa_label.py,
      and the hook one-liner below.
      Spec: "Try-out reds are counted apart" (scenarios "a round with faults", "the next round", "a shared run red is
      still a faulty red"); "The runs around the try-out keep working" (scenarios "still works: the labeller", "still
      works: the flaky fence"). Rows: none of its own (keeps the fault log true).
      (a) test_faults.py `guards(r)`: first line of the body becomes `if (r.get("display_title") or
          "").startswith("Try-out"): return False`. New case in test_test_faults.py: a run titled "Try-out
          (lab/x)" on main is not a guard; a "Device QA (owner phone, api 34)" run on main still is.
      (b) qa_label.py: the `report` sub-command gains `--tryout` (store_true); with it the report prints the one line
          "Try-out round: no fault-log row is asked for" and prints no fault-log suggestion. New case in
          test_qa_label.py: the same fixture with and without `--tryout`; without it the output is byte for byte the
          same as before this change (still works: the labeller).
      (c) The time-lost hook is not in the repo and is NOT edited (a hook change needs the owner's yes): its
          `run_state` already returns "skip" for a branch starting "lab/". Proof, run once and paste the output here:
          `python -c "import sys; sys.path.insert(0, r'C:\Users\Aakash Pahuja\.claude\hooks'); import time_lost_guard as t; print(t.run_state({'status':'completed','conclusion':'failure','branch':'lab/x','wf':'qa-device.yml','created':'2026-12-20'}))"`
          expected `skip`. A different output: write it under "## Open from build" and stop.
      (d) The round number and minutes: tryout_results.py `add` sets `round` = 1 + the records with the same test on
          the same branch, and `minutes` from the jobs API (`wait = started_at - created_at`). New case in
          test_tryout_results.py: two adds for uat-x on lab/x give "round 1" then "round 2".

- [ ] 1.15 Cheap and watched, and the lane-file rule (design A1.9, A1.10): scripts/ci/tryout_plan.py and
      scripts/ci/tryout_report.py; proof: new cases in scripts/ci/test_tryout_plan.py and
      scripts/ci/test_tryout_report.py.
      Spec: "Try-out rounds stay cheap, private and watched" (scenarios "a long wait for a Mac", "a fourth round of
      the same version", "only test gyms"); "The try-out lane proves itself on every change to it" (scenarios "the
      samples on a lane change", "a push that does not touch the lane").
      (a) tryout_report.py reads each job's `created_at` and `started_at` (`gh api
          repos/<repo>/actions/runs/<id>/jobs`); a wait over 45 minutes prints `::warning::` and the summary line
          `waiting over 45 minutes for a machine: <job>`.
      (b) tryout_plan.py: when `QA_GYM_KEY` is empty and a tried flow holds `${CODE}` or runs the test-gym sub-flow,
          the plan prints `not tried (no test-gym key)` for that flow and leaves it out.
      (c) tryout_plan.py `lane_changed` is true when the diff touches .github/workflows/qa-tryout.yml,
          `scripts/ci/tryout_*.py`, apps/mobile/qa/tryout-samples/, .maestro/ios/tryout-samples/,
          scripts/ci/tryout_samples/, .github/actions/install-maestro/action.yml, or a `git diff -U0` line of
          qa-device.yml or ios.yml that holds "tryout"; then the samples join the round.
      Test cases: a 46-minute wait gives the warning line, a 44-minute wait none; an empty key with a `${CODE}` flow
      gives the exact words; each lane path gives `lane_changed` true; a diff touching only apps/mobile/src gives
      false.

- [ ] 1.16 Wire the lane and run the sample flows (proof: a real round's run id on lab/tryout-lane):
      .github/workflows/qa-tryout.yml jobs and the four sample flows (design A1.3, A1.10).
      Spec: "The try-out lane proves itself on every change to it" (scenarios "the samples on a lane change", "a lane
      change that hides a fault"); "Each flow runs in its real place on every phone it has" (scenario "Android on
      both profiles"); "A lab/ push starts a try-out round ..." (scenario "a new Android flow"). Rows: F438 reds 2 to
      6, TF-033, TF-070, TF-101, TF-114.
      (a) Samples (all four `appId: com.mettleup.app`): apps/mobile/qa/tryout-samples/good.yaml = `launchApp` then
          `assertNotVisible: "Tryout sample words the app never shows"` (passes on any screen); bad.yaml = `#
          section: one` before `launchApp` and `assertVisible: "Tryout sample words the app never shows"`, then `#
          section: two` before `launchApp` and `tapOn:` with `id: "tryout-sample-no-such-id"`. The same two files
          under .maestro/ios/tryout-samples/. The builder runs every flow lint and the R-932 whole-run check (ci.yml
          step "Every phone flow is in the whole run (R-932)") on them and adds a case to test_tryout_workflow.py
          that no `*.yaml` glob of a whole run (scripts/ci/qa_shards.py) lists a tryout-samples file.
          Android hosting (the samples belong to no part): when lane_changed is true, tryout_soften.py inserts into
          the COPY's run-device-qa.sh, right before the line `if qa_runs uh; then` that follows the comment `# UH: a
          past workout logged from Calendar and saved, edited and saved, deleted (uat-h.yaml).`, the two lines
          `gate_flow tryoutgood tryout-samples/good.yaml || true` and `gate_flow tryoutbad tryout-samples/bad.yaml ||
          true`, and tryout_plan.py adds part `uh` to android_parts when the list is otherwise empty (an empty
          `only` would start a whole run). iPhone: the samples have no trial name, so the `ios-tryout` trial runs
          them (task 1.10 c). New case in test_tryout_soften.py: with lane_changed the copy's runner holds both
          lines and the repo's runner is unchanged.
      (b) Jobs: `plan` checks out with `fetch-depth: 0`, runs `python3 scripts/ci/tryout_plan.py > plan.json` and
          exposes android_parts, android_flows, ios_trials, ios_flows and lane_changed as outputs; `android-app` =
          `uses: ./.github/workflows/qa-device.yml` with `build_only: true`, `secrets: inherit`; `android-owner` and
          `android-default` = the same `uses:` with `only`, `profile`, `api: '34'`, `tryout: true`, `tryout_flows`,
          `app_key` (each `if:` the plan has Android flows); `ios` = `uses: ./.github/workflows/ios.yml` with `only`
          and `tryout_flows` (if the plan has iPhone flows); `report` downloads every try-out artifact, runs
          `python3 scripts/ci/tryout_mask.py`, `python3 scripts/ci/tryout_report.py` (summary to
          `$GITHUB_STEP_SUMMARY`) and `python3 scripts/ci/tryout_results.py add`, and fails when lane_changed is true
          and a sample verdict differs from the expected one.
      (c) Push branch lab/tryout-lane (the lane files changed, so the samples run). Proof, written under this task:
          run id; good.yaml "clean" on owner and default and on the big and small iPhone; bad.yaml "2 faults found,
          first at step T<n> (one)" naming both planted steps on each; the run name "Try-out (lab/tryout-lane)"; no
          ci.yml run for that push (`gh run list --branch lab/tryout-lane --workflow ci.yml` prints nothing).
      (d) Negative (scenario "a lane change that hides a fault"): on the same branch, commit a change to
          tryout_report.py that skips WARNED entries (the bad samples then read "clean"); the round must go red with
          the lane check naming bad.yaml. Revert that commit and push again. Proof = the red run id and the next
          green run id, written under this task.

- [ ] 1.17 F438 replay round: branch lab/replay-f438a with apps/mobile/qa/uat-rel-f438a-pick.yaml and
      .maestro/ios/f438a-pick.yaml as they were at f1ea21116; proof: the round's run id and report lines.
      Spec: "The try-out report names every fault in text first" (scenario "the pilot's faults in one round");
      "Try-out reds are counted apart" (scenario "a round with faults"). Rows: F438 reds 2 to 6 (and red 7 with A6's
      variants: scenario "the state a step saw").
      `git checkout f1ea21116 -- apps/mobile/qa/uat-rel-f438a-pick.yaml .maestro/ios/f438a-pick.yaml` plus the
      part's run-device-qa.sh lines from f1ea21116 (`git show f1ea21116 -- apps/mobile/qa/run-device-qa.sh` shows
      them), commit, push. Expected: the Android report reads "4 faults found, first at step ..." and names faults
      (a), (a2), (c) and (r), each with the words it wanted and what the screen showed; the summary holds no
      "PASSED"; no fault-log row is asked for. Write the run id and the four fault lines under this task, then delete
      the branch. A different count: write the report under "## Open from build" and stop.

## 2. A2 Try-out lane for code tests (.github/workflows, scripts/ci, apps/mobile/qa)

Built after section 1. The code job runs on ubuntu-latest in the cloud; nothing here runs npm on the laptop.

- [ ] 2.1 First A2 task, soft-check probe on lab/probe-soft (proof: the probe run's JSON report, recorded here): a
      configured soft `expect.poll` keeps a Playwright test going at the repo's Playwright version (design A2.3,
      A2.6).
      Spec: "A try-out round runs the code tests a change touches" (scenario "many failures in one round"). Rows:
      TF-081, TF-094 (a journey with 2 wrong checks shows both in one round).
      (a) Branch lab/probe-soft from the build branch (never merged; deleted at the end of this task). The ci.yml
          ignore line of task 1.2 is already on it, so the push starts no ci.yml run.
      (b) New scripts/ci/tryout_samples/panel/bad.sample.mjs, exactly one test with two planted failing checks
          already in their soft form (task 2.5 makes this rewrite; here it is written by hand):
          `import { test, expect } from '@playwright/test';` then `test('two planted checks', async () => {
          expect.soft(1, 'planted check one').toBe(2); await expect.configure({ soft: true }).poll(() => 1, {
          message: 'planted check two', timeout: 1000 }).toBe(2); });`
          and scripts/ci/tryout_samples/panel/playwright.samples.config.mjs: `export default { testDir: '.',
          testMatch: '*.sample.mjs', retries: 1 };` (retries 1 on purpose: the CLI flag below must win).
      (c) New .github/workflows/probe-soft.yml on that branch only: `on: push: branches: ['lab/probe-soft']`; one job
          on ubuntu-latest: checkout, actions/setup-node with the Node version ci.yml's `panel` job uses, `npm ci` in
          apps/dashboard, then in apps/dashboard `npx playwright test --config
          ../../scripts/ci/tryout_samples/panel/playwright.samples.config.mjs --retries=0 --reporter=json >
          probe.json || true`, then `cat probe.json`. No browser is installed: the test uses no page.
      (d) Push, end the turn, and read the finished run's log in a later turn (never wait in the foreground).
          Expected: the one test has `"retry": 0` in its single result, and its `errors` list holds 2 entries,
          "planted check one" and "planted check two".
      (e) Write under this task: "Soft probe result (<date time>): run <id>: errors 2|1|0; retries 0 yes|no". Delete
          the branch: `git push origin --delete lab/probe-soft`. Errors 2 and retries 0: go on with 2.2. Any other
          result: write it under "## Open from build" and stop.

- [ ] 2.2 The code plan: scripts/ci/tryout_plan.py fills the `code` key (design A2.1); proof: new cases in
      scripts/ci/test_tryout_plan.py.
      Spec: "A try-out round runs the code tests a change touches" (scenarios "a new unit test never run alone", "a
      type error in a new test", "new Worker tests", "an app change that affects old unit tests", "a panel journey
      whose screen changed", "a test-only change", "an untouched code test does not run"). Rows: TF-003, TF-004,
      TF-012, TF-020, TF-023, TF-025, TF-063, TF-066, TF-123, TF-132, TF-134 (each was a new or changed test never
      run alone).
      The key, exactly: `"code": {"typecheck": [<app>...], "unit": {<app>: [<test file>...]}, "unit_changed_src":
      {<app>: [<source file>...]}, "worker": [<test file>...], "panel": [<spec file>...], "journeys": [<J name>...]}`
      with app in `apps/mobile`, `apps/dashboard`.
      `typecheck`: every app with any changed file under it. `unit`: new or changed test files (UNIT_DIRS and
      UNIT_FILE in scripts/ci/flows_to_check.py [729-730]) plus every test file that reaches a changed source file
      (task 2.3's scanner), grouped by app. `unit_changed_src`: the changed non-test source files per app (the code
      job passes them to `vitest related`). `worker`: new or changed files, or files reaching a changed file, that
      match the globs of ci.yml's two `node --test` lines (`deploy/panel/*.test.mjs scripts/watch/*.test.mjs
      scripts/backup/*.test.mjs` [591] and `deploy/hq/*.test.mjs apps/hq/test/*.test.mjs` [596]). `panel`: changed
      `apps/dashboard/e2e/*.spec.mjs` files plus the "specs" list of `flows_to_check.py --json` (task 1.3).
      `journeys`: the "journeys" list of the same JSON.
      Test cases on hand-made inputs: a new apps/mobile/test/x.test.ts gives unit {apps/mobile: [it]} and typecheck
      [apps/mobile]; a changed deploy/panel/a.test.mjs gives worker [it]; a changed source file reached by 2 tests
      gives both; a test-only change gives that test and its app's typecheck only; a test that is not new, not
      changed and reaches no changed file is absent; a "specs" entry lands in panel and a "journeys" entry in
      journeys.

- [ ] 2.3 The import scanner: new scripts/ci/tryout_imports.py (design A2.2); proof: new test
      scripts/ci/test_tryout_imports.py.
      Spec: "A try-out round runs the code tests a change touches" (scenario "an app change that affects old unit
      tests"); "Try-out results are kept by exact versions" (scenario "a code test's result"). Rows: TF-016, TF-028.
      `reached(test_path, repo_root) -> set[str]`: reads static `import ... from '<p>'`, `export ... from '<p>'`,
      `require('<p>')` and `import('<p>')` with a literal string; resolves relative paths trying `.ts`, `.tsx`, `.js`,
      `.mjs`, then `/index.ts`, `/index.tsx`, `/index.js`, `/index.mjs`; resolves aliases from the app's
      tsconfig.json `compilerOptions.paths` and from `resolve.alias` in its vitest.config.ts (read as text with the
      regex `['"]([^'"]+)['"]\s*:\s*(?:path\.resolve\([^)]*['"]([^'"]+)['"]\)|['"]([^'"]+)['"])`); never follows a
      package under node_modules; walks transitively; returns repo paths.
      `result_key(test, reached, changed, app_key, vitest_only) -> dict` = `{"test": <blob>, "changed":
      {<path>: <blob>} of the changed files it reaches, "app_key": app_key}`; with `vitest_only` true, "changed"
      holds every changed file of the test's app (stricter, never looser).
      Test cases on a temp tree: each of the 4 import forms; `./a` resolving to a.ts and `./dir` to dir/index.ts; a
      tsconfig alias `@/x` and a vitest alias; a node_modules import not followed; A imports B imports C gives
      {B, C}; a template-string import is not found; result_key of the same inputs gives the same dict for branch
      names lab/x and land/x (the key holds no branch).

- [ ] 2.4 Code-test results (design A2.2 "Result key", A2.5): scripts/ci/tryout_results.py records for kinds
      typecheck, unit, worker, panel and journey; proof: new cases in scripts/ci/test_tryout_results.py.
      Spec: "Try-out results are kept by exact versions" (scenario "a code test's result"); "Try-out reds are
      counted apart" (scenario "the next round"). Rows: none of its own (A4's gate reads it).
      A code record's `file_ids` = `result_key(...)["changed"]` plus the test's own blob; `app_key` = the app's key
      from scripts/ci/app_key.py (task 3.1) for apps/mobile; for apps/dashboard and the Worker tests it is the blob
      ids of the app folder's package-lock.json and tsconfig.json joined by ","; `maestro`, `image` and `runtime` are
      "" for code kinds. Test cases: a unit record matches a lookup with the same ids from another branch; a changed
      reached source blob gives no match; round 2 of the same test reads "round 2".

- [ ] 2.5 Every panel check soft in the job's checkout: new scripts/ci/tryout_soft_specs.py `<files>` (design A2.3);
      proof: new test scripts/ci/test_tryout_soft_specs.py.
      Spec: "A try-out round runs the code tests a change touches" (scenarios "many failures in one round", "a panel
      journey whose screen changed"). Rows: TF-060, TF-081, TF-094.
      Rewrites only the files given, in place: `(?<![\w.$])expect\((?!\s*\))` becomes `expect.soft(`, and
      `expect.poll(` becomes `expect.configure({ soft: true }).poll(`. Prints `soft checks: <n> rewrites in <m>
      files`. Never touches apps/dashboard/e2e/support.mjs or any file not named.
      Test cases: `await expect(page).toHaveURL(x)` becomes soft; `expect.poll(() => n)` becomes the configured soft
      poll; `const expected = expect()` is unchanged; `expect.soft(` and `expect.objectContaining(` are unchanged;
      over every spec file under apps/dashboard/e2e and apps/dashboard/e2e-live (copied to a temp folder) the
      rewrite count equals the count of the regex's matches, and no output holds `expect.soft.soft` or
      `expect.soft.poll`. Write the measured counts under this task (design's 18 Dec record: 131 files, 5,213
      rewrites, 18 `expect.soft(`, 117 `expect.poll(`, 4 `expect.objectContaining(`).

- [ ] 2.6 Cross-role journeys soft, proof by the new test scripts/ci/test_tryout_journeys.py:
      .github/workflows/qa-journeys.yml inputs and apps/mobile/qa/run-journeys.sh (design A2.4).
      Spec: "A try-out round runs the code tests a change touches" (scenario "a panel journey whose screen
      changed"); "The runs around the try-out keep working" (scenario "still works: the nightly"). Rows: TF-060,
      TF-081, TF-094.
      (a) qa-journeys.yml `workflow_call:` [26] gains inputs `only` (string, default "") and `soft` (boolean,
          default false), passed to the run step as env `XJ_ONLY: ${{ inputs.only }}` and `XJ_SOFT: ${{ inputs.soft
          && '1' || '' }}`.
      (b) run-journeys.sh: `JOURNEYS="J1 J2 J3 J4 J5 J6"` [57] becomes `JOURNEYS="${XJ_ONLY:-J1 J2 J3 J4 J5 J6}"`
          followed by `JOURNEYS="${JOURNEYS//,/ }"`; after `declare -A JFAIL=()` [62] add `declare -A JSOFT=()`. In
          `step()` [68-93]: when `XJ_SOFT` is 1, a failed step logs FAILED, appends to `JSOFT[$j]` and does not set
          `JFAIL[$j]`; while `JSOFT[$j]` is set, every later step of that journey logs its line with " (after a failed
          step)" at the end. The blocked-journey rule (`[ -n "${JFAIL[$j]:-}" ] || JFAIL[$j]="step $n (blocked:
          $why)"` [98] and the checks before it) reads `JSOFT` as well as `JFAIL`. With XJ_SOFT empty the script
          behaves exactly as today.
      (c) The admin steps of a soft run use the task 2.5 rewrite of their e2e-live specs: in run-journeys.sh, when
          XJ_SOFT is 1, run `python3 "$QA_DIR/../../../scripts/ci/tryout_soft_specs.py" <each e2e-live spec the
          journeys run>` once before the first journey.
      test_tryout_journeys.py (runs bash): extracts `step()` from the script, stubs `log` and the step command, and
      checks: with XJ_SOFT=1 a failing step then a passing step logs FAILED then the second step with "(after a
      failed step)" and JFAIL stays empty; with XJ_SOFT empty the second step is SKIPPED as today; XJ_ONLY="J4"
      gives JOURNEYS "J4"; XJ_ONLY="J2,J4" gives "J2 J4".

- [ ] 2.7 The code report (design A2.5): scripts/ci/tryout_report.py `--code <dir>`; proof: new cases in
      scripts/ci/test_tryout_report.py with fixtures in scripts/ci/tryout_fixtures/code/.
      Spec: "A try-out round runs the code tests a change touches" (scenarios "a type error in a new test", "many
      failures in one round", "new Worker tests"); "The try-out report names every fault in text first" (scenario
      "green with warnings is not a pass"). Rows: TF-004, TF-012, TF-063.
      Adds a "Code tests" part to tryout-report.md: every type error (`file:line` and message, from tsc's text
      output), every failing vitest case (file, test name, first line of the message, and the time zone of the run:
      "no TZ", "Asia/Kolkata" or "America/New_York"), every failing node test case (from its junit file), every
      failing soft check (spec, test, check, message, from the Playwright JSON), every failed journey step (from
      the journey log lines holding FAILED), and "stopped at <action>" for a test that ended on a failed action.
      Verdicts per test, exactly: "clean", "<N> failing", "not tried (machine)" (npm ci or the build failed). Never
      "PASSED". Fixtures (hand-made, small): a tsc output with 2 errors; a vitest JSON with 2 failing cases in one
      file; a junit file with 3 failing node cases; a Playwright JSON with one test holding 2 soft errors; a journey
      log with one FAILED step and one "(after a failed step)" line. Each gives every item named, and the counts 2,
      2, 3, 2, 1.

- [ ] 2.8 Wire jobs `code` and `journeys` in .github/workflows/qa-tryout.yml and run the code samples (proof: a
      real round's run id on lab/tryout-code; design A2.1, A2.6).
      Spec: "A try-out round runs the code tests a change touches" (every scenario); "The try-out lane proves itself
      on every change to it" (scenario "the samples on a lane change"). Rows: TF-003, TF-004, TF-012, TF-020,
      TF-023, TF-025, TF-063, TF-066, TF-123, TF-132, TF-134.
      (a) Samples outside every CI glob: scripts/ci/tryout_samples/unit/good.sample.ts (one passing case) and
          bad.sample.ts (2 failing cases: `expect(1).toBe(2)` named "planted case one" and `expect('a').toBe('b')`
          named "planted case two"), with scripts/ci/tryout_samples/vitest.samples.config.ts including
          `**/*.sample.ts` only; scripts/ci/tryout_samples/panel/good.sample.mjs (one passing check) and the
          bad.sample.mjs of task 2.1 written in the NORMAL form (`expect(1, 'planted check one').toBe(2)` and `await
          expect.poll(...)`), so the lane's own rewrite (task 2.5) must make both soft. In
          playwright.samples.config.mjs delete `retries: 1` (keep testDir and testMatch).
      (b) Job `code` (needs plan, `if:` the code key is non-empty or lane_changed): checkout with `fetch-depth: 0`;
          for each app in typecheck or unit, the same setup and `npm ci` steps as ci.yml's `mobile` job (apps/mobile)
          or `panel` job (apps/dashboard); `npm run typecheck > tsc-<app>.txt || true`; `npx vitest related --run
          <unit_changed_src> --reporter=json --outputFile=related.json`; `npx vitest run <unit files and related
          files> --retry=0 --reporter=json --outputFile=vitest-<tz>.json` three times in apps/mobile (no TZ,
          `TZ=Asia/Kolkata`, `TZ=America/New_York`) and once in apps/dashboard; `node --test
          --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit
          --test-reporter-destination=node-junit.xml <worker files>`; for panel specs, the build steps of ci.yml's
          `journeys` job (from "Build (dashboard/CRM)" [663] to the step before its test run), then `python3
          scripts/ci/tryout_soft_specs.py <panel files>`, then `npx playwright test <panel files> --retries=0
          --reporter=json > pw.json`. When lane_changed: also the unit samples (`npx vitest run --root
          ../../scripts/ci/tryout_samples --config ../../scripts/ci/tryout_samples/vitest.samples.config.ts` from
          apps/mobile) and the panel samples (soft rewrite, then the samples config with `--retries=0`). Every
          command ends `|| true`; the job uploads all outputs as artifact `tryout-code` (retention 7 days).
      (c) Job `journeys` (needs plan, `if:` the journeys list is non-empty) = `uses:
          ./.github/workflows/qa-journeys.yml` with `only: <the list joined by ",">`, `soft: true`, `secrets:
          inherit`.
      (d) The report job also downloads `tryout-code` and runs `tryout_report.py --code`; with lane_changed it fails
          unless good samples read "clean", bad.sample.ts reads "2 failing" naming both planted cases and
          bad.sample.mjs reads "2 failing" naming both planted checks in one test.
      (e) Push lab/tryout-code with the samples changed. Proof written under this task: run id and the four sample
          verdicts above. Then a second push of the same branch adds a new test
          apps/mobile/test/tryout-proof.test.ts holding one type error and one failing case: the round lists the type
          error (file:line) and the failing case in one report (scenarios "a new unit test never run alone", "a type
          error in a new test"). Remove that file in the next commit, then delete the branch.

- [ ] 2.9 Replays of the code selection rows through tryout_plan.py: TF-016, TF-028, TF-060, TF-081, TF-094; proof:
      the replay record written under this task (row, run, base, head, the test or journey the plan printed).
      Spec: "A try-out round runs the code tests a change touches" (scenarios "an app change that affects old unit
      tests", "a panel journey whose screen changed").
      The same method as task 1.5 (run id from docs/qa/test-faults.jsonl, head sha and created time from `gh api
      repos/aucksy/ForgeAI/actions/runs/<run> --jq '.head_sha+" "+.created_at'`, base from main at that time, a temp
      worktree of the sha with the built scripts/ci/tryout_plan.py, scripts/ci/tryout_imports.py and
      scripts/ci/flows_to_check.py copied in, `python scripts/ci/tryout_plan.py --base $B --head <sha>
      --no-history`). Expected: TF-016 and TF-028: the unit test named in the row's "what" is in `code.unit`;
      TF-060: the journey of that row in `code.journeys`; TF-081 and TF-094: J4 in `code.journeys` (design A2.1). A
      row whose test or journey is absent: write it under "## Open from build" and stop.

## 3. A3 Kept app and pinned tools (.github/workflows, .github/actions, scripts/ci)

Built third (after sections 5 and 6), before section 1. Pilot minutes it saves on a test-only round: Android build
20.2 of 73.3 minutes, iPhone build 31.5 of 117.7 (about 51 machine minutes a round). Replayed rows: none (design
replay table: A3 saves minutes, it stops no faulty red).

- [ ] 3.1 One key script for both phones: new scripts/ci/app_key.py (design A3.1); proof: new test
      scripts/ci/test_app_key.py, red before, green after.
      Spec: "Each phone's app key covers everything that builds that app" (scenarios "a test-only change reuses the
      Android app", "a test-only change reuses the iPhone app", "a stand-in list change rebuilds the Android app",
      "an app change").
      `python3 scripts/ci/app_key.py <android|ios> "<image string>"` prints the key. It imports `app_input`,
      `key_of` and `build_section` from scripts/ci/ios_app_key.py (that file and its callers stay unchanged, so
      scripts/ci/test_r874_test_guards.py stays green). `android`: files = `git ls-files` filtered by `app_input`
      (the same gathering as ios_app_key.py's `main`); workflow section = the text of
      .github/workflows/qa-device.yml from the line `  build:` up to (not including) the line `  device-qa:` (it
      holds the `qaStandIns` list); image = the argument. The job passes `"$ImageOS $ImageVersion $(java -version
      2>&1 | head -1)"`. `ios`: exactly what ios_app_key.py prints for the same argument.
      Test cases (pure, on hand-made file dicts and section texts): a change under apps/mobile/qa/ or
      apps/mobile/test/ keeps the Android key; a change under apps/mobile/src/ moves it; adding a name to the
      `qaStandIns` list inside the section moves it; another image string moves it; for `ios`, app_key.py and
      ios_app_key.py print the same key for the same input.

- [ ] 3.2 Trial switches in one table: new scripts/ci/ios_switches.py and .github/workflows/ios.yml (design A3.1);
      proof: new test scripts/ci/test_ios_switches.py.
      Spec: "Each phone's app key covers everything that builds that app" (scenario "a trial switch change rebuilds
      the iPhone app"); "Each flow runs in its real place on every phone it has" (scenario "still works: the 21
      iPhone trial names").
      (a) ios.yml top-level `env:` gains `TRIAL_SWITCHES: "ios-r950:memberPlan ios-r1014:memberPlan"`.
      (b) `python3 scripts/ci/ios_switches.py "$ONLY"` splits ONLY on commas and spaces, drops empty names, and
          prints the switches of the named trials from TRIAL_SWITCHES, sorted, unique, joined by ",", or nothing.
      (c) ios.yml [154] `case "${ONLY:-}" in *,ios-r950,*|*,ios-r1014,*) img="$img +memberPlan" ;; esac` becomes
          `sw=$(python3 scripts/ci/ios_switches.py "${ONLY:-}"); [ -n "$sw" ] && img="$img +$sw"` (a trial with no
          switch keeps today's key exactly).
      (d) ios.yml [226]: the `qaStandIns` line's `+ (['memberPlan'] if (',ios-r950,' in o ...)` part becomes `+ [s
          for s in os.environ.get('TRIAL_SW', '').split(',') if s]`, and that step's run first does `export
          TRIAL_SW="$(python3 scripts/ci/ios_switches.py "${ONLY:-}")"`.
      Test cases: "ios-r950" gives "memberPlan"; ",ios-r950,ios-r1014," gives "memberPlan"; "ios-r942" gives
      nothing; "" gives nothing; ios.yml has no `memberPlan` and no other stand-in name from TRIAL_SWITCHES on a
      non-comment line outside the TRIAL_SWITCHES line; for each of the 21 trial names the key's image part equals
      what today's `case` line gives (still works).

- [ ] 3.3 Finding a kept app from any branch: new scripts/ci/kept_app.py, .github/workflows/qa-device.yml `build`,
      .github/workflows/ios.yml `build` (design A3.2); proof: new test scripts/ci/test_kept_app.py.
      Spec: "Each phone's app key covers everything that builds that app" (scenarios "an app built on another
      branch", "no kept app", "a test-only change reuses the Android app", "a test-only change reuses the iPhone
      app").
      (a) `python3 scripts/ci/kept_app.py find <artifact name>` calls `GET
          /repos/{GITHUB_REPOSITORY}/actions/artifacts?name=<name>&per_page=20` with GITHUB_TOKEN, skips expired
          artifacts, and prints the `workflow_run.id` of the newest one (by `created_at`), or nothing; exit 0 both
          ways.
      (b) qa-device.yml `build:` gains two first steps after checkout: "App key" (`echo "key=$(python3
          scripts/ci/app_key.py android "$ImageOS $ImageVersion $(java -version 2>&1 | head -1)")" >>
          "$GITHUB_OUTPUT"`, id `appkey`; when `inputs.app_key` is set it is used as is) and "Find a kept app" (id
          `kept`: `run_id=$(python3 scripts/ci/kept_app.py find "qa-apk-${{ steps.appkey.outputs.key }}")`; it
          writes `src=artifact` and `run_id=<that id>` to `$GITHUB_OUTPUT` when found, else `src=none` and
          `run_id=${{ github.run_id }}`). Then "Kept app from main's cache" (id `kcache`, `if: steps.kept.outputs.src
          == 'none'`): `actions/cache/restore@v4`, key `qa-apk-<key>`, path `qa.apk`. Every later build step gets
          `if: steps.kept.outputs.src == 'none' && steps.kcache.outputs.cache-hit != 'true'`. The job's `outputs:`
          gain `app_key` (the key) and `app_run_id` (`steps.kept.outputs.run_id`). "Hand the APK to the shards"
          uploads `name: qa-apk-${{ steps.appkey.outputs.key }}` (retention 3 days, as today) with `if:
          steps.kept.outputs.src != 'artifact'`, and a new step `actions/cache/save@v4` (key `qa-apk-<key>`, path
          `qa.apk`) runs only `if: github.ref == 'refs/heads/main' && steps.kept.outputs.src == 'none' &&
          steps.kcache.outputs.cache-hit != 'true'`. When src is artifact, the "Find a kept app" step writes the
          summary line `APK reused from run <run_id> (artifact qa-apk-<key>)`.
      (c) device-qa "Get the APK built for this run": `name: qa-apk-${{ needs.build.outputs.app_key }}`, `run-id:
          ${{ needs.build.outputs.app_run_id }}`, `github-token: ${{ github.token }}`; the device-qa job gets
          `permissions: actions: read` added to what it has. "Same APK as every other shard" stays unchanged.
      (d) Impact found while planning (not in design A3.2): .github/workflows/store-shots.yml (3 steps) and
          .github/workflows/watch-lock.yml (1 step) download `name: qa-apk` from an earlier Device QA run. Each
          becomes `pattern: qa-apk*` with `merge-multiple: true` (same path as today), so a run id from a Device QA
          run that built still works; a Device QA run that reused an app holds none, and its summary line above
          names the run to pass instead.
      (e) ios.yml: before the cache restore [162], a step "Find a kept app" runs `kept_app.py find "$APP_KEY"`
          (APP_KEY is already `ios-app-<key>`, [156]) and, when found, downloads it with
          `actions/download-artifact@v4` (`run-id`, `github-token`) into the path the cache restore fills, and sets
          the same output the cache restore's hit sets, so the build steps skip as on a cache hit; the cache save
          [314] gets `if: github.ref == 'refs/heads/main'`; a new `actions/upload-artifact@v4` step `name: ${{
          env.APP_KEY }}`, `retention-days: 3`, on every branch, right after the save.
      test_kept_app.py: kept_app.py with a fake API response (2 live, 1 expired) prints the newest live run id;
      with none prints nothing and exits 0; qa-device.yml's build job holds the 2 new steps in that order, every
      later build step holds the `src == 'none'` and cache-hit conditions, the outputs hold app_key and app_run_id; ios.yml's
      cache save holds the main-only condition and the upload step exists; store-shots.yml and watch-lock.yml hold
      no `name: qa-apk` and hold `pattern: qa-apk*`.

- [ ] 3.4 The cache stays under 10 GB, proof by the new test scripts/ci/test_cache_budget.py:
      .github/workflows/preview.yml, .github/workflows/land.yml and new scripts/ci/cache_budget.py (design A3.3).
      Spec: "The shared cache stays under 10 GB" (scenarios "a branch lands", "a Gradle cache on a branch", "the
      budget is reached", "after the build", "still works: main's Gradle cache").
      (a) preview.yml: delete `cache: gradle` [65]; add `actions/cache/restore@v4` before the Gradle build with
          paths `~/.gradle/caches` and `~/.gradle/wrapper`, key `gradle-${{ runner.os }}-${{
          hashFiles('apps/mobile/android/**/*.gradle*', 'apps/mobile/android/gradle/wrapper/gradle-wrapper.properties')
          }}`, restore-keys `gradle-${{ runner.os }}-`; after the build, `actions/cache/save@v4` with the same key
          and paths, `if: github.ref == 'refs/heads/main'`, then `python3 scripts/ci/cache_budget.py` (env GH_TOKEN,
          the job gets `actions: write`).
      (b) ios.yml: after its main-only cache save (task 3.3 e), `python3 scripts/ci/cache_budget.py` with
          `actions: write`.
      (c) land.yml job `land`: a new step after "Land what is green": `python3 scripts/ci/cache_budget.py
          --drop-landed` (land.yml already has `actions: write`).
      (d) cache_budget.py: reads `gh cache list --limit 1000 --json id,key,ref,sizeInBytes,createdAt`. Pure
          `to_delete(caches, limit=9.5e9) -> list[id]`: when the total is at least 9.5 GB, the kept apps (`key`
          starting `ios-app-` or `qa-apk-`) oldest first until the total is under 9.5 GB; never the newest `gradle-`
          cache on refs/heads/main and never a `setup-node` npm cache on refs/heads/main. Pure `landed(caches,
          heads) -> list[id]` for `--drop-landed`: every cache whose ref is `refs/heads/land/<x>` where land/<x> is
          not in `git ls-remote --heads origin 'land/*'`, or its head is an ancestor of origin/main. Deletes with `gh
          cache delete <id>` and prints `cache: <total GB> GB after deleting <n>`.
      Test cases with a fake list: 10.7 GB with 67 `ios-app-` entries deletes the oldest kept apps until under 9.5
      GB and never main's newest gradle cache; 8 GB deletes nothing; a cache on refs/heads/land/x whose branch is
      gone is in `landed`, one on refs/heads/land/y still open is not; preview.yml holds no `cache: gradle` and its
      save step holds the main-only condition.
      Live proof after this change lands (his normal rule on live proof): the first preview.yml run on main after
      landing; quote its "Cache saved" line, then `gh cache list --ref refs/heads/main --key gradle-` and the total
      of `gh cache list --limit 1000 --json sizeInBytes` (under 10 GB), each with its date and time, under this task.

- [ ] 3.5 Maestro pinned: new .github/actions/install-maestro/action.yml used by 6 workflows (design A3.4); proof:
      new test scripts/ci/test_tool_pins.py.
      Spec: "Maestro is pinned and every run records its versions" (scenarios "one version everywhere", "a version
      bump"); "The try-out lane proves itself on every change to it" (scenario "the samples on a lane change").
      (a) action.yml (composite): input `version` with default = the pin; steps: `for i in 1 2 3; do curl -fLs
          "https://get.maestro.mobile.dev" | MAESTRO_VERSION="${{ inputs.version }}" bash && [ -x
          "$HOME/.maestro/bin/maestro" ] && break; sleep 10; done`, then `echo "$HOME/.maestro/bin" >>
          "$GITHUB_PATH"`, then `echo "MAESTRO_VERSION_USED=$("$HOME/.maestro/bin/maestro" --version | tail -1)" >>
          "$GITHUB_ENV"`.
      (b) The pin: at build time run `gh api repos/mobile-dev-inc/maestro/releases/latest --jq .tag_name`, strip a
          leading "cli-" or "v", and write that x.y.z as the default. Write the value and the date under this task.
      (c) Replace the install step in each of the 6 workflows with `uses: ./.github/actions/install-maestro` (each
          after its checkout step): ios.yml [643], qa-conditions.yml [249], qa-device.yml [267], qa-journeys.yml
          [115], store-shots.yml [80], watch-lock.yml [64]; keep each workflow's own PATH line only when the action's
          PATH line does not cover it.
      test_tool_pins.py: no file under .github/workflows holds `get.maestro.mobile.dev`; every workflow that runs
      `maestro ` in a run line uses `./.github/actions/install-maestro`; the action's default matches
      `^\d+\.\d+\.\d+$`.

- [ ] 3.6 Versions recorded in every run, proof by the new test scripts/ci/test_versions_note.py and task 3.7's
      run summaries: .github/workflows/qa-device.yml, .github/workflows/ios.yml, new scripts/ci/versions_note.py
      (design A3.4).
      Spec: "Maestro is pinned and every run records its versions" (scenarios "a system image moves", "versions in
      every run"); "Try-out results are kept by exact versions" (scenario "other versions").
      `python3 scripts/ci/versions_note.py --maestro "$MAESTRO_VERSION_USED" --image "<image line>" --runtime
      "<runtime>" --out versions.json` writes `{"maestro": ..., "image": ..., "runtime": ...}` and appends one
      summary line `Versions: Maestro <m>; image <i>; runtime <r>` to `$GITHUB_STEP_SUMMARY`. qa-device.yml
      device-qa: image = the `system-images;android-<api>;google_apis;x86_64` line with its revision from
      `sdkmanager --list_installed` plus `adb shell getprop ro.build.fingerprint`, runtime = ""; it runs right
      after the emulator boots, and versions.json goes into the qa-out artifact. ios.yml flows: runtime = the
      identifier and build version of the runtime the job picks [857-864] from `xcrun simctl list runtimes -j`,
      image = `"$ImageOS $ImageVersion"` plus `xcodebuild -version | head -1`; same file and line. The result
      record (task 1.13) reads versions.json. Test cases: the 3 keys always present (empty string when unknown);
      the summary line's exact form.

- [ ] 3.7 Proof rounds for the kept app: branch lab/tryout-keptapp; proof: 2 run ids each for Android and iPhone,
      with build minutes, written under this task.
      Spec: "Each phone's app key covers everything that builds that app" (scenarios "a test-only change reuses the
      Android app", "a test-only change reuses the iPhone app", "an app built on another branch"); "Maestro is
      pinned and every run records its versions" (scenario "versions in every run").
      The branch's first commit is the ci.yml ignore edit of task 1.2 (a), so its pushes start no ci.yml run.
      Before section 1 exists, use dispatches: `gh workflow run qa-device.yml --ref lab/tryout-keptapp -f only=uh -f
      api=34 -f profile=default` and `gh workflow run ios.yml --ref lab/tryout-keptapp -f only=ios-r942` (a trial
      with no switch). Round 1 builds (no kept app) and uploads `qa-apk-<key>` and `ios-app-<key>`. Then commit a
      comment-only change to apps/mobile/qa/uat-h.yaml and dispatch both again: the build job prints "APK reused
      from run <round 1 id>" and its build steps are skipped (build minutes under 2 against about 20 and 31). Both
      runs' summaries hold the "Versions:" line. Delete the branch after. Any other result: write it under "## Open
      from build" and stop.

## A4-A6 (next helper)

The next planning helper writes sections 4 (A4), 5 (A5) and 6 (A6) here, then the closing tasks (land/ push and
the GitHub Actions result, UAT by lane, the fresh-eyes review, openspec-verify-change by a fresh agent writing
verify.md), all above "## Open from build".

## Open from build
