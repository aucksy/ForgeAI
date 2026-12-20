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
<noreply@anthropic.com>`. Every commit SUBJECT names R-1099 and no other id (`R-1099 12a <part>: <what>`); other ids
(F406, F438, TF-..., R-874, R-895 and the like) go in the body only, because scripts/ci/card_check.py asks a card for
every R-<n> in the subject of a commit that touches apps/ (review input a). Stage by path, never `git add -A`. Commit
each new test file before the code it tests (the test is red first: ModuleNotFoundError or a failed case), then the
code (green).

Every new `scripts/ci/test_*.py` file gets its own line in .github/workflows/ci.yml, right after the line
`python3 -m unittest discover -s scripts/ci -p 'test_stale_flow_words.py'` [198], in the same form:
`python3 -m unittest discover -s scripts/ci -p '<file name>'`.

PyYAML note for every workflow test: `yaml.safe_load` reads the key `on:` as the boolean True, so a test reads
`wf.get("on", wf.get(True))`.

## Owner decision (20 Dec 2026): gate first

Owner yes: "Yes, gate first" (20 Dec 2026, in the testing chat, after: the gate rule is simple; why does it need so much testing?).
Order from now: (1) land the gate branch land/r1099-12a-gate (tasks 2.6, 2.9, 4.1-4.10) once its whole Android try-out is clean;
(2) the 7.3 proofs: PASS (a try-out passes, the robot lands it) and REFUSE (the TF-174 BodyPartCard.tsx case is refused);
(3) the next small change: preview/ and combined-branch pushes need the affected phone parts green, the plan-stage list of old tests,
and the family sweep check; it replaces the R-895 changed-lines-only fail. Every other open task here is PAUSED until those are on main.

## 0. Start

- [x] 0.1 Make a fresh worktree of origin/main on branch land/new-flow-preflight (never D:\Apps\ForgeAI\Codebase) and
      copy openspec/changes/new-flow-preflight/ from origin/plan/c12-new-flow-preflight into it unchanged. Proof:
      `git diff --stat origin/plan/c12-new-flow-preflight -- openspec/changes/new-flow-preflight` prints nothing, and
      `git merge-base --is-ancestor 52bd83bdd HEAD` exits 0.
      landing-train must be archived on main before 12a is archived (design Context, "Archive order"); building may
      start before that. From here on every commit subject names R-1099 only; other ids go in the body (tasks
      header "Commit"; review input a).
      Proof (18 Dec 2026, A5 builder): worktree of origin/main 98bd217af on branch land/c12a-a5 (the branch name the
      A5 build brief gives); `git diff --stat origin/plan/c12-new-flow-preflight -- openspec/changes/new-flow-preflight`
      printed nothing. Note: 52bd83bdd is a commit of the plan branch only, so `git merge-base --is-ancestor 52bd83bdd
      HEAD` exits 1 on any main worktree; the plan's code base is main 6a3e96cc9 (`git merge-base 52bd83bdd
      origin/main`), and `git merge-base --is-ancestor 6a3e96cc9 HEAD` exits 0.

- [x] 0.2 The card: docs/changes/R-1099.json does not exist on main (checked 18 Dec 2026), so create it by copying
      docs/changes/_TEMPLATE.json and setting exactly: `"id": "R-1099"`, `"title": "A new or changed test proves
      itself in a try-out before any shared run (12a)"`, `"lane": "full"`, `"family": "a new or changed test met its
      first run inside a shared run"`, `"approved_by": "\"Yes, go\" (2026-12-18 13:36 UTC)"`, `"status":
      "active"`, `"screens": []`, `"neighbour_screens": []`, every other key as in the template. Commit it alone
      (subject `R-1099 12a card`). Proof, pasted under this task: `python scripts/ci/card_check.py --base "$(git
      merge-base origin/main HEAD)" --head HEAD` run locally (git and Python only, seconds) exits 0.
      Proof (18 Dec 2026): card committed alone in commit e71a310fe "R-1099 12a card"; card_check printed "No Gaps card
      check: 303 card(s), 248 open, 0 problem(s)." and exited 0.

- [x] 0.3 card_check asks a card only for an id the commit claims (review input a): scripts/ci/card_check.py
      `commits_needing_cards` [581]; proof: scripts/ci/test_card_check.py updated in the SAME commit, red before
      (the new cases), green after.
      Change: after `ids = ...` from the subject, a commit passes when at least one of its ids has a card
      (`any(f"R-{n}" in cards for n in ids)`); only when none has a card, it gets today's line `commit <sha> names
      R-<n> and changes app files (e.g. <file>) but docs/changes/R-<n>.json does not exist` for each id. This
      replaces the every-id rule (a subject that also named an old row id failed although its own card exists).
      The docstring gains "a commit passes when at least one id in its subject has a card (12a input a)". The
      no-id line and the `_claimed_by` path stay unchanged; `release_code_ids` is unchanged (an id with no card has
      no card to judge).
      test_card_check.py, class `Commits`: new case "R-1099 R-874: x" changing apps/mobile/x.ts with cards
      {"R-1099"} gives []; new case "R-2001 R-2002: x" with no cards gives 2 lines naming R-2001 and R-2002; the
      existing cases (`test_new_id_with_app_files_needs_card`, `test_app_change_with_no_id_or_old_id_fails`,
      `test_id_only_in_body_does_not_count`, `test_docs_tooling_and_carded_pass`) stay unchanged and green. Run it
      once locally: `python -m unittest discover -s scripts/ci -p 'test_card_check.py'`.
      Proof (18 Dec 2026): with the 2 new cases and the old code: "Ran 89 tests ... FAILED (failures=1)"
      (test_one_carded_id_in_the_subject_is_enough); with the change: "Ran 89 tests ... OK".

## 1. A1 Try-out lane for phone tests (.github/workflows, scripts/ci, apps/mobile/qa, .maestro/ios)

Built after A3 (section 3): the kept app and the install-maestro action exist when these tasks start.

- [x] 1.1 First A1 task, probe on lab/probe-wrap (proof: the probe run's commands.json, recorded here): Maestro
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
      (e) Commit (b) to (d), push lab/probe-wrap, then start the run through the dispatcher (the start guard
          refuses `gh workflow run qa-device...`; review find 7):
          `python scripts/ci/qa_dispatch.py --ref lab/probe-wrap --only uh --profile default` (api 34 is its default).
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
      Probe result (19 Dec 2026 02:53 IST): run 50390361403: label written yes; optional + when + label on an inline runFlow
      work yes; the 4th step skipped yes. Entries read: T1 COMPLETED; T2, T3, T4 WARNED, each followed by a depth-1 FAILED
      entry `Assertion is false: "Tryout probe words the app never shows" is visible`; T5 SKIPPED; T6 WARNED after the
      section reset, with a depth-1 FAILED entry `Element not found: Id matching regex: tryout-probe-no-such-id` (the
      old-find form). The run itself ended "success" (every wrapper is optional). The failed child's `metadata.artifacts`
      lists SCREEN_HIERARCHY and SCREENSHOT paths relative to the flow's output folder. Copied to
      scripts/ci/tryout_fixtures/probe-commands.json; lab/probe-wrap deleted. No probe fallback needed.

- [x] 1.2 Trigger and name: new .github/workflows/qa-tryout.yml and the ci.yml ignore line; proof: new test
      scripts/ci/test_tryout_workflow.py, red before (no file), green after.
      Spec: "A lab/ push starts a try-out round for the phone tests it touches" (scenarios "a lab/ push makes no build
      check the robot could count", "a new Android flow"); "The runs around the try-out keep working" (scenario
      "still works: the build check on shared branches"). Rows: TF-031 (the round runs before any shared run).
      (a) ci.yml: `branches: ['**']` [11] becomes `branches: ['**', '!lab/**', '!try/**']` (one key; GitHub refuses
          `branches` with `branches-ignore`).
      (b) qa-tryout.yml top: `name: Try-out`; `on: push: branches: ['lab/**']` and no other trigger (no
          `workflow_dispatch`: a dispatch on main would make a red "Try-out" run on main; review find 14);
          `run-name: ${{ format('Try-out ({0})', github.ref_name) }}`; `concurrency: group: tryout-${{ github.ref
          }}` with `cancel-in-progress: true`; top-level `permissions: contents: read, actions: read`. Jobs, in this
          order: `plan`, `android-app` (needs plan), `android-owner` and `android-default` (both need android-app),
          `ios` (needs plan), `code` (needs plan), `report` (needs all, `if: ${{ !cancelled() }}`, so a round
          stopped by a newer push writes no record; `permissions: contents: write, actions: read`). Every job that
          calls a workflow (`android-app`, `android-owner`, `android-default`, `ios`, and task 1.18's
          `android-whole-owner` and `android-whole-default`) gets its own `permissions: actions: write, contents:
          write`: GitHub refuses a called job that asks more than its caller grants, and the called jobs ask
          `actions: write` (qa-device.yml device-qa and tell-robot, ios.yml tell-robot, task 3.4 (b)) and `contents:
          write` (task 4.4 (e)). This task writes the job shells with `runs-on: ubuntu-latest` and one `run: echo
          "<job> (filled by task 1.16)"` step each; task 1.16 fills them.
      (c) test_tryout_workflow.py cases: run-name holds "Try-out ({0})" and none of "Device QA (", "(partial",
          "iPhone trial"; the `on:` keys are exactly `["push"]`; ci.yml push branches equal `['**', '!lab/**',
          '!try/**']`; ci.yml has no `branches-ignore`; the group starts "tryout-" and cancel-in-progress is true;
          `report`'s `if:` is `${{ !cancelled() }}`; of the jobs that hold no `uses:`, only `report` has
          `contents: write`; a branch matcher written with fnmatch (`**` = any characters) says main, land/x and
          preview/x still match ci.yml and lab/x and try/x do not.
      (d) New test scripts/ci/test_called_rights.py (its own ci.yml line, header rule), red before qa-tryout.yml
          grants the rights, green after. For every workflow under .github/workflows, every job with `uses:
          ./.github/workflows/<x>.yml`: granted = that job's `permissions:` (else the caller's top-level
          `permissions:`); for every job of `<x>.yml`, asked = its own `permissions:` (else `<x>.yml`'s top-level
          `permissions:`; neither = asks nothing). Levels none < read < write; `read-all` / `write-all` set every
          scope. The test fails naming `<caller> job <j> -> <x>.yml job <k>: asks <scope>: <level>, granted
          <level>` for any scope asked above what is granted. Cases on temp workflow texts: a caller granting
          `actions: read` to a called job asking `actions: write` fails with that line; granting `actions: write`
          passes; the real files pass (release-apk.yml -> play-upload.yml stays green). Replaces: finding the
          refusal in the first real round (review find 1).
      Proof (19 Dec 2026): test_tryout_workflow.py before qa-tryout.yml and the ci.yml line: "Ran 9 tests ... FAILED
      (failures=2, errors=6)" (commit 88b518055); after: "Ran 10 tests ... OK". test_called_rights.py: "Ran 4 tests ... OK"
      (its temp case shows a caller granting actions: read to a called job asking actions: write fails with the named line;
      the real files pass, release-apk.yml -> play-upload.yml included). Build note: until task 1.16 the calling jobs are
      shells with no `uses:`, so the "only report writes" case names the 6 calling jobs of 1.2 (b) and a second case pins
      their `actions: write, contents: write`; a caller that sets no permissions at all gets the repository's default token,
      which the test cannot read, so it is not judged. Both new test files have their ci.yml line; the step's READS gains
      .github/workflows/qa-tryout.yml, .github/workflows/ci.yml and .github/workflows/.

- [x] 1.3 Planner keys, additive: scripts/ci/flows_to_check.py `--json` gains "flows" and "specs"; proof: a new
      case in scripts/ci/test_tryout_plan.py plus the existing test_flow_tools.py and test_flows_gate.py unchanged
      and green.
      Spec: "The runs around the try-out keep working" (scenario "still works: the phone planner"); "A lab/ push
      starts a try-out round ..." (scenario "an app change that affects old flows"). Rows: TF-071, TF-084.
      In the `print(json.dumps({"parts": rep["parts"], "broad": rep["broad"], "ios": rep["ios"], ...` call [996] add
      the keys `"flows": sorted(rep["flows"])` and `"specs": sorted(rep["specs"])` (both are dicts in the report
      that `def report(base, head, files)` returns [397-483]; the JSON lists their keys, the repo paths). Change nothing else in that
      print. New test case: for a temp
      report dict, the printed JSON holds every key it held before, with the same values, plus the 2 new keys.
      Proof (19 Dec 2026): test_tryout_plan.py class PlannerKeys red before the change ("KeyError: 'flows'", commit of
      the test alone), "Ran 1 test ... OK" after; test_flow_tools.py OK. test_flows_gate.py: its case
      `test_json_prints_the_plan` pinned the exact key set {"parts", "broad", "ios", "journeys"}, so "unchanged" could not
      stay green with an additive key; that one line now names the 6 keys (the robot's 4 stay, with the same values; the
      new case checks them) and test_flows_gate.py ran "Ran 50 tests" with only that case failing before the line change,
      and that case "OK" after. The usage line of flows_to_check.py names the 2 new keys. Note: "flows" lists file names
      (the report's keys, iPhone-only flows filtered out as before), not repo paths; tryout_plan.py maps them to paths.

- [x] 1.4 The plan script: new scripts/ci/tryout_plan.py (design A1.2); proof: scripts/ci/test_tryout_plan.py,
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
      `refusal(test: str, file_ids: list[str], change_key: str, records: list[dict], today: str) -> str | None`
      returns the exact words "3 rounds today for this version: read the whole test against the app, change it,
      then try again" when today's records (UTC date) with that `test`, equal `file_ids` and equal `change_key` hold
      3 or more DISTINCT `run_id`s whose `verdict` is a fault (it starts with a digit, "<N> faults found ...").
      "clean" and "not tried (...)" verdicts never count, and one round's 2 records (owner and default, or big and
      small) count once (review find 6: counting records stopped a test after 2 rounds; keying on the test file
      alone locked a correct flow out for the day after 3 app fixes, while the gate refused land/).
      Output keys exactly: `android_parts, android_flows, ios_trials, ios_flows, whole_android, whole_files,
      whole_ios_sub, code, refused, changed_steps, lane_changed` (`code` is `{}` until task 2.1; `lane_changed` is
      filled by task 1.15).
      Base: `git merge-base origin/main HEAD`; affected flows from `flows_to_check.py --base <base> --head HEAD
      --json` key "flows"; shared steps from `callers_of` and `sub_flows`. `whole_android` is true when the diff
      holds a phone-test tool edit (`land.is_phone_tool`) or a changed Android shared sub-flow (an A or M flow under
      apps/mobile/qa whose `callers_of` is not empty); `whole_files` = the sorted repo paths of exactly those tool
      files and shared sub-flows (`[]` when whole_android is false; task 1.18 keys the whole run's record on their
      blobs). iPhone stage 2 (`whole_ios_sub`) = every other iPhone flow that runs the changed sub-flow. A flow that
      is neither new, changed nor in "flows" is absent from the output. The change key for `refusal` =
      `land.change_key(base, "HEAD")`, "" when it returns None; today's records come from
      `tryout_results.day_records(<UTC date>)` (task 1.13 wires that call into `main()`; until then, and with
      `--no-history`, the records list is empty).
      Test cases, one per scenario above, on hand-made inputs (no git): a new flow lands in android_flows and its part
      in android_parts; a changed shared sub-flow with 7 callers in 4 parts gives 4 stage-1 callers, whole_android
      true and whole_files [its path]; one with 2 callers in 1 part gives 2; a tool path from PHONE_TOOLS gives
      whole_android true and whole_files [that path]; an unchanged, unaffected flow is absent; 3 earlier fault
      rounds (3 run ids, each with an owner and a default record) of the same test, file ids and change key give the
      exact refusal words and the other tests still run; 2 fault rounds (4 records) give none; 3 clean rounds give
      none; 3 fault rounds under another change key give none.
      Proof (19 Dec 2026): test_tryout_plan.py before tryout_plan.py: "FAILED (errors=14)" (ModuleNotFoundError; the test
      committed alone); after: "Ran 15 tests ... OK" (the 1.3 case, the pure helpers, the output keys, a new flow and its
      part, 7 callers in 4 parts -> 4 stage-1 callers with whole_android true and whole_files [the sub-flow], 2 callers in 1
      part -> 2, 5 at most and 3 at least, a PHONE_TOOLS path, an untouched flow absent, an app change that affects an old
      flow, iPhone flows and shared steps, and the 4 refusal cases). `python scripts/ci/tryout_plan.py` on this branch
      (39 s, git and Python only) printed whole_android true, whole_files [".github/workflows/qa-device.yml"].
      Build notes (no new decision, each follows the design): a caller reached ONLY through a changed shared step is left
      to stage 1 and stage 2 (design A1.2 item 3), even when flows_to_check names it; an Android flow at the top of
      apps/mobile/qa that no part runs goes to `refused` as "not tried (no part of the phone-test runner runs it)" instead
      of vanishing; refused entries are {"test", "why"}; changed_steps in the output = {flow path: [changed line
      numbers]} (design A1.2 "{flow: [lines]}"); the softener maps them to T labels with `changed_steps(...)`.

- [x] 1.5 Replays of the selection rows through tryout_plan.py: TF-027, TF-071, TF-084, TF-119, TF-120; proof: the
      replay record written under this task (row, run, base, head, the flow the plan printed).
      Spec: "A lab/ push starts a try-out round ..." (scenarios "a changed iPhone shared step", "an app change that
      affects old flows"); "Each flow runs in its real place on every phone it has" (scenario "a part that leans on an
      earlier part").
      For each row (DECIDED, testing chat, 19 Dec 2026, "## Open from build" (8)): find the commit F that made the
      row's fault (from the row's "what" in docs/qa/test-faults.jsonl and `git log`; a row naming several flows has
      one F per flow); the head is F and the base is B=F~1; make a
      temp worktree of F in the scratch folder, copy the built scripts/ci/tryout_plan.py and
      scripts/ci/flows_to_check.py into it (and land.py and ci_scope.py for heads whose land.py has no
      `is_phone_tool`), and run there `python scripts/ci/tryout_plan.py --base $B --head <F>
      --no-history` (`--no-history` skips the result lookups). Expected: the flow named in the row's "what" is in
      android_flows or ios_flows (TF-119 and TF-120: in whole_ios_sub or the stage-1 callers; TF-027: its part and
      the earlier part it leans on both in android_parts). Remove the temp worktree after each row. A row whose flow
      is absent: write it under "## Open from build" and stop.
      Replay record (19 Dec 2026, built tryout_plan.py + flows_to_check.py copied into a temp worktree of each head; land.py
      and ci_scope.py copied too, because the older heads' land.py has no `is_phone_tool`). NOT TICKED: 4 of 5 rows are
      absent under the recipe's base; see "## Open from build" (8).
      - TF-027: run 47650645899, head 5a5b4a9c3 (main), created 2026-12-06T12:40:59Z; M = 5a5b4a9c3 itself, so B = head and
        the diff is empty: absent. With B = 5a5b4a9c3~1 (R-872's own commit): android_flows holds phase3-d.yaml and
        android_parts holds both c and d (after the fix below that picks parts with flows_to_check.pick_parts).
      - TF-071: run 48728160545, head c3b035d4f (release-0.83.0), M b59f8f7a6, B 262fec830: the diff is 4 files and the plan
        names only uat-rel-r858-d-neighbours.yaml (part u858); u198 (uat-rel-f198-dots.yaml) absent, because the What's new
        change that broke it (dc8d4809e, R-966) landed on main before the release branch forked. With B = dc8d4809e~1,
        head dc8d4809e: part u198 is in android_parts (a broad What's new change: 79 parts).
      - TF-084: run 49024087908, head e269faf83 (main), created 2026-12-12T20:44:47Z; M = head, empty diff: absent.
      - TF-119: run 49861271417, head 92bb66212 (land/flaky-fence, which main later fast-forwarded to): M = head, empty
        diff: absent. Its flow ios-rest-alert-denied.yaml is in whole_ios_sub of the TF-120 replay (same branch).
      - TF-120: run 49940427270, head 7a7839b4a, M 128c85701, B 2a3707077 (7 files): first replay read the changed iPhone
        shared step sub-ios-inuse-close.yaml (kept in apps/mobile/qa) and its iPhone callers as Android flows no part runs
        (refused). Fixed (commits "test that an iPhone shared step in apps/mobile/qa stays iPhone" and "keeps iPhone flows
        of apps/mobile/qa on the iPhone"); the replay then gives whole_ios_sub [ios-full-workout, ios-rest-alert-denied,
        ios-store-b, ios-store-c, step-ios-tick-set, sub-ios-rest-short] (TF-120's sub-ios-rest-short.yaml present),
        whole_android true with whole_files [sub-inuse-close.yaml] (the Android shared step), refused only store-b.yaml.
      Replay record 2 (19 Dec 2026, base = the parent of the fault commit F, head = F, per decision (8); same copies).
      NOT TICKED: TF-084's u198 flow is absent; see "## Open from build" (10).
      - TF-027: F 5a5b4a9c3 (R-872), 3 files: android_flows [phase3-d, uat-bk, uat-rel-r872-strip], android_parts
        [a, b, c, d, ubk, ugym]: phase3-d with c and the parts before it: present.
      - TF-071: F dc8d4809e (R-966 0.83.0 What's new lines), 1 file: 79 android_parts with u198: present.
      - TF-084 (4 flows, one F each): u454: F 19db1c7fe (R-952/R-955 move-up words), 19 files, u454 in android_parts:
        present. u1014: F 5bc136754 (R-1014 adds part u1014), 13 files, u1014 present. u709: F 797f53066 (R-985
        PlateCalcSheet.tsx), u709 present. u198: F 6e8e9a617 (R-966 "version 0.83.0" in apps/mobile/app.json; the
        What's new list shows entries up to the app's version, whatsNew.ts `!isNewer(e.version, current)`), 2 files:
        the plan names nothing (empty android_parts): ABSENT.
      - TF-119: F 4b8cb8ee4 (R-720 adds ios-rest-alert-denied.yaml, which calls the In use close step with its 2 s
        look), 3 files: ios_trials [ios-rest-alert], ios_flows [ios-rest-alert-denied.yaml]: present. (The step's own
        first commit 9ecbf7e3d predates the flow: the plan there names ios-full-workout and the step.)
      - TF-120: F 704564d2d (the In use close step waits 5 s), 3 files: ios_flows hold ios-rest-alert,
        ios-rest-alert-open, ios-rest-alert-closed (the 3 red flows) and the step; whole_ios_sub holds
        sub-ios-rest-short.yaml; whole_android true; refused only store-b.yaml: present.
      Version rule (DECIDED, testing chat, 19 Dec 2026, "## Open from build" (10) A): a change to the "version" line of
      apps/mobile/app.json counts as a change to the What's new code: flows_to_check.py `report` adds every flow that
      reaches What's new (`reaches_whats_new`: its steps or sub-flows name "What's new" (not the iPhone's "What's new
      in Photos"), or open mettleup://qa-update or mettleup://settings/news) with the reason "the app version changed
      ...". Test first: test_tryout_plan.py VersionLine (commit fa92a2bf7 red, then the code green: 19 tests OK, 39 s).
      Replay record 3 (19 Dec 2026, `replay-full.sh TF-084a 6e8e9a617 2026-12-12T20:44:47Z 6e8e9a617~1`, land.py and
      ci_scope.py copied): TF-084 u198: F 6e8e9a617, 2 files: android_parts [u198, u336, u401, u438], android_flows
      hold uat-rel-f198-dots.yaml (and the r336, r401, r438, r440, r723, r867 What's new flows): present. All 5 rows
      present: TICKED.

- [x] 1.6 qa-device.yml try-out inputs (design A1.3); proof: new cases in scripts/ci/test_tryout_workflow.py.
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
          `${{ inputs.tryout && format('-tryout-{0}{1}', inputs.profile, inputs.only == '' && '-whole' || '') || '' }}`
          at its end (the whole calls of task 1.18 run in the same round, so their names must differ), and its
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
      (h) DECIDED (testing chat, 19 Dec 2026, "## Open from build" (12)): each call's report job collects only the
          results named for its own call: the report's download `pattern:` is `qa-out-*` + the same suffix as (d),
          and "Gather it as qa-out/<shard>/" gets env `SUFFIX` (that suffix) and strips it from each folder name
          (`n="${n%"$SUFFIX"}"`). Test case: the pattern and the strip line.
      Built (19 Dec 2026): (a) to (h), plus one builder fix: device-qa's checkout is one commit deep, so the "Try-out
      copy" step first fetches main (`git fetch --filter=blob:none --unshallow origin
      +refs/heads/main:refs/remotes/origin/main`, as ci.yml's push range) before `git merge-base origin/main HEAD`.
      Proof: test_tryout_workflow.py class DeviceQaTryoutInputs, 10 cases (red at commit 6e4604bd4: 5 failures and
      3 errors; green after: 20 tests OK). The profile case is vacuous until task 1.16 fills the calling jobs.
      Filled (19 Dec 2026, tasks 1.16 and 1.18): five calls name a profile: android-owner and android-whole-owner
      pass `profile: owner`, android-default and android-whole-default pass `profile: default`, and the second
      owner call is the build-only android-app (`build_only: true`, `profile: owner`): it runs no phone, but every
      qa-device.yml call names owner or default (test_tryout_workflow `test_try_out_profiles_are_owner_or_default_only`).

- [x] 1.7 The copy layout: scripts/ci/tryout_soften.py `--out` writes `<out>/apps/mobile/qa/` (the whole qa folder),
      `<out>/.maestro/ios/` (the whole folder) and the symlinks `<out>/scripts`, `<out>/apps/mobile/app.json`,
      `<out>/apps/mobile/src` to the workspace; proof: new test scripts/ci/test_tryout_copy.py.
      Spec: "A try-out softens steps only in its own copy, in sections" (scenario "git stays as pushed"). Rows: F438
      reds 2 to 6.
      test_tryout_copy.py: (a) greps every `$QA_DIR/..` path in apps/mobile/qa/run-device-qa.sh, resolves each
      against the copy layout, and fails naming any target the copy does not hold (the runner reads 4 today:
      scripts/ci/qa_label.py, apps/mobile/app.json, apps/mobile/src/shop/staffDoor.ts, scripts/ci/qa_label_selftest);
      (b) runs the copy builder on a temp folder holding 2 flows and checks `git status --porcelain` of the repo is
      unchanged and the original flow files are byte for byte the same.
      Built (19 Dec 2026): scripts/ci/tryout_soften.py `build` (COPIED, LINKED, `covered`); a link the OS refuses
      (Windows without the symlink right) is copied instead. Proof: test_tryout_copy.py red at 698086d83, then 3 tests
      OK (the runner reads exactly the 4 places named above, all covered).

- [x] 1.8 The wrap (design A1.5): scripts/ci/tryout_soften.py softens each tried flow and writes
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
      Built (19 Dec 2026): tryout_soften.py `soften_text`, `build`, `patch_runner`, `main` (`--flows --base --out`,
      plus `--manifest` (default qa-out/tryout-manifest.json, so the shard's qa-out upload carries it; also written to
      <out>/tryout-manifest.json), `--root` and `--no-link` for tests). The manifest also lists `tried` (the --flows
      list), so the report can tell a tried flow from an untried one. Every runFlow file reachable from a tried flow
      is checked (paths holding `${` are skipped). YAML reads the wrapper's `true:` key as True; the manifest writes a
      container's `when` with the key "true". Proof: test_tryout_soften.py red at 9ef4b8204 (20 errors), then 20
      tests OK, including (g) run in bash on the real runner's gate_flow and uat_flow (untried b-red.yaml and
      c-red.yaml log "try-out: red, not this branch's flow:", uat-a.yaml and uat-d.yaml still run, status stays 0;
      control: today's runner logs "already failed on this try" and skips uat-a.yaml).
      (g) DECIDED (testing chat, 19 Dec 2026, "## Open from build" (9) and (11) A): a red flow from another branch in
      the same part cannot hide this branch's flows. In an Android try-out round an untried flow (not in the
      `--flows` list) still runs, so seeds (gate-demo.yaml, uat-rel-1-seed.yaml) and earlier flows of the part make
      the start state, but its red never sets `status`: the copy's runner logs `try-out: red, not this branch's
      flow: <flow>` and goes on, the part is not stopped and that flow is not judged. The branch's own flows (the
      `--flows` list) run and are judged as usual. Where: `gate_flow` and `uat_flow` in the copy's run-device-qa.sh,
      through a `TRYOUT_FLOWS=` line (the tried flow file names, space-separated) the copy builder writes into the
      copy's runner (the A..R chain parts call maestro directly and stay whole and strict). Test case in
      scripts/ci/test_tryout_soften.py: a copy built with `--flows` naming one flow of a two-flow part; the copy's
      runner, with the other (untried) flow red, still runs the named flow (its log holds the `try-out: red, not this
      branch's flow:` line for the untried flow and no "already failed on this try" line).

- [x] 1.9 Sections and the 3-warning stop (design A1.6) in scripts/ci/tryout_soften.py; proof: section cases in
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
      Built (19 Dec 2026) in tryout_soften.py (MARK, HEADER, `header_lines`, the section starts of `soften_text`;
      steps before the first split form section 1 "start"). Proof: test_tryout_soften.py class Sections, 6 cases OK
      (19 header lines, splits at 37, 510 and 1017, the reset right before each section's first step at its indent).

- [x] 1.10 iPhone (design A1.4), proof by the new test scripts/ci/test_tryout_ios.py: .github/workflows/ios.yml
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
          holds `${CODE}`. One ios.yml call per round: `only=<trial names>,ios-tryout`. `ios-tryout` is NOT added
          to `TRIAL_NAMES="..."` in the step "Trial names (R-874)" [82] (that list stays the 21 names
          test_r874_test_guards.py pins); instead that step's loop gains, as its first line, `if [ "$n" =
          ios-tryout ] && [ -n "${TRYOUT_FLOWS:-}" ]; then echo "ok      $n (try-out)"; continue; fi`, and the step
          gets env `TRYOUT_FLOWS: ${{ inputs.tryout_flows }}`. So a hand dispatch naming ios-tryout is still refused.
      (d) flows_to_check.py: a flow's lean-on list = IOS_NEEDS [288] + the R-1060 rule [309-311] + every
          `# needs: <file>.yaml` header line in the flow (regex `^# needs: (\S+\.yaml)$`).
      (e) ios.yml's tell-robot already holds `contains(github.workflow_ref, '/.github/workflows/ios.yml')` [2341];
          the test pins it.
      Test cases: the wrapper text holds `try-out: skipped`; a flow with a `# needs: ios-gate-qr.yaml` line gets
      ios-gate-qr in its lean-on list; ios_trial_name gives the same result as on origin/main for each of the 21
      trial names (still works); `ios-tryout` is in no whole-run list; `ios-tryout` is not in the
      `TRIAL_NAMES="..."` value and that value still holds exactly 21 names; the name-check step holds the
      `ios-tryout` line with the `TRYOUT_FLOWS` condition; tell-robot holds the workflow_ref guard.
      Built (19 Dec 2026): scripts/ci/test_tryout_ios.py, 18 cases, red first (commit fb6655839: 7 failures, 8
      errors), green locally (18 OK); test_r874_test_guards.py (33), test_called_rights.py, test_ios_switches.py,
      test_run_end.py and test_workflow_missing_output.py still OK. The raw input already had its own env name
      `ONLY_RAW` (the name check writes `ONLY=,<names>,` to GITHUB_ENV, and the flows job's `ONLY` is the matrix
      group), so (a) is built as `ONLY_RAW: ${{ inputs.only || github.event.inputs.only }}` in both jobs, with
      `TRYOUT_FLOWS` beside it. The flows job's new step "Try-out copy (R-1099)" builds the copy
      (`--manifest "$OUT/tryout-manifest.json"`) and writes `TRYOUT_KEEP` (flows_to_check.ios_lean_on); the step
      "Try-out flows on the big and small iPhone (R-1099)" is ios-tryout's, and it is a row of "Trial flows passed"
      and "Verdict (every flow)". The first real round is task 1.16 (c).

- [x] 1.11 Masking (design A1.9): new scripts/ci/tryout_mask.py `<dir>`; proof: new test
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
      Built (19 Dec 2026): scripts/ci/test_tryout_mask.py, 6 cases, red first (commit e51256ab7,
      ModuleNotFoundError), green locally (6 OK). Known values compare a phone by its last 10 digits and an email in
      lower case; "+91 98765 43210" is itself a qa-flow literal, so the masked case runs with no known values.

- [x] 1.12 The report (design A1.7): new scripts/ci/tryout_report.py; proof: new test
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
      "then failed after it", T5 listed as skipped, T6 counted as the first wrapper of section 2 (task 1.18 adds
      `--whole` and `--verdict-only`); a hand-made commands json where the only WARNED entry is an
      `optional: true` tap with no T label gives "clean"; no commands json gives "not tried (machine)"; a commands json
      with no T label gives "not tried (report found no softened steps)"; a variants file with `Up next` and `Done`
      gives the "is one of 2 variants" text; the output never holds "PASSED".
      Built (19 Dec 2026): scripts/ci/test_tryout_report.py, 14 cases, red first (commit 0caae0016,
      ModuleNotFoundError), green locally (14 OK); fixture scripts/ci/tryout_fixtures/probe-manifest.json. A commands
      file belongs to the tried flow whose manifest labels it holds (else to the flow named in `commands-(<name>).json`);
      a flow outside the manifest's `tried` list reads "not judged (not this branch's flow)" and writes no record. The
      profile comes from the folder name (`-tryout-owner|default`, `-big|small`). A stop counts as a fault. Not wired
      yet: "not tried (an earlier part it leans on went red: <part>)" has no input today (decision (11) A lets an
      untried red never stop a part; only a red A..R chain part could), so the report never prints it; the verdict
      words stay reserved for when the runner names such a part.

- [x] 1.13 Results kept by exact versions (design A1.8): new scripts/ci/tryout_results.py (`add` and `lookup`);
      proof: new test scripts/ci/test_tryout_results.py.
      Spec: "Try-out results are kept by exact versions" (scenarios "the same file on another branch", "a changed
      sub-flow", "a changed app", "other versions", "a code test's result"). Rows: none of its own (A4's gate reads
      it; F438 red 7 and TF-148 in A4.11).
      Store: orphan branch `tryout-results`, one file per round `results/<YYYY-MM-DD>/<run_id>-<attempt>.json` (a
      list of records); `add` writes the file, deletes record files older than 30 days, commits and pushes with up
      to 3 tries of `git pull --rebase`. Record keys exactly: `test, kind, profile, verdict, faults, first_step,
      file_ids, app_key, maestro, image, runtime, branch, sha, run_id, round, minutes, date` (`minutes` =
      `{build, setup, tests, wait}`). `file_ids` comes from ONE function both the writer and the gate (task 4.3
      `ids_of`) call, so the two never disagree: `file_ids(kind: str, test: str, sha: str, extra=None) ->
      list[str]`, with `rev(p)` = `git rev-parse <sha>:<p>`. Kind "android": `[rev(test)]` + `[rev("apps/mobile/qa/"
      + s) for s in sorted(flows_to_check.sub_flows(<test's file name>))]`; kind "ios": `[rev(test)]` + `rev` of
      every `runFlow` `file:` value of the flow, resolved against the flow's folder and walked the same way, sorted
      by path; kind "whole-android": `[rev(p) for p in sorted(extra)]` (extra = the plan's `whole_files`); kinds
      "unit", "worker", "panel": `[rev(test)]` + the blobs of `extra` (task 2.3's `result_key(...)["changed"]`, a
      dict) sorted by path; kind "journey" (test = the J name, which has no blob): `[rev("apps/mobile/qa/
      run-journeys.sh")]` + the blobs of `extra` sorted by path, extra = every file under apps/ changed against the
      merge base with main (the import scanner cannot follow a journey: stricter, never looser); kind "typecheck":
      `[rev(test)]` with test = the app folder (git prints the folder's tree id). New `day_records(day: str) -> list[dict]`: after the shallow fetch
      below, every record in `results/<day>/*.json`; in this task wire tryout_plan.py `main()` to pass
      `day_records(<UTC date>)` and the change key to `refusal` (task 1.4), skipped with `--no-history`.
      `lookup --test <path> --file-ids <json> --app-key <K> --versions <json>` runs
      `git fetch --depth=1 origin tryout-results` and prints the newest matching record as JSON, or nothing; a record
      matches only when every file id, the app key and all three versions (maestro, image, runtime) are equal. (Task
      4.2 (b) later narrows this to file ids, a non-empty change key and the Maestro pin, and rewrites the lookup
      case below in the same commit; review find 4.)
      Test cases (a temp git repo with a local bare remote): a record from branch lab/x matches a lookup from land/x
      with the same ids; a changed sub-flow blob, app key or runtime gives no match; two rounds write two files and
      never edit one; a 31-day-old file is deleted by the next `add`; `file_ids` on a temp repo: a flow with one
      sub-flow gives 2 ids, test first; "typecheck" on a folder gives one 40-hex tree id; "whole-android" with 2
      paths gives their 2 blobs in path order; `day_records` returns only that day's records.
      Built (19 Dec 2026): scripts/ci/test_tryout_results.py, 12 cases (temp repo, local bare remote, ~30 s), red
      first (commit aa029e04b, ModuleNotFoundError), green locally (12 OK); test_tryout_plan.py still OK. `add` works
      in a temporary git worktree of the fetched branch (an orphan on the first round), so the workspace is never
      touched and the checkout's push rights carry over; `round` is 1 until task 1.14 (d). tryout_plan.py `main()`
      now passes `day_records(<UTC date>)`, `land.change_key(base, head)` ("" when None) and `file_ids` to `refusal`
      (`--no-history` = no records). Records carry no `change_key` until task 4.2 (a), so the refusal stays silent
      until then, as planned.

- [x] 1.14 Counted apart (design A1.9 and A1.3): scripts/ci/test_faults.py, scripts/ci/qa_label.py `--tryout`, and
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
      (d) The round number and minutes: tryout_results.py `add` sets `round` = 1 + the number of DISTINCT `run_id`s
          among the earlier records with the same test on the same branch (one round writes 2 records per test:
          owner and default, or big and small; review find 6), and `minutes` from the jobs API (`wait = started_at -
          created_at`). New case in test_tryout_results.py: round 1 for uat-x on lab/x writes an owner and a
          default record, both "round 1"; round 2 (another run id) writes 2 more, both "round 2" (never "round 3").
      Built (19 Dec 2026): red first (commit f1015c7ea: test_test_faults 1 failure, test_qa_label 1 error,
      test_tryout_results 2 failures and 1 error), then green locally (52, 86 and 15 OK). (a) `guards` skips a
      "Try-out" title first (qa-device.yml and ios.yml cases), "Device QA (owner phone, api 34)" on main still
      guards. (b) `report --tryout` adds the one line and drops the fault-log line; without the flag the output is
      byte for byte `markdown(report(...))` (case TryoutReport). (c) hook one-liner output, run 19 Dec 2026: `skip`.
      (d) `round_number(earlier, test, branch, run_id)`; `add` reads every record on the fetched branch as `earlier`;
      case: lab/x round 1 = 2 records "round 1", round 2 = 2 records "round 2", lab/other stays round 1. Minutes:
      `minutes_from_jobs(jobs)` (wait = started_at - created_at; setup = the "Set up ..." steps; build = the rest of
      a job named "build" or ".../ build"; tests = the rest of the other jobs) and `add --jobs <jobs api json file>`
      (builder's reading of "minutes from the jobs API"; the report job of task 1.16 (b) passes the file).

- [x] 1.15 Cheap and watched, and the lane-file rule (design A1.9, A1.10): scripts/ci/tryout_plan.py and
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
      Built (19 Dec 2026): red first (commit 2e7db35f1: test_tryout_plan 6 errors, test_tryout_report 1 failure and
      1 error), then green locally (25 and 16 OK). (a) tryout_report.py `wait_lines(jobs)` and `--jobs <file>` (else
      the jobs API through `gh api --paginate`, from GITHUB_REPOSITORY and GITHUB_RUN_ID): a job not started yet is
      not judged. (b) tryout_plan.py `gym_refusal(key, texts)` with `flow_texts(path)` (the flow and every flow it
      runs, so sub-join-gym.yaml's `${CODE}` counts for its callers); `main()` reads `QA_GYM_KEY` from its
      environment, so task 1.16 (b)'s plan job must set `QA_GYM_KEY: ${{ secrets.QA_GYM_KEY }}`; refused tests are
      also printed to stderr. (c) `lane_changed(paths, workflow_diff_u0)`; when true `main()` adds SAMPLES (the four
      sample paths) to the changed flows and sets `lane_changed` in the plan.

- [x] 1.16 Wire the lane and run the sample flows (proof: a real round's run id on lab/tryout-lane):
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
          exposes android_parts, android_flows, ios_trials, ios_flows, whole_android, whole_files, whole_ios_sub and
          lane_changed as outputs; `android-app` = `uses: ./.github/workflows/qa-device.yml` with `build_only:
          true`, `secrets: inherit` (`if:` the plan has Android flows or whole_android is true); `android-owner` and
          `android-default` = the same `uses:` with `only`, `profile`, `api: '34'`, `tryout: true`, `tryout_flows`,
          `app_key` (each `if:` the plan has Android flows); `ios` = `uses: ./.github/workflows/ios.yml` with `only`
          and `tryout_flows` = ios_flows and whole_ios_sub comma-joined (iPhone stage 2 runs in this one call: one
          ios.yml call per round, task 1.10 (c)) (if either list is not empty); every calling job has the
          permissions of task 1.2 (b); `report` downloads every try-out artifact, runs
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
      Built (19 Dec 2026): round 50423205277 (6dd976908) credited the Android sample results to the iPhone sample
      flows (both copies share step labels; a tie went to the first tried flow), so the lane check read the Android
      samples "not tried (machine)"; round 50424036934's partial half shows the same (.maestro/ios/... (owner) and
      (default) rows). Fixed in 3569d03f9: a result matches only flows of its own phone (owner, default: Android;
      big, small: iPhone), a tie goes to the flow the result file is named after (test OwnPhone, 2 cases, red
      before). The pre-push check then refused the negative push twice: test_flows_gate.py ran 127 s alone, past
      its 120 s limit (flows_to_check read each shared step once per caller, 7717 YAML reads); fixed in 5ef4c03bb
      (one read per file version, 87 s, same 50 cases). (d) negative round: 50448598350 on lab/tryout-lane
      (c53664bb1 = land 5ef4c03bb + the negative commit, which also skips the new OwnPhone case). Its result and the
      green round after the revert: see below when read.
      Proof (read 19 Dec 2026): (d) negative round 50448598350 (c53664bb1) red as required: its report job failed with
      "lane check: <bad.yaml> (<phone>): read 'clean', expected 2 faults found" for owner, default, big and small.
      (c) green round 50466515670 (e58b47740, the revert), run name "Try-out (lab/tryout-lane)": report job green
      (lane check passed); good.yaml "clean" on owner, default, big and small; bad.yaml "2 faults found, first at
      step T2 (one), line 5" on all four, naming both planted steps (T2 assertVisible, T4 tapOn
      tryout-sample-no-such-id); `gh run list --branch lab/tryout-lane --workflow ci.yml` prints nothing. The whole
      Android shards went red on 7-uat-d (both profiles) and 9-uat-f (owner); not part of the lane check. 7-uat-d:
      flow r791-a ends on "Edit routine" and r791-b expects the home tabs; strict runs hide it with a START-STATE
      RESET (timeline.txt of 50411591019 and 50424046517), try-out turns the reset off; fix on branch
      land/r791-start-home (its own try-out round first).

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
      NOT TICKED (19 Dec 2026): the push of lab/replay-f438a was refused before it left the laptop: the selector check
      (A6) finds 53 places where the restored flows look for what the app no longer has ("body-part-next",
      "body-part-chest", "pick-start" and others): F438's app code is not on main. See "## Open from build" (13).
      Offline proof (13), run 19 Dec 2026 in a detached worktree of f1ea21116 with this branch's scripts/ci copied in:
      `tryout_plan.py --base f78d2c54d --head f1ea21116 --no-history` (the parent as base) names neither flow: that
      commit only edits scripts/ci/qa_shards.py (whole_android true, whole_files [qa_shards.py]), because the flows
      were added in the parent f78d2c54d itself. With the F438 branch's real base (merge-base with main, 8028a8b34):
      android_flows holds apps/mobile/qa/uat-rel-f438a-pick.yaml, android_parts holds uf438a, ios_flows holds
      .maestro/ios/f438a-pick.yaml, changed_steps 1131 lines and 216 lines. `tryout_soften.py --flows
      "apps/mobile/qa/uat-rel-f438a-pick.yaml,.maestro/ios/f438a-pick.yaml" --base 8028a8b34 --head f1ea21116`:
      "2 tried flows, 3 softened files, 440 softened steps" (355 Android steps, 71 iPhone steps, 14 in
      ios-sub-welcome.yaml). The steps of the four faults are wrapped: (a) the full card, line 142: T35 runFlow line 148
      (the heading's sub-see), T37 line 153, T38 line 157; (a2) "Lat Pulldown" look: T100 runFlow lines 362-365; (c) the
      Chest section, line 239: T63 extendedWaitUntil lines 241-243, T64 assertVisible line 245; (r) "Barbell Back
      Squat": T332 runFlow lines 1071-1074 (section "(m) the female figure"). The live round waits for F438 on main.

- [x] 1.18 Stage 2: the whole Android run in try-out mode and its record (design A1.2 step 3 and 4; review find 3);
      proof: new cases in scripts/ci/test_tryout_workflow.py, scripts/ci/test_tryout_report.py and
      scripts/ci/test_tryout_results.py, and one real round on lab/tryout-whole.
      Spec: "A lab/ push starts a try-out round for the phone tests it touches" (scenarios "a changed Android shared
      step", "a phone-test tool edit"); "No shared run of a test without a clean try-out" (scenario "a changed shared
      step without its whole try-out run"); "The robot works out the phone tests a land branch touches" (scenario "A
      phone-test tool edit"). Replaces: the robot's strict whole default run for a tool edit (task 4.8 (c)).
      (a) qa-tryout.yml, three new jobs. `stage1`: `needs: [plan, android-owner, android-default]`, `if: ${{
          !cancelled() && needs.plan.outputs.whole_android == 'true' }}`, ubuntu-latest, `outputs: clean: ${{
          steps.v.outputs.clean }}`; checkout; `actions/download-artifact@v4` with `pattern: '*-tryout-owner'` and
          again with `pattern: '*-tryout-default'` into `qa-stage1/`; step id `v` runs `if [ '${{
          needs.plan.outputs.android_flows }}' = '[]' ]; then echo clean=true >> "$GITHUB_OUTPUT"; else python3
          scripts/ci/tryout_report.py --verdict-only qa-stage1 >> "$GITHUB_OUTPUT"; fi` (no stage-1 flows = a tool
          edit alone goes straight to stage 2). `android-whole-owner` and `android-whole-default`: `needs: [plan,
          android-app, stage1]`, `if: ${{ !cancelled() && needs.stage1.outputs.clean == 'true' &&
          needs.android-app.result == 'success' }}`, `uses: ./.github/workflows/qa-device.yml` with `only: ''`,
          `profile: owner` (or `default`), `api: '34'`, `tryout: true`, `tryout_flows`: the plan's android_flows
          comma-joined (empty for a tool edit alone), `app_key`: the same value android-owner gets, `secrets:
          inherit`, and the permissions of task 1.2 (b). A red stage 1 already names the fault, so stage 2 does not
          run then. `report` gains `stage1`, `android-whole-owner` and `android-whole-default` in its `needs:`.
      (b) tryout_report.py: `--verdict-only <dir>` prints exactly `clean=true` when every flow verdict of every
          profile in `<dir>` reads "clean", else `clean=false` ("not tried (machine)" is false). `--whole` (the
          report job passes it for the `*-tryout-*-whole` artifacts): a flow with no T label is judged strict: no
          depth-0 FAILED entry = "clean"; a depth-0 FAILED entry = `1 fault found, first at step <that step's
          text> (strict), line <l>`; a flow with T labels is read as today.
      (c) tryout_results.py `add`: when the plan's whole_android is true and a `*-tryout-<profile>-whole` artifact
          exists, one more record per profile: `test: "whole-android"`, `kind: "android"`, `profile`, `verdict`
          "clean" when every flow of that whole call reads "clean", else `<N> faults found, first at <flow>: <its
          first fault line>` (N = the sum), `file_ids = file_ids("whole-android", "whole-android", sha,
          plan["whole_files"])` (task 1.13), the other keys as for any record. Stage 2 not run (stage 1 red, or
          cancelled) writes no whole-android record.
      Cases: qa-tryout.yml has the 3 jobs with those `needs:` and `if:` texts, both whole jobs pass `only: ''`
      and `tryout: true` and grant `actions: write, contents: write`; `--verdict-only` on a fixture folder with 2
      clean flows prints `clean=true`, with one "2 faults found" flow prints `clean=false`; `--whole` on a commands
      json with no T label and no failure gives "clean", with a depth-0 FAILED `assertVisible` gives the strict
      line; `add` with a clean whole-owner fixture writes the whole-android record whose file_ids equal
      `file_ids("whole-android", ...)` of the plan's whole_files, and with stage 2 absent writes none.
      (d) Round proof on the throw-away branch lab/tryout-whole (never merged): one comment line added to
      apps/mobile/qa/run-device-qa.sh (a phone-test tool). Expected, written under this task: run id; stage1
      prints clean=true with no stage-1 flows; both whole jobs ran 4 shards each; the summary shows a verdict for
      each profile's whole run; the store holds 2 records with test "whole-android" whose file_ids equal the
      blob of that run-device-qa.sh. Then `git push origin --delete lab/tryout-whole`. Any other result: write it
      under "## Open from build" and stop.
      Proof (19 Dec 2026), round 50424036934 on lab/tryout-whole (6a5177b51: one comment line in run-device-qa.sh).
      Stage 1 read clean: its only stage-1 flows were the 2 Android lane samples, which --verdict-only leaves to the
      lane check (Open from build (14)), so stage1 ran the verdict-only branch, not "no stage-1 flows" (15). Both
      whole jobs ran, 10 shards each (0-canary plus the 9 shards of qa_shards.py; "4 shards" is the old layout, see
      (15)). The summary has a whole verdict per flow for owner and for default (report --whole). The store's
      results/2026-12-19/50424036934-1.json (tryout-results branch) holds 14 records, 2 of them whole-android:
      owner "4 faults found", default "3 faults found"; both file_ids equal the blobs of the plan's whole_files at
      6a5177b51: qa-device.yml 7ad37e31b, run-device-qa.sh 843928978, qa_label.py 0000442689 (the plan's whole_files
      for this edit are those 3 files, not run-device-qa.sh alone). The faults, compared with strict whole runs
      before calling them real: uat-rel-r791-b and -c (7-uat-d, both profiles; labeller: WRONG TEST start state,
      flow a left "Edit routine" open, then the r791 life check "reopened" failed) were green on main's owner run
      50411591019 and land's default run 50424046517: an intermittent test fault, not this change (a comment line);
      uat-rel-r728-a (owner) also failed its first try on main's owner run 50411591019 and passed on the retry: an
      intermittent test fault that a try-out round (no retry) shows; info-w3l1f (both profiles) is the runner's
      information-only check, counted by a report bug fixed in 0f6f1183c (with the flow named by its folder, not by
      the commands.json path, test WholeRealLayout red before). 9-uat-f owner went red only on the crash scan
      (labeller APP BUG: CLIP_REDUCED "profile photo: start check failed", NativeDatabase.prepareAsync rejected;
      not seen on main's owner run), no flow verdict. The round's report went red on the lane check only, from the
      1.16 report bug (fixed 3569d03f9). The results line printed "12 records" for the 14 written (fixed 9a81d7f12:
      "N records (M whole-android)", test CountLine red before). lab/tryout-whole deleted on the remote.

## 2. A2 Try-out lane for code tests (.github/workflows, scripts/ci, apps/mobile/qa)

Built after section 1. The code job runs on ubuntu-latest in the cloud; nothing here runs npm on the laptop.

- [x] 2.1 First A2 task, soft-check probe on lab/probe-soft (proof: the probe run's JSON report, recorded here): a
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
      Soft probe result (2026-12-19 19:52 UTC): run 50532143816: errors 2; retries 0 yes (the one result has
      `"retry": 0` and its `errors` list holds "planted check one" and "planted check two"; status "unexpected").
      Build notes, no decision: `npm ci` ran at the workspace root, as ci.yml does (npm workspaces have one lock
      file). The push also started a Try-out round (50532143799), because scripts/ci/tryout_samples/ is a lane
      folder; the builder cancelled its own round before any phone job. lab/probe-soft deleted on the remote.

- [x] 2.2 The code plan: scripts/ci/tryout_plan.py fills the `code` key (design A2.1); proof: new cases in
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
      Built 20 Dec 2026: 8 CodePlan cases red first (1ecdc7d65), green after 7e274771c (pure `code_plan`), wired in
      0fe0b7dec (`code_plan_of_repo` scans every unit and Worker test file with task 2.3's scanner). Build notes, no
      decision: `unit` holds tests of apps/mobile and apps/dashboard only (deploy/ and apps/hq/test tests are Worker
      tests when they match ci.yml's `node --test` globs, which never cross a folder); deleted files are not
      "changed" (nothing can import them). Real replay: 5324450a2~1..5324450a2 (a whatsNew.ts change) gives
      typecheck [apps/mobile], 12 unit tests, unit_changed_src [apps/mobile/src/lib/whatsNew.ts].

- [x] 2.3 The import scanner: new scripts/ci/tryout_imports.py (design A2.2); proof: new test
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
      Built 20 Dec 2026: 11 cases red first (66c6baa5a, ModuleNotFoundError), then one more case found on the real
      repo (7e8b04349: apps/mobile/tsconfig.json holds "@/*" and "**/*.ts", which a plain /* */ strip read as one
      comment, so the @/ alias was lost), green after 0fe0b7dec (12 OK, 0.4 s). Build notes, no decision: the
      scanner also reads `import '<p>'` (a side-effect import) and the `{ find, replacement }` form is not read
      (apps/mobile's @/ alias comes from tsconfig; its other vitest aliases are native stubs); `result_key` takes a
      `blob` function (default `git hash-object`). All 892 test files scan in about 15 s on the laptop.

- [x] 2.4 Code-test results (design A2.2 "Result key", A2.5): scripts/ci/tryout_results.py records for kinds
      typecheck, unit, worker, panel and journey; proof: new cases in scripts/ci/test_tryout_results.py.
      Spec: "Try-out results are kept by exact versions" (scenario "a code test's result"); "Try-out reds are
      counted apart" (scenario "the next round"). Rows: none of its own (A4's gate reads it).
      A code record's `file_ids` = `tryout_results.file_ids(<kind>, <test>, sha, extra)` (task 1.13), extra =
      `result_key(...)["changed"]` for unit, worker and panel, and for a journey the changed apps/ files task 1.13
      names (task 4.2 (a) adds `change_key` to every record later); `app_key` (information only) = the app's key
      from scripts/ci/app_key.py (task 3.1) for apps/mobile; for apps/dashboard and the Worker tests it is the blob
      ids of the app folder's package-lock.json and tsconfig.json joined by ","; `maestro`, `image` and `runtime` are
      "" for code kinds. Test cases: a unit record matches a lookup with the same ids from another branch; a changed
      reached source blob gives no match; round 2 of the same test reads "round 2".
      Built 20 Dec 2026: 5 CodeRecords cases red first, green after (test_tryout_results.py OK). New
      `code_records(results, sha, root, mobile_key)` and `code_app_key(app, sha, root, mobile_key)`; build_records
      keeps a code record's own app key and writes "" for maestro, image and runtime. Build note (safer pick, no
      owner decision): apps/dashboard and the Worker folders have no package-lock.json of their own (npm workspaces
      keep one at the root), so their app key uses the root lock file's blob; a missing tsconfig.json gives "".

- [x] 2.5 Every panel check soft in the job's checkout: new scripts/ci/tryout_soft_specs.py `<files>` (design A2.3);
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
      Built 20 Dec 2026: test red first (ModuleNotFoundError), green after (6 OK, about 11 s). Measured today: 131
      spec files (support.mjs left out), 5,312 rewrites in 128 files, 18 `expect.soft(`, 117 `expect.poll(`, 4
      `expect.objectContaining(` (the 99 more rewrites than 18 Dec are checks added since). No `expect.soft.soft` or
      `expect.soft.poll` in any output. Build note: support.mjs is skipped even when named.

- [x] 2.6 Cross-role journeys soft, proof by the new test scripts/ci/test_tryout_journeys.py:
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
      Built 20 Dec 2026: test red first (8 of 10 failing), green after (10 OK, about 2 s); test_flows_gate.py still
      58 OK (the planner reads the script). Build choices (the safer side each time): a soft failure is kept in
      JSOFT as "step <n> (<who>: <what>)", joined by "; "; a blocked journey still stops (blocked() sets JFAIL, so a
      step that cannot run is SKIPPED, never run on a broken base); JOINED_A is 0 when J1 holds a soft failure, as
      today when J1 failed; the summary prints "FAILED at <JSOFT>; <JFAIL>". The rewrite runs on
      apps/dashboard/e2e-live/*.live.mjs (the 4 specs the admin steps run), after the gyms are made.
      Open from build (not a blocker): `only` narrows the summary table, as the design writes, but every step of
      all six journeys still runs (steps never read JOURNEYS, and J2-J6 lean on J1 step 3). A round therefore takes
      the full journey time (about an hour); cutting the steps of unchosen journeys needs a plan decision.
      DECIDED (build chat, 20 Dec 2026; the owner delegated decisions): a list always runs J1, first, and a journey
      off the list does not run. Why this rule: J2-J6 lean on J1 step 3 (the phone joins gym A) and J5/J6 also on
      the shared gym-B step, so `only` cannot leave J1 out; running all of J1 (10 steps, a few minutes) instead of
      only its steps 1-3 keeps J1 whole and judged, so a blocked J2-J6 is always explained by a J1 line in the same
      report, and it needs no per-step lean-on list. Built: run-journeys.sh puts J1 first when XJ_ONLY is set
      (named once); `chosen <J>` (true with no list) gates `step()` and `blocked()` (an unchosen journey logs
      nothing and never sets status); the shared J5+J6 step 3 runs only when J5 or J6 is chosen; J7 (the AI match)
      runs only with no list. The seed and both gyms are still made (cheap, and the seed is every journey's start).
      Proof: 5 new cases in scripts/ci/test_tryout_journeys.py (one-journey list brings J1, commas, J1 named once,
      an unchosen journey neither runs nor fails, every journey with no list, the shared step's guard), red first
      (11 failing), green after (14 OK, about 3 s).

- [x] 2.7 The code report (design A2.5): scripts/ci/tryout_report.py `--code <dir>`; proof: new cases in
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
      Built 20 Dec 2026: 13 new cases (CodeTests, CodeVerdicts) red first (12 errors, 1 failure), green after
      (test_tryout_report.py 45 OK, under 1 s); the fixtures give 2, 2, 3, 2, 1. Build choices (the safer side each
      time), for task 2.8 to follow: the code job names its outputs tsc-<app>.txt (app = mobile or dashboard; the
      record's test is the app folder, as task 2.4's typecheck key wants), vitest-<tz>.json with tz notz,
      Asia_Kolkata or America_New_York (the panel's run in a dashboard/ subfolder), *junit*.xml, pw*.json and the
      journeys' timeline.txt; a test the job could not start is a line "<kind> <test>" in not-tried.txt, and an
      output that cannot be read (no JSON, broken XML, "npm ERR!" in a tsc file with no error lines) reads "not tried
      (machine)". One vitest case failing in several time zones is one case with every zone named; a vitest file
      that did not load counts 1 ("the file did not load"); a BLOCKED journey step is listed and counted. Only the
      last result of a Playwright test is read (the round runs with --retries=0). `--code` works with or without a
      round folder and adds its records to `--json`.

- [x] 2.8 Wire jobs `code` and `journeys` in .github/workflows/qa-tryout.yml and run the code samples (proof: a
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
      Built 20 Dec 2026 (wiring only; (e) the real round is still open): CodeJobs cases in test_tryout_workflow.py,
      CodeLaneCheck cases in test_tryout_report.py and CodeInputs cases in test_tryout_results.py, each red first,
      green after. Build choices (the safer side each time): the plan job hands on `code` (JSON), `code_any` (any
      code test other than journeys) and `journeys_only`; the code job runs on ubuntu-24.04 with Node 22 as ci.yml
      does; a failed dependency install or pictures step writes every planned test to not-tried.txt ("not tried
      (machine)"), and a failed panel build does the same for the panel specs; Playwright is installed only when
      panel specs or the lane samples run. The report downloads `tryout-code` into code/ and `qa-journeys` into
      code/journeys and runs `--code code`; `--lane` also runs the new code_lane_check (good samples "clean", each
      bad sample "2 failing" naming both planted items, the panel ones in one test). Code records reach the store
      through the new `tryout_results.py add --code-plan` (code_inputs: unit keyed on its app's changed sources,
      panel on apps/dashboard's, worker and journey on every changed source, typecheck on the app folder), so a
      changed source gives no match (task 2.4). Panel records are named by repo path (Playwright's config rootDir).
      Round 1 (20 Dec 2026, build chat): lab/tryout-code 79a37515d (one comment line in good.sample.ts), run
      50557563678, red at "Report, results and the lane check": panel samples right (bad.sample.mjs "2 failing",
      planted check one and two in one test; good.sample.mjs "clean"); phone samples right (bad.yaml 2 faults on
      owner, default, big, small; good.yaml clean on all four); unit samples "no verdict": the code job ran
      `npx vitest run --root ../../scripts/ci/tryout_samples --config ../../scripts/ci/tryout_samples/...`, and
      vitest reads --config from --root ("Could not resolve .../scripts/scripts/ci/tryout_samples/
      vitest.samples.config.ts"). Clear bug, fixed: the config path is "$GITHUB_WORKSPACE/scripts/ci/tryout_samples/
      vitest.samples.config.ts" (test_tryout_workflow.py test_the_lane_samples red first b5c80c902, green 279cfa9cd;
      on the gate branch these are f2d717627 and e076cf91a on land/r1099-12a-gate; cherry-picked onto
      lab/tryout-code as e574adc2b and 914f25b75). Round 2: run 50562214816 on 914f25b75 (20 Dec 2026). Its
      artifact tryout-code (read while the phone samples still ran): good.sample.ts clean (1 passing case);
      bad.sample.ts 2 failing, "planted case one" and "planted case two"; good.sample.mjs clean; bad.sample.mjs 2
      failing, "planted check one" and "planted check two" in one test ("two planted checks"). All four as expected.
      Round 3: run 50564772556 on 4cba78e2a, the push of apps/mobile/test/tryout-proof.test.ts (one type error
      `const count: number = 'not a number'`, one failing case "planted failing case"), green. Its report job's
      step "Report, results and the lane check" printed, together: `apps/mobile/test/tryout-proof.test.ts:9: TS2322
      Type 'string' is not assignable to type 'number'.` and `apps/mobile/test/tryout-proof.test.ts: 1 failing` with
      `try-out proof planted failing case (no TZ, Asia/Kolkata, America/New_York): AssertionError: expected 'not a
      number' to be 3` (scenarios "a new unit test never run alone" and "a type error in a new test" proven). The
      removal commit (lab/tryout-code 2.8 "remove the planted proof test") was refused by the pre-push as behind
      main; lab/tryout-code was then deleted, so the planted file left with the branch and never reached main.
      The 3 run ids: 50557563678 (round 1), 50562214816 (round 2), 50564772556 (round 3).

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
      Replay record (20 Dec 2026, build chat; base = the fault commit's parent, head = the fault commit, as task 1.5
      after decision (8); the built tryout_plan.py, tryout_imports.py, flows_to_check.py, land.py, ci_scope.py,
      tryout_results.py copied into a temp worktree of the head, missing modules copied too; --no-history):
      - TF-016: F e8551c388 (R-698 coach note, progression.ts), 2 files: code.unit holds
        apps/mobile/test/tracker/progression.test.ts (B2cap) and r698Repeats.test.ts: present.
      - TF-028: F 24cbd55f9 (R-934 bottom bars; the run's own head), 23 files: r705NarrowWindow.test.ts and
        exerciseFormChoices.test.ts ABSENT. Cause (clear bug, fixed): both read the changed screens by path
        (readFileSync of 'app/session/add-exercise.tsx' and 'src/app/library/new.tsx'), which the import scanner did
        not count. Fix: tryout_imports.reached also counts a test file's own string that names an existing source
        file next to the test, under the app or under app/src (not followed further). test_tryout_imports.py 3 new
        cases, 2 red first (fd16d1e0f), green after (99ab80c60). Re-run with the fix (20 Dec 2026, scripts of
        land/r1099-12a-gate 8b77f5b8b): 23 files, code.unit 55 tests: r705NarrowWindow.test.ts and
        exerciseFormChoices.test.ts PRESENT.
      - TF-060: F 0bbc2f56d (R-946 admin Help box), 3 files: apps/dashboard/e2e/feedback.spec.mjs (which holds J30)
        is in code.panel; code.journeys is empty. J30 is a panel e2e journey, not a cross-role journey, so the
        panel spec is its place: present (read as the spec, not as code.journeys).
      - TF-081: F f0652bdbe (R-978 member form becomes steps), 18 files: code.journeys ["J1", "J5"], J4 ABSENT
        (xj-checkin.live.mjs, J4's admin spec, is in code.panel).
      - TF-094: F bb554049f (R-995 Sell steps), 11 files: code.journeys [], J4 ABSENT.
      DECIDED (build chat, 20 Dec 2026, "## Open from build" (17) pick A, per the coordinator's brief): code_plan
      adds every journey whose admin step's live spec (flows_to_check journey_map + admin_steps) is already in
      code.panel. test_tryout_plan.py 3 new cases red first (5e9dc4949), green after (8b77f5b8b, 42 OK). Re-runs:
      TF-081 (F f0652bdbe) code.journeys J1-J7, J4 PRESENT; TF-094 (F bb554049f) J1-J7, J4 PRESENT. Cost noted:
      both pushes picked 125 and 128 panel specs (support.mjs and live.config.mjs match nearly every word), so every
      journey whose spec is in that list joins: on such a push the round runs all 7 journeys in one qa-journeys
      run. The safer side (more tests, try-out only, never a shared run); narrowing the panel spec pick is its own
      card if the minutes matter. Ticked when land/r1099-12a-gate's CI is green.

- [x] 3.1 One key script for both phones: new scripts/ci/app_key.py (design A3.1); proof: new test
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
      **Built 19 Dec 2026:** red at cc2ca18d2 (ModuleNotFoundError app_key), green after: test_app_key.py 10 tests
      OK (11.6 s; it runs both scripts once on the real repo and they print the same iPhone key). ios_app_key.py is
      not edited. ci.yml line added after `test_lint_files.py` in the same quick step, whose READS gained
      .github/workflows/qa-device.yml and .github/workflows/ios.yml (test_step_reads.py OK). Builder note: `key_for()`
      filters by `app_input` itself, so the pure tests pass whole file dicts; an unknown phone raises ValueError and
      the script exits 2.

- [x] 3.2 Trial switches in one table: new scripts/ci/ios_switches.py and .github/workflows/ios.yml (design A3.1);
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
      **Built 19 Dec 2026:** red at edf32f576 (ModuleNotFoundError ios_switches), green after: test_ios_switches.py
      10 tests OK (0.19 s): the 4 named cases, the table is ios.yml's top-level env, no `memberPlan` on a non-comment
      line outside it, the 21 TRIAL_NAMES keep today's image part, and both ios.yml lines read the script. ci.yml line
      added after `test_app_key.py`. Builder notes: without the TRIAL_SWITCHES env (a laptop run) the script reads
      the table from ios.yml; line 226's text sits inside the iPhone key's build section, so the first iPhone run
      after this lands builds once (a new key), as any edit there does.

- [x] 3.3 Finding a kept app from any branch: new scripts/ci/kept_app.py, .github/workflows/qa-device.yml `build`,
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
          == 'none'`): `actions/cache/restore@v4`, key `qa-apk-<key>`, path `qa.apk`. Then "Kept app from another
          run" (id `kart`, `if: steps.kept.outputs.src == 'artifact'`): `actions/download-artifact@v4` with `name:
          qa-apk-${{ steps.appkey.outputs.key }}`, `run-id: ${{ steps.kept.outputs.run_id }}`, `github-token: ${{
          github.token }}` (it puts qa.apk and qa-build/permissions-check.txt in the workspace, as uploaded). Every
          build step from "Set up Node" up to and including "Build an emulator APK (x86_64)" gets `if:
          steps.kept.outputs.src == 'none' && steps.kcache.outputs.cache-hit != 'true'`. "Fingerprint the APK" (id
          `hash`) and "Permission list of this build" get NO kept-app condition: they run on every path (built,
          from main's cache, or from another run), so `sha256` is never empty and "Same APK as every other shard"
          keeps passing (review find 2). The permission-list run line gains a first guard: `[ -f
          qa-build/permissions-check.txt ] && { echo "permission list kept from the run that built this APK";
          exit 0; }`. The job's `outputs:` keep `sha256` and gain `app_key` (the key) and `app_run_id`
          (`steps.kept.outputs.run_id`). "Hand the APK to the shards"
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
      build step from "Set up Node" to "Build an emulator APK (x86_64)" holds the `src == 'none'` and cache-hit
      conditions, the steps "Fingerprint the APK" and "Permission list of this build" hold no `steps.kept` and no
      `cache-hit` text (the hash step is never skipped), the step "Kept app from another run" holds `src ==
      'artifact'` and `run-id`, the outputs hold sha256, app_key and app_run_id; ios.yml's
      cache save holds the main-only condition and the upload step exists; store-shots.yml and watch-lock.yml hold
      no `name: qa-apk` and hold `pattern: qa-apk*`.
      **Built 19 Dec 2026:** red at 925fb12d8 (ModuleNotFoundError kept_app), green after: test_kept_app.py 13
      tests OK (0.28 s), including test_the_hash_step_is_never_skipped (critic find 2 is fixed in the plan: the kept
      app is downloaded into the build job, so "Fingerprint the APK" and "Permission list of this build" have no
      `if:` and always run). test_step_reads.py OK; ci.yml line after `test_ios_switches.py`, READS gained
      store-shots.yml and watch-lock.yml. Builder notes, no decision: (1) store-shots.yml has 2 qa-apk DOWNLOADS,
      not 3; its third `name: qa-apk` is its own upload, which has no `pattern:` and stays; the test checks every
      qa-apk download (2 + 1) instead of "no `name: qa-apk`" (test edited in the green commit). (2) Both build jobs
      gained `permissions: actions: read, contents: read` (download-artifact with run-id needs actions: read; no
      step in either job uses the token for anything else; no workflow calls them with `uses:`). device-qa already
      has `actions: write`, which covers read, so (c)'s `actions: read` is not added twice. (3) `inputs.app_key` does
      not exist until task 1 adds it; the App key step reads it through env GIVEN_KEY (empty until then). (4) The
      iPhone artifact holds a tar of the app (`ios-app-kept.tgz`; an artifact loses the app's run bit, as the R-963
      hand-over already handles), unpacked into the cache restore's folder by "Use the kept app", whose `if:` also
      takes `steps.kept_art.outputs.src == 'artifact'`; the lookup runs for trials only, as the cache restore does.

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
      **Built 19 Dec 2026 (left open for the live proof):** red at db0b8ea0d (ModuleNotFoundError cache_budget), green
      after: test_cache_budget.py 7 tests OK (0.16 s): 10.69 GB with 67 `ios-app-` entries deletes only the oldest kept
      apps until under 9.5 GB and never main's newest gradle or npm cache; 8 GB deletes nothing; land/x gone is
      landed, land/y open is not (and is when its head is in main); preview.yml has no `cache: gradle`, its save is
      main-only; ios.yml (build job now `actions: write`) and land.yml run the budget after their save / landing.
      test_land.py and test_step_reads.py OK; ci.yml line after `test_kept_app.py`, READS gained preview.yml and
      land.yml. Builder notes, no decision: the land.yml step first checks out "$ROBOT_SHA" and has no
      continue-on-error (test_land.py's rule for every script step after the sweep), so cache_budget.py never exits
      non-zero (any failure is a warning); the preview.yml and ios.yml budget steps are main-only and
      continue-on-error; preview.yml's build job gained `permissions: contents: write, actions: write` (the
      top-level `contents: write` plus actions). Open: the live proof above, after this change lands on main.
      **Fix 19 Dec 2026:** Land robot run 50366271021 (land/c12a-a5 at f95774588) went red at "Drop the caches of
      landed branches": the step checks out the robot's commit (main), which has no cache_budget.py until this change
      lands. Red at ba22951ca (new case test_the_land_step_is_never_red_before_the_script_reaches_main), green after:
      the step's run gains `[ -f scripts/ci/cache_budget.py ] || { echo ...; exit 0; }` after the checkout;
      test_cache_budget.py 8 tests OK, test_land.py OK. Faulty red for the TIME-LOST log (the main chat logs it).
      Live proof still open (20 Dec 2026 00:16 UTC, build chat): no preview.yml run on main since cache_budget.py
      landed (c0f6639ee, 19 Dec 19:30 UTC); preview.yml runs on main only by hand (workflow_dispatch), and a run
      puts a new mettleup-preview-main.apk on the "preview" pre-release, so it is not started by a build helper.
      Cache total now: 8.57 GB in 48 entries (`gh cache list --limit 1000`), no gradle- cache on main yet.

- [x] 3.5 Maestro pinned: new .github/actions/install-maestro/action.yml used by 6 workflows (design A3.4); proof:
      new test scripts/ci/test_tool_pins.py.
      Spec: "Maestro is pinned and every run records its versions" (scenarios "one version everywhere", "a version
      bump"); "The try-out lane proves itself on every change to it" (scenario "the samples on a lane change").
      (a) action.yml (composite): input `version` with default = the pin; steps: `for i in 1 2 3; do curl -fLs
          "https://get.maestro.mobile.dev" | MAESTRO_VERSION="${{ inputs.version }}" bash && [ -x
          "$HOME/.maestro/bin/maestro" ] && break; sleep 10; done`, then `echo "$HOME/.maestro/bin" >>
          "$GITHUB_PATH"`, then `echo "MAESTRO_VERSION_USED=$("$HOME/.maestro/bin/maestro" --version | tail -1)" >>
          "$GITHUB_ENV"`.
      (b) The pin: use the version task 5.1 (a) wrote (task 5.1 is built before this task and proved `maestro
          check-syntax` on that x.y.z); write it as the default, never a newer release. Write the value and the date
          under this task.
      (c) Replace the install step in each of the 6 workflows with `uses: ./.github/actions/install-maestro` (each
          after its checkout step): ios.yml [643], qa-conditions.yml [249], qa-device.yml [267], qa-journeys.yml
          [115], store-shots.yml [80], watch-lock.yml [64]; keep each workflow's own PATH line only when the action's
          PATH line does not cover it.
      test_tool_pins.py: no file under .github/workflows holds `get.maestro.mobile.dev`; every workflow that runs
      `maestro ` in a run line uses `./.github/actions/install-maestro`; the action's default matches
      `^\d+\.\d+\.\d+$`.
      **Built 19 Dec 2026:** pin 2.14.0 (task 5.1's proved version, release cli-2.14.0; written 19 Dec 2026). Red at
      1091203c8 (5 of 6 failed: no action, 6 workflows curl the installer), green after: test_tool_pins.py 7 tests OK
      (about 1 s). ci.yml line after `test_cache_budget.py`; that step's READS gained qa-conditions.yml,
      qa-journeys.yml, the action and the 3 emulator shell scripts. Builder notes, no decision: (1) only ios.yml runs
      `maestro ` in a run line; the 5 Android workflows run it inside apps/mobile/qa/*.sh or scripts/ci/*.sh through
      the emulator runner's `script:`, so the test also reads `with: script:` and the repo shell scripts it names
      (it finds exactly the 6). (2) ios.yml keeps its R-963 wrapper as the step "Install Maestro" (id `maestro`, read
      by every flow's `if:` and the step-time line); the pinned install is a new step before it, "Install Maestro
      (pinned)" (id `maestro_get`, continue-on-error as before), and the wrapper step first fails when Maestro is
      missing, so `steps.maestro.outcome` still means "Maestro ready"; its own `.maestro/bin` PATH line is dropped
      (the action's covers it), the `mbin` line stays (written later, so the wrapper stays first on PATH).
      (3) qa-device.yml and qa-journeys.yml keep id `maestro_install` (their result step reads its outcome); the
      action waits 10 s between tries (task text) instead of their 20 s. (4) The action's install step is outside
      both app keys' build sections, so no app rebuilds. (5) Added a 7th case: scripts/ci/flow_syntax.py MAESTRO_PIN
      equals the action's default, so a bump cannot leave the pre-push syntax check on the old version.

- [x] 3.6 Versions recorded in every run, proof by the new test scripts/ci/test_versions_note.py and task 3.7's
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
      **Built 19 Dec 2026 (left open for task 3.7's live summaries):** red at a67c5b76d (ModuleNotFoundError
      versions_note), green after: test_versions_note.py 8 tests OK (about 1 s): the 3 keys always present, image
      parts joined with " | " and spaces collapsed, the exact summary line, the file and summary written, no
      arguments still writes 3 empty keys (exit 0), the newest available iOS runtime pick, and both workflows wire it.
      ci.yml line after `test_tool_pins.py` (READS already holds scripts/ci/, qa-device.yml and ios.yml). Builder
      notes, no decision: (1) Android: "Install the Android emulator (3 tries)" writes QA_IMAGE_LINE (the
      `--list_installed` line of the image it installed) to GITHUB_ENV; the emulator runner's `script:` became 2
      lines, the first `versions_note.py ... --image "${QA_IMAGE_LINE:-}" --image "$(adb shell getprop
      ro.build.fingerprint)" --runtime "" --out qa-out/versions.json || true` (right after boot; qa-out is uploaded
      as qa-out-<shard>), then today's run-device-qa.sh line unchanged. (2) iPhone: new step "Versions of this run"
      right after "Install Maestro" (id maestro), `if: !cancelled()`, continue-on-error; the runtime is printed by
      `versions_note.py --ios-runtime` from `xcrun simctl list runtimes -j` (identifier + build version, the same
      newest-available pick as the small-iPhone steps); file `$OUT/versions.json` (ios-out, uploaded). (3) The
      result record reading versions.json is task 1.13's part (section 1, not built yet). Open: the "Versions:" line
      in task 3.7's Android and iPhone run summaries.

- [x] 3.7 Proof rounds for the kept app: branch lab/tryout-keptapp; proof: 2 run ids each for Android and iPhone,
      with build minutes, written under this task.
      Spec: "Each phone's app key covers everything that builds that app" (scenarios "a test-only change reuses the
      Android app", "a test-only change reuses the iPhone app", "an app built on another branch"); "Maestro is
      pinned and every run records its versions" (scenario "versions in every run").
      The branch's first commit is the ci.yml ignore edit of task 1.2 (a), so its pushes start no ci.yml run.
      Before section 1 exists, start the runs by hand: Android through the dispatcher (the start guard refuses `gh
      workflow run qa-device...`; review find 7): `python scripts/ci/qa_dispatch.py --ref lab/tryout-keptapp
      --only uh --profile default`; iPhone with `gh workflow run ios.yml --ref lab/tryout-keptapp -f
      only=ios-r942` (a trial with no switch; allowed until task 9.1 switches the iPhone start guard on). Round 1
      builds (no kept app) and uploads `qa-apk-<key>` and `ios-app-<key>`. Then commit a comment-only change to
      apps/mobile/qa/uat-h.yaml and start both again the same way: the build job prints "APK reused from run <round
      1 id>" and its build steps are skipped (build minutes under 2 against about 20 and 31), its "Fingerprint the
      APK" step prints a 64-hex sha256, and the device-qa job is green with "Same APK as every other shard"
      printing the same sha256 as the build. Both runs' summaries hold the "Versions:" line. Delete the branch
      after. Any other result: write it under "## Open from build" and stop.
  PROOF (testing chat, 19 Dec 2026): Android round 1 Device QA 50368993197 build 20.6 min (built, saved qa-apk-07daacde...); round 2 50380126448 on a comment-only flow change: "APK reused from run 50368993197", build 24 s, device-qa green (same-APK check passed in every shard; 3.3 live shard proof). iPhone round 1 50369019034 build 55 min, run 91 min; round 2 50384990823: "iPhone app reused from run 50369019034 (artifact ios-app-92834654...)", build 52 s, run 25 min. Both summaries show "Versions: Maestro 2.14.0; image ...; runtime ..." (3.6 proof). Note: the iPhone image moved between rounds (20261207 -> 20261215) and the app was still reused, as find 4's fix intends.

## 4. A4 One gate before any shared run (scripts/ci, .github/workflows, apps/mobile/qa, openspec/config.yaml)

Built last of the six parts (after sections 5, 6, 3, 1 and 2): the plan script, the results store and the selector
check exist when these tasks start. Names used below: "the store" = the orphan branch `tryout-results` (task 1.13);
"the plan" = the dict `tryout_plan.py` prints (task 1.4 output keys, task 2.2 `code` key); Android profiles are
`owner` and `default`; iPhone sizes are `big` and `small` (the TAG values of task 1.10). Every new test below mocks
GitHub (`phone_gate.api`, `phone_gate.api_post`) and the store (a records list passed in), so it runs in seconds
with no network.

- [ ] 4.1 Try-out runs never count: new scripts/ci/tryout_runs.py (design A4.7); proof: new test
      scripts/ci/test_tryout_ignored.py, red before (ModuleNotFoundError), green after.
      Spec: "Every gate ignores try-out runs" (scenarios "a green try-out on the release commit", "the pilot's try/
      run", "a running try-out is not a twin", "the robot counts no try-out as a build check", "an iPhone flow in a
      try-out", "the pinning test"). Rows: none of its own (keeps release proof true).
      (a) tryout_runs.py, stdlib only: `is_tryout(run: dict) -> bool` is True when `run.get("head_branch") or ""`
          starts with `lab/` or `try/`, or `run.get("path") or ""` ends with `/qa-tryout.yml`, or
          `run.get("display_title") or ""` starts with `Try-out`; `shared(runs: list) -> list` returns
          `[r for r in runs if not is_tryout(r)]`.
      (b) scripts/ci/phone_gate.py `def api(path):` [104]: keep the request; replace `return json.load(r)` with
          `out = json.load(r)` then `if isinstance(out, dict) and isinstance(out.get("workflow_runs"), list):
          out["workflow_runs"] = tryout_runs.shared(out["workflow_runs"])` then `return out`; the first line of
          `api()` is `import tryout_runs` (phone_gate.py imports its local modules inside functions, as `import
          nightly` [586] does).
      (c) scripts/ci/qa_dispatch.py: the first line of each of `twins` [59], `would_cancel` [65] and `already_ran`
          [74] becomes `runs = tryout_runs.shared(runs)` (they get their runs from `pg.api`, already filtered; this
          is the second fence the pinning test reads).
      (d) scripts/ci/land.py: the first line of `def verdict(runs):` [96] becomes `runs = tryout_runs.shared(runs)`;
          in `def branch_runs(branch, workflow, alone=False):` [600] the list it returns is passed through
          `tryout_runs.shared(...)`.
      (e) test_tryout_ignored.py: one fake run list, exactly three runs at head_sha "c" * 40, all
          `status: completed, conclusion: success`: {display_title "Device QA (partial uf438a, api 34, profile
          owner)", head_branch "try/pilot-f438", path ".github/workflows/qa-device.yml"}, {display_title "Device QA
          (partial uf438a, api 34, profile owner)", head_branch "lab/x", path ".github/workflows/qa-device.yml"},
          {display_title "Try-out (lab/x)", head_branch "main", path ".github/workflows/qa-tryout.yml"}. Case 1:
          phone_gate `green_partials("c"*40, "owner")` with `urllib.request.urlopen` patched to return that list
          counts 0 runs. Case 2: qa_dispatch `twins(runs, "c"*40, want_key("uf438a", "owner"))` is empty. Case 3:
          land `verdict(runs)` gives the same value as `verdict([])`. Each assert message is the gate's name
          ("phone_gate", "qa_dispatch twins", "land verdict"), so a gate that stops ignoring them fails by name.
          Case 4, pattern table: is_tryout is True for {head_branch "lab/f438"}, {display_title "Try-out
          (lab/f438)"}, {path ".github/workflows/qa-tryout.yml", head_branch "main"}; False for {head_branch
          "land/lab-fix"}, {head_branch "tryout-results"}, {head_branch "preview/try-again"}.
      (f) Live pattern proof, run once and paste the output under this task: `gh api
          "repos/aucksy/ForgeAI/actions/workflows/qa-device.yml/runs?per_page=100" --jq ".workflow_runs" >
          <scratch>/runs.json` then `python -c "import json,sys; sys.path.insert(0,'scripts/ci'); import tryout_runs
          as t; r=json.load(open(sys.argv[1])); print(sum(map(t.is_tryout,r)), len(r))" <scratch>/runs.json`.
          Expected: a small first number (1 on 18 Dec 2026: the pilot) and 100.
      Built 20 Dec 2026 (build chat, land/r1099-12a-journeys-only): test_tryout_ignored.py red first (99f7f6838,
      ModuleNotFoundError; with the module but no wiring, the 4 gate cases fail by name), green after (53f1adddd, 7
      OK); ci.yml line after test_cache_budget.py. try/ branches count as try-outs (task text names lab/ and try/).
      (f) live: `48 100` (20 Dec 2026 00:18 UTC): 47 lab/ runs and 1 try/ run among the newest 100 qa-device.yml
      runs (the try-out rounds of tasks 1.x dispatched on lab/ since 18 Dec). Ticked when its land/ CI is green.

- [ ] 4.2 The store, extended (design A4.1 "Versions", A4.5 "Record"): scripts/ci/tryout_results.py gains
      `change_key`, faulty records and the latest-versions files; proof: new cases in
      scripts/ci/test_tryout_results.py.
      Spec: "No shared run of a test without a clean try-out" (scenario "a clean rebase keeps the try-outs"); "Try-out
      results are kept by exact versions" (scenario "other versions"); "A test version that went red as a test fault
      is not run again" (scenario "the fixed version"). Rows: F438 red 7 and TF-148 (read by task 4.4).
      (a) Record key `change_key` added after `app_key` in the exact key list of task 1.13; `add` fills it with
          `land.change_key(base, sha)` [563] (base = `git merge-base origin/main <sha>`), "" when that call fails.
      (b) New pure function `matches(rec: dict, file_ids: list, change_key: str, maestro: str) -> bool`: True
          exactly when `rec["file_ids"] == file_ids`, `change_key != ""`, `rec.get("change_key") == change_key` and
          `rec["maestro"] == maestro`. The record's `app_key`, `image` and `runtime` stay in the record for
          information only and are never compared (review find 4: the Android app key uses `$ImageOS`,
          `$ImageVersion` and the Java line, which exist only on a GitHub machine, and "latest" image files flip
          during GitHub's image rollouts, so a gate off a runner cannot work them out). `lookup` uses it: its
          `--app-key` and `--versions` options are replaced by `--change-key` (default "") and `--maestro` (default
          ""), and task 1.13's lookup case "a changed sub-flow blob, app key or runtime gives no match" becomes "a
          changed sub-flow blob, change key or Maestro version gives no match" in the same commit. New function
          `load_records(kind: str | None = None) -> list[dict]` (one shallow fetch of the store, then every
          `results/**/*.json` and `faulty/*.json` read; `kind` filters on the record's `kind`).
      (c) New sub-command `faulty-add --test <path> --blob <12 hex> --run <id> --words <text>` writes
          `faulty/<run_id>-<12 hex of the test path's sha1>.json` = `{"kind": "faulty", "test", "blob", "run_id",
          "label": "WRONG TEST", "tf": "", "words", "date"}`; never deleted by the 30-day clean-up.
      (d) New sub-command `latest --phone android|ios --file versions.json` copies the file to
          `versions/latest-<phone>.json` in the store (same push with 3 tries). New function `latest_versions(phone)
          -> dict` reads it, `{"maestro": "", "image": "", "runtime": ""}` when absent.
      (e) Protect the store from deletion, once: `gh api -X POST repos/aucksy/ForgeAI/rulesets --input
          <scratch>/rule.json` with rule.json = `{"name": "tryout-results kept", "target": "branch", "enforcement":
          "active", "conditions": {"ref_name": {"include": ["refs/heads/tryout-results"], "exclude": []}},
          "rules": [{"type": "deletion"}]}`. Proof: `gh api repos/aucksy/ForgeAI/rulesets --jq '.[].name'` prints
          "tryout-results kept"; paste it under this task.
      Test cases for `matches`: equal file ids, the same non-empty change_key and the same Maestro, with a
      different `app_key`, `image` and `runtime`, matches (clean rebase; another runner image); change_key "" on
      both sides with every other field equal (app key included) does not match; a different change_key does not
      match; a different `maestro` does not match; one different file id does not match. Other cases:
      `faulty-add` then `load_records("faulty")` returns that record; `latest` then `latest_versions("android")`
      returns the file; a 31-day-old faulty file survives the clean-up.
      Built 20 Dec 2026 (build chat, land/r1099-12a-gate): test_tryout_results.py red first (d03357370: 3 failures,
      10 errors of 37), green after (48c5a527d, 37 OK). (e) live: `gh api repos/aucksy/ForgeAI/rulesets --jq
      '.[].name'` prints "tryout-results kept" (ruleset id 30013968, 20 Dec 2026). Ticked when its land/ CI is green.

- [ ] 4.3 The one gate module: new scripts/ci/tryout_gate.py (design A4.1, A4.8 `preview_ok`); proof: new test
      scripts/ci/test_tryout_gate.py, red before, green after.
      Spec: "No shared run of a test without a clean try-out" (scenarios "a new Android flow without a try-out", "a
      new flow with a clean try-out", "a changed iPhone flow without a try-out", "a changed shared step without its
      whole try-out run", "an app change that affects old flows", "a test-only change with clean rounds", "a new unit
      test without a try-out", "a clean rebase keeps the try-outs", "still works: a branch with no test touched",
      "still works: a paperwork push to main"). Rows: TF-031 and every "pushed without being run once" row (A4.11).
      Pure functions, each tested:
      `entries(plan: dict, scope: str, part_of: dict) -> list[dict]`: one dict per test, keys `name, test, kind,
      sides, needs_whole`. Android: every path in `android_flows` -> `{name: <part of that flow from part_of>, test:
      <path>, kind: "android", sides: ["owner", "default"]}`; `whole_android` true -> one more `{name: "whole Android
      run in try-out mode", test: "whole-android", kind: "android", sides: ["owner", "default"], needs_whole:
      true}`. iPhone: every path in `ios_flows` and `whole_ios_sub` -> `{name: <file name>, test: <path>, kind:
      "ios", sides: ["big", "small"]}`. Code: every file in `code.unit[*]`, `code.worker`, `code.panel` -> kind
      "unit", "worker", "panel"; every J name in `code.journeys` -> kind "journey"; every app in `code.typecheck`
      -> `{name: "type check <app>", test: <app>, kind: "typecheck"}`; code sides = [""]. `scope`:
      `android:<parts comma-joined>` keeps Android entries whose name is in the parts (empty list = every Android
      entry); `ios:<names>` keeps iPhone entries (all of them; the trial-to-flow mapping is the plan's job);
      `code` keeps the 5 code kinds; `all` keeps everything.
      `missing(entries, records, ids_of, change_key, maestro) -> list[dict]`: an entry is clean when, for every
      side in its `sides`, a record with `test == entry["test"]`, `verdict == "clean"`, `profile == side` (code: any
      profile) passes `tryout_results.matches(rec, ids_of(entry), change_key, m)`, with m = `maestro` for kinds
      "android" and "ios" and "" for the code kinds (code records carry maestro ""); returns the entries that are
      not clean. No app key, image or runtime is read (review find 4). An entry of kind "typecheck" is never
      returned (review find 8): the push's own ci.yml type check is its record, so a type check never waits for a
      lab/ round; its `ids_of` (the app folder's tree id) is still defined for `faulty()`.
      `ids_of(entry)` (built by `check()` for one base and head) = `tryout_results.file_ids(k, entry["test"], head,
      extra)` (task 1.13, the same function the writer calls), with k = "whole-android" when `entry["test"] ==
      "whole-android"`, else `entry["kind"]`; extra = the plan's `whole_files` for whole-android; for kinds "unit",
      "worker" and "panel" `tryout_imports.result_key(entry["test"], tryout_imports.reached(entry["test"], <the
      head worktree>), <files changed base..head>, "", False)["changed"]` (vitest_only False: the gate's entries
      come from the scanner's plan); for "journey" the files under apps/ changed base..head, as task 1.13 says;
      None for "android", "ios" and "typecheck" (typecheck ids = `[git rev-parse <head>:<app folder>]`, the tree
      id).
      `faulty(entries, faulty_records, fault_rows, ids_of) -> list[tuple]`: `(name, run_id, words)` for each
      entry whose own blob (`ids_of(entry)[0][:12]`) equals a faulty record's `blob` for the same `test`, or a
      `tests` token `<test>@<blob>` in a docs/qa/test-faults.jsonl row (run id from the row's run field).
      `refusal(kind: str, name: str, topic: str = "", run: str = "", family: str = "") -> str`, exact words:
      kind "try-out": `REFUSED (try-out): <name> has no clean try-out for this version. Push this branch to
      lab/<topic> and wait for 'clean'.`; kind "faulty": `REFUSED (faulty version): <name> went red as a test
      fault in run <run>. Fix the test, try it out on lab/, then run it.` plus, when family is not empty, a second
      line `Same word or id in: <family>`; kind "preview": `REFUSED (Preview): shared phone runs on preview/ wait
      for his Preview yes. Run a try-out on lab/<topic> instead.`; kind "held-tryout": `held: no clean try-out:
      <name>`; kind "held-faulty": `held: faulty version: <name> went red as a test fault in run <run>`.
      `topic_of(ref)` = the text after the first `/` (`land/pick-x` -> `pick-x`).
      `preview_ok(tasks_text: str, away: bool) -> bool`: True when a line matches `^\s*(?:[-*]\s*)?Preview
      yes:\s*"[^"]+"` (multiline), or when `away` and a line matches openspec_guard.py's `Preview skipped:` pattern;
      copy both patterns from ~/.claude/hooks/openspec_guard.py (search `Preview yes` there, lines 884-885) with a
      comment `# copied from openspec_guard.py (12a A4.8); keep the two the same`.
      Glue (not pure; covered by tasks 4.5, 4.7 to 4.9): `plan_for(base, head)` runs `tryout_plan.plan(base, head)`
      inside a throw-away worktree of head, made and removed the way land.py `phone_plan` [580] does; `versions(head)
      -> str` = only the Maestro pin, from `git show <head>:.github/actions/install-maestro/action.yml` (the
      `default:` of the version input); image and runtime are not read (`latest_versions` stays in the store for
      information only); `check(base, head, scope) -> (lines, exit)` with change_key = `land.change_key(base, head)
      or ""` = faulty first (exit 8, one refusal per hit), then `missing(entries, records, ids_of, change_key,
      versions(head))` (exit 7, one try-out refusal per entry), else `([], 0)`; any store or git error -> `(["cannot read
      try-out results: <error>"], 1)`. `robot_hold(base, head, tip) -> str | None` uses scope `code` when the tip
      matches land.PHONES_SKIP_RE or land.FIXES_RED_RE, else `all`, and returns the first held line (names joined
      with ", "); an error returns `held: cannot read try-out results: <error>`. `prepush(base, sha, ref) -> list`:
      no gate (`[]`) unless ref is `refs/heads/main`, `refs/heads/land/...` (scope `all`) or
      `refs/heads/preview/...` (scope `code`); a ref `refs/heads/land/release-*` returns `[]` before any plan
      (`land.is_release_branch(ref[len("refs/heads/"):])`, review find 9: the version bump lands while landing is
      paused, the same rule as land.py `needs_phones` [365]); a store error returns `[]` after printing `could not
      read try-out results; the robot checks again`.
      Test cases (records built in the test): a plan with new flow uat-rel-f438a-pick.yaml in part uf438a and no
      record gives exactly `REFUSED (try-out): uf438a has no clean try-out for this version. Push this branch to
      lab/x and wait for 'clean'.` for ref land/x; clean records on owner and default give no line; a clean record
      on owner only gives the refusal; `whole_android` true with clean records for its 5 callers only gives the
      "whole Android run in try-out mode" entry; an iPhone changed flow names its file; a new unit test with no
      record gives a refusal naming the test file; a record whose app key, image and runtime differ but whose file
      ids, non-empty change key and Maestro pin equal passes; a record with another Maestro pin gives the refusal;
      a change key of "" on the push gives the refusal even with an equal-looking record; `ids_of` of the
      whole-android entry equals `file_ids("whole-android", "whole-android", head, whole_files)`; a plan whose only
      code entry is `code.typecheck: ["apps/mobile"]`, with no record at all, gives `([], 0)` (find 8); an empty
      plan gives `([], 0)`; robot_hold on a tip "Phones-skip: needs the new server function" with
      a new flow and a clean unit test gives None; the same tip with a new unit test and no record gives `held: no
      clean try-out: <file>`; preview_ok is True for `Preview yes: "looks good" (2026-12-19 10:00)` and `- Preview
      yes: "ok" (2026-12-19 10:00)`, False for `` `Preview yes: "<his words>" (<date time>)` here.``, for `- [ ]
      8.2 After his "looks good": ... writes `Preview yes: ...`` and for a bare `Preview yes:`; prepush with a
      raised store error returns [] and prints the exact words; prepush for ref `refs/heads/land/release-1.4.0`
      whose diff changes apps/mobile/app.json and a flow with no record returns [] and never calls `plan_for`.
      Built 20 Dec 2026 (build chat, land/r1099-12a-gate): test_tryout_gate.py red first (de343f9a0,
      ModuleNotFoundError), green after (64084a06f, 26 OK); ci.yml line added. Build choices (the safer side each
      time): (1) the writer (tryout_results.py add) now records the Maestro pin read from
      .github/actions/install-maestro/action.yml when no --maestro is given; qa-tryout.yml passes none, so before
      this every phone record held maestro "" and could never match the gate's pin (2.14.0). (2) The gate keys a
      code test with the writer's own function (tryout_results.code_inputs), so the gate and the writer can never
      disagree on a code test's file ids. (3) The lane samples (paths holding /tryout-samples/) are never gate
      entries: they prove the lane, not a change. Ticked when its land/ CI is green.

- [ ] 4.4 Faulty versions: new scripts/ci/faulty_versions.py, scripts/ci/test_faults.py row field, scripts/ci/qa_label.py
      row suggestion, .github/workflows/qa-device.yml and ios.yml calls (design A4.5); proof: new test
      scripts/ci/test_faulty_versions.py and new cases in scripts/ci/test_test_faults.py.
      Spec: "A test version that went red as a test fault is not run again" (scenarios "F438 red 7 again", "the
      fixed version", "the family is named", "an iPhone flow", "a unit test", "an app bug is not a faulty version",
      "still works: an old main flow's wrong-test red"). Rows: F438 red 7 / TF-148 (run 50275887354).
      (a) faulty_versions.py `record --labels <labels json> --sha <sha> --run <run id> [--tryout]`: with --tryout
          print `try-out run: no faulty version recorded` and exit 0. Else read the labels json (its keys are those
          qa_label.py writes with `--json`; read the writer to get them) and keep rows labelled `WRONG TEST`; for each
          red Android part take its flows (flows_to_check.part_map() [73], inverted to part -> flows) plus their
          sub-flows; for each red iPhone flow take its file; keep only files that are A or M in `git diff
          --name-status $(git merge-base origin/main <sha>) <sha>`; for each, call `tryout_results.py faulty-add`
          with its blob (`git rev-parse <sha>:<path>`, first 12 hex) and `--words` = the word or id the row's WHY
          line quotes when selector_check.py (task 6.1) finds it missing from the app, else "". Print one line per
          record: `faulty version recorded: <path>@<blob> (run <id>)`; an APP BUG or CLOUD MACHINE row records
          nothing.
      (b) `blob <path> --sha <sha>` prints `<path>@<first 12 hex of git rev-parse <sha>:<path>>`.
      (c) scripts/ci/test_faults.py `def row_problems(r):` [123]: an optional key `tests` (a list); each item must
          match `^(?P<path>[^@\s]+)@(?P<blob>[0-9a-f]{12})$`, else the problem text `tests: "<item>" is not
          <path>@<12 hex blob>`. test_test_faults.py cases: `apps/mobile/qa/uat-rel-f438a-pick.yaml@1bece62b2a3c`
          passes; upper-case hex, a path with a space and a 7-hex blob each give the problem; a row without `tests`
          passes as before.
      (d) qa_label.py: the suggested fault-log row it prints for a WRONG TEST verdict gains `"tests": [...]` from
          `faulty_versions.blob` for each new or changed flow of the red part (none on main). test_qa_label.py: the
          fixture's suggested row on main has no `tests` key (byte for byte the old output).
      (e) .github/workflows/qa-device.yml `report` job, right after the step that runs `python3
          scripts/ci/qa_label.py report qa-out ... --json qa-labels/labels.json` [401]: a step "Record faulty
          versions" with `if: always() && inputs.tryout != true` running `python3 scripts/ci/faulty_versions.py
          record --labels qa-labels/labels.json --sha "$GITHUB_SHA" --run "$GITHUB_RUN_ID"`; the job gets
          `contents: write`. ios.yml: the same step right after the step that runs `python3 scripts/ci/qa_label.py
          dir "$OUT" --platform ios ... --json "$OUT/labels.json"` [2139] with `--labels "$OUT/labels.json"`, the
          same `if:` on its try-out input (`inputs.tryout_flows == ''`), `contents: write` on that job. Both jobs
          also run, in the same step after the record line, `python3 scripts/ci/tryout_results.py latest --phone
          android|ios --file <the versions.json of task 3.6>` (kept for information only: the gate no longer
          compares image or runtime, task 4.2 (b)).
          These steps must never turn a shared run red (review find 5). Each of the two steps gets
          `continue-on-error: true` and its run block is exactly:
          `git fetch --no-tags --quiet --unshallow origin || git fetch --no-tags --quiet origin` (the report
          checkout is shallow, so merge-base would fail), then `git fetch --no-tags --quiet origin
          +refs/heads/main:refs/remotes/origin/main`, then the record line, then the latest line only when the
          versions.json file exists (`[ -f <file> ] && ...`), each line ending `|| echo "::warning::Could not record
          faulty versions or the latest versions (this run's result is unchanged)."`.
          New case in scripts/ci/test_tryout_workflow.py: in qa-device.yml and in ios.yml the step "Record faulty
          versions" has `continue-on-error: true`, its run holds `--unshallow`, `refs/heads/main:refs/remotes/origin/main`
          and `::warning::`, and its `if:` holds the try-out condition.
      test_faulty_versions.py (a temp git repo with a local bare remote): a WRONG TEST label on part uf438a whose
      flow was added on the branch records one faulty record with its blob; the same label with the flow unchanged
      since main records nothing (still works: an old main flow); an APP BUG label records nothing; `--tryout`
      records nothing; an iPhone red flow `ios-r1023-quiet-join` added on the branch records its file; `blob`
      prints 12 lower-case hex after `@`.
      Built 20 Dec 2026 (build chat, land/r1099-12a-gate): red first (1e318f0ca: test_faulty_versions
      ImportError, test_test_faults 1 failure, test_tryout_workflow 2 failures), green after (b5872b955:
      test_faulty_versions 7 OK, test_test_faults 53 OK, test_tryout_workflow 39 OK); ci.yml line for
      test_faulty_versions.py added. (d) NOT built, by design of the code as it is: qa_label.py prints no suggested
      fault-log row today (it prints verdicts and a JSON of labels only; the fault-log row is written by the chat
      that reads the red), so there is no row to gain a `tests` key. The `tests` field is still checked when a chat
      writes it (part c), and faulty records come from the report step (part e), which is what the gate reads.
      If qa_label.py ever prints a suggested row, it gains `tests` then. Ticked when its land/ CI is green.

- [ ] 4.5 The dispatcher's gates, Android: scripts/ci/qa_dispatch.py exits 7, 8 and 9 (design A4.2, A4.8); proof:
      new test scripts/ci/test_dispatch_gates.py, red before, green after; test_release_speed.py unchanged and green.
      Spec: "No shared run of a test without a clean try-out" (scenarios "a new Android flow without a try-out", "a
      new flow with a clean try-out"); "A test version that went red as a test fault is not run again" (scenarios
      "F438 red 7 again", "the family is named"); "Shared phone runs on preview/ wait for his Preview yes"
      (scenarios "before his Preview yes", "after his Preview yes", "a try-out before his yes"); "The runs around
      the try-out keep working" (scenario "still works: the nightly"). Rows: F438 red 7, G8 (A4.11).
      (a) In `main()`, right after the block that ends `print(f"ERROR: {a.ref} is at {head[:12]}, not
          {a.sha[:12]}: a dispatch runs the ref's head")` / `return 1` [116-118], insert in this order: (1) Preview:
          when `a.ref` starts with `preview/`, fetch `openspec/changes/<id>/tasks.md` at head (`pg.api` on
          `/repos/{pg.REPO}/contents/openspec/changes/<id>/tasks.md?ref=<head>`, base64 `content`), and when
          `tryout_gate.preview_ok(text, away)` is False (away = the same away flag openspec_guard.py reads; a
          missing file counts as no line) print `tryout_gate.refusal("preview", "", topic_of(a.ref))` and return 9;
          (2) the gate: `base = git merge-base origin/main <head>` (after `git fetch --no-tags origin main
          <a.ref>`), `lines, code = tryout_gate.check(base, head, "android:" + a.only)`; when code is not 0 print
          each line and return code (8 for a faulty version, 7 for no clean try-out, 1 for a store error). The
          twin (3), nightly (6, 5) and R-927 (4) checks follow unchanged; `--check` returns before the start as
          today, so it runs every gate and starts nothing.
      (b) The docstring's exit list [12-19] gains: `7 = a new, changed or affected test has no clean try-out
          (12a A4.1), 8 = a test version that went red as a test fault (12a A4.5), 9 = a preview/ ref before his
          Preview yes (12a A4.8).`
      test_dispatch_gates.py (pg.api, pg.api_post, rp.git and tryout_gate.plan_for patched): a plan with uf438a
      new and no record exits 7 with the exact try-out words and posts nothing; the same with clean owner and
      default records posts one dispatch and exits 0; a faulty record for uf438a's blob from run 50275887354
      exits 8 with `REFUSED (faulty version): uf438a went red as a test fault in run 50275887354. Fix the test,
      try it out on lab/, then run it.`, and with words "Up next" and selector_check `uses` patched to return
      ["uat-x.yaml"] the next line is `Same word or id in: uat-x.yaml`; ref preview/pick-exercises-by-body-part
      with a tasks.md holding no line exits 9 with the exact Preview words naming
      lab/pick-exercises-by-body-part; the same with `Preview yes: "looks good" (2026-12-19 10:00)` goes on to the
      gate; `--nightly` on main (merge-base = head, empty plan) is never refused; `--check` with every gate
      passing prints today's OK line and posts nothing.
      Built 20 Dec 2026 (build chat, land/r1099-12a-gate): test_dispatch_gates.py red first (f11904a35, 10 errors),
      green after (f543c7263, 10 OK); test_release_speed, test_tryout_ignored, test_behind_main OK. DECISIONS:
      (1) exit 7 was already taken (19 Dec 2026, R-1099 behind-main refusal, test_behind_main.py), so "no clean
      try-out" exits 10; 8 and 9 as planned; tryout_gate.check still returns 7 and the dispatcher maps it. (2) Away
      flag: the dispatcher cannot see it (it lives in the chat's settings, not in the repo or on a runner), so it
      always reads "not away": only a `Preview yes:` line opens a preview/ shared run. (3) Not gated: main
      (merge-base = head), land/release-*, v* tags, and lab/ and try/ refs (those runs are try-outs themselves and
      never count, task 4.1). (4) The gate runs after the behind-main check; git or store errors exit 1 (fail
      closed). Ticked when its land/ CI is green.

- [x] 4.6 R5 words in openspec/config.yaml (design A4.8 last bullet); proof: the two grep counts below print 1.
      Made through the openspec skill (Skill `openspec`).
      Spec: "Shared phone runs on preview/ wait for his Preview yes" (scenario "the config words").
      (a) The tasks rule on the Preview gate (the line starting `- "Gate 'Preview: yes' (F408, his normal rule 17
          Dec 2026)` [62]) gains at its end: `Shared phone runs (Android and iPhone, through
          scripts/ci/qa_dispatch.py) come after that line in tasks.md; before it a plan has only unit tests, the
          type check and try-out rounds on lab/<change id>; the dispatcher refuses earlier shared runs.`
      (b) The apply line [74] starting `- "Gate 'Preview: yes' (his normal rule, 17 Dec 2026): never push land/
          before tasks.md holds` becomes `- "Gate 'Preview: yes' (his normal rule, 17 Dec 2026): never push land/
          or start a shared phone run on preview/ before tasks.md holds` with the rest of the line unchanged.
      Proof: `grep -c "the dispatcher refuses earlier shared runs" openspec/config.yaml` prints 1 and `grep -c
      "or start a shared phone run on preview/ before tasks.md holds" openspec/config.yaml` prints 1; and
      `openspec.cmd validate --all --strict` (PowerShell, Node on PATH) prints no new error.
      Done 20 Dec 2026 (build chat, through the openspec skill): both greps print 1; validate --all --strict gives
      "14 passed, 8 failed (22 items)" before and after the edit (the same 8 older changes and spec; no new error).

- [ ] 4.7 The dispatcher starts iPhone runs: scripts/ci/qa_dispatch.py `--phone ios` (design A4.9); proof: new
      test scripts/ci/test_dispatch_ios.py, red before, green after; one real trial in task 9.1 (4).
      Spec: "The dispatcher starts iPhone runs" (scenarios "an iPhone trial", "a whole iPhone run", "an iPhone
      twin", "an unknown iPhone name", "still works: Android dispatches"); "No shared run of a test without a
      clean try-out" (scenario "a changed iPhone flow without a try-out"); "Shared phone runs on preview/ wait for
      his Preview yes" (scenario "an iPhone run on preview/"). Rows: the hand-started `ios-r1060-door-light` run
      (A4.11).
      (a) New arguments: `--phone` (choices android, ios; default android) and `--mac` (default ""). With `--phone
          android` every path is today's, byte for byte.
      (b) `--phone ios`: `--profile` other than default, `--api` other than 34, a non-empty `--env` or `--extra`
          each exit 1 with `ERROR: --<name> is for Android runs only`. Names = `re.split(r"[,\s]+", a.only.strip())`
          minus empties. The allowed names come from ios.yml at head (`pg.api` contents of
          `.github/workflows/ios.yml?ref=<head>`), regex `TRIAL_NAMES="([^"]+)"` [82], split on spaces; an unknown
          name exits 1 with `ERROR: unknown iPhone name: <name> (ios.yml TRIAL_NAMES)`. When ios-r950 or ios-r1014
          (land.IOS_ALONE [339]) comes with other names, exit 1 with `ERROR: <name> runs alone: start it in its own
          run`.
      (c) Gates as task 4.5 (Preview 9, faulty 8, try-out 7 with scope `ios:<names comma-joined>`), then the twin:
          new pure `ios_key(title: str) -> frozenset | None` = the names split from `phone_gate.IOS_TRIAL_TITLE`
          [1339] group 1 (on commas and spaces), `frozenset()` for a title starting `iPhone build (simulator)`, None
          otherwise; a queued or running ios.yml run at head with the same key exits 3 with `REFUSED: run <id>
          (<status>) already runs only=<names> on <sha12>: <url>. Write that run id on the card; do not start
          another.` (`--nightly` keeps exits 5 and 6 for an empty --only, using the same key).
      (d) The start: POST `/repos/{REPO}/actions/workflows/ios.yml/dispatches` with `{"ref": a.ref, "inputs":
          {"only": " ".join(names)}}` (plus `"mac": a.mac` when given); find the new run with the same 6 x 5 s
          search as today and print `STARTED: ios.yml only=<names or (whole run)> on <ref> (<sha12>): run <id>`.
      (e) Docs: `grep -rlE "workflow run ios(\.yml)? " docs CLAUDE.md apps/mobile/CLAUDE.md scripts` must list no
          file that tells a chat to start ios.yml by hand (on 18 Dec 2026 it lists only docs/CLAUDE-NOTES.md line
          383, a past-run log, and lines naming ios-release.yml, another workflow: leave those). Any other hit is
          changed to `python scripts/ci/qa_dispatch.py --phone ios --ref <branch> --only <names>`.
      test_dispatch_ios.py: `--phone ios --ref land/x --only ios-gate-qr` with gates passing posts once to ios.yml
      with inputs `{"only": "ios-gate-qr"}`; `--phone ios --ref main` posts `{"only": ""}`; `--only
      "ios-full-workout ios-r951"` is split into 2 names; `--only ios-r1060-door-light` exits 1 naming it; `--only
      ios-gate-qr,ios-r950` exits 1 naming ios-r950; a running run titled "iPhone trial only=ios-gate-qr [land
      0123456789ab]" at head exits 3; `--phone ios --profile owner` exits 1; preview/x with no Preview line exits
      9; an Android call with today's arguments posts the same dispatch as before (still works).
      Built 20 Dec 2026 (build chat, land/r1099-12a-gate): test_dispatch_ios.py red first (987cf998d, 10 errors of
      11; the Android case passes today), green after (9ed290b7e, 11 OK). DECISION: the names go to ios.yml
      comma-joined, not space-joined: ios.yml's "Trial names" step deletes every space from `only` (`tr -d ' '`),
      so "a b" would reach it as "ab". (e) grep: only docs/CLAUDE-NOTES.md (a past-run log) and docs/RELEASE.md
      (ios-release.yml), nothing to change. One real trial stays with task 9.1 (4).

- [ ] 4.8 The landing robot holds without clean try-outs: scripts/ci/land.py (design A4.3); proof: new test
      scripts/ci/test_land_tryout.py, red before, green after; the existing land tests unchanged and green.
      Spec: "No shared run of a test without a clean try-out" (scenarios "a changed shared step without its whole
      try-out run", "the robot backs up the push check", "a clean rebase keeps the try-outs", "a red-main fix that
      changes a test", "still works: a branch with no test touched", "still works: a phones-skip branch"); "The
      robot works out the phone tests a land branch touches" (scenario "A phone-test tool edit"); "The runs around
      the try-out keep working" (scenarios "still works: the landing robot", "still works: the robot's phone items
      after clean try-outs"). Rows: TF-031 (A4.11).
      (a) In `def state(...)` [858], right after the line `phones = phones_state(branch, head, main_sha, deadline)`
          [881], add: `th = None if is_release_branch(branch) else tryout_gate.robot_hold(git("merge-base",
          main_sha, head, check=False), head, git("log", "-1", "--format=%B", head, check=False))` and `if th:
          phones = {**phones, "items": [], "tryout_hold": th}` (so `start_phones_safely` [1018] has no item to
          start). No hold on land/release-* (review find 9: the version bump lands while landing is paused; the
          same rule as `needs_phones` [365]).
      (b) In the block `if action in ("land", "rebase", "rebase_land"):`, right after `hold = owed_hold(...)` and
          before `if hold:`, add `if not hold and phones and phones.get("tryout_hold"): hold =
          phones["tryout_hold"]`; the existing `if hold: action = "held"` then holds the branch and the log line is
          the hold text.
      (c) `def phone_items(plan, key, paths=())` [373]: the branch `elif any(is_phone_tool(p) for p in paths):
          items.append(_whole(*WHOLE_DEFAULT, key))` is removed (a tool edit is held by the try-out gate's "whole
          Android run in try-out mode" entry instead); its docstring sentence "a phone-tool edit with no Android
          item adds one whole default run (F406)" becomes "a phone-tool edit needs a clean whole Android try-out
          (12a A4.3), not a strict whole run". The test that pins the old whole run (search scripts/ci/test_land*.py
          for `is_phone_tool` or `WHOLE_DEFAULT` with a tool path) is changed to expect no item, in the same commit.
      test_land_tryout.py (git, phones_state and the store patched): land/x with a new flow and no record ->
      action "held", hold `held: no clean try-out: uf438a`, phones items []; with clean records on both profiles
      -> action and items exactly as without this change; a changed sub-flow with only its callers clean -> `held:
      no clean try-out: whole Android run in try-out mode`; a run-device-qa.sh edit with no clean whole try-out ->
      held, and no strict whole run item; the same edit with clean `whole-android` records on owner and default
      whose file_ids equal `tryout_results.file_ids("whole-android", "whole-android", head, ["apps/mobile/qa/run-device-qa.sh"])`
      -> not held, no strict whole run item (the task 1.18 record releases the hold); tip "Fixes red: 123" with a changed unit test and no record -> held
      naming the test; tip "Phones-skip: needs the new server function" with a new flow -> not held; only
      scripts/ and docs/ files -> not held; a robot rebase with the same change key and a record from before the
      rebase -> not held; branch land/release-1.4.0 changing apps/mobile/app.json and a flow with no record -> not
      held and `robot_hold` never called (find 9).
      Built 20 Dec 2026 (build chat, land/r1099-12a-gate): test_land_tryout.py red first (47274a710, 10 errors),
      green after (5f3281661, 10 OK); test_land.py 154 OK. Build choices (the safer side each time): the hold is
      asked once per robot run (cached by merge base and head: robot_hold plans in a worktree); a branch whose
      phones verdict is "wait" with a try-out hold shows "held" with the line instead of phones_wait (its items
      never start, so it would wait silently); test_land.py's F406 case now expects no item, and its setUpModule
      stubs land.tryout_hold (its cases are about the robot's other rules; the hold has its own test file).

- [ ] 4.9 The pre-push hook: scripts/ci/prepush_fast.py calls the gate (design A4.4); proof: 3 new cases in
      scripts/ci/test_prepush_fast.py.
      Spec: "No shared run of a test without a clean try-out" (scenarios "an app change that affects old flows", "a
      new unit test without a try-out", "a preview/ push with a new phone flow", "a preview/ push with a new unit
      test", "still works: a paperwork push to main"); "The runs around the try-out keep working" (scenario "still
      works: Preview builds"). Rows: TF-031 (A4.11).
      (a) In `def check_push(p, python, node, fetch=True):` [503], right after the block that prints the hold and
          returns (`if hold:` / `print(hold)` [535-536]) and before the steps are picked, add: `refused =
          tryout_gate.prepush(git("merge-base", "origin/main", sha), sha, ref)` (sha and ref = the values
          check_push already uses for this push) and `if refused: print("\n".join(refused)); return 1`.
      (b) Docstring item 2 [12-14]: the sentence "Lock for new-test-not-run-alone: a new test meets its first run
          on a land branch, where a red stops nothing but that branch." becomes "Lock for new-test-not-run-alone:
          tryout_gate refuses a land/, preview/ or main push whose new, changed or affected test has no clean
          try-out (12a A4)."
      Cases (tryout_gate.plan_for and the store patched): land/x with a new flow and no record returns 1 and prints
      the try-out refusal; preview/x with a new flow (phones out of scope) and clean code records returns 0;
      preview/x with a new unit test and no record returns 1 naming the test.
      Built 20 Dec 2026 (build chat, land/r1099-12a-gate): 3 cases red first (TryoutGateBeforePush, 3 failures),
      green after (9936f4f3f, test_prepush_fast 56 OK). The cases patch tryout_gate.evaluate (the layer under the
      plan and the store) and check the scope and the exact words.

- [ ] 4.10 No automatic second try for a new or changed test: new scripts/ci/new_flows.py,
      .github/workflows/qa-device.yml, apps/mobile/qa/run-device-qa.sh, .github/workflows/ios.yml,
      scripts/ci/qa_label.py `cloud_retry` (design A4.6); proof: new test scripts/ci/test_new_flows.py, new cases in
      scripts/ci/test_qa_label.py and scripts/ci/test_tryout_workflow.py.
      Spec: "No automatic second try for a new or changed test" (all 9 scenarios: "the F438 automatic second try", "a
      new flow's part on land/", "a new iPhone flow", "a wrong-test red on a new or changed flow", "a test fault
      labelled a cloud fault on a new flow", "a try-out round", "still works: an old flow's cloud red", "still
      works: old flows keep their tries", "still works: an old flow's wrong-test red on land/"); MODIFIED
      "Unprotected panel tests and iPhone flows get one second try; protected ones do not" (scenario "A new or
      changed iPhone flow fails once"); MODIFIED "A red Android phone run on a land/ branch re-runs once by itself"
      (scenario "a faulty-test row on a new or changed flow"). Rows: attempt 2 of 50275887354 (A4.11).
      (a) new_flows.py `--android` prints the space-joined parts (flows_to_check.part_map() [73]) of every
          `apps/mobile/qa/*.yaml` that is A or M in `git diff --name-status $(git merge-base origin/main HEAD) HEAD`,
          plus the parts of the callers (flows_to_check.callers_of() [155]) of a changed sub-flow; `--ios` prints
          the space-joined file stems of A or M files under `.maestro/ios/` and of the iPhone flows tryout_plan.py
          puts in `ios_flows`. On main (merge-base = HEAD) both print an empty line.
      (b) qa-device.yml `plan` job [93]: output `new_parts: ${{ steps.newparts.outputs.list }}` and a step `id:
          newparts` running `git fetch --no-tags origin main` and `echo "list=$(python3 scripts/ci/new_flows.py
          --android)" >> "$GITHUB_OUTPUT"`. The device-qa job [218] gets env `QA_NEW_PARTS: ${{
          needs.plan.outputs.new_parts }}` and its first run step prints `echo "QA_NEW_PARTS: $QA_NEW_PARTS"`.
      (c) run-device-qa.sh: right before the line `if [ "$UPART_APPBUG" = 1 ] || [ "${QA_RETRY:-1}" = 0 ]; then`
          [5586], insert the one line `case " ${QA_NEW_PARTS:-} " in *" $n "*) log "NO RETRY $up: new or changed
          flow"; UPART=""; UPART_REDS="$UPART_REDS $n"; status=$prev; return 1 ;; esac`.
      (d) ios.yml, in the job whose wrapper holds `case "${name#ios-}" in $pat) protected=1 ;; esac` [752]: a step
          "New or changed flows" right after its checkout, running `git fetch --no-tags --unshallow origin || git
          fetch --no-tags origin main` then `echo "IOS_NEW_FLOWS=$(python3 scripts/ci/new_flows.py --ios)" >>
          "$GITHUB_ENV"` and `echo "IOS_NEW_FLOWS: $(python3 scripts/ci/new_flows.py --ios)"`; in the wrapper,
          right after the `set +f` [754] that closes the IOS_NO_RETRY loop, add `case " ${IOS_NEW_FLOWS:-} " in *"
          $name "*) echo "NO RETRY $name: new or changed flow"; protected=1 ;; esac`.
      (e) qa_label.py `def cloud_retry(repo, run_id, token, summary=None):` [880], right after `run = api(...)`:
          (1) `if tryout_runs.is_tryout(run):` return the function's no-re-run result with the reason `no re-run: a
          try-out run`; (2) after the job logs are read, when any red job's log matches `NO RETRY (\S+): new or
          changed flow`, or its red parts (its `PART <U> FAILED` lines; none -> the parts after `QA_NEW_PARTS:`
          planned for the job) meet the parts on its `QA_NEW_PARTS:` line, or its red iPhone flows meet its
          `IOS_NEW_FLOWS:` line, return the no-re-run result with the reason `no re-run: the red part runs a new or
          changed flow`, whatever the rows' labels. Use the same return shape the function already uses for its
          other no-re-run reasons (search `no automatic re-run` in it).
      Cases: test_new_flows.py (temp git repo): an added flow's part is printed; a changed sub-flow prints its
      callers' parts; main prints an empty line. test_qa_label.py: the regex takes UF438A from `... [qa] NO RETRY
      UF438A: new or changed flow` and ios-r1023-quiet-join from `NO RETRY ios-r1023-quiet-join: new or changed
      flow`, and matches neither `NO RETRY UF438A: red on its only try (this part never runs twice)` nor `NO RETRY
      U705: the first try showed an APP BUG (the WHY line above)`; a run on lab/x gives `no re-run: a try-out run`;
      a red job with `QA_NEW_PARTS: uf438a` and `PART UF438A FAILED` labelled CLOUD MACHINE gives `no re-run: the
      red part runs a new or changed flow` (TF-148); the same job with `QA_NEW_PARTS:` empty and every row CLOUD
      MACHINE re-runs as today. test_tryout_workflow.py: qa-device.yml's plan job has output `new_parts`, device-qa
      has env `QA_NEW_PARTS`, run-device-qa.sh holds the case line once, ios.yml holds `IOS_NEW_FLOWS` in the
      wrapper.
      Built 20 Dec 2026 on land/r1099-12a-gate (not on main yet): red first 6b81b1d08 (test_new_flows.py import
      error; NewFlowNoRetry 4 failures and 1 error, its still-works case already green; NewFlowsNoRetry 1 failure
      and 3 errors), green 5cbc767a9 (test_new_flows 5 OK, test_qa_label 92 OK, test_tryout_workflow 43 OK; also
      test_ios_switches, test_tryout_copy, test_tool_pins, test_tryout_ios OK; bash -n of run-device-qa.sh clean;
      `qa_label.py no-retry-check` clean). Rebased on main as a7e74db28 (the 4.10 green), later b6337506a (red) and
      587ad3eff (green) after a second rebase. Two more commits came from the pre-push hook: 3f381c25d
      (test_phone_gate RoundParts counted 3 red u-part ends; the new NO RETRY line is the 4th, and
      phone_gate.UPART_RED already reads it as red) and ee659c82d (test_tryout_results.py took 105 s alone on
      this laptop, over the hook's 120 s inside the hook: its starting repo is now built once and copied per case,
      67 s, 37 OK, no case changed). The whole Android try-out round: run 50570535760 on lab/r1099-12a-gate
      (ee659c82d; plan whole_android true, lane_changed true). Build choices (the safer
      side each time): new_flows.py prints an empty line on any error (the step never stops a phone run; today's
      tries stay); `--ios` asks tryout_plan.py `--no-history` for its ios_flows; a red job with `QA_NEW_PARTS:`
      set and no `PART <U> FAILED` line does not re-run; the last `QA_NEW_PARTS:` / `IOS_NEW_FLOWS:` line counts;
      iPhone red flows are read from `FAILED TWICE <name>` and `::warning::<name> failed on its first try`; a
      try-out run and a new-flow red print "no re-run: <reason>." after the usual heading and return False, the
      same result as the other no-re-run reasons; the protected iPhone flow also prints the existing "on the
      do-not-retry list" line after its own NO RETRY line. Landing: the gate branch's own pre-push gate refused it
      (exit 7, "whole Android run in try-out mode has no clean try-out for this version"), as expected for a
      change to qa-device.yml and ios.yml; the same commit went to lab/r1099-12a-gate for that round.

- [ ] 4.11 Replays of A4 (design A4.11) with scripts/ci/qa_dispatch.py `--check`; proof: the test cases named
      here (written in tasks 4.3 to 4.10) and one live check.
      Spec: "The runs around the try-out keep working" (scenario "still works: the nightly"). Rows: F438 red 7 /
      TF-148 (task 4.5 exit-8 case), attempt 2 of 50275887354 (task 4.10 TF-148 case), TF-031 (task 4.8 and 4.9
      land/ cases), G8 (task 4.5 exit-9 case), ios-r1060-door-light (task 4.7 unknown-name case).
      After the build is on main: `python scripts/ci/qa_dispatch.py --ref main --check` prints `OK: no run with
      only=(whole run) profile=default api=34 is queued or running on <sha12>` or the exit-3 twin line, never a
      REFUSED (try-out), (faulty version) or (Preview) line. Paste the output under this task.

## 5. A5 Push checks without holes (.github/workflows, scripts/ci, apps/mobile/qa)

Built FIRST of the six parts. Tasks 5.1 to 5.8 are built in order at the start of the build. Two tasks wait for
files later sections make: 5.9 is built right after task 3.5 (it uses .github/actions/install-maestro), and 5.10
right after task 2.8 (it adds a job to .github/workflows/qa-tryout.yml). "The check job" = ci.yml's job `check:`
[108]; "its quick steps" = its 28 `- name:` steps before `- name: Set up Node` [431], the steps prepush_fast.py
reads (`check_steps_before_node`). Design A5.1 says "up to Install JS dependencies": no step has that name; the
boundary is "Set up Node".

- [x] 5.1 First A5 task, proof that `maestro check-syntax` exists at the pin: probe branch lab/probe-syntax with a
      throw-away .github/workflows/probe-syntax.yml (proof: the probe run's log lines, recorded here).
      Spec: "maestro check-syntax replaces the home-made parse step" (scenario "a flow file that does not parse").
      Rows: TF-014.
      (a) The pin: `gh api repos/mobile-dev-inc/maestro/releases/latest --jq .tag_name`, strip a leading "cli-" or
          "v"; write the x.y.z and the date under this task. Task 3.5 (b) uses this same version (not a newer one):
          it is the version the syntax check was proven on.
          Pin: 2.14.0 (release cli-2.14.0, published 2026-12-14; read 18 Dec 2026).
      (b) Branch lab/probe-syntax from the build branch (never merged; deleted at the end of this task). Commit 1:
          ci.yml `branches: ['**']` [11] becomes `branches: ['**', '!lab/**', '!try/**']` (the task 1.2 (a) edit),
          so the push starts no ci.yml run. Commit 2: new file scripts/ci/fixtures/flow_syntax/bad-syntax.yaml
          (a fixture, outside every flow folder, so no lint and no whole run reads it), exactly these 5 lines (line
          5 has one space too many; PyYAML says "line 5 mapping values are not allowed here", checked 18 Dec 2026):
          `# Try-out sample (12a A5.2): one bad indent on line 5. Never in a whole run.`, `appId:
          com.mettleup.app`, `---`, `- launchApp`, `  - assertVisible: "Tryout sample words"`. Commit 3: new file
          .github/workflows/probe-syntax.yml: `on: push: branches: ['lab/probe-syntax']`, one job on
          `ubuntu-latest` with `actions/checkout@v4`, `actions/setup-java@v4` (`distribution: temurin`,
          `java-version: '17'`) and one run step: the 3-try install loop of task 3.5 (a) with
          `MAESTRO_VERSION=<the pin>`, then `maestro --version; maestro --help 2>&1 | tail -40; maestro
          check-syntax scripts/ci/fixtures/flow_syntax/bad-syntax.yaml; echo "exit $?"; maestro check-syntax
          apps/mobile/qa/uat-h.yaml; echo "exit $?"` (the step ends `|| true` on each check so all lines print).
      (c) Push, end the turn, and read the finished run: `gh run view <id> --log | grep -E "exit [0-9]|check-syntax|
          ^[0-9]+\.[0-9]+\.[0-9]+"`. Write under this task: "Probe result (<date time>): run <id>: Maestro <x.y.z>;
          check-syntax listed in --help yes|no; bad-syntax.yaml exit <n> naming line <l>; uat-h.yaml exit <n>".
          Probe result (18 Dec 2026 17:05 UTC): run 50345143065: Maestro 2.14.0; check-syntax listed in --help yes
          ("check-syntax  Check the syntax of Maestro flow files and report every problem found"); bad-syntax.yaml
          exit 1 naming line 4 ("scripts/ci/fixtures/flow_syntax/bad-syntax.yaml:4:3: error: Invalid Command:
          launchApp - assertVisible [invalid-command]"; Maestro reads the bad indent as part of step 4, PyYAML
          names line 5); uat-h.yaml exit 0 ("Checked 1 file: 0 with errors, 0 errors."). PROVEN. Note for task
          5.10 (c): with the maestro engine the round names bad-syntax.yaml line 4, not 5.
      (d) check-syntax is PROVEN when --help lists it, bad-syntax.yaml exits non-zero with a message naming the
          file, and uat-h.yaml exits 0. Then tasks 5.2 to 5.10 use `maestro check-syntax <files>` wherever they say
          "the syntax check". When it is not proven, the syntax check is `python3 scripts/ci/flow_syntax.py --files
          <files>` (task 5.2), and the first bullet under "## Open from build" (already answered) applies.
      (e) Commit the same fixture file (commit 2) on the build branch too; the ci.yml edit and the probe workflow
          stay only on the probe branch. Delete it: `git push origin --delete lab/probe-syntax`.
          Done 18 Dec 2026: fixture committed on land/c12a-a5; lab/probe-syntax deleted after the run.

- [x] 5.2 The syntax check command and its fallback, scripts/ci/flow_syntax.py (design A5.2); proof: new test
      scripts/ci/test_flow_syntax.py, red before, green after (written in both cases of task 5.1).
      Spec: "maestro check-syntax replaces the home-made parse step" (scenarios "a flow file that does not parse",
      "still works: flows that parse"). Rows: TF-014.
      flow_syntax.py is written in both cases: with check-syntax proven it is the wrapper every caller uses
      (`--engine maestro`, the default then: it runs `maestro check-syntax` on each file and prints `<file>:
      <first line of maestro's message>` for each failure); without it, the default is `--engine python`:
      (a) PyYAML `yaml.compose_all` per file; a parse error prints `<file>:<line>: <problem>` (line =
          `problem_mark.line + 1`).
      (b) Every step's first key is in `KNOWN_COMMANDS`, a sorted tuple pasted into the script: the output of
          `python -c "import glob,yaml; s=set(); [s.update(k for st in (d or []) if isinstance(d,list) for k in
          ([st] if isinstance(st,str) else list(st)[:1])) for p in glob.glob('apps/mobile/qa/**/*.yaml',
          recursive=True)+glob.glob('.maestro/**/*.yaml', recursive=True) for d in yaml.safe_load_all(open(p,
          encoding='utf-8'))]; print(sorted(s))"` run at build time on main's flows (all of them run green today).
          An unknown key prints `<file>:<line>: unknown command "<key>" (not used by any flow on main; when it is a
          real Maestro command, add it to KNOWN_COMMANDS with a link to its Maestro docs page)`.
      (c) Every `runFlow:` with a `file:` (or a plain string) resolves to an existing file relative to the flow's
          folder; else `<file>:<line>: runFlow file not found: <path>`.
      Both engines: exit 1 when any file failed, else 0, and print `syntax check: <n> files, <m> faults`.
      test_flow_syntax.py (python engine; the maestro engine is proven by the round in task 5.10):
      scripts/ci/fixtures/flow_syntax/bad-syntax.yaml gives exit 1 and a line starting
      `scripts/ci/fixtures/flow_syntax/bad-syntax.yaml:5:`;
      apps/mobile/qa/uat-h.yaml gives exit 0; a temp flow with `- tapOnn: "x"` gives the unknown-command line; a
      temp flow with `- runFlow: missing.yaml` gives the not-found line.
      Proof (18 Dec 2026): test_flow_syntax.py red first (ModuleNotFoundError, its own commit), then 6 tests OK.
      Default engine `maestro` (task 5.1 proved it). Python engine on every flow on main (`find apps/mobile/qa
      .maestro -name '*.yaml'`): "syntax check: 527 files, 0 faults".

- [x] 5.3 Each quick step declares what it reads: `env: READS:` on every run step of .github/workflows/ci.yml's
      check job before "Set up Node" (design A5.1); proof: new test scripts/ci/test_step_reads.py, red before,
      green after.
      Spec: "Every quick check declares what it reads and runs before the push" (scenarios "a new step with no
      declared paths", "a docs file a guard reads"). Rows: TF-024, TF-038, TF-133.
      (a) For each of the 28 steps, read its run block's scripts (and the `test_*.py` files its unittest lines name)
          for `open(`, `glob(`, `rglob(`, `read_text(`, `Path(`, `git show` and module-level path constants; write
          `READS: "<paths>"` (space-separated repo paths; a folder ends in `/`; `*` only in the last part) under
          the step's `env:` (create `env:` when the step has none). Each list holds the step's own scripts, its
          self-test files and every file or folder they open. The step "Build-check scope guard (R-887)" [355]
          lists `scripts/ci/qa_label_fixtures/` and every `fixtures/` folder under scripts/ci (`find scripts/ci
          -type d -name "fixtures*"`). The step "Phone-test words still in the app (TF-031)" [195] lists the test
          folders `apps/mobile/test/` and `scripts/ci/` (TF-133: an old line quoted in a test). The steps "Flows
          and journeys that check what you changed (R-895)" [253] and "Stale-test guards (R-1050)" [406] list
          `apps/mobile/src/ apps/dashboard/src/ apps/mobile/test/ apps/dashboard/e2e/ apps/mobile/qa/ .maestro/`
          plus their own scripts and allow-list files (review input f: a pinned app line changed in the same branch
          was caught only in CI; task 5.11 (c)).
      (b) The 4 paths in prepush_fast.py `READS` [274-279] and the 2 in `NAMED_NOT_READ` [282-287] each appear in
          their step's new READS list (NAMED_NOT_READ's "docs/" for the scope guard becomes its fixture folders and
          the docs files its READ_BY_CODE list names).
      test_step_reads.py: for every run step of the check job before "Set up Node", `READS` is a non-empty string;
      every path in it exists at HEAD (a folder exists; a glob matches at least one file); the assert message names
      the step. A case on a temp copy of ci.yml with one new step and no READS fails naming that step.
      Proof (18 Dec 2026): test_step_reads.py red first in its own commit (2 failures: no step had READS), then 3
      tests OK. 26 run steps before "Set up Node" each got READS (the plan's "28" counts the `- name:` lines; 26 of
      them have a run block). Each list was derived from the step's scripts (read calls and path constants), its
      self-tests and their direct local imports. Three build notes: (1) docs/LAND-PAUSED.md (NAMED_NOT_READ) is not
      in the Release-speed step's READS because it does not exist at HEAD (written only while a release runs; the
      step's tests make their own temp repos), and the test requires every path to exist; (2) ci_scope.py's guard
      read the docs paths in the new READS lines as heavy-step reads (7 errors on a trial commit), so a ci.yml
      `READS:` line is now skipped there (QUICK_READS, new case in test_ci_scope.py; guard: "52 named paths read, 0
      not covered"); (3) the node step "Help library covers every screen" also got READS (help_coverage.mjs, the help
      articles, the screen folders), or the new rule of task 5.4 would never run it before the push.

- [x] 5.4 One rule for every quick step before the push: scripts/ci/prepush_fast.py (design A5.1); proof: new
      cases in scripts/ci/test_prepush_fast.py, red before, green after.
      Spec: "Every quick check declares what it reads and runs before the push" (scenarios "the tap lint before the
      F438 push", "a docs file a guard reads", "a step still slow on the changed files", "a step still slow on a
      land/ push", "nothing left out silently", "still works: a push that changes nothing a step reads"). Rows:
      TF-005, F438 red 1.
      (a) Delete `READS` [274], `NAMED_NOT_READ` [282], `READS_CAP_S` [290], `HEAVY_S` [267] and `SLOW_S` [263]
          with their comment blocks, and every time branch of `pick_steps` [303] (review find 15: the old time rule
          is dropped, simpler). `pick_steps(steps, node, files)` no longer takes `times` or `paper`;
          `reads_changed(name, files)` now reads the step's `env.READS` from ci.yml (`covers(step_reads(step),
          files)`, with `*` in the last part matched by fnmatch). `run_steps` [384] still calls `load_times()` and
          still writes each run step's time back (`times[s["name"]] = round(took, 1)` [410] and the save after it
          stay), for information only: nothing reads the times to pick a step. `paper_only` stays with its tests.
          In scripts/ci/test_prepush_fast.py, in the same commit: delete the class whose docstring starts "R-997: a
          step over HEAVY_S seconds last time" and the case
          `test_a_step_that_reads_a_change_but_runs_long_is_left_to_land_ci_with_a_note` (both pinned the dropped
          time rules); in class `ReadsWhatThePushChanges` every `pick_steps` call drops its times and `paper=`
          arguments, and the 2 cases that read the deleted dicts (`test_every_reads_name_is_a_quick_step` and
          `test_every_docs_file_a_quick_step_script_names_is_in_reads_or_named_not_read`) are deleted, because task
          5.3's test_step_reads.py pins the same thing on `env.READS`.
      (b) New rule per step: (1) the push changes a path in its READS -> it runs before the push with env
          `LINT_FILES` = the push's changed `apps/mobile/qa/**/*.yaml` and `.maestro/**/*.yaml` files
          (space-joined) and a 60-second timeout; on timeout it prints, when the pushed ref starts
          `refs/heads/lab/`, `<step>: runs first in the try-out (over 60 s here)`, and on every other ref
          `<step>: over 60 s here; land CI runs it` (review find 13: only a lab/ push gets a round). (2) The push
          changes no path in its READS -> the step is not run, whatever its past time, and prints `<step>: not run
          here (it reads nothing this push changes); land CI runs it`. Every step not run prints exactly one line
          naming where it runs. The overdue-row hold and the 2-day label hold stay before the steps, unchanged.
      (c) In rule (1), when the push changes no file under scripts/ci/, `script_for` [131] drops each run line
          matching `^\s*python3 -m unittest discover -s scripts/ci -p '([^']+)'\s*$` and the push prints
          `<step>: self-tests not run here (no script changed); land CI runs them`.
      (d) New flag `--ci-steps --base <sha>`: runs every quick step whose READS the diff `<base>..HEAD` touches (no
          timeout, no time rule) with LINT_FILES set, prints one line per step `<step>: passed|failed`, exits 1 when
          any failed. Task 5.10's try-out `checks` job uses it.
      (e) The syntax check before the push: when the push changes a flow file, run the syntax check (task 5.1 (d))
          on those files; with the maestro engine and `maestro --version` not printing the pin, print
          `check-syntax: the try-out runs it (no Maestro <pin> on this laptop)` instead. With the python engine it
          always runs (Python only).
      Cases: a push changing apps/mobile/qa/x.yaml runs the tap lint step (READS covers apps/mobile/qa/) even when
      its last time was 79 s, with LINT_FILES = "apps/mobile/qa/x.yaml"; a step that sleeps past 60 s on ref
      refs/heads/lab/x prints exactly `<step>: runs first in the try-out (over 60 s here)`, and on ref
      refs/heads/land/x exactly `<step>: over 60 s here; land CI runs it`; a push changing only docs/a.md prints
      one line for every step not run; a push changing scripts/ci/fixtures/x.json runs the scope guard; a push
      changing nothing in any READS runs no step, prints one "land CI runs it" line per step and still fires the
      overdue-row hold (still works); `pick_steps` has no `times` parameter, and after a run prepush-times.json
      holds the run step's new time; the self-test drop prints the exact line.
      Proof (18 Dec 2026): new class PushChecksWithoutHoles (9 cases: tap lint on a flow push with a 79 s time
      and LINT_FILES; scope guard on scripts/ci/fixtures/x.json; one line per step on docs/a.md; no step and the
      overdue hold still fires; the lab/ and land/ timeout lines (a 1 s limit on `sleep 5`); the times file after
      a run; the self-test drop line; the syntax-check plan). Against the old prepush_fast.py: FAILED (failures=1,
      errors=9); with the change: Ran 41 tests OK. The deleted cases are the ones this task names. Build notes: a
      step left out of the quick list (LEFT_OUT or continue-on-error) also prints one line
      (`<step>: left out here (<why>); land CI runs it`); the pre-push's flow syntax check uses flow_syntax.py's
      default engine (maestro, proven in task 5.1) with its MAESTRO_PIN 2.14.0, so on this laptop (no Maestro) it
      prints the try-out line; `--ci-steps --base HEAD` runs nothing and exits 0.

- [x] 5.5 Just the changed flows: `--files` for the 7 flow lints through new scripts/ci/lint_files.py (design A5.1
      "Just the changed files"); proof: new test scripts/ci/test_lint_files.py and the timed replay below.
      Spec: "Every quick check declares what it reads and runs before the push" (scenario "the tap lint before the
      F438 push"). Rows: TF-026, F438 red 1.
      (a) lint_files.py: `pick(argv: list) -> list | None` returns the paths after `--files` (up to the next
          `--` flag), else the split of env `LINT_FILES` when non-empty, else None (None = every flow, today's
          behaviour); `with_subflows(paths) -> list` adds every file their `runFlow` steps run (recursive, once
          each).
      (b) scripts/ci/flow_scroll_lint.py, flow_direction_lint.py, flow_fault_lint.py, whole_run_flows.py,
          stale_flow_words.py, alarm_wait_lint.py and tap_lint.py: where each builds its list of flow files (its
          `glob(` over apps/mobile/qa or .maestro), keep only `with_subflows(pick(argv))` when pick is not None, and
          print `checked <n> flow files (--files)` once. whole_run_flows.py with --files checks only that each named
          flow is in the whole run. tap_lint.py with --files diffs only those files. ci.yml sets no LINT_FILES, so
          CI still lints every flow.
      test_lint_files.py: pick on `["--files", "a.yaml", "b.yaml", "--x"]` gives the 2 files; LINT_FILES "a.yaml"
      gives ["a.yaml"]; neither gives None; with_subflows on a temp flow running one sub-flow gives 2 files; for
      each of the 7 lints, `python3 scripts/ci/<lint> --files apps/mobile/qa/uat-h.yaml` exits 0 and prints
      `checked <n> flow files (--files)` with n = 1 + uat-h.yaml's sub-flows.
      Replay (F438 red 1, paste the output here): `c=$(git log --diff-filter=A --format=%h --
      apps/mobile/qa/uat-rel-f438a-pick.yaml | tail -1); time LINT_FILES=apps/mobile/qa/uat-rel-f438a-pick.yaml
      python3 scripts/ci/tap_lint.py --base $c~1 --head $c`. Expected: under 15 s, and 2 refused word taps.
      Done 18 Dec 2026: new scripts/ci/lint_files.py (pick, with_subflows, keep); the 7 lints cut their flow list
      through keep(); baseline updates (--update, --write-baseline) never cut; tap_lint with --files skips the
      all-flow ratchet (a new position tap in a picked flow is still refused by the diff) and diffs the picked
      paths from git; scroll lint skips "fewer than baseline" for unread flows; stale_flow_words skips the
      "allow-list entry unused" check under --files; whole_run_flows keeps only the picked flows' allow entries.
      ci.yml: test_lint_files.py line after test_step_reads.py; scripts/ci/lint_files.py added to the READS of the
      5 lint steps. test_lint_files.py red first (ModuleNotFoundError, commit 9b15c8557), then 6/6 OK locally.
      Replay: F438's flow is not on this branch's history (only on origin/try/pilot-f438), so `git log -- <file>`
      finds no commit here; c = f78d2c54d from `git log --all`. In this worktree (app labels of main): 1 refused
      word tap, 2.9 s, the same 1 as the full lint without LINT_FILES (5.1 s). In a throw-away worktree at
      f78d2c54d with the new lint_files.py and tap_lint.py copied in (F438's own app labels):
        checked 16 flow files (--files)
        ::error::uat-rel-f438a-pick.yaml: '- tapOn: "^Remove demo data$"' taps by words a control that has a
          hidden name: tap `id: "tracker-tab-bar-remove-demo-data"` instead
        ::error::uat-rel-f438a-pick.yaml: '- tapOn: "Start empty workout"' taps by words a control that has a
          hidden name: tap `id: "body-part-start-empty"` instead
        real 0m7.257s
      PASS: under 15 s, 2 refused word taps.
      Pre-push find: the first push was stopped because test_lint_files.py took over the 120 s alone-test limit
      here (flow_scroll_lint.py alone 144 s even with --files: uncached Path.resolve / is_file and every route's
      imports walked twice). Fix: flow_scroll_lint.py caches its pure helpers (resolve, the src path, words_of,
      ids_of; same results): 24.5 s with --files, 37.7 s on every flow; test_flow_tools.py still OK; the test runs
      the 7 lints 4 at a time: 27 s.

- [x] 5.6 The risky-lines lint: new scripts/ci/risky_lines.py and scripts/ci/risky_lines_baseline.json, and a
      ci.yml check step (design A5.3); proof: new test scripts/ci/test_risky_lines.py, red before, green after.
      Spec: "A lint refuses risky test lines" (all 7 scenarios: "a test that reads the live fix-me list", "a repeat
      with no limit", "an AI assert", "an optional assert", "a paid machine", "iPhone flows too", "still works:
      lines already on main"). Rows: TF-140, TF-122.
      (a) `risky_lines.py [--base <sha>] [--all]`: files = the A or M files of `git diff --name-status
          <base>..HEAD` (with --all: every file). The 5 rules exactly as design A5.3's table (the regexes and the
          allowed `runs-on` values ubuntu-latest, ubuntu-24.04, macos-26, macos-15, or an expression whose quoted
          literals are all allowed); test files = `scripts/ci/test_*.py`, `apps/*/test/**`,
          `deploy/**/*.test.mjs`, `apps/dashboard/e2e/**`; flows = `apps/mobile/qa/**/*.yaml` and
          `.maestro/**/*.yaml`. The "assigned then read" form: a name assigned a live path on one line and passed to
          a read call on a later line of the same file.
      (b) Refusal lines: `<file>:<line>: <rule>: <what to do>`; the live-data rule says `copy it to
          scripts/ci/fixtures/<name> and read the copy (as test_ci_scope.py does)`; the paid-machine rule says
          `paid machine: use ubuntu-latest, ubuntu-24.04, macos-26 or macos-15`.
      (c) Baseline: `python3 scripts/ci/risky_lines.py --all --write-baseline` writes
          `{rule: ["<path>:<line text>"]}`; on 18 Dec 2026 it holds test_asc_beta.py's join-form line and
          apps/mobile/qa/uat-rel-f198-dots.yaml's optional assert (line 431), plus any "assigned then read" hit in
          test_fix_me.py and test_prepush_fast.py. A line in the baseline is never refused; a run whose findings
          hold a line the baseline lacks fails; `--write-baseline` refuses to add lines when the file exists
          (`baseline may only shrink`).
      (d) ci.yml: a check-job step "Risky test lines (12a A5.3)" after "Phone-test words still in the app
          (TF-031)" running the self-test line for test_risky_lines.py and `python3 scripts/ci/risky_lines.py
          --base "$(git merge-base origin/main HEAD)"`, with READS `scripts/ci/ apps/mobile/qa/ .maestro/
          apps/mobile/test/ apps/dashboard/e2e/ deploy/ .github/workflows/`.
      test_risky_lines.py: `json.load(open(os.path.join(ROOT, "docs/qa/fix-me.json")))` in a new test file is
      refused naming the fixture folder; `readFileSync('docs/qa/test-faults.jsonl', 'utf8')` is refused; `FIX =
      "docs/qa/fix-me.json"` alone passes; `repeat:` with `while:` and no `times:` is refused; `- assertWithAI:`
      is refused; `optional: true` on an assertVisible is refused, and passes with `# why: the banner shows only on
      Mondays` on the line above; `runs-on: macos-15-xlarge` and `runs-on: ubuntu-latest-4-cores` are refused;
      `${{ inputs.mac || 'macos-26' }}` passes; the same flow rules in a .maestro/ios file are refused; `--all` on
      main with the baseline gives exit 0.
      Done 18 Dec 2026: scripts/ci/risky_lines.py, scripts/ci/risky_lines_baseline.json (7 lines), ci.yml step
      "Risky test lines (12a A5.3)" after the TF-031 step. test_risky_lines.py red first (ModuleNotFoundError,
      commit 813b771d5), then 17/17 OK locally (8.5 s). `--all`: 1703 files, 7 known, 0 new. Baseline as written by
      `--all --write-baseline`: test_asc_beta.py's join-form line; uat-rel-f198-dots.yaml line 431
      (`- assertVisible:`); "assigned then read": no hit in test_fix_me.py or test_prepush_fast.py (they name the
      path but never read it); hits found instead in scripts/ci/test_test_faults.py (`with open(LOG` on the live
      docs/qa/test-faults.jsonl) and 4 lines of scripts/ci/test_faults.py (the faults tool, matched by the
      test_*.py pattern; reads LOG_PATH through `git show` and open), all lines already on main, so baselined.
      The test's own hand lines name the live folder through a variable, so the lint's own test is not baselined.
      An empty or unknown --base (a shallow checkout with no origin/main) reads every file: slower, never weaker.

- [x] 5.7 A changed flow cannot weaken itself: new scripts/ci/flow_weaken.py and a ci.yml check step (design
      A5.4); proof: new test scripts/ci/test_flow_weaken.py, red before, green after.
      Spec: "A changed flow cannot weaken itself silently" (all 6 scenarios: "a deleted check", "an added optional
      or when", "a widened word", "a weakening with its reason", "iPhone flows too", "still works: a new flow or a
      stronger flow"). Rows: none of its own (stops the next F438-style silent weakening).
      (a) `flow_weaken.py --base <sha> [files...]` (files default: the changed flows under apps/mobile/qa and
          .maestro/ios in `<base>..HEAD`). A flow with no copy at base passes. Each version is composed with PyYAML;
          its checks = steps assertVisible, assertNotVisible, assertTrue and extendedWaitUntil (visible or
          notVisible) with their text or id, `optional`, and whether they sit under a `when:` container. Pairing in
          file order per command: by text with `difflib.SequenceMatcher(None, a, b).ratio() >= 0.6`, the rest by
          order.
      (b) Refused, each printed as `<file>:<line>: <rule>`: `fewer checks than main (<n> -> <m>)`; `check gains
          optional: true`; `check moved under a when:`; `looked-for words widened to .*` (more `.*` than base, or
          the whole text `.*`). A line `# removed-check: <why>` within the 3 lines above the place (for a deleted
          check: the place in the new file where it stood, from the diff hunk) allows that one finding.
      (c) ci.yml: a check-job step "A changed flow cannot weaken itself (12a A5.4)" right after the risky-lines
          step, running the self-test line for test_flow_weaken.py and `python3 scripts/ci/flow_weaken.py --base
          "$(git merge-base origin/main HEAD)"`, READS `scripts/ci/flow_weaken.py scripts/ci/test_flow_weaken.py
          apps/mobile/qa/ .maestro/`.
      test_flow_weaken.py (temp git repo, base and head versions of one flow): drop an assertVisible -> refused;
      add `optional: true` -> refused; wrap a check in `when:` -> refused; `"Up next: Bench Press"` -> `".*"` ->
      refused; the same with `# removed-check: the card is gone from this screen` above -> passes; a new flow and a
      flow that only adds checks -> pass; the same 4 refused cases in a .maestro/ios file -> refused.
      Done 18 Dec 2026: scripts/ci/flow_weaken.py; ci.yml step "A changed flow cannot weaken itself (12a A5.4)"
      right after the risky-lines step. test_flow_weaken.py red first (ModuleNotFoundError, commit c9cbc704b), then
      12/12 OK locally (17 s). One addition found by a replay over 1500 commits of real flow history: the scroll
      lint's own fix turns a bare assertVisible into `runFlow: sub-see.yaml` with env FIND, and sub-see.yaml ends in
      `assertVisible: "${FIND}"`, so such a runFlow counts as an assertVisible of its FIND (case "a check moved into
      the scroll helper" passes; red before that code, green after). Otherwise the two lints would refuse each
      other's fix. Replay `--base HEAD~1500`: 15 "fewer checks" and a few optional/when findings, each a real
      loosening (e.g. uat-rel-r781-a-card.yaml dropped the feedback-sheet checks with an R-908 note, not a
      `# removed-check:` line). On this branch's own range: 0 changed flows, exit 0.

- [ ] 5.8 Replays of A5 (design A5.5) through scripts/ci/test_prepush_fast.py, test_risky_lines.py and the round of
      task 5.10; proof: each row's case or run, listed here.
      Spec: "Every quick check declares what it reads and runs before the push" (scenario "the tap lint before the
      F438 push"); "maestro check-syntax replaces the home-made parse step" (scenario "a flow file that does not
      parse"). Rows: TF-005 and F438 red 1 (task 5.5 replay: tap lint on the one flow before the push), TF-014 (task
      5.10 round: "1 fault found", no phone job), TF-024 and TF-038 (task 5.4 case: a fixture change runs the scope
      guard), TF-026 (task 5.5: `LINT_FILES=<the TF-026 flow> python3 scripts/ci/flow_scroll_lint.py` names its 2
      bare checks; the flow is the one the TF-026 row in docs/qa/test-faults.jsonl names), TF-133 (task 5.3: the
      changed-words step's READS holds the test folders, so a test change runs it), TF-140 and TF-122 (task 5.6
      fix-me cases). Write each row with its case name or run id under this task.

- [ ] 5.9 ci.yml syntax step (built right after task 3.5): .github/workflows/ci.yml loses "Phone-test files parse"
      and gains "Phone-test files check (flow syntax)" (design A5.2); proof: new cases in
      scripts/ci/test_step_reads.py and the land/ CI run of task 7.2.
      Spec: "maestro check-syntax replaces the home-made parse step" (scenarios "the old step is gone", "still
      works: flows that parse"). Rows: TF-014.
      (a) Delete the step `- name: Phone-test files parse` [146] with its whole run block.
      (b) In its place, a step `- name: Phone-test files check (flow syntax)` with the same `if:`, `env: READS:
          "apps/mobile/qa/ .maestro/ scripts/ci/flow_syntax.py"`. ci.yml ALWAYS uses the Python engine, whatever
          task 5.1 found (review find 10: installing Maestro in ci.yml would make get.maestro.mobile.dev and a Java
          download a single point of failure for every build check): no `install-maestro` and no `setup-java` step
          is added for it. Run block: `files=$(git diff --name-only "$(git merge-base origin/main HEAD)" HEAD --
          'apps/mobile/qa/*.yaml' '.maestro/*.yaml' 2>/dev/null)`; when the merge-base fails, files = every flow;
          then `python3 scripts/ci/flow_syntax.py --engine python --files $files` (skipped with a printed `syntax
          check: no flow changed` when files is empty). `maestro check-syntax` runs only in the try-out's `checks`
          job (task 5.10).
      (c) prepush_fast.py: the new step is in `LEFT_OUT` with the reason `the pre-push runs the syntax check itself
          (task 5.4 (e))`.
      Cases: ci.yml has no step named "Phone-test files parse"; the new step exists with its READS and its run
      block holds `flow_syntax.py --engine python`; no line of ci.yml holds `install-maestro`, `maestro
      check-syntax` or `get.maestro.mobile.dev`; the self-test file test_flow_syntax.py has its ci.yml line.
      Built 20 Dec 2026 (helper, branch land/c12a-rest): tests first (dabecd2e1, 4 of 5 new cases red), then the
      step. Build note, no decision: ci.yml already names .github/actions/install-maestro/action.yml inside the READS
      list of "Phone-test words still in the app" (the tool-pin test reads it), so the "no install-maestro" case
      counts every line except READS lists. Readers of the old name changed in the same commit:
      test_prepush_fast.py (the step is left out; run_syntax runs it), test_cloud_checks_guard_main.py
      (OLD_CHECK_STEPS), docs/system-map/_tools/e2_label.py and docs/system-map/journeys/F-server-602.json. Ticked
      when task 7.2's land/ CI run is green.

- [ ] 5.10 The try-out runs the checks first, proof by a real round on lab/tryout-checks and new cases in
      scripts/ci/test_tryout_workflow.py: .github/workflows/qa-tryout.yml job `checks` (built right after task
      2.8; design A5.1 last bullet, A5.2, A6.2 "variants file").
      Spec: "Every quick check declares what it reads and runs before the push" (scenario "a step still slow on the
      changed files"); "maestro check-syntax replaces the home-made parse step" (scenarios "a flow file that does
      not parse", "still works: flows that parse"). Rows: TF-014.
      (a) New first job `checks` (`needs: plan`, ubuntu-latest, `timeout-minutes: 15`): checkout `fetch-depth: 0`;
          setup-java temurin 17 and `uses: ./.github/actions/install-maestro` (maestro engine only); `pip install
          pyyaml`; then the steps in this order, each `id:`-named and `continue-on-error: false`: the syntax check
          on the round's flows (plan keys android_flows and ios_flows, plus the tryout-samples files when
          lane_changed): `python3 scripts/ci/flow_syntax.py --engine maestro --files ...` when task 5.1 proved
          `maestro check-syntax` at the pin, else `--engine python` (this job is the only place `maestro
          check-syntax` ever runs, review find 10); `python3 scripts/ci/prepush_fast.py --ci-steps --base "$(git merge-base origin/main
          HEAD)"`; `python3 scripts/ci/flow_weaken.py --base ...`; `python3 scripts/ci/risky_lines.py --base ...`;
          `python3 scripts/ci/selector_check.py --base ... --variants variants.json` (task 6.1); upload
          `variants.json` and `checks.txt` (every step's output, tee'd) as artifact `tryout-checks`.
      (b) Jobs `android-app`, `ios` and `code` gain `checks` in their `needs:`; a red `checks` job ends the round
          before any phone (their `if:` requires `needs.checks.result == 'success'`). `report` (if: always())
          downloads `tryout-checks`; tryout_report.py reads checks.txt: each failed step's lines are faults, and
          the round reads `<n> fault(s) found` with the file and line first.
      (c) Round proof on the throw-away branch lab/tryout-checks (never merged): commit 1 copies
          scripts/ci/fixtures/flow_syntax/bad-syntax.yaml to apps/mobile/qa/tryout-samples/bad-syntax.yaml (a new
          flow, so the plan tries it). Expected, written under this task: run id; job `checks` red naming
          `bad-syntax.yaml` line 4 (Maestro) / line 5 (PyYAML) (probe run 50345143065: Maestro 2.14.0 names line 4); report "1 fault found"; jobs android-owner, android-default and ios skipped.
          Commit 2 deletes that copy and adds one comment line to apps/mobile/qa/uat-h.yaml: `checks` green and the
          round goes on to the phones (still works: flows that parse). Both run ids under this task; then `git push
          origin --delete lab/tryout-checks`.
      Cases: qa-tryout.yml has job `checks`; android-app, ios and code each need it; checks uploads
      `tryout-checks`; the syntax step is the first run step after the installs.

- [x] 5.11 The checks chats met only in CI run before the push and after a merge of main (design A5.1 "Words,
      What's new and pinned lines"; review inputs d and f); proof: new cases in scripts/ci/test_prepush_fast.py, red
      before, green after. Replaces: finding these in land CI (F438 runs 50310099753, 50330925246 and 50334907888,
      about 15 minutes each).
      Spec: "Every quick check declares what it reads and runs before the push" (scenarios "a docs file a guard
      reads", "nothing left out silently"). Rows: F438 runs 50310099753, 50330925246, 50334907888.
      (a) Help articles: when the push changes deploy/panel/helpArticles.js or deploy/panel/helpArticles.test.mjs,
          prepush_fast.py runs `node --test deploy/panel/helpArticles.test.mjs` (plain node, no npm install; the
          node path prepush already finds); a failure is a problem line like any step; with no node it prints
          `help-article test: land CI runs it (node not found)`.
      (b) What's new: when the push changes apps/mobile/src/lib/whatsNew.ts, it runs `python3 -m unittest discover
          -s scripts/ci -p 'test_release_notes_check.py'` (ci.yml "Release notes scripts" [384]) and `python3
          scripts/ci/release_notes_check.py "<expo.version of apps/mobile/app.json>"
          apps/mobile/src/lib/whatsNew.ts`, the non-strict form release-apk.yml uses for a manual run [115] (the
          stability flag and the line caps are read there; ci.yml runs only the self-test).
      (c) Pinned app lines and changed words (input f): the ci.yml steps "Flows and journeys that check what you
          changed (R-895)" [253] and "Stale-test guards (R-1050)" [406] run on the pushed diff with `BEFORE` = the
          push's base. Task 5.3 gives each a READS list holding apps/mobile/src/, apps/dashboard/src/,
          apps/mobile/test/, apps/dashboard/e2e/, apps/mobile/qa/, .maestro/ and its own scripts and allow-list
          files, so task 5.4 rule (1) runs them whenever a push changes an app or test line. When either step sits
          after "Install JS dependencies" (outside the quick list), prepush_fast.py runs its python lines directly
          (`flows_to_check.py --gate --base <base> --head <sha>`, `changed_words_guard.py --base <base>`,
          `fixed_dates_guard.py --base <base>`) under the same rule.
      (d) After a merge of main: new scripts/githooks/post-merge (mode 100755, LF endings, same first line as
          scripts/githooks/pre-push) whose only command is `python3 scripts/ci/prepush_fast.py --after-merge ||
          true`. New flag `--after-merge`: runs (a) to (c) on `ORIG_HEAD..HEAD`, prints each problem, and always
          exits 0 (a merge is never blocked; the next push is).
      Cases: a push changing deploy/panel/helpArticles.js plans exactly the `node --test` line; a push changing
      whatsNew.ts plans the two release-notes lines with app.json's version; a push changing
      apps/mobile/src/x.tsx runs the R-895 and R-1050 lines with the push's base; a push changing only docs/a.md
      plans none of them; `--after-merge` with a failing fake check prints its lines and exits 0;
      scripts/githooks/post-merge exists, is mode 100755 in `git ls-files -s` and holds the exact line.
      Done 18 Dec 2026: prepush_fast.py gains app_version(), extra_plan() (pure: the plan lines), run_extra()
      (runs them after the quick steps, inside the clean-result cache) and after_merge() / `--after-merge`; new
      scripts/githooks/post-merge (100755, LF, `#!/bin/sh`). (c): on this tree both "Flows and journeys that check
      what you changed (R-895)" and "Stale-test guards (R-1050)" sit BEFORE "Set up Node", so they already run as
      quick steps with BEFORE = the push's base (case proves `export BEFORE='<base>'`); extra_plan adds their python
      lines only for a step not in the quick list (and always in --after-merge, where no quick step runs).
      6 new cases in test_prepush_fast.py red first (6 errors, commit 6ab6a7990), then 47/47 OK locally (9.8 s).
      Live try: `python scripts/ci/prepush_fast.py --after-merge` here: 22 files, the R-895 line ran ok, exit 0.

## 6. A6 Selector and state check (scripts/ci, .github/workflows/ci.yml)

Built second, right after tasks 5.1 to 5.8. Fixtures for the tests are copied from git, never read live:
`mkdir -p scripts/ci/fixtures/selector` then `git show 5dff7fce0:apps/mobile/qa/uat-rel-f438a-pick.yaml >
scripts/ci/fixtures/selector/uat-rel-f438a-pick.yaml`, `git show
5dff7fce0:apps/mobile/src/tracker/catalog/catalogData.ts > scripts/ci/fixtures/selector/catalogData.ts`, `git show
HEAD:apps/mobile/src/tracker/lib/upNext.ts > scripts/ci/fixtures/selector/upNext.ts` and `git show
HEAD:apps/mobile/src/components/DangerLink.tsx > scripts/ci/fixtures/selector/DangerLink.tsx`.

- [x] 6.1 One selector check: new scripts/ci/selector_check.py built on scripts/ci/stale_flow_words.py (design A6.1);
      proof: new test scripts/ci/test_selector_check.py, red before, green after.
      Spec: "Every word and test id a flow uses is still in the app" (all 6 scenarios: "the "Barbell Back Squat"
      line", "a removed test id", "a removed word", "steps inside a when block", "an iPhone flow", "still works:
      words a flow types itself"); "A test version that went red as a test fault is not run again" (scenario "the
      family is named", through `--uses`). Rows: TF-034; F438 (r) "Barbell Back Squat" (part of red 7's round).
      (a) CLI: `selector_check.py [--base <sha>] [--all] [--files <paths>] [--uses <word or id>] [--variants
          <out.json>]`. Flows checked: with `--all` every flow under apps/mobile/qa and .maestro/ios; else the A or
          M flows of `<base>..HEAD` (and `lint_files.pick` paths, task 5.5) plus every flow that uses a word or id
          the push removed: the string literals and `testID=` values on `-` lines of `git diff -U0 <base>..HEAD --
          apps/mobile/src packages`, each searched in every flow's text. `--uses <x>` prints, one per line, every
          flow path whose checked texts or ids contain x, and exits 0.
      (b) Texts read: stale_flow_words.py `checked_texts` [89]. In stale_flow_words.py delete the `when_ind` skip
          (the lines that set and test `when_ind`, [112-124]) so steps inside `when:` blocks are read; optional
          steps stay skipped. The case in scripts/ci/test_stale_flow_words.py that expects a `when:` step to be
          skipped now expects it read (same commit).
      (c) Words: stale_flow_words.py `read_corpus` [371] with one change: the text of
          apps/mobile/src/tracker/catalog/catalogData.ts has every `"aliases": [...]` array removed (regex
          `"aliases":\s*\[[^\]]*\],?`) before it joins the corpus. Allow list: scripts/ci/stale-flow-words-allowlist.json
          (`load_allow` [390] format `{"texts": {"<text>": "<reason of 12 or more characters>"}}`, created when
          absent) gains `"Equipment": "a filter row title in the exercise picker (phase2-c line 423)"`.
      (d) Test ids (review find 11). Flow side: each flow is read with PyYAML (`yaml.safe_load_all`), never a
          regex: every string value of a key `id` at any depth of a step is collected (`tapOn: {id: x}`,
          `scrollUntilVisible: {element: {id: x}}`, steps inside `when:` blocks and `commands:` lists), with its
          line from `yaml.compose_all` marks. System ids are skipped: an id matching
          `^(android:id/|com\.android\.|com\.google\.android\.|android\.)` or holding `:id/`. App side, the id
          forms that count, read from every .ts and .tsx file under apps/mobile/src and packages: literals
          `testID="x"` and `testID='x'` (`testID=["']([^"']+)["']`), `testID={"x"}` and `testID={'x'}`
          (`testID=\{\s*["']([^"']+)["']\s*\}`), `` testID={`x`} `` with no `${` (``testID=\{\s*`([^`$]+)`\s*\}``),
          and a template `` testID={`<start>${...`} `` (``testID=\{\s*`([^`$]*)\$\{``) whose non-empty fixed start
          counts as a prefix. A flow id passes when it equals a literal or starts with a template's fixed start; an
          id holding `.*` passes when `re.fullmatch(id, literal)` is true for one literal or its text before `.*`
          starts with a template's fixed start. An id built any other way (a variable or a function result) is
          added by (h) to the allow list's new `"ids"` map (same format as `"texts"`), read by a new
          `load_allow_ids()` in selector_check.py (`.get("ids") or {}`; `load_allow` stays unchanged).
      (e) Exercise names, function `names(flow_text) -> list[(line, name, gear)]`: copy the patterns of the ready
          script C:\Users\Aakash Pahuja\AppData\Roaming\Claude\side-session-notes\local_6683bc8f-aba5-4fa7-bb01-0b7df186bef9\flow_names_check.py
          and keep only `<Name>, <gear>` (gear one of Barbell, Dumbbell, Machine, Cable, Bodyweight, Other), `<Name>
          set <n>`, `Show how to do <Name>` and `Remove <Name>, number` (drop `<Name>, .*` and `Add <Name>`). The
          name must equal a catalog `"name"` (aliases never count) and the gear word its `"equipment"`, compared
          without case; regex anchors `^` and `$` are stripped first. A name the flow types itself (`inputText`)
          passes.
      (f) Refusal lines: `<flow>:<line>: looks for "<word or id>", which the app no longer has` plus ` (removed by
          this push in <file>)` when (a)'s removed list holds it; exit 1 when any. Last line `selector check: <n>
          flows, <m> missing, <k> variant notes`.
      (g) ci.yml step "Phone-test words still in the app (TF-031)" [195]: its run block becomes `python3 -m
          unittest discover -s scripts/ci -p 'test_stale_flow_words.py'`, the same line for
          'test_selector_check.py', and `python3 scripts/ci/selector_check.py --all`; its READS (task 5.3) gains
          `scripts/ci/selector_check.py scripts/ci/stale-flow-words-allowlist.json packages/
          apps/mobile/src/tracker/catalog/catalogData.ts`.
      (h) Main stays green: run `python3 scripts/ci/selector_check.py --all` on the build branch before pushing;
          expected exit 0. A word it now finds inside a `when:` block goes on the allow list with the reason
          `inside a when: block; found by 12a A6.1 on <date>`; an id whose testID is built from a variable or a
          function goes under `"ids"` with the reason `testID built in <file>:<line>; found by 12a A6.1 on <date>`;
          each such line is listed under this task for the fresh-eyes review (task 7.4).
      (i) Planted samples are never checked: one rule, `SKIP_PATH = "/tryout-samples/"`, drops every flow whose
          repo path (forward slashes) holds it, in `--all`, in the changed and affected flows and in `--uses`
          (review find 11: the try-out lane's planted bad samples, task 1.16, must fail only inside a round, so
          they would turn `--all` and the `checks` job red).
      test_selector_check.py: the F438 fixture flow with the fixture catalog flags line 1093 "Barbell Back Squat"
      and no other line; a fixture diff that removes `testID="help-button"` from a temp app file names every temp
      flow with `id: "help-button"`, changed or not (TF-034); a diff removing the words "Add member" names the flow
      that looks for them; a missing word inside a `when:` block is refused; a .maestro/ios temp flow with a
      missing word is refused; "zzz press" typed by `inputText` in the same flow passes; an allow-list text passes;
      `--uses "Up next"` on two temp flows prints only the one that looks for it; each of the 4 literal forms
      (`testID="a"`, `testID='b'`, `testID={"c"}`, `` testID={`d`} ``) makes `id: a` to `id: d` pass, and a template
      `` testID={`row-${i}`} `` makes `id: "row-3"` pass while `id: "rowx"` is refused; `id: "android:id/button1"`,
      `id: "com.android.systemui:id/clock"` and `id: "com.google.android.apps.x"` are skipped; an id nested in
      `scrollUntilVisible: {element: {id: x}}` is read; an id listed under the allow list's `"ids"` passes;
      `SKIP_PATH == "/tryout-samples/"`, and a temp flow at apps/mobile/qa/tryout-samples/x.yaml looking for a
      missing id and a missing word is not refused by `--all`; `--all` on the build branch exits 0 (still
      works).
      **Built 18 Dec 2026:** red at ea08bd0b7 (ModuleNotFoundError selector_check), green after: test_selector_check.py
      25 tests OK in 19.5 s locally; test_stale_flow_words.py OK (its `when:` case now expects "A condition" read).
      `python scripts/ci/selector_check.py --all` -> `selector check: 527 flows, 0 missing, 1717 variant notes`, exit 0.
      Before the allow list it found 93 lines; for the fresh-eyes review (task 7.4), the lines added to
      scripts/ci/stale-flow-words-allowlist.json:
      - texts, `inside a when: block; found by 12a A6.1 on 18 Dec 2026`: "^Albums$" (backup-m-photos:66, phase3-d:666
        and 728, uat-rel-f146-share-gym:202 and 253, uat-rel-r634-g-photos-kept:50), "(?i)^collections$|^albums$"
        (ios-save-to-gallery:162): the phone's own photo picker.
      - texts, exercise-name rule false alarms (the design's "0 hits on main" did not hold on this base): "Dips" (a seed
        exercise, apps/mobile/src/db/seed/exercises.ts line 300, not a catalog name; uat-rel-r454-c-dip-first), "Add
        RPE for Dips", "Add RPE for Air Squat" (the RPE button `Add RPE for <exercise> set <n>` read by the `<Name> set
        <n>` pattern), "Hip Thrust Machine drop", "Lateral Raise drop", "Single-Arm Overhead Dumbbell Extension drop"
        (drop-set rows `<exercise> drop set <n>`), and the planned "Equipment".
      - ids, `testID built in <file>:<line>`: join-quiet and join-quiet-offline (JoinQuiet.tsx 293, 241), bar-chart
        (BarChart.tsx 313), wa-check-slow (WaCheckWaiting.tsx 103), gym-talk-unread (GymTalkRow.tsx 31, a default
        prop), new-dot-tab-profile, -row-health, -gear, -row-plates, -row-look, -row-ask-ai, -page-health
        (newDots.ts 206, `dotTestId()`).
      Builder notes: a Maestro id is a regex, so any id holding a regex mark (not only `.*`) passes when it fullmatches
      a literal testID (`(routines|view)-start-routine`, `import-bring-my-routines-in(-2)?`, `welcome-main|sign-first`
      were 16 of the 93); ids inside negative checks (`assertNotVisible`, `notVisible`) and optional steps are not
      read, like the words; a `when:` block's own `visible:` condition is read as a looked-for word (spec "steps
      inside a when block"). ci.yml step "Phone-test words still in the app (TF-031)": test_selector_check.py line
      added, `stale_flow_words.py` replaced by `selector_check.py --all`, READS gains .maestro/ios/ and the 3 named
      files (test_step_reads.py OK).

- [x] 6.2 Variants: words the app picks by state, in scripts/ci/selector_check.py `--variants` (design A6.2); proof:
      new cases in scripts/ci/test_selector_check.py and the F438 note below.
      Spec: "Words the app picks by state show their variants" (scenarios "F438 red 7", "a word with one form", "a
      note never fails the check"). Rows: F438 red 7 (counted under A1; the note and the try-out line).
      (a) Source literal of a looked-for text: an app string literal (quotes or backticks, under apps/mobile/src)
          turned into a regex (fixed parts escaped, each `${...}` -> `.+`) that fullmatches the text, with a first
          fixed part of 4 or more characters.
      (b) Siblings: (1) the other side of a choice label, regex ``\?\s*(['"`])([^'"`\n]{1,60})\1\s*:\s*(['"`])([^'"`\n]{1,60})\3``;
          (2) other literals for the same object key within 60 lines (`^\s*(\w+):\s*(['"`])`) of the same shape
          (both hold `${...}` or neither does), each with its condition: the nearest `if (...)`, `case ...:` or
          `else` above it within 15 lines (the text inside the parentheses, or the case label).
      (c) Output, a note per step and never a refusal: `<flow>:<line>: "<word>" is one of <n> variants: "<other>"
          when <condition> (<file name> line <l>)`, one `"<other>" when ...` part per other variant, joined by
          "; ". A word with one form writes no note. `--variants <out.json>` writes `{flow path: {"<line>":
          [<variant fixed parts>]}}`, for example `{"apps/mobile/qa/uat-rel-f438a-pick.yaml": {"598": ["Up next: ",
          "Done: "]}}`; tryout_report.py (task 1.12) reads it.
      Cases (fixture upNext.ts): "Up next: Full Body A" gives 2 variants, "Up next: " and "Done: ", with the
      condition `t?.status === 'doneToday'`; the note line for a temp flow reads `"Up next" is one of 2 variants:
      "Done: " when t?.status === 'doneToday' (upNext.ts line <n>)` with n the line of `Done: ` in the fixture; a
      choice label `'Removing…' : 'Remove demo data'` gives "Removing…" as the other variant of "Remove demo data";
      a word with one literal gives no note; a run with notes and no missing word exits 0.
      **Built 18 Dec 2026** in the same commit as 6.1 (cases in test_selector_check.py class Variants, red at
      ea08bd0b7): "Up next: Full Body A" gives ["Up next: ", "Done: "] with `t?.status === 'doneToday'`; the note line
      and `{"apps/mobile/qa/n.yaml": {"3": ["Up next: ", "Done: "]}}` match; the choice label gives "Removing…"; one form
      gives no note; `run()` with notes and no missing word exits 0. Builder notes: an object-key sibling with no
      `if`/`case`/`else` above it within 15 lines is a data list (exercises.ts, programs.ts), not a word picked by
      state, so it gives no note; a sibling with no words or the same words is dropped. On --all: 1717 notes.

- [x] 6.3 The tap lint reads choice labels and counts shared ids: scripts/ci/tap_lint.py and
      scripts/ci/button_names.py (design A6.3); proof: the NEW test file scripts/ci/test_tap_lint.py (it does not
      exist at base 52bd83bdd; review input b), red before, green after, with its own ci.yml line (tasks header
      rule; right after the `test_stale_flow_words.py` line); scripts/ci/test_r874_test_guards.py stays unchanged
      and green.
      Spec: "The tap lint reads choice labels and counts shared ids" (scenarios "the "Remove demo data" tap", "a
      shared id", "still works: R-874"). Rows: F438 red 4 (counted under A1).
      (a) button_names.py `named_labels()` [512], additive: each value gains `"files": set()` of the repo paths
          (`rel`) of the controls with those words (`e["files"].add(rel)` next to the ids and unnamed counts); the
          existing keys `ids` and `unnamed` and the return type stay, so every caller still works. The
          choice-label reader returns, per choice side, the set of repo files it sits in (`choice_sides(src_root)
          -> dict[str, set[str]]`, task 6.2 (b)(1) regex over src_root, read once and cached). `named_hit(line,
          labels)` [145]: inside the label loop, a label the tapped text hits is skipped (not refused, no id
          advice) only when the text equals one side of a choice label AND that choice label sits in one of the
          hit label's `files` (review find 12: the exemption is per file, never app-wide, so a common word such as
          "Save" in a choice label elsewhere never loosens R-874 for a named control in another file).
      (b) New `shared_count(test_id: str, src_root: str = "apps/mobile/src") -> int`: the file that sets the
          literal `testID="<test_id>"` defines a component (its `export default function <Name>` or `export function
          <Name>` or `const <Name> =`); the count = JSX uses `<Name\b` in src_root files that pass no `testID=` of
          their own on that tag; 1 when no component is found. In `check_diff` [171], the refusal text `tap
          `id: "<id>"` instead` gains ` (<n> controls share this id)` when n is 2 or more.
      The choice-label reader takes `src_root` (default apps/mobile/src) so tests point it at a temp folder.
      Cases (all in the new scripts/ci/test_tap_lint.py): a temp flow tapping "Remove demo data", with a temp app
      file holding `{busy ? 'Removing…' : 'Remove demo data'}` and, in the SAME file, a named control with those
      words, is not refused and gets no advice; a tap on "Save", where a named control `testID="save-button"` with
      the words "Save" sits in file A and a choice label `{saving ? 'Saving…' : 'Save'}` sits only in file B, is
      still refused naming save-button (R-874, review find 12); `named_labels()` on a temp tree gives each label
      its `files` set and keeps `ids` and `unnamed` as before; with the DangerLink fixture and 4 temp files each
      using `<DangerLink` without a testID, the refusal for danger-link-button reads `(4 controls share this id)`;
      a word tap on a named control whose words are in no choice label is still refused, naming the control's id
      (R-874). scripts/ci/test_r874_test_guards.py is not edited and stays green (run it once locally after the
      change: `python -m unittest discover -s scripts/ci -p 'test_r874_test_guards.py'`).
      Live count proof, paste under this task: `python3 -c "import sys; sys.path.insert(0,'scripts/ci'); import
      tap_lint; print(tap_lint.shared_count('danger-link-button'))"` prints 4 (measured 18 Dec 2026: workout.tsx,
      session/active.tsx, CloudCard.tsx, DataCard.tsx).
      **Built 18 Dec 2026:** red at ecf5ba310 (10 errors: no `choice_sides`, `named_labels(root)`, `shared_count`),
      green after: test_tap_lint.py 6 tests OK (0.24 s); test_r874_test_guards.py (not edited) OK;
      test_r874_button_names.py OK. Live count proof: `python3 -c "import sys; sys.path.insert(0,'scripts/ci'); import
      tap_lint; print(tap_lint.shared_count('danger-link-button'))"` printed `4`. `choice_sides()` finds 792 sides.
      Builder notes: `named_labels(root=ROOT)` and `app_files(root=ROOT)` gained an optional root (additive, for the
      temp-tree tests); the component is the FIRST `export default function`, else `export function`, else `const
      X =` in the file (DangerLink.tsx: DangerLink, not PlainLink, so 4 and not 5); a tap text with `^...$` is
      compared to the choice sides without its anchors. The live F438 red 4 tap was still advised here (the named
      control and the choice label sit in different files); Open from build (7) DECIDED 19 Dec 2026: (c) below.
      (c) (Open from build (7), DECIDED 19 Dec 2026) button_names.py `controls()` gains `choice_labels` (the sides
      of a choice label that is the tap control's label or words, only when it has no literal label), and
      `named_labels()` counts each side as an UNNAMED control with those words (`unnamed += 1`, `files` gains the
      file), so R-874's own rule clears a words tap that such a control shows. Built and proven in task 6.4.

- [x] 6.4 Replays of A6 (design A6.4) through scripts/ci/test_selector_check.py and test_tap_lint.py; proof: each
      row's case named here and written under this task.
      Spec: "Every word and test id a flow uses is still in the app" (scenario "a removed test id"); "Words the app
      picks by state show their variants" (scenario "F438 red 7"). Rows: TF-034 (task 6.1 removed-id case), F438
      red 7 (task 6.2 upNext case), F438 red 4 (task 6.3 Remove demo data case), F438 (r) "Barbell Back Squat" (task
      6.1 line 1093 case).
      **Written 18 Dec 2026 (left open for F438 red 4):** TF-034: test_selector_check.Removed.
      test_removed_id_names_every_flow_waiting_for_it (both flows named, "removed by this push in ..."), PASS. F438
      red 7: test_selector_check.Variants.test_up_next_has_two_variants and test_note_line, PASS. F438 (r):
      test_selector_check.F438Names.test_line_1093_and_no_other, PASS. F438 red 4:
      test_tap_lint.ChoiceLabels.test_remove_demo_data_is_not_refused_and_gets_no_advice PASS on its same-file
      fixture, but the live replay does NOT: on this base `named_hit('- tapOn: "Remove demo data"', named_labels(),
      choice_sides())` still returns ['tracker-tab-bar-remove-demo-data']; see Open from build (7).
      **Closed 19 Dec 2026 (Open from build (7) DECIDED):** red at 1775f7af9 (3 failures of 10), green after:
      test_tap_lint.py 10 tests OK (2.9 s); test_r874_test_guards.py (not edited) 33 OK; test_r874_button_names.py
      36 OK. F438 red 4 on the REAL app code: test_tap_lint.TapChoiceLabels.
      test_real_f438_red_4_tap_is_not_refused_on_the_real_app PASS (`named_labels()["Remove demo data"]` = ids
      {tracker-tab-bar-remove-demo-data}, unnamed 1, files TrackerTabBar.tsx and settings/DataCard.tsx; `named_hit`
      returns [] with and without `choice_sides()`). Fixture cases: test_a_tap_controls_choice_label_counts_as_
      unnamed_in_another_file, test_inner_choice_words_of_a_tap_control_count_as_unnamed, and "Save" still refused:
      test_save_stays_refused_when_no_tap_control_shows_it_through_a_choice_label, all PASS. Measured on this base:
      the rule newly clears 5 named labels, each shown by a real tap control's choice label (Add a photo, Next,
      Previous month, Next month, Remove demo data); 56 labels are new (choice sides only).

## 7. Closing (.github/workflows/ci.yml, docs/system-map, PROGRESS.md, docs/TIME-LOST)

Built after every task of sections 1 to 6 is ticked; section 8 follows, and task 9.1 is the last task of all. Cloud
runs: push or start the run, write its id, end the turn, and read the finished run in a later turn.

- [ ] 7.1 Push the build to land/new-flow-preflight and record its ci.yml run id; proof: the run id and its finished
      conclusion, written under this task.
      Spec: every scenario of sections 1 to 6 through the test files they name (all run in this CI run). Rows: none
      of their own.
      (a) Before the push: task 7.2's count prints no line that starts with 0, and `git status --short` lists only
          paths named in sections 0 to 6 (a stray package-lock.json or forgeai-apk/ file is reverted, never staged).
      (b) `git push origin land/new-flow-preflight` (the pre-push hook runs scripts/ci/prepush_fast.py). Then `gh run
          list --workflow ci.yml --branch land/new-flow-preflight -L 1 --json databaseId,headSha,createdAt` and
          write `CI run <id> on <sha12>, started <UTC time>` under this task. End the turn; never wait for the run in
          the foreground.
      (c) In a later turn: `gh run view <id> --json conclusion --jq .conclusion` and `gh run view <id> --json jobs
          --jq '.jobs[].steps[] | select(.name | test("R-929|R-898")) | "\(.name): \(.conclusion)"'`. Write `CI run
          <id>: <conclusion>` and the two step lines under this task: "Landing robot and pre-push self-tests
          (R-929)" (test_land.py, test_test_trust.py) and "Release-speed scripts and the release-ready count
          (R-898)" (test_release_speed.py, test_phone_gate.py, test_qa_label.py), both `success`.
      (d) A red step: read only that step's log (`gh run view <id> --log-failed | tail -80`), label it with evidence
          (app bug, faulty test, or cloud machine), write its row (task 7.5 (c)), fix it in a new commit (the test
          first), push again and write the new run id here. The landing robot lands the branch on main only after a
          green run; write the landing commit here (`git log origin/main --oneline -1 --
          openspec/changes/new-flow-preflight`).

- [ ] 7.2 Every new scripts/ci/test_*.py file has its own ci.yml line; proof: the count below, pasted under this
      task (run before task 7.1's push).
      Command (Git Bash, build worktree): `for f in $(git diff --name-only --diff-filter=A origin/main...HEAD --
      'scripts/ci/test_*.py'); do n=$(basename "$f"); echo "$(grep -c -- "-p '$n'" .github/workflows/ci.yml) $n";
      done`. Every printed line starts with 1. A line that starts with 0 gets its line in .github/workflows/ci.yml
      (the form and place in this file's header: right after the `test_stale_flow_words.py` line) in a new commit
      before the push; a line that starts with 2 or more loses its extra copies.
      On the plan (18 Dec 2026) tasks.md names 31 new test files, among them scripts/ci/test_tap_lint.py (task 6.3:
      the file is new at 52bd83bdd; today's R-874 tap-lint cases live in scripts/ci/test_r874_test_guards.py and
      stay there). A count other than 31 is written under this task with the file names it lists.

- [ ] 7.3 UAT by lane (Full-lane care) on the real runs; proof: one table of run ids under this task, each run read
      finished, and the outputs of the live checks (b) to (e).
      Spec: "The runs around the try-out keep working" (scenarios "still works: the release check", "still works:
      members, owners, staff, trainers and HQ", "still works: the nightly"); "No shared run of a test without a
      clean try-out" (scenario "a new Android flow without a try-out", live on a real land/ branch).
      (a) The real rounds: copy every run id the build wrote under tasks 1.16, 1.17, 2.8, 3.7 and 5.10 into one
          table under this task: `| Task | Branch | Run id | Expected (the task's own words) | Seen | PASS, or the
          red's label |`. Read each run finished (`gh run view <id> --json conclusion,jobs`); each "Seen" cell quotes
          the report line or the job result its task names. A run still going: end the turn and read it later.
      (b) Live exit 7 on a real land/ branch, after task 7.1's landing (main's land.py and qa_dispatch.py then hold
          the gate): from origin/main make branch land/tryout-gate-proof with one commit that adds this first line
          to apps/mobile/qa/uat-h.yaml: `# 12a task 7.3 live gate proof: never lands; the branch is deleted after
          the proof.` (a changed flow version with no clean try-out; every ci.yml lint passes on a comment line).
          Push it and end the turn. Then, in a later turn: `python scripts/ci/qa_dispatch.py --ref
          land/tryout-gate-proof --check; echo "exit $?"` prints a line starting `REFUSED (try-out): ` and `exit 7`;
          the landing robot's next land.yml run logs the hold (`gh run view <id> --log | grep -c "held: no clean
          try-out"` prints 1 or more); and `gh run list --workflow qa-device.yml --branch land/tryout-gate-proof -L
          5` lists no run. Paste the three outputs, then `git push origin --delete land/tryout-gate-proof`.
      (c) Still works, the nightly: the first nightly.yml run created after the landing time (`gh run list
          --workflow nightly.yml -L 3 --json databaseId,createdAt,conclusion`); `gh run view <id> --log | grep -c
          "REFUSED"` prints 0 and `gh run view <id> --log | grep -c "STARTED"` prints 1 or more. Paste both counts.
      (d) Still works, members, owners, staff, trainers and HQ: right after task 7.1's push, `git diff --stat
          origin/main...land/new-flow-preflight -- apps/mobile/src apps/dashboard/src apps/hq deploy supabase`
          prints nothing. Paste the empty output with the command.
      (e) Still works, the release check: scripts/ci/phone_gate.py has no `--help` and calls GitHub as soon as it
          starts, so it is never run bare on this laptop. The proof is task 7.1 (c)'s step "Release-speed scripts
          and the release-ready count (R-898)" green (test_release_speed.py and test_phone_gate.py unchanged except
          task 4.1's new cases) and task 4.1's case that the release-commit runs count exactly as before.
      (f) The two whole-run proofs (coordinator, 20 Dec 2026). PASS: a small real flow change on a lab/ branch, its
          clean pass saved in the try-out store, the gate accepts the matching land/ branch and the robot lands it.
          REFUSE uses TF-174: a push that changes apps/mobile/src/tracker/components/BodyPartCard.tsx with no clean
          try-out of the flows that use it (phase2-c.yaml taps "Start empty workout") must be refused (dispatcher
          exit 10 or the robot's hold line). One Android profile is enough. Write both run ids here.

- [ ] 7.4 Fresh-eyes review of the whole change by a fresh helper; proof: its findings written under this task, a
      serious find at the top.
      (a) The helper (worker type, high effort) gets only: the change folder openspec/changes/new-flow-preflight,
          `git diff --stat origin/main...land/new-flow-preflight` first and then the diff file by file, docs/system-map
          (the CI rows of task 7.5), and the run ids of tasks 7.1 and 7.3. Its brief says "nothing heavy on this
          laptop" and "a serious find goes at the top of the report".
      (b) It reads every new script against its design part, every workflow change, the allow-list lines listed
          under task 6.1 (h), and these known points: tasks 5.9 and 5.10 are built out of section order on purpose
          (5.9 needs task 3.5's .github/actions/install-maestro, 5.10 needs task 2.8's qa-tryout.yml); design A4.3's
          hold placement would not have stopped the phone items, so task 4.8 empties `phones["items"]` (land.py
          starts items even when a branch is held [1013]); the hook selftest of ~/.claude/hooks/qa_dispatch_guard.py
          prints "10 of 40 failed" until task 9.1, by design (its 10 iPhone cases are written for the switch on).
      (c) Each finding gets a fix commit (a test first, the same lane) or a written reason under this task. Then
          `git status --short` and revert every file the helper changed that it did not author (package-lock.json
          first); stage by path.

- [ ] 7.5 Paperwork the same day: docs/system-map/features.json, PROGRESS.md and docs/TIME-LOST; proof: the map
      check below prints [] and the time-lost rows below are found by grep.
      Docs and notes go straight to main after task 7.1's landing (`git pull --rebase origin main` first).
      (a) docs/system-map/features.json (one JSON object per line; edit each row's line in place and keep its other
          keys and order). Append plain paths (no line numbers) to the "entry" list of the row with "id":
          "F-server-602" (Checks on every push): "scripts/ci/flow_syntax.py", "scripts/ci/lint_files.py",
          "scripts/ci/risky_lines.py", "scripts/ci/flow_weaken.py", "scripts/ci/selector_check.py",
          "scripts/ci/stale_flow_words.py", "scripts/ci/tap_lint.py", "docs/TIME-LOST/time-lost-to-faulty-tests.md",
          "docs/TIME-LOST/other-time-lost.md". Append to the row with "id": "F-server-613" (Phone test on a cloud
          Android emulator, the release gate): ".github/workflows/qa-tryout.yml",
          ".github/actions/install-maestro/action.yml", ".github/workflows/watch-lock.yml",
          "scripts/ci/qa_dispatch.py", "scripts/ci/nightly.py", "scripts/ci/phone_gate.py",
          "scripts/ci/ios_app_key.py", "scripts/ci/app_key.py", "scripts/ci/ios_switches.py", "scripts/ci/kept_app.py",
          "scripts/ci/cache_budget.py", "scripts/ci/versions_note.py", "scripts/ci/faulty_versions.py",
          "scripts/ci/new_flows.py", "scripts/ci/tryout_plan.py", "scripts/ci/tryout_soften.py",
          "scripts/ci/tryout_mask.py", "scripts/ci/tryout_report.py", "scripts/ci/tryout_results.py",
          "scripts/ci/tryout_runs.py", "scripts/ci/tryout_gate.py", "scripts/ci/tryout_imports.py",
          "scripts/ci/tryout_soft_specs.py". (phone_gate.py today sits only in a row whose id F-server-623 is shared
          by two rows, so a look-up by id lands on the store read; the F-server-613 entry fixes that.)
          One id per row (review input c): first run `git grep -c '"id":"F-server-623"' origin/main --
          docs/system-map/features.json`. When it prints 2 (on 18 Dec 2026 the fix-list row and the store-read row
          "Store read every 6 hours: what phone version Google Play holds ..." both held F-server-623), the
          store-read row gets the next free F-server id: the highest F-server number on main plus 1 (on 18 Dec the
          highest was 623, so F-server-624; confirm with `git grep -h -o '"id":"F-server-[0-9]*"' origin/main --
          docs/system-map/features.json | sort -t- -k3 -n | tail -1` and check 624 is absent), edited in place on
          that row's line only. Then every file that names the STORE-READ row by its old id gets the new id; on 18 Dec
          `git grep -l F-server-623 origin/main` gave 7 files: docs/system-map/features.json (the row itself);
          openspec/changes/archive/2026-12-18-store-truth-api/tasks.md line "1.3: F-server-623 (highest was 622 ...)"
          (the store read: append ` (renumbered F-server-624 by 12a task 7.5, <date>)`, the archived text otherwise
          kept); openspec/changes/landing-train/tasks.md task 11.2 and design.md "Archive note" ("fix the two
          F-server-623 rows": append ` (done by 12a task 7.5: the store read is F-server-624)`); NOT edited:
          openspec/changes/fixlist-per-kind/tasks.md (it names the fix-list row, which keeps 623),
          docs/TIME-LOST/other-time-lost.md (a history note), and openspec/changes/gym-links-open-the-app/tasks.md
          task 7.3 (its "row F-server-623 (its switch line)" for JOIN_LINK_PLAY matches neither row: both have
          `"switch":"none"`; write it under "## Open from build" for that change's owner). Run the grep again at
          build time; a new file that names the store read by F-server-623 is edited the same way. When the grep
          prints 1 (landing-train task 11.2 already fixed the rows on main), skip the renumbering and keep only the
          check below.
          The check, so it never happens again: scripts/ci/system_map.py gains the pure function
          `duplicate_ids(rows: list[dict]) -> list[str]` (the sorted ids found on 2 or more rows; rows with no "id"
          ignored); in `main()` [620], right after `gaps, features = make(root)`, each duplicate prints
          `docs/system-map/features.json: id <id> is on <n> rows; give each row its own id` and main returns 1
          (before `--counts`, `--check` and the write). New case in scripts/ci/test_system_map.py (class `Links` or
          a new class `OneIdPerRow`): two rows with "F-server-1" and one with "F-server-2" give ["F-server-1"]; rows
          with distinct ids give []; and `duplicate_ids(json.load(open("docs/system-map/features.json")))` on the
          build branch gives [] after the renumbering. This part is code, so it is built on land/new-flow-preflight
          BEFORE task 7.1's push and lands with the build (never straight to main): commit the test case first (red:
          the function is missing), then the function and the renumbering together (subject `R-1099 12a map: one id
          per row`); its ci.yml line already exists (`test_system_map.py`). Replaces:
          finding a shared id by hand in a merge (docs/TIME-LOST/other-time-lost.md, the 10-minute merge row).
          Proof: `python -c "import json; print(len(json.load(open('docs/system-map/features.json',
          encoding='utf-8'))))"` prints the same row count as before the edit, and `python -c "import sys, os;
          sys.path.insert(0, os.path.expanduser('~/.claude/hooks')); import openspec_guard as og;
          print(og.map_gaps('.', 'openspec/changes/new-flow-preflight'))"` prints [] (on 18 Dec 2026 it printed
          ['.github/workflows/watch-lock.yml']; after the next System map job run, a newly listed file under scripts/ci/
          that a ci.yml check step runs goes to F-server-602, and any other newly listed file to F-server-613).
      (b) PROGRESS.md, under "## Waiting for release (R-266: tag only when the owner says "release")": one line
          `- 12a new-flow-preflight (R-1099, F406), landed <sha12> on <date>: test tools only, live on main since the
          landing; nothing members, owners, staff, trainers or HQ see; no app release needed.`
      (c) docs/TIME-LOST, the same day as each red: every red from a faulty test or its setup during the build gets
          a row in docs/TIME-LOST/time-lost-to-faulty-tests.md (test, cause, runs, time); cloud and process delays
          get an entry in docs/TIME-LOST/other-time-lost.md for each build day; a real app bug goes to the tracker
          instead. Try-out runs on lab/ and planned fail-first runs on red/ are counted apart, never rows (task 1.14,
          task 7.6). Proof: `grep -c "<run id>" docs/TIME-LOST/time-lost-to-faulty-tests.md` prints 1 for each
          faulty red written under tasks 7.1 to 7.3, and `grep -c "<yyyy-mm-dd>" docs/TIME-LOST/other-time-lost.md`
          prints 1 or more for each build day.

- [ ] 7.6 Planned fail-first runs never count as faulty reds (proof: one case run): ~/.claude/hooks/time_lost_guard.py
      skips red/ branches as it skips lab/; the case below prints ['skip', 'skip', 'red'], pasted under this task.
      The testing chat made this one-line hook change on 18 Dec 2026 (1b report; planned fail-first run
      50326278991, TF-150 on main); this task only checks it and changes nothing. The hook has no `--selftest`, so
      the case calls its pure function `run_state`: `python -c "import sys, os; sys.path.insert(0,
      os.path.expanduser('~/.claude/hooks')); import time_lost_guard as t; b = dict(status='completed',
      created='2026-12-19T00:00:00Z', wf='ci.yml', conclusion='failure'); print([t.run_state(dict(b, branch=x)) for
      x in ('red/x', 'lab/x', 'land/x')])"` prints `['skip', 'skip', 'red']` (measured 18 Dec 2026). Any other
      output means the line `if (run.get("branch") or "").startswith(("lab/", "red/"))` in `run_state` is gone:
      write the output under this task and stop there (a hook change needs the owner's yes).
      Rows: TF-150.

## 8. Verify list (openspec/changes/new-flow-preflight/verify.md)

Built after section 7. Every command below is git or Python and takes seconds; in Git Bash run `export
MSYS_NO_PATHCONV=1` first so `git show <commit>:<path>` keeps its path.

- [ ] 8.1 Every scenario of specs/test-trust/spec.md is named in tasks.md; proof: the count line below, pasted
      under this task.
      Command (build worktree): `python -c "import re; s = open('openspec/changes/new-flow-preflight/specs/test-trust/spec.md',
      encoding='utf-8').read(); t = ' '.join(open('openspec/changes/new-flow-preflight/tasks.md',
      encoding='utf-8').read().split()); n = [' '.join(x.split()) for x in re.findall(r'(?m)^#### Scenario:\s*(.+)$',
      s)]; m = [x for x in n if x not in t]; print(len(n), 'scenarios,', len(m), 'unnamed'); print(*m, sep='\n')"`.
      Measured on the plan (18 Dec 2026, after the review fixes): `205 scenarios, 0 unnamed` (before sections
      4 to 9: 121 of 204 unnamed). A scenario added later through openspec-update-change gets its task line in the
      same commit, and this count runs again.

- [ ] 8.2 The 10 "(today)" scenarios of specs/test-trust/spec.md, proven as the baseline at 52bd83bdd; proof: each
      command's output and each named test case (green in task 7.1's CI run), pasted under this task.
      Each verify.md row for these 10 reads `baseline at 52bd83bdd: <command and output>; <test file or run id>`.
      Spec: "The phone-run dispatcher (today)":
      (a) "a twin on the same commit": test_release_speed.py `test_a_twin_queued_or_running_on_the_same_commit_is_found`
          (`git show 52bd83bdd:scripts/ci/test_release_speed.py | grep -c
          "def test_a_twin_queued_or_running_on_the_same_commit_is_found"` prints 1).
      (b) "an iPhone run today": `git show 52bd83bdd:scripts/ci/qa_dispatch.py | grep -c -- "--phone"` prints 0: the
          dispatcher could not start ios.yml, so a hand start met no gate (gap type PHONE-PATH-UNGUARDED).
      (c) "a run on another branch counts as a twin today": `git show 52bd83bdd:scripts/ci/qa_dispatch.py | sed -n
          59,62p` prints `def twins(runs, sha, key):`, which matches `head_sha` and the run key only, and the same
          lines piped to `grep -c head_branch` print 0; the twin cases of test_release_speed.py hold no branch.
      Spec: "Pre-push picks its quick steps (today)":
      (d) "a slow lint stays skipped for good": `git show 52bd83bdd:scripts/ci/prepush_fast.py | grep -n "left to land
          CI: took"` prints line 316 (under `elif took > HEAVY_S:`, HEAVY_S = 60); test_prepush_fast.py
          `test_code_push_skips_only_heavy`; F438 red 1.
      (e) "a push that changes a file a step reads": `git show 52bd83bdd:scripts/ci/prepush_fast.py | grep -c
          '"Test-fault log rows are valid (R-928)": ("docs/qa/test-faults.jsonl",)'` prints 1; test_prepush_fast.py
          `test_a_step_runs_when_the_push_changes_what_it_reads`.
      Spec: "Phone-test word and tap lints (today)":
      (f) "the "Barbell Back Squat" line passes today": `git show 52bd83bdd:scripts/ci/stale_flow_words.py | grep -c
          when_ind` prints 5 (the `when:` skip, [112-124]); test_stale_flow_words.py `test_positive_checks_only`
          expects the `when:` words left out; pilot run 50285668965, step 41.
      (g) "the wrong tap advice today": `git show 52bd83bdd:scripts/ci/tap_lint.py | grep -c -i choice` prints 0 (no
          choice-label reading) and `git show 52bd83bdd:scripts/ci/tap_lint.py | grep -c "instead\" + (f\" (or"`
          prints 1 (the id advice, [197]); F438 red 4; the after case is test_tap_lint.py's "Remove demo data" case
          (task 6.3).
      Spec: "Phone app builds and the Maestro install (today)":
      (h) "a test-only change rebuilds the Android app": `git show 52bd83bdd:.github/workflows/qa-device.yml | grep
          -n "retention-days: 3"` prints line 216 (the APK artifact, kept 3 days and never reused by key); pilot run
          50285668965 built it again in 20.2 minutes.
      (i) "a new branch cannot read another branch's iPhone app": `git show 52bd83bdd:.github/workflows/ios.yml |
          grep -n "actions/cache/restore@v4"` prints line 162 (GitHub lets a branch read only its own and main's
          caches); pilot run 50285749024 built it again in 31.5 minutes.
      (j) "the cache is over its free size": the reading of 18 Dec 2026 in proposal.md (10.74 of 10 GB, 79 entries)
          and a fresh read `gh api repos/aucksy/ForgeAI/actions/cache/usage --jq '.active_caches_size_in_bytes,
          .active_caches_count'`, both pasted; the after is test_cache_budget.py (task 3.4).

- [ ] 8.3 The carried MODIFIED scenarios are proven by their existing test cases in task 7.1's CI run; proof: each
      case name below found by grep in its test file, and that file's ci.yml step green in task 7.1 (c).
      These requirements come from the landing-train change (archived on main before 12a, task 0.1); 12a keeps
      their tests. The verify agent runs `grep -n "def <case>" scripts/ci/<file>` for each case named here, and for
      a scenario with no case named here it greps the scenario's key words in the same file and names the case it
      reads in verify.md.
      (a) "The robot works out the phone tests a land branch touches", in test_land.py: "A change to an app
          screen" and "A change that reaches most screens" (`test_broad_or_many_parts_make_whole_runs`, and the
          app-screen case the grep finds); "iPhone names that run alone" and "ios-r1014 runs alone"
          (`test_iphone_items_alone_and_no_store_pictures`); "still works: a branch with no app or phone-test file"
          (`test_plain_script_change_starts_nothing`); "still works: a release branch"
          (`test_a_release_branch_needs_no_phones`).
      (b) "Unprotected panel tests and iPhone flows get one second try; protected ones do not", in
          test_test_trust.py: "An unprotected panel test fails once and then passes"
          (`test_panel_project_retries_once_in_ci_only`); "A protected panel test fails once"
          (`test_protected_project_never_retries`); "An unprotected iPhone flow fails once and then passes after a
          reinstall", "A protected iPhone flow fails once" and "A unit test fails" (the cases the grep finds).
      (c) "A red Android phone run on a land/ branch re-runs once by itself", in test_qa_label.py: "what counts as
          a newer run on a land/ branch" (class `NewerRun`); "faulty-test rows only, on old flows"
          (`test_b_a_wrong_test_red_on_land_reruns_once`); "UNKNOWN rows, or any mix with no app bug" and "no red
          rows" (`test_rerun_decision`, rows "UNKNOWN only" and "CLOUD + WRONG TEST + UNKNOWN", and `should_rerun([],
          ...)` False); "still works: an iPhone or journeys red on a land/ branch" (`test_d_not_for_iphone_or_journeys`,
          `test_e_still_works_iphone_and_journeys_rerun_a_cloud_red`); "a later run for a newer change key"
          (`test_h_not_when_a_newer_change_key_started`); "the other profile's run of the same key"
          (`test_i_the_other_profile_of_the_same_key_is_not_newer`); "a job log that cannot be read"
          (`test_j_an_unread_log_never_reruns`); "an app-bug row" (`test_a_an_app_bug_row_never_reruns`); "a
          crash-scan app bug read from the job log" (`test_a_crash_scan_app_bug_label_is_read`); "a later attempt, a
          newer run or a fork" (`test_f_not_a_fork`, `test_g_not_a_second_attempt`); "a red canary cancels the
          round" (the case the grep finds in test_qa_label.py or test_land.py).
      A scenario with no case in its file is a finding at the top of the verify report: the builder writes the case
      (red first against a copy that breaks the rule, then green), and the verify agent reads it again.

- [ ] 8.4 A fresh agent runs openspec-verify-change and writes openspec/changes/new-flow-preflight/verify.md; proof:
      one PASS row per scenario with its proof, checked by the archive guard's own function below.
      (a) The agent (high effort, never the build chat) gets only: the change folder, docs/system-map,
          openspec/specs, the landed code on origin/main, and the run ids written under tasks 1.16, 1.17, 2.8, 3.7,
          5.10, 7.1 and 7.3. Its brief says "nothing heavy on this laptop" and "a serious find goes at the top of the
          report".
      (b) verify.md holds one row per scenario of specs/test-trust/spec.md (204): `| <exact scenario title> |
          built: <file> | proof: <test_*.py case, run id, .yml or .yaml file, or picture> | PASS |`. The archive guard
          reads a proof only as a run id (8 or more digits), a picture file, a .yml or .yaml file, or a test_*.py
          name, so every row names one of those.
      (c) The 4 scenarios of "The iPhone start guard is switched on last" read `| <exact scenario title> | task 9.1
          (the last task) proves this | | |` until task 9.1 writes their PASS rows. verify.md never holds the words
          NOT BUILT, FAIL or PENDING (the archive guard refuses them); a scenario the agent cannot prove is a finding
          at the top of its report, fixed by the builder and read again.
      (d) Check: `python -c "import sys, os; sys.path.insert(0, os.path.expanduser('~/.claude/hooks')); import
          openspec_guard as og; print(og.verify_problems('openspec/changes/new-flow-preflight'))"`. Before task 9.1
          it prints `verify.md has no PASS row for 4 scenario(s), e.g. 'set IOS_GUARD = True and prove one blocked
          hand-started iPhone run' (one row per scenario, with its exact title)`; after task 9.1 it prints an empty
          line. Paste the output under this task.

## 9. Last step (~/.claude/hooks/qa_dispatch_guard.py)

Built after section 8, as the last task of this change (design A4.10). The hook file sits outside the repo: it is
backed up, edited in place and never committed.

- [ ] 9.1 LAST task: switch the iPhone start guard on in ~/.claude/hooks/qa_dispatch_guard.py; proof: selftest 40/40
      ok, one refused hand start of ios.yml, one iPhone run id started through scripts/ci/qa_dispatch.py.
      Spec: "The iPhone start guard is switched on last" (all 4 scenarios: "set IOS_GUARD = True and prove one
      blocked hand-started iPhone run", "an iPhone run through the dispatcher passes the guard", "the guard stays
      off before the dispatcher can start iPhone runs", "still works: Android hand starts are refused as today").
      Rows: H2 (faulty-test audit section 7), ios-r1060-door-light (design A4.11, the hand start now refused).
      Owner yes, quoted under this task before the edit: "Yes, go" (18 Dec 2026 13:36 UTC, testing chat 934d14cf;
      the 6-part design, R1-R5, H1, H2). It covers both hook edits below, the refusal words included (testing chat,
      18 Dec 2026).
      (a) Precondition (scenario "the guard stays off before the dispatcher can start iPhone runs"): `git fetch
          origin main`, then `git show origin/main:scripts/ci/qa_dispatch.py | grep -c -- "--phone"` prints 1 or
          more, and `grep -n "^IOS_GUARD" ~/.claude/hooks/qa_dispatch_guard.py` prints `29:IOS_GUARD = False  # H2,
          18 Dec 2026: OFF until qa_dispatch.py can start iPhone runs (change 12); then set True`. Paste both. When
          the count is 0, stop here: IOS_GUARD stays False, and write `precondition not met: <output>` under this
          task. Today's selftest (`python ~/.claude/hooks/qa_dispatch_guard.py --selftest | tail -1`) prints `10 of
          40 failed`: its 10 iPhone cases are written for the switch on (measured 18 Dec 2026); paste only that
          last line, never the lines above it.
      (b) Back up: `cp ~/.claude/hooks/qa_dispatch_guard.py ~/.claude/hooks/qa_dispatch_guard.py.bak-<yyyy-mm-dd>-12a`.
      (c) Edit 1, line 29 [29]: `IOS_GUARD = False` becomes `IOS_GUARD = True`; the rest of the line stays.
      (d) Edit 2, the refusal names the iPhone command (design A4.10 step 3):
          (1) In `REASON` [58-62], the text `(python scripts/ci/qa_dispatch.py --ref <branch> --only <parts>)`
              becomes `({cmd})`.
          (2) Right after the `RERUN_REASON = (...)` block, the line that ends `"A known-wrong flow is never re-run
              before it and its family are fixed.")` [67], add one blank line and then:
              `CMD = {"iPhone ios.yml": "python scripts/ci/qa_dispatch.py --phone ios --ref <branch> --only
              <names>",` / `       "Android qa-device.yml": "python scripts/ci/qa_dispatch.py --ref <branch> --only
              <parts>"}`, two blank lines, then `def reason(wf: str) -> str:` / `    return REASON.format(cmd=CMD[wf],
              wf=wf)`.
          (3) In `blocked()` the two calls `REASON.format(wf=` [145] and [151] become `reason(wf=` (exactly two
              places; the new function's own line keeps `REASON.format(cmd=`). Nothing else in the file changes.
      (e) Selftest: `python ~/.claude/hooks/qa_dispatch_guard.py --selftest | tail -1` prints `40/40 ok`. Words
          check: `python -c "import sys, os; sys.path.insert(0, os.path.expanduser('~/.claude/hooks')); import
          qa_dispatch_guard as g; print(g.blocked('gh workflow run ios.yml --ref main -f only=ios-gate-qr')); print(g.blocked('gh workflow run qa-device.yml --ref main')); print(repr(g.blocked('python scripts/ci/qa_dispatch.py --phone ios --ref main --only ios-gate-qr')))"`:
          line 1 starts `R-927 PHONE-RUN GUARD: start a phone run (iPhone ios.yml) only through
          scripts/ci/qa_dispatch.py (python scripts/ci/qa_dispatch.py --phone ios --ref <branch> --only <names>)`;
          line 2 starts `R-927 PHONE-RUN GUARD: start a phone run (Android qa-device.yml) only through
          scripts/ci/qa_dispatch.py (python scripts/ci/qa_dispatch.py --ref <branch> --only <parts>)` (scenario
          "still works: Android hand starts are refused as today"; the selftest also keeps its fail-open and
          no-phone-run cases); line 3 is `''`. Measured 18 Dec 2026 on a scratch copy with edits 1 and 2: 40/40 ok
          and these three lines. Paste the outputs.
      (f) One blocked hand start (scenario "set IOS_GUARD = True and prove one blocked hand-started iPhone run"):
          write the UTC time (`date -u +%Y-%m-%dT%H:%M:%SZ`), then run exactly `gh workflow run ios.yml --ref main -f
          only=ios-gate-qr` in the chat's Bash tool. Expected: the tool refuses it with (e)'s line 1. Then `gh api
          "repos/aucksy/ForgeAI/actions/workflows/ios.yml/runs?per_page=5" -q '.workflow_runs[].created_at'` lists no
          time after the written time. Paste both outputs. When the command is not refused, write the run id it
          started under this task and stop there: the guard is not on.
      (g) The pass (scenario "an iPhone run through the dispatcher passes the guard"): `python
          scripts/ci/qa_dispatch.py --phone ios --ref main --only ios-gate-qr` passes the hook and prints a STARTED
          line with a run id; write it under this task and end the turn (never wait; a plain script in the main
          chat watches it, about 10 minutes with the kept app).
      (h) Never run `gh workflow run qa-device.yml` live; the Android refusal is proven by (e).
      (i) The 4 PASS rows, written into openspec/changes/new-flow-preflight/verify.md in place of task 8.4 (c)'s
          4 rows (each names a proof the archive guard reads):
          `| set IOS_GUARD = True and prove one blocked hand-started iPhone run | built: qa_dispatch_guard.py line
          29 | proof: gh workflow run ios.yml refused at <UTC time>; no ios.yml run after it | PASS |`;
          `| an iPhone run through the dispatcher passes the guard | built: qa_dispatch.py --phone ios | proof: run
          <id> started through scripts/ci/qa_dispatch.py | PASS |`;
          `| the guard stays off before the dispatcher can start iPhone runs | built: IOS_GUARD = False until this
          task | proof: precondition count <n> on origin/main; ios.yml hand starts passed before the switch | PASS |`;
          `| still works: Android hand starts are refused as today | built: unchanged Android words | proof: selftest
          40/40 ok, qa-device.yml refusal line from (e) | PASS |`.
          Then task 8.4 (d)'s check prints an empty line; paste it.
      Rollback: set line 29 back to `IOS_GUARD = False`, or copy the (b) backup over the hook.
      After this task: openspec-archive-change (landing-train archived on main first, task 0.1).

## Open from build

- (1) Task 5.1 (d): `maestro check-syntax` is not proven at the pin. Answer: the syntax check is the Python engine of
  scripts/ci/flow_syntax.py (`python3 scripts/ci/flow_syntax.py --files <files>`, task 5.2) wherever tasks 5.2 to
  5.10 say "the syntax check"; the spec requirement "maestro check-syntax replaces the home-made parse step" is
  renamed "A flow syntax check replaces the home-made parse step" through openspec-update-change (its scenarios
  stay); the ci.yml step is named "Phone-test files check (flow syntax)"; nothing else changes.
- (2) Design A4.10 step 3 says the hook's refusal names `qa_dispatch.py --phone ios`, but today's words name only `--ref <branch> --only <parts>`. Answer:
  task 9.1 (d) changes the refusal so an iPhone refusal names `python scripts/ci/qa_dispatch.py --phone ios --ref
  <branch> --only <names>` and an Android refusal keeps today's words; the owner's "Yes, go" to H2 (18 Dec 2026
  13:36 UTC) covers it (testing chat, 18 Dec 2026); the selftest stays 40/40 ok (measured on a scratch copy).
- (3) Design A5.1 names a step "Install JS dependencies" that ci.yml does not have. Answer: the boundary is the
  step "Set up Node"; read "Install JS dependencies" as "Set up Node" wherever design A5.1 uses it.
- (4) Design A5.2 puts the bad-syntax sample under apps/mobile/qa/tryout-samples. Answer: tasks 5.1 and 5.10 are
  right: it is the fixture scripts/ci/fixtures/flow_syntax/bad-syntax.yaml, because a flow that cannot parse never
  sits in a flow folder (task 5.10 copies it into tryout-samples only on the throw-away branch lab/tryout-checks).
- (5) Design A4.3's hold placement would still let the robot start phone items. Answer: follow task 4.8: it empties
  `phones["items"]` when the branch is held (land.py starts items even when a branch is held [1013]).
- (6) Review input e (18 Dec 2026): the database tests in supabase/tests have no try-out path, because there is no
  local database and no lab/ round can run them, so a new or changed database test still meets its first run in a
  shared run. Not in 12a's scope; question for 12b: give supabase/tests a try-out path (for example a throw-away
  database in the round), or keep them outside the gate and say so in the spec.
- (7) Task 6.3 vs the real F438 red 4 case (found by the build, 18 Dec 2026). The per-file rule (review find 12) does
  not clear the real tap: the named control with the words "Remove demo data" is TrackerTabBar.tsx line 243
  (`tracker-tab-bar-remove-demo-data`), while the choice label `removing ? 'Removing…' : 'Remove demo data'` is the
  `label` of a PlainLink in DataCard.tsx line 369 (it renders `danger-link-button`). The two never share a file, so
  the lint still advises the Workout-tab id, the exact F438 red 4 advice. Built as written; needs a planning
  decision. Builder's pick: count a choice label that is a tap control's label or its words as an UNNAMED control
  with those words, in button_names.named_labels() (`unnamed += 1` for each side), so today's R-874 rule ("not
  refused when an unnamed control shares the words") clears "Remove demo data", and "Save" stays refused unless a
  real tap control shows "Save" through a choice label (then a words tap truly is ambiguous). Task 6.4 stays open
  until this is decided.
  DECIDED (testing chat, 19 Dec 2026; the owner delegated decisions): take the builder's pick. When a choice label is
  a tap control's label (accessibilityLabel, aria-label, label or title = `{c ? 'A' : 'B'}`) or its words (right
  after the tag or inside its first <Text>), each side counts as an UNNAMED control with those words in
  button_names.named_labels() (`unnamed += 1`, the file added to `files`). A control with a literal label keeps it
  (its inner choice words do not count). "Remove demo data" is cleared; "Save" stays refused unless a real tap
  control shows it through a choice label. The per-file choice rule of task 6.3 stays as well. Built in task 6.4.
- (8) Task 1.5 replays (19 Dec 2026): the recipe's base `B = git merge-base $M <sha>` with M = the last main commit
  before the run equals the run's own head for 3 of the 5 rows (TF-027 and TF-084 ran on main; TF-119's land branch
  was later fast-forwarded into main, so main's first-parent line holds its head), so their diff is empty and the
  plan names nothing; TF-071's fault came from a What's new change (dc8d4809e) that was already on main when the
  release branch forked, so the release diff cannot name u198. With the base set to the change that caused each
  fault, the plan names the row's flow (TF-027 with c and d, TF-071 part u198, TF-120 in whole_ios_sub; record under
  task 1.5). The replays found and fixed one plan bug (iPhone shared steps kept in apps/mobile/qa). Question for
  planning: may task 1.5 use, per row, the base "the parent of the commit that made the fault" (TF-027 5a5b4a9c3~1,
  TF-071 dc8d4809e~1, TF-084 and TF-119 still to find), or is the recipe changed another way? The build stopped
  here, as task 1.5 says; tasks 1.6 to 1.18 are not started.
  DECIDED (testing chat, 19 Dec 2026; the owner delegated decisions): yes. Task 1.5's base, per replayed row, is the
  parent of the commit that made the fault (found from the row in docs/qa/test-faults.jsonl and git log), and the
  head is that commit; a row naming several flows gets one fault commit per flow. Task 1.5's text now says so. The
  re-run (replay record 2 under task 1.5) found TF-084's u198 absent: see (10).
- (9) Input from the F396 chat (19 Dec 2026), not folded in because no task's text allows it without a new decision:
  a red flow in a part hides every later flow of that part (uatf396 never ran behind another chat's red uat1a).
  On Android a try-out round runs whole parts (`only=<parts>`), and inside the copy only the tried flows are
  softened; an untried flow of the same part stays strict, and with QA_RETRY=0 its red sets `status=1`, so
  `gate_flow` and `uat_part` skip the part's later flows ("part X already failed on this try"), which can hide a tried
  flow. The iPhone side already skips every flow that is neither tried nor leaned on (task 1.10 (b), "try-out:
  skipped <flow>"). Question for planning: should the Android copy (task 1.7 / 1.8, tryout_soften.py) do the same,
  that is run only the tried flows and what they lean on (for example the copy's runner skips a `gate_flow` /
  `uat_part` call whose flow is neither tried nor leaned on, printing `try-out: skipped <flow>`), so another
  branch's red flow can never hide this branch's flow? Builder's pick: yes, mirror task 1.10 (b) in the copy's
  runner; "leaned on" = the parts flows_to_check.pick_parts adds (CHAIN) run whole, strict.
  DECIDED (testing chat, 19 Dec 2026; the owner delegated decisions): yes, mirror the iPhone skip of task 1.10 (b) in
  the Android copy's runner, so a red flow from another branch in the same part cannot hide this branch's flows: in a
  try-out round, a flow the branch did not change or affect does not stop the part; the branch's own flows still run
  and are judged. Task 1.8 (g) now says so, with its test case. See (11) before building it.
- (10) Task 1.5 replay record 2 (19 Dec 2026): TF-084's u198 sub-fault is ABSENT. Its fault commit on main is
  6e8e9a617 (R-966, apps/mobile/app.json "version" 0.82.0 to 0.83.0): the What's new list shows only entries up to
  the app's version (apps/mobile/src/lib/whatsNew.ts, `!isNewer(e.version, current)`), so the bump showed the 0.83.0
  entry, which pushed 0.80.0's link off and broke u198's blind Back. flows_to_check.py maps no flow to app.json, so
  the plan for 6e8e9a617~1..6e8e9a617 is empty. (The other 3 TF-084 flows and the other 4 rows are present.) Stopped
  here, as task 1.5 says; tasks 1.6 to 1.18 not started. Question for planning: (A) a change to the "version" line of
  apps/mobile/app.json counts, in flows_to_check.py, as a change to apps/mobile/src/lib/whatsNew.ts (every flow that
  reaches What's new is affected), with a test case and this row re-run; costs one small planner rule, and a
  version bump on a lab/ branch then tries the What's new flows. (B) accept the gap: a version bump happens only in
  a release commit, which gets the whole run anyway, so TF-084 u198 is caught there, and task 1.5's expected list
  names it as the one known miss. Builder's pick: A, because TF-071 and TF-084 are the same fault twice and both came
  in through What's new.
  DECIDED (testing chat, 19 Dec 2026; the owner delegated decisions): option A. A change to the app's version line
  (apps/mobile/app.json "version") counts as a change to the What's new code, so every test that reaches What's new
  runs. Built in task 1.5 (flows_to_check.py `version_changed` and `reaches_whats_new`, test first); TF-084 u198 re-run
  present (replay record 3 under task 1.5); task 1.5 ticked.
- (11) Found while writing (9) into task 1.8 (19 Dec 2026): inside a part, Android flows lean on earlier flows of
  the same part with no lean-on list: 47 `gate_flow <name>_seed gate-demo.yaml` calls and one uat-rel-1-seed.yaml
  call make the start state, and multi-flow parts chain (for example uat-rel-r917-a-welcome-join.yaml before
  uat-rel-r917-life.yaml). The A..R chain parts call maestro directly, not through `gate_flow`/`uat_flow`, so they
  already run whole and strict. A pure skip (return 0, as on the iPhone) of an untried seed or earlier flow would
  make the tried flow start from the wrong state and go red for a test-order reason. Question for planning: (A) in a
  try-out round, an untried flow still runs, but its red never sets `status` (the runner logs `try-out: red, not
  this branch's flow: <flow>`; the report lists it apart), so it cannot stop the part and every start state is
  made; costs the untried flows' run time. (B) skip untried flows except seeds (gate-demo.yaml,
  uat-rel-1-seed.yaml) and except every flow listed before a tried flow in the same `if qa_runs <part>` block;
  cheaper, but needs the runner's blocks parsed. Builder's pick: A (same promise, no parsing, no false reds).
  DECIDED (testing chat, 19 Dec 2026; the owner delegated decisions): option A. In an Android try-out round, untried
  tests still run (so set-up and chained tests keep the screen right), but their failure never stops the part and is
  never judged; the branch's own tests are judged. Task 1.8 (g) and its test case now say so.
- (12) Found reading task 1.6 (19 Dec 2026), a clear bug the build of 1.6 fixes: the report job gathers
  `pattern: qa-out-*`, so with the two profile calls (and task 1.18's whole calls) in one round, each call's
  report would gather every call's shards. In try-out the download pattern becomes `qa-out-*` + the same suffix as
  the upload names, and the gather step strips that suffix from each folder name.
  DECIDED (testing chat, 19 Dec 2026; the owner delegated decisions): fix it as the builder said, while building task
  1.6: each call's report job collects only the results named for its own call.
- (13) Task 1.17 (19 Dec 2026): the restored F438 flows need F438's app code, which is not on main yet; the
  selector check refused the replay push (53 selectors the app no longer has).
  DECIDED (testing chat, 19 Dec 2026): 1.17's live replay waits until F438 (pick-exercises-by-body-part) lands on
  main; until then 1.17 is proven offline: run tryout_plan.py + tryout_soften.py against commit f1ea21116 (head) and
  its parent (base) and show the plan names uat-rel-f438a-pick and the ios flow, and the softener wraps the steps of
  faults (a), (a2), (c), (r). Done offline, written under task 1.17 (the parent as base names neither flow, since
  the parent added them; the F438 branch's real base 8028a8b34 names both).
- (14) Found building task 1.18 (19 Dec 2026), a clear bug fixed by the builder: while the lane files differ from
  main (every branch made from this change), tryout_plan.py sets lane_changed and adds the four samples to every
  round, so stage 1 always read bad.yaml's 2 planted faults (clean=false) and stage 2 could never run; the whole
  calls also soften the samples, so every whole-android record would read "2 faults found, first at bad.yaml".
  Builder's fix: `--verdict-only` and `whole_records` leave tryout-samples/ flows out (the lane check, --lane,
  still judges them); a round whose only tried flows are samples is clean for stage 1; no manifest at all is
  clean=false. Tests: test_tryout_report (2 cases), test_tryout_results (1 case), red first.
- (15) Task 1.18 (d) proof round 50424036934 (19 Dec 2026): two expected lines did not hold. "stage1 prints
  clean=true with no stage-1 flows": stage1 was clean, but through --verdict-only on the 2 Android lane samples.
  "both whole jobs ran 4 shards each": each ran 10 (0-canary plus 9 shards).
  Answer: neither is a fault of stage 2. While the lane files differ from main (every branch made from this change),
  tryout_plan.py sets lane_changed and adds the samples to every round, so a tool edit alone still has stage-1 flows
  (the samples) until the change is on main; (14) already makes those samples count as clean for stage 1. The shard
  count is qa_shards.py's whole layout: 9 shards since R-1050 plus the canary (the "4 shards" text is the layout
  before 12 Nov, docs/system-map/test-gate-cost.md), so the expected line was stale. After this change is on main,
  a tool-edit-only round will show stage 1's "no stage-1 flows" branch and 10 whole shards per profile.
- (16) Found reading round 50424036934 (19 Dec 2026), clear bugs fixed by the builder: the Android runner writes
  <part>/<time>/<flow>/commands.json, while the report's tests used commands-(<flow>).json, so in a whole run every
  file was judged as its own "flow" named by its path ("line ?"), and the runner's information-only check
  info-w3l1f counted as a fault; the results line left the whole-android records out of its count; and
  test_flows_gate.py passed the pre-push 120 s limit (127 s). Fixed in 0f6f1183c, 9a81d7f12 and 5ef4c03bb, each
  test first (the last one: same 50 cases, now 87 s).
- (17) Task 2.9 replays (20 Dec 2026, build chat): J4 is absent from code.journeys for TF-081 (F f0652bdbe, plan
  journeys J1 and J5) and TF-094 (F bb554049f, plan journeys none), though both changed the Add member / Sell
  screens J4 step 1 drives and xj-checkin.live.mjs is in code.panel. Question for planning: (A) a journey whose
  admin step's live spec is in code.panel (here xj-checkin.live.mjs, steps XJ4a/b/c) is added to code.journeys,
  so the journeys follow the panel specs flows_to_check already picks; costs one small planner rule and its test,
  then TF-081/094 re-run. (B) map the panel source folders each journey's admin steps open (Add member, Sell,
  Visits) in flows_to_check's journey map by hand. Builder's pick: A (no hand list to keep current; the panel
  spec selection is already proven by TF-060). DECIDED 20 Dec 2026: A (built, see task 2.9).
