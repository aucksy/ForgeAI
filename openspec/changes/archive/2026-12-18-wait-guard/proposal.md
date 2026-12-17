# Proposal: an owed test lock holds only the work it touches (wait-guard, F406 change 8, card R-1073)

## Mentor view

- Right problem: yes, and more urgent than we thought. The landing robot holds EVERY waiting change once one test
  lock is owed for more than 7 days. We expected that on 24 Dec (TF-119). It comes on **19 Dec 2026 at 00:00 India
  time** (18 Dec 18:30 UTC): 13 owed locks are already on main, and the two oldest (TF-070, TF-071) are due 18 Dec.
  A replay on the 19 real waiting branches: all 19 stop on 19 Dec.
- Two ways were asked for. (A) An owed lock holds only the branches it really touches. (B) A row's own fix commit
  clears its lock. B is not safe: every row already has its fix, so B would clear all the locks at once, the hold
  would never act again, and the checks that stop a fault from coming back would never be built. That works against
  your goal (no cloud run red because of a faulty test). I pick A.
- "Touches" means the files a fault comes back through, not only test files (the critic proved the narrow version
  wrong: TF-084 came back because a sheet got 102 px shorter, TF-071 because a What's new entry pushed a link out).
  A phone-test fault holds branches that change app code or phone tests; another test fault holds branches that change
  app or server code or a JS test file; a card fault holds branches that change a card; a checker fault holds branches
  that change checks; any other kind holds every branch, as today. Robot, workflow, doc and plan work cannot bring a
  test fault back, so it keeps landing, and that is the work that builds the missing locks.
- 6 of the 13 owed rows already have their lock (built 13 Dec, or an app bug that takes "n/a: app bug"). Recording
  them is honest paperwork with proof. TF-070 and TF-097 stay owed: the critic showed their named commits do not catch
  their fault (TF-070 got a second fault after its lock; TF-097's clock read is in the code, not the test).
- Cost, said plainly: app work (8 of 19 waiting branches today, among them change 1 and the F408 phone builds) still
  waits from 19 Dec until the late phone-test locks are built: TF-070, TF-071, then TF-084, TF-088, TF-097, TF-101,
  TF-114. That is the rule working as meant. The planning chat must give those 7 locks an owner now.
- What not to build here: the owed locks themselves. Each is its own small change.
- Deadline: this branch must land before 18 Dec 18:30 UTC. After that the old rule holds it too (no row it records is
  overdue before 21 Dec), so it would land only on 21 Dec. My recommendation: build now, in a fresh build chat.

## Owner summary

**What you asked (17 Dec 2026, typed in the planning chat):** "I'm going to have to trust you on taking the right
decisions. I just want my goal to be achieved. Least amount of time spent on testing and no cloud runs or any kind
of testing ..." (decision 39: every decision on this item is Claude's).

**What I found (17 Dec 2026, proven).** The robot that moves tested work into the main code stops ALL work when one
missing test check is 7 days late. That happens on 19 Dec, not 24 Dec: two late checks from 11 Dec. A replay on the
19 changes now waiting showed all 19 would stop. 6 of the 13 "missing" checks exist already; nobody wrote them down.

**My view, in 3 lines.**
1. Write down the 6 checks that already exist, with the proof for each.
2. A missing check holds only work that can bring its fault back (app code and tests). Robot and doc work keeps
   landing, so the missing checks can be built.
3. A fix alone never counts as the check, so the checks still get built.

**What changes for each role.**
- You: nothing to do. After 19 Dec, 11 of today's 19 waiting changes keep landing; the 8 that change app code wait
  until 7 late test checks are built (the planning chat gives them an owner).
- Claude chats: a held change's robot line now says which late check holds it and which kind of files made it count.
- Members, gym owners, staff, HQ: nothing. No screen changes.

**Before and after (the robot's line for a held change):**
- Before: "held: 2 fault-log lock(s) owed past 7 days: TF-070 (...), TF-071 (...)" on every waiting change.
- After: "held: 2 fault-log lock(s) owed past 7 days touch this branch: TF-070 (flow-scroll, owed by R-932, due
  2026-12-18, holds branches that change app code or phone tests (...)); TF-071 (...)", only on changes that touch
  app code or phone tests.

**Time and money.** About 1 hour of build and one cloud check run. Rs 0.

**Who sees what and the other side:** see design.md. No screen changes.

**Design:** no new design (no screen changes).

**Questions:** none. Decision 39 hands every decision on this item to Claude.

## Root cause

- What we saw: the planning chat expected all landing to stop on 24 Dec because of TF-119. The real date is 19 Dec,
  and 6 of the 13 owed rows already had a built lock or were app bugs.
- Stage that should have caught it: the R-993 plan (11 Dec, "a lock owed past 7 days holds other work") and every
  later plan that wrote an owed row.
- Why it missed: (1) R-993 had no impact map of "what stops when a lock is late"; it was planned as pressure on one
  row at a time, never as 13 rows at once. (2) No check compares owed rows with the locks built since: R-1050's guard
  replays TF-087, 095 and 096 while the rows still say owed. (3) The deadline was taken from one row, not from the
  list (`test_faults.py report` prints every due date).
- Gap type: a pressure rule with a whole-system blast radius and no per-area scope (PRESSURE-RULE-STOPS-UNRELATED-
  WORK); plus paperwork that drifts from the code (LOCK-BUILT-NOT-RECORDED).
- Fix to the stage: the hold is scoped by area (this change), and every lock recorded here names its proof in the
  row. The next plan that adds a hold reads this change's spec "(today)" requirements.
- Proof the fixed stage flags it: the replay (design D4) runs the old rule and the new rule on the real branches:
  old holds 19 of 19 on 19 Dec; new holds 8, each one changing app code or phone tests.

## Why

Measured 17 Dec 2026 (read-only, main 21702262f):

| Fact | Value |
|---|---|
| Owed locks on main | 13 (TF-070, 071, 084, 085, 087, 088, 095, 096, 097, 099, 100, 101, 114) |
| First due day | 18 Dec (TF-070, TF-071): overdue from 19 Dec 00:00 IST |
| Owed locks on land/flaky-fence (change 1) | TF-119, TF-120 (owed:R-1066), due 24 Dec |
| Rows recorded here | 6: TF-087, 095, 096 (ad982cbdc, the fixed-dates guard), TF-099, 100 (1ced2e0fd, card_ready.py first in a release), TF-085 (an app bug: "n/a: app bug") |
| Still owed after this change | TF-070, 071, 084, 088, 097, 101, 114 (+ TF-119, 120 from change 1) |
| Waiting land/ branches held on 19 Dec, old rule | 19 of 19 |
| Held on 19 Dec to 23 Dec, new rule | 8 of 19, each changing app code or phone tests |

## What Changes

- `scripts/ci/test_faults.py`: `lock_area(row)`, `in_area(area, path)` and `holds(row, paths)`: each overdue row's
  area (app code or phone tests, app or server code or JS test files, cards, checks, or every file). The report and
  the `overdue` command name the area.
- `scripts/ci/land.py`: `owed_hold(..., paths)` holds a branch only for overdue rows whose area its own files touch;
  `state()` passes the branch's own files (merge-base..head). Files not known (no merge base, or the file list fails)
  keep the old rule.
- `docs/qa/test-faults.jsonl`: 6 rows get the lock that already exists, each with its proof in "what".
- `docs/LANDING.md`: the owed-lock paragraph says the new rule.
- Tests: `scripts/ci/test_land.py` (class OwedLocksHoldOnlyWhatTheyTouch), `scripts/ci/test_test_faults.py`
  (class LockAreas).
- Card `docs/changes/R-1073.json`.

## Capabilities

### New Capabilities
- `test-trust`: the owed-lock hold of the landing robot (R-993) as it works today, and its new per-area scope.

### Modified Capabilities
- none (openspec/specs has no test-trust spec on main yet; change 2's archive that creates it is waiting).

## Impact

Landing robot (every land/ branch), the fault-log report, the pre-push hook (imports land.py names, unchanged),
docs/LANDING.md. Members and gyms: nothing. Out of scope: building the 7 owed locks; the UNKNOWN-verdict push stop
(prepush_fast.py, change 1); land.yml timing (change 7); the robot checking that a recorded lock commit is real
(follow-up, review.md B13).

## Gate

- Lane: Standard
- Source: my find
- Chat: 64d15a49-a4f9-42b3-92ef-483b43b44008
- Critic review: goldfish-critic, 17 Dec 2026, 5 A / 8 B / 4 C, all A fixed (review.md)
- Preview: no: no change to what a member sees or does in the Android app
- Owner yes: "I'm going to have to trust you on taking the right decisions. I just want my goal to be achieved." (17 Dec 2026, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446; decision 39)
- No new design: no screen changes; landing robot script, fault log, landing doc and tests only
