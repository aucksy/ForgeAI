# Critic review of watch-heart-rate-is-now (goldfish-critic, 24 Dec 2026, 17:07)
WEAR = `D:/Apps/ForgeAI/wt-watch-asks/apps/mobile/android/wear/src/main/java/com/forgeai/wear/`. The critic had no web, so points marked "memory" are not proven.

**Verdict: repair the plan first.** S2 and the off-wrist line are worth it. S1 only with the guard. S3 is not a shown fault: drop it.

| # | P | Find | What the plan must do |
|---|---|---|---|
| C1 | P1 | S1 can take the heart rate off a working watch: a watch that marks every number bad would show "Reading…" for the whole workout, where today it shows a number. Task 3.5 (the only real-watch guard) comes after the merge and has no lifted set. No mark or an unknown mark is safe. | `HeartRate` gets `private var goodMark = false`, true after a LOW, MEDIUM or HIGH. A bad mark counts as 0 only when `goodMark` is true. New test: only UNRELIABLE from the start keeps the number. Reword H1, H2, T1. Move 3.5 before 3.3, with one real set in it. Say the limit that stays: a strap that is loose from the start works as today. |
| C2 | P2 | Google names and Google's rule are from memory. In the code already: `DataPointContainer`, `DataType.HEART_RATE_BPM`, `DataTypeAvailability` (AVAILABLE, ACQUIRING, UNAVAILABLE_DEVICE_OFF_BODY), `MeasureCallback`, `unregisterMeasureCallbackAsync`. | Look up for version 1.1.0: `HeartRateAccuracy`, its `SensorStatus` names and constructor; `.accuracy` on the data point; `MeasureCallback.onRegistered`; `DataPoints.heartRate`, `SampleDataPoint(...)`, `DataPointContainer(list)`. The "throw it away" rule is, from memory, on Android's `Sensor.TYPE_HEART_RATE` page. Then delete the "If … does not take the mark" choice: a builder must not decide. |
| C3 | P2 | S2 leaves a second way to the bare dash: `HeartRate.kt:44` sends "unknown" to UNAVAILABLE, which draws "—" (nothing when dim). After S1, bad numbers no longer lift that state (`SelfDim.kt:211-212`). | Map `DataTypeAvailability.UNKNOWN` to WAITING (look up the name), with one test. |
| C4 | P2 | S3 is not a shown fault: the missing line is real, the harm is not. T6 checks source text only, and K-heart-stop never runs on the old code. | Drop S3, the "at once" of H7, the stop log, T6 and K-heart-stop. |
| C5 | P2 | K-heart-now can fail with no app fault: "no number in 25 s" is a FAIL, but K-rest-mix calls the same case INFO (`watch_feel.sh:766`), and line 553 says a slow watch never fails. | Log the mark word when it changes, never the number. FAIL only when a bad mark was logged and no number showed; else INFO. |
| C6 | P3 | C-80 has a small hole: a late number that comes while the watch is off the wrist is still stored (`MainActivity.kt:301-308`) and can come back in grey for up to 10 seconds, against H5. | In `onHeartStatus`, before line 985, call `forgetHeart()` when the old `hrStatus` is OFF_WRIST. With a test. |
| C7 | P3 | A good number can be lost in a batch: only the last reading is checked (`HeartRate.kt:51`), so good-then-bad drops the good one. | Use the newest reading that is not marked bad; 0 only when all are bad. |

Other states, no gap found: no permission, permission taken away, the watch's own dim screen, phone away, older phone app.

## Answers (24 Dec 2026, repair of the plan; code at 234bb92d2)
| # | Taken? | Where, and why |
|---|---|---|
| C1 | Yes, except one point | Guard `goodMark` in the small class `HeartMarks`, so that a test can reach it (design 3); T3; H1, H2, H4, H7; the limit is in the owner summary; the check has one real set (task 3.3). **Not taken: the look on his wrist before the merge.** The watch app of wear-build is signed with the debug key and "pairs only with a debug-signed phone app" (`.github/workflows/wear-build.yml:10`), so on his watch it cannot work with his real phone app. The line is written before the merge; the look comes with the first test build, before more people get it |
| C2 | Yes | design 2: signatures, addresses, Google's words. `DataPoints` has no page (404), so the tests use `SampleDataPoint(...)`, the only form. `onRegistered` is not needed any more. The rule is on the page of `Sensor.TYPE_HEART_RATE`, as the critic remembered |
| C3 | Yes | `heartStatus` in design 3, commit 2; T7; H10; task 2.2 |
| C4 | Yes | S3, "at once", the stop log, the old T6, K-heart-stop and the old tasks 1.4 and 2.3 are gone; one line in "Out of scope"; "still works: leaving MettleUp" holds today's behaviour |
| C5 | Yes, a little stricter | T10. The word is logged when it changes, only for a number above 0. FAIL needs only bad marks, no good one, and "Reading…" two looks in a row: with a good mark before, "Reading…" can be right, and would be a false red |
| C6 | Yes | `SelfDim.forgetsHeart`, called first in `onHeartStatus`; T9; H5; task 2.4 |
| C7 | Yes, in another form | T5, H11. The critic's form (use the newest good reading) would show 138 in white while the newest reading is bad, against the requirement. All readings go on in their order, so 138 is kept in grey by the hold that exists (`WatchLayout.kt:575-576`) |

