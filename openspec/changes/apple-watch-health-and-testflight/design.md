# Design: Apple Watch, heart rate, steps, buzz and the test versions (R-1168)

`LINK` = apps/mobile/modules/forge-rest/ios/Link/Sources/WatchLink (Foundation only, tested on Linux), `WATCH` = apps/mobile/targets/watch, `SCREENS` = WATCH/Screens, `PICS` = apps/mobile/targets/watch-pictures, `PHONE` = apps/mobile/modules/forge-rest/ios, `JS` = apps/mobile/src/tracker/services/appleWatch, `WEAR` = the Android watch, apps/mobile/android/wear/src/main/java/com/forgeai/wear. Marks: [SRC n] an Apple page read on 24 or 25 Dec 2026, list at the end; [CODE] a line of our code read on 25 Dec 2026; [NOT KNOWN] nobody has proven it, a real watch or the probe shows it; [NOT CHECKED] no page opened; [CHOICE] my decision. Our code is named by file and function, because another chat edits `EffortPage.swift`, `LogRules.swift` and `WatchPages.swift` now and line numbers move.

## 1. What must be proven first
Two small rounds on the probe branch of R-1165, with its paired simulators: H4 and H5 before test version 2 (task 2.1), H2 and H3 before section 7 (task 9.1). Each answer has a way to go on.

| # | Question | Today | If yes | If no |
|---|---|---|---|---|
| H2 | Does `startWatchApp` open the watch app when the iPhone was never asked for Apple Health? | The page does not say [SRC 2] | Section 7 as written | Section 7 leaves this change: no switch and no call on iPhone, he opens MettleUp on the watch by hand. An own card with a question on the iPhone goes to the owner (the switch would start as off, and that is his decision) |
| H3 | Is one yes on the watch also a yes for the iPhone app? | [NOT KNOWN]; people on Apple's forum report two separate ones | Written on that own card: no second question | Written on that own card: two questions |
| H4 | Does the simulator give heart rate and steps in a session after an Allow that a UI test taps? | [NOT KNOWN] | Task 5.5: the real Apple parts run in the cloud | A sample source (`-healthSample`) proves our part; the rest waits for the real watch, and `verify.md` says so |
| H5 | Does Apple's page open on the watch when only the watch app has the Apple Health right, and the iPhone app none? | [NOT KNOWN] | Version 2 has no Health code and no Health right in the iPhone app | In version 2 `withAppleWatch.js` gives the iPhone app the right and the two sentences of section 12 too, still without code |

Whatever a simulator does without a permission: **no session ever starts before he answered Apple's page** [CHOICE]. So a question that he left never stops another workout app, and nothing is saved without his yes.

## 2. The session: MettleUp stays on the watch
**The one rule for Apple Health: it gets a workout only after the phone said "saved" for that workout id, with the phone's own times, and one id gives one entry.** The watch never guesses how a workout ended.

1. New `WATCH/Health/WorkoutRun.swift`: protocol `WorkoutRunning` (start, pause, resume, end, `write`, `isRunning`, `onHeart`, `onLost`) and the real `HealthWorkoutRun`: `HKWorkoutSession` with `HKLiveWorkoutBuilder`, activity `.traditionalStrengthTraining`, location `.indoor`. A test double stands next to it. `Info.plist`: `WKBackgroundModes` = `workout-processing`, `UIBackgroundModes` = `audio` (a buzz in the background needs both [SRC 1]; task 5.1 reads the two key names again in a built app of Apple's template).
2. New `LINK/RunBook.swift` = the record `run.json` (LinkStorage): the last 10 workouts that had a session: `id`, `state` (`running`, `waiting`, `written`, `dropped`, `lost`), `whole` (see "Fate `saved`"), `lastUse` (written at most one time a minute), `tries`, and for all of them `lostInARow`. Another `link` of the phone ("Erase or start over") empties it: the session ends and nothing is written.
3. New `LINK/RunRules.swift`, PURE. `session(state, book, now, front) -> .start(id) / .pause / .resume / .end / .none`; `entry(run, fate) -> .live(end) / .plain(start, end) / .drop / .wait`. **Use** = a set, a touch, a message whose workout or rest is different (`PhoneState.body`; a message that says the same is no use), or the first time that this watch shows an id in front.
   - **Start:** a workout is open, no `lock`, writing workouts is allowed, its state is not `lost`, `lostInARow` is under 2, `tries` is under 3, its last use is less than 60 minutes ago, and the app is in front (from section 7 on also: the phone opened it for this id in the last 60 seconds). So after an end by the 60 minutes a reconnect or an opening of the app starts nothing; the next set, touch or changed message does. An id that is `waiting` may start again: that session only holds the screen (`whole` = false).
   - **Pause, resume:** the workout's `paused`.
   - **End:** the fate of the id came; or **no workout is open and no fate came within 10 seconds** (`noFateMs`): the session ends, the live builder is discarded, the run is `waiting`; or another workout is open; or **60 minutes without use**, also in a pause. While a session runs the rule is asked every 60 seconds by a `Task` of its own (never by a drawing), 10 seconds after the workout closed, and at each message, each second of a bright rest and when the app comes to the front.
   - **Fate `saved`:** the live way when the run is `whole` and its session still runs: the live builder ends at `endedAt` + the pauses of the session, never later than now, and saves (with heart rate and energy). `whole` = the session began less than 60 seconds after the workout's own start (its id), got that start as its start date (`startActivity(with:)`, `beginCollection(withStart:)` [SRC 17]), and has no gap. In every other case a plain `HKWorkoutBuilder` saves from the workout's start to `endedAt`, without heart rate and energy. When the live one gives an error, also for its start date: the plain one. Task 5.5 also tries a live start 10 minutes late with the true start date; when Apple Health then has the right start, the 60 seconds go.
   - **Fate `discarded`:** nothing is saved, `dropped`. **No fate yet:** `waiting`; the watch asks (point 5).
   - Both ways carry `HKMetadataKeySyncIdentifier` = "mettleup-workout-<id>" and `HKMetadataKeySyncVersion` = 1. Apple looks for an entry with the same name when we save [SRC 14]; that a second save with the same version adds nothing is [NOT KNOWN], task 5.5. `written` is noted only after Apple said yes. A save that fails (a watch off the wrist is locked) stays `waiting` and is tried again at each message and when the app comes to the front.
4. **Another workout app takes over** (`errorAnotherWorkoutSessionStarted` [SRC 13], or `.ended` that we did not ask for): in the first 10 minutes (`ownPartMs`), or before a session of ours ran: `lost`. No new session and no entry for this id: Apple Health has the other app's workout for that time. **Later** he lifted first and does something else now (review of 27 Dec): the run is `waiting` with `takenAt` = that moment, no new session starts for it, it does not count for "in a row", and `entry` gives the plain way from the start to `takenAt` at the latest, so no minute counts two times. Two workouts in a row lost: no session at all, until he taps the button of section 5. A workout with a session to its end sets `lostInARow` to 0. **Any other error,** also at the start: `waiting`, `tries` + 1, and the next try only when the app comes to the front.
5. **The fate comes from the phone's database, not from its memory.** `PhoneState` gets the optional `fates: [LinkFate]` (`id`, `how` = `saved` / `discarded`, `endedAt`), at most 5. `WatchState` gets the optional `asks: [Int64]`: the ids that are `waiting` and not open, at most 5.
   - Watch: `WatchEngine.setAsks(ids)` keeps them in memory, as `restAsk`; a changed list sends at once, and each message carries it.
   - Phone: `PhoneEngine.asks` = the newest list; `PhoneSession.received` gives the app its 20 seconds of background time (`AwakeTime.begin(forRest: true)`) and tells it, when the list is new and not empty; the module gets the function `asks`. New `JS/workoutFate.ts`: `fateOf(id)` reads `readWorkoutState(id)`: `finished` = `saved` with the row's `ended_at`; `none` = `discarded`; `draft` and `unknown` = no answer, asked again at the next message. It runs for the workout that just closed (after its save) and for each id in `asks`.
   - `fates` in a message = the workout that closed last and every id in the newest `asks` that has an answer. So an id leaves by itself when the watch asks no more and another workout has closed.
   - `ended_at` = start + time trained, the same two times that Android writes to Health Connect. `ended` stays as it is, only for the page "Workout saved".
6. **The app dies:** `handleActiveWorkoutRecovery` -> `recoverActiveWorkoutSession` [SRC 1]; the id stands in `run.json`, so the same run goes on. Nothing to take back: the run is `waiting`, and the plain way saves it.
7. **What Apple Health gets:** start, end, and in the live way the heart rate and energy of Apple's own builder. No exercise names, no sets, no gym. [CHOICE]
8. No permission: no session. Then Apple keeps the app in front for 2 minutes after the arm goes down; he can change that time himself, up to 1 hour [SRC 3, 6]. Apple has other sessions of this kind, for meditation, therapy and alarms; a gym app is none of them. [CHOICE: not used]
9. **Low Power Mode, and a watch with no Always-on screen (SE):** with the arm down the screen is dark. The session goes on [SRC 6: "as long as the session is active"], the buzz comes (section 4), and MettleUp is there when he raises the arm. If the watch still measures the heart rate in Low Power Mode, Apple's support pages do not agree with each other [NOT KNOWN]; the rules of section 3 then show "Reading…" and "Check strap", never an old number.

## 3. Heart rate and steps

### 3.1 The heart rate: the same rule as on Android
Android [CODE, `HeartRate.kt`, `HeartLine`/`heartLine`, `HeartHold`, `shownStatus` in `WatchLayout.kt` of wt-watch-asks]: white while the sensor reads; when the sensor loses the pulse the last number stays grey until it is 10 seconds old (`HEART_HOLD_MS`); then "Reading…"; "Check strap" at once when the sensor says that the watch is off the arm; nothing at all when he said no or the watch has no sensor. A 0 is no number.

Apple gives no word of the sensor. In the pages that I read I found no sign for "the watch is off the arm", and Apple says plainly that an app is not told when reading was refused: "attempts to read data from HealthKit return only samples that your app successfully saved" [SRC 7]. So on the Apple Watch the age of the newest number decides, with the same words.

New `LINK/VitalRules.swift`, PURE. `struct HeartNow { run: .none / .running / .paused; since: Int64; bpm: Int?; at: Int64; seen: Bool; tried: Bool }`: `since` = when the session started or went on after a pause; `at` = the END time of the newest sample, not the time it arrived. `heart(_ v, now) -> Heart?`, the first line that is true:

| # | State | What shows |
|---|---|---|
| 1 | No session (never asked, left the question, Workouts off, lost, no Plus) | nil: nothing at all |
| 2 | A number that is 0 to 7 seconds old | `.bpm(132)`: accent heart, white number |
| 3 | A number that is over 7 and up to 10 seconds old | `.held(132)`: grey empty heart, grey number. New case of `Heart` |
| 4 | The workout is paused | nil: nothing is measured in a break |
| 5 | No number in this session, `seen` is false and `tried` is true | nil: heart rate is most likely refused |
| 6 | Less than 60 seconds since the later of `since` and `at` | `.reading`: "Reading…" |
| 7 | No number in this session and `seen` is false | nil, and `tried` becomes true |
| 8 | Else | `.checkStrap`: "Check strap" |

- Constants: `whiteMs` 7000, `holdMs` 10 000, `strapMs` 60 000, `emptyRunMs` 300 000. A number of 0, below 0 or not finite is no number. A number whose time is more than 2 seconds after `now` (the clock was set back) counts as too old; the next sample repairs it.
- `seen` and `tried` stand in `asks.json`, two yes/no words, never a heart rate. `seen` = a number came; it goes back to false, and `tried` becomes true, after a session of 5 minutes or more with no number at all. `tried` goes back to false when Apple's page was answered again.
- **The words for a refused heart rate:** in his first workout "Reading…" for 60 seconds, one time in his life, then the place is empty and no word says that something is missing. A member who switches it off later sees "Reading…" and "Check strap" until the end of the next whole workout, then nothing. The way back stands on the iPhone's page "Your watch" (section 7, after version 2) for everybody who answered the question, so the watch tells the phone nothing about his heart rate.
- **Why 7 seconds:** Apple only says "high-frequency heart rate samples" [SRC 1]; the usual time between two samples is [NOT KNOWN]. The watch logs the longest time between two samples of a workout, in seconds, never a heart rate: `[WatchHealth] longest wait 6 s`. When his test of version 2 shows a usual wait over 6 seconds, `whiteMs` becomes 10 000 and the grey step goes. No other change.
- **Our own buzz makes a gap:** "When you engage the haptic engine, HealthKit stops gathering heart rate data until after the haptic engine finishes" [SRC 4]. The end buzz and each click of the crown do this. So a number may turn grey while he turns the crown for more than 7 seconds. That is honest and stays.

**Where it stands, one place on every page** (`TopHeart` in `SCREENS/Words.swift`, on the line of Apple's clock, as in the approved pictures) [CODE, `PICS/Samples.swift`]:

| Page | Approved picture | Heart rate |
|---|---|---|
| The next set | W01, W60 ("Check strap"), W61 (none) | Yes |
| "How hard was it?" | W12, W59 | Yes |
| Rest | W13, W15 ("Check strap"), W50 ("Reading…"), W63 (none) | Yes |
| "Not saved", the pages about a set that was not saved, "Update your phone app" | W22, W23, W29 | Yes, while a session runs |
| "Rest over", "All sets done", "Start a workout", "Workout saved", locked, the question, the news, the new page of section 8 | none in the pictures | No |

`TopHeart` for `.held`: heart symbol `heart` (empty) grey, number in the size and place of the white one, in `paint.grey`; spoken "last reading 132 beats per minute", as on Android. `.bpm` stays spoken "132 bpm". New picture W68 (the set page with a grey number).

**What each page shows, by state**

| State | Set, effort, rest: bright | Dim |
|---|---|---|
| Measured now | White number | The number, an outline heart that does not move |
| Newest number over 7 seconds old | Grey number | The same, grey |
| Over 10 seconds | "Reading…" | "Reading…" |
| 60 seconds with no number, and numbers came before | "Check strap" | "Check strap" |
| Never asked, or he left the question | Empty | Empty, and after 2 minutes the watch face |
| He said no to heart rate only | "Reading…" for one minute in his first workout, then empty | The same |
| He said no to Workouts | Empty (no session) | Empty |

**Dim:** the page draws again at each new number and at the moments of the table (7, 10 and 60 seconds after the newest number): `VitalRules.nextChange` goes into `WatchPages.nextChange` and `dimMoments`, only while a session runs. Apple says that an app with a session can go on drawing while dim, less often, and shows a time "to the nearest second" as its example [SRC 6]. How late a drawing may come is [NOT KNOWN]. When his watch shows an old number for more than 15 seconds on the dim screen, he hears it with the pictures and decides; until then L3 counts.

### 3.2 Our side of the numbers
`HealthWorkoutRun` reads the newest heart rate and the end of its time span from the live builder at each `didCollectDataOf` and gives both to `WatchModel`; `WatchPages` gets `var heartNow: HeartNow` and asks the rule at each `page(now:)`. **The number itself is never sent to the phone, put in a file of ours, or logged.** The same number again draws nothing.

### 3.3 Steps
- One sum of the day's steps from Apple Health on the watch (`WATCH/Health/DaySteps.swift`). Asked when a workout opens or MettleUp comes to the front in a workout, at each Done, at each start of a rest, and every 60 seconds while a rest page shows. Apple joins the steps of watch and iPhone. That the number is the one of the Health app at that moment is [NOT KNOWN]: the iPhone's steps may reach the watch late (list 2, point 8). [CHOICE: the motion sensor would need a second question and count the watch only]
- `VitalRules.steps(count, at, now, calendar)` = the number when it is above 0 and from the same calendar day, else nil (`StepsRule.shown` on Android). No age limit: a member who sits still has an old number that is right.
- **The row is decided when the rest starts:** the steps stand in the lowest row of the rest page, and the page moves when that row comes. So the row shows only when a number was known at the start of this rest; its number may change; a number that comes later waits for the next rest. Midnight takes the row away, because the steps of yesterday are not the steps of today. `WatchPages` keeps the start of the rest that has the row.
- No permission for steps, or none counted: no row, no words. The set page and the effort page never show steps.

## 4. One buzz at the end of a rest

### 4.1 Who buzzes
New `LINK/BuzzRules.swift`, PURE: `who(place, session, phoneNear, alertAt, endsAt) -> .watch / .phone / .tryWatch`, and `due(rest, now, buzzed)`: one time for each rest (its `startedAt`), at its end, at most 5 seconds late; never for a rest that he ended himself. `RestState` gets the optional `alertAt` = the end of the iPhone alert that is set, allowed and will show, else absent. It "fits" when it is within 1 second of `endsAt`. `-15s` near the end leaves 1 second [CODE, `WatchPages.minus15`]: that rest runs out by itself, with "Rest over" and one buzz. The mark "buzzed" stands in `rest.json` with the start of the rest, and `WatchPages.joinRest` moves it with that start, else a set that was ticked on the phone first gives two buzzes. **The two answers know of each other** (review of 27 Dec): an alert that was shown means that the watch does not buzz for this rest any more; an alert that was held back means that it must; more than 1 second after the end an iPhone alert that fits was on his wrist already, so the answer is `.phone`, also for `bright`. A rest that goes on ("+15s", also over `joinRest`) loses these marks. `place`: `bright` (the app is active and the screen is not dim), `front` (it is the front app, the screen is dim or dark), `away` (another app or the watch face).

| MettleUp on the watch | Session | Phone near and `alertAt` fits | Who buzzes |
|---|---|---|---|
| bright | Any | Any | The watch: `WKInterfaceDevice.play(.notification)` |
| front | Runs | Any | The watch |
| away | Runs | Yes | The phone's alert "Rest is over" |
| away | Runs | No | The watch: with a session a buzz works in the background [SRC 1, 4] |
| front or away | None | Yes | The phone's alert |
| front | None | No | The watch tries. One Apple page says that the front app can "play haptic feedback" with the arm down [SRC 3], another says that it has no effect when the app is not active [SRC 4]. It costs nothing; [NOT KNOWN] |
| away | None | No | Nobody on the wrist. Known limit, in the owner summary |

- **Where the phone's alert goes** [SRC 5]: iPhone unlocked with its screen on = on the iPhone. Else, watch on the arm and unlocked = on the watch. Else on the iPhone. **More than one Apple Watch:** "local notifications only appear on the device that scheduled it", so the phone's alert then stays on the phone. Known limit: a member with two watches who has another app open on the watch feels nothing on the wrist, and his iPhone rings.
- The phone's alert is never taken away: it is the safety net when the watch app dies.
- **Our app may never swallow the phone's alert, and never lets an old one through.** While MettleUp is the front app, Apple gives an alert to our code and does not show it by itself [SRC 3], and shows nothing when our delegate has no answer for it [SRC 8]. So `userNotificationCenter(_:willPresent:)` in `WATCH/AppDelegate.swift` always answers: banner, list and sound, except for `forgeai-rest-end` when one of these is true for the rest of that alert: the watch buzzes or has buzzed for it; he ended it; it has another end now (1 second or more away); a newer rest runs. An alert that is LATER than the end that the watch knows is old only when he moved the rest on the watch and the phone has not heard it; else the watch is the one that is behind, and the alert shows. For this the alert's data gets `startedAt` beside `endsAt` (`workoutAlerts.ts`; same rest = starts less than `sameRestMs` apart; an alert of an older iPhone app has none, there only the end counts). "Time's up" of a plank shows as before. With another app in front Apple shows the alert without asking us: when the iPhone has not used his −15s yet, the old alert still comes there. Known, rare. That Apple calls our code for an alert that comes from the phone: [NOT KNOWN], real watch. If not, he gets two buzzes while MettleUp is in front; then the phone leaves its alert out while the watch says "in front" (one more field of the link, its own small change).
- **The buzz does not hang on a drawing.** New `WATCH/Health/Buzzing.swift` holds one `Task` that sleeps until `endsAt`. `WatchModel` sets it again at each start, move and end of a rest and after a new start of the app. Dim and dark screens draw seldom; a drawing can come seconds late.
- **A sound comes with it.** Apple says that the watch joins its haptics "with an audible tone" [SRC 9]. Android only buzzes. If Silent Mode takes the tone away: [NOT KNOWN], he hears it on his watch. [CHOICE: `.notification` stays, it is Apple's own sign for "something happened"]
- **`alertAt` on the phone:** `workoutAlerts.ts` gets two exports: `iphoneRestAlertAt()` = the end of the alert after the scheduling call came back and Apple's permission is granted, and **null while the iPhone app is active**, because the app then hides its own alert (`iphoneRestBanner`) and in a workout the screen of the iPhone stays awake (`useKeepAwake`, `session/active.tsx`) [CODE]; and `onIphoneRestAlert(call)`, called when the alert is set, moved or cancelled. `appleWatchLink.ts` publishes on that call and on each change of `AppState`. So with the iPhone open beside him the watch buzzes itself wherever it can: in a session always; without one it tries in front, and else only the iPhone rings.

### 4.2 Do Not Disturb and every other Focus

| What | In a Focus | Proof |
|---|---|---|
| The iPhone's alert "Rest is over", on the phone or on the wrist | It comes through, unless he switched "Time Sensitive" off for MettleUp | It is `timeSensitive` always [CODE, `workoutAlerts.ts`]; Apple: "can break through system controls such as Notification Summary and Focus. The user can turn off the ability" [SRC 10] |
| The buzz of the watch itself, app in a session | [NOT KNOWN] | Apple's pages about the buzz and about workout sessions say nothing about a Focus [SRC 1, 4] |
| "Ring through Do Not Disturb" | **There is no such switch on the iPhone.** The row shows on Android only [CODE, `WorkoutPrefsCard.tsx`, `Platform.OS === 'android'`]. The message still carries `ringThroughDnd`; on an iPhone it is false, or an old value from an Android backup | [CODE, `appleWatchLink.ts`] |

**Decision:** the watch does not read `ringThroughDnd`, and the comment beside it in `LinkTypes.swift` says so. The watch buzzes in every Focus if Apple lets it. Reason: he started this rest himself, only he feels it, and without a buzz the rest timer is useless. To be silent in a Focus the watch would have to know that a Focus is on, and Apple gives that only after one more question of its own [SRC 11]. That question is not worth it. [CHOICE] A sound over the mute switch ("critical alerts") needs a special right from Apple [SRC 12]; it is never asked for.
When his watch shows that a Focus holds the buzz back: no code. The help article says: "In a Focus such as Do Not Disturb your Apple Watch may not buzz. The rest alert of your iPhone still comes."

### 4.3 The check without Apple Health, and way B
The alert of the phone is the only buzz for a member who has not said yes. If it reaches the wrist is checked **in test version 1, which has no session at all**, and one time more in version 2 before he taps Continue. In version 1 our app has no delegate, and Apple then shows an alert with its own options [SRC 8].
- Check: iPhone locked beside him, arm down, one rest of 1 minute (MettleUp still in front, dim) and one of 3 minutes (the watch face is back).
- **Both buzz:** nothing changes.
- **Only the long one buzzes:** our front app swallows it. The delegate of 4.1 repairs it; checked again in version 2.
- **None buzzes = way B,** in this order. B1: `BuzzRules` gives `.watch` instead of `.phone` for "front, no session", when version 2 shows that the try of the table works. B2, for "away" and when B1 does not work: the watch app sets its own alert at each start and move of a rest while no session runs, and takes it back when a session starts, he ends the rest, or the workout closes. New `WATCH/Health/RestNotice.swift`, id `mettleup-watch-rest`, `timeSensitive`, title "Rest over", text = the line "Next: 62.5 kg × 8". Apple shows an alert that the watch app made on the watch only [SRC 5]. It is set only when `notificationSettings()` on the watch says that alerts are allowed already. When they are not, a second question on the watch would be needed: that is an own card with a picture for the owner, not part of this change, and the known limit stays in the help article.

## 5. One question
- Page "Heart rate and steps", picture W41, built in `SCREENS/QuestionPage.swift`. **Its words** stand in `LINK/WatchWords.swift`: title "Heart rate and steps" (`vitalsTitle`); text "See both while you rest. Apple will ask you next." (`vitalsText`); second text "While you train, MettleUp stops other workout apps." (`vitalsSmall`; "can run on your watch" said nothing about MettleUp, reader of the pictures, 25 Dec); one button "Continue" (`vitalsGoOn`). Apple's own page then says why "Workouts" must be on: that is our purpose sentence there (section 12). The words of 24 Dec ("See both as you rest. MettleUp stays on screen ...", "Starting a workout stops other workout apps ...") are gone.
- **When:** no workout open, not locked, `asked` is false, and the app has been in front for 3 seconds (15 after the phone opened it; `ASK_AFTER_MS`, `ASK_AFTER_LINK_MS` on Android), or "Workout saved" has gone. A workout that opens takes our page away; the question comes back later. New `LINK/AskRules.swift`, PURE. **Apple's own page** we cannot close: I found no call for it. When a workout opens while it stands there, it stays until he closes it, and then the set shows.
- **One button** (find 23 of R-1167): Apple's design guide for private data wants one button before its own page, with a word like "Continue", and no way to say no there; a developer reports an app that App Review refused for "Not now" (guideline 5.1.1; Apple Developer Forums, thread 817672). Apple's page is the place for yes and no. So there is no "Not now" anywhere: he leaves with the crown.
- **Leaving it:** the crown closes the page as any page. `shown` in `asks.json` counts it, one time for each opening of the app; at 3 the page comes no more by itself, and the button of the next point stays.
- **Continue:** Apple's sheet: write workouts; read heart rate and steps. After the sheet: `asked` = true and `tried` = false in `asks.json`. A sheet that the workout closed does not count as an answer: `getRequestStatusForAuthorization` still says `shouldRequest`.
- **The way back:** W27 "Start a workout on your phone" gets the dark button "Turn on heart rate and steps" (`WatchWords.showVitals`, picture W44, no arrow); the text over it is then only "Your rest timer shows up here." (`timerShowsHere`), without the button it stays `nothingOpen`. The button is there while Apple's status is still `shouldRequest`, or while `lostInARow` is 2. A tap opens the question again. When Apple's page was answered already, Continue only sets `lostInARow` to 0. The old words "Show heart rate and steps ›" are gone.
- Locked member: never asked. After he buys Plus: asked at the next calm moment.

## 6. The tip (after version 2) and "New on your watch" (last)
- **MOVED to R-1273, not built from here.** Tip (picture W42): "Tap a box, turn the crown" (`WatchWords.tapThenTurn`), one line in the place and the height of "Previous", so nothing moves. `LINK/TipRules.swift` copies `LogMath.tipOn`, `firstSet`, `showsTip`, `isUse` [CODE, `WatchLog.kt`]: on the first set or the first warm-up of an exercise, gone after 3 uses or 10 exercises. Counts in `tip.json`. Not for a set with no box, not dim, not while a box is picked. (The plan of 24 Dec left warm-ups out, because the tip had two lines then. It has one line now.)
- **News** (picture W43): title "New on your watch", at most 2 lines, "Got it". One time after an update, with no workout open, after the question. `scripts/ci/watch_news.py` gets `--swift`: it writes `WATCH/WatchNews.swift` from the same log, without the lines marked `androidOnly`; the committed file is empty, and the iPhone builds with the watch run it (task 10.2). It comes last because today's watch lines are for Android only [CODE, `whatsNew.ts`]: the page would be empty. New `LINK/NewsRules.swift` = the rule of `WatchNews.decide`.

## 7. After version 2: it opens by itself, and the settings page
- `PHONE/Health/HealthOpen.swift`: `openWatch()` calls `HKHealthStore().startWatchApp(with:)` with the configuration of section 2. The watch app takes it in `handle(_:)`: it marks "opened by the phone" with the time and waits for the link's message; the mark counts for one workout id and for 60 seconds.
- **No line of Apple Health where it does not belong.** Apple refuses an upload that uses Health without the words for it. A normal iPhone build and test version 1 have none at all; in version 2 only the watch app has it. From this section on the iPhone app has it too, only with `METTLEUP_WATCH=1`: the file and its pod `ForgeRestWatchHealth.podspec` both stand in `PHONE/Health/`: `ForgeRestWatch.podspec` takes `*.swift` of the first folder only, and Expo looks for pods in the module's first folders only. `expo-module.config.json` also names `podspecPath` = `ios/ForgeRestWatch.podspec`, so Expo does not search at all. `withAppleWatch.js` adds the pod, the entitlement `com.apple.developer.healthkit` and the two sentences of section 12. `ForgeAppleWatchModule` finds it by name (`NSClassFromString`); not there = `openWatch` does nothing.
- New `scripts/ci/no_health_in_iphone.py <app> <Podfile.lock> <off|right|on>`, for the iPhone app without its `Watch` folder. off = `ForgeRestWatchHealth` stands 0 times in the lock file, `otool -L` names no HealthKit, the Info.plist has no `NSHealth` key, the rights hold no `healthkit`. on = each of the four is there. right = only for version 2 with H5 = no: the sentences and the right are there, the pod and HealthKit are not. A watch app inside must always have its two sentences, both background modes and the right when it links HealthKit, and none of them when it does not. It runs in the build job of `ios.yml` (that build is made without the switch, so no extra build) and in `ios-release.yml` before the upload: `off` (version 2 with H5 = no: `right`) until this section is built, then `on` with the switch; a build without the switch is always `off`.
- `src/tracker/services/restCard.ts`: `openWatchApp` calls the Apple module on iPhone when `linkOn()`. `watchOpen.ts` gets one added rule: on iPhone no call while the member is locked (Android stops this in `WearSync.openWatch`).
- **One more opening after Finish,** so that he meets the question: without a session the app is mostly gone at Finish. `WatchState` gets the optional `ask` = `open` (never answered), `left` (he left the question 3 times), `done` (Apple's page was answered). A workout was just saved, `ask` is `open`, and the switch "Open MettleUp on my watch" is on: the phone calls `openWatch` one more time, one time for each workout.
- `src/app/settings/watch.tsx` shows on iPhone only when `linkOn()`: the switch; one line about the app: "Installed", or "On your iPhone, open the Watch app and install MettleUp." (`isWatchAppInstalled`); and one line about heart rate: `open` and `left` "Open MettleUp on your watch to turn on heart rate and steps."; `done` "No heart rate on your watch? On your iPhone, open Settings, Privacy & Security, Health, MettleUp." The path is [NOT CHECKED]: it is read on his iPhone in test version 2 (point 10) before this line is built. `NOT_ON_IPHONE_YET` leaves "your watch" out when `linkOn()`. Android: unchanged.

## 8. After version 2: the iPhone does not answer
**MOVED to R-1273 (`apple-watch-phone-silent`), 25 Dec 2026.** That plan holds the newer rule; the text below is history and is not built from here.

Today [CODE, `WatchPages.swift`, `newestLeft`]: phone away = "Saved on your watch"; answered = "Saved"; phone near and no answer = silence. On the watch "near" only means that the iPhone is in range; its app may be closed [SRC 15]. A message of the watch wakes the closed app [SRC 16]; that our part then takes the set is [NOT KNOWN] (foundation P4, and test version 1).

- **When:** `WatchPages.noAnswerMs` = 60 000. A set counts as unanswered when `phoneNear` is true, it still waits in the outbox, its effort question is closed, its answer is not `update` (that has its own page), 60 seconds went by since the later of its Done and the moment the phone came near (`nearSince`, new), and 5 seconds since the last `woke()`. So the words never jump at him after the locker, or when he raises the arm: a sleeping app may have missed that the phone was away, and at each wake the watch sends everything again, so an iPhone that lives has answered by then. (Not 60 seconds after a wake: he raises the arm more often than that, and the words would never come.)
- **At that moment** the watch sends everything one time more (`WatchSession.shared.connected()`, one time for each newest set).
- **In a rest** (picture W70): the quiet line under "Next: ..." says "Open MettleUp on iPhone" in the place of "Previous workout ...", and for 2 seconds the pill "Saved on your watch" stands in the place of the name, one time for each rest. The countdown, the buttons, the name and the next numbers stay. The previous numbers are back on the set page. When all sets are done the line already says "Tap Finish on your phone": it stays. The words are shorter than on the page below: "Open MettleUp on your iPhone" is 152 points wide in the smallest size and the 40 mm watch has 138; "Open MettleUp on iPhone" fits at 11.4 there and at 14 on 46 mm [measured with our font].
- **With no rest and no set to do** ("All sets done", "Add an exercise", "Start a workout on your phone") a message page takes the place (picture W71): symbol `iphone`, title "Open MettleUp on your iPhone", text "Your set is safe on your watch." or "Your 3 sets are safe on your watch.". No button. After the lock page, the effort question, "Not saved", the notices and "Update your phone app"; and after the 4 seconds of "Workout saved".
- **Never on the set page, never over "Rest over".** A member with no rest timer sees the words after his last set.
- **It goes** at the first drawing after the answer, or when the phone goes out of reach.
- Words: `WatchWords.openOnIphoneShort`, `openOnIphone`, `safeOnWatch(count)`. The looks are the approved ones (the quiet line, the pill, the message page), so no new yes is needed; he sees both pictures.
- Not here: the card on the iPhone for a set that could not be saved = R-1169.

## 9. After version 2: the gym's colour
**MOVED to R-1273 (`apple-watch-phone-silent`), 25 Dec 2026.** That plan holds the newer rule; the text below is history and is not built from here.

Android [CODE, `BrandColour.kt`, `paletteFor` in `WatchScreens.kt`]: the phone sends "#RRGGBB" or ""; the accent is made lighter, with its hue kept, until its contrast on black is 4.5; dim = each channel × 0.77; "" or a broken value = MettleUp orange. The iPhone sends the same value already [CODE, `appleWatchLink.ts`, `watchAccent`], and nothing on the Apple Watch reads it.

- New `LINK/GymColour.swift`, PURE, the twin of `BrandColour.kt`: `parse`, `contrastOnBlack`, `readable`, `dim`, `accent(hex) -> UInt32?`. Test = the cases of `BrandColourTest.kt` with the same numbers.
- **Two steps more than Android** [CHOICE]: (1) the dim colour goes through `readable` again: a dark gym colour has a contrast of only 3.0 after × 0.77 (`#0A1F44` becomes `#3473E1` with 4.7, dim `#2858AD` with 3.1, then `#3B72D2` with 4.5), and the numbers of the next set stand in this colour on the dim screen. MettleUp's own dim orange has 4.5. (2) A gym colour with no hue (saturation under 0.08: black, white, grey) becomes white. Android gives `#757575` for black, and that reads as the grey of a switched-off Done.
- `SCREENS/Look.swift`: `Paint(dim:gym:)`, `gym: UInt32?`. The environment value `gymColour` goes from `WatchRoot` to the pages; each page that makes a `Paint` reads it: `SetPage`, `EffortPage`, `RestPage`, `RestOverPage`, `MessagePage`, `QuestionPage`, `NewsPage`. nil = exactly the colours of today, so the approved pictures do not change.
- **What takes it:** `accent` and `doneFill`: Done, the line of the next set, the line around the glass in a rest, the ticks of "Saved", "New exercise", the loud words, the line of the picked box, the crown line, the heart, the tick on message pages, "Continue" and "Got it", and the whole page "Rest over". `pickedFill` = the gym's colour at 16% (orange keeps `#2A1A12`). **What stays:** all white and grey text, the grey buttons, the lock and phone symbols, the effort numbers and their line.
- Black words on "Rest over", on Done and on "Continue" keep a contrast of 4.5 or more, because it is the same sum.
- A new colour in the middle of a workout: the pages change at the next message. A locked member sees it too, as on Android.
- **Pictures, read by us and shown to him in the morning list (no yes needed, 25 Dec)**, on 3 sizes: W72 set, W73 rest, W74 "Rest over" with `#0A1F44` (very dark blue); W75 rest with `#1DB954` (green); W76 set with `#000000` (black gym: white); D73 the dim rest of W73; W77 the question with `#0A1F44`.

## 10. After version 2: what a screen reader says for the orange line
**MOVED to R-1273 (`apple-watch-phone-silent`), 25 Dec 2026.** That plan holds the newer rule; the text below is history and is not built from here.

Today it says only "End the rest and open the next set" [CODE, `RestPage.swift`, `nextLine`]. Android says the numbers first [CODE, `restLineSpoken` in `WatchLayout.kt`]. New `WatchWords.restLineSpoken(line)`: "End rest" gives "End the rest and open the next set"; every other line gives "<line>. End the rest and open the next set", for example "Next: 62.5 kg × 8. End the rest and open the next set". `RestPage` uses it with `face.line`, without the arrow. The words of section 8 are read by themselves, as the quiet line is today.

## 11. The order: three test versions, then the public release

**Version 1 has its own plan: R-1275 (`apple-watch-first-test-build`).** Its workflow, its signing, the warning before a normal upload and list 1 stand there. The lines about version 1 below only show the order.

| | Version 1 | Version 2 | After it, with the last test version |
|---|---|---|---|
| Holds | The pages, the link, the icon, 9.5 (another chat), as they stand on main | + sections 2 to 5: heart rate, steps, the buzz, "stays on the screen", the question, one workout in Apple Health | + sections 6 (tip), 7, 8, 10, and 9 with his yes |
| Must be there first | R-1166 and R-1167 on main; the app name in his Apple account; the workflow of R-1275 | The answers of version 1; his yes to W41 and W44; the Health right for the watch app's name | The answers of version 2 and of H2, H3 |
| Has not | Health code, a buzz of its own | Opens by itself, the opening after Finish, the words of section 8, the tip, the news, the gym's colour | |
| Shows | Size, crown, wet finger, saving, a closed iPhone app, the phone's alert on the wrist | Battery, one buzz, Focus, dim numbers, Apple Health | It opens; the words come and go |

**Before the public release** also: R-1169, `apple-watch-screens` B.21 and B.22, section 12, "New on your watch", every "not good" of the lists repaired or told to him, and his word "release".
**A normal iPhone upload takes the watch app off his watch,** with sets that wait there. Until the public release the upload only warns about it (other iPhone testers need their builds); from then on it stops. The main chat tells him before such an upload.

**List 1** = `openspec/changes/apple-watch-first-test-build/real-watch.md` (R-1275), with points 1 to 10 of `apple-watch-screens` and these two in simple words; the answers are written there.
- 11. iPhone locked beside you, arm down, a rest of 1 minute. Does the wrist buzz at the end? Then the same with a rest of 3 minutes.
- 12. Swipe MettleUp away on the iPhone, log 2 sets on the watch, wait 1 minute, open the iPhone app. Were both sets there at once?
- **The way round for the watch face** (tell him before he starts): on the watch, Settings > General > Wake Screen > Return to Clock; scroll down to MettleUp and pick the longest time, at most 1 hour [SRC 3, 6]. Do points 9 and 11 first, with nothing changed. He sets it back after version 2 is installed.

**List 2** (`openspec/changes/apple-watch-health-and-testflight/real-watch.md`), about 15 minutes. MettleUp on the watch is opened by hand.
1. Before you answer the question: a workout, a rest of 1 minute, arm down, iPhone locked. One buzz? The same with the iPhone open on the workout beside you. Finish with MettleUp open on the watch: the question comes.
2. Tap Continue. While Apple's page stands there, start a workout on the iPhone: what do you see? Then switch everything on. Open MettleUp on the watch within 1 minute after the start of a workout. Arm down for 3 minutes: MettleUp is there.
3. A rest of 1 minute, arm down, iPhone locked: one buzz, not two. Is there a tone? With Silent Mode on?
4. The same with Do Not Disturb on: does the wrist buzz?
5. A rest of 1 minute, tap −15s two times: one buzz at the new end, none at the old one.
6. The heart rate on the set page, on "How hard was it?" and in the rest. Loosen the strap for 90 seconds: grey, "Reading…", "Check strap". Then the same with the arm down: how long does the old number stay?
7. iPhone in another room, log 2 sets, one rest: one buzz. Come back: both sets ticked once.
8. The steps in the rest and the steps in the Health app at the same moment: two numbers.
9. Finish: MettleUp lets the screen go, and the workout is in the Fitness app one time, with the start and the end of MettleUp, a heart rate and calories. Start one more and throw it away: nothing in the Fitness app.
10. iPhone: Settings, Privacy & Security, Health, MettleUp: is it there? Switch heart rate off, open the next workout: "Reading…" and "Check strap" in this one, nothing in the one after it.
11. Start Apple's own Workout first, then MettleUp: which one goes on, and what is in the Fitness app.
12. Battery before and after one full workout, two numbers. A second time with Low Power Mode: does the heart rate show?

**List 3** (the same file), about 5 minutes: 1. Arm down, another app in front on the watch, start a workout on the iPhone: MettleUp opens. 2. The switch off: it does not. 3. Restart the iPhone and do not unlock it, log a set on the watch: does "Open MettleUp on iPhone" come after 1 minute, and go when you open the app? 4. The gym's colour on each page. 5. The tip on a new exercise.

## 12. Words and accounts
- **Purpose sentences** (Apple's sheet): read "MettleUp shows your heart rate while you train and your steps while you rest."; write "MettleUp saves your workouts to Apple Health and stays on your watch screen while you train.". Apple wants an active sentence that says how and why, and names an order without a reason as the bad example [SRC 18].
- **All words of this change:** `WatchWords`: the four of section 5, `showVitals`, `tapThenTurn`, `newsTitle`, `gotIt` (in the code already); `lastReading(n)` (new, version 2); `openOnIphone`, `openOnIphoneShort`, `safeOnWatch`, `restLineSpoken` (new, after it). iPhone page "Your watch": the lines of section 7. Each new one goes through the member-words skill in its task.
- Privacy notice, sections 1, 2, 4C and 12: the Apple Watch app; heart rate and steps shown, not saved by us, not sent; the workout written to Apple Health; both languages; the notice date and fingerprints as in docs/legal. App Store forms: no new data is collected by us; read them live before the upload.
- MettleUp Plus on iPhone gets its watch line back (`planWords.ts`, `APPLE_PLUS_WORDS`), the website's "coming soon" changes, What's new and the help article: all in the release that has the app, not before. The help article says: "Deleted a workout in MettleUp? Delete it in Apple Health too.", "One Apple Watch app can run a workout at a time.", the way to the Health switch, and the line about a Focus (section 4.2) when it is true.
- Accounts: App ID `com.mettleup.app.watchkitapp` for version 1; the right for Apple Health on it for version 2, and on `com.mettleup.app` for section 7 (with H5 = no already for version 2). The name is asked in R-1275; the right is asked in task 8.1, together with the upload of version 2, and each right is switched on only with its code: if Apple minds a right without code is [NOT CHECKED]. First by the cloud key (R-1165, P5); if Apple refuses, the owner's steps of the foundation plan, section 9.

## 13. Source of truth and refresh
| Data | Truth | Refresh |
|---|---|---|
| Is a workout open, paused | The phone, by the link | Each message |
| How and when a workout ended | The phone's database (`fates`) | After Finish, and when the watch asks (`asks`) |
| Session | Apple's session; its workout id in `run.json` | Apple's own calls |
| Heart rate / steps | Apple Health on the watch, memory only | Each sample / section 3.3 |
| Did a heart rate ever come | `seen`, `tried` in `asks.json` | Section 3.1 |
| Will the iPhone ring for this rest | `alertAt` | Each change of the alert, and when the iPhone app opens or closes |
| Did the iPhone answer | The outbox | Each message, and the minute of section 8 |
| The gym's colour | The iPhone app (`settings.accent`) | Each message; kept in `phone-state.json` over a restart |
| Asked, tip, news | `asks.json`, `tip.json`, `news.json` on the watch | When it changes |

An older phone app sends no `fates` and no `alertAt`: the session ends 10 seconds after the workout, the run stays `waiting`, and the watch buzzes by itself. An older watch app sends no `asks` and no `ask`: absent reads as `done`, so the phone opens nothing.

## 14. Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `restCard.ts` `openWatchApp`, `watchOpen.ts` | Wear OS opening | still works: the Android watch opens at a start | `watchOpen.test.ts`, `watchBridge.test.ts` |
| `watch.tsx`, `settingsLines.ts` | Android settings, iPhone settings without a watch | still works: the settings pages | `settingsLines.test.ts`, new case for iPhone with the link off |
| `withAppleWatch.js`, `expo-module.config.json` | Every normal iPhone build | still works: a normal iPhone build | `appleWatchSwitch.test.ts`, `no_health_in_iphone.py` in `ios.yml` |
| `ios-release.yml` (the input `watch` comes with R-1275; here the Health checks) | Every iPhone upload | still works: a normal iPhone build (every iPhone upload) | `test_ios_release_watch.py` of R-1275; `test_no_health_in_iphone.py` |
| `watch_news.py` | "New on your watch" on Wear OS | still works: the Android watch's news | `test_watch_news.py` |
| `WatchPages.swift`: heart, steps, the words of section 8 | The pages of R-1167 | still works: the pages without numbers | pictures W01 to W67 the same; `WatchPagesTests` unchanged |
| `Look.swift` `Paint(gym:)` | Every page | still works: no gym, the orange pages | pictures W01 to W67 the same |
| `RestPage.swift`, the spoken line | The rest page of R-1167 | still works: the pages without numbers | `WatchWordsTests` |
| `workoutAlerts.ts` (two new exports, `startedAt` in the data of the rest alert) | iPhone members without a watch | still works: the iPhone's rest alert | `r720IphoneRestAlert.test.ts`, and for the plank alert `r775HoldAlert` tests unchanged |
| Link messages (new optional fields `fates`, `rest.alertAt`, `asks`, later `ask`) | Sets from the watch | still works: no lost and no double sets | the Linux tests of the link with the old contract file as it is, `appleWatchLink.test.ts` |

## 15. Android and iPhone; user states
Android: no change; its watch has heart rate, steps, buzz, tip, news and the gym's colour already. It has no words for section 8: there a set with no answer shows "Not saved" after 10 seconds (`CONFIRM_MS`). iPhone: this change. New member, asked, refused, half a yes, switched off later, locked, phone away, phone near with a closed app, watch app dead, another workout app, paused, thrown away, forgotten, a gym with a colour, no gym: each has a scenario. Unverified, pending, signed out: the watch shows only the member's own workout; signed out = no workout open.

## Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| Workout open, allowed, any arm position | MettleUp, bright or dim, with the heart rate on the set, the effort question and the rest, and the steps in the rest | Log, rest, end the rest |
| Workout open, never asked or refused | The same pages with empty places; the watch face 2 minutes after the arm goes down | The same |
| Workout closed, any answer of the phone | The session ends within 10 seconds, and the watch is his own again | The same |
| Phone near, a set without an answer for 1 minute | "Open MettleUp on iPhone" in the rest; the page "Open MettleUp on your iPhone" when nothing else is to do | Go on with his sets; open the iPhone app |
| "Workout saved" (4 seconds), then the question if he was never asked | The page "Heart rate and steps" | Continue: Apple's page opens |
| Left the question, no workout open | "Start a workout on your phone" with the button "Turn on heart rate and steps" | Tap it, then Continue |
| Locked | "Watch app is part of MettleUp Plus"; the watch does not open by itself | See the plan on the phone |
| Android member, gym, HQ | Nothing new | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member starts a workout on the iPhone (after version 2) | His watch | MettleUp opens at the first set | `startWatchApp`, then the link | 5 seconds |
| Member finishes, pauses or throws away on the iPhone | His watch | "Workout saved", or no workout; Apple Health follows the phone's database | The link (`ended`, `fates`) | 2 seconds, or when the phone is near again |
| Member taps Done, the iPhone app is closed | The iPhone app, else the member | The set is ticked; or the watch says "Open MettleUp on iPhone" | The link; the watch's own clock | 2 seconds; 1 minute |
| His rest ends | The member | "Rest over", one buzz | The watch's own clock, or the phone's alert | 1 second |
| Member answers the question on the watch (after version 2) | The iPhone app | The line on "Your watch" changes | The link (`ask`) | 2 seconds, or when the phone is near again |

## 16. Cloud time (estimate, in minutes of one Mac)
Version 1 is counted in R-1275 (about 70). First probe 45. Pictures, one round for both questions of the owner: 25. The code of version 2: 4 rounds of the watch job (45 each) and one whole iPhone run (348). Version 2: 60. After it: second probe 45, 2 rounds (45 each), one whole iPhone run (348), the last test version 60. Together about 1 200 minutes, 20 hours, without version 1; no money, the repo is public.

## Sources
Read 24 Dec 2026, and 1, 3, 4, 5 again on 25 Dec; 6 to 18 on 25 Dec 2026. All under https://developer.apple.com/documentation/ unless a full address stands here.
1 healthkit/running-workout-sessions. 2 healthkit/hkhealthstore/startwatchapp(with:completion:). 3 watchkit/taking-advantage-of-frontmost-app-state. 4 watchkit/wkinterfacedevice/play(_:). 5 watchos-apps/taking-advantage-of-notification-forwarding. 6 watchos-apps/designing-your-app-for-the-always-on-state. 7 healthkit/authorizing-access-to-health-data, and healthkit/hkhealthstore/authorizationstatus(for:). 8 usernotifications/unusernotificationcenterdelegate/usernotificationcenter(_:willpresent:withcompletionhandler:). 9 https://developer.apple.com/design/human-interface-guidelines/playing-haptics. 10 usernotifications/unnotificationinterruptionlevel/timesensitive. 11 intents/infocusstatuscenter/requestauthorization(completionhandler:). 12 usernotifications/unnotificationinterruptionlevel/critical. 13 healthkit/hkworkoutsession. 14 healthkit/hkmetadatakeysyncidentifier. 15 watchconnectivity/wcsession/isreachable. 16 watchconnectivity/wcsession/sendmessage(_:replyhandler:errorhandler:). 17 healthkit/hkworkoutsession/startactivity(with:), and healthkit/hkworkoutbuilder/begincollection(withstart:completion:). 18 https://developer.apple.com/design/human-interface-guidelines/privacy.
