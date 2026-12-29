# Verify: crashes-that-we-miss

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:46 IST, built nothing

Unit = cloud check run 52273798018, job mobile (green): crashOutbox 32, crashStart 14, crashReport 25, crashNative 45, eraseLeftBehind 6 tests. Kotlin = run 52178994975, job build, task :forge-crash:testDebugUnitTest (commit 0278b7edd; forge-crash and src/lib/crash*.ts are the same there as in b531552d5). Round = Android run 52311252438; pictures in verify-088/pics-E.

**Read this first:** the planned-crash test (tasks 7.1 to 7.4: page qa-crash, part u1139, iPhone flow) was never built. So no run ever crashed the real app and saw its report. All phone-part proof is unit tests on made-up crash data.

| Scenario | Grade | Proof |
|---|---|---|
| still works: a screen crash is reported once | PARTLY | Unit crashReport "a screen that crashed (the boundary log line) is sent" and "each kind once". The card with "Try again" was not seen in a picture |
| still works: spoken feedback tells its failure | OPEN | No test found that reads its failure note |
| still works: caught errors stay off | PASS | Unit crashReport "a screen that crashed...": another logged error sends nothing (1 send of 2 log lines) |
| a crash with no internet | PASS | Unit crashOutbox "a crash with no internet: it goes out once at the next start..." (version 0.86.0 kept) |
| still no internet at the next start | PASS | Unit crashOutbox, same name: 3 starts, the report stays |
| the app is closed before the send ends | PASS | Unit crashOutbox, same name |
| the server is busy or down | PASS | Unit crashOutbox "the server is busy"; crashReport table 429, 500, no answer = keep |
| the server refuses for good | PASS | Unit crashOutbox, same name; crashReport table 400 and 413 = refused |
| another refusal | PASS | Unit crashReport table: 403, 408, 404 = keep |
| two different crashes with the same words | PASS | Unit crashOutbox "the same words with another place or another version: two reports" |
| a report is never sent twice at the same time | PASS | Unit crashOutbox "one shared state: at most 5" and "a key in flight is skipped" |
| limits on the phone | PASS | Unit crashOutbox "more than 10 kinds" and "older than 30 days" |
| the clock was ahead at the crash | PASS | Unit crashOutbox "the clock was a year ahead at the crash and is right again" |
| a broken or full phone file | PASS | Unit crashOutbox, group "a broken or full phone file"; crashStart "the real file of the phone" |
| a Java crash on Android | PARTLY | Kotlin JavaCrashTest (class, place, old handler runs); unit crashNative "a Java crash". No real crash on a phone |
| a deep crash on Android | PARTLY | Kotlin TombstoneTest, ExitReadTest; unit crashNative. No real crash on a phone |
| a freeze on Android | PARTLY | Kotlin ExitReadTest "a_freeze_carries_the_places_of_the_main_thread"; unit crashNative. No real freeze with "Close app" |
| a crash on iPhone | PARTLY | Unit crashNative: signal, 3 forms of the freeze code. Delivery by Apple never seen |
| Apple hands over a report while the app reads the last one | PASS | Unit crashStart "during a read: one more read afterwards": both go out |
| an older Android | OPEN | Only the version check in the code; no test on Android 10 |
| a screen-code error is not told twice | PASS | Kotlin JavaCrashTest "a_screen_code_error_is_skipped..."; unit crashNative (Android and iPhone) |
| the update came between crash and report | PASS | Kotlin ExitReadTest "the_version_comes_from_the_exit..."; unit crashOutbox keeps 0.86.0 |
| first start with this version | PASS | Kotlin ExitReadTest "no_stamp_tells_no_exit_of_an_older_version_and_sets_it" |
| the first start with this version crashes | PASS | Kotlin ExitReadTest "no_stamp_tells_the_crash_that_ended_the_first_start...once" |
| the member closes the app | PASS | Kotlin ExitReadTest "each_reason_from_0_to_18": only 3, 5, 6, 7 and 17 are told |
| the phone frees memory in the background | PASS | Kotlin ExitReadTest "memory_full_in_the_background_is_normal" |
| the app crashes at every start | PASS | Unit crashStart "what waits already goes out first" and "read twice with no internet is one report" |
| a trace that cannot be read | PASS | Kotlin ExitReadTest "a_trace_that_cannot_be_read...", "the_stamp_is_written_before_a_trace_is_opened"; TombstoneTest 3 MB and cut bytes |
| still works: gym colours at the first screen | PASS | Round, br-07-workout-after-relaunch (gym yellow after a new start); unit crashStart "the reporter and its start come first, then the theme" |
| still works: background notices and help replies | PARTLY | Unit crashStart: the background jobs stay in the start file. No wake without a screen was opened by me |
| still works: rest timer, widgets and watch link start | PARTLY | Round, rel-look-dark-08-rest-timer, 132-home-screen-widget, uk-02-started-by-the-widget. Watch link not seen |
| still works: app update over the old version, size | OPEN | iPhone run 52253647820 installs over 0.87.0 and is green, but its pictures show joins, not kept workouts. No Android update, no size measured |
| an error text with a name in it | PASS | Kotlin JavaCrashTest "...but_no_message", TombstoneTest "nothing_else_of_the_file_comes_out"; unit crashNative "Rahul" cases |
| a path is short | PASS | Unit crashReport "a long path is cut to the name of the script" |
| no account, signed out, no gym | PASS | Unit crashReport "the body has only the error, the version, where, and fatal": no field for an account or a gym |
| still works: erase removes waiting reports | PASS | Unit eraseLeftBehind "the waiting crash reports are removed" (5 files) |
| still works: backup files stay | PASS | Unit crashOutbox "only its own file is written" |
| the notice says it | not mine | Live page. The text is in docs/legal/privacy.body.html |
| still works: legal pages and data list agree | not mine | Panel test |
| a repaired crash comes back | not mine | Server watch |
| the same crash in the next version, places that move | not mine | Server watch |
| a newer version crashes while the alert is open | not mine | Server watch |
| an old version still crashes after the repair | not mine | Server watch |
| a crash spreads | not mine | Server watch |
| the check cannot run | not mine | Server watch |
| HQ tells the kinds apart | not mine | HQ |
| still works: admin panel crashes get an alert | not mine | Server watch |
| still works: outage alerts | not mine | Server watch |
| a store build gets the link | OPEN | The page does not exist and nothing in the app calls the test crash, so an unknown link goes to the Workout tab (read in the code). No run |
| a planned crash in a phone test | OPEN | Part u1139 does not exist |
| a real crash on a test phone | OPEN | The stand-in "crashTest" is in no workflow, so a crash on a test phone would go to the live list |
| still works: a real crash turns a test red | OPEN | The crash scan ran and was clean (scan.txt of the round); no run shown that goes red |

## Screen finds
| Screen | What | Picture | Bad |
|---|---|---|---|
| none | This change has no screen of its own; the neighbours I opened look right | br-07, 132, uk-02, rel-look-dark-08 | - |
