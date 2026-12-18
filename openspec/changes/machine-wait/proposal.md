# Proposal: build checks stop waiting for machines, and four causes of false reds go (machine-wait, F406 change 10)

## Owner summary

**What you asked.** "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me
to start builds and all. Just do it. Just get it done." (17 Dec 2026). On GitHub Pro: "yeah I will pay" and "it should
be used to its fullest" (18 Dec 2026).

**My view, in 3 lines.**
- A build check takes about 41 minutes, and about 30 of those are spent waiting for a free cloud machine. Phone test
  runs use 79% of the machine time, so the 20 machines were always full.
- Your GitHub Pro plan (40 machines at once; Macs stay at 5) is the real fix. My replay of a real day says a check
  drops to about 11 minutes. This change makes sure every limit we set for 20 machines now uses 40.
- It also removes the last needless wait inside a check and fixes four causes of false red tests, so the robot lands
  work without you.

**What changes for each role.**
- You (owner): build checks end sooner, and fewer runs go red for no real reason. Before this change closes you get
  the real numbers from the latest weekday: minutes per check, and the most machines in use at once (when that day
  was quiet, again after the first busy one).
- Members, gym owners, staff, trainers and HQ: nothing. No app screen, panel page, message or price changes.

**Who sees what**

| Who | What they see | What they can do |
|---|---|---|
| You (owner) | Checks that end sooner; one pictures download per check, as today; a short report of the real speed gain before the change closes | Read the report; nothing to approve |
| A chat or the landing robot pushing work | A push that would reuse a fault number already taken is stopped at once, with the one command that fixes it | Run that command and push again |
| The phone test runs (Android) | When the test driver on the cloud phone dies before a test's first step, that test gets one more try. In the two tests that never run twice, a death after a step gets no second try (it would repeat a phone-changing step): that run stays red and is labelled a cloud fault, never an app bug | Nothing: it happens by itself |
| The iPhone test run | The share-picture tests get 45 minutes instead of 32, and the Mac's clock is always put back afterwards | Nothing: it happens by itself |
| Members, gym owners, staff, trainers, HQ | Nothing changes | Nothing new |

**Other side**

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The last of the 3 admin-journey parts ends | You and the chats reading test pictures | One pictures download for the whole check | The check's downloads list on GitHub | Within about 1 minute of the last part's end (was a median 5 minutes more, up to 16) |
| A push repeats a fault number another branch already used | The chat that pushed | "the fault log's numbers clash" with the fix command | The push itself stops with that line | At once (seconds) |
| The phone driver dies before a test's first step | The landing robot and the fix list | The test's one more try, then its real result; a cloud fault, never "unknown" | The phone run's log and its labels | In the same run |
| The latest weekday on 40 machines is measured, before verify | You | Minutes per check and the most machines used at once, against before | The build chat's final report | Once, before the change closes; again after the first busy weekday when that day was quiet |

**Design board.** None needed: no screen changes. Before and after words a person reads in the build robot's own
messages: the landing guide's line "...`journeys (3 of 3)` and `journeys-pictures`" becomes "...`journeys (3 of 3)`;
the last part to end joins their pictures into one download". New refusal line on a clashing push: "The fault log's
numbers clash with main's: ... run python3 scripts/ci/test_faults.py renumber".

**Questions.** None. Your go-ahead (17 Dec) and the GitHub Pro yes (18 Dec) cover every choice; each choice and its
reason is in the design.

## Mentor view

- **Is this the right problem?** Yes. Measured on 17-18 Dec: 14 build checks took a median 40.8 minutes end to end
  while the longest single job took about 10 minutes, so about 30 minutes of each check is waiting for a machine.
  Phone test runs held 79% of the machine time (two whole phone runs alone take 18 of the 20 machines for 1-2 hours),
  and all 20 machines were busy in 127 of 237 minutes.
- **What fixes it?** Only more machines remove the wait. GitHub Pro is paid by the owner (18 Dec 2026, "yeah I will
  pay"): 40 jobs at once, Macs stay at 5, about Rs 340 a month before tax. The repository stays public, so the
  minutes stay free. My replay of 17 Dec on 40 machines: a check's median drops from 38.5 to 10.8 minutes. This
  change does not depend on Pro to work: every part helps on 20 machines too.
- **What this change builds, and why each:**
  1. The separate "pictures" job goes. It waited a median 5.4 minutes (up to 15.8) for a machine after the
     journeys ended, only to run for 30 seconds. The last journeys part now joins the pictures itself. Replay: about
     4 minutes saved per check on 20 machines.
  2. When the phone driver dies before a test's first step, the test gets its one more try. Two false reds this
     week (15 and 17 Dec) missed that try because the driver's error words changed, and one was labelled "unknown"
     and held pushes. In the two never-run-twice tests a death after a step now gets no second try (a retry would
     repeat a phone-changing step); that red is labelled a cloud fault, never an app bug.
  3. Fault numbers stop clashing between branches: 4 numbers are used for different faults on different branches
     today, because each chat counts from its own copy of the log.
  4. The iPhone share-picture tests hit their 32-minute limit 3 times in a month (the slowest normal run took 31.4
     minutes). They get 45. A stopped step also left the Mac's clock one day ahead for every later step; it is now
     always put back.
  5. Every limit sized for 20 machines is sized for 40 ("it should be used to its fullest"): side-by-side phone
     re-runs per phone go from 3 to 6 and the build check's machine guard from 9 to 11. Exercise-clip renders
     stay at 20 at once, half of the 40, so a clip batch never makes build checks wait (critic find 2).
- **What we should not build:** a cap on phone machines (checks gain at most 3 minutes, phone runs lose about 110);
  folding the database and payment checks into the quick check (at most 1.4 minutes, and a red line would name the
  wrong job); more journeys parts or more phone shards now (the longest phone chain already sets the phone run's
  length, and the 40-machine numbers come first: measure, then plan).
- **What it costs or risks:** a medium build of about a day, cloud checks only. When two journeys parts end
  together, the higher part number joins the pictures; only if GitHub shows a part's state more than a minute late
  can both try, and then the second join fails quietly and the download is still complete. In the two
  never-run-twice phone tests, a driver death after a step now stays red (labelled a cloud fault).
- **My recommendation:** build all five parts in this one change, then measure the real gain on the latest weekday
  before closing it, and again on the first busy weekday when that day was quiet.

## Agreed-behaviour lock

| What he agreed | His words | When and where | Requirement in the specs |
|---|---|---|---|
| Builds go ahead without waiting for him | "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds and all. Just do it. Just get it done." | 17 Dec 2026 18:29 IST, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446 | Every requirement below; the build needs no further yes (Gate) |
| No false reds | HARD goal: "no cloud run ever goes red from a faulty test" | 17 Dec 2026, MettleUp rules | A phone driver death before the first step gets its one more try; A one-try part runs a dead flow again only when it took no step; The iPhone share-picture step has room; The Mac clock always goes back after the share step |
| Pay for GitHub Pro | "yeah I will pay" | 18 Dec 2026, relayed by the planning chat | Every limit sized for the account's machines fits 40 jobs and 5 Macs; The gain on 40 machines is measured |
| Use the extra machines fully | "it should be used to its fullest" | 18 Dec 2026, relayed by the planning chat | Every limit sized for the account's machines fits 40 jobs and 5 Macs; Exercise clips keep half of the machines (so build checks never wait behind a clip batch) |
| One pictures download per check, under its old name | Change faster-check (R-1068, 17 Dec 2026), requirement "Downloads keep their names" | openspec/changes/faster-check | The last journeys part joins the pictures; Exactly one journeys part joins; A finished build check offers one pictures and one traces download (today) |
| Two phone tests never run twice (they change the phone) | Rule R-1069 in the phone runner | Phone runner, Dec 2026 | The two phone-changing parts run once (today); A one-try part runs a dead flow again only when it took no step (a death after a step stays red, labelled a cloud fault) |
| The repository stays public | Planning chat, 18 Dec 2026 | Planning chat | Not a behaviour: recorded in the Mentor view |

## Root cause

**Gap 1: build checks wait about 30 minutes for machines.** What he saw: checks of about 41 minutes that should take
about 10. Stage that should have caught it: design of change faster-check (it split the check into 11 jobs).
Why it missed: wrong judgement: the plan measured each job's own time and assumed free machines; the account was full
of phone runs. Why: no rule asked a plan that adds machines to count the machines already in use. Gap type:
CAPACITY-NOT-COUNTED (new). Fix to the stage: a plan that adds or splits cloud jobs states the account's machine use
from run records and the expected wait (this change does it, and the measurement task proves the gain). Re-run on the
old plan: faster-check's design gives no machine count for 17 Dec, so the rule flags it.

**Gap 2: a phone driver death before the first step got no second try (15 and 17 Dec).** What he saw: red phone runs
with nothing wrong in the app; one labelled "unknown" held pushes. Stage: tests (the runner's retry rule). Why it
missed: tool blind: the retry and the labeller matched Maestro's old error words only, and the two lists were kept
apart. Gap type: FLAKY-TEST-NO-SECOND-TRY (already in the register: a repeat, so the stage changes, not just the
words): one test now feeds the real lines to both the runner and the labeller and pins that both name every driver
death. Re-run on the old code: that test fails on the 17 Dec line.

**Gap 3: the same fault number used for different faults.** What he saw: nothing yet; found by Claude (4 numbers
clash across branches). Stage: writing the checker. Why it missed: no rule: each chat takes "highest number on my
branch plus one", and the check only looks inside one file. Gap type: SHARED-NUMBER-PER-BRANCH (new). Fix: the next
number reads main and every land branch, a push with a clash stops, and one command renumbers. Re-run: the new check
on the 4 clashing branches names all 4 numbers.

**Gap 4: the iPhone share-picture step hit its limit 3 times and left the clock a day ahead.** What he saw: a red
iPhone run on 17 Dec with nothing wrong in the app. Stage: writing the test step. Why it missed: wrong judgement: the
32-minute limit was set without the step's measured times (slowest normal run 31.4), and the clock reset sat inside
the step that the limit stops. Gap type: LIMIT-NOT-MEASURED (new). Fix: limits come from measured times (1.4 times
the slowest finished run), pinned by a test; machine state is put back by a step that always runs. Re-run: the pin
test fails on 32.

## Why

The robot lands work only after the build check passes, and each check waits about 30 minutes for a machine. False
reds cost re-runs and hold pushes. The owner wants builds to go ahead without him, and has paid for 40 machines.

## What Changes

- The build check: the separate pictures job is removed; the last of the 3 journeys parts joins the pictures and,
  after a red part, the failure traces. Download names stay the same.
- The Android phone runner: Maestro's newer driver-death words start the one more try; in the two never-run-twice
  tests that try happens only when the test took no step. The labeller calls those deaths a cloud fault.
- The fault log: a number may not repeat or clash with main; the next number reads main and every land branch; a
  new `renumber` command fixes a clash; a push that clashes is stopped.
- The iPhone workflow: the share-picture step gets 45 minutes; a new always-run step puts the Mac clock back.
- Limits sized for 20 machines are sized for 40: phone re-runs per phone 3 to 6, the build-check machine guard 9 to
  11, and the comments and open specs that name 20 (exercise clips stay 20 at once: half of 40); the system map says
  "GitHub Pro: 40 jobs at once, 5 Mac".
- A small read-only tool measures one day's build-check minutes and the most jobs at once; it is run once before
  verify, for the latest weekday.
- The landing robot (follow-ups from change 8's verify): a renamed file counts under its old and its new
  path in the robot's own-file list (the modified requirement) and in the phone planner; the "no merge base" case
  gets a test of its own (it keeps the old hold rule).

## Capabilities

### New Capabilities
- none.

### Modified Capabilities
- `test-trust` (on main since R-1073 archived wait-guard into it): this change adds requirements for no false reds,
  no lost pictures, fault numbers that never clash and limits that fit the account, and modifies "An overdue lock
  holds only the branches it touches" (a renamed file counts under its old and its new path).

## Impact

- `.github/workflows/ci.yml` (journeys job, pictures job removed, tell-robot needs, a test line),
  `.github/workflows/ios.yml` (share step limit, a clock step, a comment), `.github/workflows/exercise-clips.yml`.
- `scripts/ci/journeys_last.py` (new), `scripts/ci/machine_load.py` (new), `scripts/ci/test_faults.py`,
  `scripts/ci/prepush_fast.py`, `scripts/ci/qa_label.py`, `scripts/ci/phone_gate.py`,
  `scripts/ci/release_preflight.py` (one docstring and its scan_lines call), `scripts/ci/qa_shards.py` (one
  comment).
- `apps/mobile/qa/run-device-qa.sh` (the Maestro wrapper and the `local` lines of the two never-run-twice parts).
- Tests: `scripts/ci/test_journeys_last.py` (new), `scripts/ci/test_machine_load.py` (new),
  `scripts/ci/test_cloud_checks_guard_main.py`, `scripts/ci/test_qa_label.py`, `scripts/ci/test_test_faults.py`,
  `scripts/ci/test_prepush_fast.py`, `scripts/ci/test_ios_flow_lint.py`, `scripts/ci/test_phone_gate.py`.
- Docs: `docs/LANDING.md`, `docs/system-map/features.json` (rows F-server-602 and F-server-613),
  `openspec/changes/faster-check/specs/test-trust/spec.md` (one scenario line names the removed job; one scenario
  names 9 machines and 20 jobs), `openspec/changes/release-gate-per-test/specs/test-trust/spec.md` (the re-run limit
  and its scenario).
- Robot follow-ups from change 8's verify: `scripts/ci/land.py` (two file lists) and `scripts/ci/test_land.py`.
- Out of scope: the iPhone workflow's stale system-map row F-server-607 ("paused 5 Nov"); more journeys parts; more
  phone shards; a phone-machine cap; folding the database and payment checks; the old history notes that say "20
  jobs" (they keep their dated words).
- Roles: owner (faster checks, the gain report); no member, gym owner, staff, trainer or HQ surface changes. Surfaces:
  GitHub Actions only (Linux machines, Macs, cloud Android phones and the iPhone simulator).
- Nothing users see goes away or is hidden. The build check loses one job name that only robots and chats read.

## Gate

- Lane: Standard
- Source: my find
- Card: R-1090
- Chat: 934d14cf-54bc-4a3a-b0ea-42336fae3446
- Critic review: goldfish-critic, 18 Dec 2026, review.md: 2 A, 9 B, 4 C, each answered there; every A and B fixed in the plan (planning hand-over 7)
- Preview: no: no change to what a member sees or does in the Android app
- Owner yes: "Man, I need this testing framework ready as soon as possible, so you don't have to wait for me to start builds and all. Just do it. Just get it done." (17 Dec 2026 18:29 IST, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446; decision 39)
- No new design: no screen changes; build-check and iPhone workflow steps, the phone-test runner, fault-log tools, machine limits and docs only
