# Proposal: a new phone test is checked on the laptop before its first cloud run (F406 change 12, card R-1099)

The brief asked for the Mentor view first, because it pushes back on the obvious fix (one more lint per fault).
The owner summary follows it.

## Mentor view

**Is this the right problem?** Yes. On 18 Dec 2026 one feature's new phone tests (F438 part A, "pick exercises by body
part") turned 6 cloud runs red, about 355 cloud minutes, and the app was right every time. Each run found exactly one
fault, because a phone test stops at its first failing step and its second try fails the same way. Six runs for six
faults that a reader could have seen in the files. That is the opposite of his F406 goal.

**What I push back on.** The easy answer is "one more lint for each of the 6 faults". We already have five flow lints
(tap, scroll, direction, fault, iPhone). They did not stop these 6 because of three blind spots, not because a lint
was missing:
1. **The lints never read the iPhone test folder.** The scroll, direction, fault and tap lints read only the Android
   test folder. The iPhone tests in the second folder are not read at all (checked on main 18 Dec: every lint reads
   only the Android folder). Two of the six reds (126 and 110 minutes) were iPhone tests.
2. **The shared "look for it" steps were sized for short pages.** 341 tests use the shared look step. It gives up
   after 15 seconds going down and 20 going up. The new "See all chest exercises" list has about 50 rows. No lint can
   know a list is long, so a "use the long version" rule would fail again on the next long list. The fix is to size
   the shared steps for the longest list the app has. A test that passes today does exactly what it did (the look
   stops the moment it finds the row), so only a failing look takes longer.
3. **The tap lint believes the app's words are fixed text.** It misses words chosen by a condition or passed in from
   another screen, so it said "this button has a hidden test name, tap that", and pointed at the wrong button.

**The smallest change that stops all six at once** is 6 parts: fix the three blind spots (parts 1 to 3), give each
common action one shared helper that a new test must reuse (part 4: the iPhone set-typing fault), run every flow check
on the laptop in one command that lists ALL faults at once (part 5), and make a new test's first cloud run short:
alone, one try, no group (part 6). Parts 1 to 5 cost nothing in the cloud. Part 6 is the safety net for a fault shape
nobody has met yet: it cannot stop that fault, but it cuts its cost from 61 to 126 minutes to about 28 (Android) or
about 70 (iPhone).

**Replayed on the 6 reds.** Part 5 (with 1) catches red 1. Part 2 catches reds 2 and 6. Part 3 catches red 3. Part 1
catches red 4. Part 4 catches red 5. Expected: 0 of the 6 reach the cloud. The design must prove this by running the
preflight on the first version of both F438 test files (it must name all 6 faults in one go) and on today's tests (it
must stay quiet).

**What not to build.**
- No more tries for new tests: a second try of a test that never passed only doubles the bill (reds 2, 4, 5 failed on
  both tries).
- No AI that writes or "self-heals" tests: it hides the fault instead of naming it.
- No new names for the app's buttons (the Settings link and "Erase all data" share one hidden test name). That is an
  app change that needs a phone release; the lint refusing an unclear tap is enough. A follow-up row can rename them.
- No change to the release gate, the robot's landing rules, or which tests run before landing.

**Cost and risk.** Rs 0. About 1 hour of chat build time; building needs one whole Android run (the robot's rule since
18 Dec for phone-test tool edits) and one iPhone run of the tests that use the changed steps. Risk 1: a failing look
now waits up to about 90 seconds instead of 35 before it fails. Accepted: it only happens on a red, and part 6 halves
the tries for new tests. Risk 2: widening the lints to the iPhone folder could turn today's iPhone tests red. Closed:
today's counts go into each lint's baseline, and only new or changed lines are refused (the ratchet every lint
already uses).

**My recommendation:** build all 6 parts in this one change, on top of changes 10 and 11 (both landed on main by
18 Dec, commit cc066cd33). Lane Standard. No question for him: his standing yes covers it.

## Owner summary

**What you asked (16 Dec 2026, typed):** "I just do not want to say that a cloud test run failed because of a faulty
test ever again." On 17 Dec: "Just do it. Just get it done."

**What went wrong (18 Dec, proven).** The new tests for "pick exercises by body part" failed in the cloud 6 times
while the app was right: about 355 minutes of cloud time, one fault found per run. The faults: a look that gave up on
a long list, a look that only looked down, the iPhone saying a row was on screen when it was below the edge, a tap
checker that pointed at the wrong button, and a new iPhone test that ticked a set without typing the weight first.

**My view, in 3 lines.**
1. Check every new test on the laptop in seconds, Android and iPhone, and list all its faults at once.
2. Size the shared test steps for the app's longest list, and give each common action one shared helper.
3. A new test's first cloud run goes alone with one try, so an unknown fault costs about 28 minutes, not 2 hours.

**What changes for each role.**
- You: nothing in the app. Fewer "the test was wrong" reds. A new test's first cloud result comes sooner.
- Claude chats: a push with a faulty new test is stopped on the laptop with every fault listed and the fix named.
- Members, gym owners, staff, trainers, HQ: nothing.

**Expected cloud wait.**
| Step | Today | After |
|---|---|---|
| Flow checks on a new test | first seen in the cloud, about 3 minutes per try | on the laptop before the push, seconds; 0 cloud minutes |
| A new Android test's first cloud run | its part with 2 tries: 61 minutes (run 50220827553) | alone, 1 try: about 28 minutes (one part alone took 28, run 50159253005) |
| A new iPhone test's first cloud run | its whole trial group with 2 tries: 110 to 126 minutes (runs 50238655996, 50220842660) | alone, 1 try: about 70 minutes (a one-group trial took 72, run 50201804781); design measures the exact number |
| The F438 case replayed | 6 reds, about 355 minutes | 0 reds expected (each fault is caught on the laptop) |
| Building this change | | one whole Android run (about 3 hours, run 50219834176) and one iPhone run, side by side; about 3 hours of waiting |

**Who sees what and the other side:** no screen changes; see design.md for the chat and robot side.

**Design:** no new design (test tools only).

**Questions:** none. Your yes of 17 Dec covers this change.

## Why

The six reds, from docs/TIME-LOST/time-lost-to-faulty-tests.md on branch preview/pick-exercises-by-body-part, section
"18 Dec 2026 preview-branch cases" (flows apps/mobile/qa/uat-rel-f438a-pick.yaml and .maestro/ios/f438a-pick.yaml):

| # | Run | Minutes | Cause | Fault class | Part that stops it |
|---|---|---|---|---|---|
| 1 | CI 50220775975 | about 3 | tap lint red in the cloud: taps by words on controls with a hidden test name | quick check found late | 5 (and 1) |
| 2 | Android UF438A 50220827553 | about 61 | Triceps Pushdown about 40 rows down a 47-row list; sub-see's 15 s downward look never reached it (360 dp, font 1.3), both tries | (a) shared looks sized for short lists | 2 |
| 3 | iPhone ios-r899-plus 50220842660 | about 126 | sub-see read the row as visible in the screen tree at y 909, below the edge, so nothing scrolled; the tap did nothing | (b) iPhone tree marks an off-screen row visible | 3 |
| 4 | Android UF438A 50238638523 | about 30 | the tap-lint fix tapped tracker-tab-bar-remove-demo-data; the Settings link shares danger-link-button with "Erase all data" and its words sit in a choice, so the lint never saw it | (c) tap lint misses computed labels and shared ids | 1 |
| 5 | iPhone ios-r899-plus 50238655996 | about 110 | ticked set 1 with no weight or reps; the app rightly refuses ("Add reps first") | (d) new flow did not copy a working flow's pattern | 4 |
| 6 | Android UF438A 50256013604 | about 25 | try 1: sub-type looks only down, set 1 sat above; try 2: the 30 s upward scroll ran out on about 50 rows | (a) and (b, one-way look) | 2 |

Facts checked on origin/main, 18 Dec 2026:
- flow_scroll_lint.py, flow_direction_lint.py, flow_fault_lint.py and tap_lint.py read only `apps/mobile/qa/*.yaml`.
  The 8 flows in `.maestro/ios/` (9 on the F438 branch) are read by none of them; test_ios_flow_lint.py checks only
  airplane mode and Back.
- sub-see.yaml: down 15 000 ms, up 20 000 ms, used by 341 flows. sub-see-id.yaml: same budgets, 35 flows.
  sub-find.yaml: centred, down 15 000 ms then up 20 000 ms, 234 flows. sub-type.yaml: one centred look (down only),
  15 000 ms, 31 flows.
- button_names.named_labels() reads each control's `label`; a label written as `{x ? 'A' : 'B'}` or passed as a
  variable (DataCard passes `label={eraseLabel}`) is not a known text, so the lint has no words for it.
- DangerLink (apps/mobile/src/components/DangerLink.tsx) gives every use the same testID `danger-link-button`; it is
  used on 4 screens (workout tab, active workout, Settings cloud card, Settings data card).
- The pre-push check (prepush_fast.py, R-993) already runs ci.yml's quick checks, tap lint included. Why red 1 still
  reached the cloud is not yet known; the design finds out from that push (this clone's core.hooksPath points at
  the old Codebase folder, D:\Apps\ForgeAI\Codebase\scripts\githooks, which is one thing to check).

## What Changes

Six parts, in build order:

1. **Tap lint sees every label and every shared name** (scripts/ci/button_names.py, scripts/ci/tap_lint.py). Each
   branch of a choice label (`a ? 'A' : 'B'`, `&&`, template text with fixed parts) counts as that control's words. A
   label passed as a variable counts as "words unknown" for that control, so a tap by words is never refused on its
   account and the lint says so. A new or changed tap by an id that more than one control in the app carries is refused
   unless the tap also names its words or carries a `# shared-id: <which one and why>` comment. The lint names the
   right id or says "this id is shared by N controls".
2. **Shared looks sized for the longest list** (apps/mobile/qa/sub-see.yaml, sub-see-id.yaml, sub-find.yaml,
   sub-type.yaml). The design measures the longest scrolling list a flow opens (at his phone settings: Pixel width,
   large display size, his font scale) and sets one budget per direction that covers it with room. sub-type looks both
   ways (down, then up, centred). A target already in view still moves nothing.
3. **Every flow lint reads the iPhone folder, and a tap follows a centred look** (flow_scroll_lint.py,
   flow_direction_lint.py, flow_fault_lint.py, tap_lint.py). They read `.maestro/ios/*.yaml` too, with today's counts
   in their baselines. New rule for a new or changed flow: a tap on a target on a scrolling page must come straight
   after a centred look (sub-find or sub-find-id) for that same target, not after sub-see. This stops the iPhone
   "visible at y 909" fault without trusting the iPhone's screen tree.
4. **One shared helper per common action** (a new sub-flow for "log a set": type weight, type reps, tick; working on
   Android and iPhone; and a short list in docs/qa naming the helper for each common action: start an empty workout,
   open Settings, pick an exercise, log a set, finish). A new or changed flow that ticks a set or types into a set box
   without the helper is refused and pointed to it.
5. **One preflight command on the laptop** (new scripts/ci/new_flow_preflight.py, a step in ci.yml's check job, so
   prepush_fast.py runs it before every push with no edit of its own). It runs every flow rule above on the new and
   changed flows, Android and iPhone, and prints ALL faults at once with the fix for each. Target: under 30 seconds.
6. **A new flow's first cloud run is alone, with one try** (land.py phone items, qa_dispatch.py, ios.yml trial
   selection, run-device-qa.sh retry choice). A flow with no green run yet runs alone (Android: a part with only that
   flow; iPhone: only that flow, not its trial group) with no second try. After its first green it runs in its part or
   group as today, with the tries it would have had.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `test-trust`: ADDED requirements for the six parts above (new-flow preflight, sized shared looks, iPhone flows
  linted, tap after a centred look, shared action helpers, first run alone with one try), plus "(today)" baselines
  for the shared look steps and the tap lint where openspec/specs does not yet describe them.

## Impact

Impact scan run 18 Dec 2026 (`python D:/Brain/tools/openspec/impact_scan.py` on the files below and the words
"danger-link-button" and "named_labels"). None of the scripts or sub-flows is in docs/system-map except
prepush_fast.py and ci.yml (feature F-server-602, "Checks on every push"); the design adds them to that feature's entry
list. The design turns this into the full impact map table.

| Neighbour | Who uses it today | Still works |
|---|---|---|
| sub-see.yaml | 341 flows (Android and iPhone, both profiles) | still works: a flow whose target is in view, or found within the old budget, takes exactly the same steps |
| sub-see-id.yaml | 35 flows | still works: same as sub-see |
| sub-find.yaml | 234 flows, 3 iPhone Plus flows among them | still works: a tap that passed today taps the same spot |
| sub-type.yaml | 31 flows (set entry in r358, r366, r439, f194 helpers, backup-m-prep) | still works: a box below the screen is found going down first, as today |
| Journey copies xc-sub-find.yaml, xj-sub-find.yaml | cross-app and journey flows | still works: unchanged (not in this change) |
| tap_lint.py and button_names.py | ci.yml check job (lines 229-230), prepush_fast.py, test_r874_button_names.py, test_r874_test_guards.py, test_land.py, test_test_faults.py, button-names-baseline.json | still works: existing flow lines are not refused; the unnamed-control ratchet counts stay the same or go down |
| flow_scroll_lint, flow_direction_lint, flow_fault_lint and their baselines | ci.yml check job, prepush_fast.py | still works: every existing Android flow passes as today; the 8 iPhone flows pass through the baseline |
| prepush_fast.py | every push from a chat | still works: it picks up the new ci.yml step by itself and stays fast |
| land.py phone items, qa_dispatch.py, ios.yml trials, run-device-qa.sh tries | the landing robot, nightly runs, release rounds | still works: a flow that has passed before runs in its part or group with its tries as today; the two phone-changing parts still run once (R-1069); the one-run-owner rule (R-927) holds |
| flows_to_check.py | every change's "tests to re-run" list | still works: the new helper maps to the parts whose flows use it |
| Fault log, fix list, time-lost files | every red run | still works: a red first run of a new flow is still recorded as a test fault with its cause |
| In-flight change pick-exercises-by-body-part (F438) | its two flows on preview/pick-exercises-by-body-part | still works: the fixed flows pass the preflight; the first versions fail it with all 6 faults named (the replay) |
| In-flight changes machine-wait (10) and landing-train (11) | land.py, prepush_fast.py, qa_dispatch.py | still works: both landed by 18 Dec (cc066cd33); this change builds on main and keeps their tests green |
| Member app, panel, HQ, watches | members, owners, staff, trainers, HQ | still works: no app code changes |

## Agreed-behaviour lock

- 16 Dec 2026, F406 (typed): "I just do not want to say that a cloud test run failed because of a faulty test ever
  again ... So you have my permission to make changes to achieve this goal."
- 17 Dec 2026 18:29 IST, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446: "Man, I need this testing framework ready as soon as
  possible, so you don't have to wait for me to start builds and all. Just do it. Just get it done."
- 17 Dec 2026, MettleUp rules (HARD): "no cloud run ever goes red from a faulty test".
- 3 Dec 2026, R-874 (tap lint): tests kept failing because the test tapped the wrong thing; a tap by words on a named
  control is refused. Kept and widened.
- 11 Dec 2026, R-993: "a fault is closed only when its lock is built and runs before push". Kept: part 5 is a pre-push
  lock.
- 12 Nov 2026: "update every test the change touches" (flows_to_check.py). Kept.
- R-927: phone runs start only through qa_dispatch.py and the robot. Kept.
- R-1069: the two phone-changing parts run once. Kept.
- MettleUp rules (hard): no large-text tests; his own phone's settings stay tested. Part 2 is sized at his settings.
- 18 Dec 2026 (commit cc066cd33): phone-test tool edits get one whole Android run before landing. Applies to this
  change.

## Root cause

One block per gap type. None reached a member; each cost cloud time the F406 goal forbids. The gap-register rows
(D:/Brain/Dev-Framework/gap-register.md) naming this change are owed by the next planning step.

1. **Quick check found late (red 1).** Stage: before the push. Why: not yet known (the pre-push check runs the tap
   lint); the design reads that push. Type: QUICK-CHECK-FOUND-LATE, a repeat, so the stage needs more than a patch:
   part 5 makes the flow checks one named step that also runs in the build check, and the design proves the hook runs
   in a fresh worktree. Re-run on the old plan: the first F438 flow fails the preflight on the laptop.
2. **Shared step sized for short pages (reds 2 and 6).** Stage: tests (shared helpers). Why: wrong judgement: the
   budgets fitted the pages of Nov 2026 and nobody re-sized them when a long list arrived. Type: new,
   SHARED-STEP-SIZED-FOR-OLD-PAGES. Fix: part 2, plus a design rule that the budget is tied to the longest measured
   list. Re-run: the replay passes the 50-row list.
3. **iPhone flows not linted, and the iPhone tree's "visible" trusted (red 3).** Stage: tests (lints). Why: tool
   blind: the lints glob one folder. Type: new, LINT-SKIPS-A-FOLDER. Fix: part 3. Re-run: the first f438a-pick.yaml
   is refused at the Triceps Pushdown tap.
4. **Tap lint blind to computed words and shared ids (red 4).** Stage: tests (lints). Why: tool blind. Type: new,
   LINT-READS-ONLY-FIXED-WORDS. Fix: part 1. Re-run: the tap on tracker-tab-bar-remove-demo-data is refused with
   "Remove demo data is also the Settings link (danger-link-button, shared by 4 controls)".
5. **New flow did not copy a working pattern (red 5).** Stage: tests (writing a new flow). Why: no rule. Type: new,
   NEW-TEST-IGNORES-WORKING-PATTERN. Fix: part 4. Re-run: the first f438a-pick.yaml is refused at the set tick.
6. **One fault per run (all six).** Stage: release gate and robot (time amplifier). Type: ONE-RED-COSTS-A-WHOLE-RUN,
   a repeat. Fix: part 6 (alone, one try) plus part 5 (all faults listed at once on the laptop).

## Industry practice each part follows

| Part | Practice | Source |
|---|---|---|
| 1, 3, 5 | Static checks run before code review and CI, on the changed lines only, with a near-zero false alarm rate | Sadowski et al., "Lessons from Building Static Analysis Tools at Google", Communications of the ACM 61(4), 2018 |
| 5 | Run the fast checks in a git pre-push hook so a fault never leaves the laptop ("shift left") | git documentation, githooks (pre-push); pre-commit.com |
| 2, 4 | Shared page helpers ("page objects"): one tested helper per screen action, reused by every test | Martin Fowler, "PageObject", martinfowler.com/bliki, 2013; Selenium documentation, "Page object models" |
| 2 | Waits sized to the scenario, not a fixed short default | Selenium documentation, "Waiting strategies"; Maestro documentation, scrollUntilVisible (timeout, centerElement, visibilityPercentage) |
| 3 | On iOS an element can exist in the tree without being on screen; act only on what is hittable | Apple developer documentation, XCUIElement isHittable |
| 6 | Test the test: a new test proves itself alone before it joins the suite; a retry never hides a test that never passed | Martin Fowler, "Eradicating Non-Determinism in Tests", 2011 (quarantine); Kent Beck, Test-Driven Development: By Example, 2002 (watch the test run before trusting it) |

## Out of scope

- New hidden test names for DangerLink's 4 uses (an app change; follow-up row if he wants it).
- The journey (Playwright) helpers and the cross-app copies xc-sub-find.yaml and xj-sub-find.yaml.
- Watch flows, large-text tests (hard rule), the release gate, the robot's landing rules.
- Back-filling time-lost rows for older new-flow reds.

## Removals

None. Members, owners, staff and HQ see nothing new and lose nothing.

## Gate

- Lane: Standard
- Chat: local_153621e5-bc1c-4403-a324-863b23bb5158
- Source: my find (F406; F438 part A build, 18 Dec 2026)
- Card: R-1099 (next free after R-1098, checked across all 71 origin branches and their commit messages, 18 Dec 2026)
- Critic review: pending (goldfish-critic after specs, design and tasks)
- Preview: no: no change to what a member sees or does in the Android app
- Owner yes: "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds and all. Just do it. Just get it done." (17 Dec 2026 18:29 IST, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446)
- No new design: no screen changes; test lints, shared test steps, a laptop check and the robot's first-run rule only
