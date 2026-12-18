# Proposal: one fix list, three kinds: phone, iPhone and admin panel (F406 part 6)

## Owner summary

**What you asked (16 Dec 2026, typed):** "I just do not want to say that a cloud test run failed because of a faulty
test ever again ... So you have my permission to make changes to achieve this goal." Decision 39 on F406: Claude
decides this item.

**What is true today (17 Dec 2026, read from the code and real runs).** Since 16 Dec, iPhone flows and admin panel
tests get one second try (change 1). A pass on the second try prints "FLAKY" and the run stays green. But only the
Android phone tests reach the fix list. The 16 Dec plan (docs/TIME-LOST/rca-2026-12-16.md, part B) promised that every
second-try pass is "recorded on the fix-me list with a 7-day limit". For iPhone and the admin panel, nothing records
it, so a test can be flaky forever and nobody must fix it.

**My view, in 3 lines.**
1. Add a "kind" to each row of the fix list: phone (all rows of today), iPhone or admin panel.
2. A job every 2 hours reads the iPhone runs and build checks that finished on main and on the robot's land/
   branches, and records their FLAKY lines.
3. Each release check reads only its own kind: a flaky panel test never stops the app release.

**What changes for each role.**
- You: a test that is flaky for more than 7 days now stops its own release until it is fixed: the Android release
  (phone tests), the TestFlight upload started by the release command (iPhone flows) or the panel Worker deploy
  (panel tests). The panel Worker serves the admin panel and also the app's server calls (payments, phone codes,
  help), the join pages, the website and the timed jobs. Each stop names the test and says the way out: fix the
  test, then delete its row from the list in a commit that names the fix (or wait for 5 green days). A protected iPhone flow (login, money, member data, workout logging, or no area) that passes only on its
  second try twice in 7 days stops the TestFlight upload, the same rule as Android (13 Dec).
- Claude chats: the fix-me job summary shows what each sweep read. The fix list leaves an entry after 5 green days.
- Members, gym owners, staff, trainers, HQ: nothing changes. No screen changes.

**Before and after words (the release check lines; no app words change).**

| Where | Before | After |
|---|---|---|
| Android release | "fix-me u750.yaml has been flaky for 8 days (more than 7): fix the test" | the same words |
| TestFlight upload | (no fix-list line) | "::error::iPhone: protected iPhone flow ios-r951-active.yaml was red then green 2 times in 7 days ..." then the way-out line |
| Panel Worker deploy | (no fix-list line) | "FAIL: fix-me admin panel r448-uat.spec.mjs > ... has been flaky for 8 days (more than 7): fix the test" then the way-out line |
| Way-out line (both) | (none) | "What to do: fix the test. When the fix is on main, delete its row from docs/qa/fix-me.json on main in a commit that names the fix (or wait for 5 green days), then run this check again." |

**Who sees what and the other side:** see design.md (no member, owner or staff screen; only release checks and the
fix-me job summary).

**Time and money.** Build: about 1 hour of cloud checks after change 4 lands. Running cost: about 12 short Linux jobs
a day (about 1 minute each). Rs 0.

**Question (decision 39 hands this item to Claude, so my pick goes ahead unless you say otherwise):**
1. A panel test flaky for more than 7 days stops the panel Worker deploy, which also carries the app's server calls
   (payments, phone codes). A: block, with the way-out line (my pick: the 13 Dec rule, and the way out takes one
   commit). B: only warn at panel deploys; then nothing makes anyone fix the test.

Three calls go to your morning review (design.md D2, D4, D12): iPhone flows are protected by the same area map as
Android; the iPhone and panel runs are read by a 2-hour sweep of main and land/ branches (GitHub sends no "run
finished" event for runs the robot starts, and the robot's iPhone trials run only on land/ branches); the stop lines
give the way out.

## Why

The flaky fence (change 1, R-1066) made the cloud runs green when a test passes on its second try. That stopped false
red runs, but it also hid flaky tests for iPhone and the admin panel: nothing writes them down, nothing counts them,
and nothing stops a release when one stays flaky. The fix list (R-1050, change 5) does this only for Android.

## What Changes

- `docs/qa/fix-me.json`: each entry and protected red gets `"kind"`: `android`, `iphone` or `panel`. A row with no
  kind is `android` (every row of today). A new `"read"` part keeps the iPhone and panel runs already read (run id
  and try); `"unread"` keeps the runs the sweep could not read, shown in every report.
- `scripts/ci/fix_me.py`: new readers for iPhone runs (ios.yml) and build checks (ci.yml) on main and land/; a new `sweep`
  command; `blockers`, `listed` and `report_lines` take the kind; Android nights count only android rows.
- `.github/workflows/fix-me.yml`: a new job `sweep`, every 2 hours (the `record` job stays as it is).
- `scripts/ci/phone_gate.py`: the Android release reads only android rows; the TestFlight upload (`--ios`) reads iphone
  rows and stops on an iphone block.
- `scripts/ci/deploy_gate.py`: the admin panel deploy reads the panel rows of origin/main's list and stops on a block.
- Tests in `scripts/ci/test_fix_me.py`, `test_phone_gate.py` and `test_deploy_gate.py`; one row in
  `docs/system-map/features.json`.

## Mentor view

- Right problem? Yes. A second try without a record turns a flaky test into a hidden one. The 16 Dec plan promised
  the record; it exists only for Android.
- Simpler way? Three separate lists would repeat the same code three times and the release checks would read three
  files. One list with a kind keeps one set of rules (7 days, 5 green days, protected twice in 7 days).
- Disagreement with the sketch (D2, my find): the sketch said iPhone FLAKY lines never go to protected reds, because
  the do-not-retry list (IOS_NO_RETRY) holds every protected flow. That is not true today: release_areas.json protects
  all 44 iPhone flow files (no area = protected), but IOS_NO_RETRY matches 14 of them. So 30 protected iPhone flows
  (for example ios-full-workout, ios-r942-backup, ios-r866-new-person, ios-store-a1) get a second try today (counted
  17 Dec 2026 from flows_to_check.IOS_TRIAL, release_areas.json and ios.yml; design.md D2). This plan
  protects iPhone flows by the same area map as Android: a protected iPhone FLAKY goes to protected reds, and twice
  in 7 days stops TestFlight. Your 13 Dec rule ("one second try, then block; red-then-green twice in 7 days blocks")
  then holds on iPhone too.
- Disagreement with the sketch (D4): the sketch said "fix-me.yml also listens to iOS and CI" (a run-finished event)
  and read main only. GitHub sends no such event for a run started by the workflow key: 8 of 34 panel-test runs on
  main (14 to 17 Dec) were started that way. And main alone misses most second tries (critic A1): the robot's iPhone
  trials run only on land/ branches (10 flows run only in trials), and a branch that lands with no rebase gets no
  build check on main. A sweep every 2 hours reads every finished run on main and land/ branches, with no event
  needed (proven read-only on 69 real runs, 17 Dec).
- Not built here (follow-ups): (1) a red run turned green by "Re-run failed jobs" is read again for new FLAKY lines,
  but not counted as red then green; for the 14 do-not-retry iPhone flows and the protected panel tests that is
  their only flaky signal. (2) Starting ios-release.yml by hand skips phone_gate.py --ios (only scripts/release.py
  runs it, for change 4's check too), so the TestFlight block holds for the release command only.
- What not to build: no second try for cross-role journeys (out of scope); no change to IOS_NO_RETRY here (a test
  behaviour change belongs in its own change; listed as a follow-up).
- Cost and risk: a new block on the TestFlight upload and the panel deploy. Each block names the test and says "fix
  the test". Today no iPhone FLAKY line exists on main yet (the wrapper landed 16 Dec 23:05 IST), and 1 panel FLAKY
  exists on a preview branch (never read: main only).
- Recommendation: build it after change 4 lands.

## Agreed-behaviour lock

- 13 Dec 2026, R-1050 (owner "Yes, build it"): the fix-me list; older than 7 days blocks; a protected flow red then
  green twice in 7 days blocks; protected flows never go on the list; one second try, then block. Kept, and now per
  kind (spec: "Each release check reads only its own kind").
- 16 Dec 2026, docs/TIME-LOST/rca-2026-12-16.md part B: "Passed on the second try = flaky: recorded on the fix-me list
  with a 7-day limit; the run stays green. His protected-flow rule stays." This change makes it true for iPhone and
  the admin panel.
- 16 Dec 2026, R-1066 (change 1, flaky-fence): iPhone flows outside IOS_NO_RETRY and panel tests outside the protected
  specs get one second try; protected panel specs get none. Kept, untouched.
- 17 Dec 2026, R-1070 (change 5): a check that cannot read never passes; the job turns red and names the run. Kept for
  the new readers.
- 16 Dec 2026, his words above, and decision 39 (Claude decides F406).

## Root cause

Not a gap that reached him: the second try (change 1) and the fix list (change 5) were planned as separate parts of
F406, and this is the planned part 6. No root-cause block is needed.

## Out of scope

- Cross-role journeys (qa-journeys.yml): they get no second try, so they make no FLAKY line.
- Making IOS_NO_RETRY match every protected iPhone flow (a test behaviour change; follow-up).
- Reading Android runs by the sweep (change 7b makes the robot start the Android record).
- iPhone and panel runs on preview/ and plan/ branches and pull requests: the list reads main and land/ only.
- A red run turned green by "Re-run failed jobs" counted as red then green (follow-up 1 above).
- The TestFlight check inside ios-release.yml when it is started by hand (follow-up 2 above).

## Removals

None. Nothing that anyone sees goes away.

## Capabilities

### New Capabilities

- `fix-list-kinds`: the fix list holds phone, iPhone and admin panel rows; each release check reads its own kind.

### Modified Capabilities

None in openspec/specs (the fix list has no archived spec yet; specs/fix-list-kinds/spec.md starts with how it works
today).

## Impact

See design.md, "Impact map".

## Gate

- Lane: Standard
- Source: new work (F406 part 6)
- Chat: 11e4cb7f-3ac9-4762-9e22-927e5c89fff6 (plan); planning chat 934d14cf-54bc-4a3a-b0ea-42336fae3446
- Critic review: goldfish-critic, 17 Dec 2026: 2 A, 7 B, 13 C; every one answered in review.md
- Preview: no: no change to what a member sees or does in the Android app (release-check scripts only)
- Owner yes: "So you have my permission to make changes to achieve this goal." (16 Dec 2026 16:58 UTC)
- No new design: no screen changes; scripts and one workflow only
