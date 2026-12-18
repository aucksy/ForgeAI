# Time lost because of faulty tests

**What this file is:** every time a test went red because the **test** was wrong (not the app), it is listed here with its cause, so we can see the pattern and fix the cause, not each case.
**Owner's ask (15 Dec 2026):** "Every time a test failed because of a faulty test case or a faulty test and not the app bug, I want that recorded ... each and every faulty test situation logged with cause so we can assess the whole situation to figure out a solution."

**How it is kept:** every red test gets a row in the fault log (`docs/qa/test-faults.jsonl`) the same day. Every row marked "wrong test" or "wrong checker" is copied here the same day, with its cause and the time it cost. Rows with "cause not found yet" are listed apart at the bottom until their cause is known.
**Time measure:** the minutes the red cloud runs took, from GitHub's run records. It does not count the time to find and fix the test, or the waiting for the next run, so the real cost is higher (often one more full run, about 3 h 15 min, per case).
**Other delays** (cloud machines, release paperwork, process mistakes): see `other-time-lost.md`. The month summary is in the `history-*.md` files.

## Learnings for a fresh review (written 16 Dec 2026, after release 0.85.0)

**The owner's words (16 Dec 2026, ~09:30 IST):** "just add all the learnings in detail in the documentation that we're creating about time lost because of faulty tests. I will use a better AI model than yourself to look into this because I have trusted you to fix this for more than a month now, and you just keep coming back with same issues and giving me same reasons ... Just keep documenting everything."
**What belongs in this file (owner, 16 Dec 2026):** "Time lost because of faulty test should only gets the documentation around time lost because of faulty test or wrong test setup. Real app bugs is not time wasted during tested and these issues should be fixed." So this file holds only red tests where the **test or its setup** was wrong. Real app bugs (and suspected ones) are not wasted time: they are fixed and tracked on the tracker. Cloud machine problems and process delays are in `other-time-lost.md`.

This section is written for a reviewer who has not seen these chats. Nothing below has been built as a fix; the ideas in part 6 are only ideas.
**The review (16 Dec 2026):** `rca-2026-12-16.md` sorts every row into five kinds of fault, measures their hours from GitHub's run records, replays old failures, and gives the plan (tracker row F406).

### 1. Release 0.85.0: time lost to faulty tests

- Owner's release yes: 15 Dec 2026, 10:31 IST. Android 0.85.0 on Play internal testing: 16 Dec 2026, 08:30 IST (about 22 hours; a clean release needs about 5).
- **Faulty tests or wrong test setup cost about 8 hours** of that delay (Android). Each red full run costs about 3 h 15 min, because the release needs a full run that passes on the first try.
- The rest of the delay (cloud machines, process) is in `other-time-lost.md`, entries of 15 and 16 Dec.

### 2. Every faulty-test red during the 0.85.0 release (15-16 Dec)

| Row | Verdict | What went wrong in the test | Full runs lost |
|---|---|---|---|
| (15 Dec, before TF-101) | wrong test | 3 test groups (U630, check-in, U917) still expected screens the release changed on purpose | 1 |
| (15 Dec) | wrong test setup | a hidden button name had no test after the U917 test change (a laptop check that was first run in the cloud) | 0 (one build check) |
| TF-101 | wrong test, flow-scroll | owner phone (bigger text): U942 tapped "Other ways to start" below the screen; U782B tapped "Last name" under the open keyboard | 1 |
| TF-114 | wrong test, flow-scroll | owner phone, U782B: the 18+ box sat under the screen, and the test ticked it only "when visible" | 1 |
| TF-102 | cause not found | U637: "Skip rest" still showed 10 s after the tap; passed on the same code before | 1 |
| TF-104 | cause not found | iPhone: the tick for set 3 was tapped and not taken, right after a rest (same family as TF-102) | 0 (iPhone) |
| TF-111 | cause not found | owner phone: UAT5 could not find the chart below the screen; U637 found the "More" button above the screen on both tries; both passed earlier the same day | 1 |
| TF-113 | cause not found (test setup suspected) | default phone, U731: the app paused the workout correctly, but the test's phone unlock did not hold, so the PIN lock screen stayed up | 1 |
| TF-115 | cause not found | iPhone App Store pictures trial never reached the workout screen | 0 (tooling) |
| TF-116 | wrong test, flow-timing (found 18 Dec) | iPhone, big phone: ios-r950 stopped looking for iOS's "Open in MettleUp?" after about 11 s; iOS asked after 17.6 s, so the gym link never reached the app. Held iPhone TestFlight 0.85.0 for 2 days as a suspected app bug | 1 (iPhone) |
| TF-117 | cause not found | iPhone, big phone only: ios-r998 saved screen showed no app drawn | 0 (iPhone) |

The pattern: **all the proven faulty tests on the owner phone were about scrolling** (something above, below or under the keyboard at the owner's bigger text). The "cause not found" rows stay here until each is proven a test fault (they stay) or an app bug (they move out to the tracker and get fixed).

### 3. The same test causes came back after they were "fixed" (the core of the owner's complaint)

The fault tool keeps a "lock" for each fixed cause: a commit meant to stop it coming back. Its report (`python scripts/ci/test_faults.py report`) lists every lock that failed. On 16 Dec 2026:

| Cause | The lock (date) | Came back as | Times it came back |
|---|---|---|---|
| Test still expects old words | TF-031 lock f216aa4d1 (7 Dec); TF-016/028/034/060 lock 1fbf7e492 (11 Dec) | TF-060, TF-071, TF-081, TF-084, TF-094 | 5 |
| New test not run alone first | TF-026 lock d49415f1c (6 Dec) | TF-063, TF-066 | 2 |
| Test taps off screen (scrolling) | TF-033 lock 6559291d3 (11 Dec) | TF-101, TF-114 (TF-111 suspected) | 2-3 |
| Card paperwork checked by a test (proof missing or wrong) | TF-007/044/045/055/068 lock b2c36dea2 (11 Dec) | TF-099, TF-100 | 2 |

### 4. Why the test fixes did not hold (the AI's own reading; the reviewer should check it)

1. **Fixes were narrow.** Each lock fixed the one test, or one copy of a test step, that failed. The owner-phone scroll fix of 13 Dec went into the shared join steps, but one copy of the same steps (U782B) did not get it, and two days later a third copy (the 18+ tick) failed the same way.
2. **Many locks are written rules, not machine checks.** "Search every test for the old words" depends on the AI remembering it; it did not, 5 times.
3. **The owner's phone setting (bigger text) is tested only in the full run.** A change lands after a partial run on the default phone; the owner-phone test break shows up hours later, often on release day.
4. **A full run stops at its first red.** One faulty test hides the next, so faults are found one at a time, each costing a full run.
5. **Taps that do nothing right after a rest (TF-102, TF-104, TF-111) were never root-caused.** Labelled "unknown" and re-run. They must be settled one way or the other: a test problem (stays here) or an app problem a member could feel (goes to the tracker and gets fixed).
6. **Some tests run only when started by name** (iPhone trial-only tests). They were never run before release day, so their faults showed up on release day.

### 5. Where the raw data is

- Every red test with its verdict and cause: `docs/qa/test-faults.jsonl`.
- Leaked and owed locks: `python scripts/ci/test_faults.py report` (and `overdue`).
- One month of run hours: `docs/TIME-LOST/history-2026-11-15-to-2026-12-15.md`.
- Cloud and process delays: `docs/TIME-LOST/other-time-lost.md`. The AI's process misses: `D:/Brain/Dev-Framework/misses-log.md`.
- The test runs and gates: `.github/workflows/qa-device.yml`, `.github/workflows/ios.yml`, `scripts/ci/phone_gate.py`, `scripts/ci/card_check.py`.

### 6. Test ideas raised, none built (for the reviewer to judge)

- Every change that touches a screen runs its partial test on the owner's phone setting too, before it lands.
- The full run keeps going after a red, so one run shows every faulty test at once.
- A machine check (not a written rule) for each lock: old words still in tests, a tap with no scroll first, a new test never run alone.
- Trial-only iPhone tests run every night, not only on release day.
- Settle TF-102, TF-104, TF-111 (taps ignored right after a rest): test or app.

## Summary by cause (5 Dec to 15 Dec 2026)

39 faulty-test cases, 82.6 hours of red cloud runs. Plus 9 cases with no cause found yet (9.1 hours).

| Cause | Cases | Red-run time |
|---|---|---|
| The app's words changed on purpose; the test still looked for the old words | 9 | 21.4 h |
| A new test was pushed without being run once on its own first | 7 | 15.2 h |
| The test used a fixed date, and broke when that date passed | 4 | 14.7 h |
| The test tapped something off screen without scrolling to it | 3 | 9.2 h |
| The test did not wait long enough for the screen | 2 | 5.4 h |
| The test was already broken by an earlier change | 4 | 4.5 h |
| A quick check that takes seconds on the laptop was first run in the cloud | 2 | 3.6 h |
| An automatic checker had a wrong rule | 4 | 3.4 h |
| The test needed something an earlier test had set up | 1 | 2.3 h |
| A checker read the phone's own system screen by mistake | 1 | 2.2 h |
| The test lacked a stand-in for a phone-only part | 1 | 0.5 h |
| The test code itself had a type error | 1 | 0.2 h |

**What the pattern says (first read; biggest cost first):**
1. **Old words (21.4 h):** the app's words or screens changed on purpose, and tests still expected the old ones. Fix: when app words change, search every test for the old words in the same change; a machine check before the push can do it.
2. **New tests not run alone (15.2 h):** fix: run every new or changed test on its own, with both phone settings (default and owner), before it joins a full run.
3. **Fixed dates (14.7 h):** a test used a real calendar date and broke when the date passed. Fix: tests set their own clock; a lint can refuse a fixed date.
4. **Taps off screen (9.2 h):** mostly at the owner's bigger text size. Fix: every tap in a test scrolls to its target first; a lint can catch a bare tap.
Together these 4 causes are 60 of the 83 hours.

## Every faulty-test case

| Row | Date | Test | Cause | What happened | Red runs | Minutes |
|---|---|---|---|---|---|---|
| TF-003 | 2026-12-05 | check: Unit tests (mobile) | A new test was pushed without being run once on its own first | R-698 H2: the new r698LooseReal tests (written first) still failed after the build: their stored setting hit the phone-storage stub, and targetsReal/targetSettingsReal expected the old Target query. | 2 | 14.1 |
| TF-004 | 2026-12-05 | check: Typecheck (mobile) | The test code itself had a type error | R-792: a new real-database test passed a plain string where the session wants a day type (TS2322). | 2 | 12.7 |
| TF-005 | 2026-12-05 | check: Phone-test tap lint (R-874) | A quick check that takes seconds on the laptop was first run in the cloud | R-795: the new u795 phone flow tapped "Remove" by its words although the button has a hidden test name; the tap lint caught it on main. | 1 | 1.8 |
| TF-009 | 2026-12-05 | check: Flows and journeys that check what you changed (R-895) | An automatic checker had a wrong rule | The R-895 journey gate read 'Verify your gym membership' inside a code comment in feedbackButton.ts as a changed screen word for J1/J5; no journey words changed. Green again on the next push. | 1 | 3.3 |
| TF-011 | 2026-12-05 | check: Unit tests (mobile) | The test was already broken by an earlier change | Still TF-008's r917Build test reading the old one-line landing code (fixed by 4e69a20ad). | 3 | 28.0 |
| TF-012 | 2026-12-05 | check: Panel Worker tests | A new test was pushed without being run once on its own first | R-795: three new Worker fence tests (T1, T2, T8) expected the wrong answers; the code was right. They had never run because the check job stopped at an earlier red step (fixed by R-920 a03219252). | 2 | 39.4 |
| TF-014 | 2026-12-05 | check: Phone-test files parse, Phone-test scroll lint | A quick check that takes seconds on the laptop was first run in the cloud | R-917: the u917 found flow put a regex backslash inside a YAML double-quoted string, so the phone-test file did not parse (both lints read it). | 4 | 211.9 |
| TF-016 | 2026-12-05 | check: Unit tests (mobile), Unit tests (mobile, TZ=Asia/Kolkata), Unit tests (mobile, TZ=America/New_York) | The app's words changed on purpose; the test still looked for the old words | R-698: e8551c388 shortened the coach note on purpose; progression B2cap still wanted 'harder version', and a new r698Repeats row used an example that was not past the top. | 4 | 148.4 |
| TF-001 | 2026-12-06 | device-qa (6-uat-c): u705 narrow window | A checker read the phone's own system screen by mistake | The narrow-window check flagged Android's own status-bar clock ('6:39 AM' at x=0) as app text cut at the edge. | 1 | 129.3 |
| TF-017 | 2026-12-06 | check: Flows and journeys that check what you changed (R-895) | An automatic checker had a wrong rule | The R-895 journey gate read J5's anchored '^Your profile$' as matching the new What's new line "Your profile photo now comes back...". | 1 | 31.0 |
| TF-020 | 2026-12-06 | check: Flows and journeys that check what you changed (R-895), Unit tests (mobile), Unit tests (mobile, TZ=... | The test lacked a stand-in for a phone-only part | R-917: the new erase test failed at import (expo-constants pulls the native EventEmitter, no stand-in). Same run: TF-019's data-flow row, and the R-895 gate again reading 'Verify your gym membership' in a code comment. | 1 | 30.8 |
| TF-021 | 2026-12-06 | check: Unit tests (mobile), Unit tests (mobile, TZ=Asia/Kolkata), Unit tests (mobile, TZ=America/New_York),... | The test was already broken by an earlier change | Still TF-019 (expo-device data-flow row) and TF-020 (erase test import). | 2 | 74.9 |
| TF-022 | 2026-12-06 | check: Unit tests (mobile), Unit tests (mobile, TZ=Asia/Kolkata), Unit tests (mobile, TZ=America/New_York) | The test was already broken by an earlier change | Still TF-020's erase test import (EventEmitter). | 2 | 95.0 |
| TF-023 | 2026-12-06 | check: Typecheck (mobile), Unit tests (mobile), Unit tests (mobile, TZ=Asia/Kolkata), Unit tests (mobile, T... | A new test was pushed without being run once on its own first | R-917: the fix for TF-020 was pushed without running the test: its react-native stub failed the typecheck (TS2769) and a store write still hit 'native setItem'. | 5 | 208.8 |
| TF-024 | 2026-12-06 | check: Build-check scope guard (R-887) | An automatic checker had a wrong rule | R-931: the scope guard read doc paths written inside the new card fixtures (scripts/ci/fixtures/r931, data copies of R-917 and R-899) as code that reads those docs. | 3 | 102.0 |
| TF-025 | 2026-12-06 | check: Unit tests (mobile) r917FreshEyes.test.ts (restore page bottom space), checkIn.test.ts (has plain wo... | A new test was pushed without being run once on its own first | R-917 fresh-eyes fix helper: (1) the new source test found the first 'if (restoring) {' in WelcomeScreen.tsx, which is Android Back's handler, not the restore page, so it missed the BottomBarSpace that is there; (2) an older checkIn.test regex /Wait a minut... | 2 | 79.1 |
| TF-026 | 2026-12-06 | check: Phone-test scroll lint (uat-rel-r872-strip.yaml: 2 bare checks on pages that scroll) | A new test was pushed without being run once on its own first | R-872 helper: the new flow uat-rel-r872-strip.yaml asserted the round button's id twice with no '# in-view' reason right above (the reason sat above the strip's check only); the static lint counts them as bare checks on scrolling pages. The flow was right i... | 2 | 66.4 |
| TF-027 | 2026-12-06 | Run the workout QA on an emulator: [Failed] phase3-d (Assertion is false: "Previous · .*" is visible) | The test needed something an earlier test had set up | Partial phone runs on R-872 5a5b4a9c3 (only=d,ubk,ugym, default and owner) failed in part D only: the Treadmill Run page showed 'Machine · 0 workouts', so 'Previous · ...' never appeared. Part D checks the Treadmill Run that part C logs today (phase3-d comm... | 2 | 139.0 |
| TF-028 | 2026-12-06 | check: Unit tests (mobile) r705NarrowWindow.test.ts (workout picker button clear of the system bar), exerci... | The app's words changed on purpose; the test still looked for the old words | R-934 helper: the bottom-bar fix moved add-exercise's pinned bar from Math.max(insets.bottom, ...) to the shared useScreenBottomInset() and wrapped library/new's list in ScreenBottomHeld above the pinned Save; two older source-reading tests pinned the exact... | 1 | 29.6 |
| TF-038 | 2026-12-06 | check: Build-check scope guard (R-887) | An automatic checker had a wrong rule | Same fault as TF-024 (the scope guard read the doc paths inside the R-931 card fixtures, scripts/ci/fixtures/r931, as code that reads those docs), hit by the R-910 card push ebf79d1c6. Its other two runs (47647792867, 47648176660) are already on TF-024. | 1 | 67.9 |
| TF-040 | 2026-12-06 | check: Unit tests (mobile), Unit tests (mobile, TZ=Asia/Kolkata), Unit tests (mobile, TZ=America/New_York) | The test was already broken by an earlier change | Still TF-025: r917FreshEyes.test read Android Back's 'if (restoring)' handler, and checkIn.test still wanted /Wait a minute/ (fixed by 19801c99a). The incident's first run 47650595220 is on TF-025. | 2 | 71.9 |
| TF-031 | 2026-12-07 | parts U673 (uatr673c), U858 (uatr858d), U701 (uatr701a), U792 (uatr792b), each red twice | The app's words changed on purpose; the test still looked for the old words | Four flows new to the whole run (R-932) were wrong, the app right: u792b expected every workout to compare with flow 1 (860f07470 compares with the one just before); u701 leaned on part D and met part I's lb units; u673c tapped a line under the status bar; ... | 1 | 215.8 |
| TF-033 | 2026-12-07 | device-qa: part UAT13 (uat-rel-13-help-questions), owner profile: No visible element found: "^Send$" with S... | The test tapped something off screen without scrolling to it | The app was right. On the owner phone (360 dp, text 1.3) centring 'Your questions' scrolled the Help page so the message box sat under the status bar ([111,0][969,150]). Maestro counts that as in view, so sub-find's downward look did not centre it; the tap ... | 1 | 220.2 |
| TF-034 | 2026-12-07 | device-qa: part U781 (uat-rel-r781-a-card), both profiles, failed twice: "^Send feedback about this screen$... | The app's words changed on purpose; the test still looked for the old words | Owner run 47705509835 hit it too (logged under TF-033). The flow waited for the round help button on the Join page; R-908 hid it there on 5 Dec (owner 'Yes, hide it'). The flow joined the whole run with R-932 and still expected the old screen. Fixed: it now... | 1 | 238.1 |
| TF-060 | 2026-12-09 | check: Admin journeys (phone, real forms) | The app's words changed on purpose; the test still looked for the old words | J30 Help and feedback still expected the old offline words "Couldn't send" after 0bbc2f56d made the admin Help box send a once id and show the approved 'We could not confirm this was sent. Try again.' a66db0abc moved the journey to the new words (test only). | 1 | 39.8 |
| TF-063 | 2026-12-10 | check: Unit tests (mobile), Unit tests (mobile, TZ=Asia/Kolkata), Unit tests (mobile, TZ=America/New_York) | A new test was pushed without being run once on its own first | The new r917CheckSurvivesKill.test (a97dd8716) failed 6 tests from its first push: the fake openURL recorded after the assertion (06195f1d9), and the react-native mock replaced the fake storage, so nothing was saved (b6cf8f7c4). Test only, the app code was ... | 8 | 326.4 |
| TF-066 | 2026-12-10 | check: Unit tests (mobile), Unit tests (mobile, TZ=Asia/Kolkata), Unit tests (mobile, TZ=America/New_York),... | A new test was pushed without being run once on its own first | The new R-950 renewal-pay journey (763d3128d) still looked for the renewal card in its heading's parent, which holds only the title row; bd32460aa uses the box around the title row (test only). The unit red is TF-063. | 4 | 176.1 |
| TF-070 | 2026-12-11 | device-qa (4-workout): Run the workout QA on an emulator | The test tapped something off screen without scrolling to it | Owner-phone whole run on c01c21699: uat-rel-r910-sees-switches could not find the 'Show my name on my gym's leaderboard' switch (index 1). sub-see had just looked UP to the row, so it sat at the top edge; the following centring scroll went DOWN and pushed t... | 1 | 285.9 |
| TF-071 | 2026-12-11 | device-qa (3-uat-a): PART U198 FAILED TWICE; device-qa (4-workout): PART W3 FAILED | The app's words changed on purpose; the test still looked for the old words | Default whole run on the 0.83.0 release commit c3b035d4f. u198: the 0.83.0 What's new entry pushed 0.80.0 (and its 'Open Backup and restore' link) out of the last 3 updates; the optional link tap found nothing, but the flow still pressed Back, so its two la... | 1 | 270.4 |
| TF-081 | 2026-12-12 | journeys: Run the cross-role journeys: J4 step 1 FAILED (admin: adds Kiran Desk with a mobile, sells Monthly) | The app's words changed on purpose; the test still looked for the old words | 0.84 journeys on e269faf83: XJ4a waited 180 s for 'Full name' in Add member, but R-978/R-995 made Add member (and Sell) step by step: it opens on step 1 of 5, 'What is their mobile number?'. The mocked suite's helpers were moved to the steps; the live journ... | 1 | 44.8 |
| TF-082 | 2026-12-12 | checks (launch): Every picture is there; Apple basics and gallery save passed (R-716): missing ios-22-photo... | The test did not wait long enough for the screen | 0.84 iPhone run on e269faf83, ios-save-to-gallery: the iPhone photo picker still showed 'Loading...' (ios-20-photo-picker) when the flow's optional tap on 'Photo, <date>' ran, so it found nothing; the fallback tap at (17%,30%) landed on iOS's 'Private Acces... | 1 | 121.8 |
| TF-084 | 2026-12-12 | device-qa default whole run on e269faf83: U198 (uatf198) 'Edit profile' is visible is false; U1014 (uatr101... | The app's words changed on purpose; the test still looked for the old words | Four wrong tests. U198 (old words): same fault as TF-071, back again: its fix 3513f10ef (u198 Back only after the What's new link opened, plus the W3 Rest timer sheet fix) was committed only on the release-0.83.0 branch and never reached main; app.json 0.83... | 1 | 253.0 |
| TF-087 | 2026-12-13 | device-qa partial owner (R-1042 branch 0ad65eafb): U957 (uatr957) '^Target .*Total of all sets: Previous 90... | The test used a fixed date, and broke when that date passed | qa-r951.csv put the R951 Pull Day on a fixed 1 Nov 2026; on 13 Dec it turned 42 days old and the app's 6-week break rule (R-576, in 0.83) set a lighter start, so the target box the test reads was not drawn. App right. The part now dates the file from the ph... | 1 | 177.2 |
| TF-088 | 2026-12-13 | device-qa partial owner (R-1042 branch 0ad65eafb): U1014 (uatr1014o) '^No internet\..*' not visible in 90 s... | The test did not wait long enough for the screen | U1014: the Gym card re-reads on a come-back at most once a minute (membershipRecheck.ts, R-966); the offline stage came back 40 s after the second declined stage's come-back, so no read ran and the kept 'No internet. As of ...' line never showed (a pull in ... | 1 | 203.3 |
| TF-094 | 2026-12-13 | journeys: Run the cross-role journeys: J4 step 1 FAILED (admin: adds Kiran Desk with a mobile, sells Monthly) | The app's words changed on purpose; the test still looked for the old words | Same as TF-081: the journeys run on 01026c1a7 still had the one-page Add member steps; the step-by-step Add member fix (R-1041, landed on main as ca3cb77fb..f96c46bc5) was not in that commit. Not an app fault. | 1 | 42.3 |
| TF-095 | 2026-12-13 | device-qa default whole run on 01026c1a7: 2-gym-backup scan (CAUGHT ERROR BR: '[ForgeErr] muscle tip could ... | The test used a fixed date, and broke when that date passed | Run on 01026c1a7, before the R-1043 test fixes. U957/U951: the fixed 1 Nov fixture date aged into the 6-week break rule (TF-087); U1014: the come-back re-read waits a minute (TF-088). Both fixed in c46471c0d (R-1043), now on main. Also the backup-restore pa... | 1 | 225.7 |
| TF-096 | 2026-12-13 | device-qa owner whole run on 01026c1a7: U957, U439 b, U1014 (uatr1014o) failed twice; U750 (uatr750b, uatr7... | The test used a fixed date, and broke when that date passed | Run on 01026c1a7, before the R-1043 owner-phone fixes: U957 and U1014 as TF-087/TF-088, U439 b as TF-088 (tap on a 14 px strip). U750 big text and life-b: the flow's wanted text was not on screen while the card showed 'You reached 8 reps on every set, so y.... | 1 | 278.9 |
| TF-097 | 2026-12-13 | check: Panel Worker tests | The test used a fixed date, and broke when that date passed | payBudget.test.mjs R4-13: its fixed date 14 Nov 2026 + a 30-day token reached the 1-day refresh margin on the real clock on 13 Dec 06:00Z, because pay.js runningOut() read Date.now() instead of the run's time. Live behaviour unchanged (the run time is secon... | 4 | 203.1 |
| TF-101 | 2026-12-15 | parts U942 (uat-rel-r1054-restore-dark) and U782B (uat-rel-r782-d-join) (owner phone) | The test tapped something off screen without scrolling to it | At 360 dp / font 1.3 two flows tapped a box or button that sat out of view: the restore screen's Other ways to start (below the fold) and the Quiet join screen's Last name (under the open keyboard). Both restore flows now scroll first (b1081f501); the join ... | 1 | 46.5 |
| TF-114 | 2026-12-16 | phone: join results (U782B), owner phone | The 18+ box was under the screen on the bigger text, and the test ticked it only when it was on screen. Fixed: the test looks down first. | 49598722548 | about 140 |
| TF-116 | 2026-12-16 | iPhone trial ios-r950-not-on-list, big iPhone | The test did not wait long enough for the screen (flow-timing) | Cause found 18 Dec 2026 from the run's phone logs: the test opened a test link, then the gym link (forgeai://j/13CF39). iOS delivered the first link 15 s after its "Open" tap and asked "Open in MettleUp?" for the gym link 17.6 s after the test opened it. The test had stopped looking for that question after about 11 s, so nobody tapped "Open" and the gym link never reached the app; the app showed the welcome screen the first link leaves. Labelled a suspected app bug (F396) and held iPhone TestFlight 0.85.0. Fix planned: change gym-links-open-the-app (R-1085), one shared step that waits up to 45 s for the question, and a lint for every iPhone flow. | 49709860963 | about 71 |
| TF-123 | 2026-12-17 | check: Unit tests (mobile), previewApp.test.ts (e) | The test expected a line the file never has | F408: the new test wanted an Android sign-in client (type 1) with the preview key's SHA-1 inside google-services.json. Firebase's file lists only the web client for both apps, the real one too, so the test was wrong, not the app. Fixed: the test pins the preview app's own Firebase id. Cause family: a test written from the plan, never checked against the real file first. | 1 | 46 |
| TF-132 | 2026-12-17 | check: mobile unit tests (R-1081 1a build branch) | A negative test looked for any 10 digits; the saved value's 13-digit time matched | pendingGymDoor.test.ts: the number was never saved; the test now looks for the number itself and a 'number' key. | 50098919863 | about 35 |
| TF-133 | 2026-12-17 | check: R-895 'flows and journeys that check what you changed' (R-1081 1a build branch) | A new test quoted the removed link's whole line in its header comment | noReturningLink.test.ts proved the link is gone, but the R-895 check reads any quoted 12+ character string as a pin of the old line. The header no longer quotes it. | 50102507455 | about 35 |
| TF-134 | 2026-12-17 | check: mobile unit tests (R-1081 1a build branch) | A test pinned the call name openWhatsApp( instead of the rule | r974OneCheckPerTap.test.ts: task 1.3 opens WhatsApp through openWa (notes the time, then calls openWhatsApp at once); the one-check-per-tap rule still held. The test now accepts either and pins openWa's body. | 50093251549 | about 35 |
| TF-139 | 2026-12-17 | phone: crash scan, server fallback line (INV, UATR630SHORT, UATGT, UATT74, UATR878D, UATF203; both phones) | test-flags-designed-app-line | The scan failed the app's designed "our server address ... failed (no answer)" line in parts that passed. Fixed in f4df10fa1efe: a passed part's exact fallback line is allowed, at most 2 events a test piece (canceled fetches listed, not counted). Runs 50012002281 (TF-136) and 49940420957 (TF-121) are counted under those rows. | 50036724269, 50036727912, 50056730557 | 751 |

## 15 Dec 2026 cases not yet in the fault log

| Date | Test | Cause | What happened |
|---|---|---|---|
| 2026-12-15 | Build check, R-861 privacy page "before" pictures (3 browser tests) | The test broke when time passed | The test fetched an old commit by its short name. Once main moved 200 commits on, the cloud copy no longer had it, and a short name cannot be fetched. Fixed: the full name (b5b264ed8). |
| 2026-12-15 | Build check, iPhone parity list | An automatic checker ran only sometimes | The gym invite join screen was missing from the iPhone list. The check had been skipped on earlier runs, so the gap showed only now. Fixed (b5b264ed8). |

## 16 Dec 2026 laptop case (no cloud run, so not in the fault log)

| Date | Test | Cause | What happened |
|---|---|---|---|
| 2026-12-16 | scripts/ci/test_system_map.py, the System map job's push step (a run with nothing new), on the laptop | The test's setup was not the same as the cloud machine | Git for Windows turns line ends into CRLF (core.autocrlf=true), so git status saw an unchanged map file as changed, and the test expected a push that the real job never makes. 1 red laptop run, about 10 minutes. Fixed in the test: every git call in it sets core.autocrlf=false, as on the Linux runner (OpenSpec change keep-system-map-current). |

## 18 Dec 2026 preview-branch cases (F438 part A, preview/pick-exercises-by-body-part; not runs that guard main, so not in the fault log)

| Date | Test | Cause | What happened |
|---|---|---|---|
| 2026-12-18 | check: Phone-test tap lint (R-874), CI run 50220775975 | A quick check that takes seconds on the laptop was first run in the cloud | The new flow uat-rel-f438a-pick.yaml tapped "Remove demo data" and "Start empty workout" by their words although both have a hidden test name. 1 red run, about 3 minutes. Fixed in the next R-1088 commit (taps by id). |
| 2026-12-18 | Android part UF438A (owner phone), run 50220827553 | The test did not wait long enough for the screen | After "See all chest exercises" the Chest list has 47 rows; the shared 15-second downward look never reached Triceps Pushdown at 360 dp and font 1.3, on both tries. 1 red run, about 61 minutes. Fixed: a 90-second centred scroll for that row. The same run also showed two real screen faults (the Shoulders label cut, the start button on two lines), fixed in the same commit. |
| 2026-12-18 | iPhone trial ios-r899-plus, flow f438a-pick, run 50220842660 | The test tapped something off screen without scrolling to it | sub-see saw the Triceps Pushdown row in the screen tree at y 909, under the screen edge, so it did not scroll; the tap did nothing. 1 red run, about 126 minutes (the whole Plus trial group). Fixed: a centred scroll before the tap. |
| 2026-12-18 | Android part UF438A (owner phone), run 50238638523 | The test tapped the wrong hidden test name | The tap-lint fix above swapped the words "Remove demo data" for "tracker-tab-bar-remove-demo-data", the Workout-tab bar's button. The Settings page link has the shared name "danger-link-button" and the lint does not see it (its words sit in a choice). Red on both tries, about 40 minutes. Fixed: tap "danger-link-button" index 0 (the first of the page's two links). Lint gap: it reads only the tab-bar button for those words. |
| 2026-12-18 | iPhone trial ios-r899-plus, flow f438a-pick, run 50238655996 | The test missed a step the app needs | The flow ticked set 1 with no weight or reps. The app rightly does not tick an empty set ("Add reps first"), so the first-set hint stayed. Red on both tries, about 113 minutes (the whole Plus trial group). Fixed: type 20 and 10 first, as the Android flow does. |
| 2026-12-18 | Android part UF438A (owner phone), run 50256013604 | The test did not wait long enough, and it looked the wrong way | Try 1: sub-type looks only down, and set 1 of the first card sat above the Lat Pulldown card. Try 2: after "See all chest exercises" the list is about 50 rows, and the 30-second upward scroll ran out mid-list. About 77 minutes. Fixed: a 90-second upward scroll, and an upward scroll to set 1 before typing. |
| 2026-12-18 | Android part UF438A (owner phone), run 50275887354 | The test expected words the app shows only in another state | Step (j2) waited for a card that reads "Up next: ...". On the test phone every workout is on the same day, so after the 2 routine workouts the app rightly reads "Done: New routine" (the routine was done that day). The failure picture shows the app right: the routine card on top, the slim row under it. The whole-flow read before this run checked that each word is in the code, not which words the state at that step shows. Red on both part tries, about 54 minutes. The GitHub robot (not this chat) started a second attempt of the run at 11:20 UTC on the same old flow. Fixed: every check of the card takes "Up next: ..." or "Done: ...", the 3 "not shown" checks too (R-1088 commit 1bece62b2, in the next batch push to the preview branch). |

**By cause (7 reds, about 474 minutes of run time, no app bug among them):** a scroll too short or the wrong way on a long list, 3 (50220827553, 50220842660, 50256013604); a tap by the wrong name, 2 (50220775975, 50238638523); a step the app needs was missing, 1 (50238655996); words the app shows only in another state, 1 (50275887354). Shared root: the new flows were not read against the app before their first cloud run, and each fix covered only the step that failed (gap type FIX-ONE-STEP-PER-RUN in D:/Brain/Dev-Framework/gap-register.md; the lasting fix is F406 change 12, new-flow-preflight).

## Cases with no cause found yet

| Row | Date | Test | What happened | Red runs | Minutes |
|---|---|---|---|---|---|
| TF-015 | 2026-12-05 | check: Admin journeys (phone, real forms) | J-G1: tapping the visible More link hung until the 90 s test limit; the next run passed with no change. Cause not found (trace artifact expired). | 1 | 38.1 |
| TF-042 | 2026-12-06 | check: Admin journeys (phone, real forms) | R448-3 (Verify with WhatsApp, phone): 21 s after coming back to the page, 'We have not got your message yet' never showed (8 s wait). The push changed only two phone source tests and the R-934 card, nothing in the admin panel; the same journeys passed on the r | 1 | 38.9 |
| TF-059 | 2026-12-09 | check: Admin journeys (phone, real forms) | R-893 pictures journey: tapping Confirm in Sell membership hung until the 6 min test limit. The push (efc123feb) changed only the shop's 'Still saving' line and the next run did not repeat it. Cause not found (trace not read). | 1 | 34.2 |
| TF-073 | 2026-12-11 | check: Admin journeys (phone, real forms) | On the R-978 proof branch (b7c66778f, land/r978-proof), e2e/selfjoin-uat.spec.mjs R-513 computer (a friend a member invited asks to join online): the tap on 'Save free days' found the button visible, enabled and stable, then the tap itself never returned and t | 1 | 35.0 |
| TF-083 | 2026-12-12 | checks (workout): Every picture is there: missing ios-11-set-1-rest .. ios-16-history; R-731 full workout at t | Nightly iPhone run on fa81c7386, a different job from TF-082 (its launch job passed). Three parts: (1) ios-full-workout, big iPhone normal text: set 1 was ticked (tree: 'set 1 complete', 525 kg lifted, 1 set) but neither In use nor the rest bar ('Skip rest') c | 1 | 131.4 |
| TF-091 | 2026-12-12 | check: Admin journeys (phone, real forms) | R448-3 (Verify with WhatsApp, phone, r448-uat.spec.mjs:326): 'We have not got your message yet' not visible within 8 s, 20 s after coming back to the page; 431 other admin journeys passed. Same test and same symptom as TF-042 (6 Dec). The push (5317b861b) chan | 1 | 43.8 |
| TF-092 | 2026-12-12 | check: Admin journeys (phone, real forms) | Same R448-3 timer flake as TF-091, on 6edb2a6ea (card-check change only) minutes later; 433 other admin journeys passed. | 1 | 44.0 |
| TF-098 | 2026-12-13 | checks (launch): missing picture ios-33-closed-rest-over; No [ForgeRest] line in the app log | iPhone rest-alert flow on 704a7ac7f: the closed-app rest-over picture and the [ForgeRest] log line did not come. The same flow passed this morning on 01026c1a7 (49062051243); since then only the version number and What's new text changed (no rest, notification | 1 | 130.7 |
| TF-102 | 2026-12-15 | part U637: uat-rel-r637-card-row 'Skip rest' still visible 10 s after the tap | Maestro tapped the Skip rest button (bounds right, UI changed) on a screen with the rest clock ticking, yet Skip rest stayed for 10 s; the same flow passed on the same workout code in whole run 49474732820 (bc5b5bf41). Suspected dropped tap; a re-run on the sa | 1 | 50.8 |
| TF-104 | 2026-12-15 | iPhone rest alert, app closed (ios-rest-alert-closed), backup Mac | The test tapped the right tick button for set 3, and the app did not tick it. No app cause found; the same empty top layer is in passing tests. Same family as TF-102 (a tap with no effect right after a rest). |
| TF-111 | 2026-12-15 | phone: finish workout chart (UAT5) and exercise card More button (U637), owner phone | UAT5 could not find the exercise chart below the screen; U637 found the card's More button above the screen on both tries. Both passed earlier today on the same app and tests. | 49580169406 (UAT5 also 49569558379) | about 45 |
| TF-113 | 2026-12-15 | phone: workout left open with the app closed (U731), default phone | The app paused the workout correctly, but the phone stayed on its PIN lock screen, so the test could not see the app. | 49579825759 | about 85 |
| TF-115 | 2026-12-16 | iPhone: App Store pictures trial (ios-store-shots) | The test never reached the open workout, so 4 store pictures are missing. The same button passes in the main iPhone workout test on the same app. | 49701724599 | about 40 |
| TF-122 | 2026-12-17 | check: release-check unit tests (CI on main) | A test read a live data file (the fix list) that a later commit filled with real data | The fix-list back-fill (89f52bfc3) put 2 real blocks in docs/qa/fix-me.json; the release-check tests read that file, so they all saw the blocks and failed. Fixed in e59200dc0: the tests read an empty copy. The same red hit land/r1067-archive (cut before the fix; run 50021039595, 94 min), which then sat 20 hours. | 50014044831, 50021039595 | about 140 |
| TF-119 | 2026-12-17 | iPhone: rest alert, notifications denied (ios-rest-alert-denied) | The test checked for the In use screen after 2 s; it opened later and covered Skip rest. Fixed: the check waits 5 s (iPhone and Android). | 49861271417 | about 45 |
| TF-120 | 2026-12-17 | iPhone: rest alert flows (ios-rest-alert, -open, -closed) | TF-119's 5 s wait sat in a step the rest loop calls every round, so each round took about 15 s and the 90 s rest ran out before the loop finished. Fixed: the shared step waits 2 s again; only the denied flow waits 5 s. | 49940427270 | about 30 (the launch job of attempt 2) |
| TF-121 | 2026-12-17 | phone: U637 'Skip rest' still shown after its tap (default phone, attempt 1) | The test's In use close step waited 5 s per round (this change's TF-119 step, fixed as TF-120). The U1014 red in the same run is a real app fault (TF-121 verdict APP_BUG), so it is not counted here. | 49940420957 | about 120 (3 jobs re-run, 05:42 to 07:46 UTC) |
| TF-140 | 2026-12-18 | ci.yml check: test_fix_me committed-list check (fix-me list) | The check still judged admin-panel entries with the phone map, so the first real panel entry made it red; the red hid inside a green step because the line joined two test commands with '&&'. Fixed: the check reads each kind by its own rule, and the CI line is split with a guard test. | 50251112730 | 0 runs (hidden red, no run lost); about 30 min to find |

**Before 5 Dec 2026:** red tests were not sorted by cause, so faulty tests from 15 Nov to 4 Dec cannot be listed one by one. The month history file estimates them.
