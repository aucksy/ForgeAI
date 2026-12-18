# Proposal: the build check takes about 8 to 10 minutes, and the robot stays inside GitHub's limits

## Owner summary

**What you asked (16 Dec 2026, typed in the faulty-test chat):** "Hey, I just do not want to say that a cloud test
run failed because of a faulty test ever again. That is the goal. So you do whatever it takes to achieve that. I do not
want my time wasted because of faulty test. Everything should be optimized to take least amount of time during these
cloud runs and these testing without compromising the accuracy. So you have my permission to make changes to achieve
this goal." And on the night of 16 Dec (relayed by the main chat): "keep working on that all night. You guys make the
best decisions."

**My view, in 3 lines.**
1. The build check that every change passes takes 35 to 39 minutes, because about 50 checks run one after another on
   one machine. The admin journeys alone take 19 of those minutes.
2. Now the same checks run on 9 machines at the same time, and the admin journeys run in 3 parts. The check should
   take about 8 to 10 minutes (an estimate; this change's own run measures it). No check is removed, and every check
   keeps its rule.
3. Three smaller fixes come with it: a notes push always runs the check that reads it, the "Journeys-checked:" line is
   no longer needed where the robot runs those journeys itself (elsewhere the old rule stays), and the landing robot
   uses far fewer GitHub calls.

**What changes for each role.**
- You: changes land about 25 minutes sooner. You see nothing new.
- Claude chats: the build check of a land/ branch ends in about 8 to 10 minutes. A newer push to the same branch stops
  the older check. No "Journeys-checked:" line on a land/ branch the robot tests (no skip line, not a release).
- The landing robot: a waiting change is tested again in about 8 to 10 minutes, not 36, when another change lands
  first. It reads each GitHub list once per run, and only when GitHub calls run low it leaves old branches to its
  timer runs.
- Nobody else: the release check, the nightly runs and the deploy read the same results under the same names.

**Time and money.** Build check: about 8 to 10 minutes instead of 35 to 39 (an estimate from the step times; this
change's own run measures it, and the plan fails if it is over 12). Robot re-tests: 183 in the last 10 days, each
about 36 minutes; now about 8 to 10. Money: Rs 0 (GitHub runners are free for this public repo). The check uses about
46 machine minutes instead of 37; that is free.

**Who sees what and the other side:** see design.md. No member, gym or HQ screen changes.

**Design:** no new design (no screen changes).

**Questions:** none. Your yes above covers this change.

## Why

The build check job (ci.yml `check`) runs every lint, the phone app's unit tests in 3 time zones, the admin panel's
tests and build, the page crawl and 454 admin journey tests on one machine, one after another: 34 m 48 s on run
49861256399 and 38 m 44 s on run 49858004030 (16 Dec 2026). Every land/ branch waits for it, and when another change
lands first the robot tests the waiting branch again: 183 such re-tests from 6 to 16 Dec, about 111 machine hours.
The admin journeys alone took 18.7 minutes (2 workers, 2,220 test-seconds). Plan F406 Layer 3 part D
(docs/TIME-LOST/plan-strict-and-fast-tests-2026-12-16.md) puts this at about 10 to 12 minutes.

Three smaller gaps from the root-cause review (docs/TIME-LOST/rca-2026-12-16.md) and from the critic of
phones-before-landing:
- T1 left one gap: on 16 Dec a wrong fault-log row reached main, because the test that reads the log sat inside a
  step the laptop's pre-push check leaves to land CI (it took 60.4 s there).
- R-895 makes a push fail when it changes code a cross-role journey uses, unless the commit message says
  "Journeys-checked: J4 run <id>". Since phones-before-landing the landing robot runs exactly those journeys
  (the same `journeys_reached` function) on the branch before it lands, so the line is paperwork that can only turn a
  run red.
- The robot's token has about 1,000 GitHub API calls an hour for the whole repo. After phones-before-landing the robot
  runs on every push to a land/ branch and at the end of every build check and phone run, and reads each branch's
  runs one call at a time (critic finding C2 of phones-before-landing).

## What Changes

- ci.yml: the one `check` job becomes `check` (the quick lints, about 3 minutes, same name), `mobile` (typecheck,
  promise ratchet, Expo doctor, unit tests), `mobile-zones` (unit tests in India and New York time), `panel`
  (typecheck, unit tests, Worker and HQ tests, build, the dashboard-dist download, the page crawl), `journeys` (the
  admin journeys in 3 parts, each part on its own machine) and `journeys-pictures` (joins the 3 parts' pictures into
  the one download people use). All run at the same time.
- ci.yml: on a land/ branch a newer push stops the older build check of that branch. Main, tags and pull requests are
  never stopped.
- ci.yml: the fault-log test and the store-claims check become quick steps of their own; the pre-push check always
  runs a step when the push changes a file that step reads.
- flows_to_check.py: on a land/ branch the robot tests (no "Phones-skip:" or "Fixes red:" line, not a release
  branch) the journeys a push reaches are listed as a note, not a failure; everywhere else the old rule stays. The
  words and unit-test pin checks still fail everywhere.
- land.py: one read of each GitHub list per robot run, one runs list per phone workflow for every branch (and the
  branch's own runs before a phone run starts), branches with no push for 3 days read only by the timer runs when
  fewer than 300 API calls are left this hour, no phone run started when fewer than 100 are left, and the call count
  in every robot report. land.yml: the timer is set to every 15 minutes, not 30.

## Mentor view

- Right problem: yes. Every change waits for this check, often twice (after a rebase). It is the one wait every
  change pays, and its cost grows with every new check.
- Better way: running independent checks on separate machines at the same time is the standard pattern (GitHub's own
  advice, and what Playwright's --shard is for). Fewer checks would be faster but would lower accuracy; bigger paid
  machines would cost money for the same result.
- What not to build: (1) landing several waiting changes together (a merge train). With an 8 to 10 minute check a
  re-test costs about 8 to 10 minutes; a train needs a way to find the bad change when the joint test is red, and a change stacked
  on another changes the change key the phone tests use (phones-before-landing). Revisit when re-tests pass 20 a day.
  (2) A 3-day "warn only" trial for every new checker. Since 6 Dec a new checker first runs on its own branch against
  all current code; no checker was wrong since 11 Dec; a trial would let real faults land and turn main red when it
  ends. Revisit when the fault log gets a "checker-wrong-rule" row.
- Risk: 12 jobs per check instead of 4, at most 9 at the same time. GitHub runs at most 20 jobs at once for the whole
  account (every repo together), so two checks plus phone runs can queue for a few minutes. 3 journeys parts, not 4,
  keep two checks inside 20; the stop-the-older-check rule frees machines; nothing is lost while waiting. Task 6.1
  measures the queue time.
- My recommendation: build it now, third of the four Layer-3 changes; it builds after phones-before-landing lands
  (both change land.py, flows_to_check.py and their tests).

## Agreed-behaviour lock

- 16 Dec 2026, his words above: least time, accuracy kept. Requirements in specs/test-trust/spec.md.
- 16 Dec 2026, plan F406 Layer 3 part D, approved by the words above.
- 4 Dec 2026, R-887: a light push (notes, or flows no app test reads) inherits the last full run's verdict and its
  built panel; the heavy work is skipped only when that run passed. Kept: the heavy jobs use the database job's rule.
- 6 Dec 2026, R-920: one red run shows every failure. Kept: each job runs all its steps after a failure, and separate
  jobs never hide each other.
- 4 Dec 2026, R-895: a push that removes words a flow, spec or unit test still expects fails. Kept. Changed: the
  journeys part becomes a note on a land/ branch the robot tests, because the robot runs those journeys there before
  landing (R-1067). Kept: on a release branch, with a skip line, or on a direct push to main it still fails.
- 11 Dec 2026, R-993: the pre-push check runs every quick step of `check`, read from ci.yml. Kept, and it now never
  skips a step whose files the push changes.
- 16 Dec 2026, R-1066 (flaky-fence-honest-results): an unprotected panel test gets one second try; each FLAKY pass is
  listed. Kept in every journeys part.

## Root cause

What he saw: every change waited 35 to 39 minutes for its build check, and often twice (183 robot re-tests in 10
days, about 111 machine hours). Stage that should have caught it: tests (speed of the guarding runs). Why it missed:
new checks were added to one job for months and none were moved or measured as a whole (the review's "all types came
back after a lock" row: the check job has 45 steps). Gap type: TEST-NOT-RUN-BEFORE-LANDING's neighbour in the review,
part D (slow guarding run); recorded in the gap register under TEST-NOT-RUN-BEFORE-LANDING's fix column. Fix to the
stage: the check runs as parallel jobs, a guard test pins that the split lost no step, and every run's time is
measured against 12 minutes (task 6.1). Proof the fixed stage works: this change's own CI run, under 12 minutes, with
every old step name present (test_cloud_checks_guard_main.py class FasterCheck).

## Roles and surfaces

Roles: the owner (reads reports and release results), Claude chats (own land/ branches), the landing robot, the
laptop's pre-push check, the release check, the deploy. Surfaces: .github/workflows/ci.yml and land.yml, the scripts
land.py, flows_to_check.py and prepush_fast.py with their tests, docs/LANDING.md, docs/TIME-LOST/README.md and
docs/system-map/features.json. No member, gym or HQ screen.

## Out of scope

- Landing several branches together, and a warn-only trial for new checkers: not built (Mentor view).
- The release check counting each test's newest pass, one fix list for every kind of test: change 4 of Layer 3.
- Shorter phone runs (qa-device.yml, ios.yml): unchanged.
- Bigger or paid machines: none.

## Removals

Nothing users see goes away. For Claude chats: the "Journeys-checked:" commit line is no longer needed on a land/
branch the robot tests (the robot runs those journeys itself); elsewhere it stays.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `test-trust`: adds the rules that the build check runs as parallel jobs that lost no step, that the robot stays
  inside GitHub's API budget, and that a push always runs the quick check that reads what it changes.

## Impact

See design.md, "Impact map".

## Gate

- Lane: Standard
- Source: his test
- Chat: 934d14cf-54bc-4a3a-b0ea-42336fae3446 (plan); build chat 0e43ed9c-5f0b-4128-b653-5df50231771d
- Critic review: goldfish-critic, 17 Dec 2026, 1 A and 9 B findings, all answered in the plan (review.md); 8 C answered
- Owner yes: "So you have my permission to make changes to achieve this goal." (16 Dec 2026 16:58 UTC, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446)
- No new design: no screen changes; workflows, scripts and the landing guide only
