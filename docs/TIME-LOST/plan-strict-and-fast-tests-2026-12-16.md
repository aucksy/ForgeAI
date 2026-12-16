# One plan: tests that catch what you would find, and stop wasting hours (F406, 16 Dec 2026)

Status: the owner's yes, 16 Dec 2026: "So you have my permission to make changes to achieve this goal." Layer 3
is built first (his goal: never again a cloud run that failed because a test was wrong), then Layers 1 and 2.
Root-cause review of the wasted hours: `rca-2026-12-16.md` (this folder). This plan replaces that file's plan table:
its parts A to D are Layer 3 here.

## Owner summary (the one page to read)

**What you asked (16 Dec 2026):** "I want this testing process to be optimized to be at least 100 times faster ...
next time a cloud run happens, I do not want to see that there are errors because the test was wrong." And: "testing
should not miss out any bug that the user may experience in any scenario, period." You made me the decision maker.

**What I found.**
1. 71% of red test hours are the tests' own fault: about 91 hours of red runs a week (5 to 16 Dec).
2. In 0.85.0, 5 of your 7 issues were missing or wrong in the plan. The tests copied the plan, so they passed. One
   unit test even expects the bug: after a pause is approved, "Pause my plan" comes back.
3. Every trip out of the app is faked. The Google sign-in stand-in hands the app the name, so the app's own name step
   never ran. The WhatsApp stand-in skips WhatsApp and the server. So "Try again" was never pressed after a real trip.
4. Nothing measures the member and gym handoff. There are 4 live member-and-gym journey files (7 journeys). None
   covers joining or plan requests, and none counts seconds.
5. Today about 4 of every 5 buttons with a test id (363 of 449) are never named by any phone test. 0 phone tests go
   offline. The real-phone robot ran once, in October, tested nothing and still showed green.

**The truth.** No test system catches every bug. Your measure is the one you set: at most 2 gaps against what we
agreed in each test build. In 0.85.0, 2 or 3 of the 7 differ from what was agreed (the name and Try again; the Play
link waited behind a switch, on purpose until the Android launch). The other 4 were never in the plan. Both kinds reach
you the same way, so this plan treats both. The second measure: wrong-test red hours, from 91 a week to under 1.

**My decision: three layers, built as four changes, ₹0.**
- **Layer 1. Tests come from what you agreed, not from the code.** A machine lists every user state and way in for
  each changed screen, so the plan cannot skip one. A different AI, which never sees the code, writes the tests
  first. The robot refuses to land a change while any agreed behaviour has no test that passed on Android and
  iPhone. Each new test must fail on the old app first, so we know it tests something real.
- **Layer 2. Tests act like real, impatient people.** For every changed screen a machine lists the "mean user"
  checks: press every button; leave and come back; go to WhatsApp, Play or email and come back; kill the app mid-step;
  double tap; Back; no internet; slow internet; Try again after a failure; permission denied; tap a notification;
  wait past a time limit; a second phone; the gym acting at the same moment. Trips out of the app become real. Every
  member-and-gym handoff gets a timed journey: too slow or no notification is red.
- **Layer 3. Wrong tests stop costing hours.** Every test a change touches runs before it lands. A flaky test gets a
  second try on a fresh machine and a 7-day fix limit. The release re-runs only what failed. The build check gets
  faster. A test that tested nothing shows "not tested", never green.

**What it costs.** ₹0 in money: GitHub Actions is free for this public repo. Tokens: about 3,100 model calls for all
four changes and the back-fill, about $230 to $310 at API prices. That is about 2 to 2½% of one month of your Claude use
(your last 30 days: about $12,100 at API prices). Plans run at extra high effort, builds at medium in fresh chats,
checks at high. It should pay back in about 2 weeks, because each wrong-test red today costs tokens to read, fix and
log. About 2½ weeks of AI work; the hours win (Layer 3) lands first, in about 3 days. A change waits about 1¼ hours to land instead of 3 (the iPhone part takes about
an hour). A release takes about 5 to 6 hours instead of 22.

**Proof it works (the replay).** A first scanner already flags 6 of your 7 issues on the 0.85.0 code by machine. The
7th (the returning member's words) is a missing plan state; the new plan grid flags it. The first build step makes
the real proof: the 7 new tests must go red on 0.85.0, then green on the fixed build.

**One question:** do I have your yes to build this plan, in the order below?

## Replay on 0.85.0 (the acceptance test of this plan)

Scanner: a prototype of Layer 2's machine list (scratchpad `cell_scan.py`), run read-only on the v0.85.0 code for the
58 screen files changed since v0.83.0, against the 448 phone flows of that day.

| Issue | What you saw | Gap type | Caught by | Machine result on 0.85.0 today | The test that will be red on 0.85.0 |
|---|---|---|---|---|---|
| F397 | Name not filled after sign-in | TRIP-FAKED | 2.2 real hops | Google sign-in: 13 flows use the stand-in, 0 do the real step | The phone's edge returns Google's real answer shape; the name boxes must be filled |
| F398 | The QR should send Android to Play, iPhone to the invite | SWITCH-OFF-IN-TESTED-BUILD | 1.5 switch truth | `JOIN_LINK_PLAY` is off on the live site; the tests force it on | Live join link opened as an Android phone must land on Play; as an iPhone, on the invite |
| F399 | Returning member's second screen words | PLAN-STATE-MISSING | 1.1 plan grid | Not code: the grid cell "returning member, arrives from a gym QR" had no scenario (R-1059 plan shows "Welcome back" only after a sign-in brings back workouts) | The flow for that cell checks the agreed words "Verify your gym membership to unlock MettleUp Plus" |
| F400 | "Try again" did nothing after the WhatsApp trip | CONTROL-UNTESTED, TRIP-FAKED, HANDOFF-UNTIMED | 2.1, 2.2, 2.3 | `verify-membership-try-again` and `gym-first-try-again`: 0 flows; the WhatsApp trip: 0 flows | Live journey: member leaves for WhatsApp, the desk adds the number, member comes back and taps Try again: busy sign at once, in within the target |
| F401 | "Take back my request" not a button, no confirmation | CONTROL-UNTESTED, PLAN-STATE-MISSING | 1.1, 2.1 | "Take back my request": 0 flows; no confirmation check | Tap it: a question shows, then a busy sign, then "taken back"; the panel drops it within the target |
| F402 | Panel "Requests" unclear; app updated 2 to 3 minutes later, no notification | HANDOFF-UNTIMED | 2.3 | The plan card's server calls: 0 live journeys | Journey: pause request, the panel row names the kind and the member, owner approves, the member gets a push and the card shows "paused" within the target |
| F403 | After "Got it", the paused status vanished | PLAN-STATE-MISSING, TEST-COPIES-CODE | 1.1, 1.2, 2.1 | "Got it" on a card with a paused status: 0 flows check the status stays; a unit test expects the bug | Tap "Got it", leave and come back: "paused" still shows and "Pause my plan" does not |

All 7 are caught by at least one layer; 5 by two or more. What the replay does not prove yet: that the new tests are
right in detail. That is the first build step (change 2): a fresh agent writes these 7 tests from the agreed
behaviour; GitHub Actions runs them on the 0.85.0 build (all must go red) and on the fixed build (all green). They then
guard the fixes for F397 to F403.

## Layer 1: tests come from what was agreed

- **1.1 Plan grid by machine.** The scanner runs on the screens a change touches and writes a grid into the design:
  each user state (new, returning, signed out, unverified, verified, paused, request pending, plan expired, no gym)
  times each way in (app icon, gym QR or join link, notification, WhatsApp or email link, store install), plus the
  Layer 2 cells. Each cell gets a scenario with exact words, or "does not apply: <reason>"; the critic checks the
  reasons. Replaces: the critic's eye-only user-state check.
- **1.2 A different AI writes the acceptance tests, first.** A fresh agent reads only the specs, the owner summary and
  the screen-id list, never the code. It runs at high effort, like the verify agent. Before the build it writes the Android flow, the iPhone flow, the panel test
  and the live journey for each scenario. For a new screen the author names the ids and the builder adds them. The
  builder never changes what they expect. A test that misreads the spec
  goes back to the author agent with "Test changed because: <spec line>" (the red-main guard already asks for that
  line). Replaces: the builder writing its own acceptance tests.
- **1.3 Scenario contract in CI.** Each test names its scenario. A CI step lists every scenario of the change and the
  tests that passed in this run; the landing robot refuses while one has no green test on each platform it applies
  to (Android, iPhone, panel, journey). verify.md is written from that list; the fresh verifier then only checks that
  each test really proves its scenario, and reads the pictures. Replaces: the plan guard's text-only proof (today any
  long number or any file name passes), hand-written PASS rows, the warning-only "Phone flows to check" step, the
  R-895 paperwork gate and the after-landing preflight run.
- **1.4 Proof that a test is strict.**
  - Red on the old app: each new acceptance test must fail on main's last build and pass on the change. For a fix,
    this reproduces his case. Replaces: the hand-claimed "fails before, passes after".
  - Full lane (money, login, member data, workout logging, notifications, watch sync, upgrades): the author also
    writes one small "break it on purpose" patch per scenario; one extra build with all of them applied must turn
    every acceptance test red.
  - Mutation check (StrykerJS, vitest runner) on the changed logic files only. A surviving mutant in a Full-lane
    file blocks; elsewhere the score is shown.
  - Flow lint: every tap is followed by a check of what changed; each acceptance test has at least one "must not
    happen" check; an acceptance test may not use a QA stand-in link that skips the app's own steps.
- **1.5 Switch truth.** Agreed behaviour behind a switch that is off is either named in the build's notes to the owner
  as "built, waiting for your yes", or the test build turns it on. At release, a live-site check opens the real join
  link as an Android phone and as an iPhone and checks where each lands.

## Layer 2: tests act like real people

- **2.1 The mean-user list (machine-made).** For every changed screen: every control pressed with its result checked;
  leave and come back; killed mid-step; Back (Android) or swipe back (iPhone); double tap; no internet and slow
  internet; Try again after a failure and after a trip out (fresh data, busy sign); undo, cancel and take-back controls
  ask first, show busy, show the result, and the other side updates; "Got it" on a status card keeps the status;
  permission denied; notification tap; wait past a time limit; second phone. Standard lane: the change's controls,
  leave and come back, Try again, double tap. Full lane: every cell. Shared sub-steps keep it to one mean-user flow
  per screen per phone. The real scanner counts only what each screen shows (the prototype over-counts words from
  shared word files). iPhone has no working airplane mode in the simulator (it passes and does nothing), and no
  Back key, so the iPhone offline check uses a test-only server cut-off. Replaces: the hand-reported "every UAT type"
  list for the Full lane, and the Monkey part (opt-in, it never runs).
- **2.2 Real trips, with stand-ins only at the far edge.** Google sign-in: the phone's edge returns Google's real
  answer shape, so the app's own name step runs. WhatsApp: a small "pretend WhatsApp" app on the cloud phone receives
  the real wa.me link; the app really leaves and comes back; the test server gets the same message WhatsApp would
  send. Links: join and email links open from outside the app, as the camera or Gmail would. Play: the live join-link
  check (1.5). Replaces: the QA stand-in links that skip the app's own code, as proof for any trip scenario.
- **2.3 Timed member-and-gym journeys.** Every row of a design's "Other side" table becomes a live journey: the real
  member app on a cloud phone and the real panel in a browser, in one run. It counts seconds against the design's
  target (my proposal: 10 seconds where the app or panel is open, since find-gym already reads every 3 seconds) and
  checks the push. Too slow, or no push, is red. First two: joining a gym (desk adds the number, member taps Try
  again, member is in) and plan requests (pause and renew, both ways). They run before landing for changes that touch
  a handoff, and nightly. Replaces: "Other side" targets that nothing measured.
- **2.4 Curious-user AI, nightly trial.** An open-source AI explorer (Arbigent) drives a cloud Android phone toward goals
  taken from the specs and the mean-user list. It never turns a run red; it files findings for triage. Keep it after
  2 weeks only if it finds at least 1 real bug in 2 weeks with no more than 1 false alarm per real bug. Evidence:
  GPTDroid (ICSE 2024) reached 32 points more screen coverage than 10 other tools and found 53 new bugs; LLM-Explorer
  (MobiCom 2025) costs about $0.11 a run; AUITestAgent reports under 5% false alarms. Cost: ₹0 on a free model tier;
  if a paid model is needed, at most about ₹1,500 a month, asked first.
- **2.5 Real phones: not now.** The Test Lab robot is made honest now: no keys means "not tested", never green. Real
  phones are not needed for any of the 7 issue types. Firebase Test Lab's free quota (5 real-phone runs a day, ₹0)
  needs one Google key from the owner and closes on 30 Sep 2027. A paid farm costs about ₹18,000 (BrowserStack, 1
  phone at a time) to ₹55,000 (AWS) a month. Decide again before the commercial launch, or when a real-phone-only bug
  reaches a member.

## Layer 3: wrong tests stop costing hours (from `rca-2026-12-16.md`)

- **A. Test before landing:** the robot runs every phone, iPhone and journey test the change touches, on both phone
  sizes; a version bump counts as a What's new change; shared-screen changes share one whole round, batched.
- **B. Flaky fence:** a second try on a fresh machine for every kind of test; a pass on the second try is recorded as
  flaky with a 7-day fix limit; protected flows keep the owner's rule; an unknown red is settled within 48 hours.
- **C. Release gate per test:** the gate counts each test's latest green on the release code; a fixed test re-runs
  alone (30 to 40 minutes, not 3 hours).
- **D. Faster check and landing:** the check job (35-45 minutes) split into parallel jobs, with the admin journeys in 4
  shards: about 10-12 minutes; the robot tests waiting changes together.
- **No silent green:** a job that tested nothing ends "not tested" (yellow), never green.
- **The bridge:** a new test can block other changes only after it passed twice on its own change and failed on the
  old app. So the stricter tests do not bring back wrong-test hours.

## Build order (four OpenSpec changes, each ships alone)

Each change follows the hard rule plan-hard-build-medium (16 Dec 2026). It is planned at extra high effort in a
planning chat, and built at medium in a fresh chat that gets only the change folder. Its tasks name the exact files,
the exact change, the exact words users read and the proof, with no open words ("decide", "choose", "maybe", "TBD",
"either", "as needed"); tasks.md ends with "## Open from build". All four are Standard lane: they change tests and CI,
not what members see. So the builds run at medium and the verify agent at high.

| # | Change | Holds | AI work | Plan, extra high (model calls) | Build, medium, fresh chat (calls) | Verify and test reading, high (calls) |
|---|---|---|---|---|---|---|
| 1 | Wrong tests stop costing hours | A, B, D, no silent green, honest Test Lab | about 3 days | about 150 | about 350 | about 80 |
| 2 | Tests come from what was agreed | 1.2 to 1.5; first task: the 0.85.0 replay (7 tests red on 0.85.0) | about 4 days | about 180 | about 400 | about 100 |
| 3 | Tests act like real people | 1.1 plan grid, 2.1 to 2.3 | about 5 days | about 200 | about 500 | about 120 |
| 4 | Release gate per test, explorer trial | C, 2.4 | about 2 days | about 120 | about 250 | about 60 |
| - | Back-fill: the mean-user list for the Full-lane screens (joining, money, plan requests first) | old screens | over 2 weeks | - | about 600 (the test author, high) | - |
| | **All** | | | **about 650** | **about 2,100** | **about 360** |

**Token cost, and how I counted it.**
- Price of one model call: about $0.075 at API prices, from your 30-day study (12 Nov to 12 Dec 2026: 161,000 calls,
  about $12,100). Extra-high steps think longer, so I count $0.075 to $0.10 a call.
- A real sample: the last hour of this review used 190 model calls (its 2 helpers included) and about 35 million
  tokens, almost all re-reads of the cache. This review ran at max effort, set when its chat started; the rule says
  extra high for planning, and the four changes will run at the rule's levels.
- The four changes and the back-fill: about 3,100 calls, about $230 to $310, about 2 to 2½% of one month of your use.
  Plans are about a fifth of it, builds about two thirds, checks the rest. The call counts per stage are my estimates.
- Each later change: the test author adds about 40 to 80 calls. The builder no longer writes the acceptance tests and
  the verify agent no longer hunts for proof, which saves about 40 to 70. Net: about the same as today.
- The saving: 78 wrong-test reds in 12 days, about 45 a week. If each costs about 40 calls to read, fix and log (an
  estimate, not measured), that is about 1,800 calls a week, about $135 to $180. Layer 3 removes most of them, so the
  one-time cost pays back in about 2 weeks.
- Not counted: the cloud runs (₹0) and your own time.

Every machine check ships with a test that shows its refusal. Changes to openspec/config.yaml are coordinated with the
system-map chat, which owns that folder today.

## How each layer moves the gap count

| Layer | 0.85.0 issues it catches | CI time | Money |
|---|---|---|---|
| 1.1 plan grid | F399, F401, F403 | seconds | ₹0 |
| 1.2-1.4 independent tests, contract, strictness | F401, F403, and every agreed behaviour from now on | +10-15 min per change, in parallel | ₹0 |
| 1.5 switch truth | F398 | seconds | ₹0 |
| 2.1 mean-user list | F400, F401, F403 | about 5-10 min per changed screen per phone, sharded | ₹0 |
| 2.2 real trips | F397, F400 | inside 2.1 | ₹0 |
| 2.3 timed journeys | F400, F402 | about 45 min, parallel, only for handoff changes | ₹0 |
| 2.4 curious-user AI | unknown unknowns (crashes, dead ends) | nightly, not blocking | ₹0, or ask first |
| 3 (A-D) | none: it removes wrong-test hours (91 a week to under 1) | saves about 45 hours a week | ₹0 |

What it will not catch: things nobody wrote down and no rule covers (new ideas belong in the plan queue), faults
seen only on real phones (brand battery savers) until real phones run, taste in looks (the picture review stays),
and server load.

## Measures (weekly, from GitHub run records and the gap register)

- Gaps against what was agreed per test build: at most 2 (register tally).
- Wrong-test red hours a week: 91 today, under 1.
- Time from first push to landing: 3 hours median today, about 1¼.
- Release from his yes to Play: 22 hours (0.85.0), about 5 to 6.
- Buttons pressed on both phones: 43 of 449 today, then every button on every touched screen, and every Full-lane
  screen after the back-fill. Screens that call the server with an offline test: 0 of 88 today. Handoffs with a timed
  journey: 4 of 37 server calls today.

## Changes to how Claude works (each needs the owner's yes)

1. quality.md section 1, "Speed": "the robot runs every test a change touches (phone, iPhone, journeys, both phone
   sizes) before it lands".
2. quality.md section 2, red-test labels: "an unknown red is settled within 48 hours".
3. quality.md section 1, verify brief: "verify.md comes from the CI scenario list; the fresh verifier checks that each
   test proves its scenario and reads the pictures".
4. quality.md section 2, "Every UAT type (Full)": "the mean-user list the scanner makes, by lane".
5. quality.md section 2, Standard lane: "fails before and passes after" becomes "red on the old app, green on the
   new, run by the machine".
6. New quality.md line: "Acceptance tests are written first by a fresh agent from the specs; the builder never changes
   what they expect."
7. openspec_guard.py: the archive check reads the CI scenario list instead of a text pattern.

## Method and sources

Run records: 9,991 GitHub Actions runs, 1 Nov to 16 Dec 2026. Fault log `docs/qa/test-faults.jsonl`. Issue analysis:
tracker rows F397 to F403, designs R-1057, R-1059, R-1060, `docs/system-map/journeys/F-phone-314.json`; three claims
checked by hand (the unit test that expects the bug, the off switch, 0 flows pressing Try again). Inventory: 623
unit-test files, 400 Android flows, 69 shared steps, 40 iPhone flows plus 10 shared and 8 store flows, 4 live journey
files, 125 panel test files. Research: Maestro command reference and issue 2895 (iPhone airplane mode does nothing);
Firebase Test Lab, AWS Device Farm and BrowserStack price pages (US$1 = ₹90); GPTDroid arXiv 2310.15780, DroidAgent
2311.08649, LLM-Explorer 2505.10593, AUITestAgent 2407.09018; StrykerJS vitest runner docs. The button count is a
first scan by test id: buttons pressed only by their words may be missed, so the true share is somewhat lower.
