# Spec Delta

## Purpose

Keeps the system map that plans read current without anyone remembering: a weekly robot rebuilds what a script can
make from the code and lists what still needs a person. No member, gym or HQ screen is involved, so user states such
as new, signed out, unverified or offline do not apply; the readers are planning sessions and the GitHub robots.

## ADDED Requirements

### Requirement: The map's script-made parts are rebuilt every week, on demand and after map edits
The System map job SHALL run every Monday at 04:00 India time, when started by hand, and after a push to main that
changes the map's features, its journeys or the tool. On main it SHALL build from the newest main and, when the
connection index or the gap list changed, push them to land/system-map and start the build check there. It SHALL open
no pull request.

#### Scenario: A Monday run with something new lands through the robot
- **WHEN** the Monday run finds that the connection index or the gap list differs from main
- **THEN** it pushes one commit holding only those map files to land/system-map, starts the build check on it, and
  its run summary says it pushed and that the landing robot lands it once the build check passes

#### Scenario: A plan's map edit on main starts a rebuild
- **WHEN** a push to main, or a branch the landing robot lands on main, changes the map's features or journeys
- **THEN** the job runs on main within minutes and replaces any waiting map branch with one built from that main

#### Scenario: A run with nothing new pushes nothing
- **WHEN** the job runs on main and the rebuilt files are identical to main
- **THEN** it pushes nothing, deletes a waiting land/system-map if there is one, and its run summary says the map is
  already current

#### Scenario: Main moves during a run
- **WHEN** main gets a new commit while a run is building
- **THEN** before pushing, the run fetches main again and builds again from the new main, so the pushed branch always
  starts from the newest main

#### Scenario: A dry run shows the result and pushes nothing
- **WHEN** someone starts the job by hand with dry set to true
- **THEN** it builds the gap list, shows the counts and the files that need a person in its run summary, keeps the
  built files as a download of the run, and pushes nothing

#### Scenario: A run away from main never pushes
- **WHEN** a push to a land/ branch changes the gap list tool, its tests, the connection index script, the job, the
  map's features or its journeys
- **THEN** the job runs dry on that branch: it runs the tests, builds the files and shows them, and pushes nothing

#### Scenario: A scheduled or robot-started run is not dry
- **WHEN** the job starts on main from the schedule or from the landing robot, with no dry value
- **THEN** it runs as a real run that may push

#### Scenario: Two starts never overlap
- **WHEN** a second run starts while one is running
- **THEN** the second waits for the first to finish, and neither is cancelled

#### Scenario: Running it again reads the current main
- **WHEN** someone runs the job again after main moved on
- **THEN** it builds from the new main, never from an earlier run's files

#### Scenario: A broken tool stops before writing anything
- **WHEN** the gap list tool's tests fail at the start of a run
- **THEN** the run is red, names the failed test, and writes and pushes nothing

### Requirement: The connection index matches the map's own features and journeys
The job SHALL rebuild the connection index (which journeys share data and code) with the existing audit script, from
the features and journeys of the commit it builds, in the same format plans and audit tools already read.

#### Scenario: The rebuilt connection index is current
- **WHEN** a run rebuilt the connection index
- **THEN** the audit script's own check reports it up to date against the features and journeys of that commit

### Requirement: The gap list names every app code file the map does not know
The gap list SHALL name every tracked app code file that no map row names in its entry list: member app, its build
plugins, native modules, watch app, gym panel, website, HQ, server Workers and their settings, shared packages,
database changes, server functions, build robots and their actions. Each one SHALL be marked "linked" with the
features found and how, or "needs a person" with the reason.

#### Scenario: His case: the December sign-up files are listed with their likely features
- **WHEN** the map does not name the December sign-up files (the gym-first sign-up step and the WhatsApp verify step)
  but names the screens that use them
- **THEN** the gap list marks each one "linked" with the features of the nearest mapped screens that use it, ranks a
  screen's own features above those of a root layout that imports everything, names those screens, and says how
  many steps away they are

#### Scenario: A file the map knows is never listed
- **WHEN** a map row names a file in its entry list, with or without a line number or line range
- **THEN** that file is not in the gap list

#### Scenario: A file named only in a feature's sources is linked to that feature
- **WHEN** a map row names a file only in its sources, not in its entry list
- **THEN** the gap list marks it "linked" through the map's own sources, with that row's features, before any import
  link

#### Scenario: A row marked not a feature is never offered as a link
- **WHEN** the nearest mapped file that uses an unknown file is named only by rows marked not a feature
- **THEN** those rows are not offered as its features, and the search goes on to the files that use that file

#### Scenario: Tests, build output and installed packages are never listed
- **WHEN** a file is a test, a test helper folder, build output or an installed package
- **THEN** that file is not in the gap list and never counts as a file that uses another file

#### Scenario: A new router screen is linked through the paths that open it
- **WHEN** a screen file the router opens by its path is not in the map and another file uses that path (for example
  router.push to it or a link to it)
- **THEN** the gap list links the screen to the features of the nearest mapped files that use the path

#### Scenario: A server function is linked through the calls that use it
- **WHEN** a server function is not in the map and app code calls it by its name
- **THEN** the gap list links it to the features of the nearest mapped files that call it

#### Scenario: A file nothing uses needs a person, with the reason for its kind
- **WHEN** no app code imports, opens, calls or links a file the map does not know
- **THEN** the gap list marks it "needs a person" with a reason for its kind: a router layout, a router screen no
  file opens by path, a server function nothing calls, a build plugin, a build robot, a Kotlin, Java or Swift file,
  or plain "no app code imports it"

#### Scenario: A file whose users are unknown too needs a person
- **WHEN** the files that use an unknown file are not in the map either, up to four steps away
- **THEN** the gap list marks it "needs a person" with the reason that the files using it are not in the map either

#### Scenario: A database change is linked through a shared function or its rarest shared table
- **WHEN** a database change the map does not know defines, changes or drops a function, or creates, changes or
  writes a table or view, that a database change the map knows also does, in the same database
- **THEN** the gap list links it through the shared functions if there are any, otherwise through the shared tables
  touched by the fewest mapped database changes, and names them

#### Scenario: Aliases, reads, comments and trigger calls never link database changes
- **WHEN** a database change only reads a table, names it through an alias, mentions it in a comment, or calls a
  function from a trigger
- **THEN** none of those count as shared, and with nothing else shared it "needs a person" with the tables and
  functions it touches

#### Scenario: A map row that points at a missing file is listed
- **WHEN** a map row names a file that is no longer in the code
- **THEN** the gap list lists that file under the gone files with the features that name it, and the new name when
  the history shows it was renamed

#### Scenario: Shared code used everywhere shows its top features and a count
- **WHEN** a linked file reaches more than 25 features
- **THEN** the gap list shows the 25 highest-ranked features and the total count

#### Scenario: Files that use each other in a loop are handled
- **WHEN** two unknown files use each other and nothing else uses them
- **THEN** the run ends normally and both are marked "needs a person"

### Requirement: The gap list is the same for the same code
The gap list SHALL be built only from the code and the map, sorted, with no date or run number in it, so the same
commit always gives the same bytes. The tool SHALL have a check mode that writes nothing and fails when either gap
list file is out of date.

#### Scenario: Same code, same gap list
- **WHEN** the tool runs twice on the same commit
- **THEN** both runs write identical files, so a week with no code change makes no commit

#### Scenario: The check mode finds an out-of-date gap list
- **WHEN** the check mode runs after a new app code file was added and the gap list was not rebuilt
- **THEN** it writes nothing and exits with a failure that names the file that would change

### Requirement: The job never writes the parts that need judgement
The job SHALL NOT change the map's features, the files each feature names, journeys, data rows or findings.

#### Scenario: A run leaves the judged map untouched
- **WHEN** a run pushes a map commit
- **THEN** that commit changes only the connection index, gaps.json and GAPS.md

### Requirement: The gap list tool is tested on every push
The build check SHALL run the gap list tool's tests on every push, in seconds and with their own sample files only.

#### Scenario: A broken gap list tool turns the build check red
- **WHEN** a push breaks the gap list tool so one of its tests fails
- **THEN** the build check's gap list step is red, so the landing robot never lands that commit

### Requirement: Each plan sees the gap
The impact scan that every plan runs SHALL read the gap list when the repo has one. Its header SHALL say how much of
the app code the map knows and when the map rows and the gap list last changed. For a changed file, the map's own
rows SHALL win; a file the map does not know SHALL show its links or why it needs a person.

#### Scenario: A changed file the map does not know shows its links
- **WHEN** a plan scans a changed file that the gap list marks "linked"
- **THEN** the scan says the file is not in the map, shows the linked features with their journeys and how they were
  found, and asks the planner to confirm them and add the file to the map

#### Scenario: A changed file that needs a person says why
- **WHEN** a plan scans a changed file that the gap list marks "needs a person"
- **THEN** the scan says the file is not in the map and gives the reason from the gap list

#### Scenario: The map's own rows win over the gap list
- **WHEN** features.json names a file that an older gap list still lists
- **THEN** the scan shows the features from features.json and ignores the gap list for that file

#### Scenario: The scan header shows coverage and both dates
- **WHEN** a plan runs the impact scan on a repo with a gap list
- **THEN** the first lines say how many app code files the map knows, how many more are linked, how many need a
  person, when the map rows last changed and when the gap list was rebuilt

#### Scenario: A repo copy without a gap list still scans
- **WHEN** a plan runs the impact scan on an older copy that has no gap list
- **THEN** the scan runs as before, with no error

### Requirement: Neighbours keep working
The build check, the laptop pre-push check, the build check's scope sorting, the landing robot, the impact scan, the
audit tools, the release gate and the legal data-flow test SHALL keep working as before this change.

#### Scenario: still works: build check on every push
- **WHEN** this change's branch and the map branch run the build check
- **THEN** every step that passed on main before passes, and the only new step is the gap list tests

#### Scenario: still works: laptop pre-push check
- **WHEN** someone pushes from the laptop and the pre-push hook runs every quick step of the build check
- **THEN** the new gap list tests run in seconds and need no network

#### Scenario: still works: scope sorting of pushes
- **WHEN** the scope guard reads the build check for docs paths
- **THEN** it finds no new docs path, so map edits stay paperwork and keep their light build check

#### Scenario: still works: other land branches land
- **WHEN** the landing robot sweeps while land/system-map waits
- **THEN** it lands, rebases or holds every other land/ branch by the same rules as before

#### Scenario: still works: impact scan for files the map knows
- **WHEN** a plan scans a file the map knows after a weekly run
- **THEN** the scan shows its features and journeys as before

#### Scenario: still works: audit tools read the same format
- **WHEN** an audit tool reads the rebuilt connection index
- **THEN** it finds the same keys and row shapes as before, because the same unchanged script made it

#### Scenario: still works: release gate on main
- **WHEN** the map branch lands on main
- **THEN** main's newest commit has a build check: the land branch's own green run when main had not moved, or the
  run the robot starts on main when it rebased the branch over paperwork

#### Scenario: still works: legal data-flow test
- **WHEN** the legal data-flow test reads the map's findings after a weekly run
- **THEN** it reads the same findings file, because the job never writes it
