# Proposal: the phone tests a change touches run before it lands

## Owner summary

**What you asked (16 Dec 2026, typed in the faulty-test chat):** "Hey, I just do not want to say that a cloud test
run failed because of a faulty test ever again. That is the goal. So you do whatever it takes to achieve that. I do not
want my time wasted because of faulty test. Everything should be optimized to take least amount of time during these
cloud runs and these testing without compromising the accuracy. So you have my permission to make changes to achieve
this goal."

**My view, in 3 lines.**
1. The biggest share of wasted test hours (14 cases, 39 hours, 5 to 16 Dec) came from changes that broke a phone test
   nobody ran until the long runs: the nightly run or the release round. 0.85.0 waited about 8 hours for this.
2. Today the landing robot moves main after the build check alone. The phone, iPhone and journey tests a change
   touches run only after it lands, or not at all.
3. Now the robot starts exactly those tests on the change's own branch, on both Android phone sizes and on the iPhone,
   and lands the change only when they pass. A wrong test is found and fixed on the branch, the same hour.

**What changes for each role.**
- You: release rounds stop going red because a change broke a test. You see nothing new.
- Claude chats: a change that touches the app waits for its phone tests before it lands. A red phone test is named in
  the robot's report on that branch, with its run.
- The landing robot: it starts the touched phone tests, waits for them, and lands only after they pass.
- Nobody else: the release check and the nightly runs work as before.

**Time.** A change with no app or phone-test file lands as fast as today. A change to one or a few app screens lands
after about 45 to 90 minutes instead of 35 to 45, because its phone tests run at the same time as the build check. A
change that reaches most screens runs the whole phone round first: about 2 hours. An iPhone trial for a changed app
builds the app on a Mac first (about 45 to 60 minutes, longer when GitHub has no free Mac). Money: Rs 0 (GitHub
runners are free for this public repo).

**Who sees what and the other side:** see design.md. No member, gym or HQ screen changes.

**Design:** no new design (no screen changes).

**Questions:** none. Your yes above covers this change.

## Why

From 5 to 16 Dec 2026, 14 long runs (phone, journeys, release checks) went red because a change broke a test: old
words or screens, the owner phone size, new flows. They cost 39 hours of red runs, and 0.85.0 waited about 8 hours
(docs/TIME-LOST/rca-2026-12-16.md, gap type TEST-NOT-RUN-BEFORE-LANDING). The rule "update and run every test the change
touches" is written, but the tool only warns: flows_to_check.py lists the flows in the build check summary, and the
pre-flight (qa-autostart.yml) runs after landing and only for changed flow files. App screen changes start no phone
test before the nightly or release round, so the long rounds find the broken tests, hours later, mixed with real bugs.

## What Changes

- The landing robot (scripts/ci/land.py) works out which phone tests a land/ branch touches, with flows_to_check.py:
  Android parts on both phones (default 411 dp, owner 360 dp with font 1.3), iPhone trials, and cross-role journeys.
- It starts them on the branch as soon as it sees the branch, at the same time as the build check, with the branch's
  change key in each run's name ("[land <key>]"), so a rebase that leaves the change the same keeps its results.
- It lands a branch only when every one of those runs is green. A red one keeps the branch for its owner and the
  robot report names it. A run cancelled once is started again; cancelled twice is red. Two logged ways past: a fix
  for a red main ("Fixes red:") and a change the tests cannot pass before it deploys ("Phones-skip: <reason>").
- A push to a land/ branch, and the end of any phone run on a land/ branch, start the robot at once (today: only the
  end of a build check, or the 30-minute timer).
- flows_to_check.py knows every iPhone trial name (21, today 8) and reads the iPhone Plus flows in .maestro/ios.
- The pre-flight after landing no longer runs again what already ran before landing.

## Mentor view

- Right problem: yes. Tests broken by a change are the biggest bucket left in the time-lost review (39 of 156 hours),
  and they are found in the most expensive place: the long rounds before a release.
- Better way: this is the standard pattern (presubmit testing: run the affected tests before merge, as Google TAP and
  GitHub merge queues do). Running all tests on every branch would cost hours per change; running none is today's
  waste. Running only the touched tests is the middle that keeps accuracy.
- What not to build now: landing several branches together and a faster build check (the next change, faster-check);
  journeys for server changes (the journeys test the live server, which a branch cannot change before it deploys);
  a What's new run for a version bump (the release round after the bump runs every What's new part on both phones).
- Risk: app changes land later (about 45 to 90 minutes instead of 35 to 45). An iPhone trial can wait for a free Mac.
  Both are cheaper than a red release round, and a change without app files does not wait at all.
- My recommendation: build it now, second of the four Layer-3 changes; it builds after flaky-fence-honest-results
  lands (that change makes iPhone trials show their true colour, which this robot reads).

## Agreed-behaviour lock

- 16 Dec 2026, his words above (faulty-test chat): no cloud run red because of a faulty test; least time; accuracy
  kept. Requirements 1 to 6 in specs/test-trust/spec.md.
- 16 Dec 2026, plan F406 (docs/TIME-LOST/plan-strict-and-fast-tests-2026-12-16.md, Layer 3 part A), approved by the
  words above.
- 6 Dec 2026, R-929 (scripts/ci/land.py): main moves only to a commit whose build check passed with current main
  inside it; paperwork goes straight to main; landing pauses for a release. Kept as it is: the phone tests are one
  more condition before "land"; every other rule of the robot is unchanged.
- 4 Dec 2026, R-885 (qa-autostart.yml): a version bump starts the whole round on both phones and the journeys after
  it lands. Kept as it is.
- 13 Dec 2026, R-1050: Android phone tests keep their in-run second try and the fix-me list. Kept: this change reads
  only each run's final result.

## Root cause

What he saw: long phone, journey and release-check runs red because a change broke a test (14 cases, 39 hours of red
runs, 5 to 16 Dec 2026; 0.85.0 waited about 8 hours). Stage that should have caught it: tests (update and run every
test the change touches). Why it missed: the rule was written but skipped, and the tool was blind: flows_to_check.py
only warns in the build check summary; the pre-flight runs after landing and only when a flow file changed; app screen
changes started no phone test before the nightly or release round. Gap type: TEST-NOT-RUN-BEFORE-LANDING (gap
register, 16 Dec 2026). Not a repeat type. Fix to the stage: the landing robot runs the touched Android parts on both
phones, the touched iPhone trials and the touched journeys on the branch, and lands only after they pass. Proof the
fixed stage flags it: on the proof branch of task 6.2 the robot starts the touched runs and refuses to land while one
is red (cancelled twice), then lands after they pass.

## Roles and surfaces

Roles: the owner (reads Claude's reports and release results), Claude chats (own land/ branches), the landing robot,
the release check, the nightly runs. Surfaces: GitHub Actions workflows (land.yml, qa-device.yml, ios.yml,
qa-journeys.yml, qa-autostart.yml), the scripts land.py, flows_to_check.py, flow_scroll_lint.py and phone_gate.py, and
docs/LANDING.md. No member, gym or HQ screen.

## Out of scope

- Landing several waiting branches together, and a faster build check: the next change, faster-check.
- The release check counting each test's latest pass, and one fix list for every kind of test: change 4 of Layer 3.
- Journeys for server-only changes (deploy/panel): the journeys run against the live server.
- A What's new run before a version bump lands: the release round after the bump runs every What's new part.
- The R-895 "Journeys-checked:" line in the build check: unchanged here; faster-check reviews it.
- Release branches (land/release-*): no phone runs before landing; the release round follows the bump.

## Removals

Nothing users see goes away.

## Capabilities

### New Capabilities

None (the capability `test-trust` comes with flaky-fence-honest-results).

### Modified Capabilities

- `test-trust`: adds the rule that the phone tests a change touches pass on its branch before it lands.

## Impact

See design.md, "Impact map".

## Gate

- Lane: Standard
- Source: his test
- Chat: 934d14cf-54bc-4a3a-b0ea-42336fae3446
- Critic review: goldfish-critic, 16 Dec 2026, 5 A and 9 B findings, all answered in the plan (review.md); 4 C are later work
- Owner yes: "So you have my permission to make changes to achieve this goal." (16 Dec 2026 16:58 UTC)
- No new design: no screen changes; workflows, scripts and the landing guide only
