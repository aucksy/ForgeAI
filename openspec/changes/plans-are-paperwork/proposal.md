# Proposal: plans are paperwork (F406 change 7a, card R-1076)

## Owner summary

**What you asked (16 Dec 2026, typed):** "I just do not want to say that a cloud test run failed because of a faulty
test ever again ... So you have my permission to make changes to achieve this goal." On 17 Dec you handed every
decision on this item to Claude (decision 39) and asked for it to be done as fast as possible.

**What I found (17 Dec 2026, proven).** Every plan I save is a folder of notes (OpenSpec). The test robots treat
those notes as app code. So each time a plan reached the main copy of the code:
- the landing robot built and tested every waiting change again (change 2 alone paid 5 extra build checks, about
  3 hours; it is in the time-lost log for 17 Dec);
- the main copy ran its full 35-minute build check for a change of notes;
- the laptop refused some plan files on a direct save, so the files had to wait for the build branch;
- at release time, a plan saved after the last phone run would make the release check ask for a new phone run.

**My view, in 3 lines.**
1. Plans are paperwork, like the notes folder already is. No test or build reads them (checked: only comments name
   the plan folder).
2. The guard that proves "no code reads the notes" also watches the plan folder, so a test that starts to read a
   plan later is caught the day it is added.
3. Fix every place that sorts paperwork from code in the same change (5 places), not only the one I first saw.
4. The plan review found an old robot bug: when two changes wait, the second can land on top of the first without
   a test together. Plan pushes would make it common, so it is fixed here first.

**What changes for each role.**
- You: nothing you see. Plans stop slowing the robot down; changes land sooner.
- Claude chats: a plan can go straight to the main copy. Its build check is a 1-2 minute light check when the main
  copy's last full check is on the code below it. The robot lands waiting changes on top of it at once, without
  testing them again on their own branch.
- Members, gym owners, staff, HQ: nothing.

**Time and money.** About 30 minutes of cloud checks to build. Rs 0. What it saves is mostly waiting time, not
machine time:
- a waiting change lands as soon as the main copy's check passes, instead of after a new build check of its own (35
  minutes today, 8 to 10 after change 3) plus up to 15 to 30 minutes for the robot's timer;
- the robot still runs one full check on the main copy for each change it lands this way, so machine time per change
  stays about the same;
- a plan push runs a 1-2 minute light check instead of the full one, when the main copy's last full check is on the
  code below it (not right after a plain landing: then one full check runs, as today).

**Who sees what and the other side:** see design.md. No screen changes.

**Design:** no new design (no screen changes; scripts only).

**Questions:** none. Your yes (16 Dec) and decision 39 cover this change.

## Why

Measured 17 Dec 2026 (docs/TIME-LOST/other-time-lost.md, section "17 Dec 2026 (night): plan pushes made three
waiting branches build again"): 3 plan pushes made 3 waiting land/ branches build again each (9 build checks, about
5 h 40 min of cloud time), and change 2's builder counted 5 extra build checks on its branch (about 3 h). The cause is
one list: `scripts/ci/ci_scope.py` PAPER_DIRS holds "docs/" and "notes/" but not "openspec/". The robot
(`scripts/ci/land.py`), the pre-push check, the release check (`scripts/ci/phone_gate.py`) and the release scope
(`scripts/ci/release_scope.py`) read the same question from three lists, and none of them names openspec/.

Checked 17 Dec 2026 (`git grep -n openspec` in scripts, .github, apps, packages, deploy, supabase, tools and
package.json on origin/main 89f52bfc3, again on 21702262f): only 3 files name it, all Python under scripts/ci, and only in comments,
docstrings and the robot's own change-key filter (land.py already leaves openspec/ out of a branch's change key).
No test, build or deploy step reads a plan file. The 5 extra runs are already in the time-lost log (row "Change 2's
builder counted 5 extra build checks"), so this change adds no new row there; it adds the change name to that
section's fix line.

## What Changes

- `scripts/ci/ci_scope.py`: "openspec/" joins PAPER_DIRS. The `--guard` scan also looks for the plan folder: its
  git-grep pattern adds `openspec`, and a code line that writes out an `openspec/...` path or quotes the bare name
  `openspec` counts as a read (a note at the end of a line does not). So a test or script that starts to read a plan
  fails the guard in the build check until the path is added to READ_BY_CODE. A light check may also borrow a full
  run started by hand or by the robot (workflow_dispatch), never a pull-request run.
- `scripts/ci/phone_gate.py`: "openspec/" and "notes/" join PAPERWORK_DIRS (the release check's paperwork) and
  `is_build_paperwork_path` (what the build check never needs to see again).
- `scripts/ci/release_scope.py`: "openspec/" joins NOT_SHIPPED_DIRS, and notes and plans are sorted before the
  whole-run list (its `*/wear/*` matched a plan about the watch), so a plan never asks for a whole phone run.
- `scripts/ci/land.py`: when main moved only by paperwork, the robot judges main by its tip's build check, looking
  past fix-me list saves that have no check of their own (fix-me.yml pushes them with the workflow key, which starts
  no check). While main's check still runs, the robot waits instead of testing the branch again. Once a robot run has
  moved main, a later branch is rebased and tested, never landed at once. A file moved from code into the notes counts
  as code. The landing lock's help text names `openspec/**` as paperwork.
- `.github/workflows/land.yml`: the robot also starts when a CI run on main passes, and its self-test also runs the
  paperwork tests (test_ci_scope.py).
- `docs/LANDING.md`: the paperwork line names `openspec/**`.
- Tests: `scripts/ci/test_ci_scope.py` (sorting, guard, borrowing and the robot's paperwork rules) and
  `scripts/ci/test_phone_gate.py` (release check, release scope, and "every paperwork folder is paperwork in every
  list").
- `docs/TIME-LOST/other-time-lost.md`: the 17 Dec fix line names this change; no new row (already logged).

## Mentor view

- Right problem: yes. It is a pure waste: no check reads a plan, yet each plan push costs hours of cloud time and
  delays every waiting change. It also blocks the fastest way to save plans (straight to main).
- Whole family: the same question ("is this file paperwork?") is answered in 5 places. Fixing only the robot's list
  would leave the release check asking for a new phone run after a plan push, and the release scope asking for a
  whole run for a rules file. All 5 change together.
- Found while planning: even plain notes re-test waiting changes when main's newest commit has no build check of
  its own (the fix-me list is saved by a robot key that starts none), or while main's check is still running. Change
  7b makes the fix-me list save after every robot phone run, so this would get worse. Fixed here, first: the robot
  looks below a fix-me list save to the check under it, and waits while main's check runs. A store-claims save is
  not looked past: the store-claims check reads it.
- Found by the plan review (critic A1): with two waiting changes, the robot could land the second on top of the
  first without testing them together (R-929 says main moves only to a tested commit). It was rare (notes pushes
  only); plan pushes would make it common. Fixed here.
- Simpler way considered: a rule "never push plans to main while code waits" (the 17 Dec workaround). It depends on
  every chat remembering it, and it delays plans. Rejected.
- Risk: a future test that reads a plan file would not run on a plan push. The guard closes that: it fails the build
  check the day such a reader is added, until the path is listed as read by code.
- What not to build: nothing else. openspec/config.yaml (the planning rules) is read only by the planning tool on the
  laptop, never by a test, so it is paperwork too.
- My recommendation: build it first, now. It edits land.py and land.yml, which change 3 (building now) also edits,
  but only in places change 3 leaves alone (checked line by line against change 3's branch 08864fba3: no edit within
  3 lines of one of change 3's). It does not edit ci.yml, which change 3 rewrites.

## Agreed-behaviour lock

- 4 Dec 2026, R-887 (owner: "I just don't want time wasted in incorrect test cases ... whatever works to save
  time"): a push of paperwork only inherits the last full build check; any doubt is a full check; the guard proves
  that no heavy step reads paperwork. Kept; openspec/ only joins the paperwork list under the same guard.
- 6 Dec 2026, R-929 (owner: "Just ensure you fix this for good without compromising on accuracy of releases"):
  main moves only to a tested commit; paperwork may go straight to main; a paperwork-only drift lands at once on a
  green main. Kept; plans now count as that paperwork.
- 13 Dec 2026 (owner blanket OK to change the gate, phone_gate.py MAX_WALK): notes and card pushes after a run must
  not force a new run. Kept and extended to plans.
- 16 Dec 2026, F406 (his words above): least time, accuracy kept. 17 Dec 2026, decision 39: Claude decides.
- 16 Dec 2026, R-1067 (phones-before-landing): the change key leaves out paperwork and openspec/. Kept (land.py's
  change key is untouched).

## Root cause

What happened: plan pushes made waiting branches build again (17 Dec, logged). Stage that should have caught it: the
impact map of the OpenSpec pipeline change (698f3c9df, 16 Dec), which moved all plans into a new top folder. Why it
missed: the impact map listed screens, journeys and tests, but not the robots that sort files by folder; no rule said
"a new top folder needs a paperwork-or-code decision in every sorting list". Gap type: NEW-FOLDER-UNSORTED (a new
top-level folder is sorted as code by every "is this paperwork?" list, because those lists name folders one by one).
Fix to the stage: the guard (task 1.3) fails when a top-level folder of the repo is in no list, so the next new
folder is a choice the day it is added, not a cost found later; and a new test fails when a folder the build check
calls paperwork is not paperwork for the release check, the build-paperwork rule and the release scope too (the 3
other lists). Proof: the new tests fail on today's main (task 1.2: "FAILED (failures=5, errors=11)" and
"FAILED (failures=4)"), and the live guard run on a scratch tree with a new top folder fails naming it (task 3.1).

## Out of scope

- Robot wake-up after phone runs and the fix list after robot runs: change 7b (robot-starts-after-phones).
- Any change to what the robot does with code drift, the phone runs, or the change key.

## Removals

None.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None in openspec/specs today. The requirements go under the in-flight capability `test-trust` (used by changes 1 to
4), as ADDED requirements in `specs/test-trust/spec.md`.

## Impact

See design.md, "Impact map".

## Gate

- Lane: Standard
- Chat: local_16e560bc-e242-44c5-9d10-6a7e38271da7 side session (plan chat for changes 7a and 7b)
- Source: my find (F406, 17 Dec 2026)
- Critic review: see review.md
- Preview: no: no change to the Android app
- Owner yes: "So you have my permission to make changes to achieve this goal." (16 Dec 2026 16:58 UTC); decision 39 (17 Dec 2026): Claude decides every step of F406
- No new design: no screen changes; scripts only
