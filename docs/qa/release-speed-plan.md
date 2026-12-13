# Release 100x faster, end faulty tests (owner request, 13 Dec 2026)

Status: PLAN, waiting for the owner's yes. Nothing built yet.

## 1. Measured (GitHub Actions, 13 Nov - 13 Dec 2026, run lists from `gh run list`)

| Workflow | Runs | Green | Red | Cancelled | Hours of run time | Hours in red/cancelled runs |
|---|---|---|---|---|---|---|
| qa-device whole runs | 75 | 21 (28%) | 39 | 15 | 179 | 102 |
| qa-device partial runs | 865 | 467 | 305 | 93 | 742 | 348 |
| ios.yml (all) | 226 | 64 | 123 | 39 | 273 | 187 |
| ci.yml | 1000+ | 623 | 288 | 87 | 500 | 189 |
| qa-journeys | 34 | 27 | 5 | 2 | 28 | ~5 |
| release-apk | 14 | 5 | 9 | 0 | 9 | - (median green 34 min) |

- Large-text runs (`env font=2.0` and the largest-text parts): 163 runs, 129 hours.
- A green whole Android run takes ~3 h 20 min. Only 1 in 4 whole runs ended green.
- 11-13 Dec (the 0.84.0 release): 109 phone runs (48 red), 45 iPhone runs (22 red), ~200 hours of run time.

Fault log (docs/qa/test-faults.jsonl, 93 rows), red runs per cause:

| Cause | Red runs | Guard today | Why it still slips |
|---|---|---|---|
| App bug (real) | 46 | - | (good reds) |
| Lint not run before push | 38 | pre-push hook (R-993) | not every lint is in the hook; pushes from helpers skip it |
| New test not run alone | 25 | pre-push runs changed tests | flows and e2e journeys are not run alone |
| Data-flow list row missing | 20 | CI check | only in CI, not before push |
| Card paperwork | 18 | card gate at build time | found at release time, not at push |
| Test expects old words | 12 | stale_flow_words.py | only asks "do the words exist anywhere", not "did this push change them" |
| Inherited red | 9 | - | a red main stays red across pushes |
| Unknown / timing | 8+4 | - | blocks the release gate |
| Fixed dates in test data | 7 | - | none |
| Cloud | 11 | retry | - |

Where release hours go, biggest first:
1. Whole runs at release time, re-run after any red: ~3 h 20 min each, 3 in 4 red.
2. Test faults found only in the cloud (old words, fixed dates, untried new tests, lints): 54 of 93 rows.
3. Large-text flows: 129 hours in 30 days; 4 fault rows.
4. Timing flakes that block the gate (rest timer, iPhone rest alert, WhatsApp wait).
5. Card paperwork found by the release build (TF-099, TF-100).

## 2. Plan

A. Release = last nightly green + only what changed.
   - Whole runs (Android default, owner phone, journeys, iPhone) run every night on main. Already started (R-1044).
   - The release gate takes the newest nightly-green commit, then runs ONLY the tests the later changes touch
     (flows_to_check.py, widened to unit, e2e and iPhone flows) on the release commit.
   - A change to shared code (page frame, database, engine, navigation) or to money, member data, login or workout
     logging always runs every test of that area. Nothing protected is skipped.
   - More parallel emulators for that run (about 12 pieces), so it takes ~25 minutes.
B. Faulty tests caught on the laptop in seconds, before the push:
   1. Changed-words guard: every app text a push removes or changes is searched in every test (unit, Android
      flows, iPhone flows, web journeys). A test that still asks for the old text refuses the push.
   2. No fixed dates: test data must use days-ago values; a fixed date in a fixture refuses the push.
   3. Every lint, the data-flow list check and the card check run in the pre-push hook (one runner, < 30 s).
   4. New or changed flows get a dry parse plus their lints; new unit tests run alone (exists).
   Proof: each guard replays the fault-log rows of its cause and must catch them.
C. Flaky tests: a test red then green on the same code goes to docs/qa/fix-me.json automatically and leaves the
   release gate; it still runs nightly. Money, member data, login and workout-logging tests never go to fix-me: they
   retry once on a fresh phone and block on a second red.
D. Cards finish themselves: a script fills the proof fields from the green run ids at push time; the release only
   checks they are filled.
E. One release command: scripts/release.py <version> checks the quoted approval, bumps, writes What's new, waits
   for the affected run, tags and sends to Play internal + TestFlight.
F. Remove every large-text test: Android qa parts and env rows, iPhone largest-text flows, change-360 skill text,
   gate rows. Owner phone profile (font 1.3) stays.

## 3. Hours now vs after

| | Now | After |
|---|---|---|
| "release" to Play internal, everything green | ~4 h 30 min | ~45 min |
| "release" to Play internal, one test fault | +3 h 20 min per fault (0.84.0: 3 days) | +~25 min (only that part) |
| Test-fault red runs per month | ~110 | target < 15 |
| Large-text run hours per month | 129 | 0 |
