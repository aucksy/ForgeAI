# Proposal: a flaky test never turns a cloud run red, and no run shows green without testing

## Owner summary

**What you asked (16 Dec 2026, typed in the faulty-test chat):** "Hey, I just do not want to say that a cloud test
run failed because of a faulty test ever again. That is the goal. So you do whatever it takes to achieve that. I do not
want my time wasted because of faulty test. Everything should be optimized to take least amount of time during these
cloud runs and these testing without compromising the accuracy. So you have my permission to make changes to achieve
this goal."

**My view, in 3 lines.**
1. Tests that fail only by chance ("flaky") made 13 of the 26 test-made red runs from 11 to 16 Dec: about 20 hours.
2. Panel tests and iPhone flows get one more try (Android already has it). A pass on that try does not turn the run
   red; the run summary names it, so it is never hidden.
3. Money, login and member-data tests get no second try, and unit tests get none, so nothing gets less exact.

**What changes for each role.**
- You: a red run means a real problem, or a test that failed twice in a row. You never read "it was only a flaky test"
  again.
- Claude chats: a push is refused while a red with no known cause is more than 2 days old, so it is explained first.
- The landing robot and the release check: a pass on the second try counts as a pass, with a note.
- Nobody: a job that tested nothing shows "skipped", never green. An iPhone job with a failed flow is red (today some
  hide inside green jobs, a Plus purchase test among them).

**Who sees what and the other side:** see design.md. No member, gym or HQ screen changes.

**Design:** no new design (no screen changes).

**Questions:** none. Your yes above covers this change.

## Why

From 5 to 16 Dec 2026, 156 hours of cloud runs (71% of all red-run hours) went red because a test or its setup was
wrong (docs/TIME-LOST/rca-2026-12-16.md). Flaky tests were 16 incidents and 22 hours; 13 of them came after the other
locks (11 to 16 Dec). Only Android phone flows have a second try today (R-1050). Panel journeys, live journeys and
iPhone flows have none, so one chance failure turns a 20-minute to 3-hour run red, and someone re-runs it by hand.

## What Changes

- One second try for unprotected panel tests (Playwright, ci.yml) and unprotected, independent iPhone flows (ios.yml);
  a pass there is listed as FLAKY in the run summary. Android keeps its second try (R-1050).
- Every iPhone job shows its true colour: a failed or skipped flow turns it red.
- An unexplained red (verdict UNKNOWN in the fault log) more than 2 days old stops pushes to main and land/ branches
  until a chat writes its verdict.
- No silent green: the real-phone robot (Test Lab) is skipped when its keys are missing, and iPhone flows may not use
  steps the iPhone simulator ignores (airplane mode, the Back key).

## Mentor view

- Right problem: yes. Flaky reds are half of the test-made red runs left after the 11 Dec locks, and the cheapest to
  remove.
- Better way: this is the standard pattern (one retry, record it, fix within a time limit). More retries would hide
  real problems; zero retries wastes hours on chance failures.
- What not to build: no second try for unit tests (they must be exact; a retry would hide a real timing bug); no
  retries beyond one; no silent skipping of a failing test.
- Risk: a real app bug that shows up only sometimes looks flaky. Protected tests get no second try, every FLAKY line is in the run summary, and the 2-day verdict makes a chat look
  at every flaky test; a real app bug goes to the tracker.
- My recommendation: build it now, first of the four test changes in plan F406; it needs nothing from the others.

## Agreed-behaviour lock

- 16 Dec 2026, his words above (faulty-test chat): no cloud run red because of a faulty test; least time; accuracy
  kept. Requirements 1 to 5 in specs/test-trust/spec.md.
- 16 Dec 2026, plan F406 (docs/TIME-LOST/plan-strict-and-fast-tests-2026-12-16.md, Layer 3 part B and "no silent
  green"), approved by the words above.
- 13 Dec 2026, R-1050 (docs/CLAUDE-NOTES.md): Android in-run second try; fix-me list with a 7-day limit; protected
  flows (money, login, member data, workout logging, notifications, watch sync, upgrade) never go on the list and get
  one retry on a fresh phone, then block. Kept as it is: this change does not touch fix_me.py or the fix list.
- MettleUp hard rule "time lost": every red run caused by a wrong test gets a row in
  docs/TIME-LOST/time-lost-to-faulty-tests.md the same day. Kept: a pass on the second try is not a red run, so it
  is listed as FLAKY in the run summary, not in the time-lost file.

## Root cause

What he saw: cloud runs red because a test failed by chance (16 incidents, 22 hours, 5 to 16 Dec), and one robot that
showed green while it tested nothing. Stage that should have caught it: tests (the runner). Why it missed: the tool was
blind and nobody owned it: only Android flows had a second try; panel journeys, live journeys and iPhone flows had
retries set to 0; nobody re-ran the same commit, so a chance failure looked like a real one; and a skipped test job
reported success. Gap types: FLAKY-TEST-NO-SECOND-TRY (gap register, 16 Dec 2026) and silent green. Not a repeat type.
Fix to the stage: one second try for every kind of cloud test, FLAKY lines in the run summary, true colours for iPhone jobs, a 2-day verdict for an
unexplained red, and "skipped" instead of green. Proof the fixed stage flags it: the 13 flaky rows of 11 to 16 Dec say
the next run passed with no change; under the new runner each of them passes on the second try and lands on the fix
list instead of turning the run red (replayed from the fault log rows in the verify step).

## Roles and surfaces

Roles: the owner (reads run results and Claude's reports), Claude chats (fix tests), the landing robot, the release
check. Surfaces: GitHub Actions workflows, the test scripts in scripts/ci, the panel's Playwright settings
(apps/dashboard, test settings only) and the pre-push hook. No member, gym or HQ screen.

## Out of scope

- Every test a change touches runs before it lands: the next change, tests-before-landing.
- A faster build check, checkers that warn before they block, landing in batches: change 3 of plan F406.
- The release check counting each test's latest pass: change 4 of plan F406.
- Unit tests (vitest): no second try.
- Live member-and-gym journeys: no re-run in this change (review A8); they cause few red hours.
- One fix list with limits for every kind of test: change 4, where the release check reads it (review A3).

## Removals

Nothing users see goes away.

## Capabilities

### New Capabilities

- `test-trust`: how a cloud test result is trusted: second tries where safe, true colours for iPhone jobs, a 2-day verdict for unexplained reds, no silent green.

### Modified Capabilities

None.

## Impact

See design.md, "Impact map".

## Gate

- Lane: Standard
- Source: his test
- Chat: 934d14cf-54bc-4a3a-b0ea-42336fae3446 (plan); build: 07c378ff-1964-4e94-8acb-23743e1b6fb0
- Critic review: goldfish-critic, 16 Dec 2026, 9 A and 6 B findings, all answered in the plan (review.md); 2 C go to a future change
- No new design: no screen changes; test settings, workflows, scripts and the pre-push hook only
