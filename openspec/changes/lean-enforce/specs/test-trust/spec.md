# Spec Delta: test-trust (lean-enforce)

## ADDED Requirements

### Requirement: A whole try-out stays valid across a rebase that brings in only files the branch did not change
A clean whole Android try-out record SHALL count for a branch when its file ids (the blob ids of the phone-test tool
files and shared sub-flows in the branch's own diff from its merge-base with main) and its Maestro version equal the
gate's, whatever its change key. Every other try-out record SHALL still need its change key.

#### Scenario: The 12a rebase
- **WHEN** the whole records of a branch hold the blob ids of its 6 changed phone-tool files, clean on owner and
  default, and a rebase onto a main that changed only other files (qa_shards.py, prepush_fast.py,
  flow_fault_lint.py) gives the branch a new change key
- **THEN** the try-out gate counts the records and asks no new whole round

#### Scenario: Main changed a whole-run file of the branch
- **WHEN** main changed scripts/ci/qa_dispatch.py, which the branch also changed, and the branch rebases
- **THEN** the whole record no longer counts and the gate asks a new whole try-out

#### Scenario: The robot's own rebase does not loop
- **WHEN** the robot rebases a stale phone-tool branch onto a main that changed only files the branch did not change
- **THEN** the robot's try-out hold clears with the old whole records and the branch lands without a new round

#### Scenario: still works: a flow record needs its change key
- **WHEN** a changed flow's only clean record is from an older change key
- **THEN** it does not count, as before

### Requirement: The try-out refusal names the lab branch from a full ref
The try-out gate SHALL read a ref with or without "refs/heads/" in the same way.

#### Scenario: A full ref
- **WHEN** the dispatcher gets --ref refs/heads/land/r1099-12a-gate and the branch has no clean try-out
- **THEN** the refusal says "Push this branch to lab/r1099-12a-gate and wait for 'clean'."

#### Scenario: still works: main is not gated
- **WHEN** the dispatcher gets --ref refs/heads/main
- **THEN** no try-out gate runs, as for main

### Requirement: A plan lists the phone tests that read what it changes
A plan created on or after the day lean-enforce lands, whose tasks change files under apps/mobile/ or
apps/dashboard/, SHALL hold the section "## Flows that read what this change touches" in tasks.md, made by
`flows_to_check.py --plan --files <those files>` (its "Made by:" line kept). The plan guard SHALL refuse a code edit or
commit of that change while the section is missing.

#### Scenario: A screen change with flows that read it
- **WHEN** a plan's tasks change apps/mobile/src/components/workout/BodyPartCard.tsx and the planner runs the script
- **THEN** the section lists every Android and iPhone flow that reads that screen's words, ids or route, with its part

#### Scenario: A plan without the section
- **WHEN** a chat edits an app file for a new change whose tasks.md has no "## Flows that read what this change touches"
- **THEN** the plan guard refuses and names the script command to run

#### Scenario: A change that no flow reads
- **WHEN** the script finds no flow for the planned files
- **THEN** it prints "none: no phone test reads these files" and the section holds that line

#### Scenario: still works: a scripts-only plan
- **WHEN** a plan's tasks change only files under scripts/ and .github/
- **THEN** the guard asks for no flow section

### Requirement: A fixed step is swept across every flow
The step sweep SHALL read scripts/ci/hidden_controls.json and list every flow step (Android and iPhone) that
targets a listed control with no listed guard in the 25 lines above it. The build check and the push check SHALL
fail while any step is listed.

#### Scenario: An unguarded tile step
- **WHEN** a flow taps "body-part-chest" and none of the entry's guards is in the 25 lines above
- **THEN** the sweep fails and prints "<file>:<line>: body-part-tiles step with no guard above it"

#### Scenario: A wait that accepts several screens
- **WHEN** a step waits for "Routines|Train by body part" (two or more alternatives)
- **THEN** the sweep does not list it

#### Scenario: A step that is right without a guard
- **WHEN** the 25 lines above the step hold "# still right because: a new member has no routine"
- **THEN** the sweep does not list it

#### Scenario: A flow that is right as a whole
- **WHEN** the first 10 lines of a flow hold "# sweep body-part-tiles: still right because the member is new"
- **THEN** the sweep lists no step of that entry in that flow

#### Scenario: still works: main today
- **WHEN** the sweep runs on main before the F438 change lands
- **THEN** it passes, because no flow on main targets a body-part tile

### Requirement: A flow fault names its sweep
A WRONG_TEST fault row whose tests include a phone flow SHALL hold `sweep`: the name of an entry in
scripts/ci/hidden_controls.json, or "none: <reason of 4 or more words>". The fault-log check SHALL refuse the
row without it.

#### Scenario: A flow fault with its family entry
- **WHEN** a chat adds a WRONG_TEST row for a flow with --sweep body-part-tiles and that entry exists
- **THEN** the row is written with "sweep": "body-part-tiles"

#### Scenario: A flow fault with no sweep
- **WHEN** a chat adds a WRONG_TEST row for a flow without --sweep
- **THEN** the add command refuses: "a flow fault names its sweep: --sweep <entry> or --sweep 'none: <reason>'"

### Requirement: A test app link waits for the changed screens' tests
The test app link of a preview/ branch SHALL be published only when every Android flow that reads what the branch
changed has a clean try-out on owner and default (this change key, or a lab run named on a "Preview tried in:"
line). The app build SHALL run at the same time as that try-out, and the link step SHALL wait for it (decision B,
20 Dec 2026). The push SHALL first pass a check of seconds for forgotten old tests.

#### Scenario: The F438 replay
- **WHEN** the gate runs on the F438 branch diff before commit 2d41f2ca9
- **THEN** it refuses and names flows of parts C, E, F, I, LINK1 and LINK2

#### Scenario: All changed screens tried
- **WHEN** every such flow has a clean try-out record at this change key on owner and default
- **THEN** the job publishes the link, and the summary says "Pass: every phone test that reads what this branch
  changed has a clean try-out on this code (or no phone test reads it)."

#### Scenario: Nothing to try
- **WHEN** no Android flow is new, changed or reads what the branch changed
- **THEN** the job publishes the link and the summary prints the same pass line

#### Scenario: The combined test app branch
- **WHEN** a chat pushes preview/onboarding-1a-1b, whose flows were tried clean on the lab rounds of 1a and 1b, and
  its newest commit says "Preview tried in: <the 1a run id>, <the 1b run id>"
- **THEN** the gate counts those records (same file ids, another change key) and the job publishes the link

#### Scenario: A forgotten old test is refused in seconds
- **WHEN** a preview/ push leaves a flow that reads a changed file unchanged, untried and not named on a "Read and
  still right:" line
- **THEN** the push check refuses in seconds with "Update these phone tests or name them on a 'Read and still right:
  <names>' line: <names>", and no cloud run starts

#### Scenario: The link waits for the try-out
- **WHEN** the app build ends before the try-out round of the same code ends
- **THEN** the step right before the link step reads the try-out results every 5 minutes for up to 180 minutes, and
  publishes the link as soon as every listed flow is clean

#### Scenario: A red try-out stops the link
- **WHEN** a listed flow has a red try-out record at this code while the step waits
- **THEN** the step stops at once with "A phone test that reads what this branch changed failed its try-out: <names>.
  No test app link." and publishes no link

#### Scenario: The try-out does not finish
- **WHEN** 180 minutes pass with a listed flow still untried
- **THEN** the step stops with "No test app link: the try-out did not finish in 3 hours: <names>" and publishes no link

#### Scenario: The try-out store cannot be read
- **WHEN** the gate cannot fetch the try-out results
- **THEN** the link step stops and says "cannot read try-out results"; the push check lets the push through and says so

### Requirement: The flows check no longer fails on changed lines alone
The build check's flows step SHALL fail only for a journey that checks what the push changed (where the landing robot
does not run it) and for a push that moves where the app lands off a tab. It SHALL NOT fail because a flow, spec or
unit test reads words or lines the push changed. The warn-only "Phone flows to check" step SHALL be gone.

#### Scenario: A flow reads a changed word
- **WHEN** a push changes a word a flow reads and leaves the flow as it is
- **THEN** the flows step passes; the try-out gate and the robot run that flow before any shared run or landing

#### Scenario: still works: old words in a unit test
- **WHEN** a push removes a word that a unit test still expects
- **THEN** the stale-test guard (changed-words guard) fails the push, as before

#### Scenario: still works: the landing screen moves
- **WHEN** a push moves where the app lands after sign-in and a flow still waits for the old tab's words
- **THEN** the flows step fails, as before

### Requirement: Code tests are tried by their own build check
The try-out gate SHALL never ask a try-out for a unit, worker, panel, journey or type-check test. The try-out lane
SHALL run its code job only when the lane itself changed, and SHALL have no journeys job.

#### Scenario: A new unit test
- **WHEN** a land/ branch adds apps/mobile/test/foo.test.ts and no phone flow changes
- **THEN** the robot holds nothing for a try-out; the branch's build check runs the test

#### Scenario: A new journey
- **WHEN** a land/ branch changes a cross-role journey
- **THEN** the robot's journeys item on that branch is its first run, and no try-out round is asked

#### Scenario: still works: a new phone flow
- **WHEN** a land/ branch adds a phone flow with no clean try-out
- **THEN** the robot holds the branch for its try-out, as before

### Requirement: A red of the branch's own new test counts apart
The fault log SHALL accept the verdict TRYOUT only for a red run on a branch other than main whose named tests were
each added or changed by that run's head commit against its merge-base with main. The lost-time hook SHALL treat a
TRYOUT row as settled, and the lost-time page SHALL list TRYOUT rows apart from faulty reds.

#### Scenario: The branch's own new test
- **WHEN** the build check of land/x goes red on a unit test that land/x added, and a chat adds a TRYOUT row
- **THEN** the row is written, the chat owes no "Faulty red" line, and the page lists it under try-out rounds

#### Scenario: An old test
- **WHEN** a chat adds a TRYOUT row naming a test that the branch did not add or change
- **THEN** the add command refuses: "TRYOUT is only for a test this branch added or changed"

### Requirement: Fault rows are written only by the add command
`test_faults.py add` SHALL write every new fault-log row: it reads the runs from GitHub and fills the date, workflow,
failed-step signature, runs, run minutes and next free number, then signs the fields that never change (date,
workflow, signature, runs, verdict, cause, what, tests, sweep). The fault-log check SHALL refuse a row numbered above
the last hand-written row without a valid sign.

#### Scenario: A row added by the command
- **WHEN** a chat runs the add command with a red run id, a verdict, a cause and the other fields
- **THEN** the row is written with "sig" and the check passes

#### Scenario: A hand-written row
- **WHEN** a chat writes a new row into the log by hand
- **THEN** the check fails: "written by hand: add fault rows with python3 scripts/ci/test_faults.py add"

#### Scenario: A run that is not red
- **WHEN** the add command gets a run id that ended green
- **THEN** it refuses: "run <id> ended success: a fault row needs a red run"

#### Scenario: still works: the robot rewrites fix and lock
- **WHEN** the robot rewrites a signed row's fix and lock commit ids after a rebase, or `renumber` gives it a new id
- **THEN** the check still passes the row

#### Scenario: still works: the rows written before this change
- **WHEN** the check reads the rows numbered up to the last hand-written row
- **THEN** it judges them as before, with no sign needed

### Requirement: The robot counts a clean try-out on the same code
The robot SHALL count a partial Android item on one profile as passed when every Android test the try-out gate
names for the branch has a clean try-out record on that profile at the branch's change key, and an iPhone item when
every iPhone test it names has one on both iPhone sizes. Whole runs and journeys SHALL never pass this way.

#### Scenario: A change tried out cleanly
- **WHEN** the try-out hold of land/x clears and every named Android test is clean on owner and default at its key
- **THEN** the robot starts no partial Android run and its log says "android-owner pass by try-out"

#### Scenario: A broad change
- **WHEN** land/x needs a whole Android run
- **THEN** the robot starts the whole runs as before

### Requirement: A whole round older than 30 minutes finishes
When a new push changes a branch's change key, the robot SHALL keep the newest whole Android run of another key that
is still going or green and started more than 30 minutes ago, if the files that differ between the two branch diffs
touch 12 or fewer parts, are not broad and hold no phone-test tool. That run, if green, and a partial run of those
parts SHALL count as the whole item. Files that only main changed SHALL not count as different.

#### Scenario: A small fix during a long round
- **WHEN** a whole owner-phone run started 76 minutes ago and the new push changes one flow of part u12
- **THEN** the robot keeps the run, starts "Device QA (partial u12, api 34, profile owner) [land <new key>]", and lands
  when both are green

#### Scenario: A kept run that has finished
- **WHEN** the kept run ended green before the next robot run
- **THEN** the next robot run counts the whole item as passed and starts no new whole run

#### Scenario: A rebase in between
- **WHEN** the robot rebased the branch onto a main that changed other files after the kept run started
- **THEN** those main files are not in the difference, and the run stays kept

#### Scenario: A young round
- **WHEN** the old whole run started 10 minutes ago
- **THEN** the robot cancels it and starts a new whole run, as before

#### Scenario: A broad new push
- **WHEN** the new push is broad
- **THEN** the robot cancels the old whole run and starts a new whole run, as before

### Requirement: Every app commit names a row that a plan lists
The build check SHALL fail a commit that changes app files (apps/, deploy/, supabase/, packages/; not .md) unless
its subject names a row (R-<n> with n of 630 or more, or F<n>) that a plan's proposal lists on its "Rows:" or
"Tracker rows:" line, open or archived. A commit that changes only test files MAY name a TF row of the fault log.

#### Scenario: A named row
- **WHEN** a commit "F438: one routines section" changes apps/mobile/src/ and a plan lists F438
- **THEN** the build check passes it

#### Scenario: A row no plan lists
- **WHEN** a commit "R-1200: fix" changes apps/mobile/src/ and no plan lists R-1200
- **THEN** the build check fails and says to list the row on its plan's Rows line

#### Scenario: still works: paperwork commits
- **WHEN** a commit changes only docs/, openspec/ or *.md files
- **THEN** it needs no row, as before

### Requirement: A release refuses an unproven plan
For every app commit that ships in a release and every row its subject names, a plan that lists the row and was
created on or before the commit's author date SHALL have a verify.md with a PASS row and no NOT BUILT, FAIL or PENDING
row, committed after that commit, or the row SHALL be proven switched off. Otherwise the release check SHALL refuse.
A row that this version's What's new names SHALL need the same proof.

#### Scenario: A verified plan
- **WHEN** a release ships commits naming F438 and the plan pick-exercises-by-body-part has a passing verify.md
  committed after them
- **THEN** the release check passes them and notes "Proven: F438 by pick-exercises-by-body-part/verify.md"

#### Scenario: An unverified plan
- **WHEN** a release ships a commit naming R-1091 and the landing-train plan has no verify.md
- **THEN** the release check refuses: "R-1091: code in commit <sha9> is in this release but no plan that lists it has a
  verify.md newer than that commit"

#### Scenario: A row added later to an old plan
- **WHEN** a chat adds R-1200 to the Rows line of an archived plan whose verify.md is older than the R-1200 commit
- **THEN** the release check refuses R-1200

#### Scenario: A follow-up plan does not block proven code
- **WHEN** F438 has a second plan, not yet verified, created after the first plan's commits shipped proof
- **THEN** the first plan's commits still pass on the first plan's verify.md

#### Scenario: A row no plan lists
- **WHEN** a release ships a commit from after this change naming a row that no plan lists
- **THEN** the release check refuses and names the row

#### Scenario: still works: the What's new names
- **WHEN** a What's new line of this version has no row in the comment above it
- **THEN** the release check refuses, as before; a line with "// F454" above it names F454

### Requirement: Card-era rows keep the card check's verdict
A release commit from before the day this change was built SHALL pass for a row that the card check passed on that
day (the card-era list in plan_check.py, made by the replay of the real release range).

#### Scenario: A card-era row
- **WHEN** a release ships a commit from before this change that names R-1060, a row with a card and no plan, and the
  card check passed R-1060 on the replay day
- **THEN** the release check passes it and notes "Card era: R-1060 passed the card check"

#### Scenario: A card-era row the card check refused
- **WHEN** a release ships a commit from before this change naming a row the card check refused on the replay day
- **THEN** the release check judges it by its plans and refuses it without a passing verify.md

### Requirement: A switched-off feature keeps its switch-off proof
A plan whose feature ships switched off SHALL hold the Gate line "Switch off: <platform> <path>:<line> <NAME> = false".
The release check SHALL count it as switched off only when that whole line is in the release commit, a file the
row's release commits changed reads NAME, and this version's What's new does not name the row.

#### Scenario: The switch is off
- **WHEN** the line holds at the release commit and a changed file reads the switch
- **THEN** the unverified plan does not block the release

#### Scenario: The switch was turned on
- **WHEN** the release commit has "NAME = true" at that line
- **THEN** the release check refuses the row as not proven

#### Scenario: A switched-off feature in the What's new
- **WHEN** this version's What's new names a row whose plan ships switched off
- **THEN** the release check refuses: "<row>: switched off, but this version's What's new announces it"

### Requirement: Cards and their checks are retired
No check SHALL read or ask for a change card (docs/changes/*.json) after this change. The old card files SHALL stay
as read-only history. The red-main hook SHALL keep only its red-main part.

#### Scenario: A push with no card
- **WHEN** a land/ branch has app commits and no card
- **THEN** no check asks for a card

#### Scenario: still works: a push to a red main
- **WHEN** main's build check is red and a chat pushes to main without a red fix
- **THEN** the red-main hook refuses, as before

### Requirement: The gap register has 6 families
Every row of the gap register SHALL start its "Gap type" cell with one of OLD-TEST, NEW-TEST, FLOW-STEP, CHECKER,
CLOUD or PAPERWORK. The plan guard and the lost-time hook SHALL count a register row only when it does.

#### Scenario: A row with a family
- **WHEN** a chat adds a row "FLOW-STEP (tile hidden behind a shut row)" naming its change
- **THEN** the plan guard counts it

#### Scenario: A new type name
- **WHEN** a chat adds a row whose Gap type is "TILE-HIDDEN" or "CHECKER-WRONG"
- **THEN** the plan guard and the lost-time hook do not count it and say which 6 names are allowed

#### Scenario: The rewrite reads every row
- **WHEN** the register holds rows with 8, 7, 6 or 5 cells, tables split by blank lines, and cells that join two
  names with "+"
- **THEN** the rewrite gives every row a family (a "+" cell takes its first name's family) and stops on none

### Requirement: The lost-time page is made from the fault log
docs/TIME-LOST/time-lost-to-faulty-tests.md SHALL be the exact output of `time_lost_page.py --write` from the fault
log. The build check and the push check SHALL fail when the page differs.

#### Scenario: A new fault row
- **WHEN** a push adds a WRONG_TEST row and does not rebuild the page
- **THEN** the check fails and names the command to rebuild it

#### Scenario: A hand edit of the page
- **WHEN** a push edits the page by hand
- **THEN** the check fails the same way

### Requirement: Framework changes freeze for 7 days
For 7 days from the freeze date in docs/qa/framework-freeze.json on main, the robot and the push check SHALL hold
every land/ branch that changes a framework file (a .py or .sh file under scripts/ci, scripts/githooks or
scripts/audit, or a workflow file), unless its newest commit says "Fixes faulty red: TF-<n>" for a WRONG_TEST or
CHECKER row that the branch itself adds, or holds a line 'Freeze exempt: "<his words>" (<date>)'.

#### Scenario: In the freeze
- **WHEN** land/new-lint changes scripts/ci/new_lint.py on day 3 of the freeze
- **THEN** the robot holds it: "held: framework changes are frozen until <date>"

#### Scenario: A proven faulty test fix
- **WHEN** the branch adds row TF-180 (WRONG_TEST) and its newest commit says "Fixes faulty red: TF-180"
- **THEN** the robot does not hold it for the freeze

#### Scenario: An old fault row number
- **WHEN** a branch's newest commit says "Fixes faulty red: TF-150" and TF-150 was already on main
- **THEN** the robot holds it for the freeze

#### Scenario: A framework bug with no red run
- **WHEN** the newest commit holds 'Freeze exempt: "yes fix the robot landing bug now" (2026-12-23)'
- **THEN** the robot does not hold it and its log prints that line

#### Scenario: still works: a feature branch that registers a new UAT part
- **WHEN** a feature branch adds apps/mobile/qa/uat-rel-f438a-pick.yaml and its part in apps/mobile/qa/run-device-qa.sh
- **THEN** the robot does not hold it for the freeze

#### Scenario: still works: a feature branch with data files
- **WHEN** a feature branch changes apps/mobile/src/ and a baseline file under scripts/ci/fixtures/
- **THEN** the robot does not hold it for the freeze

### Requirement: After the freeze, framework changes land once a week
After the freeze, the robot and the push check SHALL hold a land/ branch that changes a framework file unless it is
land/framework-<yyyy>-w<ww> of the current ISO week, its newest commit subject starts with "Weekly framework batch
<yyyy>-W<ww>", and no batch of that week has landed on main. The two freeze exceptions SHALL still apply.

#### Scenario: After the freeze
- **WHEN** land/framework-2027-w01 changes scripts/ci/ in ISO week 2027-W01 and its newest subject starts with
  "Weekly framework batch 2027-W01"
- **THEN** the robot does not hold it

#### Scenario: Another branch name
- **WHEN** land/new-lint changes scripts/ci/new_lint.py after the freeze
- **THEN** the robot holds it: "held: framework changes land once a week on land/framework-<yyyy>-w<ww>"

#### Scenario: A second batch in one week
- **WHEN** main already has a commit whose subject starts with "Weekly framework batch 2027-W01" and another
  land/framework-2027-w01 branch comes
- **THEN** the robot holds it until the next week's branch

## MODIFIED Requirements

### Requirement: Runs carry the change key, and a clean rebase keeps it
The robot SHALL start each item on the branch with the input `key` = the first 12 characters of the stable patch-id
of the branch's diff from its merge-base with main. qa-device.yml, ios.yml and qa-journeys.yml SHALL end their run
name with ` [land <key>]` when `key` is set, and SHALL keep their run name unchanged when it is empty. The robot SHALL
count only runs whose title is exactly the item's title, except a kept whole run (lean-enforce: a whole round older
than 30 minutes finishes).

#### Scenario: A clean rebase
- **WHEN** the robot rebases a branch onto newer main and the branch's own diff stays the same
- **THEN** the key is the same and the phone runs already done still count

#### Scenario: The owner pushes a fix
- **WHEN** the branch owner pushes a new commit that changes the branch's diff
- **THEN** the key changes, the robot cancels the old-key runs still going (except a kept whole run), and starts new runs

#### Scenario: still works: runs started by hand or by the nightly
- **WHEN** the nightly starts qa-device.yml on main with profile owner and no key
- **THEN** its run name is exactly "Device QA (owner phone, api 34)" and the release check reads it as before

### Requirement: The pre-flight after landing does not repeat the branch runs
qa-autostart.yml SHALL start phone runs only for a version bump: the whole round on both phones and the journeys. It
SHALL have no pre-flight mode, and a phone-test file change on main SHALL start nothing.

#### Scenario: The robot lands a flow change
- **WHEN** the robot lands a branch that changed apps/mobile/qa/f-test.yaml and starts qa-autostart.yml with live true
- **THEN** no qa-device.yml run starts and the summary says "Nothing started"

#### Scenario: still works: a version bump
- **WHEN** the robot lands land/release-0.86.0 and starts qa-autostart.yml with live true
- **THEN** the whole round starts on both phones and the journeys start, as before
