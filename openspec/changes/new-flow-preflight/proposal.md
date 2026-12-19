# Proposal: a new or changed test proves itself in a try-out before any shared run (F406 change 12, card R-1099)

Rewritten 18 Dec 2026 as the plan for the approved faulty-test fix (owner "Yes, go", 13:36 UTC). It replaces the first
version (commit ada7ae26d): one more lint per fault, which in a trial on real lines named 3 of the 6 F438 reds and
raised 13 false alarms on green flows. The Mentor view comes first, the Owner summary next; everything after it is
for the builder, the critic and the verifier.

## Mentor view

**Is this the right problem?** Yes, and it is bigger than F438. From 5 to 18 Dec, 55 cloud runs went red because a
test or a checker was wrong, not the app: about 108 hours of red runs (replay of the fault log and the time-lost log,
18 Dec). Nothing fell after the 16 Dec plan: 16 faulty reds, about 26 h, in the next two days. Every one was born at
the moment a test or a checker rule was written or changed, or when the app's words changed under an old test.
Changes 1 to 11 fixed waiting, labels, queue, robot and fence: the time AFTER a test is written. None acted at the
moment of writing.

**The fix in one line.** A new, changed or affected test first runs in a try-out: our own cloud run that shows every
fault at once, blocks nobody and is counted apart. A machine refuses any shared run of a test that has no clean
try-out. The quick checks run before every push, with no holes.

**Where I push back.**
1. The first version of this change is dropped (3 of 6 reds named, 13 false alarms). Lints alone cannot see screen
   state; only a run on a phone can.
2. The approved design's try-out covered phone tests only. 16 of the 55 reds (about 22 h, a fifth) were unit tests,
   panel Worker tests and panel journeys. The try-out takes every kind of test, or the cover falls to about 80%.
3. A try-out must also run the old tests a change affects (the app's words or screens moved under them): 7 rows,
   about 14 h. Without them the cover is about 88%, under the 95% bar.
4. "Every step optional" alone wastes most of an Android round. In the pilot one missed step left the phone on the
   wrong screen and about 74 fake warnings followed: about 28 of 43 minutes. Long tests run in sections that each
   start from a known screen, and a section ends after 3 warnings in a row.
5. A try-out that "ends green" must never count as a pass. The test tool calls a run with only warnings a success,
   and today's release check and dispatcher would count it. The try-out gets its own workflow and run name, and
   every gate ignores it.
6. Too big for one change (lesson, 18 Dec: change 11 with 11 parts overran a helper twice). Four changes of at most
   6 parts each; the first carries about two thirds of the saving.

**What not to build.** Paid device clouds (Maestro Cloud about Rs 22,000 a device a month; Genymotion about Rs 264 an
hour): our own GitHub runs cost Rs 0 while the repo is public. Ten repeats of each new test (5 to 20 h per test with
30 to 126 minute tests). An AI that "self-heals" tests (it hides the fault). A size cap on tests (it clashes with the
one-full-real-workout UAT rule; sections do the job). A run of each new test on the old app to prove it can fail
(adds a round per test; revisit once the daily numbers hold at 2 rounds or fewer).

**Cost and risk.** Rs 0 while the repo is public. If it ever turns private: about Rs 70,000 to 1,10,000 a month for
Macs and stored pictures (estimate), so the lanes refuse paid machines and keep pictures 7 days. The shared cache is
already over its free limit (10.74 of 10 GB, read 18 Dec), so kept app copies get a budget. Risk: the try-out lives
next to the most fragile files (the Android runner is 6,386 lines), so it gets its own small workflow with a
known-good and a known-bad sample test run on every change to it. Risk: an optional step looks for 7 seconds, a
strict one for 17, so a slow screen can warn in a try-out; it is reported as a slow screen and the strict run decides.

**My recommendation.** Build 12a (this folder) now; 12b, 12c and 12d follow, each with its own plan, critic and
build. Lane Standard. One question for him, needed by 12b only.

## Owner summary

**What you asked.** 16 Dec: "I just do not want to say that a cloud test run failed because of a faulty test ever
again." 18 Dec: "Just fix it. ... I don't want my time, token, and quality of outputs affected at all." 18 Dec, from
the F438 chat: "fix the rules in a way that in future such issues are detected in the first time and then fixed
accordingly." 18 Dec 13:36 UTC: "Yes, go."

**The goal and how it is measured (decision A, 18 Dec).** Zero faulty reds in every run that checks the app: every
branch, the landing robot, the nightly runs, releases and your builds. Try-out reds are counted apart, as "try-out
rounds per new test", target 2 or fewer. A machine shows both every day, with the try-out minutes per new test next
to the red-run minutes they replaced.

**My view, in 3 lines.**
1. A new or changed test tries itself out first, in a run that shows every fault at once and blocks nobody.
2. No shared run starts for a test without a clean try-out: a machine refuses it, not a rule I must remember.
3. Quick checks run before every push with no gaps, and the built app is reused, so a round takes 10 to 25 minutes.

**Four changes, in this order.**

| Change | What it does | What it saves |
|---|---|---|
| 12a Try-out first (this one) | try-out for every kind of test, reused app build, one gate before any shared run, push checks with no gaps, a check that every word and name a test uses is still in the app | 42 of the 55 faulty reds, about 74 hours |
| 12b New tests report first | new tests and checker rules cannot turn a run red until they pass twice in a row; shared test steps fit long lists; long tests run in sections; all 21 iPhone checks every night on a timer that does not miss | 4 more reds, about 15 hours, and fewer try-out rounds |
| 12c Count every faulty red | a daily count on every branch; labels that never call a test fault a cloud fault; log rows that never jam the robot | proves the goal daily; about 3 h of robot jam and 25 minutes of wrong re-runs seen on 18 Dec |
| 12d Chat rules checked by a machine | who may stop which run; a broken rule found by a machine; "waiting for X" lines checked against what has landed | about 9 h of your testing lost on 18 Dec; its hook and rule edits come to you for a yes first |

**Cover.** All 55 faulty reds have a part that stops them: 12a about 74 h, 12b about 15 h, and about 21 h by stages
already built and holding. About 17 h of it must be proven by a replay in the design before the build starts. F438's
7th red and every pilot find are covered too.

**Expected minutes.**

| | Today | After |
|---|---|---|
| A faulty phone test in a shared run | about 147 minutes of red run on average, one fault per run | 0: the try-out shows it first |
| One Android try-out round | 73 minutes in the pilot (app rebuilt, 28 minutes of fake warnings) | about 25 minutes |
| One iPhone try-out round | 118 minutes in the pilot (app rebuilt, 6 unrelated checks dragged in) | about 18 minutes |
| The F438 tests | 7 faulty reds, about 474 minutes | 2 to 3 rounds, about 85 to 110 minutes, 0 faulty reds |
| A quick-check fault | up to 212 minutes of red build checks | seconds, before the push |
| An app change that touches old phone tests | lands straight away; a wrong old test shows up as a red shared run | waits about 10 to 45 minutes for a lab/ try-out round first; the robot then reruns those parts (about 25 Android and 18 iPhone machine minutes) |
| A Preview build (a preview/ push) | builds straight away | waits only for its code tests' try-out, about 5 to 10 minutes; the type check needs none |

**What changes for each role.** You: fewer "the test was wrong" reds, a daily count, and a "Faulty red" line in the
same turn if one still happens. Claude chats: a new test goes to a try-out first; a shared run without a clean
try-out is refused with the reason and the fix. The landing robot: refuses a branch without clean try-outs and never
counts a try-out as a pass. Members, gym owners, staff, trainers and HQ: nothing changes.

| Who | What they see | What they can do |
|---|---|---|
| You | a daily count of faulty reds (target 0) and try-out rounds per new test (target 2 or fewer) | nothing new; add one key for 12b (question 1) |
| A Claude chat writing a test | one report with every fault of the round, the words each step wanted and what the screen showed | fix and try again; a clean round opens the shared runs |
| The landing robot | which tests of a branch have clean try-outs | lands only branches whose new, changed and affected tests are clean |
| Members, owners, staff, trainers, HQ | no change | no change |

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| A try-out round ends | the chat that started it | "N faults found, first at step X", or "clean" | the run's own report | when the round ends, about 10 to 25 minutes |
| A shared run is refused | the chat | the reason and the try-out to run | the refusal message | at once |
| A faulty red still happens | you | what broke, the runs, the minutes, the fix | a "Faulty red" line in the chat's reply | the same turn |
| The day's count | you and the weekly review | faulty reds and try-out rounds per new test | the time-lost record on main (12c) | daily, after the nightly run |

**Design.** No new design: test tools only. No screen, card or word users read changes.

**Question 1 (needed by 12b, not now): the nightly timer for the iPhone checks.** Today only 11 of the 21 iPhone
checks run each night, and GitHub's own timer is unreliable (the robot's 15-minute timer fired about 4% of the time
when counted on 18 Dec). Option A: the Cloudflare timer that already runs the panel's daily jobs starts the nightly
iPhone run. It needs a GitHub key that can only start test runs in this one project, which you add through the
Add-a-key box: about 2 minutes, Rs 0. Option B: no key. A GitHub run that sleeps and restarts itself keeps the time:
Rs 0, but one GitHub machine stays busy all day, and if the chain breaks, nights are missed until someone notices. My
pick: A, because Cloudflare's timer is outside GitHub's queue and a missed night shows in its log.

## Why

From 5 to 18 Dec, 55 faulty reds cost about 108 h of cloud runs, and the F438 part A tests alone made 7 reds (about
474 minutes) on a preview branch that no machine counted. The stage where they are born (writing or changing a test,
or changing what an old test reads) has no machine check, and each red shows one fault per run.

## Root cause

None reached a member; each cost cloud time or his testing time that his hard goal forbids. One row per gap type.
Gap-register rows marked "owed" are added by the main chat naming new-flow-preflight (this helper edits one file).

| Gap | Stage that should have caught it | Why it missed | Type (register) | Fix | Re-run proof |
|---|---|---|---|---|---|
| Faulty reds on branches looked like success | planning (the measure) | wrong judgement: 16 Dec counted only runs that guard main | MEASURE-NARROWER-THAN-GOAL (in register, 18 Dec; repeat, so the stage is redesigned) | 12c C1 counts every branch; decision A | the 18 Dec replay: C1 counts all 16 reds of 16-18 Dec |
| A new test met its first run inside a shared run | tests (writing a test) | no stage: "run it once first" stayed a written rule | QUICK-CHECK-FOUND-LATE, ONE-RED-COSTS-A-WHOLE-RUN, FIX-ONE-STEP-PER-RUN (in register; repeats) | 12a A1, A2, A4 | replay the first F438 versions: one round names the faults, the gate refuses a shared run |
| Pre-push skipped the flow lints forever after one slow run | before the push | tool blind: ">60 s here last time" skip | CHECK-SKIPPED-FOREVER (in register, 18 Dec) | 12a A5 | the F438 push: the tap lint runs and flags the 2 word taps |
| The whole-flow read checked that words exist, not which variant the state shows; an alias read as a name | tests (the read before a cloud run) | tool blind | STATE-BLIND-READ, ALIAS-READ-AS-NAME (in register, 18 Dec) | 12a A6 and the try-out (A1) replace the hand read | A6 flags line 1093 on 5dff7fce0; the try-out shows "Done: New routine" at step (j2) |
| The tap lint advised the wrong id | tests (lints) | tool blind: labels chosen by a condition are unknown | LINT-ADVICE-WRONG (owed) | 12a A6 | the f1ea2111 word tap is no longer refused |
| The approved try-out covered phone tests only | planning (this plan) | caught at planning, before the build | TRYOUT-ONE-TEST-KIND (owed) | 12a A2 | the replay table: 16 code-test rows stopped |
| iPhone runs and re-runs bypassed the dispatcher | robot and dispatcher | no rule for iPhone; the dispatcher cannot start iPhone runs | PHONE-PATH-UNGUARDED (owed) | 12a A4 (the dispatcher starts iPhone runs), then H2's iPhone part switched on | last task: IOS_GUARD = True, one hand-started iPhone run refused |
| An automatic second try doubled a faulty red | robot and runner | the retry knows no "new test" | AUTO-RETRY-OF-NEW-TEST (owed) | 12a A4 | run 50275887354 would get no attempt 2 |
| Phone runs on preview before his Preview yes (about 9 h) | plan order and dispatcher | the stop existed only at the land/ push | PREVIEW-GATE-ONLY-AT-LANDING (owed) | 12a A4 and R5 | a shared run on preview/pick-exercises-by-body-part before "Preview yes" is refused |
| A new checker rule turned runs red first | tests (checkers) | 16 Dec plan T5 never built | NEW-CHECKER-BLOCKS-FIRST (owed) | 12b B1 | TF-139's rule reports only |
| Copied never-appearing waits hide fixed pauses (19 files) | tests (shared steps) | no lint | HIDDEN-FIXED-PAUSE (owed) | 12b B3 | the lint names the 19 files |
| A test fault labelled a cloud fault, then re-run | run labels | adb lines win over the test's own failure | CLOUD-LABEL-HIDES-TEST-FAULT (owed) | 12c C2 | run 50275887354's log reads as a test fault |
| Log rows from two branches jammed the robot (about 3 h) | robot | the robot cannot fix a merge conflict | LOG-ROWS-CONFLICT (owed) | 12c C3 | the R-1089 conflict lands with both rows |
| Writing a time-lost row alone passed the misses check | hooks | any mention passes | LOG-CHECK-ANY-MENTION (owed) | 12d D2 | the F438 chat's stop would be held |
| A chat waited about 9 h for a tool already on main | hand-over and status | a wait line is prose from memory | WAIT-NEVER-RECHECKED (owed) | 12d D3 | the 1a chat's 14:07 reply would be refused |

## What Changes

**The split.** Four linked changes under card R-1099, built in this order. This folder carries 12a only; 12b to 12d
get their own folders, each with its own plan, critic, build and verify. Each part names what it replaces: a fix
replaces an old check; it never only adds one. Rule edits R1 to R4 and hook edits H1 and H2 (owner yes, 18 Dec
13:36 UTC) are applied outside these changes by other helpers; R5 is part of 12a.

### 12a `new-flow-preflight` (this folder): try-out first (6 parts)

Build order inside 12a: A5, A6, A3, A1, A2, then A4 last, so nothing is refused before the try-out exists.

1. **A1 Try-out lane for phone tests (Android and iPhone).** A push to `lab/<topic>` starts a new workflow,
   `.github/workflows/qa-tryout.yml`, whose run name never contains "Device QA (" or "(partial"; ci.yml ignores
   `lab/**`. It picks the new, changed and affected flows: a changed shared step or runner counts as a change to
   every flow that runs it (3 to 5 most-used callers per screen first, then one whole Android run in try-out mode);
   affected flows are those that flows_to_check.py maps to the changed app files and words. Each flow runs inside
   its real part with only the parts it leans on: Android on both phone profiles side by side (his settings and the
   default phone); iPhone through a new "flow path" trial input that runs only that flow and what it leans on, on
   its trial's sizes. In the runner's temporary copy only (never in git), every step becomes optional, sub-flows
   too, and the changed step numbers are recorded. A section ends after 3 warnings in a row, and the next section
   starts from its own known screen (relaunch plus its deep link or tab; a flow's `# section:` marks, or its
   top-level blocks when it has none). Retries off (QA_RETRY=0, QA_NO_RESET=1). The report is text first, built
   from Maestro's commands.json: "N faults found, first at step X", "clean", or "not tried (machine)"; one line per
   fault with what the step wanted and what the screen showed; the picture of that step and the one before; the
   screen tree of each failed step. Steps that were optional before and the shared pause never count; a warned
   7-second look that a slower screen explains reads "slow screen" (the design sets how it is told apart). Results
   are keyed by git's own file ids (the flow, every sub-flow it runs, the app-code key, the Maestro version) where
   the gate reads them in seconds. A job waiting over 45 minutes raises an alert; at most 3 rounds per flow version
   a day. Privacy: test accounts and marked test gyms only; screen trees scanned for phone numbers and emails
   before upload; kept 7 days. A known-good and a known-bad sample flow run on every change to the lane.
   **Replaces:** the first version's parts 5 and 6 (laptop preflight; a new flow's first run alone with one try);
   the robot's strict whole Android run for phone-test tool edits (cc066cd33), which becomes a whole run in try-out
   mode; the never-built "the run keeps going after a red"; P1's self-reported "Flow-read" note and the hand
   whole-flow read.
2. **A2 Try-out lane for code tests.** The same `lab/` push runs, for the new, changed and affected code tests: the
   type check of each touched app; the new and changed unit and Worker test files plus every test that imports a
   changed source file (vitest related, and the Worker tests the same way); and the panel journeys whose specs
   changed or whose screens the change touches, with every check soft in a copy. One report lists every failing
   test. Counted apart like A1. **Replaces:** nothing ran a new code test before the shared build check (the
   "pushed without being run once on its own" rows); the written "run the new test once" rule becomes the gate.
3. **A3 Kept app and pinned tools.** Each platform's app-code key hashes the app code, its own workflow's build
   section and its test-only switch list (Android: qa-device.yml's build step with its stand-ins; iPhone: ios.yml's
   build lines and each trial's switches such as `+memberPlan`). A test-only change reuses the app found by key from
   any branch (a cache is tied to its branch, so the design uses the run's app copy or main's cache). The cache stays
   under 10 GB: Gradle caches on main only, a branch's caches deleted after it lands, kept apps by key with the
   oldest dropped first. Maestro is pinned to one version in every phone workflow and bumped only in its own change;
   each run records the Maestro, system image and runtime versions, and a try-out counts only for shared runs on the
   same Maestro version (image and runtime are kept for information). **Replaces:** qa-device.yml's build on every run; the iPhone key that misses the switch list; the
   two "install the newest Maestro" lines. Saves about 51 machine minutes a round (pilot: Android 20.2, iPhone 31.5).
4. **A4 One gate before any shared run.** The dispatcher (Android and iPhone), the landing robot and the pre-push
   hook (pushes to land/, preview/ and main) refuse a shared run, a branch or a push when a new, changed or affected
   test has no clean try-out for its exact file versions and change key. A test version that went red as a test fault
   in a shared run is refused again until its file changes and it has a new clean try-out; the selector check (A6)
   names every other test with the same removed word or name, so the family is fixed together. No automatic second
   try for a part with a new or changed flow (the runner's part retry is off for it; qa-cloud-retry skips it and
   every `lab/` run). Every gate ignores `lab/` and the pilot's `try/` runs: the release check (phone_gate.py), the
   dispatcher's twin check and the robot's green-CI rule; one unit test pins all three. The dispatcher refuses a
   shared phone run on preview/ until tasks.md holds "Preview yes:" or an allowed "Preview skipped:". R5 edits
   openspec/config.yaml (2 lines): line 62 adds "Shared phone runs (Android and iPhone, through
   scripts/ci/qa_dispatch.py) come after that line in tasks.md; before it a plan has only unit tests, the type check
   and try-out rounds on lab/<change id>; the dispatcher refuses earlier shared runs."; line 74 becomes "Gate
   'Preview: yes' (his normal rule, 17 Dec 2026): never push land/ or start a shared phone run on preview/ before
   tasks.md holds ..." (rest unchanged). **Replaces:** P1's self-reported note; pre-push's "a new test meets its
   first run on a land branch" lock; the Preview stop that existed only at the land/ push; the automatic second try
   for new flows. **The dispatcher starts iPhone runs** (ios.yml trial names and whole runs; today it starts only
   Android runs), so the gate covers both phones. H2 (applied outside) refuses an iPhone run started any other way,
   but its iPhone part is OFF (`IOS_GUARD = False` in ~/.claude/hooks/qa_dispatch_guard.py) until this lands; 12a's
   tasks.md must end with: "set IOS_GUARD = True and prove one blocked hand-started iPhone run".
5. **A5 Push checks without holes.** Each ci.yml check step's script declares the paths it reads; a test pins that
   every step has one. A push that changes a declared path always runs that step before the push, on just the
   changed files (the flow lints get `--files`: seconds); a step still over 60 seconds on them runs first in the
   try-out instead, and the push says so; nothing is skipped silently. `maestro check-syntax` replaces the home-made
   "Phone-test files parse" step in ci.yml and runs first in every try-out (the design checks whether it also runs on
   the laptop in seconds). A lint refuses: a test that opens a live data file under docs/ without a fixture copy; a
   `repeat` without `times`; AI asserts; `optional` on an assert without a "# why" line; `runs-on` other than
   ubuntu-latest, macos-26 or macos-15 (paid machines); and a changed flow that weakens itself (its check count
   falls, a check gains `optional` or `when:`, or a word widens to `.*`) without a "# removed-check: <why>" line.
   **Replaces:** the hand-kept list of 4 steps that read data files; the permanent ">60 s here last time" skip; the
   home-made parse step; TF-122's one-test lock.
6. **A6 Selector and state check.** The words-still-in-the-app lint grows into: every word and test id a new,
   changed or affected flow uses still exists in the app source, run on the changed flows and on every flow that
   uses a word or id the push removed. It reads steps inside `when:` blocks too. Exercise names are checked against
   the catalog's display name and gear word, never a search alias (the ready 60-line flow_names_check.py, folded
   in). For a word the app picks by state ("Up next" or "Done"), it lists the variants and the state each needs,
   and the try-out shows which one each step saw. The tap lint reads labels chosen by a condition
   (`{x ? 'A' : 'B'}`), so it stops refusing a word tap that works, and when it names an id it says how many
   controls share it (danger-link-button: 5). **Replaces:** the word-only search and its alias part; the hand
   "state at each step" read from the STATE-BLIND-READ fix; the tap lint's wrong "tap this id instead" advice.

### 12b `fence-and-shared-steps`: new tests report first (5 parts)

1. **B1 Fence for new tests and new checker rules**, merged into the flaky fence: a new or changed flow, and a new or
   changed checker rule (lint, screen check, crash-scan rule), reports only (label FENCED, never red, still gets its
   fault row), retries off, until 2 clean strict runs in a row (its change's proof run plus the next nightly run).
   Each checker rule ships with a known-good and a known-bad sample; scan rules read one allow list of the app's
   designed log lines. 7 days without 2 clean runs: back to its change as owed. After it leaves, a red is first
   compared with its own history. **Replaces:** per-case allow-line locks (the TF-139 kind); any second probation
   list.
2. **B2 Shared looks fit the longest list:** sub-see, sub-see-id and sub-find sized from the longest measured list at
   his phone settings; sub-type looks both ways. A target already found takes the same steps as today.
   **Replaces:** one-off long scrolls in single flows.
3. **B3 One helper per common action, and two fault-lint rules:** helpers for log a set, start an empty workout,
   open Settings, pick an exercise, finish, and pause N seconds; the fault lint reads `.maestro/ios/` too and refuses
   a set ticked or typed without the helper and a never-appearing wait outside the pause step (19 files move to it).
   **Replaces:** copied never-appearing waits; the first version's tap-lint widening and centred-look rule
   (dropped: 13 false alarms on green flows).
4. **B4 Long tests in sections:** the F438 flows are split into sections that each start from a known screen; a new
   or changed flow over the design's step limit must have section starts (the try-out restarts there).
   **Replaces:** one fault per run for long flows.
5. **B5 All 21 iPhone checks every night, from a timer outside GitHub:** a Cloudflare cron starts the iPhone nightly
   with all 21 names (the 10 trial-only names join their groups; the design measures the Mac time). The same timer
   starts the Android nightly if GitHub's daily timer missed a night in the last 30 days (the design counts).
   **Replaces:** ios.yml's GitHub timer line; 10 checks that never ran nightly and so could never leave the fence.
   Needs his key (question 1).

### 12c `faulty-red-measure`: count every faulty red (3 parts)

1. **C1 Count on every branch, daily:** test_faults.py counts every red run of ci.yml, qa-device.yml, ios.yml and
   qa-journeys.yml on any branch except `lab/`, from the runs' own labels; the nightly writes the day's rows to main
   and the daily numbers to the time-lost record: faulty reds in runs that check the app (target 0), and apart,
   try-out rounds and minutes per new test (target 2 or fewer) next to the red-run minutes they replaced (read back
   to day one from 12a's results). **Replaces:** test_faults.py's main-only guards(); hand-written "preview-branch
   cases" sections; P2's branch reading.
2. **C2 Labels right:** a failed Maestro check wins over adb lines; a part whose flow failed a check is never
   "cloud"; labels also written as run annotations. Proof: run 50275887354's log. **Replaces:** the adb-first verdict.
3. **C3 Log rows never jam the robot:** `merge=union` for the fault log and both time-lost files in .gitattributes;
   after each rebase the robot runs `test_faults.py renumber` and `check`. Proof: replay the R-1089 conflict (main at
   435c6a7a5's parent plus the branch's log commit) and it lands with both rows and unique ids. **Replaces:** hand
   fixes like c1802e125.

### 12d `rules-checked-by-machine`: chat rules checked by a machine (3 parts; his yes first)

His yes is needed for every hook and rule edit here (global rule 9); 12d's plan lists the exact old and new text.
1. **D1 Who may stop what:** rule text says any chat may stop a preview/ or lab/ run, and only the robot stops a
   land/ robot run; cancel_guard matches a command's program words (shlex), not any text that mentions a stop
   command. **Replaces:** text matching (it refused a heredoc that only wrote log text).
2. **D2 A broken rule is found by a machine:** the misses check passes only on a misses-log entry naming the run or
   the rule; the nightly lists each faulty red still missing its rows, gap-register row or "Faulty red" line.
   **Replaces:** "any mention passes".
3. **D3 Waits checked against what landed:** a wait line reads `Waits for: <path or card> on origin/main`; a Stop
   hook refuses a reply that still waits for something already on main; the robot writes each landing to a shared
   "landed" list that every chat's start-up hook reads. **Replaces:** free-text waits.

### Written rules that become machine checks (replay requirement)

| Written rule | Becomes |
|---|---|
| run a new test once before it gates | 12a A1, A2 and the A4 gate |
| quick checks before the push | 12a A5 declared inputs |
| re-run only after a whole-flow read (P1) | 12a A4 gate on file ids |
| fix the family, for flows | 12a A6 names every flow with the removed word or id |
| Preview before long tests | 12a A4 dispatcher refusal and R5 |
| the state at each step of a read | 12a A6 variants and the try-out's per-step record |
| same-day time-lost row, root cause, tell him | H1 (outside) and 12c C1 |
| never wave a faulty red through | the verdict comes from the run's label (12c C2) |
| a new checker reports first | 12b B1 |
| keep tests short | dropped as a rule; 12b B4 sections; the try-out report shows each flow's length |

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `test-trust`: ADDED requirements for 12a's six parts (try-out lane for phone tests and for code tests, kept app and
  pinned tools, one gate before any shared run, push checks without holes, selector and state check), plus "(today)"
  baselines where openspec/specs does not yet describe the dispatcher, the pre-push skip rule and the
  words-still-in-the-app lint. 12b to 12d add their own requirements in their own folders.

## Impact

Impact scan run 18 Dec 2026 on the files below. qa_dispatch.py, stale_flow_words.py, ios_app_key.py, nightly.py and
the time-lost files are not in docs/system-map; phone_gate.py is mapped to the store read (F-server-623) instead of
the release check. 12a's design adds them to F-server-602 and F-server-613 and fixes the phone_gate.py row.

| Touched part | Change | Also used by | Still works |
|---|---|---|---|
| Landing robot (land.py, land.yml, land-rearm.yml) | 12a A4 refuses a branch without clean try-outs, ignores try-out runs; 12c C3 renumber and check after rebase | every land/ branch, rebase_land, the re-arm sweep, the owed-row hold, phone items (R-1069), one run owner (R-927) | still works: a branch with no new, changed or affected test lands as today; the two phone-changing parts still run once; a branch whose log rows clash with main lands with both rows |
| qa_dispatch.py | 12a A4 (starts iPhone trial and whole runs; Android and iPhone gate, Preview gate, refused re-run of a faulty version) | chats' phone runs, the nightly start (R-1044), release rounds, twin refusal (R-898) | still works: a dispatch of tests with clean try-outs starts as today; --nightly never cancels and never repeats; twins are refused as today and a try-out is never a twin |
| qa-device.yml | 12a A3 kept app by key, pinned Maestro; A4 no second try for new or changed parts | robot items, nightly whole runs, release rounds, both profiles, the red-canary stop | still works: a new app version builds as today; old flows keep their tries; the release round still gets its APK |
| ios.yml | 12a A1 flow-path trial input; A3 key with switch list, pinned Maestro; 12b B5 timer and 21 names | nightly iPhone run, the 21 trial names, the TestFlight base, the kept iPhone app | still works: each of today's 21 trial names runs the same flows in the same group order; the iPhone release base still takes the newest green whole run |
| run-device-qa.sh | 12a A1 try-out mode (optional only in a temp copy, sections, no retries, no reset); A4 no part retry for new flows | every Android part, the driver-death re-run, the start-state reset | still works: outside a try-out every part runs with the same retries and resets |
| qa_label.py | 12a A1 try-out verdict line; 12b B1 FENCED for new tests and checkers; 12c C2 Maestro failure wins, annotations | every red part, qa-cloud-retry's cloud decision, fault-log rows | still works: a real cloud fault with no failed check stays CLOUD and is re-run once; APP BUG and WRONG TEST verdicts on the fixture set do not change |
| Pre-push (scripts/githooks/pre-push, prepush_fast.py) | 12a A5 declared inputs, no permanent skip; A4 try-out gate on land/, preview/, main pushes | every chat push, the overdue-row block, the 2-day label rule | still works: a push that changes no check's inputs takes the same time as today; a paperwork push to main is not refused; the overdue and late-label blocks still fire |
| Release check (phone_gate.py) | 12a A4 never counts a lab/ or try/ run | the release gate, partial-run counting, the iPhone base | still works: the release commit's runs count exactly as before |
| qa-cloud-retry.yml | 12a A4 skips lab/ runs and new or changed parts | every red first try on any branch | still works: a cloud red of an old flow is re-run once as today |
| ci.yml | 12a A1 ignores lab/; A5 flow syntax check (Python, no Maestro), --files, declared inputs; A6 selector check | every push; the robot's green-CI rule | still works: main, land/ and preview/ pushes run the same jobs; no lab/ push can make a green CI the robot counts |
| Flow lints and baselines (tap, scroll, direction, fault, words-still-in-app, button names) | 12a A5, A6; 12b B3 | the ci.yml check job, pre-push | still works: no existing flow line is newly refused (baselines); the unnamed-control counts stay the same or fall |
| Shared steps (sub-see 341 flows, sub-see-id 35, sub-find 234, sub-type 31) | 12b B2, B3 | Android and iPhone flows, both profiles | still works: a target in view, or found within today's time, takes the same steps |
| test_faults.py and the fault log | 12c C1, C3 | owed and overdue hold, time-lost guard, nightly | still works: existing rows keep their ids, verdicts and locks; owed and overdue work as today for main rows |
| docs/TIME-LOST (both files) | 12c C1 daily rows and numbers; C3 merge=union | time_lost_guard log: and hist:, monthly history, the hard rule | still works: existing rows stay; monthly history still comes from run records; the faulty file holds only test faults |
| Hooks: qa_dispatch_guard (H2), time_lost_guard (H1) outside this change; cancel_guard, a Stop hook and the start-up hook in 12d | 12a's last task sets H2's IOS_GUARD = True; 12d D1-D3, his yes first | every chat | still works: Android dispatches are guarded as today; iPhone starts through the dispatcher pass; a chat still cannot cancel a land/ robot run; non-phone commands pass; the hooks fail open as today |
| .gitattributes | 12c C3 | git hooks keep Unix line ends (R-993) | still works: hooks keep Unix line ends |
| nightly.py, nightly.yml | 12b B5, 12c C1 | nightly whole runs | still works: the nightly never cancels and never repeats a finished run |
| flows_to_check.py | 12a A1 affected set; 12b B3 helpers | every change's "tests to re-run" list | still works: the same flows map to the same parts; the new helpers map to the flows that use them |
| GitHub cache and app copies | 12a A3 | every Android and iPhone build | still works: main's Gradle cache stays; a cache miss builds as today |
| Panel Worker crons | 12b B5 adds one timer | the daily 21:30 UTC and 10-minute jobs | still works: existing crons unchanged |
| In-flight F438 branch (preview/pick-exercises-by-body-part) | 12a A6 | its two flows | still works: the fixed flows pass, except the live "Barbell Back Squat" line, which the F438 chat fixes |
| Other in-flight changes | 12a A4 | their land/ pushes | still works: a branch with no new, changed or affected test is never asked for a try-out |
| Member app, panel, HQ, watches | none | members, owners, staff, trainers, HQ | still works: no app code changes |

## Replay: every faulty red and the part that stops it

Minutes per row from docs/TIME-LOST/time-lost-to-faulty-tests.md on main (F438 rows: the corrected per-run minutes
3, 61, 126, 40, 110, 77; red 7: 54). The 55 rows add to 111.0 h; the replay rounded them to about 108 h (its script
read some "about" rows differently). "Firm" = a check or the try-out itself runs the faulty test; "replay" = the
design must replay the row and show the part stops it before the build starts (a failed replay is fixed in the
design). Each row is counted once, under the earliest part that stops it.

| # | Row | Min | Fault | Stopped by | Proof |
|---|---|---|---|---|---|
| 1 | TF-003 | 14.1 | new unit test never run alone | 12a A2 | firm |
| 2 | TF-004 | 12.7 | new test had a type error | 12a A2 | firm |
| 3 | TF-012 | 39.4 | three new Worker tests expected wrong answers | 12a A2 | firm |
| 4 | TF-020 | 30.8 | new test failed at import (no native stand-in) | 12a A2 | firm |
| 5 | TF-023 | 208.8 | its fix pushed without running the test | 12a A2 | firm |
| 6 | TF-025 | 79.1 | new source test read the wrong handler | 12a A2 | firm |
| 7 | TF-063 | 326.4 | new kill test failed 6 cases from its first push | 12a A2 | firm |
| 8 | TF-066 | 176.1 | new renewal-pay test looked in the wrong parent | 12a A2 | firm |
| 9 | TF-123 | 46 | new test expected a line the Firebase file lacks | 12a A2 | firm |
| 10 | TF-132 | 35 | negative test matched any 10 digits | 12a A2 | firm |
| 11 | TF-134 | 35 | new test pinned a call name the task changed | 12a A2 | firm |
| 12 | TF-016 | 148.4 | coach note shortened on purpose; unit tests kept old words | 12a A2 (tests importing the changed file) | replay |
| 13 | TF-028 | 29.6 | shared inset moved; a unit test read the old code | 12a A2 | replay |
| 14 | TF-060 | 39.8 | journey expected the old offline words | 12a A2 (affected journeys) | replay |
| 15 | TF-081 | 44.8 | journey expected one-page Add member | 12a A2 | replay |
| 16 | TF-094 | 42.3 | same as TF-081, again | 12a A2 | replay |
| 17 | TF-027 | 139.0 | part leaned on an earlier part's data | 12a A1 (inside its part with what it leans on) | replay |
| 18 | TF-031 | 215.8 | four flows new to the whole run were wrong | 12a A1 | firm |
| 19 | TF-033 | 220.2 | owner phone: centring hid the box under the status bar | 12a A1 (both profiles) | firm |
| 20 | TF-070 | 285.9 | owner phone: the look never reached a switch | 12a A1; 12b B2 prevents | firm |
| 21 | TF-088 | 203.3 | new flow came back before the once-a-minute recheck | 12a A1 | firm |
| 22 | TF-101 | 46.5 | owner phone: taps below the fold and under the keyboard | 12a A1 | firm |
| 23 | TF-114 | 140 | owner phone: 18+ box under the screen, tick skipped | 12a A1 | firm |
| 24 | TF-119 | 45 | iPhone: changed shared close step waited 2 s | 12a A1 (callers of a changed step); 12b B1 backs it | replay |
| 25 | TF-120 | 30 | same, next attempt | 12a A1; 12b B1 | replay |
| 26 | TF-071 | 270.4 | a new What's new entry pushed a test's link out of view | 12a A1 (affected set) | replay |
| 27 | TF-084 | 253.0 | the same test again, plus 3 more | 12a A1 (affected set) | replay |
| 28 | TF-034 | 238.1 | flow waited for a help button hidden on purpose | 12a A6 (removed id) | firm |
| 29 | F438 red 2 | 61 | 15 s look never reached row 40 of 47 | 12a A1; 12b B2 prevents | firm |
| 30 | F438 red 3 | 126 | iPhone called an off-screen row visible | 12a A1 | firm |
| 31 | F438 red 4 | 40 | tapped the Workout-tab id on the lint's advice | 12a A1; A6 removes the advice | firm |
| 32 | F438 red 5 | 110 | iPhone ticked an empty set | 12a A1; 12b B3 prevents | firm |
| 33 | F438 red 6 | 77 | look only went down; 30 s scroll ran out | 12a A1; 12b B2 prevents | firm |
| 34 | TF-001 | 129.3 | narrow-window check read Android's clock | 12b B1 | firm |
| 35 | TF-009 | 3.3 | journey gate read a code comment as a screen word | 12b B1 | firm |
| 36 | TF-017 | 31.0 | journey gate's anchored word matched a new line | 12b B1 | firm |
| 37 | TF-139 | 751 | crash scan failed the app's designed fallback line | 12b B1 (designed-lines list) | firm |
| 38 | TF-005 | 1.8 | tap lint first ran in the cloud | 12a A5 | firm |
| 39 | TF-014 | 211.9 | flow file did not parse | 12a A5 (check-syntax) | firm |
| 40 | TF-024 | 102.0 | scope guard read doc paths inside fixtures | 12a A5 (declared inputs) | firm |
| 41 | TF-026 | 66.4 | scroll lint: 2 bare checks in a new flow | 12a A5 | firm |
| 42 | TF-038 | 67.9 | same as TF-024 | 12a A5 | firm |
| 43 | TF-133 | 35 | changed-words check read an old line quoted in a test | 12a A5 | firm |
| 44 | TF-140 | 30 | list check judged a live fix-me entry | 12a A5 (live-data lint) | firm |
| 45 | F438 red 1 | 3 | tap lint skipped before the push | 12a A5 | firm |
| 46 | TF-122 | 140 | release-check tests read the live fix-me file | 12a A5 (live-data lint) | firm |
| 47 | TF-087 | 177.2 | fixed fixture date aged into a rule | date guard (built 13 Dec) | holding |
| 48 | TF-095 | 225.7 | same family | date guard | holding |
| 49 | TF-096 | 278.9 | same family | date guard | holding |
| 50 | TF-097 | 203.1 | fixed date in a Worker test | date guard | holding |
| 51 | TF-011 | 28.0 | red inherited from main | robot keeps main green (6 Dec) | holding |
| 52 | TF-021 | 74.9 | same | robot | holding |
| 53 | TF-022 | 95.0 | same | robot | holding |
| 54 | TF-040 | 71.9 | same | robot | holding |
| 55 | TF-082 | 121.8 | iPhone photo picker still loading (flaky) | flaky fence (17 Dec); 12b B1 widens it | holding |
| + | F438 red 7 | 54 | waited for "Up next"; the state shows "Done" | 12a A1 (per-step record); A6 lists the variants | firm |

**Totals.** 12a: 42 rows, 74.5 h (67%: A1 16 rows 37.7 h, A2 16 rows 21.8 h, A5 9 rows 11.0 h, A6 1 row 4.0 h).
12b: 4 rows, 15.2 h (14%). Built and holding: 9 rows, 21.3 h (19%). **Cover: 55 of 55 rows, 100% of 111.0 h
named.** Firm or holding: 93.6 h (84%); replay rows 17.4 h (16%), each an entry check of 12a's design, so the build
starts only with at least 95% proven.

**Pilot finds (try-out pilot on the F438 tests, runs 50285668965 and 50285749024; not faulty reds).**

| Find | Cost seen | Part |
|---|---|---|
| (a2) "Lat Pulldown" not reached by a 35 s look | in the round | A1 shows it; B2 prevents |
| (r) "Barbell Back Squat" is a search alias; the screen shows "Barbell Squat" (live on 5dff7fce0, line 1093) | a future strict red | A6, before the push |
| one missed step put the phone on the wrong screen: about 74 fake warnings | about 28 of 43 Android minutes | A1 sections and the 3-warning end; B4 splits long flows |
| both apps rebuilt though only tests changed | about 51 minutes a round | A3 |
| the iPhone trial dragged in the whole Plus group, and one of them went red | 68 minutes a round, a red unrelated to F438 | A1 one-flow trial |
| a run with 91 warned steps reads as passed; the report calls every warning "not on screen" | a misread or a gate leak | A1 verdict line from commands.json; A4 gates ignore try-outs |
| CI red on the try-out push: the words check read the lines made optional | 1 build check (50285620577) | A1 edits only a temporary copy; ci.yml ignores lab/ |
| iPhone evidence 318 MB for a 9-minute flow | storage, tokens | A1 text first, trees only for failed steps, 7 days |
| the tap lint's advice caused fault (b) | red 4, 40 minutes | A6 |

**Extra inputs (18 Dec), all in scope.**

| Input | Cost | Part |
|---|---|---|
| Log rows from two branches jammed the robot (R-1089) | about 3 h | 12c C3 |
| F438 red 7, a state-blind read | 54 minutes | 12a A1 and A6 |
| An automatic second try started on a faulty red (attempt 2 of 50275887354) | doubles a red | 12a A4 |
| A test fault labelled "cloud", then re-run (50284508078) | about 25 minutes | 12c C2 |
| A chat asked him instead of stopping a preview re-run | about 18 minutes | 12d D1 |
| cancel_guard refused a heredoc that only wrote log text | a blocked step | 12d D1 |
| At the first faulty red: no re-run of the known-wrong version; root cause and a "Faulty red" line the same turn | each repeat red | 12a A4; H1 (outside) |
| A broken rule found by a machine, never left to the chat's own report | the F438 silence | 12d D2 and H1 |
| The words lint skipped `when:` blocks and read aliases as names | the (r) miss | 12a A6 |
| A chat waited about 9 h for a tool already on main | about 9 h of his testing | 12d D3 |
| Phone runs on preview before his Preview yes (G8) | about 9 h | 12a A4 and R5 |

**Top 10 try-out catches and their guards (research, 18 Dec).**

| # | Catch | Guard | Part |
|---|---|---|---|
| 1 | an "always green" try-out counted by the release check or the dispatcher | own workflow file and run name; every gate ignores lab/ and try/; one unit test | A1, A4 |
| 2 | stale Android app from a key that misses the test-only switch list | per-platform key including its build section and switch list | A3 |
| 3 | warnings misread (success in the report, 1,737 designed optionals, wrong words) | report from commands.json; only steps the try-out made optional count | A1 |
| 4 | profile, Maestro version and image drift | both Android profiles; Maestro pinned; versions recorded and matched | A1, A3 |
| 5 | a flow tried alone, not in its part order | inside its real part with the parts it leans on | A1 |
| 6 | an agent weakens the test to clear warnings | weakening check on every changed flow | A5 |
| 7 | token cost of pictures and screen trees | text first; 2 pictures per fault; at most 3 rounds a day | A1 |
| 8 | cache full, branch scope, thrash | cache budget under 10 GB; app found by key from any branch | A3 |
| 9 | 2 passes prove little; trial-only checks fenced forever | keep watching after promotion; all 21 iPhone checks nightly | B1, B5 |
| 10 | a private-repo or bigger-machine bill | runs-on lint; pictures kept 7 days | A5, A1 |

## Try-out minutes per new test against the red-run minutes they replace

Pilot (finished runs): Android 50285668965 took 73.3 minutes (app build 20.2, set-up about 3, the F438 flow 45.6 of
which about 28 were fake warnings); iPhone 50285749024 took 117.7 minutes (app build 31.5, set-up 5.5, the F438 flow
8.8, six Plus checks 68). A round after 12a: Android about 73 - 20 - 28 = about 25 minutes; iPhone about 118 - 31 - 68
= about 18 minutes, plus any wait for a free Mac. The first run of a new app version pays the app build once.

| Case | Red-run minutes it replaces (measured) | Try-out minutes (estimate) |
|---|---|---|
| A new or affected phone test | 147 per faulty red (17 rows, 41.7 h) | 10 to 25 a round, 1 to 2 rounds |
| A new or affected code test | 82 per faulty red (16 rows, 21.8 h) | about 5 to 10 a round (the design measures) |
| F438 Android (reds 1, 2, 4, 6, 7) | 235 | about 25 a round, 2 to 3 rounds: 50 to 75 |
| F438 iPhone (reds 3, 5) | 236 | about 18 a round, 2 rounds: about 36 |
| F438 both | 471 (7 reds) | about 85 to 110, and 0 faulty reds |
| A quick-check or live-data fault | 73 per faulty red (9 rows, 11.0 h) | 0 cloud minutes |

12a writes each round's minutes into its result; 12c shows per new test, daily: rounds, try-out minutes, and any
faulty-red minutes the test still caused in its first 7 days (target 0), next to this table. If try-out minutes per
new test ever exceed the red-run minutes they replace, the weekly framework review sees it there.

## Agreed-behaviour lock

- 16 Dec 2026, F406 (typed): "I just do not want to say that a cloud test run failed because of a faulty test ever
  again ... So you have my permission to make changes to achieve this goal."
- 17 Dec 2026 18:29 IST, chat 934d14cf: "Man, I need this testing framework ready as soon as possible, so you don't
  have to wait for me to start builds and all. Just do it. Just get it done."
- 17 Dec 2026, MettleUp rules (HARD): "no cloud run ever goes red from a faulty test". Rewritten 18 Dec (R1, his yes)
  with the try-out, the fence and the daily count; his goal words unchanged.
- 18 Dec 2026, testing chat decision A under his words "I've told you I don't understand it. Just fix it. ... I
  don't want my time, token, and quality of outputs affected at all.": the goal and measure quoted in the summary;
  try-outs on our own GitHub runs (Rs 0), only new or changed tests, the built app reused, every fault in one run.
- 18 Dec 2026 13:36 UTC, chat 934d14cf: "Yes, go" to the 6-part design and edits R1 to R5, H1 and H2.
- 18 Dec 2026, F438 chat (his words relayed): "that chat need to fix the rules in a way that in future such issues
  are detected in the first time and then fixed accordingly." His Option A there (P1 and P2 into change 12) is kept
  in purpose: P1 becomes the file-id gate (A4), P2 becomes H1 plus the every-branch count (C1); his "Yes, go" covers
  the design that replaced them.
- 18 Dec 2026, about 18:45 IST, onboarding chat: "send this gap to the faulty test chat to add it to plan to figure
  out why this happened." (12d D3.)
- 17 Dec 2026, preview-before-long-tests (normal rule), with 18 Dec R4: a try-out round is not a long test and may
  run before his Preview yes.
- Kept: R-874 (a word tap on a named control is refused; A6 only stops refusing taps whose words are in a choice
  label); R-993 (a fault is closed only when its lock runs before the push); R-927 (phone runs start only through the
  dispatcher and the robot); R-1069 (the two phone-changing parts run once); R-1044 (the nightly never cancels or
  repeats); cc066cd33 (phone-test tool edits get one whole Android run before landing; now in try-out mode).
- MettleUp rules (hard): no large-text tests, his own phone's settings stay tested (A1 runs his settings and the
  default phone); gym data only from test gyms (A1 privacy).

## Industry practice each part follows

| Part | Practice | Source |
|---|---|---|
| A1, A2, A4, B1 | new tests run in a lane that cannot block, and join the blocking suite only after recorded passes | Shopify mobile E2E (Aug 2026); Mozilla test verification; Chromium CQ "test new tests for flakiness"; Datadog Early Flake Detection; Apache Kafka KIP-1090 |
| A1 | a failed optional step warns and the run goes on | Maestro docs, labeling and error handling |
| A1, B4 | one scenario per flow, each from a known state | Maestro, "best practices: structuring your test suite" |
| A3 | reuse the built app when only tests changed, keyed on an app-code hash | Expo fingerprint and repack |
| A5, A6 | static checks before the run, on changed lines only, with near-zero false alarms | Sadowski et al., CACM 2018; `maestro check-syntax` (CLI 2.13.0) |
| B2, B3 | one tested helper per screen action | Fowler, "PageObject"; Maestro page-object recipe |
| B1 | quarantine with an owner and a time limit, never a graveyard | Fowler, "Eradicating Non-Determinism in Tests"; Trunk, Buildkite |

## Out of scope

- Paid device clouds and bigger runners (his yes for spending; not needed).
- A run of each new test on the old app to prove it can fail (revisit after the daily numbers).
- New hidden test names for the 5 controls that share danger-link-button (an app change; a follow-up row if he wants).
- The journey helper copies xc-sub-find.yaml and xj-sub-find.yaml; watch flows; large-text tests (hard rule).
- Release-gate rules beyond ignoring try-out runs; back-filling time-lost rows for older reds.
- The live "Barbell Back Squat" line in the F438 flow (the F438 chat fixes it on its branch).

## Removals

None. Members, owners, staff, trainers and HQ see nothing new and lose nothing.

## Gate

- Lane: Full (decided 18 Dec 2026 by the testing chat: it changes every shared run's gate and the robot; matches the card and the tasks header)
- Chat: local_153621e5-bc1c-4403-a324-863b23bb5158
- Source: my find (F406 replay of 55 faulty reds, F438 part A, try-out pilot; 18 Dec 2026)
- Card: R-1099 (12b to 12d stay under R-1099)
- Split: this folder carries 12a only; 12b fence-and-shared-steps, 12c faulty-red-measure and 12d rules-checked-by-machine get their own folders, in that order
- Critic review: done 18 Dec 2026, review.md; plan fixed
- Preview: no: no change to what a member sees or does in the Android app
- Owner yes: "Yes, go" (2026-12-18 13:36 UTC, chat 934d14cf)
- No new design: test tools only; no screen, card or words users read change
