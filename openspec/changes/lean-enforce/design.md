# Design: lean-enforce

## Context

See proposal.md (Why, lock). Facts the plan rests on, read on origin/main 986dda823 and on the gate branch
origin/lab/r1099-12a-gate ee659c82d (20 Dec 2026):

- The try-out gate (scripts/ci/tryout_gate.py, tryout_runs.py, qa_dispatch.py exits 7 to 10, land.py tryout_hold,
  the prepush gate) is on the gate branch only. This build starts only after it is on main (task 1.1).
- qa-tryout.yml, tryout_plan.py, tryout_results.py (store branch `tryout-results`) and tryout_soften.py are on main.
- flows_to_check.py `gate()` has 4 parts: journeys (R-1068), `stale_checks` ("these flows check words you
  changed"), `source_pins` ("this test still pins a line you changed") and landing (R-1099). changed_words_guard.py
  (step "Stale-test guards (R-1050)") covers the same old-words family in seconds.
- card_check.py (1,014 lines) feeds ci.yml step "No Gaps card check", release-apk.yml, deploy_gate.py, ios_gate.py,
  release_ready.py, release_preflight.py, precommit_fast.py, land.py (direct-to-main lock) and scripts/release.py
  (card_fill.py, card_ready.py). No card claims or disowns a commit in v0.85.0..main (checked 20 Dec 2026).
- qa_autostart.py `decide()` has modes full, preflight, none. Since 15 Dec 2026 every run came from the robot with
  live=true, which already skips the pre-flight; the push trigger fired 4 times on 14 Dec only.
- land.py: `change_key()` already leaves out paperwork; `stale_runs()` + `start_phones()` cancel every old-key run.
- test_faults.py has commands scan, report, check, overdue, weekly, minutes, renumber; no `add`.
- time_lost_guard.py (hook): `run_state()` skips lab/ and red/ runs; `run_missing()` needs (a) a row and the page's TF
  id, (b) a register row, (c) a "Faulty red" line; an INVERSE check ties page TF ids to rows.
- openspec_guard.py (hook): `gate_problems()` checks the register only by `cid in register text` (lines 581-582).
- The gap register holds 71 rows with 61 type names.

## Goals / Non-Goals

**Goals:** each approved pick becomes a machine refusal; each new check replaces an old one; the build fits 26 tasks.

**Non-Goals:** no freeze machine for files outside the repo (hooks, playbooks, the brain): rule 9 already needs his
named yes for those. No change to 12b, 12c or 12d. No change to the release's whole phone rounds.

## Decisions

1. **Plan flow list (part a).** New mode `flows_to_check.py --plan --files <paths>` prints a Markdown block: the
   heading `## Flows that read what this change touches`, the line `Made by: python scripts/ci/flows_to_check.py
   --plan --files <paths>`, then a table `| Flow | Phone | Reads | Part |` (Phone = Android or iPhone; Reads = the
   first 3 words, ids or routes it matched), or the line `none: no phone test reads these files`. It reuses
   `report(base="", head="HEAD", files=<paths>)` (screen words of each file at HEAD). The plan guard needs the
   heading and the `Made by:` line in tasks.md when the change's areas include apps/mobile or apps/dashboard.
   Why not a CI check: a plan is pushed as paperwork; the guard sees the plan when the build starts.
2. **Step sweep (part b).** New `scripts/ci/step_sweep.py` and data file `scripts/ci/hidden_controls.json` (JSON
   under scripts/ci, never under apps/mobile/qa: every .yaml there is read as a phone flow by the runners and the
   R-932 check; a .json data file is not a framework file for the freeze, so a feature can add an entry):
   ```json
   [{"name": "body-part-tiles", "row": "F438",
     "why": "a member with a saved routine sees Train by body part as a shut row; its tiles are hidden until it opens",
     "targets": ["id: \"body-part-(chest|back|shoulder|arm|leg|core|next|start-empty)\"",
                 "FIND: \"body-part-(chest|back|shoulder|arm|leg|core|next|start-empty)\"",
                 "(tapOn|element|FIND)[^\\n]*Start empty workout"],
     "guards": ["body-part-closed", "body-part-slim", "sub-open-body-row", "sub-workout-fresh", "xc-sub-workout-fresh"]}]
   ```
   Rules: read apps/mobile/qa/**/*.yaml and .maestro/**/*.yaml; skip comment lines;
   a step matches when a `targets` regex matches the line; it is listed unless (i) a `guards` regex or `# still right
   because: ` followed by 4 or more words is in the 25 lines above, or (ii) the line's quoted target holds a `|`
   (a wait that accepts several screens), or (iii) the first 10 lines of the file hold `# sweep <name>: still right
   because ` plus 4 or more words. Output `<file>:<line>: <name> step with no guard above it (guards: <list>). Add a
   guard step, or a '# still right because: <reason>' line within 25 lines above.`; exit 1 when listed, 0 when not.
   Why a data file: the next hidden control is one YAML entry, not new code (generic, his part b).
3. **Test app gate (part c).** `tryout_gate.preview_gate(base, head, root)` = `check(base, head, "android:", ...)`
   (scope `android:` with no parts = every new, changed or affected Android test; sides owner and default).
   A CLI is added: `python3 scripts/ci/tryout_gate.py preview --base <sha> --head <sha>` prints the refusal lines or
   the pass line and exits with check()'s code. preview.yml runs it in a new step before "Put it on the preview
   pre-release" (fetch the `tryout-results` branch first with `tryout_results.fetch(depth=None)`); any non-zero exit
   fails the step, so no link. Escape: the head commit body line `Preview parts: none: <4+ words>`. prepush()
   uses `preview_gate` for refs/heads/preview/ (it fails open there, as today). Why a try-out record and not a
   shared run: shared phone runs on preview/ are refused before his Preview yes (12a exit 9).
4. **Flows check trimmed.** `gate()` drops the `stale_checks` and `source_pins` parts and their helpers' calls; the
   journeys and landing parts stay. The pass text becomes "Pass: no journey checks what this push changed without
   being updated or named, and no flow waits for a moved landing screen." ci.yml step "Phone flows to check" is
   deleted. prepush_fast MUST_RUN keeps R-895 (it still holds the landing check).
5. **Code tests (Y2).** `tryout_gate.missing()` skips every entry whose kind is in CODE_KINDS (today only
   typecheck). qa-tryout.yml: job `code` gets `if: ${{ needs.plan.outputs.lane_changed == 'true' }}`; job `journeys`
   is deleted and removed from `report.needs`. Reds of the branch's own new code tests count apart through decision 7.
6. **Fault rows only by `add`.** New command `test_faults.py add --run <id> [--run <id>] --verdict V --cause C --what
   "<line>" [--fix <sha>] [--lock <sha|owed:R-n|n/a: app bug>] [--test <path>]... [--sweep <name|none: reason>]`.
   It reads each run from GitHub (`_api`), refuses a run whose conclusion is not failure, timed_out or
   startup_failure, fills `date` (IST date of the first run), `workflow` (wf_file), `signature` (failed jobs as in
   `incidents()`), `run_minutes` (run_minutes()), `id` (next_number(rows, taken_rows())), turns each `--test` into
   `<path>@<12 hex blob at the run's head_sha>`, runs `row_problems()`, then sets `sig` = first 12 hex of sha256 of
   `json.dumps(row without sig, sort_keys=True, ensure_ascii=False)` and appends the line. `check` refuses a row
   whose number is above HAND_LAST (the highest TF number on main when task 2.2 runs, written as a constant) and
   whose `sig` is missing or wrong: "written by hand: add fault rows with python3 scripts/ci/test_faults.py add (it
   fills the run facts and signs the row)". Why a sign and not a lock: chats are honest but hurried; the sign makes
   the tool the easy path and a hand row a visible, refused act.
7. **TRYOUT verdict.** VERDICTS gains "TRYOUT". `add` accepts it only when the first run's branch is not main and every
   `--test` path is in `git diff --name-only $(git merge-base origin/main <head_sha>) <head_sha>`; else "TRYOUT is
   only for a test this branch added or changed". row_problems: a TRYOUT row needs at least one `tests` item.
   time_lost_guard: TRYOUT joins SETTLED. The lost-time page lists TRYOUT rows under "Try-out rounds (counted apart)".
8. **Sweep on flow faults.** `add` refuses a WRONG_TEST row whose `--test` list holds a flow (apps/mobile/qa/*.yaml or
   .maestro/**/*.yaml) without `--sweep`; a named sweep must be a `name` in scripts/ci/hidden_controls.json at HEAD.
   row_problems checks the same for rows above HAND_LAST.
9. **Robot reuse.** In `phones_state()`, after `items` are made: for the partial Android items (inputs hold `only`)
   call `tryout_gate.evaluate(mb, head, "android:" + only)` once; for the iPhone items call it once with scope `ios:`.
   When it returns no faulty hit and no missing entry (so every named test is clean on BOTH sides: owner and
   default, or big and small), those items' results become ("pass", None) and `phone_line()` prints `<id> pass by
   try-out (records at key <key>)`; nothing starts for them. Any store or plan error: no reuse (the items run as
   today). Whole items (title without "partial") and journeys never reuse. New PURE helper `reuse_ids(items, hits,
   miss)` returns the item ids that pass, so test_land.py tests it without GitHub.
10. **Whole round kept.** New PURE `keep_whole(run, now, delta)` in land.py: True when the run's title starts with
    "Device QA (Android emulator)" or "Device QA (owner phone, api 34)", its `run_started_at` is more than 30 minutes
    before `now`, and `delta` (flows_to_check --json of the run's head_sha..head) has `broad` empty, 12 or fewer
    parts and no `is_phone_tool` file. `stale_runs()` callers skip kept runs. `phones_state()` then turns that
    profile's whole item into: the kept run (its result read as a normal item, by run id) plus, when `delta.parts`
    is not empty, a partial item `Device QA (partial <parts>, api 34, profile <prof>) [land <key>]`. Robot log line:
    `<branch>: kept run <id> (<title>): it started <n> min ago; the new push adds only <parts or "no part">`.
11. **Pre-flight removed.** `decide()` returns full or none; the none reason for flow changes is "phone-test changes
    ran on the land branch before landing (R-1067)". qa-autostart.yml loses the `apps/mobile/qa/**` push path and the
    two pre-flight steps.
12. **Cards retired (Y3).** `git mv scripts/ci/card_check.py scripts/ci/release_scope.py` and `git mv
    scripts/ci/test_card_check.py scripts/ci/test_release_scope.py`. Keep, unchanged: APP_PATH, R_ID (widened to
    `\b(R-(\d{3,4})|F(\d{3,4}))\b`), WHATS_NEW_FILE, the What's new functions, ship_prefixes and its helpers, the switch
    line helpers (`_bare`, `_same`, regexes), `switch_proof_gaps` (input changes, below), git helpers,
    release_commits, git_commits, last_release_tag_before_head, last_deploy_tag, git_paths, head_version,
    RELEASE_COMMIT_CAP. Delete: every card-only function and constant (card_problems, feel findings, test-fault gate,
    claims and disowns, iphone gaps, gates, LANE_DONE, START-based checks, load_cards, merge_cards, _read_cards,
    ref_texts, release_notes, files_by_card replaced below). Add:
    - `load_changes(root=".", ref=None)` -> `{change_id: {"rows": set, "archived": bool, "verify": str|None,
      "switch": [proof dicts], "dir": path}}` from openspec/changes/*/proposal.md and openspec/changes/archive/*/
      (archived id = folder name without the date prefix); rows from lines `^(Tracker rows|Rows):\s*(.+)$` and from
      a Gate bullet `- Rows: ...` (ids by R_ID, plus TF-<n>); `switch` from Gate lines `Switch off: <platform>
      <path>:<line> <NAME> = false`.
    - `rows_index(changes)` -> `{row: [change ids]}`.
    - `plan_gaps(change)` -> [] when archived; else ["no verify.md"] / ["verify.md has a NOT BUILT, FAIL or PENDING
      row"] / ["verify.md has no PASS row"] (table rows of verify.md, regex `\b(NOT BUILT|FAIL|PENDING)\b` and `\bPASS\b`).
    - `commits_needing_changes(commits, changes, fault_ids)` (P1, push and release) with the texts of the spec.
    - `release_problems(changes, code_ids, read_file, touched, platform, named)` (P2, P3): for each row in code_ids,
      no plan -> "<row>: code is in this release but no plan lists it on a 'Rows:' line"; each plan with gaps and no
      proven switch -> "<row>: code is in this release but plan <id> is not proven: <gap>"; a row the What's new
      names whose plan is only switched off -> "<row>: switched off, but this version's What's new announces it".
    - `files_by_row(commits)` replaces files_by_card (rows from subjects).
    - main(): flags `--base --head --release --deploy --platform --changes-ref --summary` (`--cards-ref` removed).
    Callers switch with `import release_scope as cc` (call sites keep `cc.`); renamed calls: load_cards ->
    load_changes, commits_needing_cards -> commits_needing_changes, merge_cards -> (delete the call: one source).
    precommit_fast drops its card step; land.py drops the `touched_cards` block; scripts/release.py drops the
    card_fill and card_ready calls (files deleted with their tests). The card files stay as history;
    docs/changes/README.md gets one line: "Retired 2026: cards are history. Plans in openspec/changes carry the
    release protections (lean-enforce)."
13. **Six families (Y4).** Tokens and meanings: OLD-TEST (a change altered the app or a shared step and an old test
    was not updated with it), NEW-TEST (a new or changed test, check or change reached a shared run before it was
    tried alone or on the laptop), FLOW-STEP (a phone flow step looked off screen, at a hidden control or at the
    wrong moment), CHECKER (a check, lint, guard, label, review or verify gave a wrong answer or none), CLOUD (cloud
    machines, capacity, limits or the cost of one red), PAPERWORK (a plan, list, log, number or board was wrong or
    missing). The register's "Gap type" cell becomes `<TOKEN> (was <old cell>)` by the map below. The hooks count a
    row only when its Gap type cell starts with a token (regex `^\s*(OLD-TEST|NEW-TEST|FLOW-STEP|CHECKER|CLOUD|PAPERWORK)\b`).
14. **Lost-time page (Y5) and freeze (Y6, Y1).** `scripts/ci/time_lost_page.py --write|--check` renders the page
    from the log: fixed header, "## Summary by cause" (rows WRONG_TEST, CHECKER, UNKNOWN: count and minutes per
    cause), "## Every faulty-test case" (one table row per such row: id, verdict, cause, what, run minutes),
    "## Try-out rounds (counted apart)" (TRYOUT rows), and a line pointing to the frozen history file. Today's hand
    text moves word for word to docs/TIME-LOST/faulty-test-history-to-2026-12-20.md. `scripts/ci/framework_freeze.py`:
    `is_framework(path)` (a .py or .sh under scripts/ci/, scripts/githooks/ or scripts/audit/; a .yml or .yaml under
    .github/workflows/; or land.is_phone_tool(path)); `hold(branch, paths, tip, today, freeze, fault_rows)` returns
    the hold line or None; freeze = docs/qa/framework-freeze.json read from MAIN (`git show <main_sha>:...`), absent =
    no rule. land.py `state()` calls it next to the try-out hold; prepush_fast calls it for land/ refs (fails open).
    CLI for proofs: `framework_freeze.py --check --branch <b> --paths <p> [<p>...] [--tip <text>] --today
    <yyyy-mm-dd> [--freeze-file <path>]` prints the hold line (exit 1) or "no hold" (exit 0).

### Gap type map (61 names, 71 rows)

| Family | Old type names |
|---|---|
| OLD-TEST (6) | FIX-ONE-STEP-PER-RUN, OLD-PATH-KEPT, TEST-NOT-UPDATED-WITH-CODE, STALE-PUSH-CHECKS, IN-VIEW-ASSUMED-ON-A-SCREEN-ANOTHER-CHANGE-GREW, PLAN-CHANGE-OLD-CHECKS-NOT-LISTED |
| NEW-TEST (11) | TEST-NOT-RUN-BEFORE-LANDING, QUICK-CHECK-FOUND-LATE, TEST-READS-THE-REAL-DATE, TEST-COPIES-CODE, TRYOUT-ONE-TEST-KIND, AUTO-RETRY-OF-NEW-TEST, NEW-CHECKER-BLOCKS-FIRST, PART-NOT-REGISTERED, NEW-TEST-NOT-RUN-ALONE, FIXTURE-SHAPE-INVENTED, LINT-NOT-RUN-BEFORE-PUSH |
| FLOW-STEP (7) | FLAKY-TEST-NO-SECOND-TRY, FLAKE-IS-TEST-BUILD-RACE, STATE-BLIND-READ, PHONE-PATH-UNGUARDED, HIDDEN-FIXED-PAUSE, WAIT-NEVER-RECHECKED, TAP-TARGET-MOSTLY-HIDDEN |
| CHECKER (23) | CHECKER-WRONG, TRIP-FAKED, CONTROL-UNTESTED, SWITCH-OFF-IN-TESTED-BUILD, CHECKER-READS-NOTHING, WORDS-RULE-NOT-SCANNED, LIVE-FILE-NEVER-READ, ALIAS-READ-AS-NAME, MEASURE-NARROWER-THAN-GOAL, CHECK-SKIPPED-FOREVER, LINT-ADVICE-WRONG, PREVIEW-GATE-ONLY-AT-LANDING, CLOUD-LABEL-HIDES-TEST-FAULT, LOG-CHECK-ANY-MENTION, UNREAD-AS-EMPTY, GUARD-READS-MENTION-AS-ACTION, OUTSIDE-SETUP-NOT-CHECKED, VERIFY-BY-READING, CLAIM-WITHOUT-RUN, NUMBER-NOT-READ, BOARD-NOT-COMPARED, READS-LIST-INCOMPLETE, FAIL-SOFTENED-AS-NOTE |
| CLOUD (3) | ONE-RED-COSTS-A-WHOLE-RUN, CAPACITY-NOT-COUNTED, LIMIT-NOT-MEASURED |
| PAPERWORK (11) | PLAN-STATE-MISSING, HANDOFF-UNTIMED, LATE-DATA-IGNORED, SHARED-NUMBER-PER-BRANCH, LOG-ROWS-CONFLICT, NEIGHBOUR-NAMED-NO-CHECK, BOARD-DROPS-EXISTING-PART, BOARD-NOT-FROM-REAL-SCREEN, SECTION-MAP-MISSING, ASKED-WHAT-PLAN-SETTLED, NEW-VARIANT-DROPS-FEATURE |

### Rows lines to add (task 4.3)

Add `Rows: <ids>` as a Gate bullet to each proposal (archived ones too): flaky-fence-honest-results R-1066;
phones-before-landing R-1067; faster-check R-1068; release-gate-per-test R-1069; fix-list-records R-1070;
preview-phone-builds R-1071, F408; store-truth-api R-1074; wait-guard R-1073; fixlist-per-kind R-1075;
plans-are-paperwork R-1076; robot-starts-after-phones R-1077; tf129-popup-cover R-1089, TF-129; machine-wait R-1090;
landing-train R-1091; new-flow-preflight R-1099; onboarding-signup-fixes R-1081 plus its "Tracker rows:" line;
desk-adds-missing-member R-1082 plus its "Tracker rows:" line; pick-exercises-by-body-part R-1088, F438;
first-workout-to-routine R-1088, F438; ask-member-for-photo F454; gym-links-open-the-app F396, R-1085;
iphone-gym-alerts F444; receipt-shows-plan F455; start-as-new-member F395; keep-system-map-current: no row (its
commits named none of these). A change created after 20 Dec 2026 without a Rows line: Open from build.

### Words chats read (before -> after)

- Flows step pass line: "Pass: no journey, flow, spec or unit test checks what this push changed without being
  updated or named." -> decision 4 text.
- Build check step "No Gaps card check" -> "Every app commit names a row that a plan lists".
- Robot: new lines of decisions 9, 10 and 14 (freeze texts in the spec).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| flows_to_check.py gate() trimmed | build check; pre-push; robot plan | still works: the landing screen moves | scripts/ci/test_flows_gate.py landing tests, run by the build check, the pre-push (MUST_RUN) and the robot plan (--json) |
| changed-words guard (unchanged) | build check; pre-push | still works: old words in a unit test | scripts/ci/test_changed_words_guard.py in the build check step, also run by the pre-push |
| try-out gate scope for preview/ | pre-push; preview.yml | still works: the combined test app branch | scripts/ci/test_tryout_gate.py preview tests (the pre-push and the preview.yml step call the same function) |
| tryout_gate.missing() code kinds | robot hold; dispatcher; pre-push | still works: a new phone flow | scripts/ci/test_tryout_gate.py (the robot hold, the dispatcher and the pre-push call check()) |
| land.py phones_state, stale_runs | every land/ branch; nightly | still works: runs started by hand or by the nightly | scripts/ci/test_land.py (every land/ branch item, the nightly run names) |
| qa_autostart.py decide() | robot after landing | still works: a version bump | scripts/ci/test_qa_autostart.py (the robot's start after landing, live true) |
| test_faults.py check | build check; release preflight scan | still works: the rows written before this change | scripts/ci/test_test_faults.py in the build check; the release preflight scan reads the same rows |
| card_check.py -> release_scope.py | release-apk.yml; ios_gate; deploy_gate; release_ready; release_preflight | still works: the What's new names | scripts/ci/test_release_scope.py, test_ios_gate.py, test_deploy_gate.py, test_release_speed.py (release-apk, ios gate, deploy gate, release ready, release preflight) |
| commit row rule (P1) | build check on every branch | still works: paperwork commits | scripts/ci/test_release_scope.py in the build check on every branch |
| red_main_guard.py part A removed | every Claude push | still works: a push to a red main | C:/Users/Aakash Pahuja/.claude/hooks/test_red_main_guard.py (every push by a Claude chat) |
| framework_freeze.py | robot; pre-push | still works: a feature branch with data files | scripts/ci/test_framework_freeze.py (the robot hold and the pre-push call hold()) |
| step_sweep.py | build check; pre-push | still works: main today | scripts/ci/test_step_sweep.py in the build check step, also run by the pre-push |
| plan guard flow section | every plan with app areas | still works: a scripts-only plan | C:/Users/Aakash Pahuja/.claude/hooks/test_openspec_guard.py (a plan with app areas and one without) |
| R947 test comments | r947PhoneOff test; r947Off test | still works: the What's new names | the vitest run of the r947PhoneOff and r947Off test files in the build check |

## Who sees what

| Who | What they see | What they can do |
|---|---|---|
| Members, owners, staff, trainers, HQ | Nothing changes in the apps or messages | Nothing new |
| The owner | Fewer red runs, fewer failing test app links, one framework batch a week | Approve the weekly batch as today |
| A Claude chat | Refusals that name the fix | Fix the plan, the test or the row, then push again |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Test app build refused | The chat | The list of phone tests to try first | Run summary | When the build ends (about 25 minutes) |
| Framework branch held in the freeze | The chat | "frozen until <date>" and the one exception | Push check and robot log | Seconds at the push; up to 30 minutes at the robot |

## Source of truth and refresh

Fault log: docs/qa/test-faults.jsonl on main. Try-out records: branch `tryout-results`. Freeze: docs/qa/
framework-freeze.json on main. Plans: openspec/changes on the checked commit. Checks run at each push, each robot run
(push, every 30 minutes) and each release.

## Android and iPhone

The step sweep reads Android flows (apps/mobile/qa) and iPhone flows (.maestro). The test app gate is Android only
(the test app is Android). Robot reuse covers Android partial items and iPhone items alike.

## Risks / Trade-offs

- [The release check moves to plans] -> task 3.4 replays the real release range v0.85.0..main and lists every row's
  verdict next to today's card verdict; any row that passes now but blocked before goes to Open from build.
- [Reuse skips the strict partial run] -> a flow that leans on an earlier changed flow in its part can slip to main;
  the nightly and the release's whole rounds still run strict. Noted in docs/LANDING.md.
- [The F438 branch gets about 104 sweep hits] -> exceptions (ii) and (iii) clear the known kinds; the F438 chat clears
  the rest when it rebases.
- [Freeze blocks a feature that needs a workflow edit] -> only "Fixes faulty red" lands in the 7 days; the feature
  waits for the weekly batch. Data files are never framework.
- [A chat edits the freeze file on main] -> it is a visible docs push; the weekly review reads its history.

## Migration Plan

Land everything on one land/ branch (the robot runs its phone items). The last task writes the freeze file to main
the same day. Rollback: revert the landing commit range; hooks have .bak-2026-12-<dd> copies; `_retire.py` keeps its
backup folder.
