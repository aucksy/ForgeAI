# Design: the rest screen with heart rate and steps (F378)

Paths: `WEAR` = apps/mobile/android/wear/src/main/java/com/forgeai/wear, `WEARTEST` = the same under src/test, `SRC` = apps/mobile/src.
All sizes are px on the watch app's own 456 px canvas. Function names are from branch lab/watch-and-phone-agree (046a06d36, 23 Dec 2026).

## 1. How it works today

- `WEAR/LogScreens.kt` `RestScreen` draws the ring, `TopBar` (clock and heart rate, 22 px), the exercise name or the "Saved" chip, the countdown
  (78 px, 65 px for "10:00"), -15 and +15, "Previous", "Next: ...", and `PillButton(..., WatchCopy.SKIP, ..., "skipRest", actions.onSkipRest)`.
- The "Next: ..." line is missing in three cases: the next set has no numbers, no set is left, or the phone has not named the next set
  (`LogMath.nextKnown` is false). Skip works in all three.
- `actions.onSkipRest` (`WEAR/MainActivity.kt`) clears the rest on the watch and sends the "skip" message to the phone.
- The heart rate comes from the watch's own sensor (`WEAR/HeartRate.kt`). It is only shown, never saved or sent.
- The watch has no step count. Its library `androidx.health:health-services-client:1.1.0` can give one, and the app has that library already.
- The questions "Heart rate" (1 of 2) and "Rest alerts" (2 of 2) are drawn by `PermissionScreen` in `WEAR/WatchScreens.kt`, picked by `ScreenSelector`
  in `WEAR/WatchLayout.kt`. Each is asked one time (preferences `forgeai_watch_ui`, keys `askedHr`, `askedNotif`, `askedExact`).

## 2. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Skip goes only from `RestScreen`. The effort Skip and the Skip on the rest card in the notification list stay. | His words are about the rest screen. |
| D2 | A tap on the orange line calls `actions.onSkipRest`, the same action as Skip today. No new message to the phone. | One way to end a rest. An old phone app understands it. |
| D3 | The orange line shows in every bright rest (section 4). | Without Skip it is the only way out on this screen. |
| D4 | Steps = Health Services data type `STEPS_DAILY`: the watch's own count since midnight. Permission `android.permission.ACTIVITY_RECOGNITION` on every Wear OS version. | Google's page lists it so (read 23 Dec 2026). Live, needs no phone, no new library. |
| D5 | New class `WEAR/StepCount.kt`, built like `HeartRate.kt`: `passiveMonitoringClient.setPassiveListenerCallback` for `STEPS_DAILY`, then `flushAsync()` in `onRegistered`. `stop()` calls `clearPassiveListenerCallbackAsync()`. | A callback gets the data at once, not in batches. |
| D6 | It listens only while: the screen is up, steps are allowed, the watch can count, a workout is open with the logging screens, and the watch is not locked. A new rest calls `flush()` one more time. | Battery and privacy: nothing runs outside a workout. |
| D7 | The number lives in `MainActivity` state only, until the workout ends (also when the screen goes off and on in between). It is NOT in `WatchState.Snapshot`, NOT in preferences, NOT in a log, NOT in any item or message to the phone. | A new step count is not activity: a field in the snapshot would move the 12-minute wait before the screen is let go (`SelfDim.workoutChanged`). Nothing to back up, nothing to send. |
| D8 | The number hides when it is 0 or less, or from another calendar day on the watch. No age limit. | A member who sits still has a number that is old and still right. |
| D9 | The question about steps is asked one time: `ScreenSelector` shows `PERMISSION_STEPS` only when no workout is open. "Allow" opens the system question; any answer, "Not now", and a permission that is already on when the app starts all store `askedSteps`. It shows only after MettleUp was in front for 3 seconds with no workout (15 seconds after a start by the `mettleup-watch` link, because the workout data can come later than the start). For 500 ms after it goes away the screen takes no tap: "Not now" lies where the Done button is. The old key `asked` does not count for it. | "Ask one time, at a calm moment, never in the middle of a set" (main manager, 23 Dec 2026). |
| D10 | The question shows only when the watch says that it can count steps (`getCapabilitiesAsync`, `STEPS_DAILY in supportedDataTypesPassiveMonitoring`). No answer or an error = no question, and it tries again at the next start of the app. | Never ask for something that the watch cannot give. |
| D11 | Which side a number has is decided by what this watch can show at all, not by the reading of the moment: `heartCan` = heart rate allowed and the status is not `NO_SENSOR`; `stepsCan` = steps allowed and the watch has not said that it cannot count (no answer yet = can, and the listener tries anyway, as `HeartRate.kt` does). | Nothing jumps when a reading comes or goes. |
| D12 | The privacy words change first (panel deploy), then the app release. | A notice must be true on the day the app does it. |

## 3. The look

His pick (23 Dec 2026, 19:15 IST): the top part of B, the lower part of A. Real pictures: cloud run 51339177796 on `lab/f378-design`. The numbers here are
the exact numbers of those pictures (commit 920a48192). `restLook`, the `steps` field in `Snapshot`, and reading steps from preferences are lab helpers:
they never go to main.

| Part | Exact value |
|---|---|
| Clock (from B) | `Centered(px, 44f)`, 34 px, SemiBold, colour 0xFFD0D0D0 (dim: `ink.grey`), spacing 0, line height 1.15, tabular, tag "clock" |
| Exercise name (from B, the same as today) | `Centered(px, 82f + REST_SHIFT)`, 22 px, no change |
| Box of the heart rate / of the steps (from A) | middle 152 / 300, 150 wide, top 304, 76 high, content at the top, centred |
| Number | 36 px (words 22 px, may shrink to 18), Bold (dim: Medium), spacing -0.02, line height 1.1, tabular, in a row 42 high |
| Under the number | the mark 18 px, 5 px space, then "bpm" or "steps", 20 px Medium, `ink.grey`, line height 1.2 |
| Marks | heart: `HEART_FILL`; footprints: `STEPS_FILL` of commit 920a48192 |
| Colours of the heart rate | bright `HeartInk.mark(...)`, dim `DimHeart.markInk(...)` and `DimHeart.numberInk(...)`, as in commit 920a48192 |
| One alone (D11) | middle 228 |
| Press | no grey box: `clickable` with `indication = null`; while a finger is down the line is white (`ink.ink`) |
| When it works | from 1 second after the line first shows in this rest: a second tap on the effort numbers (y 216 to 280) must not end the rest |
| Dim screen | "Next: ..." shows as today, with no arrow; "End rest" does not show, because a tap there only wakes the watch |
| The arrow | " ›" at the end of the orange line, bright only, part of the same text |
| Tap area "endRest" | x 68, y 238, 320 wide, 66 high: it starts 1 px under -15 / +15 (they end at 237) and ends where the number boxes start |

Rules for the builder:
- The numbers in this table are the ones of commit 920a48192, read with `git show 920a48192:<file>`. The file that lies in the folder `wt-watch-f378-design` has later, unsaved
  tries (45 px, 148 / 304). He never saw them. Do not use them.
- **The gap under the clock is his point.** The empty space between the bottom of the clock's digits and the top of the exercise name must be the same as in
  picture `large-F378-B-1-heart-and-steps-round.png` (1 px more or less). If something does not fit, make the numbers at the bottom smaller. Never make
  this gap smaller.
- The dim screen has the same mix at the same places.
- The exercise name, countdown, -15, +15 and "Previous" keep their size and place.
- The tap area does not grow by itself: Compose makes every small tap area larger by default, and then it would lie over the countdown. Draw that box
  inside `CompositionLocalProvider(LocalViewConfiguration provides <the current one with minimumTouchTargetSize = DpSize.Zero>)`.
- The two number boxes take a tap and do nothing with it (`pointerInput` with `detectTapGestures {}`), so a tap there can never end the rest.

**Screen reader (24 Dec 2026, row 16 of verify.md).** The tap area covers the whole line, and a screen reader skips what is covered. So while the area is there it says
both in one description: "Next: set 3 of 4, 62.5 kg × 8. End the rest and open the next set" (`WatchCopy.restLineSpoken`), and the line under it has no words of its own.
When the line is "End rest", the area says only "End the rest and open the next set". In the first second and on the dim screen there is no area, and the line speaks.

The arrow and the question screen are not in the pictures that he saw. The first pictures of the build show both to him.

## 4. Pure rules, with their tests

### The orange line
New in `WEAR/WatchLayout.kt`, `WatchCopy.restLine(card: SetCard, warm: Boolean, nextKnown: Boolean, waitedMs: Long): String?` and
`const val END_REST = "End rest"`, `const val END_REST_SPOKEN = "End the rest and open the next set"`. `waitedMs` = `now - ui.sentAt`.

| Case | Line |
|---|---|
| Next set known, with numbers | `restNext(card, warm)`, as today: "Next: set 3 of 4, 62.5 kg × 8" |
| Next set known, no numbers, warm-up | "Next: warm-up" |
| Next set known, no numbers, the last one of the exercise | "Next: final set" |
| Next set known, no numbers | "Next: set 1 of 3" |
| Next set known, no numbers and no "Set x of y" in the phone's words | "End rest" |
| No next set ("All sets done. Tap Finish on your phone.") | "End rest" |
| The phone has not named the next set, less than 3 seconds | null: no line, no tap area (as today) |
| The phone has not named the next set, 3 seconds or more | "End rest" |

The warm row, then the final row, win over "set x of y". The screen adds " ›" when bright. After the final set (picture review, 24 Dec 2026, 00:52): the place of the exercise name says "All sets done" and one line
"Tap Finish on your phone" (tag "status") stands where "Previous" stands; "End rest" keeps its normal place. The phone's other words without a set ("Add an exercise on your phone.") stand 8 px
higher (`Centered(px, 212f + REST_SHIFT)`, line height 1.15; in this case both lines keep the size of text size 1.0) and "End rest" stands at `260f + REST_SHIFT`; in all other cases the line stands where "Next" stands today.

### The steps
New file `WEAR/DaySteps.kt`:
- `data class DaySteps(val steps: Long, val at: Long)`: `at` = when the watch counted it (ms).
- `object StepsRule { fun shown(s: DaySteps?, now: Long, zone: java.util.TimeZone): Long? }`: the number, or null by D8. Same day = same year and day of year in
  `zone` for `minOf(s.at, now)` and `now`.
- `fun newest(points: List<DaySteps>): DaySteps?`: the one with the highest `at`; null for an empty list.
- `fun listen(onScreen: Boolean, allowed: Boolean, can: Boolean, snap: WatchState.Snapshot): Boolean` = all of D6.
- Added on 24 Dec 2026, so that tests can run them (moved out of MainActivity, no change in behaviour): `fun askAfter(calm, allowed, can, asked, sinceLink): Long?` = the wait before the question, null = no question; `fun keeps(snap): Boolean` = the number stays while a workout is open and not locked; `fun kept(s, keep): DaySteps?` = the number, or null when it is forgotten.

| Input | Answer |
|---|---|
| 6420, counted 3 hours ago, same day | 6420 |
| 9000, counted 23:50, now 00:05 | null |
| 0 | null |
| nothing yet | null |
| counted 2 seconds "after" now (two clocks) | the number |
| listen: workout open, logging screens, allowed, can, on screen | true |
| listen: one of the five is not so, or the watch is locked | false |

### The place
`LogLayout.vitalPlaces(heartCan: Boolean, stepsCan: Boolean): Pair<Float?, Float?>`: both -> (152, 300); heart alone -> (228, null); steps alone -> (null, 228); none -> (null, null).

### The question
`ScreenSelector.select(..., askSteps: Boolean = false)` in both forms. The new line `!workoutOpen && askSteps -> WatchScreenKind.PERMISSION_STEPS` stands directly after
the `WHATS_NEW` line and before "phone not connected". So the order at a calm moment is: lock, heart rate, alerts, "Workout saved", "New on your watch", steps.

## 5. Who sees what, other side

The two tables in proposal.md are the source. Source of truth for each fact:

| Fact | Source of truth | Copies | Refresh |
|---|---|---|---|
| Heart rate | The watch's sensor | None | Live |
| Steps of the day | The watch's own count (Health Services) | Memory of the open watch screen | Each new count, and at each new rest; gone when the screen closes |
| Steps allowed | The watch's system settings | None | Read at each start of the screen |
| Rest | The phone; the watch keeps a copy | `/forge/rest` | As today |

## 6. Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| RestScreen | The countdown with -15 and +15 | still works: countdown, -15 and +15 | WatchLogRenderTest pictures, all watch sizes; RestTapTest (task 1.7) |
| RestScreen | The exercise name and the "Saved" chip | still works: the exercise name and the "Saved" chip | WatchLogRenderTest pictures |
| TopBar | Effort screen | still works: effort screen | WatchLogRenderTest: the effort pictures do not change by one pixel; "skipEffort" is still there |
| TopBar | Next set screen; not saved screen | still works: next set and not saved screens | WatchLogRenderTest: their pictures do not change by one pixel |
| onSkipRest | Rest card in the watch's notification list (it has its own Skip) | still works: rest card in the notification list | RestOnTimeTest (runs again) |
| onSkipRest | The phone's rest timer and rest card | still works: the phone's rest ends with the watch | restDone.test.ts (runs again); cloud watch check of task 3.3 (the "skip" line in the log) |
| WatchState.rest | "Rest is over" screen and its one buzz | still works: Rest is over | RestOnTimeTest, WatchLinkTest, WatchLogRenderTest |
| RestTimerScreen | The older rest screen (phone apps from before 3 Nov 2026) | still works: the older rest screen | WatchScreensRenderTest |
| ScreenSelector | Heart rate and alerts questions, "New on your watch", "Workout saved", lock screen | still works: the first questions and the lock screen | WatchLayoutTest (runs again, with the new cases of task 1.4); WatchLockTest |
| PermissionScreen | The two questions of today | still works: the first questions and the lock screen | WatchScreensRenderTest: no picture of them changes |
| watch_dim_aod_off_uat.sh | The check "a tap on the dim screen only wakes it" taps the old place of Skip | still works: a tap on the dim screen | the check itself, with the new place (task 3.2) |
| WorkoutService | The open workout service needs heart rate allowed | still works: the open workout stays on screen | watch_keep_screen_uat.sh (runs again) |
| Phone page "Steps today" (F-phone-1227) | none: no code change; its words "Your steps stay on this phone" stay true | none: nothing to run | none |
| Privacy notice EN and HI, data list | Website and app legal pages | "The words are true" | legalPages.test.ts, dataFlows.test.ts; live read of task 3.8 |
| Google Play forms (two forms of the store page) | none: papers, no journey in an app | none: the scenario "The store forms are true" holds it | live read of task 2.6 |
| Play Store watch pictures | none: the pictures of the store page, task 3.4 | none: nothing to run | none |
| Apple Watch app (F318) | none: it has its own plan and copies this look | none: nothing to run | none |

## 7. Android and iPhone

Android only. There is no Apple Watch app yet. The parity row `watch-app` gets: "the rest screen of F378: large clock, heart rate left, the steps of the day
right, a tap on the orange line ends the rest; steps from the watch itself, asked one time".

## 8. Order and going back

1. `watch-and-phone-agree` is on main. 2. `watch-first-sets` is on main. 3. This change on main. 4. The privacy words live (his yes for the panel deploy).
5. The release he picks. Going back: the watch app before this change works with every phone app, so it can be put back alone.
`watch-first-sets` touches `RestScreen` and the once-a-second rest loop. This change starts from its finished watch part and keeps both parts; it lands after it.

## 8b. Only a real watch, a deploy or the store can show this

Moved out of the scenarios on 24 Dec 2026, word for word:
- "Tap on the next line": "the rest ends on the phone in 2 seconds or less". Check: a real watch with its phone beside it, one set logged; tap the bottom line and count on the phone. Tests prove both halves (RestCardActionsTest, RestSkipTest); the way through the air between them is not tested.
- "still works: rest card in the notification list" and "still works: the phone's rest ends with the watch" stay whole. The same check on the real pair: open the rest card in the watch's notification list, tap Skip, and the rest ends on both with no bell.
- "The words are true": "a member reads the privacy notice in English or Hindi", on the live page. Check after the panel deploy (task 3.8): open the live privacy page in both languages and look in section 4C for the sentence about steps.
- "The store forms are true": "the release with this change goes to Google Play" and "the "Health apps" and "Data safety" forms fit the new permission, with the date of the check written down". Check at the upload: open both forms in Play Console, see that "Health apps" names ACTIVITY_RECOGNITION, and write the date in the paper.

## 9. Not known

- If a person finds the tap on the orange line without help. The pictures cannot show it. "What's new" says it in one line, and he tries it in the test build.
- Whether each watch gives the number at once after `flushAsync()`, or only at the next step. Until it comes, the right side is empty.
- How much battery it needs. Not measured: no cloud watch has a real battery. Task 3.7 has the check for his own watch.

Sources, read on 23 Dec 2026: developer.android.com, Health Services pages "Monitor health and fitness data in the background", "Permissions and data types",
"Simulated data", and the reference of `PassiveMonitoringClient` and `DataType`.
