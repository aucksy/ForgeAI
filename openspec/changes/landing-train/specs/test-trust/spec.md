# Spec Delta

## Purpose

A red phone run must mean a real bug, and a waiting branch must not depend on a timer that does not fire. This
change lets the app's normal "server did not answer" line pass in a part that passed, names known faulty lines,
re-runs a land/ branch's red Android phone run (qa-device.yml) that has no app-bug row once by itself, wakes the
landing robot while work waits (and when a release pause ends), lets iPhone runs start the fix-me list when they end,
and records who cancelled a robot phone run and why. No rule of this change relies on the outage alarm
(watch.yml): its repair (F442) is in his backlog by his words ("Put the outage alarm to backlog. We'll think about
it."), and this change neither builds it nor depends on it. Requirements whose names end in "(today)" write down how the robot,
the scan, the labeller and the fault log work now, in words that stay true after this change.

User states (new, returning, signed out, unverified, verified, paused, request pending, plan expired, no gym, offline,
slow network, app killed mid-step, second phone) do not apply: this changes the test robots in GitHub Actions and one
hook on his laptop, and no member, owner, staff, trainer or HQ screen changes. The readers are the owner as tester,
the build chats and the robots. The robots' own states (each decision against each phone verdict, each red-label mix)
are in the decision tables.

## ADDED Requirements

### Requirement: Phone gate before landing (today)
The landing robot SHALL land a land/ branch only when its code checks passed and every phone item the branch touches
(Android phone runs on the default and owner profiles, journeys, iPhone runs) passed for the branch's change key. It
SHALL never take a preview/ branch.

#### Scenario: a phone item still runs
- **WHEN** a branch's code checks passed and one of its phone items still runs
- **THEN** the robot waits and does not land the branch

#### Scenario: every phone item passed
- **WHEN** a branch's code checks passed and every phone item it touches passed for its change key
- **THEN** the robot lands it

#### Scenario: a phone item is red
- **WHEN** one of a branch's phone items failed
- **THEN** the robot does not land the branch and reports the red item with its run

#### Scenario: a branch that touches no phone tests
- **WHEN** a branch changes nothing a phone test reads
- **THEN** the robot lands it once its code checks pass

#### Scenario: main moves while the phone tests run
- **WHEN** main moves while a branch's phone items run
- **THEN** the robot rebases the branch onto main and runs its code checks again
- **AND** a clean rebase keeps the change key, so phone runs for that key still count

#### Scenario: a phone run for a stale key
- **WHEN** a robot phone run belongs to a change key the branch no longer has
- **THEN** the robot cancels that run itself, logs the cancel, and never counts the run for the branch

#### Scenario: a preview branch
- **WHEN** a preview/ branch is pushed
- **THEN** the robot never takes it

### Requirement: Release phone gate (today)
A v* release SHALL need a passing whole API 34 phone run on both profiles (default and owner) on the tagged commit or
its parent. A partial run SHALL never count as a whole one.

#### Scenario: a whole run passed on the parent
- **WHEN** a v* tag's parent commit has a passing whole API 34 run on both profiles
- **THEN** the release phone gate passes

#### Scenario: only a partial run passed
- **WHEN** the tagged commit and its parent have only a partial phone run that passed
- **THEN** the gate does not count it as a whole run, and the release does not pass the gate on it

### Requirement: Crash scan (today)
The crash scan SHALL fail a phone test piece on every tagged error line that no rule excuses, as a "CAUGHT ERROR"
finding. It SHALL excuse an offline part's expected lines in that part's own log. A crash, a native crash or an ANR
SHALL always fail.

#### Scenario: an error line no rule excuses
- **WHEN** a part's log holds a tagged error line that no rule excuses
- **THEN** the scan writes "CAUGHT ERROR (<part>): <line>" and the test piece is red

#### Scenario: an offline part's expected line
- **WHEN** an offline part's own log holds a line its expected-error rule names
- **THEN** the scan excuses that line in that log

#### Scenario: a crash
- **WHEN** any log of the piece holds a crash, a native crash or an ANR
- **THEN** the piece fails, whatever any rule excuses

### Requirement: Red labeller (today)
The red labeller SHALL give every red row one label (APP BUG, WRONG TEST, CLOUD MACHINE or UNKNOWN) with a why and its
evidence line. A crash-scan finding SHALL read "APP BUG crash scan" unless it matches a known faulty line. Its 4
callers (Android phone runs, iPhone runs, journeys, the re-run robot) SHALL get the same labels.

#### Scenario: a crash-scan finding
- **WHEN** a red run's scan holds a "CAUGHT ERROR" finding that matches no known faulty line
- **THEN** the labeller's row reads "APP BUG crash scan", with the finding as its evidence

#### Scenario: every caller gets the same labels
- **WHEN** qa-device.yml, ios.yml, qa-journeys.yml or qa-cloud-retry.yml labels a red
- **THEN** it gets one of the same 4 labels, with a why and the evidence line

### Requirement: Robot wake paths (today)
The landing robot SHALL start a sweep on a push to a land/ branch, at the end of a watched run (code checks, Android
phone runs, iPhone runs, journeys), on its GitHub timer and on a manual start. One robot run SHALL go at a time, each
limited to 30 minutes. Every robot-started run SHALL end with the tell-robot job, which wakes the robot.

#### Scenario: a watched run ends
- **WHEN** a robot-started phone run of a land/ branch ends
- **THEN** its tell-robot job starts a robot sweep

#### Scenario: a wake while a sweep runs
- **WHEN** a wake comes while a sweep runs
- **THEN** the new sweep waits until the running one ends, and the running sweep is never cancelled

#### Scenario: the timer is a last net
- **WHEN** the robot's 15-minute GitHub timer is due
- **THEN** GitHub may not start it (24 runs ever against about 600 due, counted 18 Dec 2026), so no robot rule relies
  on it

### Requirement: A robot phone run cancelled with no name (today)
When a robot phone run is cancelled with no cancel record and no failed job, the robot SHALL start that phone item
again the first time and SHALL fail it the second time ("cancelled twice"). A cancelled run with a failed job SHALL
count as red.

#### Scenario: the first cancel
- **WHEN** a robot phone run of a land/ branch is cancelled with no record and no failed job
- **THEN** the robot starts that phone item again

#### Scenario: the second cancel
- **WHEN** the same phone item is cancelled that way a second time
- **THEN** the robot fails the item as "cancelled twice" and reports it

#### Scenario: a cancel after a failed job
- **WHEN** a cancelled robot phone run already had a failed job
- **THEN** the robot counts the item as red, not as cancelled

### Requirement: Fault and time-lost rows (today)
Every red caused by a test or its setup SHALL get a fault-log row and a time-lost row the same day; a real app bug
SHALL go to the tracker instead. A row that is not CLOUD SHALL name its fix commit and its lock (a commit, or
owed:R-n). Fault ids SHALL stay unique, and the time-lost guard SHALL not pass while a faulty-test row has no
time-lost row.

#### Scenario: a faulty-test red
- **WHEN** a phone run goes red because a test or its setup was wrong
- **THEN** a fault row and a time-lost row are added that day

#### Scenario: a real app bug
- **WHEN** a red is a real app bug
- **THEN** it gets a tracker row and no time-lost row

#### Scenario: a row with no fix or no lock
- **WHEN** a WRONG_TEST row has no fix commit or no lock
- **THEN** the fault-log check reports the row as a problem

#### Scenario: a faulty-test row with no time-lost row
- **WHEN** a faulty-test row's id is not in the time-lost file
- **THEN** the time-lost guard does not pass until the row is added

### Requirement: Re-run robot (today)
The re-run robot SHALL re-run a red phone run's failed jobs at most once and SHALL never hide a red. On a branch that
is not a land/ branch it SHALL re-run only when every red row is CLOUD MACHINE, and it SHALL give the reason whenever
it does not re-run.

#### Scenario: a cloud-machine red on main
- **WHEN** a phone run on main ends red and every red row is CLOUD MACHINE
- **THEN** the re-run robot re-runs its failed jobs once

#### Scenario: a faulty-test red on main
- **WHEN** a phone run on main ends red with a WRONG TEST row
- **THEN** the re-run robot does not re-run it and gives the reason

#### Scenario: a later attempt
- **WHEN** attempt 2 of a run ends red, on any branch
- **THEN** the re-run robot does not re-run it again

### Requirement: The app's server fallback line passes in a part that passed
The crash scan SHALL treat a line as a server fallback, not a finding, only when it is the app's exact line for one
of our two server addresses failing with "no answer", moving to the other address or Supabase's own for 10 minutes,
and it is in the log of a part that passed. It SHALL show such a line as "SERVER FALLBACK (<part>): <line>". The
expected-error rule SHALL be checked first.

#### Scenario: the fallback line in a part that passed
- **WHEN** a passed part's log holds '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer);
  https://forgeai.aakashpahuja.in/sb for 10 minutes'
- **THEN** the scan shows it as "SERVER FALLBACK (<part>): <line>" and adds no finding

#### Scenario: the other wordings the app writes
- **WHEN** the line starts from https://forgeai.aakashpahuja.in/sb, says "no answer in 10 s", or moves to "Supabase's
  own" (with or without a backslash before the apostrophe)
- **THEN** the scan allows it the same way

#### Scenario: the 17 Dec reds that had only fallback lines
- **WHEN** the scan reads part INV of run 50012002281 (1 line), part UATR630SHORT of run 50036724269 (1 line) and part
  UATR878D of run 50056730557's 8-uat-e piece (1 line), each a part that passed
- **THEN** each piece is clean

#### Scenario: an answer without the gym server's stamp
- **WHEN** the line says our server address failed with "answer 503 without the gym server's stamp"
- **THEN** the scan writes a "CAUGHT ERROR" finding, because that is a real Worker or Cloudflare fault

#### Scenario: an address that is not ours
- **WHEN** the same wording names any address but our two
- **THEN** the scan writes a "CAUGHT ERROR" finding

#### Scenario: the database call rejected line
- **WHEN** a part's log holds "'[ForgeErr] start/account' NativeDatabase.prepareAsync rejected"
- **THEN** the scan writes a "CAUGHT ERROR" finding; this change does not excuse it, and it has its own tracker row as
  a possible app bug

#### Scenario: the fallback line in a part that failed
- **WHEN** a failed part's log holds the exact fallback line
- **THEN** the scan keeps the line in that part's findings, and the labeller writes it as its own row kind: "INFO:
  server fallback line in a failed part (not the cause): <line>"
- **AND** that row is never WRONG TEST, never makes a time-lost row and is never a reason to re-run; the part's own
  failure keeps its own label and decides the red

#### Scenario: negative: a failed part with a different caught error
- **WHEN** a failed part's log holds a "CAUGHT ERROR" line that is not the exact fallback line
- **THEN** the labeller never writes it as the INFO fallback row kind; it keeps its own label

#### Scenario: iPhone runs
- **WHEN** an iPhone run ends
- **THEN** nothing changes for it: its simulator-log check reads only crashes

### Requirement: A 3rd fallback event fails the test piece
The crash scan SHALL fail a test piece (one job) on its 3rd counted server fallback event with a "SERVER OR NETWORK
DOWN?" finding. An allowed line that contains "Fetch request has been canceled" SHALL never count (the count line lists
it). Other allowed lines 5 s or less apart SHALL be one event; a line with no readable time SHALL be one of its own.
The cap SHALL never rely on the outage alarm (watch.yml) firing.

#### Scenario: the outage alarm stays silent
- **WHEN** our servers stop answering for a whole test piece and the outage alarm does not fire
- **THEN** the piece's 3rd fallback event still fails it with "SERVER OR NETWORK DOWN?", and no test, task or proof of
  this change reads or waits for the outage alarm

#### Scenario: run 50056730557 (land/start-as-new-member, default phone, 4-workout)
- **WHEN** part UATGT holds 1 allowed line and part UATT74 holds 4 within 0.5 s, from both addresses and "Supabase's
  own"
- **THEN** every one of those lines contains "Fetch request has been canceled", so the scan counts 0 events and the piece
  is clean

#### Scenario: the 8 real fallback lines of 17 Dec
- **WHEN** the scan's test reads all 8 real allowed fallback lines kept from the 17 Dec runs (each contains "Fetch request
  has been canceled")
- **THEN** it counts 0 events, the piece is clean, and the count line lists all 8 as canceled lines

#### Scenario: negative: 3 events that were not canceled
- **WHEN** a piece's passed parts hold 3 allowed fallback lines that do not contain "Fetch request has been canceled",
  each more than 5 s from the next
- **THEN** the scan counts 3 events and the piece is red with "SERVER OR NETWORK DOWN?"

#### Scenario: a 3rd event
- **WHEN** a piece's passed parts hold allowed lines that do not contain "Fetch request has been canceled" in 3 groups,
  each more than 5 s from the next
- **THEN** the scan writes "SERVER OR NETWORK DOWN? (<part of the 3rd event>): <n> server fallback events in this test
  piece (at most 2 allowed): <first line of the 3rd event>" and the piece is red

#### Scenario: a line with no readable time
- **WHEN** an allowed line has no readable time at its head
- **THEN** it counts as an event of its own

#### Scenario: a piece that runs past New Year
- **WHEN** one piece holds allowed lines at 12-31 23:59:58 and 01-01 00:00:02
- **THEN** January counts as the next year, so the lines are 4 s apart and make one event

### Requirement: The final phone log excuses only what a part excused
In the final phone log, the crash scan SHALL excuse a line only when a part's own log excused the same entry (same
time, process id and text after the head) and the line itself matches the rule that part used; a matching head alone
SHALL never excuse it. An excused line SHALL show as "EXCUSED IN ITS PART (final logcat): <line>", and a fallback copy
SHALL join its part's event. Every other line SHALL fail; a crash, native crash or ANR SHALL never be excused.

#### Scenario: the two head forms
- **WHEN** the part's line has the head "12-17 21:11:40.983 W/ReactNativeJS(18853)" and the final log's copy has the
  head "12-17 21:11:40.983 18853 18901 W ReactNativeJS"
- **THEN** both give the same time, process id 18853 and text, so the final copy is excused

#### Scenario: a final-log line with no time or process id
- **WHEN** a final-log error line has no readable time or process id
- **THEN** it is never excused and stays a finding

#### Scenario: run 50036727912 (F408, owner phone, 8-uat-e)
- **WHEN** part UATF203 passed with 2 allowed fallback lines and the final phone log repeats both
- **THEN** both copies show as "EXCUSED IN ITS PART (final logcat)", and only UATPICS's "database call rejected" line
  fails

#### Scenario: run 49940420957 (land/flaky-fence, default phone, 2-gym-backup)
- **WHEN** the final phone logs of attempts 1 and 2 repeat 12 lines that U1014's own expected-error rule excused
- **THEN** there is no leak finding, and U1014 stays red for its own failure

#### Scenario: a final-log line that no part excused
- **WHEN** the final phone log holds an error line that no part's log excused
- **THEN** it still fails

#### Scenario: the same text at another time
- **WHEN** a passed part excused a fallback line at 21:11:40.983 and the final phone log holds the same text at
  21:11:45.000 (the same process)
- **THEN** the final copy fails as "CAUGHT ERROR (final logcat)", because no part excused that entry

#### Scenario: the same text from another process
- **WHEN** a passed part excused a fallback line of process 18853 and the final phone log holds the same text at the
  same time from process 19999
- **THEN** the final copy fails as "CAUGHT ERROR (final logcat)"

#### Scenario: negative: a different error in the same millisecond
- **WHEN** a passed part excused a fallback line at 12-17 21:11:40.983 from process 18853 with tag ReactNativeJS, and
  the final phone log holds a different [ForgeErr] line with the same time, process id and tag
- **THEN** the different line is not excused, because it does not itself match the fallback pattern; it fails as
  "CAUGHT ERROR (final logcat)"

#### Scenario: the final copies count as events
- **WHEN** a passed part holds 2 allowed fallback lines 1 ms apart that do not contain "Fetch request has been canceled",
  and the final phone log repeats both
- **THEN** the scan counts 1 event (the copies join their part's event), and the piece is not red for server events

#### Scenario: a fallback line from a part that failed
- **WHEN** a failed part kept a fallback line as a finding and the final phone log repeats it
- **THEN** the final copy fails too, and the labeller writes it as the same "INFO: server fallback line in a failed
  part (not the cause)" row kind, never WRONG TEST and never a reason to re-run
- **AND** the scan marks the copy "CAUGHT ERROR (final logcat, copy of <part>)" only when its time, process id and
  text match that failed part's finding

#### Scenario: negative: a final-log fallback line with no matching failed part
- **WHEN** the final phone log holds a fallback line whose time, process id and text match no failed part's finding
  and no passed part excused it
- **THEN** it fails as "CAUGHT ERROR (final logcat)" and the labeller writes it as APP BUG, never as an INFO row

#### Scenario: a crash in the final log
- **WHEN** the final phone log holds a crash, a native crash or an ANR
- **THEN** it fails, whatever a part excused

### Requirement: The scan counts the server fallbacks it allowed
Every excused line SHALL stay in scan.txt and the run summary. After its findings or clean line, scan.txt SHALL say
"[qa] Server fallbacks: <n> (the app moved to its next address)", where n is the number of SERVER FALLBACK lines, or
"[qa] Server fallbacks: 0" when there are none.

#### Scenario: 2 allowed lines
- **WHEN** a piece's scan allows 2 fallback lines
- **THEN** scan.txt and the run summary list both, and scan.txt says "[qa] Server fallbacks: 2 (the app moved to its
  next address)"

#### Scenario: canceled lines in the count line
- **WHEN** a piece's scan allows 8 fallback lines and all 8 contain "Fetch request has been canceled"
- **THEN** scan.txt says "[qa] Server fallbacks: 8 (the app moved to its next address); 8 ended "Fetch request has
  been canceled" and do not count; counted events: 0"
- **AND** negative: when none of the allowed lines ends that way, the count line names 0 canceled lines and the
  counted events equal the events the scan found

#### Scenario: no allowed line
- **WHEN** a piece's scan allows no fallback line
- **THEN** scan.txt says "[qa] Server fallbacks: 0"

#### Scenario: the labeller skips the count line
- **WHEN** the labeller reads a scan.txt that holds the count line
- **THEN** it never reads the count line as a finding

### Requirement: Info-only checks show as INFO
The red labeller SHALL list a failed flow under an info-only folder (info-*) as "**INFO** (information only, never
fails the run): <flow>: <why>". It SHALL never make a red row or an UNKNOWN row for it.

#### Scenario: an info-only flow fails
- **WHEN** a flow under an info-* folder fails
- **THEN** the labeller lists it under INFO and adds no red row and no UNKNOWN row

#### Scenario: a flow outside info-* fails
- **WHEN** a flow under any other folder fails
- **THEN** the labeller labels it as before

### Requirement: Known faulty lines are named
A WRONG_TEST or CHECKER fault row MAY carry a "line" pattern. The red labeller SHALL relabel only "CAUGHT ERROR" rows
not from a failed part, matching them in file order against the line patterns of MAIN's fault log (never the
branch's copy); the first match SHALL make the row WRONG TEST with "known faulty test: TF-<n>: <old why>". No other
row SHALL be relabelled. A too-broad pattern SHALL be refused by the fault-log check and skipped by the labeller.

#### Scenario: how main's fault log is read
- **WHEN** the labeller needs the fault rows
- **THEN** it runs `git fetch --no-tags --depth=1 origin main` (in a full clone the same fetch without --depth) into
  FETCH_HEAD and reads `git show FETCH_HEAD:docs/qa/test-faults.jsonl`, once per run
- **AND** it never writes refs/remotes/origin/main and never turns a full clone shallow

#### Scenario: negative: the fetch of main is refused
- **WHEN** the fetch of main fails or FETCH_HEAD holds no docs/qa/test-faults.jsonl
- **THEN** the labeller takes the "main's fault log cannot be read" path below; it never falls back to the branch's own
  copy or to a stale origin/main

#### Scenario: the too-broad rules
- **WHEN** the fault-log check or the labeller reads a line pattern
- **THEN** it refuses it when it does not compile ("line must be a valid Python pattern"), does not start with
  `CAUGHT ERROR` ("line must start with CAUGHT ERROR: only caught-error rows can be relabelled"), holds fewer than 20
  plain characters once `.*?`, `.+?`, `.*`, `.+`, `\S+`, `\S*`, `\w+` and `[^)]*` are removed ("line is too broad: at
  least 20 plain characters"), or matches any line of scripts/ci/fixtures/real_app_errors.txt ("line also matches a
  real app error: <that line>")
- **AND** that file keeps at least 6 real rows in the labeller's why form: a CRASH (FATAL EXCEPTION), a NATIVE CRASH
  (Fatal signal 11), an ANR, a JS TypeError CAUGHT ERROR, F408's "database call rejected" CAUGHT ERROR line, and a
  CAUGHT ERROR whose server address is not ours

#### Scenario: a fallback hint in a part that failed
- **WHEN** a failed part keeps the exact fallback line as a "CAUGHT ERROR" finding
- **THEN** the labeller skips that row (it never reads "known faulty test: TF-<n>"); the row reads "INFO: server
  fallback line in a failed part (not the cause): <line>", with no time-lost row and no re-run
- **AND** the part's own failure keeps its own label

#### Scenario: negative: a matching row from a part that passed
- **WHEN** a "CAUGHT ERROR" finding of a part that passed matches a fault row's line
- **THEN** the labeller relabels it as before; only rows from failed parts are skipped

#### Scenario: a red that matches no known line
- **WHEN** a red row's why matches no fault row's line
- **THEN** the row keeps its label

#### Scenario: a crash or an ANR is never relabelled
- **WHEN** a fault row's line would match an "APP CRASH", "NATIVE CRASH" or "ANR" row's why
- **THEN** that row keeps APP BUG, because only "CAUGHT ERROR (" rows are read

#### Scenario: a branch adds its own line
- **WHEN** a land/ branch adds a fault row with a line to its own docs/qa/test-faults.jsonl
- **THEN** the labeller of that branch's runs does not use it until it is on main

#### Scenario: main's fault log cannot be read
- **WHEN** the labeller cannot read main's fault log (the fetch or git show fails, or the file is broken)
- **THEN** no row is relabelled, every row keeps its label, and the summary says "Known faulty lines: main's fault log
  could not be read; no row was relabelled."

#### Scenario: the re-run robot reads the same lines
- **WHEN** the re-run robot labels a red job from its log
- **THEN** it reads main's fault log with the same fetch into FETCH_HEAD and git show, which works in its sparse checkout of scripts/ci (its
  checkout step does not change), so its table names the same known faulty rows as the run's own labeller

#### Scenario: a pattern that does not compile
- **WHEN** a fault row's line is not a valid Python pattern
- **THEN** the fault-log check reports "line must be a valid Python pattern"

#### Scenario: a pattern that is too broad
- **WHEN** a fault row's line is `.*`, or `CAUGHT ERROR .*`, or a pattern that matches F408's "database call
  rejected" line in scripts/ci/fixtures/real_app_errors.txt
- **THEN** the fault-log check reports the matching problem ("line must start with CAUGHT ERROR: ...", "line is too
  broad: at least 20 plain characters" or "line also matches a real app error: <that line>"), and the labeller skips
  that row's line

### Requirement: A server-down finding says what to do next
The red labeller SHALL label a "SERVER OR NETWORK DOWN?" finding UNKNOWN, and its why SHALL end with the next step:
"; check app.mettleup.fit, then re-run: gh run rerun <id> --failed". The step SHALL not send anyone to the outage
alarm.

#### Scenario: a 3rd fallback event
- **WHEN** a piece is red with a "SERVER OR NETWORK DOWN?" finding
- **THEN** the labeller's row is UNKNOWN, and its why ends with "; check app.mettleup.fit, then re-run: gh run rerun
  <id> --failed"

#### Scenario: no outage alarm in the step
- **WHEN** the labeller writes that row
- **THEN** its why does not hold the words "outage alarm"

### Requirement: One fault row covers the 17 Dec server-fallback reds
The fault log SHALL carry one WRONG_TEST row for the whole server-fallback class, dated 2026-12-17, workflow
qa-device.yml, runs 49940420957, 50012002281, 50036724269, 50036727912 and 50056730557, cause
"test-flags-designed-app-line" and a "line" pattern for the class. Its fix SHALL be the allow rule's commit and its
lock the commit of the allow rule's tests.

#### Scenario: the row's id
- **WHEN** the row is added
- **THEN** its id is one more than the highest fault id on main and on every land/ branch at that moment (main tops at
  TF-137 on 18 Dec 2026, after flaky-fence and change 10 landed)

#### Scenario: the row's cause
- **WHEN** the fault-log check reads the row
- **THEN** "test-flags-designed-app-line" is a known test cause: "a phone-test scan rule failed a line the app writes
  by design (the server fallback); lock: the exact allow line and its test"

#### Scenario: the row's line pattern
- **WHEN** the labeller reads the row's line:
  `CAUGHT ERROR \([^)]*\): .*'\[ForgeErr\] our server address https://(app\.mettleup\.fit|forgeai\.aakashpahuja\.in)/sb failed \(no answer`
- **THEN** it compiles, it matches the fallback findings of runs 50012002281, 50036724269, 50036727912 and
  50056730557, and it never matches a "SERVER OR NETWORK DOWN?" row
- **AND** it passes the too-broad check: it starts with `CAUGHT ERROR \(`, is over 40 characters, and matches none of
  the real app-fault sample lines

#### Scenario: the row comes after the allow rule
- **WHEN** the row is committed
- **THEN** its fix and lock name the commits of the allow rule and of its tests, which come before it on the branch
- **AND** its time-lost row is in the same commit, and the time-lost guard passes

#### Scenario: the flaky-fence rows stay as they are
- **WHEN** the new row is added
- **THEN** TF-121 and TF-136 (the flaky-fence row first written as TF-124, renumbered when that change landed on
  18 Dec 2026) are not touched, and the new row's "what" says that run 50012002281 is also in TF-136 and run
  49940420957 also in TF-121, so the flaky-fence change's readers see the shared runs

#### Scenario: the database call rejected line is not in the row
- **WHEN** the row is added
- **THEN** the "database call rejected" line (UATR438B in run 49940420957, UATPICS in 50036727912, P2A in 50056730557)
  is not part of it; it stays red and has its own tracker row as a possible app bug

### Requirement: A red Android phone run on a land/ branch re-runs once by itself
The re-run robot SHALL re-run the failed jobs of a red Android phone run (qa-device.yml) on a land/ branch once,
within 900 s of the red, when no red row is APP BUG, every red job's log was read, the run is attempt 1, ended in
failure, has no newer run, and comes from this repo. An APP BUG red SHALL never re-run by itself. iPhone runs and
journeys SHALL keep today's rule (a re-run only when every red row is CLOUD MACHINE).

#### Scenario: what counts as a newer run on a land/ branch
- **WHEN** another run of the same workflow on the same land/ branch was created after the red run
- **THEN** it is newer when its "[land <key>]" change key differs from the red run's, or when its title without the
  "[land <key>]" tail equals the red run's (same profile, same parts); on other branches the check stays as today (a
  later run with the same title), and a run list that cannot be read counts as newer

#### Scenario: faulty-test rows only
- **WHEN** attempt 1 of a qa-device.yml run on land/x ends in failure and every red row is WRONG TEST
- **THEN** the re-run robot re-runs its failed jobs once, starting within 900 s of the red

#### Scenario: UNKNOWN rows, or any mix with no app bug
- **WHEN** the red rows of a qa-device.yml run on land/x are UNKNOWN, CLOUD MACHINE, or any mix of CLOUD MACHINE,
  WRONG TEST and UNKNOWN
- **THEN** the re-run robot re-runs the failed jobs once

#### Scenario: no red rows
- **WHEN** attempt 1 of a qa-device.yml run on land/x ended in failure and the labeller gave no red row
- **THEN** the re-run robot re-runs the failed jobs once

#### Scenario: still works: an iPhone or journeys red on a land/ branch
- **WHEN** an ios.yml or qa-journeys.yml run on land/x ends red with a WRONG TEST or UNKNOWN row
- **THEN** the re-run robot does not re-run it, and its reason reads "a red job is not the cloud machine (only Android
  phone runs on land/ branches re-run other reds)"
- **AND** when every red row of that run is CLOUD MACHINE it re-runs once, as today

#### Scenario: a later run for a newer change key
- **WHEN** a qa-device.yml run titled "... [land k1]" on land/x ends red with only WRONG TEST rows, and a qa-device.yml
  run titled "... [land k2]" on land/x was created after it
- **THEN** the re-run robot does not re-run it, with the reason "a newer run started (a later run of the same kind, or
  one for a newer change key)", so a re-run never takes the concurrency group's waiting place from the newer push's
  run

#### Scenario: the other profile's run of the same key
- **WHEN** a default-profile qa-device.yml run "Device QA (Android emulator) [land k1]" on land/x ends red with only
  WRONG TEST rows, and "Device QA (owner phone, api 34) [land k1]" was created after it
- **THEN** the owner run is not newer, and the re-run robot re-runs the red run once

#### Scenario: a job log that cannot be read
- **WHEN** GitHub refuses or breaks the download of a red job's log
- **THEN** the job's row reads UNKNOWN "log could not be read: no automatic re-run", the re-run robot does not re-run
  the run, on any branch, and its reason reads "log could not be read: no automatic re-run"

#### Scenario: a red canary cancels the round
- **WHEN** the canary piece of a qa-device.yml run on land/x is red (not only from the cloud machine) and stops the
  round, so the run ends "cancelled"
- **THEN** nothing re-runs it by itself; when the re-run robot reads it, its reason is "the run was not 'failure'
  (cancelled? a red canary stops its round: re-run it by hand)"; the landing robot reports the item red with its run,
  and a person re-runs it with gh run rerun <id> --failed

#### Scenario: an app-bug row
- **WHEN** any red row is APP BUG, on land/x, main or any other branch
- **THEN** the re-run robot does not re-run, and its reason says a crash that passes once is still a bug

#### Scenario: a crash-scan app bug read from the job log
- **WHEN** a red job's log holds the piece's own label line "[label] APP BUG crash scan: CAUGHT ERROR (UATPICS):
  ... '[ForgeErr] start/account' NativeDatabase.prepareAsync rejected" (a label whose flow name has a space)
- **THEN** the re-run robot labels that job APP BUG and does not re-run (today the job-log reader skips label lines
  whose flow name has a space)

#### Scenario: a later attempt, a newer run or a fork
- **WHEN** the red run is attempt 2 or later, a newer run of the same workflow is on the branch, or the run comes from
  a fork
- **THEN** the re-run robot does not re-run and gives the reason

### Requirement: A re-run never hides a red
A re-run by itself SHALL never hide a red: attempt 1 SHALL stay red in the run record, the fix list SHALL list a part
that is red and then green after the re-run as flaky (cloud-machine pieces left out), and a faulty-test red SHALL
still get its time-lost row the same day.

#### Scenario: a faulty-test red passes on its re-run
- **WHEN** a land/ branch's WRONG TEST red passes on the re-run the robot started
- **THEN** attempt 1 stays red in the run record, the fix list lists the part as flaky, and the red still gets its
  time-lost row that day

#### Scenario: a cloud-machine red passes on its re-run
- **WHEN** a CLOUD MACHINE red passes on its re-run
- **THEN** attempt 1 stays red, and the fix list leaves the cloud-machine piece out, as before

#### Scenario: the re-run is red again
- **WHEN** attempt 2 ends red
- **THEN** nothing re-runs it by itself; the red waits for a person, with its labels and next steps

### Requirement: The robot shows a re-run while it goes
While the newest run of a phone item is attempt 2 or later and still going, the landing robot SHALL wait and show
"<item>: re-running its red jobs by itself (attempt <n>)" when GitHub's own bot started that attempt, or "<item>:
re-running its red jobs (attempt <n>, started by <login>)" otherwise. The re-run robot's header and its "No re-run"
reasons SHALL state the rule for land/ branches and for other branches.

#### Scenario: a re-run is going
- **WHEN** the newest run of a branch's phone item is attempt 2 and still going
- **THEN** the robot waits, neither lands nor starts the item again, and shows "<item>: re-running its red jobs by
  itself (attempt 2)"

#### Scenario: a person re-ran it
- **WHEN** the newest run of a branch's phone item is attempt 2, still going, and its triggering actor is a person
  (for example aucksy, after a named cancel)
- **THEN** the robot waits and shows "<item>: re-running its red jobs (attempt 2, started by aucksy)", never "by
  itself"

#### Scenario: the re-run passes
- **WHEN** that attempt 2 passes and the branch's other checks passed
- **THEN** the robot lands the branch at the sweep that the run's end starts

#### Scenario: a sweep between the red and the re-run
- **WHEN** a sweep runs after attempt 1 ended red and before attempt 2 starts
- **THEN** the robot reports the red as it does now, and the first sweep after attempt 2 starts shows the re-run line

#### Scenario: the reasons say the rule
- **WHEN** the re-run robot does not re-run a red
- **THEN** its "No re-run" reason is the first that holds, in this order: "log could not be read: no automatic
  re-run"; "an APP BUG row: a crash that passes once is still a bug"; "not the first attempt"; "a newer run started (a
  later run of the same kind, or one for a newer change key)"; "the run was not 'failure' (cancelled? a red canary
  stops its round: re-run it by hand)"; "not this repository's own dispatch, schedule or push"; "a red job is not the
  cloud machine (only Android phone runs on land/ branches re-run other reds)"; "no red job"

### Requirement: The robot wakes itself while work waits
When a sweep ends, or does not finish, and a land/ branch waits for something the robot can move on by itself, the
robot SHALL make sure one next sweep starts within 30 minutes (1,800 s). One armed sweep SHALL wait at a time, a newer
arm SHALL replace it, and two robot runs SHALL never go at once. The GitHub timer SHALL stay a last net that no rule
relies on.

#### Scenario: a branch waits on its phone tests
- **WHEN** a sweep ends and a land/ branch waits for a phone item that is going, missing or due a retry
- **THEN** the robot logs "Next sweep armed for <HH:MM> UTC (re-arm by run <id>: <why>)", and a re-arm run starts the
  robot again 28 minutes later

#### Scenario: other waits the robot can move on
- **WHEN** a sweep ends with a branch whose step was wait, kick, retry, rebase or rebase_land
- **THEN** the robot arms the next sweep the same way

#### Scenario: nothing waits
- **WHEN** a sweep ends and no branch waits for something the robot can move on by itself
- **THEN** the robot logs "No re-arm: nothing waits that the robot can move on by itself." and arms nothing

#### Scenario: a branch that waits only on a named cancel
- **WHEN** the only thing a branch waits for is a phone item cancelled with a name
- **THEN** the robot arms no sweep for it, because only a new push or a person's re-run moves it on

#### Scenario: a branch whose state cannot be read
- **WHEN** a sweep logs "<branch>: could not read its state (...)" for a land/ branch
- **THEN** the robot arms the next sweep with the why "<branch>: its state could not be read"

#### Scenario: a sweep that does not finish
- **WHEN** a sweep stops before it writes what waits (the self-test or the sweep failed), and fewer than 5 of the
  land.yml runs just before it in a row have a summary that says "did not finish"
- **THEN** the robot arms the next sweep anyway, with the reason "the sweep did not finish (<n> in a row)", and writes
  "did not finish" in its own run summary

#### Scenario: a robot error on one branch
- **WHEN** the sweep hits a robot error (its own code fails) while it works through the land/ branches
- **THEN** it saves NO wait file, so the arm step never reads "nothing waits" from a sweep that stopped part-way
  (younger branches it never reached still wait)
- **AND** the run counts as "did not finish": the robot re-arms, counts it, and stops after 6 in a row with the warning
  below

#### Scenario: negative: a robot error never reads as nothing waits
- **WHEN** a sweep ends in a robot error after it noted an older branch and before it reached a younger one
- **THEN** the arm step never logs "No re-arm: nothing waits that the robot can move on by itself.", and the next
  sweep still starts within 30 minutes

#### Scenario: the count is worked out from earlier robot runs
- **WHEN** the arm step of a sweep that did not finish counts how many did not finish in a row
- **THEN** it reads the most recent land.yml runs, newest first, and counts those whose "Land what is green" step
  result is not success, until the first whose result is success; it takes no input, so the count is the same whatever woke the sweep
- **AND** negative: a wake from a push, a run end or the timer between failing sweeps never sets the count back to 0;
  only a land.yml run that finishes ends the row

#### Scenario: the 6th sweep in a row that does not finish
- **WHEN** a sweep does not finish and the 5 land.yml runs just before it say "did not finish" (so this is the 6th in a
  row)
- **THEN** the robot arms nothing, and prints and writes to its run summary "::warning::The landing robot did not
  finish 6 sweeps in a row; re-arming stopped. Look at the step "Robot self-test (seconds)" or "Land what is green" of run <id>. A
  push to a land/ branch or the end of a test run wakes it again."
- **AND** a sweep that finishes ends the row, so only 6 land.yml runs in a row that did not finish stop it

#### Scenario: the release pause ends
- **WHEN** docs/LAND-PAUSED.md is deleted on main by a push from a chat or his laptop
- **THEN** land-rearm.yml starts at once from its push trigger (no sleep), starts the landing robot, and the waiting
  land/ branches move on within minutes
- **AND** while the file is on main, a paused branch arms nothing (the push that deletes the file wakes the robot)

#### Scenario: the pause file is added
- **WHEN** docs/LAND-PAUSED.md is added on main
- **THEN** land-rearm.yml starts one sweep, which logs "Landing paused" and lands nothing but land/release-*, as today

#### Scenario: a pause file deleted with the workflow's own key
- **WHEN** a GitHub workflow deletes docs/LAND-PAUSED.md with its own key (GITHUB_TOKEN)
- **THEN** GitHub raises no push event, so land-rearm.yml does not start; the robot wakes at the next run end (a
  tell-robot job or a push to a land/ branch) or at the 15-minute timer, which may be late; this limit is known and
  accepted, because the release flow deletes the file from the laptop

#### Scenario: a newer arm
- **WHEN** a re-arm run waits and a newer sweep arms again
- **THEN** the newer re-arm run replaces the older one

#### Scenario: the start fails
- **WHEN** GitHub refuses to start the re-arm run
- **THEN** the robot logs a warning and its run stays green; the next run end or the timer still wakes it

#### Scenario: a dry sweep
- **WHEN** a sweep runs with dry set
- **THEN** it never arms a next sweep

#### Scenario: a day of live proof
- **WHEN** the sweep-gap count reads one UTC day of robot runs
- **THEN** it counts every robot run that left work waiting (its "Arm the next sweep (land-train D)" step log holds
  neither "No re-arm: nothing waits" nor "re-arming stopped", or cannot be read), whether or not a re-arm run started,
  and prints PASS only when every gap from such a run's end to the next robot run's start is 32 minutes or less (30,
  plus 2 for start-up)
- **AND** when it fails, it prints the run ids of the longest gap and the fallback: a Cloudflare timer, which needs a
  GitHub key from him through the key box and his separate yes

#### Scenario: the proof catches a robot that slept
- **WHEN** a robot run's log says "::warning::Re-arm not started" and the next robot run starts 50 minutes after it
  ended
- **THEN** the sweep-gap count prints FAIL for that gap (the old count skipped runs whose re-arm never started)

#### Scenario: the proof skips runs with nothing waiting
- **WHEN** a robot run's log says "No re-arm: nothing waits that the robot can move on by itself." and the next robot
  run starts 3 hours later
- **THEN** that gap is not counted

#### Scenario: negative: the proof never skips a run that ended in error
- **WHEN** a robot run ended in error (a robot error or a failed self-test) and the next robot run starts 50 minutes
  after it ended
- **THEN** the sweep-gap count counts that gap and prints FAIL, whatever the run's log says; a run that ended in error
  is never skipped as "nothing waits"

### Requirement: A part's name in the scan is its whole name
The crash scan SHALL name a part log's part the way the part results do: the first folder of the log's path, without
its "part-" start, upper-cased (part-br-welcome/... is "BR-WELCOME", as part-br-welcome.xml is). It SHALL never cut
the name at the first "-".

#### Scenario: part-br-welcome
- **WHEN** part-br-welcome.xml passed, part-br.xml failed, and part-br-welcome's own log holds the exact fallback line
- **THEN** the scan shows "SERVER FALLBACK (BR-WELCOME): <line>" and adds no finding

#### Scenario: a failed part with a dash in its name
- **WHEN** part-br-welcome.xml failed and its own log holds the exact fallback line
- **THEN** the scan writes "CAUGHT ERROR (BR-WELCOME): <line>"

#### Scenario: still works: one-word part names
- **WHEN** a part log sits under part-inv/
- **THEN** its part is "INV", as before

### Requirement: An iPhone run's end starts the fix-me sweep
When an iPhone run (ios.yml) ends green or red, the fix-me list's sweep SHALL start, the same two ways an Android
phone run's end starts the fix-me record: a run the workflow key started (robot, nightly, release round) through its
tell-robot job (scripts/ci/run_end.py starts fix-me.yml with sweep "true"), and a run a person started through
fix-me.yml's workflow_run trigger on "iPhone build (simulator)". The 2-hour timer SHALL stay as a net.

#### Scenario: a robot iPhone run ends red
- **WHEN** a robot-started ios.yml run ends red
- **THEN** its tell-robot job starts land.yml (on a land/ branch), qa-cloud-retry.yml and fix-me.yml with run_id,
  attempt and sweep "true", and fix-me.yml runs its sweep job, not its record job

#### Scenario: the sweep records the run that started it
- **WHEN** fix-me.yml's sweep job starts for an iPhone run (by tell-robot or by workflow_run)
- **THEN** it gets that run's id, first waits for that run to show as finished (the same wait step the record job
  has), and the fix-me list then holds that run as recorded
- **AND** proof checks the run is RECORDED in the fix-me list, not only that the sweep ran

#### Scenario: negative: the starting run is not finished yet
- **WHEN** the sweep job starts while GitHub still lists the iPhone run as in progress
- **THEN** the sweep waits for it instead of reading only finished runs and missing it; if the wait runs out, the job
  says the run was not recorded and is not green on a sweep that left it out

#### Scenario: a person's iPhone run ends green
- **WHEN** a person-started ios.yml run on main ends green
- **THEN** fix-me.yml's workflow_run trigger runs its sweep job, and tell-robot starts nothing (no run gets it twice)

#### Scenario: a cancelled iPhone run
- **WHEN** an ios.yml run is cancelled with no failed job
- **THEN** no fix-me sweep starts for it (the sweep reads only green or red runs)

#### Scenario: still works: Android runs start the record
- **WHEN** a qa-device.yml run ends green or red
- **THEN** fix-me.yml runs its record job, as today (a dispatch with no sweep input, or the workflow_run from "Device
  QA (Android emulator)"), and the 2-hour timer still runs the sweep job

#### Scenario: still works: journeys runs
- **WHEN** a qa-journeys.yml run ends
- **THEN** fix-me.yml is not started, as today

### Requirement: One named cancel command
One command, scripts/ci/cancel_run.py, SHALL cancel a robot phone run, and only when given who ("owner" or a chat
session id) and why (3 to 200 characters, with no "@" and no number of 10 or more digits, so no email or phone number
is kept). It SHALL write the record on the run's head commit first, then cancel the run.

#### Scenario: a named cancel
- **WHEN** a build chat runs the command for a running robot phone run with its session id and a reason
- **THEN** a comment on the run's head commit says "Robot record: cancelled run <id> attempt <n>" with "Who:", "Why:",
  "Workflow:" and "Branch:" lines, and only then is the run cancelled
- **AND** the command prints "Cancelled run <id> attempt <n> (<workflow> on <branch>). Recorded on commit <sha12>."

#### Scenario: a run that already finished
- **WHEN** the run has already finished
- **THEN** the command prints "Run <id> has already finished (<conclusion>); nothing to cancel." and writes no record

#### Scenario: who or why is wrong
- **WHEN** who is not "owner" or a chat session id, or why is missing, under 3 or over 200 characters, or holds an "@"
  or a long number
- **THEN** the command refuses, says what to give, and cancels nothing

### Requirement: The robot reads who cancelled
For a cancelled robot phone run with no failed job, the robot SHALL read the cancel record on its head commit. A
named cancel SHALL be a wait, not a red: the robot SHALL never start it again or count it toward "cancelled twice". A
cancel with no record SHALL keep the rule for unnamed cancels and be logged "cancelled with no name given".

#### Scenario: a named cancel
- **WHEN** a sweep finds a cancelled phone run whose record matches its run id and attempt
- **THEN** the robot logs "<item>: cancelled by <who>: <why>. It starts again after a new push, or re-run it: gh run
  rerun <id>", and the item waits

#### Scenario: a person re-runs it
- **WHEN** a chat re-runs the cancelled run by hand
- **THEN** the robot starts no second copy, and the item follows the re-run's result

#### Scenario: a cancel on the GitHub website
- **WHEN** he cancels a robot phone run on the website, so there is no record
- **THEN** the robot logs the item as "cancelled with no name given", starts it again the first time and fails it the
  second time

#### Scenario: a record for another attempt
- **WHEN** the record names attempt 1 and attempt 2 is the cancelled one
- **THEN** the robot treats attempt 2 as cancelled with no name given

#### Scenario: a failed job wins over a record
- **WHEN** a cancelled run with a record already had a failed job
- **THEN** the robot counts the item as red

#### Scenario: the other side sees the record at once
- **WHEN** a named cancel is made
- **THEN** the record is on the run's head commit before the run stops, where build chats and the robot read it, and
  the robot's next sweep logs it

### Requirement: A guard on his laptop refuses a plain cancel
A guard on his laptop SHALL refuse a plain cancel (gh run cancel, or the REST cancel or force-cancel call) of an
Android phone, iPhone or journeys run on a land/ branch, in Bash or PowerShell, and SHALL name the cancel command
instead. It is built switched on, with his yes "yes go with A" (18 Dec 2026).

#### Scenario: a plain cancel of a robot phone run
- **WHEN** a chat runs gh run cancel for a qa-device.yml, ios.yml or qa-journeys.yml run of a land/ branch
- **THEN** the guard refuses it and names scripts/ci/cancel_run.py with --who and --why

#### Scenario: the REST call
- **WHEN** a command calls .../actions/runs/<id>/cancel or force-cancel for such a run
- **THEN** the guard refuses it the same way

#### Scenario: the cancel command itself
- **WHEN** a statement's program (its first command word) is python, python3, py or python.exe and the script it runs
  is scripts/ci/cancel_run.py
- **THEN** the guard lets it through
- **AND** the guard reads the command words; the name cancel_run.py anywhere else (a comment, an echo, an argument)
  never counts
- **AND** the guard splits on ;, &&, ||, |, a single & and new lines, looks inside $(...) and backticks, and checks
  every statement holding a cancel on its own

#### Scenario: negative: a plain cancel after the cancel command
- **WHEN** a chat runs `python scripts/ci/cancel_run.py 1 --who a --why b & gh run cancel 123` and run 123 is a robot
  phone run of a land/ branch
- **THEN** the guard refuses the gh run cancel statement and names the cancel command

#### Scenario: negative: a cancel inside $(...)
- **WHEN** a chat runs `echo $(gh run cancel 123)` and run 123 is a robot phone run of a land/ branch
- **THEN** the guard refuses it and names the cancel command

#### Scenario: negative: the name in a comment
- **WHEN** a chat runs `gh run cancel 1 # cancel_run.py` for a robot phone run of a land/ branch
- **THEN** the guard refuses it and names the cancel command

#### Scenario: negative: the name in an echo
- **WHEN** a chat runs `echo cancel_run.py; gh run cancel 1` for a robot phone run of a land/ branch
- **THEN** the guard refuses the gh run cancel statement and names the cancel command

#### Scenario: other runs
- **WHEN** the run is not on a land/ branch, is of another workflow, is not found, or the command names another repo
  with -R or --repo
- **THEN** the guard lets it through

#### Scenario: the guard cannot tell
- **WHEN** the command has no run id, gives it as a shell variable, or the run lookup takes over 15 s
- **THEN** the guard refuses it and names the cancel command (the safe side)

#### Scenario: joined commands
- **WHEN** a command joins statements with ;, &&, ||, | or new lines
- **THEN** the guard judges each statement on its own

### Requirement: Every robot decision this change touches has a decision table
The landing robot's tests SHALL carry a table of every decision this change touches (the cancelled-run result, the
re-run line, the re-arm) against every phone verdict, and the re-run robot's tests a table of every red-label mix
against branch kind and workflow, attempt, newer run, unread log, cancelled run and repo, as in design.md "Decision
tables". Each cell SHALL name its expected result and have one unit test.

#### Scenario: the newer-run cells
- **WHEN** the re-run table is read
- **THEN** "newer run: later, same kind" and "newer run: later, different change key" are "no" for land/ qa-device.yml,
  and "later run of the other profile, same key" is "re-run (not newer)", each with its own test

#### Scenario: rebase while the phone tests run
- **WHEN** main moves while a branch's phone items still run
- **THEN** the table's cell reads "rebase, as now": the robot rebases and runs the code checks again, and a clean
  rebase keeps the phone runs

#### Scenario: the phone verdicts
- **WHEN** the robot's table is read
- **THEN** its verdicts are passed, going, missing, red, re-running (attempt 2 or later), cancelled with a name,
  cancelled with no name (first and second time), stale key, and no phone tests, and its re-arm rows add a state that
  could not be read, the pause file on main, and a sweep that did not finish (under 6 in a row, and the 6th)

#### Scenario: each cell has its test
- **WHEN** the tables are read against the tests
- **THEN** every cell has one unit test that passes, and no cell is blank

### Requirement: The landing robot and its neighbours keep working
Every landing-robot behaviour that this change does not set out to alter SHALL stay as it is, on every land/ branch,
main and preview/ branch.

#### Scenario: still works: robot results for phone runs
- **WHEN** a land/ branch has no phone tests, or main moves while its phone tests run, or it waits over 24 hours
- **THEN** it lands after its code checks, it is rebased and checked again, and the "Stuck over 24 h" list still lists
  it

#### Scenario: still works: rebase and the fault-log lock ids
- **WHEN** the robot rebases a branch whose fault log names its own commit, the new fault row included
- **THEN** the lock id is right after each rebase

#### Scenario: still works: phone results kept by change key
- **WHEN** a branch is rebased cleanly or a red phone run is re-run
- **THEN** the change key stays, so passed phone runs still count, a re-run is the same run on the same commit, and
  the robot cancels a phone run only when its key is stale

#### Scenario: still works: code checks
- **WHEN** a push or a robot-started run runs the code checks
- **THEN** the same jobs run, and every robot-started run still ends with the tell-robot job

#### Scenario: still works: robot wake paths
- **WHEN** a push, a watched run's end, the timer, a manual start or a re-arm wakes the robot
- **THEN** a sweep starts, one robot run goes at a time, and the triggers and the 30-minute limit stay the same

#### Scenario: still works: preview builds
- **WHEN** a preview/ branch is pushed
- **THEN** the robot never takes it, and the preview flow runs as before

#### Scenario: still works: system map upkeep
- **WHEN** land/system-map waits, or the Monday rebuild runs
- **THEN** it lands through the robot, an older map branch never lands over newer files, and the rebuild runs as
  before

#### Scenario: still works: docs-only pushes to main
- **WHEN** a planning chat pushes docs to main while a branch's check runs
- **THEN** the running check is not restarted

#### Scenario: still works: cancels and the cloud-checks guard
- **WHEN** he cancels a run on the GitHub website, or a chat runs a command the cloud-checks guard judges
- **THEN** his cancel works and is logged "cancelled with no name given", and that guard refuses and allows exactly
  as before

### Requirement: The scan, the labeller and the fault log keep working
Every crash-scan, labeller and fault-log behaviour that this change does not set out to alter SHALL stay as it is,
for every phone run, the release gate's runs included.

#### Scenario: still works: the crash scan's other rules
- **WHEN** a log holds the stamp line, an address that is not ours, the "database call rejected" line or any other
  tagged error line that no rule excuses
- **THEN** it still fails
- **AND** an offline part's expected line is still excused in its own log

#### Scenario: still works: the expected-error test
- **WHEN** qaExpectedErrors.test.ts runs
- **THEN** its "the same line in the final logcat still fails" case still passes, because no part log excused that
  line; only its header line and the scan's own description change

#### Scenario: still works: the scan's callers
- **WHEN** uat-wp4b.sh or run-device-qa.sh calls the scan
- **THEN** it calls it as before, and scan.txt gains only the count line

#### Scenario: still works: check scope
- **WHEN** a push changes the scan or the labeller
- **THEN** their tests still run, and the scope comment names the new qaServerFallback.test.ts

#### Scenario: still works: the labeller's callers
- **WHEN** qa-device.yml, ios.yml, qa-journeys.yml or qa-cloud-retry.yml labels a real red
- **THEN** it keeps its label ("APP BUG crash scan" and the rest), and the count line is never read as a finding

#### Scenario: still works: the fault log and the time-lost files
- **WHEN** the new fault row is in
- **THEN** the time-lost guard passes, fault ids stay unique, and the land/flaky-fence rows are not touched

#### Scenario: still works: readers of the fault log
- **WHEN** the landing robot (owed locks, lock ids after a rebase), the pre-push number-clash check, the release
  pre-flight, the nightly report, the old-words and fixed-dates guards or the time-lost hook read a fault log that
  holds a row with a "line" field
- **THEN** each reads it as before and none reports a problem for that field

#### Scenario: still works: the pre-push fast check
- **WHEN** a chat pushes a change to the scan or the labeller
- **THEN** the fast check runs the direct checks for the changed files, the new test file included

### Requirement: Releases, re-runs and the other timers keep working
The release phone gate, the re-run rule on branches that are not land/ branches, the fix list, the nightly run, the
machine-wait change's rules (F406 change 10) and the outage alarm SHALL work as before.

#### Scenario: still works: the release phone gate
- **WHEN** a v* release runs
- **THEN** it still needs a passing whole API 34 run on both profiles on the tagged commit or its parent, and the
  re-run robot never sees the release's own runs

#### Scenario: still works: the re-run robot on other branches
- **WHEN** a phone run on a branch that is not a land/ branch ends red
- **THEN** it re-runs once only when every red row is CLOUD MACHINE, release runs are never seen, and an APP BUG red
  never re-runs

#### Scenario: still works: the fix list of flaky tests
- **WHEN** a part is red and then green after a re-run, whether a person or the re-run robot started it
- **THEN** the fix list lists it as flaky, and cloud-machine pieces stay left out

#### Scenario: still works: the nightly run
- **WHEN** the nightly run starts
- **THEN** it runs and reports as before

#### Scenario: still works: the machine-wait change's rules
- **WHEN** a phone run needs partial re-runs, meets the device-server-died retry, or a rebase needs a fault-id
  renumber
- **THEN** the cap of 3 partial re-runs per phone, that retry and that renumber apply as before

#### Scenario: still works: the iPhone start-up retry
- **WHEN** an iPhone run's app does not start in time
- **THEN** the run's own longer wait and single retry (R-956) happen inside the run as before, and only a red that is
  left after them reaches the re-run robot

#### Scenario: still works: the outage alarm and the panel timers
- **WHEN** the app's servers stop answering
- **THEN** the outage alarm (watch.yml) and the panel timers run as before, untouched by this change; no rule, test or
  proof of this change relies on the outage alarm firing, and its repair (F442) stays in his backlog
