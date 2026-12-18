# Proposal: a release re-runs only the tests that failed, not a 3-hour whole round

## Owner summary

**What you asked (16 Dec 2026, typed in the faulty-test chat):** "Hey, I just do not want to say that a cloud test
run failed because of a faulty test ever again. That is the goal. So you do whatever it takes to achieve that. I do not
want my time wasted because of faulty test. Everything should be optimized to take least amount of time during these
cloud runs and these testing without compromising the accuracy. So you have my permission to make changes to achieve
this goal." And on the night of 16 Dec (relayed by the main chat): "keep working on that all night. You guys make the
best decisions."

**My view, in 3 lines.**
1. Today a release needs one whole phone round (about 550 tests, 3 to 4.5 hours) that passed with no test red. Since
   26 Nov only 6 of 17 finished rounds on the default phone did that. One red test means a new 3-hour round.
2. Now the release check counts each test's newest result. Tests that passed in the newest finished round still count;
   only the tests that failed run again on the release commit, each in about 30 to 40 minutes, side by side.
3. Whole rounds stop "fail fast", so a red round names every red test, and the release check also reads iPhone rounds
   the same way. The one fix list for iPhone, admin panel and journeys tests is its own next change (change 5).

**What changes for each role.**
- You: a release needs about 1 hour of re-runs after a red round, not a new 3 to 4.5 hour round. You see nothing new.
- Claude chats: the release check names the exact tests to run again on the release commit.
- The nightly rounds: a failed test no longer stops the rest of its piece ("fail fast" ends for whole rounds), so a
  red round says exactly which tests failed. A red piece now runs to its end instead of stopping early, so a red round
  can take as long as a green one.
- iPhone: a red iPhone round no longer blocks until a new whole round is green; only its red groups run again.

**Time and money.** Release after a red round: about 1 hour instead of 3 to 4.5 hours (estimate from the run records
below; when a part of the A..R history chain failed, that re-run still starts from part A, up to about 2 hours).
Money: Rs 0 (GitHub runners are free for this public repo).

**Who sees what and the other side:** see design.md. No member, gym or HQ screen changes.

**Design:** no new design (no screen changes).

**Your two decisions of 17 Dec 2026 (added the same day).**
- "if it keeps changing the test runner ... we are back into the full runs again and again. So let's ensure that's
  not happening": an edit of the phone-test runner now re-runs only the tests whose lines it changed. Replayed on the
  30 runner edits of 10 to 17 Dec 2026: 23 would re-run only their own tests, 1 changed only notes, 6 changed shared
  lines (start-up, the phone set-up, the part lists) and still need a whole round. A runner edit no longer asks for an
  iPhone or journeys run at all (they do not use that file).
- "why a whole run is needed when the newest whole run broke only in its final report step?": a round that fails only
  in its report step now re-runs only the tests that step names (a test that never ran; every test of a piece that
  had a start-state reset when the round had more than 2). A whole round is needed only when that step's log names no
  cause the check knows (for example its evidence download failed); then "Re-run failed jobs" on that round (about 5
  minutes) may clear it.

**Questions:** none. Your yes above covers this change. One earlier rule of yours changes and is listed for your
morning review: "fail fast" (11 Nov 2026) for whole rounds.

## Why

Measured on main, 26 Nov to 16 Dec 2026 (whole rounds, GitHub run records):

| Round | Finished | Green on first try | Red | Cancelled |
|---|---|---|---|---|
| Android, default phone | 22 | 6 | 11 | 5 |
| Android, owner phone | 15 | 2 | 10 | 3 |
| iPhone | 85 | 15 | 40 (many are 15-minute set-up failures) | 27 |
| Journeys | 28 | 19 | 8 | 0 |

An Android round takes 3 to 4.7 hours and has 7 to 10 pieces; a red round has 1 to 9 red pieces. The release check
(R-1050, 13 Dec) starts from the newest round green on its first try. With so few green rounds, that start is old or
missing, and the release falls back to a new whole round. Root-cause review part C
(docs/TIME-LOST/rca-2026-12-16.md): "one red = a new 3 h run"; release 0.85.0 took 22 hours, about 8 of them faulty
tests.

Whole rounds stop a piece at its first failed part ("fail fast", owner 11 Nov 2026). So a red round cannot tell
whether the later parts of that piece pass, and the T-13 path (R-885) must re-run the failed part and every part after
it in that piece: still 1.5 to 3 hours.

## What Changes

- Whole rounds on main (`only` empty) run every part to its end: QA_FAILFAST is no longer set. The red canary still
  cancels every piece (the app is broken). The phone runner prints one new line when a u-part passes on its first try
  ("PART <U> PASSED on its first try"), so the release check can prove it passed, and one line at its end ("status
  outside the u-parts: 0" or "1") that says whether anything outside the u-parts failed (critic round 2, A1). A u-part
  whose function the runner cannot find (exit 127) now ends red (A3), and a command or function the shell cannot find
  anywhere in the run leaves a "[qa] COMMAND NOT FOUND" line and ends the run red (critic round 3).
- phone_gate.py: per phone (default, owner) the start is the newest FINISHED whole round on an ancestor of the release
  commit, red or green (newest code first). In a red piece, a part counts from the round only with its own green end
  line and no red one, and only when nothing outside the u-parts failed; every other part of that piece runs again. A cancelled, timed-out, re-run or unreadable piece
  runs all its parts again; a red A..R chain part runs the whole chain again; a round red only in its report job needs
  the parts its report job names (a part that never ran; every part of each piece with a start-state reset when the
  round had more than 2; a green piece whose evidence was wrong), a whole round only when that job's log names no cause
  the check knows, the pieces' evidence did not reach it, or the report job timed out or was cancelled (D5, owner
  17 Dec 2026); a cancelled newer round adds the canary parts. Those parts and the parts the changes since that round
  reach must pass in partial runs on the release commit: up to 3 runs per phone, side by side; the A..R chain parts in
  one run. A partial run counts only for the parts it really ran (its log: the chain parts the runner adds, minus a
  part it skipped; a u-part only with its own green end line). The release check waits while those runs run and
  reads each finished round once.
- phone_gate.py, journeys: the start is the newest finished journeys run; red = a green journeys run on the release.
- phone_gate.py, iPhone: the start is the newest finished iPhone whole run whose build passed; every name of a red
  group must pass in an iPhone trial on the release commit, instead of "fix it first".
- release_scope.py (D15, owner 17 Dec 2026): an edit of the phone-test runner (run-device-qa.sh) asks only for the
  parts its changed lines belong to (a part's own lines, a helper only those parts call, a new part's list entry);
  shared lines (start-up, install, waits, the start-state reset, a part list that lost or moved a name, a helper more
  than 12 parts call, a changed part start line, a runner diff git cannot give) still ask for the whole round; a
  helper of the uat chain asks for that chain (uatc) only. A runner edit never asks for a journeys or iPhone run. Each release
  check prints how many runner edits since its base were part-only and how many shared.
- qa-device.yml: the report job's part check runs even when its reset check failed (unless the round was cancelled),
  so a red report job always says which parts never ran.
- release_preflight.py starts each partial run of a phone side by side; a fix-me blocker or an unreadable round
  ("re-check") starts nothing.
- Removed: the T-13 special path (R-885) and the "newest plain-green round" start (R-1050), both replaced by the rule
  above. Fixed in the same change: the test that checked the fail-fast switch is set.

## Mentor view

- Right problem: yes. One red test costs a 3-hour round; with a 17% green rate the release waits on luck. Counting
  each test's newest result is what large test systems do (Google TAP and Bazel cache each test's result by its
  inputs; a changed input re-runs only that test).
- Better way considered: making every round green more often (fixing flaky tests) is changes 1 and 2; it lowers the
  rate of reds but cannot reach 100%, so the release still needs per-test counting.
- What not to build here: (1) the curious-user AI explorer trial (plan item 2.4). It needs an AI key in the repo's
  Actions secrets, which only you can add, and it must not hold this change; it moves to its own change with the
  Layer 2 work. (2) Per-flow re-runs inside a part: a part is the smallest unit the phone runner starts, about 5 to
  20 minutes; going finer would change the runner for little gain.
- Risk: a part that passed in a red round could depend on a part that failed. A red chain part re-runs the whole A..R
  chain from part A for that reason; u-parts start from a fresh install each, so they stand alone (qa_shards.py says
  each was "proven alone").
- My recommendation: build it after faster-check lands (both touch scripts/ci tests); fourth and last of the Layer-3
  changes.

## Agreed-behaviour lock

- 16 Dec 2026, his words above: least time, accuracy kept.
- 13 Dec 2026, R-1050 (owner "Yes, build it"): (1) release from the last nightly round plus tests for the changes
  after it: kept, the round may now be red; (2) a red nightly blocks the next release until fixed: kept, "fixed" =
  its red parts pass on the release commit; (3) a flaky test in a protected area retries once on a fresh phone, then
  blocks: kept (protected parts count only a first-try green; red twice on the release commit blocks).
- 11 Nov 2026, "fail fast" for whole rounds: CHANGED for whole rounds on main. Reason: with per-test counting, fail
  fast makes every later part of the piece run again (hours); without it a red round may run longer, and a release
  re-runs only its red parts.
- 4 Dec 2026, R-890: one whole phone round per release on the default phone plus the journeys: kept as the source of
  each test's result.
- 16 Dec 2026, R-1066 (flaky-fence): second tries and FLAKY lines: kept. Its promise "one fix list for every kind
  comes with change 4" moves to change 5 (the fix list's blockers need a gate per kind: a flaky panel test must not
  block the app release).

## Root cause

What he saw: releases waited 3 to 4.5 hours more after any red test (0.85.0: 22 hours). Stage that should have caught
it: the release gate's design. Why it missed: the gate was built when whole rounds were mostly green; on 6 Dec (R-932)
every flow joined the whole round and the green rate fell to 17%, and nobody measured it after. Gap type:
TEST-NOT-RUN-BEFORE-LANDING's neighbour, part C (the amplifier). Fix to the stage: count each test's newest result;
re-run only red parts. Proof: the replay in task 4.4 on the 3 newest real red rounds.

## Out of scope

- The curious-user AI explorer trial: its own change (needs his key).
- One fix list for iPhone, admin panel and journeys tests: change 5.
- Real phones (Test Lab): unchanged.
- Partial runs before landing (phones-before-landing): unchanged.

## Removals

Nothing users see goes away. For Claude chats: the T-13 path and its messages are replaced by one rule.

## Capabilities

### New Capabilities

- `test-trust`: the release check counts each test's newest result (Android phones, journeys, iPhone). No
  openspec/specs/test-trust exists on main yet, so the delta adds its requirements.

### Modified Capabilities

None.

## Impact

See design.md, "Impact map".

## Gate

- Lane: Standard
- Source: his test
- Chat: 934d14cf-54bc-4a3a-b0ea-42336fae3446
- Critic review: done (review.md: round 1 goldfish-critic 5 A, 6 B, 4 C, plus 1 self-review find; round 2 on the 17 Dec additions 3 A, 6 B, 3 C, plus 1 self-review find; round 3 on the A fixes 2 A, 1 B; every one answered in design.md "Critic answers")
- Owner yes: "So you have my permission to make changes to achieve this goal." (16 Dec 2026 16:58 UTC)
- Owner yes: "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds and all. Just do it. Just get it done." (17 Dec 2026, evening IST; item 117 decisions delegated to Claude, decision 39)
- No new design: no screen changes; workflows and scripts only
