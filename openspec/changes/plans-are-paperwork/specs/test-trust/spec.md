# Spec Delta

## Purpose

Plans (the openspec/ folder: OpenSpec changes, their review and verify notes, the planning rules) are paperwork for
every robot that sorts paperwork from code: the build check's scope, the landing robot, the laptop's landing lock and
pre-push check, the release check and the release scope. A guard proves that no test, build or deploy step reads a
plan, and that every top-level folder of the repo is sorted. No member, gym or HQ screen is involved, so user states
such as new, signed out, unverified, offline or second phone do not apply; the readers are the owner, Claude chats,
the landing robot, the release check and the build check.

## ADDED Requirements

### Requirement: How plans are sorted (today)
Before this change, every robot that asks "is this file paperwork?" SHALL treat a file under openspec/ as code: the
build check's scope runs a full check for a plan push to main; the landing robot treats main moved by a plan as code
drift and rebases and re-tests every waiting land/ branch; the laptop's landing lock refuses a non-.md plan file
(`.openspec.yaml`, `openspec/config.yaml`) on a direct push to main; the release check counts a plan commit after the
tested commit as not paperwork; the release scope asks for a whole phone run for `openspec/config.yaml`. The landing
robot's change key already leaves openspec/ out.

#### Scenario: A plan push today makes waiting branches build again (his reported case, 17 Dec 2026)
- **WHEN** a commit that changes only openspec/changes/<id>/ files and docs/review-approval.json reaches main while
  land/ branches wait for the robot
- **THEN** today the robot rebases each waiting branch and starts its full build check again (logged 17 Dec: runs
  49896572869, 49896562455, 49896550234 and the rows after them)

### Requirement: Plans are paperwork for the build check and the landing robot
A file whose path starts with `openspec/` SHALL count as paperwork wherever the build check's scope counts
paperwork, exactly like `docs/`. A push that changes only paperwork (now including plans) SHALL be a light build
check when an earlier full check of the same code exists on that branch: a push run, or a full run started by hand
or by the landing robot (workflow_dispatch); a pull-request run SHALL never be borrowed. A plan file SHALL pass the
laptop's landing lock on a direct push to main, and the pre-push check SHALL treat a plan-only push as paperwork.
When main moved only by paperwork (now including plans), the landing robot SHALL judge main by its tip's build check,
looking past commits that only save the fix-me list (`docs/qa/fix-me.json`) and have no build check of their own (at
most 25 commits): passed = rebase and land at once, then start ci.yml on main for the landed commit (as today);
still running = wait (new behaviour: no rebase and no new build check on the branch; the robot starts again when
main's build check passes); failed, or any other commit with no check = rebase and test, as before. Within one robot
run, once the robot has moved main, a later branch SHALL be rebased and tested, never landed at once. A file moved
from code into a paperwork folder SHALL count as code. A path that only looks like the plan folder (for example
`openspecs/` or `apps/openspec/`) SHALL stay code. Any change that also holds a code file SHALL stay a full check.

#### Scenario: A plan-only push to main is a light check
- **WHEN** a push to main changes only `openspec/changes/<id>/tasks.md`, `openspec/config.yaml`,
  `docs/changes/R-1076.json` and `PROGRESS.md`, and main's newest full check before it is a push run or the robot's
  check of a commit it landed, with only paperwork after it
- **THEN** its build check is light (it names the run it inherits), and no heavy step runs when that run passed

#### Scenario: still works: the first plan push after a fast-forward landing
- **WHEN** the robot last landed a branch by moving main to the branch's own tested commit (no check ran on main), and
  a plan-only push follows
- **THEN** that push runs the full check ("no earlier full run was found on main"), as today; the next plan push
  borrows it

#### Scenario: A pull-request run is never borrowed
- **WHEN** the newest ci.yml run listed for the branch is a pull-request run
- **THEN** the scope never reads it and looks further, or runs the full check

#### Scenario: A plan push no longer re-tests waiting branches
- **WHEN** a land/ branch is green on its own commit, main moved since its base only by a plan push, and main's tip
  build check passed
- **THEN** the robot rebases the branch and lands it at once ("main had moved only by paperwork"), with no new build
  check on the branch, and starts ci.yml on main for the landed commit (as today)

#### Scenario: A plan push while main's tip check is still running
- **WHEN** main moved only by a plan push and main's tip build check has not finished
- **THEN** the robot shows the branch as "wait", does not rebase it and starts no build check on it (new behaviour);
  when main's build check passes, GitHub starts the robot at once (land.yml listens for the end of a passed CI run on
  main) and it lands the branch

#### Scenario: Two branches wait at one plan push
- **WHEN** two green land/ branches both see main moved only by paperwork, and the robot lands the first one in a run
- **THEN** the second one is rebased onto the new main and its build check starts; it lands at a later robot run once
  that check is green, never untested in the same run

#### Scenario: A fix-me list save with no build check of its own
- **WHEN** main's tip only changes `docs/qa/fix-me.json`, pushed by fix-me.yml with the workflow key (no build check),
  and the commit below it has a passed build check
- **THEN** the robot counts main as green and lands a green waiting branch at once, with no new build check

#### Scenario: still works: a store-claims save is tested again
- **WHEN** main's tip only changes `docs/release/store-truth.json`, pushed with the workflow key (no build check)
- **THEN** the robot does not count main as green: it rebases and tests the branch, because the store-claims check on
  every push reads that file

#### Scenario: still works: a red main is tested again
- **WHEN** main moved only by paperwork and main's tip build check (or the one below a fix-me list save) failed
- **THEN** the robot rebases the branch and starts its build check, as before

#### Scenario: still works: a code commit below a paperwork tip
- **WHEN** main's tip is a fix-me list save with no check, and the commit below it has no check either
- **THEN** the robot does not count main as green (it rebases and tests the branch, as before)

#### Scenario: Red phones still show while main's check runs
- **WHEN** a branch's phone tests are red and main's tip build check is still running
- **THEN** the robot shows "PHONES RED" for it (not "wait"), and after 24 h it is on the stuck list, as today

#### Scenario: A file moved from code into the notes is code
- **WHEN** main moved by a commit that moves `apps/mobile/src/x.ts` to `docs/x.ts`
- **THEN** the robot counts the drift as code: it rebases and tests the branch

#### Scenario: A plan with code is still code
- **WHEN** a push changes `openspec/changes/<id>/tasks.md` and `scripts/ci/ci_scope.py`
- **THEN** its build check is full, and main moved by it counts as code drift for waiting branches

#### Scenario: A look-alike folder is code
- **WHEN** a push changes `openspecs/a.md` or `apps/openspec/a.ts`
- **THEN** its build check is full

#### Scenario: A plan's .openspec.yaml goes straight to main
- **WHEN** a chat pushes a commit with only `openspec/changes/<id>/.openspec.yaml` and `proposal.md` straight to main
- **THEN** the laptop's landing lock lets it through, and the pre-push check treats it as paperwork

#### Scenario: still works: docs, cards and top-level notes
- **WHEN** a push changes only `docs/CLAUDE-NOTES.md`, `docs/changes/R-887.json` and `PROGRESS.md`
- **THEN** it is paperwork exactly as before (light check, direct push allowed, paperwork drift)

#### Scenario: still works: docs that code reads stay code
- **WHEN** a push changes `docs/legal/privacy.body.html` or `docs/system-map/findings.jsonl`
- **THEN** its build check is full, as before

#### Scenario: still works: the change key
- **WHEN** a land/ branch's own diff holds app code and a plan folder
- **THEN** its phone-test change key is the same as for the app code alone (the key already leaves openspec/ out)

### Requirement: A plan after the tested commit asks the release for nothing new
The release check SHALL count a file under `openspec/` (and `notes/`, so every build-check paperwork folder agrees) as paperwork, both for the phone runs and for the build
check, so a commit that adds or changes only plans between the commit the phone runs and the build check tested and
the release commit SHALL carry their results over. The release scope SHALL sort notes and plans before its whole-run list and never ask for a phone run for them.
A plan commit that also changes app code SHALL still need the runs, as today.

#### Scenario: A plan saved after the last phone run
- **WHEN** the compare from the tested commit to the release commit lists only `openspec/changes/x/tasks.md` (added)
  and `openspec/config.yaml` (modified)
- **THEN** the release check reads "paperwork" for both files, for the phone runs and for the build check, and asks
  for no new run

#### Scenario: A plan with app code still needs the runs
- **WHEN** that compare also lists `apps/mobile/src/lib/whatsNew.ts`
- **THEN** the release check reads "NOT paperwork" and asks for the runs, as before

#### Scenario: The planning rules file needs no whole run
- **WHEN** a release's changes include `openspec/config.yaml`
- **THEN** the release scope marks it "not shipped" and asks for no phone run for it

#### Scenario: A plan about the watch asks for no whole run
- **WHEN** a release's changes include `openspec/specs/wear/spec.md` (it also matches the whole-run list's
  `*/wear/*`)
- **THEN** the release scope marks it "not shipped (notes or plans)"; `apps/mobile/android/wear/src/x.kt` still needs
  the whole run

#### Scenario: A plan push never cancels a running whole phone run
- **WHEN** a whole phone run is asked for while another whole run is running, and only plans changed since that run's
  commit
- **THEN** qa_dispatch refuses it with "REFUSED (R-927) ... only paperwork or phone-test files changed since", as it
  does for notes today

#### Scenario: still works: what ships is never paperwork
- **WHEN** the compare lists `apps/mobile/android/app/src/main/AndroidManifest.xml` or
  `.github/workflows/release-apk.yml`
- **THEN** the release check reads "NOT paperwork", as before

### Requirement: The guard watches the plan folder and every top-level folder
The build check's scope guard SHALL search code for the plan folder as it does for docs: a code line (not a comment, and not a note at the end of the line)
that writes out an `openspec/...` path, or quotes the bare name `openspec` (a walk or a join over the folder), SHALL
count as reading plans, and the guard SHALL fail naming that path and the reading file when that path is paperwork
and not on the read-by-code list. The guard SHALL also fail, naming the folder, when a top-level folder of the repo is
in neither the paperwork list nor the code list, with the words "Add it to CODE_DIRS (any doubt is code), or to
PAPER_DIRS only when no test, build or deploy step reads it." On 17 Dec 2026 the guard SHALL pass on main with this
change: 0 paths not covered and 0 folders unsorted.

#### Scenario: A test that starts to read a plan is caught
- **WHEN** a commit adds `apps/dashboard/test/zz-plan-reader.test.ts` holding
  `readFileSync(join(ROOT, 'openspec/config.yaml'), 'utf8')`
- **THEN** the guard fails with "openspec/config.yaml is read by ['apps/dashboard/test/zz-plan-reader.test.ts'] but a
  push changing only it would skip the heavy checks" and exit code 1

#### Scenario: A walk over the plan folder is caught
- **WHEN** a code line is `walk(join(ROOT, 'openspec'))`
- **THEN** the guard counts the whole plan folder as read

#### Scenario: A comment that names a plan is not a read
- **WHEN** a code file holds only the comment `// see openspec/changes/plans-are-paperwork`
- **THEN** the guard does not count it as a read

#### Scenario: A note at the end of a code line is not a read
- **WHEN** a workflow line is `timeout-minutes: 5  # R-1 (openspec/changes/x)` or a code line ends
  `// see openspec/changes/x/tasks.md`, or a screen holds `{/* R-1: openspec/changes/x */}`
- **THEN** the guard does not count it as a read; `cat openspec/config.yaml # print the rules` still counts

#### Scenario: A line that only cites a plan in a title
- **WHEN** a test title holds `openspec/changes/x` (not a note) and the guard fails on it
- **THEN** the guard also prints "a line above names a plan (openspec/). If it only cites the plan (a test title, a
  message), cite its card number (R-...) instead."

#### Scenario: A new top-level folder must be sorted
- **WHEN** a commit adds `newfolder/a.txt`
- **THEN** the guard fails with "newfolder/ is a top-level folder in neither PAPER_DIRS nor CODE_DIRS" and exit
  code 1

#### Scenario: still works: the guard on today's main
- **WHEN** the guard runs on main with this change
- **THEN** it prints "0 not covered" and "0 top-level folders in neither list" and exits 0
