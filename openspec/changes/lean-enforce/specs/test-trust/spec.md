# Spec Delta: test-trust (lean-enforce)

## ADDED Requirements

### Requirement: A plan lists the phone tests that read what it changes
A plan whose tasks change files under apps/mobile/ or apps/dashboard/ SHALL hold the section "## Flows that read what
this change touches" in tasks.md, made by `flows_to_check.py --plan --files <those files>` (its "Made by:" line
kept). The plan guard SHALL refuse a code edit or commit of that change while the section is missing.

#### Scenario: A screen change with flows that read it
- **WHEN** a plan's tasks change apps/mobile/src/components/workout/BodyPartCard.tsx and the planner runs the script
- **THEN** the section lists every Android and iPhone flow that reads that screen's words, ids or route, with its part

#### Scenario: A plan without the section
- **WHEN** a chat edits an app file for a change whose tasks.md has no "## Flows that read what this change touches"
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
Before the test app build on a preview/ branch publishes its link, every Android flow that is new, changed or reads
what the branch changed SHALL have a clean try-out record at this change key on both profiles, owner and default.
Otherwise the build SHALL fail before the link. The newest commit's line "Preview parts: none: <reason of 4 or more
words>" SHALL let it pass, and the summary SHALL print that line.

#### Scenario: The F438 replay
- **WHEN** the gate runs on the F438 branch diff before commit 2d41f2ca9
- **THEN** it refuses and names flows of parts C, E, F, I, LINK1 and LINK2

#### Scenario: All changed screens tried
- **WHEN** every such flow has a clean try-out record at this change key on owner and default
- **THEN** the build publishes the link and the summary says "Every phone test that reads what this branch changed
  has a clean try-out on this code."

#### Scenario: Nothing to try
- **WHEN** no Android flow is new, changed or reads what the branch changed
- **THEN** the build publishes the link and the summary says "none: no phone test reads what this branch changed"

#### Scenario: The try-out store cannot be read
- **WHEN** the gate cannot fetch the try-out results
- **THEN** the build fails before the link and says "cannot read try-out results"; the push check lets the push
  through and says so

#### Scenario: still works: the combined test app branch
- **WHEN** a chat pushes preview/onboarding-1a-1b
- **THEN** the same gate runs on its diff from main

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
failed-step signature, run minutes and next free number, then signs the row. The fault-log check SHALL refuse a row
numbered above the last hand-written row without a valid sign.

#### Scenario: A row added by the command
- **WHEN** a chat runs the add command with a red run id, a verdict, a cause and the other fields
- **THEN** the row is written with "sig" and the check passes

#### Scenario: A hand-written row
- **WHEN** a chat writes a new row into the log by hand
- **THEN** the check fails: "written by hand: add fault rows with python3 scripts/ci/test_faults.py add"

#### Scenario: A run that is not red
- **WHEN** the add command gets a run id that ended green
- **THEN** it refuses and names the run's result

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
When a new push changes a branch's change key, the robot SHALL keep a whole Android run of the old key that started
more than 30 minutes ago if the new push's own change touches 12 or fewer parts, is not broad and edits no
phone-test tool. That run, if green, and a partial run of the new push's parts SHALL count as the whole item.

#### Scenario: A small fix during a long round
- **WHEN** a whole owner-phone run started 76 minutes ago and the new push changes one flow of part u12
- **THEN** the robot keeps the run, starts "Device QA (partial u12, api 34, profile owner) [land <new key>]", and lands
  when both are green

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
- **THEN** the build check fails and says to list the row on the plan's "Rows:" line

#### Scenario: still works: paperwork commits
- **WHEN** a commit changes only docs/, openspec/ or *.md files
- **THEN** it needs no row, as before

### Requirement: A release refuses an unproven plan
For every row named by an app commit that ships in a release (and every row its What's new names), each plan that
lists the row SHALL be archived, or have a verify.md with at least one PASS row and no NOT BUILT, FAIL or PENDING row,
or be proven switched off. Otherwise the release check SHALL refuse.

#### Scenario: A verified plan
- **WHEN** a release ships commits naming F438 and both F438 plans are archived
- **THEN** the release check passes them

#### Scenario: An unverified plan
- **WHEN** a release ships a commit naming R-1091 and the landing-train plan has no verify.md
- **THEN** the release check refuses: "R-1091: code is in this release but plan landing-train is not proven: no verify.md"

#### Scenario: A row no plan lists
- **WHEN** a release ships a commit naming a row that no plan lists
- **THEN** the release check refuses and names the row

#### Scenario: still works: the What's new names
- **WHEN** a What's new line of this version has no row in the comment above it
- **THEN** the release check refuses, as before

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
- **WHEN** a chat adds a row whose Gap type is "TILE-HIDDEN"
- **THEN** the plan guard and the lost-time hook do not count it and say which 6 names are allowed

### Requirement: The lost-time page is made from the fault log
docs/TIME-LOST/time-lost-to-faulty-tests.md SHALL be the exact output of `time_lost_page.py --write` from the fault
log. The build check and the push check SHALL fail when the page differs.

#### Scenario: A new fault row
- **WHEN** a push adds a WRONG_TEST row and does not rebuild the page
- **THEN** the check fails and names the command to rebuild it

#### Scenario: A hand edit of the page
- **WHEN** a push edits the page by hand
- **THEN** the check fails the same way

### Requirement: Framework changes freeze for 7 days, then land once a week
For 7 days from the freeze date in docs/qa/framework-freeze.json on main, the robot SHALL hold every land/ branch that
changes a framework file, unless its newest commit says "Fixes faulty red: TF-<n>" for a WRONG_TEST or CHECKER row.
After the freeze, it SHALL hold such a branch unless its name is land/framework-<yyyy>-w<ww> of the current ISO week.

#### Scenario: In the freeze
- **WHEN** land/new-lint changes scripts/ci/new_lint.py on day 3 of the freeze
- **THEN** the robot holds it: "framework changes are frozen until <date>"

#### Scenario: A proven faulty test fix
- **WHEN** the branch's newest commit says "Fixes faulty red: TF-180" and TF-180 is a WRONG_TEST row
- **THEN** the robot does not hold it for the freeze

#### Scenario: After the freeze
- **WHEN** land/framework-2027-w01 changes scripts/ci/ in ISO week 2027-W01
- **THEN** the robot does not hold it for the freeze

#### Scenario: still works: a feature branch with data files
- **WHEN** a feature branch changes apps/mobile/src/ and a baseline file under scripts/ci/fixtures/
- **THEN** the robot does not hold it for the freeze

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
