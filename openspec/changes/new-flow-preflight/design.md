# Design: a new or changed test proves itself in a try-out first (12a, new-flow-preflight)

## Context

The proposal (12a, parts A1 to A6) and the delta spec (specs/test-trust/spec.md) say WHAT. This file says HOW, so a
medium-effort builder needs no decision. Build order (proposal): A5, A6, A3, A1, A2, then A4. This file holds A1 to
A6, then the replay table.

**Archive order.** `openspec validate new-flow-preflight --strict` passes with one expected INFO: "Archive would
refuse ... MODIFIED ... not found". The MODIFIED requirement "A red Android phone run on a land/ branch re-runs once
by itself" lives in landing-train's delta, not yet in openspec/specs. landing-train must be archived before 12a.

**Spec refinements made with this design (18 Dec 2026).** Three scenario edits in "A try-out softens steps only in its
own copy, in sections", all from the evidence below: (1) a step is softened by wrapping it, so it keeps its strict
17-second wait, and "a slow screen" now simply passes; (2) a flow with no `# section:` marks splits at its dash-line
headers whose first step opens a known screen, not at "its top-level blocks" (the proposal's words: the F438 flow's
real steps all sit inside 3 top-level `runFlow: when:` blocks, so top-level blocks would give 3 sections, one per run);
(3) a failed runScript or evalScript stops the flow, and the report lists the sections not tried. A fourth, in "A lab/
push starts a try-out round": the round's name reads "Try-out (lab/f438)", because a GitHub run name cannot cut the
"lab/" prefix (A1.1). A fifth, in "A lint refuses risky test lines": ubuntu-24.04 joins the free machines, because 15
`runs-on` lines on main use it and it is a free GitHub machine, not a paid one (A5.3). A sixth, in "The tap lint reads choice labels and counts shared ids": danger-link-button is shared by
4 controls, not 5 (A6.3, counted at f1ea2111 and on main).

**Evidence read for this design** (pilot run 50285668965, branch try/pilot-f438, artifact qa-out-partial, 4
commands.json files):

| Fact | Where | What it decides |
|---|---|---|
| A step made `optional: true` that fails is written WARNED with NO error message: 0 of 170 WARNED entries carry `error` | part-uatf438a/.../uat-rel-f438a-pick/commands.json | wrap, never mark the step optional: the report needs "what it wanted" |
| Every FAILED entry carries `error.message` and SCREEN_HIERARCHY + SCREENSHOT artifacts (68 of 68) | same file | the report reads the failed inner step |
| An optional lookup gives up after about 7 s: the optional "^Skip$" tap WARNED after 7081 ms | same file, sequence 58 | a strict step inside the wrapper keeps its 17 s |
| Entries are in start order, a parent before its children, child depth = parent depth + 1 (sequence 322 runFlow depth 2, then 323 its scroll at depth 3) | same file | how the report finds a wrapper's inner failure |
| No entry carries a `label` (the pilot flow set none) | same file | "Maestro writes label into commands.json" is UNPROVEN: the lane's bad sample proves it first (A1.10) |
| Real error first lines have 3 shapes: `Assertion is false: "<regex>" is visible` (37), `No visible element found: "<regex>"` (24), `Assertion is false: id: <id> is visible` (9). No real line reads "Element not found" (that text exists only in a hand-made test fixture, scripts/ci/test_fix_me.py line 122) | the 4 pilot files + scripts/ci/qa_label_fixtures/ua2 | the report's regexes (A1.7) |
| Maestro's version is printed nowhere in the run log (only "Welcome to Maestro!") | run log | A3 records it |

## Goals / Non-Goals

Goals: every new, changed or affected test runs once in a try-out round before any shared run, the round names every
fault in one pass, and a test-only change skips the app build. Non-goals: the fence (12b), fault counting (12c), chat
rules checked by a machine (12d).

## A1 Try-out lane for phone tests

### A1.1 Trigger, name and what ignores it

- New `.github/workflows/qa-tryout.yml`: `on: push: branches: ['lab/**']` only (review find 14: a dispatch input
  was unused, and a dispatch on main would make a red "Try-out" run on main; the samples run on a lab/ push).
  `run-name: ${{ format('Try-out ({0})', github.ref_name) }}`, so a round reads "Try-out (lab/f438)"
  (GitHub expressions have no way to cut the "lab/" prefix; the spec scenario was corrected to match). It holds none of
  "Device QA (", "(partial" or "iPhone trial"; a unit test pins the three forbidden strings.
- `concurrency: group: tryout-${{ github.ref }}`, `cancel-in-progress: true`: a newer push to the same lab/ branch stops
  the older round (its result would be for an old version).
- ci.yml line 11 `branches: ['**']` becomes `branches: ['**', '!lab/**', '!try/**']` (one key; GitHub refuses
  `branches` and `branches-ignore` together). ci.yml is the only workflow that runs on every branch (grep of
  `branches:` in .github/workflows: ci.yml 11, land.yml 18 land/**, preview.yml 13 preview/**, system-map.yml 27
  main and land/**).
- Jobs: `plan` -> `android-app` -> `android-owner` and `android-default` (side by side) ; `ios` ; `code` (A2) ;
  `report` (`if: ${{ !cancelled() }}`, needs all: a round stopped by a newer push writes no record).
  Top-level `permissions: contents: read, actions: read`; `report` also gets `contents: write` (A1.8). Every job
  that calls qa-device.yml or ios.yml grants `actions: write, contents: write`, because GitHub refuses a called job
  that asks more than its caller grants (qa-device.yml device-qa and tell-robot ask `actions: write`; A4.5 gives the
  report and label jobs `contents: write`). A unit test (`test_called_rights.py`) reads every `uses:
  ./.github/workflows/...` caller in every workflow and fails when a called job asks more than its caller grants
  (review find 1).

### A1.2 The plan: which tests a round runs (scripts/ci/tryout_plan.py, new)

Base = `git merge-base origin/main HEAD`. The script prints JSON `{android_parts, android_flows, ios_trials,
ios_flows, whole_android, whole_ios_sub, code: {...} (A2), refused: [...], changed_steps: {flow: [lines]}}`.

1. **New and changed flows:** `git diff --name-status base..HEAD` for `apps/mobile/qa/*.yaml` and
   `.maestro/ios/*.yaml` (A or M).
2. **Affected flows:** `flows_to_check.py --base <base> --head HEAD --json`. Its JSON (line 996) gains two keys,
   additive: `"flows": sorted(rep["flows"])` and `"specs": rep["specs"]` (A2). Every flow in `flows` is tried.
3. **A changed shared step** (a flow file that other flows run, `callers_of`, line 155): stage 1 = its 3 to 5
   most-used callers per screen: rank callers by how many `runFlow` lines name the sub-flow, group them by their first
   part in `part_map()` (a part = one screen area), take the top caller of each group in rank order until 5, and fill
   to 3 from the next-ranked callers when fewer than 3 groups exist; ties by file name. Stage 2 = one whole run of that
   phone in try-out mode, in the same round (review find 3; the report job cannot start runs): a `stage1` job reads
   the stage-1 verdicts and, only when they read "clean", two more qa-device.yml calls run with an empty `only` and
   `tryout: true` on owner and default (a red stage 1 already names the fault, and the whole run would repeat it).
   The report writes one `whole-android` record per profile keyed on the blobs of `whole_files`; the gate's
   "whole Android run in try-out mode" entry reads it. iPhone stage 2 = every other iPhone flow that runs it, in the
   round's one ios.yml call (spec scenario).
4. **A phone-test tool edit** (`land.is_phone_tool`, land.py line 352; PHONE_TOOLS line 347) or a changed Android
   shared sub-flow: `whole_android = true`, and `whole_files` lists exactly those files.
5. **Parts:** Android flows map to parts with `part_map()`; the runner's `only` already pulls in the parts a part
   leans on (run-device-qa.sh 365-387, CHAIN/ALONE in flows_to_check.py 62-63). iPhone: A1.4.
6. **Changed steps:** for each changed flow, `git diff -U0 base..HEAD -- <flow>` hunk lines, mapped to steps in
   A1.5's manifest (a step is changed when its line range overlaps a changed line).
7. **Refusals** (A1.9): a test version with 3 rounds today is dropped with the spec's words; the round still runs the
   rest.

### A1.3 Android: the real part, both profiles, the softened copy

qa-tryout.yml calls qa-device.yml three times with `uses: ./.github/workflows/qa-device.yml` and `secrets: inherit`:

- `android-app` with `build_only: true`: runs plan and build only (device-qa gets `if: ${{ !inputs.build_only }}`);
  the build finds the kept app by key or builds it (A3) and uploads `qa-apk-<key>`. Only this call uploads the APK:
  upload-artifact v4 refuses two artifacts with one name in one run, and the two profile calls share the run.
- `android-owner` and `android-default` (`needs: android-app`), with `only`, `profile: owner|default`, `api: '34'`,
  `tryout: true`, `tryout_flows` (comma list), `app_key`. Their build job sees the kept app and skips.

qa-device.yml changes (all keyed on `inputs.tryout`, so a normal run is unchanged):

- `workflow_call` (line 65, today with no inputs) gains inputs `only, profile, api, tryout (boolean), tryout_flows,
  build_only (boolean), app_key`.
- Concurrency (line 81): a partial group is `qa-device-partial-<run_id>`, the same for both profile calls of one
  round, so the second would wait (`cancel-in-progress: false`). In try-out the group is
  `format('qa-tryout-{0}-{1}', github.run_id, inputs.profile)`.
- Every artifact name the device-qa and report jobs upload gains `-tryout-<profile>` in try-out (same one-name rule);
  try-out artifacts get `retention-days: 7` (spec: kept 7 days).
- New step "Try-out copy" before "Run the workout QA" (line 303), only in try-out: `python3 scripts/ci/tryout_soften.py
  --flows "$TRYOUT_FLOWS" --base <base> --out "$RUNNER_TEMP/tryout"` builds the copy (A1.5) and writes
  `QA_RUNNER=$RUNNER_TEMP/tryout/apps/mobile/qa/run-device-qa.sh`, `QA_RETRY=0`, `QA_NO_RESET=1` to `$GITHUB_ENV`
  (both switches exist: run-device-qa.sh lines 171 and 5586).
- Line 313 `bash apps/mobile/qa/run-device-qa.sh` becomes `bash "${QA_RUNNER:-apps/mobile/qa/run-device-qa.sh}"`.
- The copy's layout: the runner sets `QA_DIR` from its own folder (line 9) and reads 4 places above it: line 202
  `$QA_DIR/../../../scripts/ci/qa_label.py`, lines 1255-1393 apps/mobile/app.json, line 3831
  apps/mobile/src/shop/staffDoor.ts, line 5705 scripts/ci/qa_label_selftest. So the copy is
  `$RUNNER_TEMP/tryout/apps/mobile/qa/` (the whole qa folder, tried flows softened) with symlinks
  `tryout/scripts`, `tryout/apps/mobile/app.json` and `tryout/apps/mobile/src` to the workspace. New unit test
  `test_tryout_copy.py`: greps every `$QA_DIR/..` in the runner, resolves it against the copy layout, and fails naming
  any target the copy does not cover.
- The report job runs `qa_label.py ... --tryout` in try-out: one line "Try-out round: no fault-log row is asked for"
  and no fault suggestions (impact row "qa_label.py: try-out verdict line"). tell-robot already skips a called run
  (line 453 checks `github.workflow_ref` for qa-device.yml; a called run carries qa-tryout.yml's ref).

### A1.4 iPhone: the flow-path input

- ios.yml gains `workflow_call` with inputs `only` and `tryout_flows`, and passes them as env `ONLY` and
  `TRYOUT_FLOWS`. The dispatch input `only` keeps its meaning.
- **Filter in the existing wrapper** `$RUNNER_TEMP/mwrap/maestro` (ios.yml 718-789, which already finds the flow name):
  when `TRYOUT_FLOWS` is set, a flow that is neither tried nor leaned on prints `try-out: skipped <flow>` and exits 0;
  a tried flow runs from the softened copy (the wrapper swaps the flow argument to `$RUNNER_TEMP/tryout/<same repo
  path>`). Each trial step keeps its own set-up and sizes (for example R-1023's step makes a test gym and runs the big
  then the small iPhone at content size large).
- **Which trial:** a flow with a trial name (`ios_trial_name`, flows_to_check.py line 291) runs in that trial; a flow
  with none runs in a new trial name `ios-tryout` (group "tryout", trial only, never in a whole run): its generic step
  runs each tried flow on the big and the small iPhone with `-e TAG=big|small`, and first makes a test gym the way
  R-1023's step does (`gym_create_online`, `-e CODE=...`) when the flow holds `${CODE}`. One ios.yml call per round:
  `only=<trial names>,ios-tryout`.
- **Lean-on is explicit:** IOS_NEEDS (flows_to_check.py line 288), the R-1060 rule (lines 309-311), and a new header
  line `# needs: <file>.yaml` in a flow. A flow with none runs alone.
- iPhone flows live in `.maestro/ios` AND `apps/mobile/qa` (ios-r942, ios-r951, ios-r1023 and others): the copy holds
  both folders at their repo paths.
- ios.yml's tell-robot (line 2341) already checks `github.workflow_ref` for ios.yml, so a called run never tells the
  robot. The "still works" scenario for the 21 trial names holds because nothing changes when `TRYOUT_FLOWS` is empty.

### A1.5 The softener (scripts/ci/tryout_soften.py, new)

Reads each tried flow with `yaml.compose_all` (PyYAML node `start_mark.line` gives each step's line; a flow file is 2
documents, config then steps) and the raw text for comment lines (sections, A1.6). Writes the softened copy and
`tryout-manifest.json`. Git is never touched (spec: "git stays as pushed").

**The wrap.** Each softened step S becomes:

```yaml
- evalScript: ${output.tw = (output.tw || 0) + 1}
- runFlow:
    when:
      true: ${output.tw <= 3}
    label: "T12 <S's own label, or its first 40 characters>"
    optional: true
    commands:
      - <S, unchanged and strict>
      - evalScript: ${output.tw = 0}
```

S keeps its strict 17-second lookup inside; the wrapper turns its failure into a warning, and the inner FAILED entry
keeps the message and the pictures (evidence table). `tw` counts warnings in a row: 3 warnings give tw = 3, the 4th
step makes tw = 4 and is SKIPPED, fast, until the next section start sets tw = 0 (A1.6). `output` is shared by the
flow and its sub-flows, so a softened sub-flow uses the same count.

**What is wrapped and what is not:**

| Step | Treatment | Why |
|---|---|---|
| any command step | wrapped | the rule |
| a step already `optional: true` | left as is, never counted | designed optional (Skip, the Allow pop-ups) |
| `evalScript`, `runScript` | left strict | a script error stops the flow; spec "a step Maestro cannot soften" |
| `repeat`, `retry` | wrapped whole; inner steps strict | their own loop logic stays intact |
| inline `runFlow` with `commands:` and no `file:` (a container) | kept with its `when:`; its commands softened one by one | the F438 flow's steps sit in 3 top-level `runFlow: when: ${STEP == 'main'|'offline'|'look'}` blocks |
| `runFlow` with `file:` | wrapped as one step (D3) | its file is softened in the copy only when new or changed |

**Labels.** T numbers run 1..n in file order per flow file; a softened sub-flow's labels read `<file> T<n>`. If S has
its own `label:`, it stays on S and the wrapper reads `T<n> <that label>`.

**Manifest** per flow file: each T label with its line, section number and name, the step's text (first 80
characters), `changed: true|false` (A1.2 item 6), and the `when:` of the container it sits in.

**Path check.** Every `runFlow` file path in the copy must resolve inside the copy; otherwise the round reads "not
tried (the softener could not find <path>)".

### A1.6 Sections and the 3-warning stop

- A section starts at a `# section: <name>` comment line (regex `^\s*# section: (.+)$`).
- A flow with no such line splits at its dash-line headers (regex `^\s*# -{10,} (.+)$`) whose first following step
  opens a known screen: `launchApp`, `openLink`, `stopApp`, or a `runFlow` of `sub-back-to-tabs.yaml` (used by 86 of
  519 flows). A header whose first step is anything else does not split; a flow with no such header is one section.
- At each section start the softener inserts `- evalScript: ${output.tw = 0}` right before the section's first step.
  Each top-level `runFlow: when: ${STEP == ...}` block runs in its own maestro call (the runner calls the flow once per
  STEP), so its count starts at 0 anyway.

**Test record (18 Dec 2026, scratch probe on the real F438 flow at f1ea2111, 1131 lines).** The header regex matched
19 lines (37, 142, 190, 239, 308, 352, 382, 406, 453, 510, 529, 717, 742, 831, 911, 970, 1017, 1041, 1086). The
first-step rule splits at 3 of them: line 37 (an empty app; runFlow sub-back-to-tabs), line 510 ("(i) the tab: the
full card, no Up next"; runFlow sub-back-to-tabs) and line 1017 ("(m) the female figure"; openLink). So fault (c) at
line 239 ends section 1 after 3 warnings and steps (i) to (t) run from the tab, as the spec's first scenario asks.
Lines 1041 and 1086 sit at depth 0 before the `offline` and `look` blocks, which run as their own maestro calls. No
flow in apps/mobile/qa or .maestro/ios has a `# section:` line today (grep: 0 files), so the mark regex was tested on
hand lines only: `# section: (i) the tab` (at column 0 and indented) matches; `#section: x`, `# sections: x` and
`  - tapOn: "# section: x"` do not. Header hand lines: `# ---------- x` matches; 9 dashes, dashes with no name, and
`  - assertVisible: "# ---------- x"` do not. The builder copies these cases into `test_tryout_soften.py`, with the
f1ea2111 flow as a fixture.

### A1.7 The report (scripts/ci/tryout_report.py, new)

Inputs: every `commands*.json` under the round's qa-out folders (found as `qa_label.find_commands` does, line 161),
`tryout-manifest.json`, and A6's variants file when present. Output: `tryout-report.md` (the run summary), and the
result records (A1.8).

**Reading commands.json.** Entries are a flat list in start order with `metadata.depth`; an entry's children are the
following entries with a larger depth, up to the next entry at its own depth or less. A wrapper is a
`runFlowCommand` whose `label` starts with `T<digits>` (or `<file> T<digits>`).

| Wrapper status | Meaning |
|---|---|
| COMPLETED | the step passed |
| WARNED | a fault; the deepest FAILED child that has `error.message` says what it wanted; that child's SCREEN_HIERARCHY and SCREENSHOT say what the screen showed |
| SKIPPED | not run: 3 warnings in a row before it in its section |
| absent, and its container ran | "not reached" (the flow stopped) |

An entry at depth 0 that is FAILED and is not a wrapper means the flow stopped there (an unwrapped script, the phone
dropped): the report names that step and lists the sections not tried (spec edit 3).

**What the step wanted** (first line of `error.message`):

```python
WANT_PATTERNS = [
    ("look",     r'^Assertion is false: "(?P<want>.*)" is (?P<neg>not )?visible$'),
    ("look-id",  r'^Assertion is false: id: (?P<want>\S+) is (?P<neg>not )?visible$'),
    ("find",     r'^No visible element found: "(?P<want>.*)"$'),
    ("find-id",  r'^No visible element found: id: (?P<want>\S+)$'),
    ("old-find", r'^Element not found: (?P<want>.+)$'),
]
```

A line that matches none is still a fault; the report prints the raw first line ("(Maestro gave no message)" when
empty). A fault is never dropped for lack of a match.

**Regex test record (18 Dec 2026).** Script `test_fault_regex.py` (scratch) ran the patterns over every FAILED entry's
message in the pilot's 4 commands.json files and the ua2 fixture: 70 real messages, all matched (look 37, find 24,
look-id 9), 0 unmatched. Real lines tested include `No visible element found: "^Triceps Pushdown, .*"`, `Assertion is
false: "^Triceps Pushdown, .*, number 2$" is visible` and `Assertion is false: id: body-part-chest is visible`. Hand
lines: `Element not found: Text matching regex: Done` -> old-find; a 2-line message (`...is visible\n
DeviceServerDiedException`) -> look, first line only; `... is not visible` -> look with "not"; `No visible element
found: id: body-part-chest` -> find-id; an empty message and an unknown text -> raw. The 30 distinct real lines are
kept in `evidence/maestro-error-lines.txt`; the builder's `test_tryout_report.py` asserts every line in that file
matches a non-raw pattern.

**What the screen showed.** From the failed child's SCREEN_HIERARCHY JSON: every node's `text`, `accessibilityText`
and `hintText` (non-empty). The line shows the screen's title (the visible text nearest the top), the 3 texts closest
to the wanted words (difflib ratio on lower case, with regex marks `^ $ . * ( ) [ ] ? + | \` removed), and, when A6's
variants file lists variants for that step's word, the variant the screen shows ("saw Done: New routine; Up next is
one of 2 variants"). Fault line format:

`T41 (j) a routine, started twice, line 598: wanted "Up next: .*" visible; the screen showed "Done: New routine" (title "Workout"); pictures: T41.png, before-T41.png`

**Counting.** N counts a warning only when the wrapper before it in the same section passed: a warning right after a
warning is listed under it as "then failed after it" (most likely a follow-on), not as a new fault. Pictures: the
failed step's screenshot and the newest earlier screenshot of the same flow run (at most 2 per fault, spec "few
pictures"); screen trees of failed steps only.

**Verdicts per flow and phone profile:**

- "clean": commands.json found for every maestro call of the flow, every manifest T label whose container ran appears
  COMPLETED, none WARNED or SKIPPED, no stop.
- "N faults found, first at step T<n> (<section name>), line <l>".
- "not tried (machine)": no commands.json for a call (emulator never booted, Mac lost).
- "not tried (report found no softened steps)": commands.json exists but holds no T label (the false-green guard).
- "not tried (an earlier part it leans on went red: <part>)".

The run summary leads with one line per flow and profile; the word "PASSED" never appears (spec: green with warnings is
not a pass). "Slow screen" is no longer a verdict: the strict wait inside the wrapper covers it (spec edit 1).

### A1.8 Results kept by exact versions (scripts/ci/tryout_results.py, new)

- **Store:** an orphan branch `tryout-results`, one file per round `results/<YYYY-MM-DD>/<run_id>-<attempt>.json` (a
  list of records), so two rounds never edit one file. The report job adds its file and pushes with 3 tries of
  `git pull --rebase`. A push made with GITHUB_TOKEN starts no workflow, and no workflow runs on that branch. Records
  older than 30 days are deleted by the same push.
- **Record:** `test` (repo path), `kind` (android|ios|unit|worker|journey), `profile` or iPhone size, `verdict`,
  `faults`, `first_step`, `file_ids` (git blob id of the test and of every sub-flow or source file it runs, from
  `git rev-parse HEAD:<path>`; sub-flows from `sub_flows`, flows_to_check.py line 142), `change_key` (added by A4),
  `maestro`, and for information only `app_key`, `image`, `runtime` (A3), then `branch`, `sha`, `run_id`, `round`,
  `minutes` {build, setup, tests, wait}, `date`. `file_ids` comes from ONE function, `tryout_results.file_ids(kind,
  test, sha, extra)`, that the writer and every gate call (task 1.13).
- **Lookup** (A4's gates import it): `tryout_results.py lookup --test <path> --file-ids <json> --change-key <C>
  --maestro <pin>` runs `git fetch --depth=1 origin tryout-results` and reads the JSON files: seconds, no pictures.
  A record counts only when every file id is equal, the change key is non-empty and equal, and the Maestro version
  equals the pin (`tryout_results.matches`, task 4.2 (b)); app key, image and runtime are never compared, because the
  Android app key uses `$ImageOS`, `$ImageVersion` and the Java line, which exist only on a GitHub machine (review
  find 4). Spec: the same file on another branch counts; a changed sub-flow, branch code or Maestro version does not.

### A1.9 Counted apart, cheap, private and watched

- **Never a faulty red:** the run name starts "Try-out"; test_faults.py and time_lost_guard.py skip any run whose name
  starts "Try-out" (one line each, plus a unit test each). qa_label prints no fault-log suggestion in try-out (A1.3).
- **Round number:** 1 + the DISTINCT run ids among earlier records with the same `test` on the same `branch` (one
  round writes 2 records per test: owner and default, or big and small). Minutes per record come from the jobs API
  (build, set-up, tests, wait = `started_at - created_at`). A cancelled round writes nothing (report `if: ${{
  !cancelled() }}`).
- **3 rounds a day:** tryout_plan.py counts today's DISTINCT run ids (UTC date) whose records hold the same test, the
  same file ids and the same change key and a fault verdict; at 3 it drops the test with "3 rounds today for this
  version: read the whole test against the app, change it, then try again". An app fix moves the change key, so a
  correct, unchanged flow is never locked out by fixes to the app (review find 6).
- **45-minute wait:** the report job reads each job's `created_at` and `started_at`; a wait over 45 minutes writes
  `::warning::` and the summary line "waiting over 45 minutes for a machine: <job>".
- **Masking:** before any upload, `tryout_mask.py <dir>` rewrites screen-tree JSON: phone numbers matching
  `(?<![\d.:/-])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\d.:/-])` and emails matching
  `[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}` become "[masked phone]" / "[masked email]",
  unless the value is a known test value (every phone and email literal in apps/mobile/qa/**, .maestro/** and
  scripts/ci/qa_*). The report says how many were masked. Test record (18 Dec 2026): over the pilot's 175 real screen
  trees the patterns matched 0 values (no false hit on bounds `[0,0][1080,2400]`, timestamps, weights or gym ids);
  hand lines `+91 98765 43210`, `9876543210` and `qa+owner@mettleup.fit` matched. Copy both into `test_tryout_mask.py`.
- **Only test gyms:** try-out parts make gyms only through the existing marked-test-gym path (QA_GYM_KEY, inherited);
  the plan job fails the round early with "not tried (no test-gym key)" when the key is empty and a tried flow makes a
  gym. The nightly qa_gyms.py clean-up removes them.

### A1.10 The lane proves itself (samples)

- Samples: `apps/mobile/qa/tryout-samples/good.yaml` and `bad.yaml`, `.maestro/ios/tryout-samples/good.yaml` and
  `bad.yaml` (sub-folders, so no `*.yaml` glob of the whole run picks them; the builder checks every flow lint and the
  R-932 whole-run check, ci.yml line 185, and pins it in a test). Each bad sample plants 2 faults in 2 sections (a look
  for words the app never shows; a tap on an id that does not exist), so it also proves the section reset.
- Lane files: qa-tryout.yml, scripts/ci/tryout_*.py, the sample folders, and any diff line of qa-device.yml or ios.yml
  that contains "tryout" (tryout_plan.py checks `git diff -U0`). A push that touches one runs the samples on the kept
  app; the round fails unless each good sample reads "clean" and each bad one reads "2 faults found" naming both
  planted steps.
- **First build task, before anything else in A1:** run the bad Android sample once and confirm from its commands.json
  that (1) the wrapper's `label` is written, (2) `optional`, `when` and `label` together work on an inline `runFlow`,
  and (3) `when: true: ${output.tw <= 3}` skips the 4th step. If (1) fails, the wrapper's first inner command becomes
  `evalScript: ${output.tstep = 'T12'}` and the report keys on that script text instead; a wrapper that never ran is
  then found by its missing marker. Record the result in tasks.md.

### A1 risks

- The pinned Maestro could treat `optional` on runFlow differently from the pilot's version: the samples run on every
  lane change and on every Maestro bump (A3).
- 2 extra commands per step (the counter) add entries, not time (an evalScript takes milliseconds).
- A header split assumes the known start really resets the screen; sub-back-to-tabs is the shared reset used by 86
  flows, so it is the safest start there is.

## A2 Try-out lane for code tests

### A2.1 What runs

The same lab/ push; qa-tryout.yml job `code` (ubuntu-latest), and job `journeys` when a cross-role journey is reached.
tryout_plan.py's `code` key holds:

| Kind | Picked when | Command (per touched app) |
|---|---|---|
| Type check | any changed file under the app (apps/mobile, apps/dashboard) | `npm run typecheck` (ci.yml 505, 577); tsc lists every error |
| Unit tests (vitest) | a new or changed test file (UNIT_DIRS and UNIT_FILE, flows_to_check.py 729-730), or a test that reaches a changed source file (A2.2) | `npx vitest run <files> --retry=0 --reporter=json --outputFile=<f>`; apps/mobile runs 3 times, like ci.yml 507, 537, 544: no TZ, TZ=Asia/Kolkata, TZ=America/New_York |
| Worker tests (node) | the same rule over the globs of ci.yml 591 and 596 (deploy/panel, scripts/watch, scripts/backup, deploy/hq, apps/hq/test) | `node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=<f> <files>` |
| Panel journeys (Playwright, faked server) | a changed `apps/dashboard/e2e/*.spec.mjs`, or a spec that `flows_to_check.py --json` names under its new `specs` key (words of a changed panel file, lines 466-480) | build as ci.yml 663-668, then the soft copy (A2.3), then `npx playwright test <files> --retries=0 --reporter=json` (the CLI flag wins over the config's one retry) |
| Cross-role journeys | `journeys_reached` (flows_to_check.py 608; the TF-081 and TF-094 cases were journey J4 in qa-journeys.yml) | A2.4 |

Nothing else runs: a test that is not new, not changed and reaches no changed file is skipped (spec scenario). A
test-only change runs that file and its app's type check.

### A2.2 Which tests reach a changed source file

- `scripts/ci/tryout_imports.py` (new) walks each test's imports: static `import ... from '<p>'`, `export ... from
  '<p>'`, `require('<p>')` and `import('<p>')` with a literal string. It resolves relative paths (trying `.ts`, `.tsx`,
  `.js`, `.mjs`, `/index.*`) and the app's aliases (`compilerOptions.paths` in the app's tsconfig.json and
  `resolve.alias` in its vitest.config.ts); packages under node_modules are not followed. It walks transitively and
  returns the repo files a test reaches.
- vitest's own graph runs too: `npx vitest related --run <changed sources> --reporter=json` per vitest app. The tests
  that run = the union of both lists, so a template-string import the scanner misses still runs.
- **Result key** (spec "a code test's result"): the test file's blob id, the blob ids of the changed files (against
  the merge base with main) it reaches by the scanner, and the app key of its app (A3). A test that only vitest's graph
  found keys on every changed file of its app: stricter, never looser. land/x and lab/x share the diff against main,
  so they compute the same key.

### A2.3 Every panel check soft, in the job's checkout only

`scripts/ci/tryout_soft_specs.py <files>` rewrites only the chosen spec files in the job's own checkout (the job has
`contents: read`, so nothing can be pushed): `(?<![\w.$])expect\((?!\s*\))` becomes `expect.soft(`, and `expect.poll(`
becomes `expect.configure({ soft: true }).poll(`. A soft check records its failure and the test goes on, so one run
lists every failing check; a failing action (a click on a missing button) still ends that test, and the report says
"stopped at <action>". Checks inside shared helpers (apps/dashboard/e2e/support.mjs, for example `expectFitsPhone`)
stay hard.

**Test record (18 Dec 2026, scratch probe).** Over the 131 real spec files in apps/dashboard/e2e and e2e-live the
pattern made 5,213 rewrites; none produced `expect.soft.soft` or `expect.soft.poll`; the 18 existing `expect.soft(`,
the 117 `expect.poll(` and the 4 `expect.objectContaining(` were left untouched by the first pattern (a dot before or
after `expect` blocks it). The builder copies these counts into `test_tryout_soft_specs.py` as a check that the
rewrite count equals the count of `expect(` call sites, with three hand lines: `await expect(page).toHaveURL(x)` ->
soft; `expect.poll(() => n)` -> configured soft poll; `const expected = expect()` -> unchanged. Whether a configured
expect has `.poll` at the repo's Playwright version is proven by the panel sample (A2.6) before any other A2 task.

### A2.4 Cross-role journeys, soft

- qa-journeys.yml's `workflow_call` (line 26, no inputs today) gains inputs `only` (for example "J4") and `soft`
  (boolean), passed as env `XJ_ONLY` and `XJ_SOFT`.
- run-journeys.sh line 57 `JOURNEYS="J1 J2 J3 J4 J5 J6"` becomes `JOURNEYS="${XJ_ONLY:-J1 J2 J3 J4 J5 J6}"` (commas
  turned to spaces).
- `step()` (lines 68-93): with `XJ_SOFT=1` a failed step is logged FAILED and added to a new list `JSOFT[$j]`, but
  `JFAIL[$j]` is not set, so the journey's later steps still run and each logs "(after a failed step)". The skip of a
  journey that leans on a failed journey (line 94 onward) reads `JSOFT` as well as `JFAIL`. Admin steps get the A2.3
  soft copy of their e2e-live specs.
- A called run carries the caller's name ("Try-out ..."), so the nightly start and journeys_last.py never count it.

### A2.5 One report, counted apart

tryout_report.py `--code <dir>` adds a "Code tests" part: every type error (file:line and message), every failing
vitest and node case (file, test name, the first line of the message, and the time zone it failed in), every failing
soft check (spec, test, check, message), and every failed journey step. The verdict per test is "clean", "N failing"
or "not tried (machine)" (npm ci or the build failed). Records go to the same store (A1.8) with `kind` typecheck, unit,
worker, panel or journey; the round number and minutes rules of A1.9 apply.

### A2.6 The lane proves itself

Samples kept outside every CI glob: `scripts/ci/tryout_samples/unit/good.sample.ts` and `bad.sample.ts` (run with
`npx vitest run --root ../../scripts/ci/tryout_samples --config ../../scripts/ci/tryout_samples/vitest.samples.config.ts`
from apps/mobile; the config includes `**/*.sample.ts` only), and `scripts/ci/tryout_samples/panel/good.sample.mjs`
and `bad.sample.mjs` (2 planted failing checks in ONE test, one of them an `expect.poll`, so the report must list both
or the soft rewrite is broken). The bad unit sample has 2 failing cases; the lane fails unless the report names both.

### A2 risks

- The import scanner can miss an import made by a computed string; vitest's own graph is the safety net for vitest
  tests, and node tests rarely build import paths.
- Soft checks can list follow-on failures after a real one; the report lists them in order, so the first is the lead.

## A3 Kept app and pinned tools

Pilot minutes this part saves on a test-only round (tryout-pilot.md): Android build 20.2 of 73.3 minutes, iPhone build
31.5 of 117.7, about 51 machine minutes a round.

### A3.1 One key script for both phones

- New `scripts/ci/app_key.py <android|ios> "<image string>"`, importing `app_input` and `key_of` from
  ios_app_key.py (lines 25 and 44; that file stays, so nothing that calls it breaks).
- **Android** = the app files (`app_input`: apps/mobile except qa/ and test/, packages/, the root package files,
  scripts/patch-native.js, the exercise-pictures action and docs/exercise-library/repdb-match.json) + the whole
  `build:` job of qa-device.yml (from its line `  build:`, line 132, up to the next job line `  device-qa:`, line
  218), which holds the stand-in list (`qaStandIns`, line 184) + the image string `"$ImageOS $ImageVersion" + the
  first line of java -version`. So a stand-in change moves the key (spec scenario).
- **iPhone** = today's key (app files, ios.yml "Set up Node" line 176 to "Boot an iPhone simulator" line 439, image
  and Xcode) + the trial's switches from ONE table. Today the rule lives twice: line 154 adds `+memberPlan` to the key
  for ios-r950 and ios-r1014, and line 226 adds `memberPlan` to the build for the same two names; a third trial with a
  switch could update one and miss the other. New: env `TRIAL_SWITCHES: "ios-r950:memberPlan ios-r1014:memberPlan"`
  at the top of ios.yml and `scripts/ci/ios_switches.py "$ONLY"`, which prints the switch list. Line 154 becomes
  `img="$img +$(python3 scripts/ci/ios_switches.py "$ONLY")"` and line 226 reads the same script. A unit test fails
  when ios.yml names `memberPlan` (or any `qaStandIns` entry added by trial) in a run line outside that table.
- Not covered, and they build as today: qa-journeys.yml and qa-conditions.yml (their own stand-in lists, lines 81 and
  126).

### A3.2 Finding a kept app from any branch

An Actions cache is readable only from its own branch and from main, so a cache alone cannot carry preview/x's app to
lab/x. The kept app therefore lives in two places:

1. **An artifact named by key** on every branch: `qa-apk-<key>` (Android, about 40 MB, 3 days as today, line 216) and
   `ios-app-<key>` (iPhone, about 45 MB, 3 days).
2. **main's cache** under the same key (saved on main only).

`scripts/ci/kept_app.py find <name>` asks `GET /repos/{repo}/actions/artifacts?name=<name>` (newest unexpired
first) and prints the run id; the job then uses `actions/download-artifact@v4` with `run-id` and `github-token`
(`actions: read`). When none is found it tries `actions/cache/restore@v4` with `lookup-only` first. When both miss,
the job builds as today and keeps the app both ways.

- qa-device.yml `build:` gains first steps "App key" and "Find a kept app"; every step that builds (Set up Node to
  the Gradle build) is skipped when a kept app is found; a kept app from another run is downloaded into the build job
  itself, so "Fingerprint the APK" and "Permission list of this build" run on every path and `sha256` is never empty
  (review find 2); the job outputs `sha256`, `app_key` and `app_run_id`. device-qa's "Get the APK built for this
  run" (lines 240-244) downloads `qa-apk-<key>` from `app_run_id`; "Same APK as every other shard" (line 246) stays
  unchanged and passes.
- ios.yml keeps its cache restore (line 162) and adds the artifact lookup before it; its cache save (line 314) gets
  `if: github.ref == 'refs/heads/main'`, and an artifact upload `ios-app-<key>` runs on every branch.

### A3.3 The cache stays under 10 GB

Measured 18 Dec 2026 (`gh cache list`): 78 caches, 10.70 GB. setup-java Gradle caches 5.55 GB (3 of 1.85 GB: main,
preview/main, preview/f408-proof; from preview.yml line 65 `cache: gradle`), ios-app 3.01 GB (67 entries), npm caches
2.13 GB (Linux 1.22, macOS 0.91); 6.96 GB sits on branches other than main.

- preview.yml: drop `cache: gradle` (line 65); add `actions/cache/restore@v4` for `~/.gradle/caches` and
  `~/.gradle/wrapper` (key `gradle-<os>-<hash of the android gradle files>`, restore key `gradle-<os>-`) on every
  branch, and `actions/cache/save@v4` only when `github.ref == 'refs/heads/main'`. main's copy is refreshed by the
  preview build dispatched on main (it ran on 18 Dec 2026, run list).
- ios.yml saves its app cache on main only (A3.2); branch apps live as 3-day artifacts.
- land.yml, after a branch lands: delete every cache whose ref is that land/ branch (`gh cache list --ref
  refs/heads/land/<x> --json id` then `gh cache delete <id>`, `actions: write`).
- `scripts/ci/cache_budget.py` runs after every cache save: when the total is 9.5 GB or more, it deletes kept apps
  (`ios-app-*`, `qa-apk-*`) oldest first until the total is under 9.5 GB; it never deletes main's newest Gradle or npm
  cache. Unit test with a fake cache list.

Expected after the build: about 1.85 GB Gradle + about 2 GB npm + a few main apps, well under 10 GB.

### A3.4 Maestro pinned, versions recorded

- Six workflows install the newest Maestro today: ios.yml 643, qa-conditions.yml 249, qa-device.yml 267,
  qa-journeys.yml 115, store-shots.yml 80, watch-lock.yml 64. All six switch to one composite action
  `.github/actions/install-maestro/action.yml`, the only place the version lives: `MAESTRO_VERSION=<pin> bash` on
  the official install script, 3 tries as qa-device.yml 266-270, then `maestro --version` written to
  `MAESTRO_VERSION_USED` in `$GITHUB_ENV`.
- The pin is the newest release at build time (`gh api repos/mobile-dev-inc/maestro/releases/latest`), which is what
  every run installs today, so pinning changes nothing on day one. A bump is a change of its own; the action is a lane
  file (A1.10), so a bump runs the samples.
- `test_tool_pins.py`: no workflow but the action holds `get.maestro.mobile.dev`; every workflow that runs `maestro`
  uses the action; the pin is a plain x.y.z.
- Every run and round writes `versions.json` and a summary line: Maestro (`maestro --version`); Android system image
  (the `system-images;android-<api>;google_apis;x86_64` line with its revision from `sdkmanager --list_installed`,
  qa-device.yml 280-301, plus `getprop ro.build.fingerprint`); iPhone runtime (identifier and build version of the
  runtime ios.yml picks at lines 857-864, from `xcrun simctl list runtimes -j`) and Xcode. The result record (A1.8)
  carries the same three, and a try-out counts only when all three match the shared run's.

### A3 risks

- The weekly runner image update moves both keys, so the first round after it builds again (as the iPhone key does
  today).
- A newer runtime picked by ios.yml or a new runner image does not stop older try-outs from counting (review find 4:
  a gate off a GitHub machine cannot work out the image, and GitHub's image rollouts flip between machines); both
  stay on every record and summary for information, and a fault they cause shows in that shared run's own record.

## A4 One gate before any shared run

**Replaces:** P1's self-reported "ran it once" note; pre-push's "a new test meets its first run on a land branch" lock
(prepush_fast.py docstring item 2); the Preview stop that existed only at the land/ push (openspec_guard.py line 872);
the automatic second try for new flows; hand-started iPhone runs. **Time added:** pre-push about 10 s (plan in a
throw-away worktree, then one shallow fetch); dispatcher about 10 s; robot about 10 s per branch that touches a test.

### A4.1 One gate module (scripts/ci/tryout_gate.py, new)

Every gate calls this one module, so the three can never disagree.

- `needed(base, head, scope)`: imports `tryout_plan.plan(base, head)` (A1.2, made importable: `main()` only prints
  it) run in a throw-away worktree of head, as land.py `phone_plan` does (line 580). Returns one entry per test the
  shared thing would run that is new, changed or affected: `{name, test, kind, sides, needs_whole}`; its file ids
  come from `ids_of(entry)` = `tryout_results.file_ids(...)` (task 4.3), the one function the writer also calls. `scope` narrows it: `android:<parts>` (the dispatch's `--only`; empty = every Android
  test), `ios:<trial names>`, `code` (unit, worker, typecheck, panel and journey tests only), `all`. A changed shared
  step adds one entry `test = "whole Android run in try-out mode"` (or the iPhone callers) with `needs_whole: true`.
- `missing(entries, records, ids_of, change_key, maestro)`: for each entry, `tryout_results.matches` (A1.8). Clean
  means: Android, a "clean" record on BOTH profiles; iPhone, on BOTH sizes; code tests, one "clean" record (its three
  time zones run inside one round). A record counts when its file ids are equal, the push's `change_key` is not empty
  and equals the record's, and its Maestro version equals the pin ("" for code kinds). The `change_key` field
  (land.py `change_key`, line 563: the patch id of the branch's own code diff) is added to the A1.8 record by A4, so a
  clean rebase keeps the try-outs (spec "a clean rebase keeps the try-outs") and new branch code drops them. App key,
  image and runtime stay on the record for information only (review find 4: they cannot be worked out off a
  runner). A type check entry is never missing (review find 8): the push's own ci.yml type check is its record (its
  ids are the app folder's tree id), so an app change or a Preview build never waits for a lab/ round for it.
- `faulty(entries)`: A4.5. Returns `(test, run_id, family)` for every entry whose exact blob went red as a test fault.
- **Versions** at gate time: only the Maestro pin in `.github/actions/install-maestro/action.yml` at head (A3.4).
  The `versions/latest-android.json` and `versions/latest-ios.json` copies that every SHARED run's report job writes
  stay in the store for information only; the gate never reads them (GitHub's image rollouts flip "latest" between
  machines, review find 4).
- **Fail open, backed up:** when the store cannot be fetched in 20 s, the pre-push prints "could not read try-out
  results; the robot checks again" and lets the push through; the robot and the dispatcher fail closed (exit 1,
  "cannot read try-out results: <error>"), so the robot backs up the push check (spec scenario).
- **Words** (one function `refusal(kind, names, topic)`, unit-tested against the spec text): try-out: `REFUSED
  (try-out): <name> has no clean try-out for this version. Push this branch to lab/<topic> and wait for 'clean'.`;
  `<topic>` = the branch name after its first `/`.

### A4.2 The dispatcher (scripts/ci/qa_dispatch.py)

Order inside `main()` (line 93) after the head is read (line 115): Preview gate (exit 9, A4.8), faulty version (exit
8), try-out (exit 7), then today's twin (3), nightly (6, 5) and R-927 (4) checks, then the start. `--check` runs every
gate and starts nothing. New exit codes go into the docstring (lines 14-19).

| Exit | When | Printed |
|---|---|---|
| 7 | `missing()` not empty | one REFUSED (try-out) line per test (Android: the part name, e.g. uf438a; iPhone: the flow file) |
| 8 | `faulty()` not empty | `REFUSED (faulty version): uf438a went red as a test fault in run 50275887354. Fix the test, try it out on lab/, then run it.` + "Same word or id in: <family>" when A6 names one |
| 9 | preview/ ref without the line | A4.8 |

- **On main and in the nightly nothing is new:** `base = merge-base(origin/main, head)`; on main that is head, so
  `needed()` is empty and the nightly is never refused (spec "old main tests and the nightly SHALL never be refused").
- **Twin check ignores try-outs:** `twins()`, `would_cancel()` and `already_ran()` (lines 59-78) first drop runs where
  `tryout_runs.is_tryout(r)` (A4.7). A twin on another shared branch at the same commit still counts (today's rule).

### A4.3 The landing robot (scripts/ci/land.py)

- In `state()` (line 858), right after `phones = phones_state(...)` (line 881), when `action` is land, rebase or
  rebase_land: `hold = tryout_gate.robot_hold(own_base, head, phones)` returns `None` or one line:
  `held: no clean try-out: <names>` (names comma-joined; a shared step reads "whole Android run in try-out mode") or
  `held: faulty version: <test> went red as a test fault in run <id>`. `action = "held"` and no phone item starts.
- Scope: `all`, but `code` only when the tip says "Phones-skip:" (spec: code tests still need theirs) and also
  `code` when the tip says "Fixes red:" (today `phones_state` returns early for it, line 619; a red-main fix that
  changes a test is refused like any other, spec scenario). A branch that touches no test gets `needed() == []` and
  lands as before.
- **Release branches:** land/release-* is never held and its push never gated (`land.is_release_branch`, review find
  9): the version bump lands while landing is paused, the same rule as `needs_phones` (land.py line 365) today.
- The robot's own starts (`dispatch()`, line 803) are not routed through qa_dispatch.py; the hold above is the robot's
  gate, checked before `start_phones`.
- **Green-CI rule ignores try-outs:** `verdict(runs)` (line 96) and `branch_runs()` (line 600) drop `is_tryout(r)`
  runs first. ci.yml no longer runs on lab/ or try/ (A1.1), but the pilot's older try/ runs still exist.

### A4.4 The pre-push hook (scripts/ci/prepush_fast.py)

In `check_push()` (line 503), after the hold checks and before the quick steps: `tryout_gate.prepush(base, sha,
ref)`. land/ and main: scope `all`; preview/: scope `code` (spec: no shared phone run starts on preview/ before his
Preview yes, A4.8); lab/, try/ and any other ref: no gate. A push to main is paperwork only (land.py direct-check), so
its `needed()` is empty. A refusal prints the lines and returns 1. The docstring's item 2 lock sentence is replaced by
"Lock for new-test-not-run-alone: tryout_gate refuses a land/, preview/ or main push whose new, changed or affected
test has no clean try-out (12a A4)." test_prepush_fast.py gains 3 cases: land/ refused, preview/ with a new flow
passes, preview/ with a new unit test refused. A type check is never asked for (A4.1, review find 8): a preview/ push
that changes only app code and no test goes through, and its own ci.yml run type-checks it.

### A4.5 Faulty versions

**Pattern test (18 Dec 2026, scratch probe a4probe/probe.py):** of 53 WRONG_TEST rows in docs/qa/test-faults.jsonl
(ci.yml 27, qa-device.yml 19, ios.yml 5, qa-journeys.yml 2), only 4 of the 19 Android rows start their signature with
a part name (`^(U[A-Z0-9]+)\b`); the rest read "Run the workout QA ...", "parts U673 (uatr673c), ..." or "device-qa:
part UAT13 ...". So a row's words cannot name the test; the record names it by path and blob.

- **Record** (`kind: faulty` in the tryout-results store, A1.8): `test` (path), `blob` (git blob id at the red run's
  commit), `run_id`, `label` (WRONG TEST), `tf` (row id, filled when the row arrives), `words` (the removed word or
  id, from A6's check when the fault line names one).
- **Written at label time:** qa-device.yml's report job (after line 401) and ios.yml's label step (after line 2139) run
  `python3 scripts/ci/faulty_versions.py record --labels <labels json> --sha "$GITHUB_SHA" --run "$GITHUB_RUN_ID"`.
  For each red part or iPhone flow labelled WRONG TEST, it records each flow of that part that was new or changed at
  that commit against `merge-base(origin/main, sha)` (decision D2). On main that diff is empty, so an old main flow's
  wrong-test red records nothing (spec "still works"). Never in try-out (`--tryout`). Both jobs get `contents: write`
  for this one push (3 tries of `git pull --rebase`, as A1.8). The step never turns a shared run red (review find
  5): `continue-on-error: true`, a `::warning::` line on any failure, an explicit unshallow and fetch of main before
  the merge-base, and the "latest" copy only when versions.json exists; a workflow test pins all of it.
- **Written from the row:** a test-fault row gains an optional field `"tests": ["<path>@<12 hex blob>"]`
  (regex `^(?P<path>[^@\s]+)@(?P<blob>[0-9a-f]{12})$`; probe: `apps/mobile/qa/uat-rel-f438a-pick.yaml@1bece62b2a3c`
  matches; upper-case hex, a space in the path and a 7-character blob do not). qa_label's row suggestion fills it;
  for a ci.yml unit test red the chat runs `faulty_versions.py blob <path> --sha <sha>` to print the token.
  test_faults.py's row check (R-928) accepts the field and checks its format. `faulty()` reads both sources.
- **Family:** `selector_check.py --uses <word or id>` (A6.1) lists every other flow that looks for it; the refusal
  prints them so the family is fixed together.
- **Cleared:** a new blob of the same path has no faulty record; it needs its own clean round (A4.1), then runs.
- An APP BUG label records nothing (spec scenario).

### A4.6 No automatic second try for a new or changed test

- **Which flows are new or changed:** qa-device.yml's `plan` job (line 93) adds an output `new_parts`: the parts
  (`part_map()`) of every flow that is A or M in `git diff --name-status $(git merge-base origin/main HEAD) HEAD --
  apps/mobile/qa/*.yaml`, plus the callers of a changed sub-flow (`callers_of`). device-qa passes it as env
  `QA_NEW_PARTS`; on main it is empty.
- **run-device-qa.sh:** at the part gate, before the retry decision (line 5586), a new case:
  `case " ${QA_NEW_PARTS:-} " in *" $n "*) log "NO RETRY $up: new or changed flow"; UPART=""; UPART_REDS="$UPART_REDS
  $n"; status=$prev; return 1 ;; esac`. Each device-qa job also prints `QA_NEW_PARTS: <list>` once at its start.
- **ios.yml:** a first step "New or changed flows" writes `IOS_NEW_FLOWS` (flow names, the same diff over
  `.maestro/ios/*.yaml` and the iPhone flows in apps/mobile/qa) to `$GITHUB_ENV`; the wrapper's protected check (line
  750) gains `case " $IOS_NEW_FLOWS " in *" $name "*) echo "NO RETRY $name: new or changed flow"; protected=1;; esac`.
- **qa_label.py `cloud_retry()`** (line 880), before any re-run: (1) `is_tryout(run)` -> "no re-run: a try-out run";
  (2) any red job whose log holds `NO RETRY (\S+): new or changed flow`, or whose red parts (its "PART <U> FAILED"
  lines; when none, the job's planned parts) meet its `QA_NEW_PARTS:` line, or whose red iPhone flows meet
  `IOS_NEW_FLOWS:` -> "no re-run: the red part runs a new or changed flow". This holds whatever the label, so TF-148's
  "CLOUD MACHINE" label on uf438a would not have re-run it.
- **Pattern test:** `NO RETRY (\S+): new or changed flow` takes UF438A from `... [qa] NO RETRY UF438A: new or changed
  flow` and ios-r1023-quiet-join from the iPhone line; it does not match today's runner lines `NO RETRY UF438A: red on
  its only try ...` and `NO RETRY U705: the first try showed an APP BUG ...` (0 of the runner's existing NO RETRY lines
  match).
- **Still works:** a part of only old flows keeps its second try (QA_NEW_PARTS does not name it); an old flow's cloud
  red re-runs once; landing-train's WRONG TEST re-run on land/ applies to old flows only (its MODIFIED scenario).

### A4.7 Every gate ignores try-out runs (scripts/ci/tryout_runs.py, new)

- `is_tryout(run)`: `head_branch` starts with `lab/` or `try/`, or `path` ends with `/qa-tryout.yml`, or
  `display_title` starts with `Try-out`. `shared(runs)` keeps the rest.
- **phone_gate.py:** one choke point, `api()` (line 104): a response dict holding `workflow_runs` gets
  `shared()` applied. That covers `green_runs` (241), `green_partials` (259), `running_runs` (481), `ci_runs` (369),
  `lane_runs` (583), `failed_partials` (1332) and `ios_trials` (1342) at once. A run called by qa-tryout.yml is
  recorded under qa-tryout.yml and never appears in qa-device.yml's or ios.yml's run list (spec "an iPhone flow in a
  try-out").
- **qa_dispatch.py:** A4.2. **land.py:** A4.3.
- **test_tryout_ignored.py:** one fake run list (a green "Device QA (partial uf438a, api 34, profile owner)" on
  try/pilot-f438 at C, a green run on lab/x at C, a green qa-tryout.yml run at C) fed to phone_gate's
  `green_partials` (api monkeypatched), qa_dispatch's `twins` and land's `verdict`; each must count none. A failure
  prints the gate's name.
- **Pattern test** over the 100 newest qa-device.yml runs (18 Dec 2026): 1 is a try-out (try/pilot-f438, the pilot),
  99 are shared. Hand runs: lab/f438 "Try-out (lab/f438)" yes; a qa-tryout.yml path on main yes; branch
  `land/lab-fix` no; branch `tryout-results` no; `preview/try-again` no (only the prefixes `lab/` and `try/` count).

### A4.8 Shared phone runs on preview/ wait for his Preview yes

- qa_dispatch.py, Android and iPhone: a ref `preview/<id>` reads `openspec/changes/<id>/tasks.md` at the head
  (`GET /repos/{repo}/contents/...?ref=<head>`, raw). It passes when openspec_guard.py's own patterns match (lines
  884-885, copied into `tryout_gate.preview_ok()` with a comment naming the source): `^\s*(?:[-*]\s*)?Preview
  yes:\s*"[^"]+"` or a `Preview skipped:` line the land/ push would allow (the same "away" rule). Otherwise exit 9:
  `REFUSED (Preview): shared phone runs on preview/ wait for his Preview yes. Run a try-out on lab/<id> instead.`
- **Pattern test** (18 Dec 2026): `Preview yes: "looks good" (2026-12-19 10:00)` and `- Preview yes: "ok" (...)`
  match; the real task-template lines in openspec/changes (`` `Preview yes: "<his words>" (<date time>)` here.`` and
  `- [ ] 8.2 After his "looks good": ... writes `Preview yes: ...``) do not, nor a bare `Preview yes:`. So a plan that
  only describes the line never opens the gate.
- lab/ needs no line (spec "a try-out before his yes").
- **R5, openspec/config.yaml:** line 62 gains the spec's sentence "Shared phone runs (Android and iPhone, through
  scripts/ci/qa_dispatch.py) come after that line in tasks.md; ..."; line 74 becomes "Gate 'Preview: yes' (his normal
  rule, 17 Dec 2026): never push land/ or start a shared phone run on preview/ before tasks.md holds ..." with the
  rest unchanged. The openspec skill is used for this edit.

### A4.9 The dispatcher starts iPhone runs

- New argument `--phone android|ios` (default android: every Android call works unchanged, exits 0, 1, 3, 4, 5, 6).
- `--phone ios`: workflow `ios.yml`; inputs `{"only": <names>}` (+ `mac` when `--mac` is given). Empty `--only` = a
  whole run. `--profile`, `--api`, `--env` and `--extra` are refused with exit 1 for iPhone.
- **Names:** `--only` is split on commas AND spaces (the run list holds `only=ios-full-workout ios-r951`, a
  space-joined list ios.yml accepted). Each name must be in ios.yml's `TRIAL_NAMES="..."` (line 82, read with
  `TRIAL_NAMES="([^"]+)"` from ios.yml at head); else exit 1 "unknown iPhone name: <name> (ios.yml TRIAL_NAMES)".
  ios-r950 and ios-r1014 must run alone (land.py IOS_ALONE, line 339); with other names, exit 1 naming them.
- **Twin:** iPhone `run_key(title)` = the name set from phone_gate's `IOS_TRIAL_TITLE` (line 1339), or the empty set
  for a title starting "iPhone build (simulator)". Same commit, same set, queued or running = exit 3 (ios.yml would
  cancel the older one, R-963).
- **Gates:** A4.1 with scope `ios:<names>` (whole run: every iPhone test), A4.5, A4.8. `--nightly` keeps its exits 5
  and 6 for iPhone whole runs.
- **Pattern test** (18 Dec 2026): the regex finds 21 names (ios-first-screens ... ios-r1023), one TRIAL_NAMES line in
  ios.yml. Over the 100 newest ios.yml runs: 78 trial titles parse, 22 whole titles ("iPhone build (simulator)");
  names seen that the check would refuse: "ios-full-workout ios-r951" (one space-joined value, fixed by the split) and
  `ios-r1060-door-light` (not a trial name: a hand-started run that today reaches ios.yml unchecked).
- After a start, the script finds the new run by twin search (as line 164) and prints `STARTED: ios.yml only=<names>
  on <ref> (<sha>): run <id>`.
- Every doc that tells a chat to run `gh workflow run ios.yml` (grep docs/ and CLAUDE.md at build time) is changed to
  `python scripts/ci/qa_dispatch.py --phone ios ...`.

### A4.10 Last step: the iPhone start guard

This is the LAST task of tasks.md, done only after the dispatcher's iPhone mode is on main
(`git show origin/main:scripts/ci/qa_dispatch.py | grep -c -- "--phone"` is 1 or more).

1. In `~/.claude/hooks/qa_dispatch_guard.py` line 29, `IOS_GUARD = False` becomes `IOS_GUARD = True` (the comment on
   that line says this switch belongs to change 12; H2's owner yes, 18 Dec 2026 13:36 UTC, is quoted in the task).
2. `python ~/.claude/hooks/qa_dispatch_guard.py --selftest` passes; its ios.yml cases now expect a refusal.
3. Proof of one blocked hand start: write the UTC time, run `gh workflow run ios.yml --ref main -f only=ios-gate-qr`
   in a chat's Bash tool. The hook refuses it and names `qa_dispatch.py --phone ios`. Then `gh api
   "repos/aucksy/ForgeAI/actions/workflows/ios.yml/runs?per_page=5" -q '.workflow_runs[].created_at'` shows no run
   created after that time. Both outputs are pasted into tasks.md.
4. Proof of the pass: `python scripts/ci/qa_dispatch.py --phone ios --ref main --only ios-gate-qr` passes the hook
   and starts one trial (about 10 minutes with the kept app; it is also the dispatcher's own "an iPhone trial"
   proof). Its run id goes into tasks.md; a plain script in the main chat watches it.
5. Android hand starts are still refused (selftest case `gh workflow run qa-device.yml --ref main`), and the hook still
   fails open (selftest).
Rollback: set `IOS_GUARD = False` (the hook's own rollback line).

### A4.11 Replays

| Past red | What A4 does | Part |
|---|---|---|
| F438 red 7, TF-148, run 50275887354 (54 min) | uf438a at that blob is a faulty version; the next dispatch exits 8 until the flow changes and has a clean round | A4.5 |
| Attempt 2 of 50275887354 (about 25 min, labelled cloud) | QA_NEW_PARTS names uf438a; the runner prints "NO RETRY UF438A: new or changed flow"; cloud_retry starts nothing | A4.6 |
| TF-031 (215.8 min, four flows new to the whole run) and every "pushed without being run once" row | the pre-push and the robot refuse land/x until each new flow has a clean round | A4.1, A4.3, A4.4 |
| G8, about 9 h of preview/ runs before his yes | exit 9 on preview/ until tasks.md holds "Preview yes:" | A4.8 |
| `ios-r1060-door-light`, started by hand with a name ios.yml does not list | exit 1 "unknown iPhone name"; after A4.10 a hand start is refused by the hook | A4.9, A4.10 |

### A4 risks

- The store is a single point: a lost tryout-results branch means every test needs a new round. The branch is
  protected from deletion (a repo rule set by the builder) and is rebuilt by the next rounds.
- A test whose plan cannot be computed (flows_to_check.py fails) holds the branch with the error, never lets it
  through.

## A5 Push checks without holes

**Replaces:** prepush_fast.py's hand-kept `READS` (4 entries, line 274) and `NAMED_NOT_READ`; the permanent "left to
land CI: took <n> s here last time" skip (`HEAVY_S`, `pick_steps` line 303); ci.yml's home-made "Phone-test files
parse" step (line 146); TF-122's one-test lock. **Time:** a push that changes flows runs the flow lints on those files
only (seconds, against today's 60 to 163 s whole-run times measured on this laptop: scroll lint 163, tap lint 79, words
68, fault lint 60); a push that changes nothing a step reads takes the same time as today.

### A5.1 Each check step declares what it reads

- **The declaration:** every run step of ci.yml's `check` job up to "Install JS dependencies" gets `env: READS:` with
  space-separated repo paths (a path ending in `/` covers its folder; `*` allowed in the last part). It lists the
  step's own scripts and self-tests and every file or folder they open (flows, app source, docs data, fixtures). The
  step's script and its reads sit in one place, where the step is. Example, the tap lint: `READS: "apps/mobile/qa/
  .maestro/ apps/mobile/src/ scripts/ci/tap_lint.py scripts/ci/button_names.py scripts/ci/store_sample_guard.py
  scripts/ci/test_r874_* scripts/ci/test_r902_*"`. The builder writes each list by reading the step's scripts for
  `open(`, `glob(`, `read_text(`, `git show` and path constants; the scope guard's list names its fixture folders
  (scripts/ci/qa_label_fixtures/ and every `fixtures/` under scripts/ci), which is what TF-024 and TF-038 missed.
- **Pinning test** `test_step_reads.py`: every such step has a non-empty READS; every path in it exists at HEAD (a glob
  matches at least one file); a failure names the step (spec "a new step with no declared paths").
- **prepush_fast.py:** `READS`, `NAMED_NOT_READ`, `READS_CAP_S`, `HEAVY_S`, `SLOW_S` and every time branch of
  `pick_steps` go; `pick_steps` stops reading the times file (the runner still records each step's time, for
  information). New rule per step: (1) the push changes a declared path -> it runs before the push, with `LINT_FILES`
  set (below) and a 60-second timeout; on timeout a lab/ push prints `<step>: runs first in the try-out (over 60 s
  here)` (below) and every other push prints `<step>: over 60 s here; land CI runs it` (review find 13: only a lab/
  push gets a round); (2) the push changes no declared path -> not run, whatever its past time, and it prints
  `<step>: not run here (it reads nothing this push changes); land CI runs it` (review find 15: running steps whose
  inputs did not change proved nothing; simpler). Every step not run prints one line saying where it runs (spec
  "nothing left out silently"). The overdue-row hold and the 2-day label hold are untouched (they run before the
  steps).
- **Just the changed files:** the 7 flow lints (flow_scroll_lint.py, flow_direction_lint.py, flow_fault_lint.py,
  whole_run_flows.py, stale_flow_words.py, alarm_wait_lint.py, tap_lint.py) gain `--files <paths>` with a default
  from env `LINT_FILES` (space-separated). With it they read only those flow files (plus the sub-flows they run);
  ci.yml sets nothing, so CI still lints every flow. `whole_run_flows.py --files` checks only that each named flow is
  in the whole run.
- **Self-test lines:** in rule (1), when the push changes no file under scripts/ci, a step's self-test lines (regex
  `^\s*python3 -m unittest discover -s scripts/ci -p '([^']+)'\s*$`) are dropped by `script_for` (line 131) and the
  push prints `<step>: self-tests not run here (no script changed); land CI runs them`. Pattern test (18 Dec 2026):
  it matches 41 of the 48 `unittest` lines in the check job; the other 7 carry extra flags or `-s` paths and always
  run.
- **Words, What's new and pinned lines (review inputs d and f):** a push that changes the help articles runs
  `node --test deploy/panel/helpArticles.test.mjs` (plain node, no npm install); one that changes the member What's
  new runs release_notes_check.py the way release-apk.yml does; the R-895 and R-1050 guard steps (changed words, a
  pinned app line) declare apps/mobile/src/ and the test folders in their READS, so any app-line change runs them on
  the pushed diff. A new post-merge hook runs the same checks after a merge of main and never blocks. Replaces:
  finding them in land CI (F438 runs 50310099753, 50330925246, 50334907888). Task 5.11.
- **The try-out runs the slow ones first** (no list to carry: it runs every step the diff touches, slow or not).
  qa-tryout.yml's new first job `checks` (ubuntu-latest, about 2 minutes) runs `maestro check-syntax` (A5.2) and every check step whose
  READS the round's diff touches (the same picker, `prepush_fast.py --ci-steps --base <base>`, no timeout). The phone
  jobs and `code` get `needs: checks`; a red step ends the round before any phone with its lines in the report as
  faults (spec "the try-out runs it before any phone").

### A5.2 maestro check-syntax

- **First A5 task (proof before anything else in A5):** in a lab/ round, the `checks` job runs `maestro --help` and
  `maestro check-syntax apps/mobile/qa/tryout-samples/bad-syntax.yaml` (a new sample with one bad indent) at the
  pinned version (A3.4) and records both outputs in tasks.md. A web search on 18 Dec 2026 found no official page for
  a `check-syntax` command (only a parser method `checkSyntax` and an open request for a syntax check), so this is
  UNPROVEN. If the command is missing at the pin, the builder uses the fallback below and edits the spec's
  requirement title through openspec-update-change; no other part changes.
- **Fallback (only if unproven):** `scripts/ci/flow_syntax.py --files <paths>`: PyYAML `compose_all` with the error
  line; every step's command key is in Maestro's command list (pinned in the script from the pinned version's docs);
  every `runFlow: file:` resolves. Same outputs, same places.
- **ci.yml:** "Phone-test files parse" (line 146) is removed. A new step "Phone-test files check (flow syntax)" runs
  `scripts/ci/flow_syntax.py --engine python` (PyYAML only: no Maestro, no Java) on the changed Android and iPhone
  flow files (`git diff --name-only $BASE..HEAD -- apps/mobile/qa/*.yaml .maestro/`; every flow when the base is
  unknown), whatever the first A5 task found (review find 10: installing Maestro in ci.yml would make
  get.maestro.mobile.dev a single point of failure for every build check). Its READS names the flow folders; the
  pre-push runs the same check itself, so the step is left out of the pre-push list. `maestro check-syntax` runs only
  in the try-out's `checks` job, and only when the first A5 task proved it at the pin.
- **Before the push:** prepush runs check-syntax on the pushed flows when `maestro --version` prints the pin (about
  2 s per file); otherwise it prints `check-syntax: the try-out runs it (no Maestro <pin> on this laptop)`. Today the
  laptop has no Maestro, so the try-out's `checks` job is where it runs (spec: "otherwise the push SHALL say that the
  try-out runs it").
- TF-014's replay: its flow file did not parse; the round's `checks` job names the file and line, the report reads
  "1 fault found", and no phone starts (211.9 minutes saved).

### A5.3 The risky-lines lint (scripts/ci/risky_lines.py, new)

Runs in ci.yml's check job (READS: the flow folders, test folders and .github/workflows/) and before the push, on new
or changed files only (`--base`). Lines already on main sit in `scripts/ci/risky_lines_baseline.json` as `{rule:
[path:line text]}`; a test fails when the baseline grows.

| Rule | How it is found | Pattern test (18 Dec 2026, on main) |
|---|---|---|
| a test opens a live docs data file | in a test file (scripts/ci/test_*.py, apps/*/test/**, deploy/**/*.test.mjs, apps/dashboard/e2e/**): a line with a live path (`['"](?:\.\./)*docs/(?:qa\|release)/[\w.-]+\.(?:json\|jsonl)['"]` or the join form `['"]docs['"]\s*,\s*['"](?:qa\|release)['"]`) and a read (`open\(\|read_text\(\|readFileSync\(\|readFile\(\|json\.load\(\|"show"`) on the same line; or a name assigned that path and read on a later line | 746 test files: 7 name a live data path, 1 line both names and reads one (test_asc_beta.py line 24, the join form; baseline). Hand lines: `json.load(open(os.path.join(ROOT, "docs/qa/fix-me.json")))` and `readFileSync('docs/qa/test-faults.jsonl', 'utf8')` refused; `FIX = "docs/qa/fix-me.json"` alone passes (no read) |
| `repeat` with no `times` | PyYAML compose: a `repeat` mapping without a `times` key | 535 flows parse; 0 such steps |
| an AI assert | `^\s*-\s*(assertWithAI\|assertNoDefectsWithAI\|extractTextWithAI)\b` | 0 on main |
| `optional` on an assert without a "# why" line | compose: assertVisible, assertNotVisible or assertTrue with `optional: true`; passes when one of the 2 non-blank lines above matches `^\s*# why:` | 1 on main: apps/mobile/qa/uat-rel-f198-dots.yaml line 431 (baseline; spec "the one optional assert on main") |
| a paid machine | `^\s*runs-on:\s*(.+?)\s*$` in .github/workflows; allowed: ubuntu-latest, ubuntu-24.04, macos-26, macos-15, or an expression whose quoted literals are all allowed | values on main: ubuntu-latest 55, ubuntu-24.04 15, macos-26 1, `${{ inputs.mac \|\| 'macos-26' }}` 2: all allowed after spec edit 5. Hand: `macos-15-xlarge` and `ubuntu-latest-4-cores` refused |

The refusal names the file, the line and what to do: the live-data rule names the fixture folder to copy into
(`scripts/ci/fixtures/<name>`, as test_ci_scope.py does). The 2 test files that name a live path with no fixture today
(test_fix_me.py, test_prepush_fast.py) do not read it on one line; the builder checks the "assigned then read" rule
on them and baselines any hit. iPhone flows under .maestro/ are read the same way.

### A5.4 A changed flow cannot weaken itself (scripts/ci/flow_weaken.py, new)

- Input: `--base <merge-base>` and the changed flows (Android and .maestro/ios). A flow with no copy at base is new
  and passes.
- Each version is composed (PyYAML); its checks are the steps assertVisible, assertNotVisible, assertTrue and
  extendedWaitUntil (visible or notVisible), each with its text or id, `optional`, and whether it sits under a `when:`
  container. Checks are paired in file order per command, by text (difflib ratio 0.6 or more), the rest by order.
- Refused, naming the step and its line: (1) the head has fewer checks than base; (2) a paired check gains `optional:
  true` or a `when:` it did not have; (3) a paired check's text gains `.*` (more `.*` than base, or the whole text is
  `.*`).
- Allowed when a line `# removed-check: <why>` sits within the 3 lines above the place (for a deleted check, the
  place where it stood in the new file, from the diff hunk).
- Runs in ci.yml's check job, before the push (on the changed flows: seconds) and in the try-out `checks` job.
- Tests (`test_flow_weaken.py`): drop an assertVisible -> refused; add `optional: true` -> refused; wrap a check in
  `when:` -> refused; `"Up next: Bench Press"` -> `".*"` -> refused; the same with `# removed-check: the card is gone
  from this screen` above -> passes; a new flow and a flow that only adds checks -> pass; the same 4 cases in a
  .maestro/ios file.

### A5.5 Replays (the 9 A5 rows, 11.0 h)

| Row | Min | Before | With A5 |
|---|---|---|---|
| TF-005 | 1.8 | tap lint first ran in the cloud | tap lint runs before the push on the changed flows (A5.1) |
| TF-014 | 211.9 | flow did not parse | check-syntax in the try-out's first job (A5.2) |
| TF-024, TF-038 | 102.0, 67.9 | scope guard read doc paths inside fixtures | its READS names the fixture folders, so it runs before the push (A5.1) |
| TF-026 | 66.4 | scroll lint: 2 bare checks in a new flow | scroll lint with `--files` before the push (A5.1) |
| TF-133 | 35 | changed-words check read an old line quoted in a test | the step's READS covers the test folders; it runs before the push (A5.1) |
| TF-140, TF-122 | 30, 140 | tests read the live fix-me file | the live-data rule refuses the new test (A5.3) |
| F438 red 1 | 3 | tap lint "left to land CI: took over 60 s here" | the time skip is gone; the tap lint runs on the one flow (A5.1) |

### A5 risks

- A READS list can be incomplete; `test_step_reads.py` cannot prove completeness. The builder derives each list from
  the scripts' own open and glob calls, and a red that a READS gap caused gets a fault row naming the step.
- `--files` mode could miss a cross-flow rule (for example "every flow is in the whole run"); CI still runs every
  lint on every flow, so the pre-push is the early check, never the only one.

## A6 Selector and state check

**Replaces:** stale_flow_words.py's word-only search, its skip of `when:` blocks (lines 112-124) and its alias part
(the catalog's search aliases in its corpus); the hand "state at each step" read from the STATE-BLIND-READ fix; the
tap lint's wrong "tap this id instead" advice. **Time:** seconds on the changed flows before the push; under a minute
on every flow in CI (the corpus read is today's).

### A6.1 One check (scripts/ci/selector_check.py, new; stale_flow_words.py folds into it)

- **Which flows** (`--uses <word or id>` prints the flows that look for one word or id; A4.5 uses it): new and changed flows (Android and .maestro/ios), plus every flow that uses a word or test id the
  push removed: words and ids found in `-` lines of `git diff -U0 base..HEAD -- apps/mobile/src packages` string
  literals and `testID=` values, then grep of every flow for them (spec "a removed test id": changed or not).
- **What is read:** every text and `id:` a step looks for (stale_flow_words.py's `checked_texts`, line 89), now
  including steps inside `when:` blocks (the `when_ind` skip goes). Optional steps stay skipped (designed optional).
- **Words:** today's corpus (`read_corpus`, line 371: app source, assets, packages, qa fixtures, planted test data,
  words the flow types itself with `inputText`) minus the exercise catalog's search aliases. Allow list:
  stale-flow-words-allowlist.json, kept.
- **Test ids:** every `id:` a step looks for (read with PyYAML at any depth of the step, never a regex) must be a
  `testID` value in apps/mobile/src or packages. The forms that count (review find 11): `testID="x"`, `testID='x'`,
  `testID={"x"}`, `` testID={`x`} `` (no `${`), and the fixed start of a template `` testID={`x-${...}`} `` as a prefix.
  System ids (`^(android:id/|com\.android\.|com\.google\.android\.|android\.)` or holding `:id/`) are skipped;
  an id built from a variable goes on the allow list's `"ids"` map with its reason. Every flow under a path holding
  `/tryout-samples/` is skipped by one rule (the try-out lane's planted bad samples), pinned in a test.
- **Exercise names:** flow_names_check.py (the ready 45-line script, side-session notes of chat 6683bc8f) folds in as
  `names()`, with only its patterns that name an exercise for sure: `<Name>, <gear word>` (gear one of Barbell,
  Dumbbell, Machine, Cable, Bodyweight, Other), `<Name> set <n>`, `Show how to do <Name>`, `Remove <Name>, number`.
  The name must be a catalog `"name"` in apps/mobile/src/tracker/catalog/catalogData.ts and the gear word its
  `equipment`.
- **Pattern test (18 Dec 2026):** on apps/mobile/qa/uat-rel-f438a-pick.yaml at 5dff7fce0 the names rule flags line
  1093 `Barbell Back Squat` and no other line (spec scenario). Over the 535 flows on main, the script as it stands
  gives 86 hits: 55 from `<Name>, .*` (shop and photo rows such as "QA Towel, .*", "Progress photo"), 11 from `Add
  <Name>` ("Add RPE for .*Bench Press set 1"), 19 `<Name> set <n>` hits for "QA Bench Twin" (a custom exercise
  uat-g.yaml types itself, so the typed-words rule passes it) and 1 `Equipment, Bodyweight` (a filter row, phase2-c
  line 423). So `, .*` and `Add <Name>` are dropped, typed words pass, and "Equipment" goes on the allow list: 0 hits
  on main, the F438 line still flagged.
- **Refusal:** `<flow>:<line>: looks for "<word or id>", which the app no longer has` (+ "removed by this push in
  <file>" when the diff removed it). Runs in ci.yml's check job (replacing "Phone-test words still in the app
  (TF-031)"; its READS: apps/mobile/src, packages, the flow folders, the catalog), before the push on the changed and
  affected flows, and in the try-out `checks` job.

### A6.2 Variants: words the app picks by state

- For each looked-for word, the check finds the app literal it comes from, then its **siblings**: (a) the other side
  of a choice label, regex `\?\s*(['"`])([^'"`\n]{1,60})\1\s*:\s*(['"`])([^'"`\n]{1,60})\3`; (b) other literals for
  the same object key within 60 lines (`^\s*(\w+):\s*(['"`])...`) of the same shape (both with a `${...}` part, or both
  without), each with its condition: the nearest `if (...)`, `case ...:` or `else` above it within 15 lines.
- **Pattern test (18 Dec 2026):** (a) finds 824 choice labels in 1,028 app files, among them DataCard.tsx line 369
  `'Removing…' : 'Remove demo data'`; (b) on upNext.ts for "Up next: Full Body A" finds the key `title` with 4
  siblings: "Editing a workout" (`i.editing`), "Workout in progress" (`i.open`), "Done: " (`t?.status ===
  'doneToday'`, line 132) and "Up next: " (line 144). The shape rule keeps 2: "Up next: ${...}" and "Done: ${...}"
  (spec "one of 2 variants").
- **Output:** a note per step, never a refusal: `<flow>:<line>: "Up next" is one of 2 variants: "Done: " when
  t?.status === 'doneToday' (upNext.ts line 132)`. A word with one form writes no note. The check passes when it
  finds only notes.
- **The variants file** (what A1.7 reads): `variants.json`, `{flow path: {line: [variant words]}}`, for example
  `{"apps/mobile/qa/uat-rel-f438a-pick.yaml": {"598": ["Up next: ", "Done: "]}}`. The try-out's `checks` job writes
  it for the round's flows and hands it to the report job as an artifact; the report line then says which variant
  the screen showed ("saw Done: New routine; Up next is one of 2 variants").

### A6.3 The tap lint reads choice labels and counts shared ids (scripts/ci/tap_lint.py)

- Its label source gains A6.2's choice labels: a word tap whose words are one side of a choice label is not refused
  and gets no id advice ("Remove demo data", f1ea2111: today it advised tracker-tab-bar-remove-demo-data, F438 red 4),
  but only when that choice label sits in the same file as the named control the tap hits (review find 12: an
  app-wide exemption let a common word such as "Save" in any choice label loosen R-874 for every named control).
  `button_names.named_labels()` gains a `files` set per label (additive: `ids` and `unnamed` stay, every caller
  works).
- **Tap controls with a choice label (Open from build (7), DECIDED by the testing chat 19 Dec 2026):** the per-file
  rule alone did not clear the real F438 red 4 tap (the choice label is a PlainLink's `label` in DataCard.tsx, the
  named control is in TrackerTabBar.tsx). So each side of a choice label that is a tap control's label or its words
  counts as an UNNAMED control with those words in `named_labels()`; R-874's own rule ("not refused when an unnamed
  control shares the words") then clears "Remove demo data", while "Save" stays refused unless a real tap control
  shows "Save" through a choice label.
- **Shared ids:** when it names an id, it counts the controls that render it: the file that sets the literal
  `testID` (for example DangerLink.tsx line 41 `testID="danger-link-button"`) defines a component; the count is the
  JSX uses `<ComponentName\b` in apps/mobile/src that pass no testID of their own. The line reads `<id> (<n>
  controls share this id)`. **Measured 18 Dec 2026:** 4 `<DangerLink` uses at f1ea2111 and on main (workout.tsx,
  session/active.tsx, CloudCard.tsx, DataCard.tsx), not the spec's 5; the builder's test pins the computed count on a
  fixture, and the spec scenario's number is corrected to 4 with this design (spec edit 6). 13 of 575 testID values
  are set at 2 or more sites.
- **Still works (R-874):** a word tap on a named control whose words are in no choice label is still refused, naming
  the control's id.

### A6.4 Tests and replays

- `test_selector_check.py`: the F438 line at 5dff7fce0 (fixture copy of the flow and the catalog); a removed id
  (TF-034: a help button's id removed in a fixture diff names every flow waiting for it); a removed word ("Add
  member"); a check inside `when:`; an iPhone flow; typed words ("zzz press") and an allow-list word pass; the
  upNext.ts siblings give 2 variants; a one-form word gives no note.
- `test_tap_lint.py` is a NEW file (it does not exist at base; review input b) with its own ci.yml line: "Remove demo
  data" passes with no advice when the choice label and the named control share a file; "Save" on a named control
  stays refused when the only "Save" choice label sits in another file; danger-link-button reads "4 controls share
  this id"; a fixed-word tap on a named control is still refused. test_r874_test_guards.py stays unchanged and
  green.

| Row | Min | With A6 |
|---|---|---|
| TF-034 | 238.1 | the push that removed the help button's id names every flow waiting for it, before the push |
| F438 red 7 (counted under A1) | 54 | the note lists "Done: " as the other variant; the try-out line says the screen showed it |
| F438 red 4 (counted under A1) | 40 | the tap lint stops advising the Workout-tab id |
| F438 (r), "Barbell Back Squat" | part of red 7's round | flagged at line 1093 before the push |

### A6 risks

- The sibling rule reads source text, not the running app; a label built far from its siblings (over 60 lines) gets
  no note. A note is advice only, and the try-out still shows what the screen said.
- Dropping the catalog aliases can flag a flow that searched by an alias on purpose; such a line goes on the allow
  list with its reason (12 or more characters, today's rule).

## Replay table (12a)

Each TF row is counted once, under the earliest part that stops it (proposal, "Replay"). A4 is the gate that makes
the A1 and A2 rounds happen before any shared run, so it carries no row of its own.

| Part | Rows | Hours | Rows |
|---|---|---|---|
| A1 try-out lane, phones | 16 | 37.7 | TF-027, TF-031, TF-033, TF-070, TF-088, TF-101, TF-114, TF-119, TF-120, TF-071, TF-084, F438 reds 2 to 6 (red 7, 54 min, is the proposal's extra row: A1 and A6) |
| A2 try-out lane, code | 16 | 21.8 | TF-003, TF-004, TF-012, TF-020, TF-023, TF-025, TF-063, TF-066, TF-123, TF-132, TF-134, TF-016, TF-028, TF-060, TF-081, TF-094 |
| A3 kept app and pins | 0 | 0 | saves about 51 machine minutes a round |
| A4 one gate | 0 | 0 | the gate for every row above; also stops the second try of 50275887354 (about 25 min) and the G8 preview runs (about 9 h) |
| A5 push checks | 9 | 11.0 | TF-005, TF-014, TF-024, TF-026, TF-038, TF-133, TF-140, TF-122, F438 red 1 |
| A6 selector check | 1 | 4.0 | TF-034 |
| **12a** | **42** | **74.5** | of 55 rows, 111.0 h: **67% cover** (12b 15.2 h, already built 21.3 h) |
