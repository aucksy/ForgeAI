# Time lost in testing and releases

The owner asked for this on 15 Dec 2026: "I want regular running documentation on what wastes our time during these tests. See if you can document historical analysis also for last month or so."

This folder answers one question: **where do our hours go when we test and release, and how much of that time is wasted?**

## What is in this folder

| File | What it holds |
|---|---|
| `running-log.md` | One dated entry for each test or release day: what went red or got stuck, how long it cost, and the cause. The newest entry is at the top. |
| `history-2026-11-15-to-2026-12-15.md` | One month of history, measured from GitHub's own run records: 6,965 runs. |

## Words used here

- **Run:** one job in the cloud that builds or tests the app (Android phone tests, iPhone tests, build checks).
- **Green:** the run passed. **Red:** the run failed. **Cancelled:** the run was stopped before it finished.
- **Hours lost:** cloud hours spent on runs that ended red or cancelled, plus the waiting time it caused before a release.
- **Wrong test:** the app was fine, but the test checked the wrong thing. That is waste.
- **Cloud problem:** the cloud machine failed (no Mac free, a download failed). That is waste too.
- **App bug:** the test was right and found a real problem. That time is well spent.

## How it stays up to date

- Every test or release day gets an entry in `running-log.md`, written the same day.
- Each red run is also recorded, with its run number and cause, in `docs/qa/test-faults.jsonl` (the machine-readable fault list). The running log is the plain-English view of it.
- The month history is measured again at the start of each month.
