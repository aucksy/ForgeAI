# Design: lean-enforce

## Context

See proposal.md (Why, lock). Facts the plan rests on, read on origin/main (986dda823 and 2f3fc4f28) and on the gate
branch origin/lab/r1099-12a-gate ee659c82d (20 Dec 2026):

- The try-out gate (scripts/ci/tryout_gate.py, tryout_runs.py, qa_dispatch.py exits 7 to 10, land.py tryout_hold,
  the prepush gate) is on the gate branch only. This build starts only after it is on main (task 1.1).
- qa-tryout.yml, tryout_plan.py, tryout_results.py (store branch `tryout-results`) and tryout_soften.py are on main.
  tryout_plan.py plans from `git merge-base origin/main HEAD`; its `whole_files` = the phone-tool files
  (land.is_phone_tool) and changed shared sub-flows of the branch's own diff.
- A try-out record counts (tryout_results.matches) only when its file ids, a non-empty change key (the patch-id of the
  branch's whole code diff, land.change_key) and the Maestro version are all equal.
- flows_to_check.py `gate()` has 4 parts: journeys (R-1068), `stale_checks` ("these flows check words you
  changed"), `source_pins` ("this test still pins a line you changed") and landing (R-1099). changed_words_guard.py
  (step "Stale-test guards (R-1050)") covers the same old-words family in seconds.
- card_check.py (1,014 lines) feeds ci.yml step "No Gaps card check", release-apk.yml, ios-release.yml,
  ios-beta-review.yml, deploy_gate.py, ios_gate.py, release_ready.py, release_preflight.py, precommit_fast.py, land.py
  (direct-to-main lock) and scripts/release.py (card_fill.py, card_ready.py). scripts/ci/release_scope.py already exists
  (the R-1050 phone release scope; phone_gate.py and fix_me.py import it), so the new file gets another name.
- qa_autostart.py `decide()` has modes full, preflight, none. Since 15 Dec 2026 every run came from the robot with
  live=true, which already skips the pre-flight; the push trigger fired 4 times on 14 Dec only.
- land.py: `change_key()` already leaves out paperwork; `stale_runs()` + `start_phones()` cancel every old-key run;
  `item_result()` reads only runs whose title is exactly the item's title.
- test_faults.py has commands scan, report, check, overdue, weekly, minutes, renumber; no `add`. A row has the keys id,
  date, workflow, signature, runs, verdict, cause, what, fix, lock (and on the gate branch `tests`). The robot
  rewrites `fix` and `lock` after a rebase, `renumber` rewrites ids, and chats write an owed lock later.
- time_lost_guard.py (hook): `run_state()` skips lab/ and red/ runs; `run_missing()` needs (a) a row and the page's TF
  id, (b) a register row, (c) a "Faulty red" line; an INVERSE check ties page TF ids to rows.
- openspec_guard.py (hook): `gate_problems()` checks the register only by `cid in register text` (lines 581-582);
  `gate_reason` lets a code edit through only when one of the chat's open changes passes.
- The gap register (D:/Brain/Dev-Framework/gap-register.md) holds 94 rows after its "## Gaps" heading, in tables split
  by blank lines, with 81 type names. A row has 7 or 8 cells (Gap type = the 4th cell) or 5 or 6 cells (Gap type =
  the 3rd cell). Some Gap type cells join two names with "+".
- All 7 archived plans and 5 open plans have a verify.md.

## Goals / Non-Goals

**Goals:** each approved pick becomes a machine refusal; each new check replaces an old one; the build fits 29 tasks.

**Non-Goals:** no freeze machine for files outside the repo (hooks, playbooks, the brain): rule 9 already needs his
named yes for those. No change to 12b, 12c or 12d. No change to the release's whole phone rounds.

## Decisions

0. **Whole try-out key (part one, proven 20 Dec 2026).** The whole-android record of try-out run 50570535760
   (lab/r1099-12a-gate at ee659c82d) holds file_ids = the blob ids of the 6 phone-tool files that branch changed
   (.github/workflows/qa-device.yml, apps/mobile/qa/run-device-qa.sh, apps/mobile/qa/run-journeys.sh,
   scripts/ci/phone_gate.py, scripts/ci/qa_dispatch.py, scripts/ci/qa_label.py), change_key df74446f24f1 and
   maestro 2.14.0. A rebase onto a main that changed qa_shards.py, prepush_fast.py and flow_fault_lint.py conflicts in
   test_prepush_fast.py (both sides changed it), so the rebased branch gets a new change key and the whole record stops
   counting, though none of the 6 tool files changed. land.py `tryout_hold` reads the same key after the robot's own
   rebase, so a phone-tool branch waits for a new 2.5-hour round after each such main change, and can loop.
   (a) `tryout_results.matches(rec, file_ids, change_key, maestro)`: for a record whose `kind` is "whole-android"
   return `bool(file_ids) and list(rec.get("file_ids") or []) == list(file_ids) and rec.get("maestro") == maestro`;
   every other kind is unchanged. So a whole try-out keeps counting across a rebase that brings in only files the
   branch did not change, and stops counting when main changes one of the branch's own whole-run files (that file's
   blob at head changes). The writer (`whole_records`) is unchanged: it still writes the change key, for information.
   (b) New PURE `tryout_gate.short_ref(ref)`: `ref[len("refs/heads/"):]` when ref starts with "refs/heads/", else
   ref. `topic_of(ref)` applies it first, so "refs/heads/land/r1099-12a-gate" gives "r1099-12a-gate" and the refusal
   says "Push this branch to lab/r1099-12a-gate". qa_dispatch.py `gated(ref)`, `preview_stop(ref, ...)` and
   `gate_stop(ref, ...)` read `tg.short_ref(ref)` first, so "refs/heads/main" is not gated, as "main" is not.
   Note: the owner side of 50570535760 found 1 fault (uat-rel-r728-a-progress.yaml), so that round does not count by
   itself; the tests model the case with both sides clean.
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
   Why a data file: the next hidden control is one entry, not new code (generic, his part b).
3. **Test app gate (part c).** `check(base, head, scope, ref="", root=ROOT, extra_runs=frozenset())`,
   `evaluate(base, head, scope, root=ROOT, extra_runs=frozenset())` and `missing(entries_, records, ids_of,
   change_key, maestro, extra_runs=frozenset())` gain `extra_runs` (callers that leave it out are unchanged). In
   `missing()`, a record whose `str(run_id)` is in extra_runs also counts when its file_ids equal the entry's ids and
   its maestro equals, whatever its change key. New PURE `tried_in(tip)`: the run ids on the tip's lines that match
   `^Preview tried in:\s*([0-9][0-9, ]*)$` (multiline; ids split on commas and spaces). New
   `preview_gate(base, head, tip, root=ROOT)` = `check(base, head, "android:", root=root, extra_runs=tried_in(tip))`
   (scope `android:` with no parts = every new, changed or affected Android test; sides owner and default), with its
   try-out refusals in the new refusal kind "preview-tryout": "No test app link yet: these phone tests read what this
   branch changed and have no clean try-out on this code: <names>. Run a try-out round on lab/<topic> at this code
   first, or name the lab runs that tried them on a line 'Preview tried in: <run id>' in the newest commit." (one line
   with every name, joined by ", "). There is no free-text escape line: a combined preview/ branch has its own change
   key that no lab round used, so it names the lab runs of its parts. New CLI (argparse sub-commands):
   `python3 scripts/ci/tryout_gate.py preview --base <sha> --head <sha>` (the tip = `git log -1 --format=%B <head>`)
   and `python3 scripts/ci/tryout_gate.py check --base <sha> --head <sha> --scope <scope> [--ref <ref>]`. Each prints
   the refusal lines, or the pass line "Pass: every phone test that reads what this branch changed has a clean try-out
   on this code (or no phone test reads it).", and exits with check()'s code. preview.yml runs the preview CLI in a new
   step right after "Self-tests (preview helpers)", so a refusal costs seconds, not the 20-minute app build; the
   Checkout step gets `fetch-depth: 0`; the step fetches `+refs/heads/tryout-results:refs/remotes/origin/tryout-results`
   first. Any non-zero exit fails the step: no build, no link. prepush() uses `preview_gate` for refs/heads/preview/
   (it fails open there, as today). Why a try-out record and not a shared run: shared phone runs on preview/ are
   refused before his Preview yes (12a exit 9).
   **3b (20 Dec 2026, decision B, the testing chat's call under his delegation).** The build no longer waits for the
   try-out. (i) Push check: `preview_push(base, sha, tip)` lists the flows `preview_gate` would refuse; each must be
   changed in base..sha or named on a tip line `^Read and still right:\s*(.+)$` (names split on commas); else
   prepush() refuses for refs/heads/preview/ with "Update these phone tests or name them on a 'Read and still right:
   <names>' line: <names>" (fails open on an error, as today). (ii) CLI `preview --wait-min <m> --every <s>`: reads
   the try-out store (fetch, then check) every <s> seconds until the pass line (exit 0), a red record at this change key
   or from a named run for a listed flow (exit 10, "A phone test that reads what this branch changed failed its try-out:
   <names>. No test app link."), or <m> minutes ("No test app link: the try-out did not finish in 3 hours: <names>",
   exit 10). (iii) preview.yml runs `preview --wait-min 180 --every 300` in the step right BEFORE the step that makes
   the link (the `preview_build.py link` line), not after "Self-tests". The chat starts its lab/ try-out round at the
   same time as the preview/ push. Wait time = the longer of the build and the try-out, not their sum. The preview build job's `timeout-minutes` rises from 45 to 225 (the build plus the 180-minute wait); a
   waiting job is an idle Linux machine, free on this public repo.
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
   startup_failure ("run <id> ended <conclusion>: a fault row needs a red run"), fills `date` (IST date of the first
   run), `workflow` (wf_file), `signature` (failed jobs as in `incidents()`), `runs` (the ids), `run_minutes`
   (run_minutes()), `id` (next_number(rows, taken_rows())), turns each `--test` into `<path>@<12 hex blob at the run's
   head_sha>` (`tests`), runs `row_problems()`, then sets `sig` and appends the line. SIGNED = ("date", "workflow",
   "signature", "runs", "verdict", "cause", "what", "tests", "sweep"); `sig` = the first 12 hex of sha256 of
   `json.dumps({k: row[k] for k in SIGNED if k in row}, sort_keys=True, ensure_ascii=False)`. id, fix, lock and
   run_minutes are not signed, so the robot's fix and lock rewrite, `renumber` and a lock written later keep the sign
   valid; `renumber` also recomputes `sig` for every row it rewrites (it rewrites TF ids inside `what`). `check`
   refuses a row whose number is above HAND_LAST (the highest TF number on main when task 2.1 runs, written as a
   constant) and whose `sig` is missing or wrong: "written by hand: add fault rows with python3
   scripts/ci/test_faults.py add (it fills the run facts and signs the row)". Why a sign and not a lock: chats are
   honest but hurried; the sign makes the tool the easy path and a hand row a visible, refused act.
7. **TRYOUT verdict.** VERDICTS gains "TRYOUT". `add` accepts it only when the first run's branch is not main and every
   `--test` path is in `git diff --name-only $(git merge-base origin/main <head_sha>) <head_sha>`; else "TRYOUT is
   only for a test this branch added or changed". row_problems: a TRYOUT row needs at least one `tests` item.
   time_lost_guard: TRYOUT joins SETTLED. The lost-time page lists TRYOUT rows under "Try-out rounds (counted apart)".
8. **Sweep on flow faults.** `add` refuses a WRONG_TEST row whose `--test` list holds a flow (apps/mobile/qa/*.yaml or
   .maestro/**/*.yaml) without `--sweep`: "a flow fault names its sweep: --sweep <entry> or --sweep 'none:
   <reason>'"; a named sweep must be a `name` in scripts/ci/hidden_controls.json at HEAD. row_problems checks the same
   for rows above HAND_LAST.
9. **Robot reuse.** In `phones_state()`, after `items` are made: for the partial Android items (inputs hold `only`)
   call `tryout_gate.evaluate(mb, head, "android:" + only)` once; for the iPhone items call it once with scope `ios:`.
   When it returns no faulty hit and no missing entry (so every named test is clean on BOTH sides: owner and
   default, or big and small), those items' results become ("pass", None) and `phone_line()` prints `<id> pass by
   try-out (records at key <key>)`; nothing starts for them. Any store or plan error: no reuse (the items run as
   today). Whole items (title without "partial") and journeys never reuse. New PURE helper `reuse_ids(items, hits,
   miss)` returns the item ids that pass, so test_land.py tests it without GitHub.
10. **Whole round kept.** In `phones_state()`, after `results`, for each whole Android item (workflow QA_WF, title
    without "(partial ") whose own result is "missing": prefix = the item's title without its ` [land <key>]` end;
    the candidate = the newest run (by `created_at`) in the branch's QA_WF runs whose `display_title` starts with
    prefix + " [land " and whose LAND_KEY_RE key is not `key`. H0 = the candidate's `head_sha`. `changed` = the sorted
    paths in (`git diff --no-renames --name-only $(git merge-base <main_sha> H0) H0`) united with `paths` (the branch's
    own diff now) whose blob at H0 differs from the blob at head (`git rev-parse <sha>:<path>`; a missing path counts
    as ""): files that only main changed are in neither diff, so they never count. `delta` = {"parts": [], "broad": []}
    when `changed` is empty, else the JSON of `python3 scripts/ci/flows_to_check.py --json --base H0 --head <head>
    --files <changed...>` (files last), run like `phone_plan()` (main's scripts, a temporary worktree of head), in a
    new helper `delta_plan(h0, head, changed)`. New PURE `keep_whole(run, now, delta, changed)` = (the run's status is
    not "completed" or its conclusion is "success") and its `run_started_at` is more than 30 minutes before `now` and
    `delta["broad"]` is empty and `len(delta["parts"]) <= 12` and no path in `changed` is `is_phone_tool`. When it is
    True: the item's result becomes ("pass", run) when the run completed with success, else ("wait", run); the run's
    id is removed from `stale`; and when `delta["parts"]` is not empty an item is added: {"id": item id + "-delta",
    "workflow": QA_WF, "inputs": {"only": ",".join(parts), "api": "34", "profile": <the whole item's profile>, "key":
    key}, "title": "Device QA (partial <only>, api 34, profile <profile>) [land <key>]"}, read with `item_result` like
    every item. Robot log line: `<branch>: kept run <id> (<title>): it started <n> min ago; the new push adds only
    <parts joined by ", ", or "no part">`. On the next robot run the same rule finds the same candidate, so a kept run
    that ended green counts as "pass". A clean rebase keeps the key, so the run's title matches the item and counts as
    before.
11. **Pre-flight removed.** `decide()` returns full or none; the none reason for flow changes is "phone-test changes
    ran on the land branch before landing (R-1067)". qa-autostart.yml loses the `apps/mobile/qa/**` push path and the
    two pre-flight steps.
12. **Cards retired (Y3): the plan check.** `git mv scripts/ci/card_check.py scripts/ci/plan_check.py` and `git mv
    scripts/ci/test_card_check.py scripts/ci/test_plan_check.py`. In plan_check.py:
    - Keep, unchanged: APP_PATH, WHATS_NEW_FILE, RELEASE_COMMIT_CAP, PLATFORMS, `_vkey`, `whats_new_entries`,
      `whats_new_named`, `ship_prefixes`, `git_reader`, `git_paths`, `head_version`, `release_commits`, `git_commits`,
      `last_release_tag_before_head`, `last_deploy_tag`, `proof_shape_gaps`, `_proofs`, PROOF_AT, OFF_TEXT, `_bare`,
      `_same`, and every private helper (a name that starts with `_`) and regex constant that a kept or added name
      calls or reads.
    - Change: in `whats_new_entries`, `pending |= {f"R-{x}" for x in WN_ID.findall(text)}` becomes
      `pending |= row_ids(text, r_floor=0)`; the `whats_new_problems` text becomes "What's new <line>: no row id (// R-<n>
      or // F<n>) in a comment just above it, so the release cannot tell which plan it announces";
      `switch_proof_gaps(plan, read_file, touched, platform="android")` takes a plan dict: its first lines become
      `sp = plan.get("switch") or []` and `if not sp: return ["no 'Switch off:' line"]` (the `dark` test and
      `card.get("switch_proof")` go; the rest stays, since `switch` holds the same proof dicts).
    - Delete every other top-level name (among them R_ID, WN_ID, RULE_START_SHA, load_cards, merge_cards, ref_texts,
      card_problems, commits_needing_cards, release_code_ids, release_problems, release_scope, decide_dark,
      files_by_card, release_notes, disown_notes, the claim, iPhone, feel, lane and gate names, and main), then add:
    - `ROW_ID = re.compile(r"\b(?:R-(\d{3,4})|F(\d{3,4}))(?![0-9])")` and `row_ids(text, r_floor=630) -> set[str]`:
      for each `ROW_ID.finditer(text)` match, "R-<n>" when group 1 is set and `int(n) >= r_floor`, "F<n>" when group 2
      is set. The 630 floor applies to commit subjects; Rows lines and What's new comments pass `r_floor=0`.
    - `CARD_ERA_END = "<yyyy-mm-dd>"` and `CARD_ERA_PASSED = frozenset({...})`, both written by task 3.4.
    - `commit_dates(shas, root=".") -> {sha: "yyyy-mm-dd"}`: one `git log --no-walk --format="%H %as" <shas>` call
      (author dates: a rebase keeps them).
    - `load_changes(root=".", ref=None) -> dict | None`: {change id: {"rows": set, "created": "yyyy-mm-dd", "verify":
      path or None, "switch": [dicts], "dir": path}} for every openspec/changes/<id>/proposal.md and
      openspec/changes/archive/<yyyy-mm-dd>-<id>/proposal.md (archived id = the folder name without its date and dash).
      rows = `row_ids(value, r_floor=0)` plus the `TF-\d+` ids of every line matching
      `^(?:- )?(?:Tracker rows|Rows):\s*(.+)$`. created = the `created:` value in the folder's .openspec.yaml, else the
      archive folder's date, else "0000-00-00". verify = the folder's verify.md path when it exists. switch = one dict
      `{"platform": p, "at": "<path>:<line>", "off": "<NAME> = false"}` per line matching
      `^- Switch off: (android|ios|web) (\S+:\d+) (\w+ = false)$`. With `ref`: the same files read through
      `git ls-tree -r --name-only <ref> -- openspec/changes` and `git show <ref>:<path>`; None when git fails.
    - `rows_index(changes) -> {row: [change ids]}`.
    - `verify_gaps(text) -> list[str]`: ["verify.md has a NOT BUILT, FAIL or PENDING row"] when a line that starts with
      "|" matches `\b(NOT BUILT|FAIL|PENDING)\b`; ["verify.md has no PASS row"] when no such line matches `\bPASS\b`;
      else [].
    - `proven_by(change, sha, root=".") -> str | None`: None unless `change["verify"]` exists with no verify_gaps;
      then V = `git log -1 --format=%H -- <verify path>`; V when `git merge-base --is-ancestor <sha> <V>` exits 0 (the
      verify record is newer than the commit), else None. A git error raises RuntimeError("cannot tell whether
      <change id>/verify.md is newer than commit <sha9>: the release check needs full history").
    - `commits_needing_changes(commits, changes, fault_ids, root=".") -> list[str]` (P1). For each (sha, msg, files)
      with a file that matches APP_PATH and does not end in .md: subject = the first line; ids = row_ids(subject). No
      id: pass when every such file is a test (a path holding "/test/" or "/__tests__/", ending in .test.ts, .test.tsx
      or .test.js, or under apps/mobile/qa/ or .maestro/) and the subject names a TF id in fault_ids; else "commit
      <sha9> '<subject>': an app commit names no row: put a row id (R-<n> or F<n>) that a plan lists in the subject".
      Ids but none in rows_index(changes): "commit <sha9> '<subject>': <ids> is on no plan's 'Rows:' line: list the row
      on its plan's Rows line".
    - `release_problems(changes, commits, named, read_file, platform, prefixes, root=".") -> (problems, notes)` (P2,
      P3). Code commits = commits with a file under `prefixes` that does not end in .md (prefixes None = APP_PATH).
      For each code commit C (author date d) and each row X in row_ids(C's subject), C passes when (a) a plan in
      rows_index[X] whose `created` is on or before d gives proven_by(plan, C) = V (note "Proven: <X> by
      <plan>/verify.md at <V9>"); or (b) X counts as switched off (below); or (c) X is in CARD_ERA_PASSED and d is
      before CARD_ERA_END (note "Card era: <X> passed the card check on <CARD_ERA_END>"). Otherwise the problem is
      "<X>: code is in this release but no plan lists it on a 'Rows:' line" when rows_index has no X, else "<X>: code
      in commit <sha9> is in this release but no plan that lists it has a verify.md newer than that commit". For each X
      in `named` (this version's What's new ids) with no code commit: pass when a plan in rows_index[X] has a verify.md
      with no verify_gaps; else the same two lines. Switched off: X counts as switched off when a plan in rows_index[X]
      has a `switch` line for this platform, `switch_proof_gaps(plan, read_file, sorted(files of X's code commits),
      platform)` is empty and X is not in `named` (note "Switched off: <X> (switch proven off at the release
      commit)"); X in `named` whose plan has such a line: problem "<X>: switched off, but this version's What's new
      announces it". Commits None: the problem "the release commits could not be read: the plan check cannot judge
      this release".
    - `files_by_row(commits) -> {row: set(files)}` (rows from row_ids(subject)).
    - `main(argv=None) -> int`: flags `--base`, `--head` (default HEAD), `--release`, `--since`, `--deploy`,
      `--platform` (choices PLATFORMS, default android), `--changes-ref`, `--summary`. changes = load_changes(".",
      <changes-ref>) when --changes-ref is given and `git merge-base --is-ancestor <head> <changes-ref>` exits 0, else
      load_changes("."). fault_ids = the TF ids in `git show <head>:docs/qa/test-faults.jsonl` (empty when it is
      missing). With --base: problems += commits_needing_changes(git_commits(base, head), changes, fault_ids). With
      --release: base, deploy tag, prefixes and commits exactly as the old main did, then problems +=
      commits_needing_changes(the commits whose author date is on or after CARD_ERA_END, ...), whats_new_problems(the
      unnamed lines) (not for --deploy) and release_problems(...)[0]; notes += its notes. Output: the first line "Plan
      check: <n> plan(s), <m> problem(s).", then "- <problem>" lines, then "Note: <note>" lines; --summary appends
      "### Plan check" plus the lines; exit 1 with a problem, else 0.
    Callers (`import plan_check as cc`; call sites keep `cc.`):
    - deploy_gate.py line 120: `cc.main(["--release", "--head", head, "--deploy", name, "--changes-ref",
      "origin/main"])`; its other `cc.` names are kept names.
    - ios_gate.py: delete `real_iphone_open` and the cards block of main(); the flag `--cards-ref` becomes
      `--changes-ref`; main() runs `rc = cc.main(["--release", "--head", a.head, "--platform", "ios"] + <"--since"
      and "--changes-ref" when given>)` with its output captured in `buf` as today, then `report(rc,
      buf.getvalue().splitlines(), [])`. In report() the head lines become "iPhone release check: REFUSED (a plan in
      this release is not proven)" and "iPhone release check: every plan in this release is proven", and "- (no open
      real-iPhone item on the release cards)" becomes "- (the plans' verify.md rows hold the iPhone proof)". Nothing
      replaces real_iphone: every plan's verify.md covers its iPhone scenarios (openspec/config.yaml asks each plan for
      both phones).
    - release_ready.py: CARD_LINE becomes `^(R-\d{3,4}|F\d{3,4})\b`; `blocking()` sorts with
      `key=lambda c: (c[0], int(re.sub(r"\D", "", c)))`; the headline says "row"/"rows" for "card"/"cards" and "app
      commit(s) name no row"; `judge(ref)` uses `cc.load_changes(".", ref)` (None: "cannot read the plans at <ref>"),
      fault_ids as in main(), `cc.commits_needing_changes([c for c in commits if <author date> >= cc.CARD_ERA_END],
      changes, fault_ids)` and `cc.release_problems(changes, commits, set(), cc.git_reader(ref), "android",
      cc.ship_prefixes("app", cc.git_reader(ref), cc.git_paths(ref)))[0]`; `ready_point(commits, changes, read_file,
      prefixes, fault_ids)` makes the same two calls for each part. RULE_START_SHA goes.
    - release_preflight.py line 224 runs `plan_check.py --release`; its result key is "plan check (plan_check.py
      --release)". precommit_fast.py drops its card step. land.py drops the `touched_cards` block of the direct-to-main
      lock. scripts/release.py drops the card_fill and card_ready calls (scripts/ci/card_fill.py,
      scripts/ci/card_ready.py and their tests are deleted). scripts/audit/fix_queue.py drops its docs/changes read.
    - .github/workflows/release-apk.yml lines 98 and 101: `test_plan_check.py`, then `python3 scripts/ci/plan_check.py
      --release --head HEAD --changes-ref origin/main --platform android --summary "$GITHUB_STEP_SUMMARY"`;
      ios-release.yml line 64 and ios-beta-review.yml line 55: `--changes-ref origin/main`. The checkout of these three
      workflows uses `fetch-depth: 0` (proven_by reads history).
    - .github/workflows/ci.yml: the step "No Gaps card check" becomes "Every app commit names a row that a plan
      lists": it runs test_plan_check.py, test_ios_gate.py and test_deploy_gate.py, then `python3
      scripts/ci/plan_check.py --base "$base" --head "${{ github.sha }}" --summary "$GITHUB_STEP_SUMMARY"`. In every
      READS line of ci.yml, card_check.py becomes plan_check.py and test_card_check.py becomes test_plan_check.py; the
      step's READS also names openspec/changes/.
    The card files under docs/changes stay as history; docs/changes/README.md gets the line "Retired 20 Dec 2026: cards
    are history. Plans in openspec/changes carry the release protections (lean-enforce)."
13. **Six families (Y4).** Tokens and meanings: OLD-TEST (a change altered the app or a shared step and an old test
    was not updated with it), NEW-TEST (a new or changed test, check or change reached a shared run before it was
    tried alone or on the laptop), FLOW-STEP (a phone flow step looked off screen, at a hidden control or at the
    wrong moment), CHECKER (a check, lint, guard, label, review or verify gave a wrong answer or none), CLOUD (cloud
    machines, capacity, limits or the cost of one red), PAPERWORK (a plan, list, log, number or board was wrong or
    missing). The migration reads every table row after the "## Gaps" heading, past blank lines. The Gap type cell is
    the 4th cell of a row with 7 or more cells, else the 3rd cell. It becomes `<TOKEN> (was <old cell>)`: the family
    of the cell's first type name by the map below (a "+" cell takes the family of its first name). A name that is not
    in the map: OLD-* gives OLD-TEST, NEW-* NEW-TEST, FLOW-* FLOW-STEP, CHECKER-* CHECKER, CLOUD-* CLOUD, any other
    name PAPERWORK; the script prints "fallback: <name> -> <TOKEN> (line <n>)" for each. The hooks count a register
    row only when its line matches `\|\s*(OLD-TEST|NEW-TEST|FLOW-STEP|CHECKER|CLOUD|PAPERWORK)\s*(\(|\|)` (so an
    old-style "CHECKER-WRONG" cell does not count).
14. **Lost-time page (Y5) and freeze (Y6, Y1).** `scripts/ci/time_lost_page.py --write|--check` renders the page
    from the log: fixed header, "## Summary by cause" (rows WRONG_TEST, CHECKER, UNKNOWN: count and minutes per
    cause), "## Every faulty-test case" (one table row per such row: id, verdict, cause, what, run minutes),
    "## Try-out rounds (counted apart)" (TRYOUT rows), and a line pointing to the frozen history file. Today's hand
    text moves word for word to docs/TIME-LOST/faulty-test-history-to-2026-12-20.md.
    `scripts/ci/framework_freeze.py`:
    - `is_framework(path)`: a .py or .sh file under scripts/ci/, scripts/githooks/ or scripts/audit/, or a .yml or
      .yaml file under .github/workflows/. Files under apps/mobile/qa/ are not framework: feature plans add their UAT
      parts to run-device-qa.sh.
    - `hold(branch, paths, tip, today, freeze, added_rows, main_subjects)` -> the hold line or None. None when
      `freeze` is None, when no path is framework, or when land.is_release_branch(branch). None when the tip says
      `Fixes faulty red: TF-<n>` and TF-<n> is in `added_rows` (the rows that the branch's own diff of
      docs/qa/test-faults.jsonl adds: the JSON of each "+" line of `git diff <merge-base> <tip> --
      docs/qa/test-faults.jsonl`) with verdict WRONG_TEST or CHECKER. None when the tip has a line matching
      `^Freeze exempt: "[^"]+(?: [^"]+){3,}" \(\d{4}-\d{2}-\d{2}\)$` (his quoted yes for a framework bug with no red run;
      the robot log prints the line; the weekly review reads them with `git log --grep "^Freeze exempt:"`).
      In the freeze (0 <= (today - freeze_from).days < days): "held: framework changes are frozen until <freeze_from +
      days>: only 'Fixes faulty red: TF-<n>' (a WRONG_TEST or CHECKER row this branch adds) or a 'Freeze exempt:' line
      with his quoted yes lands now". After the freeze, with (y, w, _) = today.isocalendar() and ww = w as 2 digits:
      a branch that is not `land/framework-<y>-w<ww>`: "held: framework changes land once a week on
      land/framework-<y>-w<ww>: move this change there"; a tip whose first line does not start with "Weekly framework
      batch <y>-W<ww>": "held: the weekly batch's newest commit subject starts with 'Weekly framework batch
      <y>-W<ww>'"; a `main_subjects` line (the subjects of `git log <main_sha> --since=8.days --format=%s`) that starts
      with "Weekly framework batch <y>-W<ww>": "held: this week's framework batch already landed; the next one is
      land/framework-<next y>-w<next ww>". Else None. 28 Dec 2026 is ISO week 2026-W53.
    - freeze = docs/qa/framework-freeze.json read from MAIN (`git show <main_sha>:docs/qa/framework-freeze.json`);
      absent = no rule. land.py `state()` calls hold() next to the try-out hold; prepush_fast calls it for land/ refs
      (fails open). CLI for proofs: `framework_freeze.py --check --branch <b> --paths <p> [<p>...] [--tip <text>]
      --today <yyyy-mm-dd> [--freeze-file <path>]` prints the hold line (exit 1) or "no hold" (exit 0); the CLI passes
      empty added_rows and main_subjects.

### Gap type map (81 names; 94 rows on 20 Dec 2026)

| Family | Old type names |
|---|---|
| OLD-TEST (8) | FIX-ONE-STEP-PER-RUN, OLD-PATH-KEPT, TEST-NOT-UPDATED-WITH-CODE, STALE-PUSH-CHECKS, IN-VIEW-ASSUMED-ON-A-SCREEN-ANOTHER-CHANGE-GREW, PLAN-CHANGE-OLD-CHECKS-NOT-LISTED, FLOW-NOT-RERUN-AFTER-OWN-SCREEN-CHANGE, REWRITE-DROPS-SIDE-EFFECT |
| NEW-TEST (13) | TEST-NOT-RUN-BEFORE-LANDING, QUICK-CHECK-FOUND-LATE, TEST-READS-THE-REAL-DATE, TEST-COPIES-CODE, TRYOUT-ONE-TEST-KIND, AUTO-RETRY-OF-NEW-TEST, NEW-CHECKER-BLOCKS-FIRST, PART-NOT-REGISTERED, NEW-TEST-NOT-RUN-ALONE, FIXTURE-SHAPE-INVENTED, LINT-NOT-RUN-BEFORE-PUSH, DB-TEST-NOT-RUN-BEFORE-PUSH, TEST-COMPARES-TO-MAIN-BREAKS-ON-LANDING |
| FLOW-STEP (10) | FLAKY-TEST-NO-SECOND-TRY, FLAKE-IS-TEST-BUILD-RACE, STATE-BLIND-READ, PHONE-PATH-UNGUARDED, HIDDEN-FIXED-PAUSE, WAIT-NEVER-RECHECKED, TAP-TARGET-MOSTLY-HIDDEN, NEW-STEP-MOVES-NEXT-STEP-START, STAND-IN-STATE-DIFFERS, TEST-DATA-REUSED |
| CHECKER (33) | CHECKER-WRONG, TRIP-FAKED, CONTROL-UNTESTED, SWITCH-OFF-IN-TESTED-BUILD, CHECKER-READS-NOTHING, WORDS-RULE-NOT-SCANNED, LIVE-FILE-NEVER-READ, ALIAS-READ-AS-NAME, MEASURE-NARROWER-THAN-GOAL, CHECK-SKIPPED-FOREVER, LINT-ADVICE-WRONG, PREVIEW-GATE-ONLY-AT-LANDING, CLOUD-LABEL-HIDES-TEST-FAULT, LOG-CHECK-ANY-MENTION, UNREAD-AS-EMPTY, GUARD-READS-MENTION-AS-ACTION, OUTSIDE-SETUP-NOT-CHECKED, VERIFY-BY-READING, CLAIM-WITHOUT-RUN, NUMBER-NOT-READ, BOARD-NOT-COMPARED, READS-LIST-INCOMPLETE, FAIL-SOFTENED-AS-NOTE, CHECKER-READS-WRONG-COPY, FAMILY-GREP-ON-OWN-BRANCH-ONLY, HIDDEN-RED, LAB-CI-NOT-READ, MISSING-VALUE-EQUALS-ZERO, PUSH-CHECK-ASSUMES-INSTALL, REPORT-NOT-PULLED, RESET-HIDES-FAULT, RULE-NOT-ENFORCED, SCOPE-MISSES-TEST-TOOLS |
| CLOUD (3) | ONE-RED-COSTS-A-WHOLE-RUN, CAPACITY-NOT-COUNTED, LIMIT-NOT-MEASURED |
| PAPERWORK (14) | PLAN-STATE-MISSING, HANDOFF-UNTIMED, LATE-DATA-IGNORED, SHARED-NUMBER-PER-BRANCH, LOG-ROWS-CONFLICT, NEIGHBOUR-NAMED-NO-CHECK, BOARD-DROPS-EXISTING-PART, BOARD-NOT-FROM-REAL-SCREEN, SECTION-MAP-MISSING, ASKED-WHAT-PLAN-SETTLED, NEW-VARIANT-DROPS-FEATURE, LIST-SKIPPED-CHANGED-FLOWS, LOCK-NOT-RECORDED, OTHER-SIDE-NOT-LIVE |

### Rows lines to add (task 3.3)

Add `Rows: <ids>` as a Gate bullet to each proposal (archived ones too): flaky-fence-honest-results R-1066;
phones-before-landing R-1067; faster-check R-1068; release-gate-per-test R-1069; fix-list-records R-1070;
preview-phone-builds R-1071, F408; store-truth-api R-1074; wait-guard R-1073; fixlist-per-kind R-1075;
plans-are-paperwork R-1076; robot-starts-after-phones R-1077; tf129-popup-cover R-1089, TF-129; machine-wait R-1090;
landing-train R-1091; new-flow-preflight R-1099; onboarding-signup-fixes R-1081 plus its "Tracker rows:" line;
desk-adds-missing-member R-1082 plus its "Tracker rows:" line; pick-exercises-by-body-part R-1088, F438;
first-workout-to-routine R-1088, F438; ask-member-for-photo F454; gym-links-open-the-app F396, R-1085;
iphone-gym-alerts F444; receipt-shows-plan F455; start-as-new-member F395; keep-system-map-current: no row (its
commits named none of these). A change created after 20 Dec 2026 without a Rows line: Open from build. A later edit
that adds a row to an old plan does not prove new code: the release needs that plan's verify.md to be newer than the
code commit (decision 12, proven_by).

### Words chats read (before -> after)

- Flows step pass line: "Pass: no journey, flow, spec or unit test checks what this push changed without being
  updated or named." -> decision 4 text.
- Build check step "No Gaps card check" -> "Every app commit names a row that a plan lists".
- Release check first line "No Gaps card check: <n> card(s) ..." -> "Plan check: <n> plan(s), <m> problem(s)."
- Try-out refusal from a full ref: "Push this branch to lab/heads/land/<name>" -> "Push this branch to lab/<name>".
- Robot: new lines of decisions 9, 10 and 14 (freeze texts in the spec).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| tryout_results.matches() whole-android | robot hold; dispatcher; pre-push; try-out lane writer | still works: a flow record needs its change key | scripts/ci/test_tryout_results.py (the try-out lane writer's records) and test_tryout_gate.py (the robot hold, the dispatcher and the pre-push call check()) |
| tryout_gate.short_ref() and topic_of() | dispatcher; pre-push | still works: main is not gated | scripts/ci/test_dispatch_gates.py (the dispatcher's gated() on main) and test_tryout_gate.py (the pre-push refusal topic) |
| flows_to_check.py gate() trimmed | build check; pre-push; robot plan | still works: the landing screen moves | scripts/ci/test_flows_gate.py landing tests, run by the build check, the pre-push (MUST_RUN) and the robot plan (--json) |
| changed-words guard (unchanged) | build check; pre-push | still works: old words in a unit test | scripts/ci/test_changed_words_guard.py in the build check step, also run by the pre-push |
| try-out gate scope for preview/ | pre-push; preview.yml | still works: the combined test app branch | scripts/ci/test_tryout_gate.py preview tests (the pre-push and the preview.yml step call the same function) |
| tryout_gate.missing() code kinds | robot hold; dispatcher; pre-push | still works: a new phone flow | scripts/ci/test_tryout_gate.py (the robot hold, the dispatcher and the pre-push call check()) |
| land.py phones_state, stale_runs | every land/ branch; nightly | still works: runs started by hand or by the nightly | scripts/ci/test_land.py (every land/ branch item, the nightly run names) |
| qa_autostart.py decide() | robot after landing | still works: a version bump | scripts/ci/test_qa_autostart.py (the robot's start after landing, live true) |
| test_faults.py check | build check; release preflight scan; robot rebase | still works: the rows written before this change | scripts/ci/test_test_faults.py in the build check (the robot rebase rewrite and renumber tests); the release preflight scan reads the same rows |
| card_check.py -> plan_check.py | release-apk.yml; ios_gate; deploy_gate; release_ready; release_preflight | still works: the What's new names | scripts/ci/test_plan_check.py, test_ios_gate.py, test_deploy_gate.py, test_release_speed.py (release-apk, ios gate, deploy gate, release ready, release preflight) |
| commit row rule (P1) | build check on every branch | still works: paperwork commits | scripts/ci/test_plan_check.py in the build check on every branch |
| red_main_guard.py part A removed | every Claude push | still works: a push to a red main | C:/Users/Aakash Pahuja/.claude/hooks/test_red_main_guard.py (every push by a Claude chat) |
| framework_freeze.py | robot; pre-push | still works: a feature branch that registers a new UAT part | scripts/ci/test_framework_freeze.py (the robot hold and the pre-push call hold()) |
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
| Test app build refused | The chat | The list of phone tests to try first | Run summary | Seconds after the build starts (the step runs before the app build) |
| Framework branch held in the freeze | The chat | "frozen until <date>" and the two exceptions | Push check and robot log | Seconds at the push; up to 30 minutes at the robot |
| A phone-tool branch rebased onto a newer main | The chat and the robot | Nothing new: the whole try-out still counts | Robot log | At the next robot run |

## Source of truth and refresh

Fault log: docs/qa/test-faults.jsonl on main. Try-out records: branch `tryout-results`. Freeze: docs/qa/
framework-freeze.json on main. Plans: openspec/changes on the checked commit (the release reads origin/main's plans
with --changes-ref). Checks run at each push, each robot run (push, every 30 minutes) and each release.

## Android and iPhone

The step sweep reads Android flows (apps/mobile/qa) and iPhone flows (.maestro). The test app gate is Android only
(the test app is Android). Robot reuse covers Android partial items and iPhone items alike. The plan check judges the
Android release (release-apk.yml) and the iPhone release (ios_gate.py, --platform ios) with the same plans.

## Risks / Trade-offs

- [The release check moves to plans] -> task 3.4 replays the real release range in both directions and writes the
  card-era constant from the old check's own verdict, so no card-era row is judged by a plan it never had.
- [A whole try-out ignores the change key] -> its file ids are still the blobs of the branch's own whole-run files;
  the app code of the branch is still covered by the flow records (which keep the change key) and by the robot's
  phone runs before landing.
- [Reuse skips the strict partial run] -> a flow that leans on an earlier changed flow in its part can slip to main;
  the nightly and the release's whole rounds still run strict. Noted in docs/LANDING.md.
- [The F438 branch gets about 104 sweep hits] -> exceptions (ii) and (iii) clear the known kinds; the F438 chat clears
  the rest when it rebases.
- [Freeze blocks a feature that needs a workflow edit] -> only the two exceptions land in the 7 days; the feature
  waits for the weekly batch. UAT parts in run-device-qa.sh and data files are never framework.
- [A chat edits the freeze file on main] -> it is a visible docs push; the weekly review reads its history.

## Migration Plan

Land everything on one land/ branch (the robot runs its phone items). Right after the landing: write the freeze file
to main, rewrite the gap register, then edit the hooks and retire the card rule note (section 8 of tasks.md), so no
hook refuses work before the code it needs is on main. Rollback: revert the landing commit range; hooks have
.bak-<date> copies; the register has its .bak copy; `_retire.py` keeps its backup folder.
