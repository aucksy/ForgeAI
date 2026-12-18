# Time lost in testing and releases

The owner asked for this on 15 Dec 2026: "I want regular running documentation on what wastes our time during these tests. See if you can document historical analysis also for last month or so."

This folder answers one question: **where do our hours go when we test and release, and how much of that time is wasted?**

## What is in this folder

| File | What it holds |
|---|---|
| `time-lost-to-faulty-tests.md` | **Start here.** Every test that went red because the test was wrong (not the app), one row each, with its cause and the time it cost, plus a summary by cause. |
| `other-time-lost.md` | One dated entry for each test or release day for every other delay: cloud machines, release paperwork, process mistakes. The newest entry is at the top. |
| `rca-2026-12-16.md` | The root-cause review of 16 Dec 2026: the measured baseline, the five kinds of test fault with their hours, the proof replays, and the 4-part plan that waits for the owner's yes. |
| `plan-strict-and-fast-tests-2026-12-16.md` | The ONE plan (F406) that waits for the owner's yes: tests come from what he agreed, act like real people, and stop wasting hours; with the replay on 0.85.0's 7 issues. |
| `history-2026-11-15-to-2026-12-15.md` | One month of history, measured from GitHub's own run records: 6,965 runs. |

A panel test or iPhone flow that passes on its second try is not a red run: the run summary lists it as FLAKY. Protected tests get no second try. An unexplained red needs a verdict within 2 days, or pushes stop.
- 16 Dec 2026 (R-1067, openspec/changes/phones-before-landing): the landing robot runs the phone, iPhone and journey tests a change touches on its branch, on both phone sizes, and lands it only after they pass.
- 17 Dec 2026 (R-1068, openspec/changes/faster-check): the build check runs as parallel jobs (about 8 to 10 minutes, was 35-39), a notes push runs the check that reads it, and the landing robot stays inside GitHub's API budget.

## Words used here

- **Run:** one job in the cloud that builds or tests the app (Android phone tests, iPhone tests, build checks).
- **Green:** the run passed. **Red:** the run failed. **Cancelled:** the run was stopped before it finished.
- **Hours lost:** cloud hours spent on runs that ended red or cancelled, plus the waiting time it caused before a release.
- **Wrong test:** the app was fine, but the test checked the wrong thing. That is waste.
- **Cloud problem:** the cloud machine failed (no Mac free, a download failed). That is waste too.
- **App bug:** the test was right and found a real problem. That time is well spent.

## How it stays up to date

- Every faulty test gets a row in `time-lost-to-faulty-tests.md` the same day it goes red (owner, 15 Dec 2026).
- Every test or release day gets an entry in `other-time-lost.md` for the other delays, written the same day.
- Each red run is also recorded, with its run number and cause, in `docs/qa/test-faults.jsonl` (the machine-readable fault list). The two files here are the plain-English view of it.
- The month history is measured again at the start of each month.
