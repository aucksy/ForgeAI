# Design: plans are paperwork (R-1076)

## Context

One question, "is this file paperwork?", is answered in five places, and none of them names `openspec/`:

| Place | Today | Who asks it |
|---|---|---|
| `scripts/ci/ci_scope.py` PAPER_DIRS = ("docs/", "notes/") | plans are code | the build check's scope (light or full), the landing robot (paperwork drift), the laptop's landing lock (`land.py direct-check` via `is_direct_paper`), the pre-push check (`prepush_fast.paper_only`) |
| `scripts/ci/phone_gate.py` PAPERWORK_DIRS | plans and notes/ are code | the release check: may a phone run on an older commit count for the release commit? Also qa_dispatch (may a new whole run cancel a running one?) |
| `scripts/ci/phone_gate.py` is_build_paperwork_path | only docs/ and 3 notes files | the release check: may a build check on an older commit count? |
| `scripts/ci/release_scope.py` classify / NOT_SHIPPED_DIRS | `.md` plans skip, `openspec/config.yaml`, `.openspec.yaml` and any plan path matching the whole-run list's `*/wear/*` ask for a whole run | the release scope (which phone parts a release needs) |
| `scripts/ci/land.py` state(): `green = paper and verdict(ci_runs(main_sha)) == "pass"` | main's TIP must have its own green build check | the landing robot, on paperwork drift |

The fifth row is the same family seen from the other side: the fix-me list is pushed with the workflow key
(GITHUB_TOKEN), which starts no build check, so main's tip has "none" and the robot rebases and re-tests every green
waiting branch. Change 7b makes fix-me run after every robot phone run, so these pushes become frequent; this change
fixes it first. (store-truth.yml pushes `docs/release/store-truth.json` the same way, but the store-claims check on
every push reads that file, so it is NOT looked past.)

Checked 17 Dec 2026 on origin/main 89f52bfc3 and again on 21702262f: `git grep -l openspec origin/main -- scripts
.github apps packages deploy supabase tools package.json` lists only scripts/ci/land.py, test_land.py and
test_flows_gate.py: comments, docstrings and land.py's change-key filter (which already leaves openspec/ out). The
ci_scope guard skips `scripts/**/*.py` (the cheap CI part runs those on every push). No test, build or deploy step
reads a plan.

What a plan push costs today, and what this change saves (critic B1, checked in land.py and ci_scope.py): a robot
"rebase and land at once" starts a full ci.yml run on main for the landed commit, and a plain "rebase" starts one on
the branch. So machine time per landed change is about the same either way; the gain is that the change lands as soon
as main is green, instead of after a new check of its own plus the robot's timer. A paperwork push's light check can
borrow only a full run on the same branch; today only push runs count, and robot landings start no push run, so the
first plan push after a landing ran the full check. This change lets it borrow the robot's own check of the landed
commit too (a workflow_dispatch run on main).

## Goals / Non-Goals

Goals: a plan push to main is paperwork everywhere; paperwork on main never re-tests a green waiting branch; a
second waiting branch never lands untested; the guard catches a future plan reader and a future unsorted top-level
folder, and a test catches a paperwork folder that one of the release lists forgets. Non-goals: anything in 7b (robot
wake-up after robot-started runs, fix-me after robot runs); any change to code drift, phone runs or the change key;
making the robot's check of a landed paperwork-drift commit a light one (a follow-up, see Risks).

## Decisions

D1. `openspec/` joins `ci_scope.PAPER_DIRS`. Everything that calls `ci_scope.is_paper` follows: `classify`/`kind`
(build-check scope), `land.state` (paperwork drift), `land.is_direct_paper` (landing lock), `land.change_key` (already
excludes it), `prepush_fast.paper_only`. A path that only looks like it (`openspecs/`, `apps/openspec/`) stays code:
the test is `startswith("openspec/")`.

D2. The guard searches for the plan folder. New `GREP` constant (`docs|openspec|qa/|[A-Z][A-Za-z0-9_-]*\.md`) used by
`guard()`; `refs_in_line` counts `PLAN_LIT` (a written-out `openspec/...` path, with `./` and `../` prefixes) and
`BARE_PLAN` (the bare name in quotes: a walk or a join, even `join(ROOT, 'openspec', name)`) as reads. Whole-line
comments are not reads (the existing `strip_comment`); for plans, a note at the end of a line is not a read either
(`PLAN_NOTE`: ` # ...`, ` // ...`, and `/* ... */` after a space or `{`), because house style cites plans there
(critic B7). A glob such as `'openspec/**/*.md'` is not a note (no space or `{` before its `/*`). A test title that
cites a plan still counts: the guard fails loud and also prints the hint "cite its card number (R-...) instead", so
nobody lists a plan in READ_BY_CODE just to quiet it. The docs rules are unchanged.

D3. Every top-level folder is sorted. New `CODE_DIRS` (the 12 code folders of 17 Dec: `.claude-plugin/`, `.github/`,
`.maestro/`, `apps/`, `branding/`, `deploy/`, `marketing/`, `packages/`, `plugins/`, `scripts/`, `supabase/`,
`tools/`) and pure `unsorted_dirs(tracked)`. `guard()` prints one `::error::` per unsorted folder and fails. CODE_DIRS
changes no sorting: every path not in PAPER_DIRS was already code. The guard runs in ci.yml's check job (step
"Build-check scope guard (R-887)") and so in the laptop's pre-push check, before any cloud run. Run it from the repo
root: `git ls-tree` and `git grep` list paths relative to the folder they run in.

D4. Release check and release scope: `openspec/` and `notes/` join `phone_gate.PAPERWORK_DIRS` and
`phone_gate.is_build_paperwork_path`; `openspec/` joins `release_scope.NOT_SHIPPED_DIRS`; `release_scope.classify`
sorts `NOTES_AND_PLANS` ("docs/", "notes/", "openspec/") to "skip" BEFORE the whole-run list, whose `*/wear/*`
(fnmatch: `*` crosses folders) matched `openspec/specs/wear/spec.md` and any docs path with a `wear` folder (critic
B9). The watch code (`apps/mobile/android/wear/...`) still needs the whole run. MAX_WALK (25) is unchanged. A test
(`test_phone_gate.PlansArePaperwork.test_every_paperwork_folder_is_paperwork_in_every_list`) fails when any
`ci_scope.PAPER_DIRS` folder is not paperwork in all three release-side places: this is the stage fix for the other
lists (critic B8). `notes/` has no files today; it is added so the lists agree.

D5. Main's check, looking past fix-me list saves. New `land.main_check(main_sha)`: walk main's first-parent line from
the tip; a commit's ci.yml verdict "pass" = 'pass', "wait" = 'wait'; "none" or "cancelled" = look at the commit below
only when this commit changes only `docs/qa/fix-me.json` (`WALK_PAST`, `walk_past`, `fix_list_parent`, with
`git diff --no-renames`); any other verdict or commit = 'no'; at most MAX_PAPER_WALK = 25 commits (phone_gate's
MAX_WALK). The allow-list is one file on purpose (critic B3): fix-me.yml writes it with fix_me.py's own save, and
the only CI reader is test_fix_me's "the committed list is valid", which checks that same save. Computed once per
main sha per robot run (`_MAIN_CHECK`, `if main_sha not in`). `state()` uses it only when the drift is paperwork.
`decide()` is NOT changed.

D6. Waiting for main, after the phone verdict. New pure `land.hold_for_main(action, main_state)`: "rebase" becomes
"wait" when main's check is still going. It runs after `gate_phones`, so a branch with red phones still shows
"phones_red" and still reaches the 24 h stuck list (critic C3). A red or unknown main is still "rebase"
(test_cloud_checks_guard_main.py test_4 keeps passing). New behaviour, not R-929's old rule: before, this case
rebased and re-tested the branch.

D7. The robot wakes when main passes (critic B2). land.yml's job `if:` also accepts a `workflow_run` of the workflow
named "CI" on head branch `main` with conclusion `success`, so a branch that waits for main's check lands right after
it, not at the next timer run (15 to 30 minutes later). Human pushes to main raise that event; the robot's own
dispatched check on main does not (GITHUB_TOKEN): change 7b's tell-robot job covers that case. Cost: one short robot
run per passed CI run on main; the land concurrency group keeps one running and one waiting run, and change 3's API
budget parking still applies.

D8. A second branch in the same run (critic A1, an old bug this change would make common). `sweep()` keeps
`start_main`; each branch's action goes through pure `land.after_move(action, start_main, main_sha)`: once this run
has moved main, "rebase_land" becomes "rebase" (rebase, push the branch, start ci.yml on it), so two changes never
reach main untested together. "land" needs nothing: its push to main is a plain fast-forward, which GitHub refuses when
main moved, and the robot already says "main moved while landing; it is rebased on the next run".

D9. A file moved from code into the notes is code (critic C2): `state()`'s drift diff and `fix_list_parent` use
`git diff --no-renames`, so a move lists the old (code) name too. Before, `apps/x.ts -> docs/x.ts` looked like
paperwork drift.

D10. The light check may borrow the robot's check (critic B1). `ci_scope.decide` lists ci.yml runs of the branch
without `&event=push` and skips runs whose event is not `push` or `workflow_dispatch` (a pull-request run tests a
merge commit). A workflow_dispatch run of ci.yml is always a full run (ci.yml has no dispatch inputs; `decide`
returns "full" for every event but push), and the compare from its commit must still be paperwork only. So the next
plan push after a "rebase and land at once" borrows the robot's check of the landed commit.

D11. Robot self-test (critic C8). land.yml's "Robot self-test (seconds)" also runs `test_ci_scope.py` (no network, no
git, under a second), where the robot's paperwork tests live (PaperDriftLands). ci.yml already runs test_ci_scope.py
and test_land.py; it is not edited (change 3 rewrites those lines).

D12. Words: `land.py`'s docstring and landing-lock help name plans; `phone_gate.py`'s docstring and `ci_ancestor`'s
docstring name `notes/` and `openspec/`; `docs/LANDING.md`'s paperwork line names `openspec/** (plans, R-1076)`.
ci.yml's header comment ("only docs/**, top-level *.md, notes/**") is left as it is: change 3 rewrites that header,
and the comment points to ci_scope.py for the list. Change 3's builder or the next ci.yml change updates it.

D13. The time-lost log: the 5 runs are already a row (17 Dec night section). The section's "Fix:" item (2) gets
" Planned as OpenSpec change plans-are-paperwork (card R-1076, 17 Dec)." No new row.

D14. Order and neighbours: builds now, in parallel with change 3 (faster-check, land/faster-check, building). Change 3
does not touch ci_scope.py, phone_gate.py, release_scope.py or test_phone_gate.py. In land.py, change 3 edits lines
446-542 (api and helpers) and the sweep at lines 669, 681, 683, 686, 696 and 728-732 of main; this change edits the
docstring (11-13), after gate_phones (~386), after dispatch() (558), state() (577-590) and the sweep at 671 and 691,
each at least 2 unchanged lines away from a change-3 edit (critic B4: the main_check block moved from before
`def ci_runs`, where change 3 inserts code, to after `def dispatch`). In land.yml change 3 edits only the timer lines
(17 and 19); this change edits the job `if:` and the self-test. Every anchor is byte-identical on main 21702262f and on
change 3's branch 08864fba3, and a three-way merge (`git merge-file`) of this change's land.py, land.yml and
LANDING.md with change 3's copies gives 0 conflicts (17 Dec; the merged land.py parses). Whichever lands second is
rebased by the robot; a conflict would stop it and say so. Change
4 (release-gate-per-test) does not touch the lines of D4.

## Impact map

Made with `git grep` for ci_scope / is_paper / PAPER_DIRS / PAPERWORK_DIRS / only_paperwork / NOT_SHIPPED /
is_build_paperwork_path / classify in scripts and .github, the system map (features.json row F-server-602 names ci.yml
and land.yml; no row names the scripts), openspec/specs (system-map-upkeep only) and the 17 Dec time-lost rows.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| ci_scope.PAPER_DIRS / is_paper | ci.yml scope job (light or full) | still works: docs, cards and top-level notes; still works: docs that code reads stay code | test_ci_scope.py Classify (existing), PlansArePaperwork; CI run on the land branch |
| ci_scope.decide (borrow dispatch runs) | ci.yml scope job on every push | still works: the first plan push after a fast-forward landing; A pull-request run is never borrowed | test_ci_scope.py Decide (existing), PlansArePaperwork; task 3.3 |
| ci_scope.is_paper via land.is_direct_paper | the laptop landing lock (red_main_guard.py -> land.py direct-check) | A plan's .openspec.yaml goes straight to main; still works: code is refused | task 3.2 direct-check proof; test_cloud_checks_guard_main.py test_3 (existing) |
| ci_scope.is_paper via prepush_fast.paper_only | the pre-push check (change 3's pre-push self-test only tries docs/ paths: no change needed) | A plan's .openspec.yaml goes straight to main (paperwork) | test_prepush_fast.py (existing, CI) |
| ci_scope.is_paper via land.change_key | phone runs keyed per change | still works: the change key | test_land.py (existing, CI) |
| ci_scope guard (GREP, refs_in_line, PLAN_NOTE, unsorted_dirs) | ci.yml check job, pre-push check | still works: the guard on today's main; A test that starts to read a plan is caught; A note at the end of a code line is not a read; A new top-level folder must be sorted | test_ci_scope.py PlansArePaperwork; task 3.1 live guard proof; CI step "Build-check scope guard (R-887)" |
| land.state / main_check / hold_for_main / after_move / --no-renames | every robot run, every waiting land/ branch | A plan push no longer re-tests waiting branches; ... while main's tip check is still running; Two branches wait at one plan push; A fix-me list save with no build check of its own; still works: a store-claims save is tested again; still works: a red main is tested again; still works: a code commit below a paperwork tip; Red phones still show; A file moved from code into the notes is code | test_ci_scope.py PaperDriftLands; test_cloud_checks_guard_main.py test_4; test_land.py (existing); task 3.3 robot log |
| land.yml job `if:` and self-test | every robot start | A plan push while main's tip check is still running (the wake-up) | test_flows_gate.py test_land_yml_starts_on_pushes_and_phone_runs (existing); task 3.3 run list |
| phone_gate PAPERWORK_DIRS, is_build_paperwork_path | the release check (release.py, release-apk.yml gate); qa_dispatch.py cancel_refusal (pg.only_paperwork) | A plan saved after the last phone run; A plan with app code still needs the runs; A plan push never cancels a running whole phone run; still works: what ships is never paperwork | test_phone_gate.py PlansArePaperwork, TestSourcesArePaperwork (existing); test_nightly.py and test_release_speed.py (existing, CI; they test qa_dispatch) |
| release_scope classify, NOT_SHIPPED_DIRS, NOTES_AND_PLANS | the release scope (phone parts a release needs), fix_me.py area lookups, qa_dispatch scope | The planning rules file needs no whole run; A plan about the watch asks for no whole run | test_phone_gate.py PlansArePaperwork; test_fix_me.py ReleaseScope (existing, imports release_scope) |
| docs/LANDING.md, land.py, phone_gate.py words | chats reading how to land | none: words only | task 1.5 greps |

## Who sees what

| Role | What they see | What they can do |
|---|---|---|
| Owner | Nothing on screen. Changes land sooner after plan pushes; the time-lost log stops growing for this cause. | Nothing new. |
| Claude chats | A plan push's build check on main says "light" when main's last full check is on the code below; a robot report says "LANDED ... main had moved only by paperwork" instead of "rebased ... CI started"; a "wait (CI pass ...)" line while main's check finishes; with two waiting branches, the second says "rebased ... CI started on it" after the first lands. | Push plans straight to main, including `.openspec.yaml`. |
| Members, gym owners, staff, trainers, HQ | Nothing. | Nothing new. |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A chat pushes a plan to main | The robot | Its next run lands green waiting branches at once, or waits for main's check | land.yml starts when main's CI passes (workflow_run), or at its timer | Seconds after main's check passes (a light check: 1 to 2 minutes; a full one: 8 to 10 after change 3) |
| fix-me.yml saves the fix-me list on main | The robot | It looks past that save to the check below it | It reads main at every run | At the next robot run |
| A chat or robot adds a code reader of a plan | The chat that pushes it | `::error:: openspec/... is read by [...]` and the hint line | The pre-push check, then CI's guard step | Before the push leaves the laptop |
| A chat adds a new top-level folder | That chat | `::error:: <folder>/ is a top-level folder in neither PAPER_DIRS nor CODE_DIRS` | Same | Same |

## Source of truth and refresh

The lists live in ci_scope.py, phone_gate.py and release_scope.py; the robot reads main fresh at every run; the
build check reads the push's compare. Nothing is kept across runs (`_MAIN_CHECK` lives for one robot run).

## Android and iPhone

No difference: no app code changes.

## Risks / Trade-offs

- A future test that reads a plan would skip on a plan push. Closed by D2 (the guard fails the day it is added).
- main_check could call GitHub up to 25 times for a long tail of fix-me saves. In practice 1 to 3 calls, once per main
  sha per robot run.
- The robot now starts after every passed CI run on main (D7): more short robot runs. They read the same branches the
  timer run reads; change 3's API budget parking applies.
- Machine time per landed change is not lower (see Context). Follow-up, not in this change: let the robot's check of
  a commit it landed on paperwork drift be a light one that borrows the branch's own green run (same code).

## Migration Plan

None. Rollback: revert the landed commit.

## Open Questions

None.

## Appendix A: the two scripts (save each one, byte for byte, into one scratchpad folder)

Tried on origin/main 21702262f on 17 Dec 2026 (first on 89f52bfc3, before the plan review): with only c7a_tests.py
applied, test_ci_scope.py ends "FAILED (failures=5, errors=11)" and test_phone_gate.PlansArePaperwork "FAILED
(failures=4)"; with both applied, test_ci_scope.py runs 37 tests OK; test_phone_gate.py, test_land.py, test_fix_me.py,
test_cloud_checks_guard_main.py, test_flows_gate.py (43 tests, about 2 minutes), test_qa_shards.py,
test_release_cmd.py and test_whole_run_flows.py are OK; land.yml parses; and `python scripts/ci/ci_scope.py --guard`
(from the repo root) prints "52 named paths read, 0 not covered" and "0 top-level folders in neither list (R-1076)".
sha256 of the saved files (LF line ends): c7a_edit.py 91c7af27702d26d9243fb7668bd8ce6e1c31759d0bc40d94d5f93fbfcb17e320, c7a_tests.py a4eaa3bd53e6c94f3c84499f1b45d1d92f7ff013cc742cd5a6da3d75354cd266.

### c7a_edit.py

```python
#!/usr/bin/env python3
"""R-1076 plans-are-paperwork: the code edits of tasks 1.1 to 1.6, as exact text replacements.

Run from the repo root:  python <this file>
Each edit must find its old text exactly once, or the script stops with an AssertionError naming it and writes
nothing for that file. Line ends are kept (CRLF on a Windows checkout, LF in the cloud).
"""
import os
import sys

EDITS = {
    "scripts/ci/ci_scope.py": [
        (
            "  paper  only paperwork changed: docs/** , a *.md file at the top of the repo, notes/** , and none of them is a\n"
            "         file that a heavy step reads (READ_BY_CODE).\n",
            "  paper  only paperwork changed: docs/** , openspec/** (plans, R-1076), a *.md file at the top of the repo,\n"
            "         notes/** , and none of them is a file that a heavy step reads (READ_BY_CODE).\n",
        ),
        (
            "  --guard   reads the whole tree: every docs/ path, apps/mobile/qa/ path and top-level *.md name that code a heavy\n"
            "            step runs writes out (not in a comment) must be in READ_BY_CODE / QA_READ_BY_CODE. A new reader that is\n"
            "            not listed fails here (the T-14 risk: \"the help library check reads notes; it failed rightly 29 times\").\n",
            "  --guard   reads the whole tree: every docs/ path, openspec/ path (R-1076), apps/mobile/qa/ path and top-level\n"
            "            *.md name that code a heavy step runs writes out (not in a comment) must be in READ_BY_CODE /\n"
            "            QA_READ_BY_CODE. A new reader that is not listed fails here (the T-14 risk: \"the help library check\n"
            "            reads notes; it failed rightly 29 times\"). R-1076: every top-level folder of the repo must be in\n"
            "            PAPER_DIRS or CODE_DIRS, so a new folder is sorted the day it is added.\n",
        ),
        (
            'PAPER_DIRS = ("docs/", "notes/")\n',
            "# R-1076 (openspec/changes/plans-are-paperwork): openspec/ holds plans (OpenSpec changes and rules). No test, build\n"
            "# or deploy step reads them (the guard proves it), so a plan push never re-tests the waiting land/ branches.\n"
            "# scripts/ci/phone_gate.py (PAPERWORK_DIRS, is_build_paperwork_path) and scripts/ci/release_scope.py\n"
            "# (NOTES_AND_PLANS) must call every folder here paperwork too: test_phone_gate.PlansArePaperwork checks it.\n"
            'PAPER_DIRS = ("docs/", "notes/", "openspec/")\n'
            "# R-1076: every other top-level folder is code (any doubt is code). The guard fails on a top-level folder that is in\n"
            "# neither list (gap type NEW-FOLDER-UNSORTED).\n"
            'CODE_DIRS = (".claude-plugin/", ".github/", ".maestro/", "apps/", "branding/", "deploy/", "marketing/", "packages/",\n'
            '             "plugins/", "scripts/", "supabase/", "tools/")\n',
        ),
        (
            'ROOT_MD = re.compile(r"(?<![\\w./-])([A-Z][\\w-]*\\.md)\\b")\n',
            'ROOT_MD = re.compile(r"(?<![\\w./-])([A-Z][\\w-]*\\.md)\\b")\n'
            "# R-1076: a plan file written out (openspec/changes/x/tasks.md), or the plan folder's bare name in quotes (a walk or a\n"
            "# join over it): either one reads plans. A note at the end of a line (' # ...', ' // ...', '{/* ... */}') is not\n"
            "# a read: house style cites plans there.\n"
            'PLAN_LIT = re.compile(r"(?<![\\w.-])(?:\\.\\./|\\./)*(openspec/[\\w./*-]*)")\n'
            'BARE_PLAN = re.compile(r"""([\'"])openspec\\1""")\n'
            'PLAN_NOTE = re.compile(r"\\s(?:#|//)\\s.*$|(?:^|[\\s{])/\\*.*?\\*/")\n'
            "# What --guard asks git grep for (a line must hold one of these to be read at all).\n"
            'GREP = r"docs|openspec|qa/|[A-Z][A-Za-z0-9_-]*\\.md"\n',
        ),
        (
            '    if BARE_DOCS.search(code):  # the whole docs folder by name (a walk over it): every docs file is read\n'
            '        out.add("docs/")\n',
            '    if BARE_DOCS.search(code):  # the whole docs folder by name (a walk over it): every docs file is read\n'
            '        out.add("docs/")\n'
            "    plan_code = PLAN_NOTE.sub(\"\", code)  # R-1076\n"
            "    for m in PLAN_LIT.finditer(plan_code):\n"
            '        out.add(m.group(1).split("*")[0].rstrip("."))\n'
            "    if BARE_PLAN.search(plan_code):  # the plan folder by name: every plan file is read\n"
            '        out.add("openspec/")\n',
        ),
        (
            "def guard(rev=\"HEAD\"):\n"
            "    out = subprocess.run([\"git\", \"grep\", \"-I\", \"-n\", \"-E\", r\"docs|qa/|[A-Z][A-Za-z0-9_-]*\\.md\", rev, \"--\", *SCAN_PATHS],\n",
            "def unsorted_dirs(tracked):\n"
            "    \"\"\"PURE. R-1076: the top-level folders of the repo (from every tracked path) that are in neither PAPER_DIRS nor\n"
            "    CODE_DIRS, sorted.\"\"\"\n"
            "    tops = {p.split(\"/\", 1)[0] + \"/\" for p in tracked if \"/\" in p}\n"
            "    return sorted(t for t in tops if t not in PAPER_DIRS and t not in CODE_DIRS)\n"
            "\n"
            "\n"
            "def guard(rev=\"HEAD\"):\n"
            "    out = subprocess.run([\"git\", \"grep\", \"-I\", \"-n\", \"-E\", GREP, rev, \"--\", *SCAN_PATHS],\n",
        ),
        (
            "    print(f\"ci_scope guard: {len(found)} named paths read, {len(bad)} not covered\")\n"
            "    return 1 if bad else 0\n",
            "    print(f\"ci_scope guard: {len(found)} named paths read, {len(bad)} not covered\")\n"
            "    if any(r.startswith(\"openspec/\") for r in bad):\n"
            "        print(\"::error::R-1076: a line above names a plan (openspec/). If it only cites the plan (a test title, a \"\n"
            "              \"message), cite its card number (R-...) instead. List a plan in READ_BY_CODE only when code truly \"\n"
            "              \"reads it: then every push that changes it runs the full check.\")\n"
            "    loose = unsorted_dirs(tracked)\n"
            "    for d in loose:\n"
            "        print(f\"::error::{d} is a top-level folder in neither PAPER_DIRS nor CODE_DIRS in scripts/ci/ci_scope.py. Add \"\n"
            "              f\"it to CODE_DIRS (any doubt is code), or to PAPER_DIRS only when no test, build or deploy step reads it.\")\n"
            "    print(f\"ci_scope guard: {len(loose)} top-level folders in neither list (R-1076)\")\n"
            "    return 1 if bad or loose else 0\n",
        ),
        (
            "    runs = fetch(f\"/actions/workflows/{CI_WORKFLOW}/runs?branch={urllib.parse.quote(branch, safe='')}&event=push&per_page=50\").get(\"workflow_runs\", [])\n"
            "    for r in sorted(runs, key=lambda r: r.get(\"id\", 0), reverse=True):\n"
            "        if r.get(\"id\", 0) >= int(run_id or 0) or r.get(\"head_sha\") == sha:\n"
            "            continue  # this run, a later push, or another run of this commit\n",
            "    # R-1076: a full run started by hand or by the landing robot (workflow_dispatch: the robot's check of a commit it\n"
            "    # landed on main) counts like a push run; a pull request run tests a merge commit, never this branch's code.\n"
            "    runs = fetch(f\"/actions/workflows/{CI_WORKFLOW}/runs?branch={urllib.parse.quote(branch, safe='')}&per_page=50\").get(\"workflow_runs\", [])\n"
            "    for r in sorted(runs, key=lambda r: r.get(\"id\", 0), reverse=True):\n"
            "        if r.get(\"id\", 0) >= int(run_id or 0) or r.get(\"head_sha\") == sha:\n"
            "            continue  # this run, a later push, or another run of this commit\n"
            "        if r.get(\"event\", \"push\") not in (\"push\", \"workflow_dispatch\"):\n"
            "            continue\n",
        ),
    ],
    "scripts/ci/phone_gate.py": [
        (
            'PAPERWORK_DIRS = ("docs/", "apps/mobile/test/", "scripts/ci/", "apps/dashboard/e2e-live/", "apps/hq/", "deploy/hq/")\n',
            "# R-1076 (openspec/changes/plans-are-paperwork): plans (openspec/) and notes (notes/) are never built into anything\n"
            "# either; every ci_scope.PAPER_DIRS folder is here (test_phone_gate.PlansArePaperwork).\n"
            'PAPERWORK_DIRS = ("docs/", "notes/", "openspec/", "apps/mobile/test/", "scripts/ci/", "apps/dashboard/e2e-live/",\n'
            '                  "apps/hq/", "deploy/hq/")\n',
        ),
        (
            '    """R-898: what the build check (ci.yml) never needs to see again: notes and cards only."""\n'
            '    return name in PAPERWORK_FILES or name.startswith("docs/")\n',
            '    """R-898: what the build check (ci.yml) never needs to see again: notes, cards and (R-1076) plans."""\n'
            '    return name in PAPERWORK_FILES or name.startswith(("docs/", "notes/", "openspec/"))\n',
        ),
        (
            "       - PROGRESS.md, CONTEXT.md, anything under docs/\n",
            "       - PROGRESS.md, CONTEXT.md, anything under docs/, notes/ or openspec/ (plans, R-1076)\n",
        ),
        (
            "everything after it is build paperwork (docs/, PROGRESS.md, CONTEXT.md, the app.json version line); else None.\n",
            "everything after it is build paperwork (docs/, notes/, openspec/, PROGRESS.md, CONTEXT.md, the app.json version\n"
            "    line); else None.\n",
        ),
    ],
    "scripts/ci/release_scope.py": [
        (
            '                    "apps/dashboard/test/", "apps/hq/", "deploy/hq/", ".github/", "marketing/", "branding/", "tools/")\n',
            '                    "apps/dashboard/test/", "apps/hq/", "deploy/hq/", ".github/", "marketing/", "branding/", "tools/",\n'
            '                    "openspec/")  # R-1076: plans are never shipped\n'
            "# R-1076: notes and plans are sorted before the whole-run list, whose \"*/wear/*\" also matches a note or a plan about\n"
            "# the watch. Every ci_scope.PAPER_DIRS folder is here (test_phone_gate.PlansArePaperwork).\n"
            'NOTES_AND_PLANS = ("docs/", "notes/", "openspec/")\n',
        ),
        (
            "    if _match(path, cfg[\"whole_run\"]):\n"
            "        return \"whole\", f\"{path} is shared or native code (the whole-run list)\"\n",
            "    if path.startswith(NOTES_AND_PLANS):\n"
            "        return \"skip\", \"not shipped (notes or plans)\"\n"
            "    if _match(path, cfg[\"whole_run\"]):\n"
            "        return \"whole\", f\"{path} is shared or native code (the whole-run list)\"\n",
        ),
    ],
    "scripts/ci/land.py": [
        (
            "  green, main moved on by paperwork    -> rebase, land at once, then ci.yml is started on main for the landed commit\n"
            "    only (ci_scope.is_paper) and main's  (the R-887 rule: paperwork is never read by a test)\n"
            "    tip is green\n",
            "  green, main moved on by paperwork    -> rebase, land at once, then ci.yml is started on main for the landed commit\n"
            "    only (ci_scope.is_paper: notes,      (the R-887 rule: paperwork is never read by a test). R-1076: a fix-me list\n"
            "    plans) and main's tip is green       save with no check of its own counts as the commit below it; while main's\n"
            "                                         check runs the robot waits (land.yml starts again when it passes); once\n"
            "                                         this run has moved main, a later branch is rebased and tested instead\n",
        ),
        (
            "    if phones == \"wait\" and action in (\"land\", \"rebase_land\"):\n"
            "        return \"phones_wait\"\n"
            "    return action\n",
            "    if phones == \"wait\" and action in (\"land\", \"rebase_land\"):\n"
            "        return \"phones_wait\"\n"
            "    return action\n"
            "\n"
            "\n"
            "def hold_for_main(action, main_state):\n"
            "    \"\"\"PURE. R-1076: main moved only by paperwork and main's build check is still going ('wait'): wait for it (land.yml\n"
            "    starts again when it passes) instead of testing the branch again. Runs after gate_phones, so red phones still\n"
            "    show as phones_red.\"\"\"\n"
            "    return \"wait\" if action == \"rebase\" and main_state == \"wait\" else action\n"
            "\n"
            "\n"
            "def after_move(action, start_main, main_now):\n"
            "    \"\"\"PURE. R-1076 (critic A1): every action was worked out against main as it was when this robot run started.\n"
            "    Once this run has moved main (it landed a branch), a later \"rebase and land at once\" would put two changes on\n"
            "    main that were never tested together: it becomes a plain rebase, so the branch is tested with the new main.\"\"\"\n"
            "    return \"rebase\" if action == \"rebase_land\" and main_now != start_main else action\n",
        ),
        (
            "def dispatch(workflow, ref, inputs=None):\n"
            "    api(f\"/repos/{REPO}/actions/workflows/{workflow}/dispatches\", {\"ref\": ref, \"inputs\": inputs or {}})\n",
            "def dispatch(workflow, ref, inputs=None):\n"
            "    api(f\"/repos/{REPO}/actions/workflows/{workflow}/dispatches\", {\"ref\": ref, \"inputs\": inputs or {}})\n"
            "\n"
            "\n"
            "# R-1076 (plans-are-paperwork): a commit with no build check of its own that the robot may look past to the commit\n"
            "# below it. Only the fix-me list: fix-me.yml writes it with scripts/ci/fix_me.py and pushes it with the workflow key,\n"
            "# which starts no check. Not docs/release/store-truth.json: the store-claims check on every push reads it.\n"
            "WALK_PAST = (\"docs/qa/fix-me.json\",)\n"
            "MAX_PAPER_WALK = 25\n"
            "_MAIN_CHECK = {}\n"
            "\n"
            "\n"
            "def walk_past(files):\n"
            "    \"\"\"PURE. R-1076: True when a commit's files are all ones the robot may look past (WALK_PAST).\"\"\"\n"
            "    return bool(files) and all(f in WALK_PAST for f in files)\n"
            "\n"
            "\n"
            "def fix_list_parent(sha):\n"
            "    \"\"\"R-1076. The first parent of `sha` when that commit only saves the fix-me list, else None.\"\"\"\n"
            "    parent = git(\"rev-parse\", \"-q\", \"--verify\", f\"{sha}^\", check=False)\n"
            "    if not parent:\n"
            "        return None\n"
            "    files = git(\"diff\", \"--no-renames\", \"--name-only\", parent, sha, check=False).split()\n"
            "    return parent if walk_past(files) else None\n"
            "\n"
            "\n"
            "def main_check(main_sha, runs_of=None, parent_of=None):\n"
            "    \"\"\"R-1076. 'pass' | 'wait' | 'no': the build check of main's tip. A tip with no check (or only cancelled ones)\n"
            "    that only saves the fix-me list is as green as the commit below it. The walk stops at a verdict, at any other\n"
            "    commit with no verdict ('no') or after MAX_PAPER_WALK commits ('no').\"\"\"\n"
            "    runs_of = runs_of or ci_runs\n"
            "    parent_of = parent_of or fix_list_parent\n"
            "    sha = main_sha\n"
            "    for _ in range(MAX_PAPER_WALK):\n"
            "        v = verdict(runs_of(sha))\n"
            "        if v in (\"pass\", \"wait\"):\n"
            "            return v\n"
            "        if v not in (\"none\", \"cancelled\"):\n"
            "            return \"no\"\n"
            "        sha = parent_of(sha)\n"
            "        if not sha:\n"
            "            return \"no\"\n"
            "    return \"no\"\n",
        ),
        (
            "    paper, green = False, False\n",
            "    paper, green, mc = False, False, None\n",
        ),
        (
            "        moved = git(\"diff\", \"--name-only\", mb, main_sha, check=False).split() if mb else []\n",
            "        # R-1076: --no-renames, so a file moved from code into docs/ shows its old (code) name too\n"
            "        moved = git(\"diff\", \"--no-renames\", \"--name-only\", mb, main_sha, check=False).split() if mb else []\n",
        ),
        (
            "        green = paper and verdict(ci_runs(main_sha)) == \"pass\"\n",
            "        if paper:  # R-1076: main's check, looking below a fix-me list save that has no check of its own\n"
            "            if main_sha not in _MAIN_CHECK:\n"
            "                _MAIN_CHECK[main_sha] = main_check(main_sha)\n"
            "            mc = _MAIN_CHECK[main_sha]\n"
            "            green = mc == \"pass\"\n",
        ),
        (
            "        action = gate_phones(action, phones[\"verdict\"])\n"
            "    red_run = next((r for r in runs if r.get(\"conclusion\") in RED), None)\n",
            "        action = gate_phones(action, phones[\"verdict\"])\n"
            "    action = hold_for_main(action, mc)  # R-1076\n"
            "    red_run = next((r for r in runs if r.get(\"conclusion\") in RED), None)\n",
        ),
        (
            "    main_sha = git(\"rev-parse\", \"refs/remotes/origin/main\")\n"
            "    paused = git_ok(\"cat-file\", \"-e\", f\"{main_sha}:{PAUSE_FILE}\")\n",
            "    main_sha = git(\"rev-parse\", \"refs/remotes/origin/main\")\n"
            "    start_main = main_sha  # R-1076: after_move() compares with it\n"
            "    paused = git_ok(\"cat-file\", \"-e\", f\"{main_sha}:{PAUSE_FILE}\")\n",
        ),
        (
            "        a, b = st[\"action\"], st[\"branch\"]\n",
            "        a, b = after_move(st[\"action\"], start_main, main_sha), st[\"branch\"]\n",
        ),
        (
            '"status land/<short-topic>\\nPaperwork may still go direct: docs/**, *.md, cards, the "\n',
            '"status land/<short-topic>\\nPaperwork may still go direct: docs/**, openspec/** (plans), *.md, cards, the "\n',
        ),
    ],
    ".github/workflows/land.yml": [
        (
            "  land:\n"
            "    if: >-\n"
            "      github.event_name != 'workflow_run' ||\n"
            "      (startsWith(github.event.workflow_run.head_branch, 'land/') &&\n"
            "       github.event.workflow_run.head_repository.full_name == github.repository)\n",
            "  land:\n"
            "    # R-1076: also when main's own build check passes, so a branch that waits for it (main moved only by paperwork)\n"
            "    # lands at once instead of at the next timer run.\n"
            "    if: >-\n"
            "      github.event_name != 'workflow_run' ||\n"
            "      ((startsWith(github.event.workflow_run.head_branch, 'land/') ||\n"
            "        (github.event.workflow_run.head_branch == 'main' && github.event.workflow_run.name == 'CI' &&\n"
            "         github.event.workflow_run.conclusion == 'success')) &&\n"
            "       github.event.workflow_run.head_repository.full_name == github.repository)\n",
        ),
        (
            "          python3 -m unittest discover -s scripts/ci -p 'test_land.py'\n",
            "          python3 -m unittest discover -s scripts/ci -p 'test_land.py'\n"
            "          python3 -m unittest discover -s scripts/ci -p 'test_ci_scope.py'  # R-1076: the paperwork rules it uses\n",
        ),
    ],
    "docs/LANDING.md": [
        (
            "**Paperwork** may still go straight to main: `docs/**` (not the docs code reads), `*.md`, cards in `docs/changes/`",
            "**Paperwork** may still go straight to main: `docs/**` (not the docs code reads), `openspec/**` (plans, R-1076), `*.md`, cards in `docs/changes/`",
        ),
    ],
}


def apply(path, edits):
    raw = open(path, "rb").read().decode("utf-8")
    crlf = "\r\n" in raw
    text = raw.replace("\r\n", "\n")
    for old, new in edits:
        n = text.count(old)
        assert n == 1, f"{path}: expected the old text once, found it {n} times:\n{old[:200]}"
        text = text.replace(old, new)
    if crlf:
        text = text.replace("\n", "\r\n")
    open(path, "wb").write(text.encode("utf-8"))
    print(f"edited {path} ({len(edits)} edit(s))")


def main():
    if not os.path.isfile("scripts/ci/ci_scope.py"):
        sys.exit("run this from the repo root")
    for path, edits in EDITS.items():
        apply(path, edits)


if __name__ == "__main__":
    main()
```

### c7a_tests.py

```python
#!/usr/bin/env python3
"""R-1076 plans-are-paperwork: adds the new tests of tasks 2.1 and 2.2 (run from the repo root, after c7a_edit.py).

Each insert must find its anchor exactly once, or the script stops with an AssertionError and writes nothing for that
file. Line ends are kept.
"""
import os
import sys

CI_SCOPE_TESTS = '''

class PlansArePaperwork(unittest.TestCase):
    """R-1076 (openspec/changes/plans-are-paperwork): plans are paperwork, and the guard watches the plan folder."""

    def test_a_plan_push_is_paper(self):
        for n in ("openspec/changes/plans-are-paperwork/proposal.md", "openspec/changes/x/.openspec.yaml",
                  "openspec/config.yaml", "openspec/specs/test-trust/spec.md"):
            self.assertEqual(cs.kind(n), "paper", n)
        self.assertEqual(cs.classify(files("openspec/changes/x/tasks.md", "docs/changes/R-1076.json", "PROGRESS.md"))[0],
                         "paper")

    def test_a_plan_with_code_is_full(self):
        self.assertEqual(cs.classify(files("openspec/changes/x/tasks.md", "scripts/ci/ci_scope.py"))[0], "full")
        self.assertEqual(cs.classify([{"filename": "openspec/x.ts", "status": "renamed",
                                       "previous_filename": "apps/mobile/src/x.ts"}])[0], "full")

    def test_a_look_alike_folder_is_not_a_plan(self):
        for n in ("openspecs/a.md", "apps/openspec/a.ts", "apps/mobile/src/openspec.ts"):
            self.assertEqual(cs.kind(n), "full", n)

    def test_the_guard_asks_git_for_the_plan_folder(self):
        self.assertTrue(re.search(cs.GREP, "const p = join(ROOT, 'openspec', 'changes')"))
        self.assertTrue(re.search(cs.GREP, "readFileSync('openspec/config.yaml')"))

    def test_a_code_line_that_reads_a_plan_is_a_read(self):
        self.assertIn("openspec/changes/x/tasks.md", cs.refs_in_line(
            "apps/dashboard/test/a.test.ts", "const t = readFileSync(resolve(ROOT, 'openspec/changes/x/tasks.md'), 'utf8');"))
        self.assertIn("openspec/", cs.refs_in_line("apps/mobile/test/b.test.ts", "walk(join(ROOT, 'openspec'))"))
        self.assertIn("openspec/", cs.refs_in_line("deploy/panel/x.mjs", 'join(ROOT, "openspec", "specs", name)'))
        self.assertIn("openspec/config.yaml", cs.refs_in_line("tools/x.sh", "cat ../../openspec/config.yaml"))

    def test_a_comment_that_names_a_plan_is_not_a_read(self):
        self.assertEqual(cs.refs_in_line("apps/x.ts", "// see openspec/changes/plans-are-paperwork"), set())
        self.assertEqual(cs.refs_in_line("apps/x.ts", " * R-1076 (openspec/changes/x) explains why"), set())
        self.assertEqual(cs.refs_in_line("tools/x.sh", "# openspec/changes/x/tasks.md"), set())
        # critic B7: a note at the end of a code line cites a plan; it is not a read
        self.assertEqual(cs.refs_in_line(".github/workflows/x.yml", "  timeout-minutes: 5  # R-1 (openspec/changes/x)"), set())
        self.assertEqual(cs.refs_in_line("apps/x.ts", "const a = 1; // see openspec/changes/x/tasks.md"), set())
        self.assertEqual(cs.refs_in_line("apps/x.tsx", "  {/* R-1: openspec/changes/x */}"), set())
        self.assertEqual(cs.refs_in_line("tools/x.py", "x = 'openspec'  # a"), {"openspec/"})  # the read is before the note
        self.assertEqual(cs.refs_in_line("tools/x.sh", "cat openspec/config.yaml # print the rules"), {"openspec/config.yaml"})
        self.assertIn("openspec/", cs.refs_in_line("apps/x.test.ts", "glob.sync('openspec/**/*.md')"))  # a glob is no note

    def test_a_plan_read_by_code_and_not_listed_fails_the_guard(self):
        tracked = ["openspec/changes/x/tasks.md", "openspec/config.yaml", "apps/x.ts"]
        self.assertEqual(cs.uncovered({"openspec/changes/x/tasks.md", "openspec/"}, tracked),
                         {"openspec/changes/x/tasks.md", "openspec/"})
        self.assertEqual(cs.uncovered({"openspec/changes/gone.md"}, tracked), set())  # no such file: no read

    def test_every_top_level_folder_is_sorted(self):
        tracked = [".github/workflows/ci.yml", "apps/mobile/src/a.ts", "docs/a.md", "openspec/config.yaml",
                   "README.md", ".gitattributes"]
        self.assertEqual(cs.unsorted_dirs(tracked), [])
        self.assertEqual(cs.unsorted_dirs(tracked + ["newfolder/a.py", "newfolder/b/c.py"]), ["newfolder/"])
        self.assertTrue(set(cs.PAPER_DIRS).isdisjoint(cs.CODE_DIRS))

    def test_the_top_level_folders_of_17_dec_are_sorted(self):
        # git ls-tree -d --name-only origin/main on 17 Dec 2026 (89f52bfc3)
        tops = (".claude-plugin", ".github", ".maestro", "apps", "branding", "deploy", "docs", "marketing", "openspec",
                "packages", "plugins", "scripts", "supabase", "tools")
        self.assertEqual(cs.unsorted_dirs([t + "/x" for t in tops]), [])

    def test_a_plan_push_after_a_robot_landing_borrows_the_robots_check(self):
        # critic B1: the robot's own full check of a landed commit (workflow_dispatch on main) is borrowed like a push run
        plan = {"status": "ahead", "files": files("openspec/changes/x/tasks.md")}
        f = Fake({"/compare/before...sha": plan, "/compare/landed...sha": plan,
                  "/actions/workflows/ci.yml/runs": {"workflow_runs": [
                      {"id": 210, "head_sha": "merge", "event": "pull_request"},
                      {"id": 200, "head_sha": "landed", "event": "workflow_dispatch"}]},
                  "/actions/runs/200/jobs": {"jobs": [job("check")]}})
        level, why, target = cs.decide("push", "before", "sha", "main", "250", fetch=f, sleep=lambda s: None)
        self.assertEqual((level, target), ("light", "200"), why)
        self.assertFalse(any("event=push" in p for p in f.asked))
        self.assertFalse(any(p.startswith("/actions/runs/210") for p in f.asked))  # a pull request run is never read

    def test_a_pull_request_run_is_never_borrowed(self):
        plan = {"status": "ahead", "files": files("openspec/changes/x/tasks.md")}
        f = Fake({"/compare/before...sha": plan, "/compare/merge...sha": plan,
                  "/actions/workflows/ci.yml/runs": {"workflow_runs": [{"id": 200, "head_sha": "merge", "event": "pull_request"}]},
                  "/actions/runs/200/jobs": {"jobs": [job("check")]}})
        self.assertEqual(cs.decide("push", "before", "sha", "main", "250", fetch=f, sleep=lambda s: None)[0], "full")


class PaperDriftLands(unittest.TestCase):
    """R-1076: main moved only by paperwork (plans, notes, the fix-me list) never makes a green waiting branch test again.
    A fix-me list save with no build check of its own (a GITHUB_TOKEN push) is as green as the commit below it."""

    def setUp(self):
        import land
        self.land = land

    def test_a_fix_list_save_with_no_check_is_green_when_the_commit_below_passed(self):
        runs = {"tip": [], "mid": [{"status": "completed", "conclusion": "cancelled"}],
                "code": [{"status": "completed", "conclusion": "success"}]}
        self.assertEqual(self.land.main_check("tip", runs.get, {"tip": "mid", "mid": "code"}.get), "pass")

    def test_only_the_fix_list_is_looked_past(self):
        w = self.land.walk_past
        self.assertTrue(w(["docs/qa/fix-me.json"]))
        self.assertFalse(w(["docs/release/store-truth.json"]))  # critic B3: the store-claims check reads it
        self.assertFalse(w(["docs/qa/fix-me.json", "apps/mobile/src/x.ts"]))
        self.assertFalse(w([]))

    def test_any_other_commit_with_no_check_is_not_green(self):
        self.assertEqual(self.land.main_check("tip", {"tip": [], "code": []}.get, {"tip": "code"}.get), "no")
        self.assertEqual(self.land.main_check("tip", {"tip": []}.get, {}.get), "no")

    def test_a_running_check_is_waited_for(self):
        self.assertEqual(self.land.main_check("tip", {"tip": [{"status": "in_progress"}]}.get, {}.get), "wait")
        self.assertEqual(self.land.main_check("tip", {"tip": [], "code": [{"status": "queued"}]}.get,
                                              {"tip": "code"}.get), "wait")

    def test_a_red_check_is_not_green(self):
        self.assertEqual(self.land.main_check("tip", {"tip": [], "code": [{"status": "completed", "conclusion": "failure"}]}.get,
                                              {"tip": "code"}.get), "no")

    def test_the_walk_ends(self):
        asked = []
        self.assertEqual(self.land.main_check("c0", lambda s: asked.append(s) or [], lambda s: s + "^"), "no")
        self.assertEqual(len(asked), self.land.MAX_PAPER_WALK)

    def test_the_robot_waits_for_main_instead_of_testing_again(self):
        h = self.land.hold_for_main
        self.assertEqual(h("rebase", "wait"), "wait")
        self.assertEqual(h("rebase", "no"), "rebase")  # main red or unknown: test again
        self.assertEqual(h("rebase", None), "rebase")  # code drift: test again
        self.assertEqual(h("phones_red", "wait"), "phones_red")  # critic C3: red phones still show
        self.assertEqual(h("rebase_land", "pass"), "rebase_land")
        d = self.land.decide
        self.assertEqual(d("pass", False, True, True, False, 0, 0), "rebase_land")
        self.assertEqual(d("pass", False, True, False, False, 0, 0), "rebase")

    def test_a_second_branch_never_lands_untested_on_a_main_this_run_moved(self):
        a = self.land.after_move  # critic A1
        self.assertEqual(a("rebase_land", "m1", "m1"), "rebase_land")
        self.assertEqual(a("rebase_land", "m1", "m2"), "rebase")
        self.assertEqual(a("land", "m1", "m2"), "land")  # a fast-forward push fails by itself when main moved
        self.assertEqual(a("wait", "m1", "m2"), "wait")
'''

PHONE_GATE_TESTS = '''

class PlansArePaperwork(unittest.TestCase):
    """R-1076 (openspec/changes/plans-are-paperwork): a plan saved after a run never asks the release for a new run."""

    def test_a_plan_is_release_paperwork_and_build_paperwork(self):
        for p in ("openspec/changes/x/proposal.md", "openspec/changes/x/.openspec.yaml", "openspec/config.yaml"):
            self.assertTrue(pg.is_paperwork_path(p), p)
            self.assertTrue(pg.is_build_paperwork_path(p), p)

    def test_a_look_alike_is_not_paperwork(self):
        for p in ("openspecs/a.md", "apps/mobile/src/openspec.ts"):
            self.assertFalse(pg.is_paperwork_path(p), p)
            self.assertFalse(pg.is_build_paperwork_path(p), p)

    def test_a_plan_after_the_tested_commit_needs_no_new_run(self):
        saved_api, saved_say = pg.api, pg.say
        self.addCleanup(setattr, pg, "api", saved_api)
        self.addCleanup(setattr, pg, "say", saved_say)
        pg.say = lambda m: None
        files = [{"filename": "openspec/changes/x/tasks.md", "status": "added"},
                 {"filename": "openspec/config.yaml", "status": "modified"}]
        pg.api = lambda path: {"status": "ahead", "ahead_by": 1, "files": files}
        self.assertIs(pg.only_paperwork("A", "B"), True)
        self.assertIs(pg.only_paperwork("A", "B", build_check=True), True)
        pg.api = lambda path: {"status": "ahead", "ahead_by": 1,
                               "files": files + [{"filename": "apps/mobile/src/lib/whatsNew.ts", "status": "modified"}]}
        self.assertIs(pg.only_paperwork("A", "B"), False)  # a plan with app code still needs the run

    def test_a_plan_asks_for_no_phone_run_at_release(self):
        import release_scope as rs
        cfg = rs.load_areas()
        for p in ("openspec/config.yaml", "openspec/changes/x/.openspec.yaml", "openspec/changes/x/tasks.md"):
            self.assertEqual(rs.classify(p, cfg)[0], "skip", p)
        self.assertNotEqual(rs.classify("apps/mobile/src/lib/whatsNew.ts", cfg)[0], "skip")

    def test_every_paperwork_folder_is_paperwork_in_every_list(self):
        # R-1076 stage fix (gap type NEW-FOLDER-UNSORTED, critic B8 and B9): a folder the build check calls paperwork is
        # paperwork for the release check, the build-paperwork rule and the release scope too. The path also matches
        # the whole-run list's "*/wear/*".
        import ci_scope as cs
        import release_scope as rs
        cfg = rs.load_areas()
        for d in cs.PAPER_DIRS:
            p = d + "specs/wear/spec.md"
            self.assertTrue(pg.is_paperwork_path(p), p)
            self.assertTrue(pg.is_build_paperwork_path(p), p)
            self.assertEqual(rs.classify(p, cfg)[0], "skip", p)
        self.assertEqual(rs.classify("apps/mobile/android/wear/src/x.kt", cfg)[0], "whole")  # the watch code still is
'''

INSERTS = {
    "scripts/ci/test_ci_scope.py": [
        ("import os\nimport sys\nimport unittest\n", "import os\nimport re\nimport sys\nimport unittest\n"),
        ('\n\nif __name__ == "__main__":\n', CI_SCOPE_TESTS + '\n\nif __name__ == "__main__":\n'),
    ],
    "scripts/ci/test_phone_gate.py": [
        ('\n\nif __name__ == "__main__":\n', PHONE_GATE_TESTS + '\n\nif __name__ == "__main__":\n'),
    ],
}


def apply(path, edits):
    raw = open(path, "rb").read().decode("utf-8")
    crlf = "\r\n" in raw
    text = raw.replace("\r\n", "\n")
    for old, new in edits:
        n = text.count(old)
        assert n == 1, f"{path}: expected the anchor once, found it {n} times:\n{old[:200]}"
        text = text.replace(old, new)
    if crlf:
        text = text.replace("\n", "\r\n")
    open(path, "wb").write(text.encode("utf-8"))
    print(f"edited {path} ({len(edits)} insert(s))")


def main():
    if not os.path.isfile("scripts/ci/test_ci_scope.py"):
        sys.exit("run this from the repo root")
    for path, edits in INSERTS.items():
        apply(path, edits)


if __name__ == "__main__":
    main()
```
