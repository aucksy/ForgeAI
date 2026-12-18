# test-trust (delta: new-flow-preflight, change 12a)

## Purpose

A new, changed or affected test proves itself in a try-out round first: our own cloud run on `lab/<topic>` that shows
every fault at once, blocks nobody and is counted apart. A machine refuses any shared run of a test without a clean
try-out, and the quick checks run before every push with no holes.

Words used below. **Try-out round**: a run of `.github/workflows/qa-tryout.yml` on a `lab/` branch. **Shared run**:
every other run that checks the app, on any branch: the build check (ci.yml), Android and iPhone phone runs, the
journeys, the landing robot's items, the nightly runs and release rounds. **New or changed test**: its file, or a
sub-flow or source file it runs, differs from its copy at the branch's merge-base with main (on main itself nothing is
new). **Affected test**: an old test that flows_to_check.py (phone flows), `vitest related` or the Worker test map
(code tests) ties to the app files or words the push changes. **Clean**: the round's verdict line says "clean".

Readers: Claude chats that write tests, the dispatcher, the landing robot, the pre-push hook, the release check and
the nightly. Members, owners, staff, trainers and HQ see nothing new, so member user states (new, returning, signed
out, unverified, verified, paused, request pending, plan expired, no gym, offline, slow network, app killed, second
phone) do not apply: no app code changes.

Test states used in the scenarios: a new test; a changed test; a changed shared step or runner; an app change that
affects old tests; a test-only change; Android; iPhone; code tests (unit, Worker and panel journeys). States that do
not apply to a requirement, and why:

| Requirement | States that do not apply | Why |
|---|---|---|
| The four "(today)" baselines | all but those their scenarios name | they record today's behaviour, not the change |
| A lab/ push starts a try-out round for the phone tests it touches | code tests | the code-test lane has its own requirement |
| Each flow runs in its real place on every phone it has | code tests | no phone |
| A try-out softens steps only in its own copy, in sections | code tests | panel journeys get soft checks in the code-test lane |
| The try-out report names every fault in text first | code tests | the code-test lane writes its own one report |
| A try-out round runs the code tests a change touches | Android, iPhone, changed shared step | code tests run on a Linux machine with no phone or Maestro step |
| Each phone's app key covers everything that builds that app | code tests | they build no app |
| The shared cache stays under 10 GB | every test state | the budget is per repository, not per test |
| Maestro is pinned and every run records its versions | code tests | they do not use Maestro |
| The dispatcher starts iPhone runs | code tests | the dispatcher starts phone runs only |
| Shared phone runs on preview/ wait for his Preview yes | code tests | the build check on preview/ is gated by the pre-push hook |
| The iPhone start guard is switched on last | code tests; Android except its still-works line | the switch is for hand-started iPhone runs |
| Every quick check declares what it reads and runs before the push | Android, iPhone | the steps run on the laptop or a Linux machine |
| maestro check-syntax replaces the home-made parse step | code tests | they are not Maestro flows |
| A changed flow cannot weaken itself silently | code tests | the rule reads Maestro flows only |
| The three selector and tap requirements | code tests | they read Maestro flows only |
| Every gate ignores try-out runs | every test state | the rule is about which runs count, whatever they test |

## ADDED Requirements

### Requirement: The phone-run dispatcher (today)

scripts/ci/qa_dispatch.py SHALL start only Android qa-device.yml runs, on a ref's head. It SHALL refuse a twin
(exit 3: the same parts, profile, api and env queued or running on the same commit, whatever the branch), a whole
run that would cancel a running one when only paperwork or phone-test files changed (exit 4, R-927), and with
--nightly SHALL never cancel or repeat a run (exit 5 and 6). iPhone runs SHALL be started by hand or by the robot.

#### Scenario: a twin on the same commit
- **WHEN** a chat dispatches `--only u731 --profile default` on land/x while that run is queued on land/x's head
- **THEN** the dispatcher exits 3 and names the queued run

#### Scenario: an iPhone run today
- **WHEN** a chat needs an iPhone trial
- **THEN** it starts ios.yml by hand (`gh workflow run ios.yml -f only=<names>`); the dispatcher cannot start it, so no
  gate sees it (gap type PHONE-PATH-UNGUARDED)

#### Scenario: a run on another branch counts as a twin today
- **WHEN** a run named "Device QA (partial uf438a, api 34, profile owner)" runs on try/pilot-f438 at commit C and a
  chat dispatches the same parts on another branch at C
- **THEN** today's twin check refuses the second run, because it matches by commit and name, not by branch

### Requirement: Pre-push picks its quick steps (today)

scripts/ci/prepush_fast.py SHALL run ci.yml's quick check steps on the pushed commit, and every new or changed test
file alone (python, node --test, one vitest file). A step whose READS paths (4 hand-kept entries) the push changes
SHALL run when it took up to 120 s here. Any other step that took over 60 s here last time SHALL be left to land CI
on every later push, its time never measured again; on a paperwork push a step over 30 s SHALL be skipped.

#### Scenario: a slow lint stays skipped for good
- **WHEN** the tap lint once took over 60 s on the laptop and a later push changes a phone flow
- **THEN** the push prints "left to land CI: took <n> s here last time" and the tap lint does not run (F438 red 1)

#### Scenario: a push that changes a file a step reads
- **WHEN** a push changes docs/qa/test-faults.jsonl
- **THEN** "Test-fault log rows are valid (R-928)" runs before the push

### Requirement: Phone-test word and tap lints (today)

stale_flow_words.py SHALL fail a whole-run Android flow whose positive check looks for words found nowhere in the
app's word sources; it SHALL skip optional steps and steps inside `when:` blocks, and its word sources SHALL include
the exercise catalog's search aliases. tap_lint.py SHALL refuse a word tap on a named control and advise an id,
without reading labels chosen by a condition. ci.yml's own "Phone-test files parse" step SHALL parse the flows.

#### Scenario: the "Barbell Back Squat" line passes today
- **WHEN** the lint reads apps/mobile/qa/uat-rel-f438a-pick.yaml at 5dff7fce0, whose line 1093 inside a `when:` block
  looks for "Barbell Back Squat"
- **THEN** it passes the line, though the app's Legs list shows "Barbell Squat" (pilot run 50285668965, step 41)

#### Scenario: the wrong tap advice today
- **WHEN** a flow taps the words "Remove demo data" (f1ea2111), a tap that works on the phone
- **THEN** the tap lint refuses it and advises id tracker-tab-bar-remove-demo-data, the wrong control (F438 red 4)

### Requirement: Phone app builds and the Maestro install (today)

qa-device.yml SHALL build the APK on every run and keep it 3 days as an artifact. ios.yml SHALL reuse a kept iPhone
app whose key (scripts/ci/ios_app_key.py) hashes the app files, ios.yml's build lines and the runner image, but not a
trial's switches such as +memberPlan; a branch SHALL read only its own and main's caches. qa-device.yml and ios.yml
SHALL each install the newest Maestro.

#### Scenario: a test-only change rebuilds the Android app
- **WHEN** only flow files changed (pilot run 50285668965)
- **THEN** the APK is built again (20.2 minutes)

#### Scenario: a new branch cannot read another branch's iPhone app
- **WHEN** a new try/ branch needs an iPhone app whose key was saved only on another branch (pilot run 50285749024)
- **THEN** it builds the app again (31.5 minutes)

#### Scenario: the cache is over its free size
- **WHEN** the repo's Actions cache list was read on 18 Dec 2026
- **THEN** it held 10.74 GB of the free 10 GB in 79 entries: three Gradle caches of 1.76 GB and 68 kept iPhone apps

### Requirement: A lab/ push starts a try-out round for the phone tests it touches

A push to `lab/<topic>` SHALL start .github/workflows/qa-tryout.yml, whose run name starts "Try-out" and never holds
"Device QA (", "(partial" or "iPhone trial"; ci.yml SHALL ignore `lab/**`. The round SHALL run the push's new,
changed and affected phone flows. A changed shared step or runner SHALL count as a change to every flow that runs
it: its 3 to 5 most-used callers per screen first, then one whole run of that phone in try-out mode.

#### Scenario: a new Android flow
- **WHEN** a chat pushes lab/f438 with a new apps/mobile/qa/uat-x.yaml
- **THEN** qa-tryout.yml runs uat-x in a round named "Try-out (lab/f438)", and no ci.yml run starts for that push

#### Scenario: a changed flow
- **WHEN** the push changes three steps of an existing flow
- **THEN** that flow runs in the round, and the round records the three changed step numbers

#### Scenario: a changed Android shared step
- **WHEN** the push changes apps/mobile/qa/sub-see.yaml
- **THEN** the round first runs the 3 to 5 most-used callers of sub-see per screen, then one whole Android run in
  try-out mode

#### Scenario: a changed iPhone shared step
- **WHEN** the push changes .maestro/ios/sub-ios-inuse-close.yaml (the TF-119 case)
- **THEN** the round first runs its 3 to 5 most-used iPhone callers, then every other iPhone flow that runs it, in
  try-out mode

#### Scenario: a phone-test tool edit
- **WHEN** the push changes apps/mobile/qa/run-device-qa.sh or another file in land.PHONE_TOOLS
- **THEN** the round runs one whole Android run in try-out mode (the cc066cd33 whole run, now a try-out)

#### Scenario: an app change that affects old flows
- **WHEN** the push adds a What's new entry and flows_to_check.py maps flows a and c to the changed file and words
  (the TF-071 case)
- **THEN** the round runs a and c on the new app, though their files did not change

#### Scenario: an app version change
- **WHEN** the push changes the "version" line of apps/mobile/app.json (the TF-084 u198 case: 0.82.0 to 0.83.0 showed
  the 0.83.0 What's new entry and pushed an older entry's link off the list)
- **THEN** the change counts as a change to the What's new code, and the round runs every flow that reaches What's new
  (DECIDED, testing chat, 19 Dec 2026, decision (10) A)

#### Scenario: replays of the selection rows
- **WHEN** the plan is replayed for a selection row (TF-027, TF-071, TF-084, TF-119, TF-120) with the head = the commit
  that made the row's fault and the base = that commit's parent (one fault commit per flow when a row names several)
- **THEN** the plan names the row's flow (DECIDED, testing chat, 19 Dec 2026, decision (8))

#### Scenario: a test-only change
- **WHEN** the push changes only flow files
- **THEN** the round runs only those flows (and the callers of any changed shared step) on the kept app

#### Scenario: an untouched flow is not run
- **WHEN** a flow is not new, changed or affected by the push
- **THEN** the round does not run it

#### Scenario: a lab/ push makes no build check the robot could count
- **WHEN** any push goes to a lab/ branch
- **THEN** no ci.yml run exists for it (the pilot's try/ push turned CI 50285620577 red)

### Requirement: Each flow runs in its real place on every phone it has

A try-out SHALL run an Android flow inside its real part, after only the parts it leans on, on profile owner (his
settings) and profile default side by side. An iPhone flow SHALL run through ios.yml's new flow-path trial input,
which runs only that flow and the flows it leans on, on its trial's iPhone sizes, called by qa-tryout.yml. A test on
both phones SHALL run on both.

#### Scenario: Android on both profiles
- **WHEN** uat-x is tried
- **THEN** it runs on profile owner (360 dp, font 1.3, India time) and profile default (411 dp, font 1.0, UTC) at the
  same time, and the result names both

#### Scenario: a part that leans on an earlier part
- **WHEN** the tried flow's part reads data an earlier part makes (the TF-027 case)
- **THEN** that earlier part runs first in the same round

#### Scenario: another branch's red flow in the same part
- **WHEN** an Android try-out runs a part, and a flow in that part that the branch did not change or affect goes red
- **THEN** that flow still runs (so seeds and earlier flows of the part make the start state), but its red does not stop
  the part and is not judged; the branch's own flows still run and are judged (DECIDED, testing chat, 19 Dec 2026,
  decisions (9) and (11) A; the iPhone already skips such flows)

#### Scenario: an iPhone flow runs alone with what it leans on
- **WHEN** .maestro/ios/f438a-pick.yaml is tried
- **THEN** only f438a-pick and the flows it leans on run, never the whole Plus group (pilot: 68 minutes of other flows
  and an unrelated red)

#### Scenario: a new iPhone flow needs no workflow edit
- **WHEN** a chat adds .maestro/ios/new-x.yaml
- **THEN** the flow-path input runs it without a new trial name in ios.yml

#### Scenario: a feature with an Android and an iPhone flow
- **WHEN** a push changes both apps/mobile/qa/uat-rel-f438a-pick.yaml and .maestro/ios/f438a-pick.yaml
- **THEN** one round runs both, and its report has one section per phone

#### Scenario: no large-text profile
- **WHEN** any Android try-out runs
- **THEN** it never uses font scale 2.0 and no iPhone try-out uses the largest text size (hard rule)

#### Scenario: still works: the 21 iPhone trial names
- **WHEN** ios.yml runs any of today's 21 trial names without the flow-path input
- **THEN** it runs the same flows in the same group order as before

### Requirement: A try-out softens steps only in its own copy, in sections

In the runner's temporary copy only, a try-out SHALL wrap each step of the tried flow (its sub-flow calls too) in an
optional block, so the step keeps its strict wait, and record which steps it changed; a sub-flow's own steps only
when that sub-flow is new or changed (D3). A section SHALL end after 3 warnings in a row; the next SHALL start from
its own known screen (see the section scenarios). Retries SHALL be off (QA_RETRY=0, QA_NO_RESET=1).

#### Scenario: one missed step no longer wrecks the rest
- **WHEN** the pilot's fault (c) leaves the first workout unfinished
- **THEN** that section ends after 3 warnings in a row and the next section starts from its own screen, so steps (i)
  to (t) run on the right screen (pilot: about 74 fake warnings and about 28 of 43 minutes)

#### Scenario: git stays as pushed
- **WHEN** a round ends
- **THEN** the branch's flow files are byte for byte as pushed, with no `optional: true` added in git

#### Scenario: an unchanged shared sub-flow stays strict inside
- **WHEN** a new flow calls the unchanged apps/mobile/qa/sub-see.yaml and the screen never shows the word it looks for
- **THEN** sub-see's inner look still waits its full 17 seconds and fails, the calling runFlow step warns, and the
  report names that calling step as the fault; sub-see.yaml's own steps are not made optional

#### Scenario: a changed shared sub-flow is softened inside
- **WHEN** the push changes apps/mobile/qa/sub-see.yaml and a caller is tried
- **THEN** sub-see's own steps are optional in the copy too, and each inner fault is named on its own line

#### Scenario: a flow with no section marks
- **WHEN** a tried flow has no `# section:` line
- **THEN** each dash-line header (`# ---------- <name>`) whose first step opens a known screen (launchApp, openLink,
  stopApp, or a runFlow of sub-back-to-tabs.yaml) starts a section; a header whose first step is not a known start
  does not split, and a flow with no such header is one section

#### Scenario: iPhone sections
- **WHEN** an iPhone flow is tried
- **THEN** the same softening, the 3-warning end and the section starts apply

#### Scenario: a step Maestro cannot soften
- **WHEN** a runScript or evalScript step fails, or the phone drops, in the middle of a section
- **THEN** the flow stops there, the report names that step and lists the sections not tried, and the round never
  reads "clean"

#### Scenario: no second try inside a round
- **WHEN** a part goes red in a round
- **THEN** it is not run again, the start-state reset does not run, and no cloud re-run starts for the round

### Requirement: The try-out report names every fault in text first

Each round SHALL write a text report from Maestro's commands.json: "N faults found, first at step X", "clean" or
"not tried (machine)", with one line per fault (what the step wanted, what the screen showed), the picture of that
step and the one before, and the screen tree of each failed step. Only steps the try-out softened SHALL count, never
designed optional steps or the shared pause. A run with warnings SHALL never read as passed.

#### Scenario: the pilot's faults in one round
- **WHEN** a round runs the pilot's Android flow at f1ea2111
- **THEN** the report says "4 faults found, first at step ..." and names (a), (a2), (c) and (r), each with the words
  the step wanted and what the screen showed

#### Scenario: designed optional steps are not faults
- **WHEN** Skip, the Allow pop-ups and the optional "set 1 weight" waits warn (12 in the pilot)
- **THEN** none of them counts as a fault

#### Scenario: a machine fault
- **WHEN** the emulator never boots or the Mac is lost
- **THEN** the round says "not tried (machine)", never "clean" and never a fault count

#### Scenario: a clean round
- **WHEN** no softened step warned
- **THEN** the round says "clean"

#### Scenario: the state a step saw
- **WHEN** step (j2) waits for "Up next: ..." and the screen shows "Done: New routine" (F438 red 7)
- **THEN** the fault line names both words

#### Scenario: a slow screen
- **WHEN** a softened look's target appears after 7 seconds but within 17 seconds
- **THEN** the look passes as in a strict run, because the step keeps its strict wait inside the wrapper, and no fault
  is counted

#### Scenario: few pictures
- **WHEN** a round finds 4 faults
- **THEN** the report holds at most 2 pictures per fault and screen trees of failed steps only (pilot iPhone evidence:
  318 MB)

#### Scenario: green with warnings is not a pass
- **WHEN** GitHub calls the round a success while 91 softened steps warned
- **THEN** the report and the run summary say "N faults found", never "PASSED"

### Requirement: Try-out results are kept by exact versions

Each round SHALL record, per test and phone profile, its verdict keyed by git's file ids of the test and every
sub-flow or source file it runs, the branch's change key and the Maestro version, where the gates read it in seconds
without downloading pictures. A result SHALL count only for those exact file ids, the same non-empty change key and
the same Maestro version.

#### Scenario: the same file on another branch
- **WHEN** lab/x's round was clean for flow file id B with change key C, and land/x holds B with change key C
- **THEN** the gate finds that clean result for land/x

#### Scenario: a changed sub-flow
- **WHEN** sub-see.yaml changes after the round
- **THEN** the round no longer counts for any flow that runs sub-see

#### Scenario: a changed app
- **WHEN** the branch's own app code changes after the round (its change key moves)
- **THEN** the round no longer counts for the flows it tried

#### Scenario: other versions
- **WHEN** a shared run would use another Maestro version than the round
- **THEN** the round does not count for that shared run, while another system image or iPhone runtime alone keeps it
  counting (both stay on the record for information)

#### Scenario: a code test's result
- **WHEN** a round of a unit test was clean
- **THEN** its result is keyed by the test file's id, the ids of the changed source files it imports and the app-code
  key of the app it tests

### Requirement: Try-out reds are counted apart

A try-out round with faults SHALL never be a faulty red: it SHALL get no row in docs/qa/test-faults.jsonl or
docs/TIME-LOST/time-lost-to-faulty-tests.md and SHALL not be counted by test_faults.py or the time-lost guard. Each
result SHALL hold the round's number for that test and its minutes (app build, set-up, tests, wait), for the daily
count of try-out rounds per new test (target 2 or fewer).

#### Scenario: a round with faults
- **WHEN** round 1 of uat-x ends with "3 faults found"
- **THEN** no fault-log or time-lost row is asked for, and the result says "round 1" with its minutes

#### Scenario: the next round
- **WHEN** the chat fixes uat-x and pushes lab/x again
- **THEN** the new result says "round 2" for uat-x

#### Scenario: a shared run red is still a faulty red
- **WHEN** a shared run of a test goes red because the test was wrong
- **THEN** it is a faulty red with its rows, as today

### Requirement: Try-out rounds stay cheap, private and watched

A try-out job waiting over 45 minutes for a machine SHALL raise an alert naming it. A test version SHALL get at most
3 rounds a day. Try-outs SHALL use only test accounts and marked test gyms; screen trees SHALL be scanned for phone
numbers and emails before upload and any that is not a known test value SHALL be masked. Try-out pictures and screen
trees SHALL be kept 7 days.

#### Scenario: a long wait for a Mac
- **WHEN** an iPhone try-out job waits 45 minutes for a free Mac
- **THEN** the round's summary says "waiting over 45 minutes for a machine: <job>"

#### Scenario: a fourth round of the same version
- **WHEN** a test version (the same test file and sub-flow blobs and the same change key) already had 3 rounds today
  that found faults (one round = one run id, whatever the number of profiles)
- **THEN** a 4th round of it is refused with "3 rounds today for this version: read the whole test against the app,
  change it, then try again"; clean rounds, cancelled rounds and rounds under another change key do not count

#### Scenario: a real number in a screen tree
- **WHEN** a screen tree holds a phone number or email that is not on the test list
- **THEN** it is masked before upload, and the report says how many were masked

#### Scenario: only test gyms
- **WHEN** a try-out part makes a gym on the live server
- **THEN** it is a marked test gym that the nightly clean-up removes (qa_gyms.py)

#### Scenario: kept 7 days
- **WHEN** a round's pictures are 8 days old
- **THEN** they are gone

### Requirement: The try-out lane proves itself on every change to it

Every change to the try-out lane (qa-tryout.yml, its scripts, the step softener, the report, the flow-path input,
the code-test lane) SHALL run a known-good and a known-bad sample: an Android flow, an iPhone flow and a unit test.
The change SHALL fail unless each good sample reads "clean" and each bad one names its planted faults.

#### Scenario: the samples on a lane change
- **WHEN** a push changes qa-tryout.yml
- **THEN** each good sample reads "clean" and each bad sample reads "2 faults found" naming both planted steps

#### Scenario: a lane change that hides a fault
- **WHEN** a change makes the report miss a planted fault
- **THEN** the lane's check fails and names the sample and the step

#### Scenario: a push that does not touch the lane
- **WHEN** a push changes only a flow
- **THEN** the samples do not run

### Requirement: A try-out round runs the code tests a change touches

The same lab/ push SHALL run, for new, changed and affected code tests: the type check of each touched app; the new
and changed unit and Worker test files plus every test that imports a changed source file; and the panel journeys
whose specs changed or whose screens the change touches, every check soft in a copy. One report SHALL list every
failing test and check, and the round SHALL be counted apart like a phone round.

#### Scenario: a new unit test never run alone
- **WHEN** lab/x adds apps/mobile/test/a.test.ts (the TF-003 case)
- **THEN** the round runs it and the report lists each failing case

#### Scenario: a type error in a new test
- **WHEN** the new test has a type error (the TF-004 case)
- **THEN** the round's type check of apps/mobile names it

#### Scenario: new Worker tests
- **WHEN** lab/x adds three tests in deploy/panel (the TF-012 case)
- **THEN** the round runs them and lists every wrong answer

#### Scenario: an app change that affects old unit tests
- **WHEN** the push shortens a coach note in a source file (the TF-016 case)
- **THEN** every unit test that imports that file runs, and the one still expecting the old words is listed

#### Scenario: a panel journey whose screen changed
- **WHEN** the push changes the Add member page (the TF-081 case)
- **THEN** the journeys that open that page run with soft checks, and the report lists every failing check

#### Scenario: many failures in one round
- **WHEN** 6 cases of a new test fail (the TF-063 case)
- **THEN** the one report lists all 6

#### Scenario: a test-only change
- **WHEN** only a unit test file changes
- **THEN** only that file and the type check of its app run

#### Scenario: an untouched code test does not run
- **WHEN** a test neither changed nor imports a changed source file
- **THEN** the round does not run it

### Requirement: Each phone's app key covers everything that builds that app

Android's app-code key SHALL hash the app code and qa-device.yml's build section, which holds its test-only stand-in
list; iPhone's SHALL hash the app code, ios.yml's build lines, the trial's switches (such as +memberPlan) and the
runner image. A run whose key matches a kept app SHALL reuse it, from any branch (the run's app copy or main's
cache); a run with no match SHALL build as today and keep the app by its key.

#### Scenario: a test-only change reuses the Android app
- **WHEN** only flow files change and an APK with the same key is kept
- **THEN** the round installs it and skips the build (pilot: 20.2 minutes)

#### Scenario: a test-only change reuses the iPhone app
- **WHEN** only iPhone flow files change and an app with the same key is kept
- **THEN** the round installs it and skips the build (pilot: 31.5 minutes)

#### Scenario: a stand-in list change rebuilds the Android app
- **WHEN** only the qaStandIns list in qa-device.yml's build step changes (17 changes since 1 Nov 2026)
- **THEN** the Android key changes and the APK is built again; a stale app is never reused

#### Scenario: a trial switch change rebuilds the iPhone app
- **WHEN** a trial's switch list (such as +memberPlan) changes
- **THEN** that trial's iPhone key changes and the app is built again

#### Scenario: an app change
- **WHEN** a file under apps/mobile/src changes
- **THEN** both keys change, each app builds once, and later rounds and shared runs on that version reuse it

#### Scenario: an app built on another branch
- **WHEN** preview/x built the app with key K and lab/x needs key K
- **THEN** lab/x reuses that app and does not build it again

#### Scenario: no kept app
- **WHEN** no app with the key can be found
- **THEN** the run builds the app as today and keeps it by its key

### Requirement: The shared cache stays under 10 GB

The repository's Actions cache SHALL stay under 10 GB: Gradle caches SHALL be saved on main only, a branch's caches
SHALL be deleted after it lands, and kept apps SHALL be kept by key with the oldest dropped first when the budget is
reached.

#### Scenario: a branch lands
- **WHEN** the robot lands land/x
- **THEN** every cache saved on land/x is deleted

#### Scenario: a Gradle cache on a branch
- **WHEN** a run on a branch other than main ends
- **THEN** it saves no Gradle cache and restores main's

#### Scenario: the budget is reached
- **WHEN** saving a kept app would take the cache to 10 GB or more
- **THEN** the oldest kept apps are deleted first, and the total stays under 10 GB

#### Scenario: after the build
- **WHEN** the cache list is read after this change lands
- **THEN** it holds under 10 GB (10.74 GB on 18 Dec 2026)

#### Scenario: still works: main's Gradle cache
- **WHEN** a build on main runs
- **THEN** it restores and saves its Gradle cache as today

### Requirement: Maestro is pinned and every run records its versions

Every phone workflow (qa-device.yml, ios.yml, qa-tryout.yml) SHALL install one pinned Maestro version, changed only
in a change of its own. Every phone run and round SHALL record its Maestro, system image and runtime versions, and a
try-out SHALL count only for a shared run on the same Maestro version (image and runtime are for information).

#### Scenario: one version everywhere
- **WHEN** the unit test reads every phone workflow
- **THEN** each installs the same pinned version, and the test fails naming any workflow that installs the newest

#### Scenario: a version bump
- **WHEN** a change bumps the pinned Maestro version
- **THEN** it changes only that version and the tests that pin it, and every try-out made on the old version stops
  counting

#### Scenario: a system image moves
- **WHEN** the Android system image revision moves after a round
- **THEN** that round still counts (GitHub's image rollouts flip between machines), and the new revision is on the
  next run's record and summary

#### Scenario: versions in every run
- **WHEN** any Android or iPhone run or round ends
- **THEN** its summary names the Maestro, system image and runtime versions it used

### Requirement: No shared run of a test without a clean try-out

The dispatcher (Android and iPhone), the landing robot and the pre-push hook (pushes to land/ and main) SHALL refuse
a shared run, a branch or a push when a new, changed or affected test it would run has no clean try-out for its exact
versions, naming each test and the lab/ push that fixes it. A push to preview/ SHALL need clean try-outs only for the
code tests its build check runs.

#### Scenario: a new Android flow without a try-out
- **WHEN** a chat dispatches `--only uf438a` on land/x and uf438a's version has no clean round
- **THEN** the dispatcher exits 7 with "REFUSED (try-out): uf438a has no clean try-out for this version. Push this
  branch to lab/<topic> and wait for 'clean'."

#### Scenario: a new flow with a clean try-out
- **WHEN** the same version has a clean round on both profiles and the same change key
- **THEN** the run starts as today

#### Scenario: a changed iPhone flow without a try-out
- **WHEN** a chat dispatches an iPhone trial that runs a changed flow with no clean round
- **THEN** the dispatcher exits 7 and names the flow

#### Scenario: a changed shared step without its whole try-out run
- **WHEN** land/x changes sub-see.yaml and only its 5 callers had clean rounds
- **THEN** the robot holds land/x with "held: no clean try-out: whole Android run in try-out mode" and starts no
  phone item

#### Scenario: an app change that affects old flows
- **WHEN** a push to land/x changes a screen's words, flows a and c are affected, and neither has a clean round for
  the new change key
- **THEN** the pre-push hook refuses the push and names a and c

#### Scenario: a test-only change with clean rounds
- **WHEN** only flows changed and each has a clean round for the same change key
- **THEN** the push, the robot and the dispatcher let it through

#### Scenario: a new unit test without a try-out
- **WHEN** a push to land/x adds a unit test with no clean round
- **THEN** the pre-push hook refuses the push and names the test

#### Scenario: a preview/ push with a new phone flow
- **WHEN** a push to preview/x adds a new phone flow with no round, and its code tests have clean rounds
- **THEN** the push goes through (no shared phone run starts on preview/ before his Preview yes), and the Preview
  app builds

#### Scenario: a preview/ push with a new unit test
- **WHEN** a push to preview/x adds a unit test with no clean round
- **THEN** the pre-push hook refuses the push and names the test

#### Scenario: the robot backs up the push check
- **WHEN** land/x reaches the robot with a new flow and no clean round (the push check crashed and let it through)
- **THEN** the robot starts no phone item and its log says "held: no clean try-out: uf438a"

#### Scenario: a clean rebase keeps the try-outs
- **WHEN** the robot rebases land/x and its change key stays the same
- **THEN** its try-outs still count, as its phone runs do

#### Scenario: a red-main fix that changes a test
- **WHEN** a branch whose tip says "Fixes red: <run>" changes a unit test with no clean round
- **THEN** the push is refused like any other; a code-test round takes about 5 to 10 minutes

#### Scenario: still works: a branch with no test touched
- **WHEN** land/x changes only scripts/ and docs/ files no test reads
- **THEN** no try-out is asked for and the robot lands it as before

#### Scenario: still works: a paperwork push to main
- **WHEN** a push to main changes only paperwork
- **THEN** the push goes through as today

#### Scenario: still works: a phones-skip branch
- **WHEN** land/x's tip says "Phones-skip: needs the new server function"
- **THEN** no phone try-out is asked for, its code tests still need theirs, and the robot lands it as today

### Requirement: A test version that went red as a test fault is not run again

A test version new or changed at the red run's commit (decision D2) whose shared run went red as a test fault (a
WRONG TEST label, or a docs/qa/test-faults.jsonl row naming that run) SHALL be refused by the dispatcher, the robot,
the pre-push hook and the cloud re-run until its file changes and has a clean try-out. The refusal SHALL name every
other test using the same removed word or test id. Old main tests and the nightly SHALL never be refused by it.

#### Scenario: F438 red 7 again
- **WHEN** a chat dispatches uf438a at the version that went red at step (j2) in run 50275887354
- **THEN** the dispatcher exits 8 with "REFUSED (faulty version): uf438a went red as a test fault in run 50275887354.
  Fix the test, try it out on lab/, then run it."

#### Scenario: the fixed version
- **WHEN** the flow changes and the new version has a clean round
- **THEN** the run starts

#### Scenario: the family is named
- **WHEN** the red came from a word the app no longer shows
- **THEN** the refusal lists every other flow that looks for that word, from the selector check

#### Scenario: an iPhone flow
- **WHEN** an iPhone flow version went red as a test fault
- **THEN** an iPhone trial that runs it is refused the same way

#### Scenario: a unit test
- **WHEN** a unit test version went red as a test fault in the build check
- **THEN** the pre-push hook refuses a push that carries the same version

#### Scenario: an app bug is not a faulty version
- **WHEN** the red is labelled APP BUG
- **THEN** the test version is not refused; the app gets fixed

#### Scenario: still works: an old main flow's wrong-test red
- **WHEN** a flow unchanged since main goes red labelled WRONG TEST in a shared run or the nightly
- **THEN** no faulty version is recorded for it, the next dispatch and the next nightly run it as today, and the red
  still gets its fault-log and time-lost rows

### Requirement: No automatic second try for a new or changed test

The Android runner's part retry SHALL be off for a part that runs a new or changed flow, printing "NO RETRY <U>: new
or changed flow". qa-cloud-retry.yml SHALL not re-run a run on lab/ or try/, or a run whose red part or iPhone group
runs a new or changed flow (whatever its label, so a test fault wrongly labelled a cloud fault is covered too), and
SHALL say why in its log. A WRONG TEST red on an old flow SHALL keep the landing robot's rule (re-run once on land/).

#### Scenario: the F438 automatic second try
- **WHEN** the F438 Android run 50275887354 on preview/pick-exercises-by-body-part goes red in its new part uf438a
- **THEN** no attempt 2 starts, and the cloud re-run's log says "no re-run: the red part runs a new or changed flow"

#### Scenario: a new flow's part on land/
- **WHEN** part uf438a, which runs a new flow, fails on land/x
- **THEN** the runner prints "NO RETRY UF438A: new or changed flow" and does not run it again

#### Scenario: a new iPhone flow
- **WHEN** a new iPhone flow fails in its group
- **THEN** the job does not run it again, and the cloud re-run skips the run

#### Scenario: a wrong-test red on a new or changed flow
- **WHEN** a red run's WRONG TEST row is on a part or iPhone group that runs a new or changed flow
- **THEN** the cloud re-run starts nothing and says "no re-run: the red part runs a new or changed flow"

#### Scenario: a test fault labelled a cloud fault on a new flow
- **WHEN** run 50275887354's red part uf438a, which runs a new flow, is labelled CLOUD MACHINE (TF-148)
- **THEN** the cloud re-run starts nothing, because the part runs a new or changed flow

#### Scenario: a try-out round
- **WHEN** a qa-tryout.yml round ends red
- **THEN** the cloud re-run does nothing

#### Scenario: still works: an old flow's cloud red
- **WHEN** a part that runs only old flows goes red and every red row is CLOUD MACHINE
- **THEN** it is re-run once as today

#### Scenario: still works: old flows keep their tries
- **WHEN** a part that runs only old flows fails once in a shared run
- **THEN** the runner gives it its second try as today

#### Scenario: still works: an old flow's wrong-test red on land/
- **WHEN** a qa-device.yml run on land/x is red only with WRONG TEST rows on parts that run old flows
- **THEN** the re-run robot re-runs its failed jobs once, as the landing robot's rule says

### Requirement: Every gate ignores try-out runs

The release check (phone_gate.py, Android and iPhone lanes), the dispatcher's twin check and the robot's green-CI
rule SHALL ignore every run on lab/ or try/ and every qa-tryout.yml run, whatever its commit, name or result. One unit
test SHALL pin all three. A try-out SHALL never count as release proof or as a twin.

#### Scenario: a green try-out on the release commit
- **WHEN** a qa-tryout.yml round ended success on commit C and C becomes the release commit
- **THEN** the release check counts nothing from it and asks for its own runs on C

#### Scenario: the pilot's try/ run
- **WHEN** a run named "Device QA (partial uf438a, api 34, profile owner)" ran green on try/pilot-f438 at commit C, and
  C becomes a release commit
- **THEN** the release check does not count it

#### Scenario: a running try-out is not a twin
- **WHEN** a round runs on commit C and a chat dispatches the same flows on land/x at C
- **THEN** the dispatcher does not call it a twin and starts the shared run

#### Scenario: the robot counts no try-out as a build check
- **WHEN** a try-out round on lab/x is green at commit C
- **THEN** the robot does not count it as land/x's build check at C

#### Scenario: an iPhone flow in a try-out
- **WHEN** qa-tryout.yml runs an iPhone flow through ios.yml's flow-path input
- **THEN** the run is recorded under qa-tryout.yml, never as an "iPhone trial only=..." run the iPhone gate reads

#### Scenario: the pinning test
- **WHEN** one of the three gates stops ignoring lab/, try/ or qa-tryout.yml runs
- **THEN** the unit test fails and names that gate

### Requirement: The dispatcher starts iPhone runs

scripts/ci/qa_dispatch.py SHALL start ios.yml trial runs (`--phone ios --only <names>`) and whole iPhone runs
(`--phone ios` with no --only) as well as Android runs (`--phone android`, the default), with the same twin check,
try-out gate, faulty-version refusal and Preview gate for both phones. A chat SHALL start every iPhone run through it.

#### Scenario: an iPhone trial
- **WHEN** a chat runs `qa_dispatch.py --phone ios --ref land/x --only ios-gate-qr` and the gates pass
- **THEN** an ios.yml run "iPhone trial only=ios-gate-qr" starts on land/x's head

#### Scenario: a whole iPhone run
- **WHEN** a chat runs `qa_dispatch.py --phone ios --ref main`
- **THEN** an ios.yml whole run starts on main's head

#### Scenario: an iPhone twin
- **WHEN** the same iPhone trial is queued or running on the same commit
- **THEN** the dispatcher exits 3 and names that run (ios.yml would otherwise cancel the older one, R-963)

#### Scenario: an unknown iPhone name
- **WHEN** --only names a trial that is not one of ios.yml's trial names
- **THEN** the dispatcher exits 1 and names the unknown name

#### Scenario: still works: Android dispatches
- **WHEN** a chat dispatches an Android run with today's arguments
- **THEN** it behaves as today, with the same exit codes 0, 1, 3, 4, 5 and 6

### Requirement: Shared phone runs on preview/ wait for his Preview yes

The dispatcher SHALL refuse a shared phone run, Android or iPhone, on preview/<id> until that branch's
openspec/changes/<id>/tasks.md holds a "Preview yes:" line or a "Preview skipped:" line the land/ push would allow. A
try-out round on lab/<id> SHALL be allowed before it. openspec/config.yaml SHALL say both (R5).

#### Scenario: before his Preview yes
- **WHEN** a chat dispatches `--only uf438a` on preview/pick-exercises-by-body-part and tasks.md has no "Preview yes:"
  line
- **THEN** the dispatcher exits 9 with "REFUSED (Preview): shared phone runs on preview/ wait for his Preview yes.
  Run a try-out on lab/<id> instead." (G8: about 9 h of early runs)

#### Scenario: after his Preview yes
- **WHEN** tasks.md on the branch holds "Preview yes: \"looks good\" (2026-12-19 10:00)"
- **THEN** the run starts

#### Scenario: an iPhone run on preview/
- **WHEN** a chat dispatches an iPhone trial on preview/x before the line
- **THEN** the dispatcher exits 9 the same way

#### Scenario: a try-out before his yes
- **WHEN** a chat pushes lab/pick-exercises-by-body-part before his Preview yes
- **THEN** the round runs (a try-out is not a long test, R4)

#### Scenario: the config words
- **WHEN** openspec/config.yaml is read after this change
- **THEN** the tasks rule on the Preview gate adds "Shared phone runs (Android and iPhone, through
  scripts/ci/qa_dispatch.py) come after that line in tasks.md; before it a plan has only unit tests, the type check
  and try-out rounds on lab/<change id>; the dispatcher refuses earlier shared runs.", and the apply guidance reads
  "Gate 'Preview: yes' (his normal rule, 17 Dec 2026): never push land/ or start a shared phone run on preview/
  before tasks.md holds ..." with the rest unchanged

#### Scenario: still works: Preview builds
- **WHEN** a chat pushes preview/<id>
- **THEN** preview.yml builds the MettleUp Preview test app as today

### Requirement: The iPhone start guard is switched on last

The last task of this change SHALL set IOS_GUARD = True in ~/.claude/hooks/qa_dispatch_guard.py, only after the
dispatcher's iPhone mode is on main, and prove one blocked hand-started iPhone run. Until then IOS_GUARD SHALL stay
False.

#### Scenario: set IOS_GUARD = True and prove one blocked hand-started iPhone run
- **WHEN** after the switch a chat runs `gh workflow run ios.yml --ref main -f only=ios-gate-qr` by hand
- **THEN** the guard refuses the command and names the dispatcher command to use, and GitHub's run list shows no new
  ios.yml run

#### Scenario: an iPhone run through the dispatcher passes the guard
- **WHEN** the same trial is started through qa_dispatch.py --phone ios
- **THEN** the guard lets it through and the run starts

#### Scenario: the guard stays off before the dispatcher can start iPhone runs
- **WHEN** the dispatcher's iPhone mode is not yet on main
- **THEN** IOS_GUARD is False and hand-started iPhone runs pass as today

#### Scenario: still works: Android hand starts are refused as today
- **WHEN** a chat starts qa-device.yml by hand
- **THEN** the guard refuses it as today; commands that start no phone run pass, and the hook still fails open

### Requirement: Every quick check declares what it reads and runs before the push

Each ci.yml check step's script SHALL declare the paths it reads, and a test SHALL pin that every step has one. A
push that changes a declared path SHALL run that step before the push on just the changed files. A step over 60
seconds on them SHALL say where it runs instead; a step whose paths the push does not change SHALL not run and SHALL
say that land CI runs it. No step SHALL be skipped silently.

#### Scenario: the tap lint before the F438 push
- **WHEN** a push changes a flow and the tap lint once took over 60 s here
- **THEN** the tap lint runs on just that flow, in seconds, and flags its 2 word taps before the push (F438 red 1)

#### Scenario: a new step with no declared paths
- **WHEN** a check step is added to ci.yml without declared paths
- **THEN** the pinning test fails and names the step

#### Scenario: a docs file a guard reads
- **WHEN** a push changes a fixture path that the scope guard reads (the TF-024 and TF-038 cases)
- **THEN** the scope guard runs before the push

#### Scenario: a step still slow on the changed files
- **WHEN** a step takes over 60 s on just the changed files of a push to lab/x
- **THEN** the push prints "<step>: runs first in the try-out (over 60 s here)", and the try-out runs it before any
  phone

#### Scenario: a step still slow on a land/ push
- **WHEN** a step takes over 60 s on just the changed files of a push to land/x, preview/x or main
- **THEN** the push prints "<step>: over 60 s here; land CI runs it", and never names a try-out that the push does
  not start

#### Scenario: nothing left out silently
- **WHEN** any step is not run before the push
- **THEN** the push output names it and where it runs instead

#### Scenario: still works: a push that changes nothing a step reads
- **WHEN** a push changes no declared path of any step
- **THEN** no step runs before the push, each prints "<step>: not run here (it reads nothing this push changes); land
  CI runs it", and the overdue-row and 2-day label blocks still fire

### Requirement: maestro check-syntax replaces the home-made parse step

ci.yml SHALL run a flow syntax check with no Maestro and no Java on the changed Android and iPhone flow files in place
of the "Phone-test files parse" step, and the same check SHALL run before the push. Every try-out round SHALL run the
syntax check first, with `maestro check-syntax` there only when it is proven at the pinned version.

#### Scenario: a flow file that does not parse
- **WHEN** a pushed flow file does not parse (the TF-014 case)
- **THEN** the round's first step names the file and line and the round reads "1 fault found" before any phone starts

#### Scenario: the old step is gone
- **WHEN** ci.yml is read after this change
- **THEN** it has no step named "Phone-test files parse"

#### Scenario: still works: flows that parse
- **WHEN** every changed flow parses
- **THEN** check-syntax passes and the round goes on

### Requirement: A lint refuses risky test lines

A lint SHALL refuse, in new or changed files: a test that opens a live data file under docs/ without a fixture copy;
a `repeat` without `times`; an AI assert (assertWithAI, assertNoDefectsWithAI); `optional` on an assert without a
"# why" line; and a workflow `runs-on` other than ubuntu-latest, ubuntu-24.04, macos-26 or macos-15. Lines already on main SHALL
sit in a baseline that may only shrink.

#### Scenario: a test that reads the live fix-me list
- **WHEN** a new release-check test opens docs/qa/fix-me.json (the TF-122 and TF-140 cases)
- **THEN** the lint refuses it and names the file and the fixture copy to use

#### Scenario: a repeat with no limit
- **WHEN** a changed flow has `repeat` with `while` and no `times`
- **THEN** the lint refuses the line

#### Scenario: an AI assert
- **WHEN** a new flow uses assertWithAI
- **THEN** the lint refuses the line

#### Scenario: an optional assert
- **WHEN** a changed flow adds `optional: true` to an assertVisible with no "# why" line
- **THEN** the lint refuses it, and the same line with "# why: <reason>" above it passes

#### Scenario: a paid machine
- **WHEN** a workflow change sets `runs-on: macos-15-xlarge`
- **THEN** the lint refuses it as a paid machine

#### Scenario: iPhone flows too
- **WHEN** a changed .maestro/ios/ flow has one of these lines
- **THEN** the lint refuses it the same way

#### Scenario: still works: lines already on main
- **WHEN** the lint runs on main's flows and tests after this change
- **THEN** no existing line is newly refused (the one optional assert on main is in the baseline)

### Requirement: A changed flow cannot weaken itself silently

For each changed flow, a check SHALL compare it with main's copy and refuse it when its check count falls, a check
gains `optional` or a `when:`, or a looked-for word widens to `.*`, unless the change adds a "# removed-check: <why>"
line at that place.

#### Scenario: a deleted check
- **WHEN** a changed flow drops an assertVisible
- **THEN** the check refuses it and names the step

#### Scenario: an added optional or when
- **WHEN** a check in a changed flow gains `optional: true` or a `when:`
- **THEN** the check refuses it

#### Scenario: a widened word
- **WHEN** a changed flow's "Up next: Bench Press" becomes ".*"
- **THEN** the check refuses it

#### Scenario: a weakening with its reason
- **WHEN** the same change adds "# removed-check: the card is gone from this screen" at that place
- **THEN** the check passes

#### Scenario: iPhone flows too
- **WHEN** a changed .maestro/ios/ flow drops a check
- **THEN** the check refuses it the same way

#### Scenario: still works: a new flow or a stronger flow
- **WHEN** a flow is new (no copy on main) or a change only adds checks
- **THEN** the check passes

### Requirement: Every word and test id a flow uses is still in the app

The selector check SHALL refuse an Android or iPhone flow that looks for a word or test id the app source no longer
has, run on the new and changed flows and on every flow that uses a word or id the push removed. It SHALL read steps
inside `when:` blocks. Exercise names SHALL be checked against the catalog's display name and gear word, never a
search alias.

#### Scenario: the "Barbell Back Squat" line
- **WHEN** the check reads apps/mobile/qa/uat-rel-f438a-pick.yaml at 5dff7fce0
- **THEN** it flags line 1093 "Barbell Back Squat" (the app shows "Barbell Squat") and no other line

#### Scenario: a removed test id
- **WHEN** a push hides a help button and removes its test id (the TF-034 case)
- **THEN** every flow that waits for that id is named, changed or not

#### Scenario: a removed word
- **WHEN** a push removes the words "Add member" from the app
- **THEN** every flow that looks for them is named

#### Scenario: steps inside a when block
- **WHEN** a changed flow's check sits inside a `when:` block
- **THEN** the check reads it

#### Scenario: an iPhone flow
- **WHEN** a changed .maestro/ios/ flow looks for a word the app no longer has
- **THEN** the check refuses it

#### Scenario: still works: words a flow types itself
- **WHEN** a flow looks for words it typed itself ("zzz press") or a text on the allow list
- **THEN** the check passes them (no repeat of the pilot's CI false alarm)

### Requirement: Words the app picks by state show their variants

When a flow looks for a word the app picks by state (a label chosen by a condition, such as "Up next" or "Done"),
the selector check SHALL list every variant and the state each needs as a note, never a refusal, and the try-out
SHALL show which variant each such step saw.

#### Scenario: F438 red 7
- **WHEN** step (j2) looks for "Up next: ..."
- **THEN** the note says "Up next" is one of 2 variants, "Done" when every workout was done that day (upNext.ts), and
  the try-out line for (j2) says it saw "Done: New routine"

#### Scenario: a word with one form
- **WHEN** a flow looks for a word the app always shows the same way
- **THEN** no note is written

#### Scenario: a note never fails the check
- **WHEN** the selector check writes variant notes and finds no missing word
- **THEN** it passes

### Requirement: The tap lint reads choice labels and counts shared ids

tap_lint.py SHALL read labels chosen by a condition (`{x ? 'A' : 'B'}`) and SHALL not refuse a word tap whose words
are in such a label. When it names a test id, it SHALL say how many controls share it. A word tap on a named control
whose words are in no choice label SHALL still be refused (R-874).

#### Scenario: the "Remove demo data" tap
- **WHEN** a flow taps the words "Remove demo data" (f1ea2111)
- **THEN** the lint does not refuse it and gives no advice to tap tracker-tab-bar-remove-demo-data

#### Scenario: a shared id
- **WHEN** the lint names danger-link-button
- **THEN** it says "4 controls share this id"

#### Scenario: still works: R-874
- **WHEN** a flow taps the fixed words of a named control
- **THEN** the lint still refuses it and names the control's id

### Requirement: The runs around the try-out keep working

For tests that are not new, changed or affected, the landing robot, the release check, the nightly runs, the flaky
fence (the fix-me list), Preview builds, the labeller, ci.yml and every phone run SHALL behave as before this change.

#### Scenario: still works: the landing robot
- **WHEN** land/x has no new, changed or affected test
- **THEN** the robot lands it as before; the two phone-changing parts still run once and the owed-lock hold is
  unchanged

#### Scenario: still works: the robot's phone items after clean try-outs
- **WHEN** land/x's tests have clean rounds
- **THEN** the robot starts its phone items with the change key, waits for them and names PHONES RED as before

#### Scenario: still works: the release check
- **WHEN** the release check runs on a release commit
- **THEN** that commit's runs count exactly as before, and the iPhone release base still takes the newest green whole
  run

#### Scenario: still works: the nightly
- **WHEN** the nightly starts its whole runs on main
- **THEN** the try-out gate refuses none of them, and the nightly never cancels and never repeats a finished run

#### Scenario: still works: the flaky fence
- **WHEN** an old flow fails once and passes on its second try in a shared run
- **THEN** it is still listed as FLAKY on the fix-me list, protected flows still run once, and no try-out round is
  ever written to the fix-me list

#### Scenario: still works: Preview builds
- **WHEN** a chat pushes preview/<id> whose code tests have clean rounds
- **THEN** the Preview app builds as today

#### Scenario: still works: the labeller
- **WHEN** qa_label.py labels its fixture set
- **THEN** every APP BUG, WRONG TEST and CLOUD MACHINE verdict is the same as before

#### Scenario: still works: the build check on shared branches
- **WHEN** a push goes to main, land/ or preview/
- **THEN** ci.yml runs the same jobs as before

#### Scenario: still works: the phone planner
- **WHEN** flows_to_check.py plans a change
- **THEN** it maps the same flows to the same parts as before

#### Scenario: still works: members, owners, staff, trainers and HQ
- **WHEN** this change lands
- **THEN** no app, panel or HQ code changes and nobody outside the test tools sees a difference

## MODIFIED Requirements

### Requirement: The robot works out the phone tests a land branch touches
For a land/ branch whose own diff touches `apps/mobile/src/`, `apps/dashboard/src/`, `apps/mobile/qa/` or
`.maestro/ios/`, the landing robot SHALL run flows_to_check.py from main on the branch's files and SHALL turn its
plan into items: Android on both phones, iPhone trials, and the journeys when the plan names one. Other branches and
land/release-* SHALL have none. A phone-test tool edit SHALL need a clean whole Android try-out, not a strict whole
run.

#### Scenario: A change to an app screen
- **WHEN** a land/ branch changes a file under apps/mobile/src/ and flows_to_check.py gives parts a and c
- **THEN** the robot's items are a partial run `only=a,c` on profile default and one on profile owner, both on API 34

#### Scenario: A change that reaches most screens
- **WHEN** flows_to_check.py names a broad file, or gives 13 or more parts
- **THEN** the Android items are a whole run on profile default and a whole run on profile owner

#### Scenario: iPhone names that run alone
- **WHEN** the plan's iPhone names are ios-gate-qr, ios-r950 and ios-store-shots
- **THEN** the items are a trial `only=ios-gate-qr` and a separate trial `only=ios-r950`, and no store-pictures trial

#### Scenario: ios-r1014 runs alone
- **WHEN** the plan's iPhone names are ios-gate-qr and ios-r1014
- **THEN** the items are a trial `only=ios-gate-qr` and a separate trial `only=ios-r1014`

#### Scenario: A phone-test tool edit
- **WHEN** a land/ branch changes apps/mobile/qa/run-device-qa.sh or another land.PHONE_TOOLS file and gets no Android
  item from the plan
- **THEN** the robot starts no strict whole Android run; it lands the branch only when a whole Android run in try-out
  mode on the branch's versions is clean

#### Scenario: still works: a branch with no app or phone-test file
- **WHEN** a land/ branch changes only files under scripts/ and .github/
- **THEN** it has no phone items and lands after its build check passes, as before

#### Scenario: still works: a release branch
- **WHEN** land/release-0.86.0 changes the version line in apps/mobile/app.json while landing is paused
- **THEN** it has no phone items and lands as before

### Requirement: Unprotected panel tests and iPhone flows get one second try; protected ones do not
In CI, a panel test outside the protected specs SHALL run once more when red; an iPhone flow outside IOS_NO_RETRY
that is not new or changed SHALL run once more after the app is installed again on the same simulator. A pass on the
second try SHALL keep the run green and be listed as FLAKY in the run summary. A test red on both tries SHALL stay
red. Protected panel specs, IOS_NO_RETRY flows, new or changed iPhone flows and unit tests SHALL run once.

#### Scenario: An unprotected panel test fails once and then passes
- **WHEN** a panel test outside the protected project fails in the CI build check and passes on its retry
- **THEN** the build check is green and its summary lists the test as FLAKY with a warning

#### Scenario: A protected panel test fails once
- **WHEN** a panel spec in the protected project (for example the sell or renew spec) fails
- **THEN** it does not run again and the build check is red

#### Scenario: An unprotected iPhone flow fails once and then passes after a reinstall
- **WHEN** an iPhone flow outside IOS_NO_RETRY fails for a reason other than the driver starting, and passes after the
  app is installed again
- **THEN** the job is green, the log shows `FLAKY <flow>`, and the first try's log is kept outside the picture folders

#### Scenario: A protected iPhone flow fails once
- **WHEN** a flow in IOS_NO_RETRY (for example a Plus purchase or ios-r866-verify) fails
- **THEN** it does not run again and its job is red

#### Scenario: A new or changed iPhone flow fails once
- **WHEN** an iPhone flow that is new or changed on its branch fails in a shared run
- **THEN** it does not run again, its job is red, and the log says "NO RETRY <flow>: new or changed flow"

#### Scenario: A unit test fails
- **WHEN** a vitest unit test fails
- **THEN** it runs once only and the build check is red

### Requirement: A red Android phone run on a land/ branch re-runs once by itself
The re-run robot SHALL re-run the failed jobs of a red Android phone run (qa-device.yml) on a land/ branch once,
within 900 s of the red, when no red row is APP BUG, no red part runs a new or changed flow, every red job's log was
read, the run is attempt 1, ended in failure, has no newer run, and comes from this repo. An APP BUG red SHALL never
re-run by itself, and a red part that runs a new or changed flow SHALL never re-run by itself, whatever its label
(change 12a, decision D1: a WRONG TEST red on a new or changed flow is not re-run). iPhone runs and journeys SHALL
keep today's rule (a re-run only when every red row is CLOUD MACHINE and no red group runs a new or changed flow).

#### Scenario: what counts as a newer run on a land/ branch
- **WHEN** another run of the same workflow on the same land/ branch was created after the red run
- **THEN** it is newer when its "[land <key>]" change key differs from the red run's, or when its title without the
  "[land <key>]" tail equals the red run's (same profile, same parts); on other branches the check stays as today (a
  later run with the same title), and a run list that cannot be read counts as newer

#### Scenario: faulty-test rows only, on old flows
- **WHEN** attempt 1 of a qa-device.yml run on land/x ends in failure, every red row is WRONG TEST and no red part runs
  a new or changed flow
- **THEN** the re-run robot re-runs its failed jobs once, starting within 900 s of the red

#### Scenario: a faulty-test row on a new or changed flow
- **WHEN** attempt 1 of a qa-device.yml run on land/x ends in failure and a WRONG TEST row is on a part that runs a new
  or changed flow
- **THEN** the re-run robot does not re-run it, and its reason reads "no re-run: the red part runs a new or changed
  flow"

#### Scenario: UNKNOWN rows, or any mix with no app bug
- **WHEN** the red rows of a qa-device.yml run on land/x are UNKNOWN, CLOUD MACHINE, or any mix of CLOUD MACHINE,
  WRONG TEST and UNKNOWN, and no red part runs a new or changed flow
- **THEN** the re-run robot re-runs the failed jobs once

#### Scenario: no red rows
- **WHEN** attempt 1 of a qa-device.yml run on land/x ended in failure, the labeller gave no red row, and no red part
  runs a new or changed flow
- **THEN** the re-run robot re-runs the failed jobs once

#### Scenario: still works: an iPhone or journeys red on a land/ branch
- **WHEN** an ios.yml or qa-journeys.yml run on land/x ends red with a WRONG TEST or UNKNOWN row
- **THEN** the re-run robot does not re-run it, and its reason reads "a red job is not the cloud machine (only Android
  phone runs on land/ branches re-run other reds)"
- **AND** when every red row of that run is CLOUD MACHINE and no red group runs a new or changed flow, it re-runs once,
  as today

#### Scenario: a later run for a newer change key
- **WHEN** a qa-device.yml run titled "... [land k1]" on land/x ends red with only WRONG TEST rows on old flows, and a
  qa-device.yml run titled "... [land k2]" on land/x was created after it
- **THEN** the re-run robot does not re-run it, with the reason "a newer run started (a later run of the same kind, or
  one for a newer change key)", so a re-run never takes the concurrency group's waiting place from the newer push's
  run

#### Scenario: the other profile's run of the same key
- **WHEN** a default-profile qa-device.yml run "Device QA (Android emulator) [land k1]" on land/x ends red with only
  WRONG TEST rows on old flows, and "Device QA (owner phone, api 34) [land k1]" was created after it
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
