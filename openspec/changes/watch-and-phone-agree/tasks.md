# Tasks: watch-and-phone-agree

Read design.md first. It holds the code and the short names WEAR, WEARTEST, REST, RESTTEST and JS. A code like D2 is the start of a
scenario title in `specs/watch-workout/spec.md` (D, S, R, P, G, N) or `specs/watch-phone-link/spec.md` (L). Quote the full title in
verify.md. Cards: R-1160 (item 59), R-1161 (item 58), R-1162 (item 220). The change `watch-first-sets` (R-1163, R-1164) starts from main
after this one.

Rules for every task: no Gradle and no full vitest on the laptop. Push to `lab/watch-and-phone-agree` and start
`gh workflow run wear-build.yml --ref lab/watch-and-phone-agree` for Kotlin and `gh workflow run ci.yml --ref lab/watch-and-phone-agree` for TypeScript (a lab push
starts neither). These tests read the Kotlin files as text, so read them before a Kotlin change and keep the text they look for:
watchOpen.test.ts, watchNextSet.test.ts, watchBridge.test.ts, watchDiag.test.ts, liveCard.test.ts, d66TimedWork.test.ts. Frozen:
`src/engine/*`, `src/db/schema.ts`. `JS/restDone.ts` and `JS/restDoneRun.ts` do not change here. No word on a screen changes.

## 1. Watch app: Done keeps the set (apps/mobile, card R-1160) - FIRST

- [ ] 1.1 Move without a change in behaviour. (a) Create `WEAR/SetSender.kt` with the class and constructor of design.md section 2, but with
  the OLD bodies of `MainActivity.doneTapped` and `MainActivity.sendSet`: `send` reads `snapshot()` again for the row, entry, title and
  numbers, and `doneAt` is a private field of the class; `awake` is never called and `onStop` does nothing. `MainActivity` calls
  `sender.doneTapped()` and `sender.send(rpe)`; its `startRest` is `{ sec, at -> WatchState.startLocalRest(this, sec, startedAt = at) }`, `transmit` is
  `{ row, cb -> WatchActions.logSet(this, row, cb) }`, `notSaved` is `{ why -> notSaved(why) }`. (b) In `WEAR/WatchSync.kt` move the
  `PATH_REST` branch of `apply`, unchanged, into `internal fun rest(ctx: Context, m: DataMap, seq: Long)`, as `workout` is today. Proof: WatchLogTest,
  WatchR674Test and WatchR689Test stay green.
- [ ] 1.2 Create `WEARTEST/FakePhone.kt`: a class that plays the phone. `workout(...)`, `rest(...)` and `restGone(ended)` build a `DataMap` with
  exactly the keys of `WearSync.workout`, `WearSync.rest` and `WearSync.restGone` and hand it to `WatchSync.workout` and `WatchSync.rest`. `sent` is the list of
  rows it got from the watch. `tick(setKey)` marks a set and names the next row in a new workout item. A Done for a ticked set changes
  nothing and is kept in `ignored`, as the real phone does. A constructor flag `old = true` leaves out `link`, `workoutStart`,
  `openOnWatch` and the workout-level `ringThroughDnd`.
- [ ] 1.3 Create `WEARTEST/SetSenderTest.kt` (Robolectric, `snapshot = { WatchState.snapshot }` after the main looper is idle, a clock that the
  test moves). First test `oldCodeSendsTheNextSet`. It holds the fault as it is today, so it is green on the old code: the phone names
  set 2 of 4 (60 kg, 8 reps, effort on) and set 3 (62.5 kg, 6 reps) after it. Done at 0 s. At 2 s the phone ticks set 2 and starts its rest.
  At 4 s the question closes with effort 8. Assert: one message, and it names set 3 with 62.5, 6 and 8; set 3 is ticked in `FakePhone`. Scenario D2.
- [ ] 1.4 Commit 1.1 to 1.3 alone, push to `lab/watch-and-phone-agree`, start wear-build.yml. Proof: green, so the wrong set was really sent by the
  old code. Write the run id here: run ______. If this test is red, the fault is not as we read it: stop and report.
- [ ] 1.5 Now the fix: put the bodies of design.md section 2 in `SetSender`, add `HeldSet` and, in `WEAR/WatchLog.kt`, `LogUi.held`, `LogMath.workoutOf`,
  `LogFlow.hold`, `heldNow`, `sameWorkout`, `startsOwnRest`, `closed` and the `held = null` in `LogFlow.sent`. `WatchState.Snapshot` gets the last field
  `workoutStart: Long = 0L`; `read` fills it from the saved key `workoutStart` (task 3.1 writes it; until then it is 0). Delete `doneAt` from
  `MainActivity`. Replace the test of 1.3 by `theSetTickedOnThePhoneDuringTheQuestionIsTheOneThatIsSent`, the same steps: one message, for set 2
  with 60, 8 and effort 8; no message for set 3; set 3 is not ticked; `startRest` was not called; the phase is not NOT_SAVED. Scenarios D1, D2.
- [ ] 1.6 `MainActivity`, the screen goes away (design.md section 2, "The screen goes away"): the lock `doneLock`, `awake`, and in `onStop`, before
  `super.onStop()`: `if (isChangingConfigurations) keptLogUi = logUi` and `sender.onStop(isChangingConfigurations)`. The timer of the effort question calls
  `sender.send(null)` as today. Proof: `watchContract.test.ts` (task 2.6) reads these lines, and check `K-done-home` (task 4.2). Scenarios D8, D11, D12.
- [ ] 1.7 `EffortScreen` in `WEAR/LogScreens.kt`: the set line comes from `LogFlow.heldNow(ui.held, snap)` when `ui.held` is not null (design.md
  section 2). Proof: two new cases in `WEARTEST/WatchLogRenderTest.kt`, node with tag `effortSet`: `ui.held` = 60 kg and 8 reps and the snapshot names
  the next set with 62.5 kg and 6 reps: it says "60 kg × 8", not "62.5 kg × 6"; the snapshot names the same set with 10 reps: "60 kg × 10". The
  old effort picture does not change. Scenarios D2, D13.
- [ ] 1.8 More cases in `SetSenderTest`, each with the wrong thing that must not happen:
  - D3 `theEffortAnswerIsIgnoredByAPhoneThatTickedTheSet`: the message goes to `ignored`; the fake phone's set has no effort.
  - D4 `theLastSetTickedOnThePhone`: no Squat row is sent; `doneExercise` is "Bench Press", `doneSets` is 4.
  - D5 `thePhoneNamesAnEarlierSet`: the kept set is still sent, once.
  - D6 `theWorkoutIsClosedDuringTheQuestion`: nothing sent, no rest, phase IDLE, `LogBus.waiting` false.
  - D10 `anotherWorkoutIsOpenWhenTheQuestionCloses`: the item of a new workout (another `workoutStart`, other set keys) came at 2 s: nothing sent, no rest,
    phase IDLE, `savedAt` is 0. Once with `workoutStart` and once with `FakePhone(old = true)`, where only the row names the workout.
  - D7 `thePhoneIsAway`: `transmit` answers false; phase NOT_SAVED; `startRest` called once with the Done time.
  - D8 `theKeptSetSurvivesARebuild`: `onStop(rebuild = true)` sends nothing; a second `SetSender` with the same `LogUi` sends the same row,
    numbers and time, once.
  - D11 `theScreenIsClosedDuringTheQuestion`: `onStop(rebuild = false)` sends the set once, at once, with no effort and the Done time; a late timer
    `send(null)` and a second `onStop` send nothing more.
  - D12 `theWatchStaysAwakeUntilTheSetIsSent`: `awake(true)` at Done with the question; `awake(false)` after `transmit` answered, with yes and with no,
    and also when nothing is sent (D6). A set without the question never calls `awake(true)`.
  - D13 `aNumberTypedOnThePhoneDuringTheQuestionWins`: the same row comes with 10 reps: 60 and 10 are sent, not 60 and 8. With the reps set to 9
    on the watch before Done: 9 is sent, not 10. A box that he emptied on the phone changes nothing.
  - `aRestFromThePhoneAfterDoneIsKept`: the rest item came first and the row is still the old one; `startRest` is not called.
  - `doneTwice`: a second tap during the question sends nothing more. `aWarmUpGoesAtOnce`. `anEmptyWeightCannotBeSent`.
  Then run WatchR689Test, WatchR674Test, WatchLogTest and WatchLogRenderTest and do not change what they expect: they prove that a number typed
  on the phone before Done reaches the watch, and that the crown changes one number. Scenarios D9, N8.

## 2. Phone app: the link (apps/mobile, cards R-1160 and R-1161)

- [ ] 2.1 `REST/WearWire.kt`: add `nextSeq(saved, clock)`, `readLink(text): Pair<String, Long>?`, `linkText(id, seq): String`, `watchMode(signals, nowMs): String?`,
  `openAlso(seen, asked): List<String>` and the constants `MODE_NONE = "none"`, `MODE_APP = "app"`, `MODE_PLAIN = "plain"` (moved from WearSync), as in design.md
  sections 3 and 5. Tests in `RESTTEST/WearWireTest.kt`: clock forward, clock one day back, clock far ahead and back; bad text gives
  null; mode "app" for a version item without a capability; mode "app" for a log item without a capability; mode "plain" for no signal,
  not "app"; null when the capability question failed; `openAlso` never names a watch that is not connected or was asked already.
  Scenarios L10, L15, L16, L17, L18.
- [ ] 2.2 Create `REST/WearLink.kt` (design.md section 3). In `REST/WearSync.kt` `flush` takes `val s = WearLink.next(app)` and puts `seq` and `link`. Delete
  `lastSeq`, `nextSeq` and the unused import. Proof: `apps/mobile/test/tracker/watchContract.test.ts` (task 2.6) reads that `flush` writes both keys, and that
  the file is in `noBackupFilesDir`. Scenarios L10, L11, L12, L23.
- [ ] 2.3 `REST/WearSync.kt`: add `settings`, `setOpenOnWatch`, `setWorkoutStart`, `settingsChanged`; add the settings map to the item and to the key in `workout` and
  `workoutLocked` (design.md section 3). The item that closes a workout carries `workoutStart` too. Keep the line `watch next: ${now[1]} | ${now[4]} | ${now[2]}` as
  it is. `REST/RestCard.kt` `setRingThroughDnd`: inside `if (was != on)`, after the rest is sent, call `WearSync.settingsChanged(ctx)`. Scenarios L6, L7, L8, L9, L19, S8.
  With the phone app closed, OfflineTick's item goes the same way (`WorkoutCard.keep` calls `WearSync.workout`), so it carries the
  saved start time and switches. Proof: `apps/mobile/test/tracker/offlineTick.test.ts` stays green, and a new case in it reads `REST/OfflineTick.kt` and
  `REST/WorkoutCard.kt` as text: both reach the watch only through `WearSync`, never with a put of their own. Scenario N3.
- [ ] 2.4 `REST/WearSync.kt`: `probeWatch` and `openWatch` use the one rule (design.md section 5). `openWatch` keeps its signature, asks the capability's
  watches at once, then runs `WatchSignalRead(app, FIRST_READ_MS)` on the main thread and asks `WearWire.openAlso(...)`; it stops when `lock(ctx)` is no
  longer null at that moment. When the capability question fails, the full read still runs. Scenarios L15 to L18.
- [ ] 2.5 `REST/ForgeRestModule.kt`: add `Function("setWatchOpen") { on: Boolean -> ... }` and `Function("setWatchWorkout") { startedAt: Double -> ... }`, in the form of
  `setRingThroughDnd`, calling `WearSync.setOpenOnWatch(c, on)` and `WearSync.setWorkoutStart(c, startedAt.toLong())`. `JS/restCard.ts` (only these added calls): add
  `setWatchOpen?(on: boolean): boolean` and `setWatchWorkout?(startedAt: number): boolean` to the native interface, and `setWatchOpenNative(on)` and
  `setWatchWorkoutNative(startedAt)` in the form of `setRestRingThroughDnd`. `JS/workoutPresence.ts`: in `postLive`, after `if (key === last) return true;`, call
  `setWatchWorkoutNative(w.startedAt)` when it is not null; replace line 327 with the pattern of lines 330 to 340 for `useRestAlertPrefs` (send both
  switches now when `persist` is missing or has hydrated, else on `onFinishHydration`; clean up in the stop function); in `u4` also send
  `watchOpen` when it changes. Add the two new names to the `restCard` mocks in notifAudit.test.ts, oneNotification.test.ts,
  phase2RestPresence.test.ts and watchWorkoutSaved.test.ts. Tests in `apps/mobile/test/tracker/phase2RestPresence.test.ts`: a change of each switch is sent once;
  before hydration nothing is sent, so "on" is never sent for a saved "off"; the start time goes before the live card. Scenarios L6, L7, N6.
- [ ] 2.6 Create `apps/mobile/test/fixtures/watch-link-contract.json`: every key of both items, every message path, with writer, type, "absent means" and
  `since` ("0.81.0" or "this change"), from the spec scenarios L20, L21 and L22 and the key table in design.md section 3. Create
  `apps/mobile/test/tracker/watchContract.test.ts`: it reads `WearSync.kt`, `WearWire.kt` and `WatchSync.kt` as text and fails when (a) a key is written or read that the
  file does not name, (b) a key with `since` 0.81.0 is no longer written with its name and type, (c) `getCapability(CAP_WATCH_APP` stands
  outside `openWatch`, `watchDiag` and `WatchSignalRead.kt`, (d) the watch reads a setting (`s_...`) in `saveRest`, (e) the number of `AmbientDiag.note(` calls in WEAR is
  higher than in the commit before this change (count it once and write the number in the test), (f) `MainActivity.onStop` has no
  `sender.onStop(isChangingConfigurations)` or `doneLock` has no limit of `6_000L`. Scenarios D11, D12, L3, L4, L20, L21, L22, N5, N7.
- [ ] 2.7 Tests that hold the phone's set rules, green before and after. `apps/mobile/test/tracker/restDone.test.ts`: "a watch Done for a ticked set saves no
  numbers and no effort": `decideRestDone` with `log: { w: 60, r: 8, rpe: 9, unit: 'kg', at }` on a ticked set gives `{ do: 'already' }`, not `tick`; "a watch
  clock 15 minutes ahead does not lose the set": `at` of the request is the phone's now, `log.at` is now + 15 minutes; the answer is `tick`,
  and `watchRestStart(log.at, now, 90)` gives `now`. `apps/mobile/test/tracker/offlineTick.test.ts`: "the last set of the workout is placed by the plan":
  `livePlan` for one open set with numbers gives 2 steps, and the second one has `exKey` null. `RESTTEST/WearWireTest.kt`: `parseDone` reads the exact row
  that the new watch sends for the kept set, with `log.at`. Scenarios L1, L2, D3, N3.

## 3. Watch app: follow the link (apps/mobile, cards R-1160, R-1161, R-1162)

- [ ] 3.1 Create `WEAR/WatchLink.kt` (design.md section 3). `WEAR/WatchSync.kt`: `apply(ctx, item, fresh: Boolean)`, `rest(ctx, m, seq, fresh = true)`,
  `workout(ctx, m, seq, fresh = true)`; read `link`, `workoutStart`, and `openOnWatch` and `ringThroughDnd` only when `m.containsKey(...)`, else null.
  `refresh` passes false; `WEAR/ForgeListenerService.kt` passes true. `WEAR/WatchState.kt`: `onRest(..., link: String = "", fresh: Boolean = true)` and
  `onWorkout(..., link: String = "", fresh: Boolean = true, workoutStart: Long = 0L, openOnWatch: Boolean? = null, ringThroughDnd: Boolean? = null)` use `WatchLink.accept` and save `restLink` / `workoutLink`. A
  `workoutStart` above 0 is saved from an open and from a closed item. A dropped item logs `phone item dropped: <path> seq <seq> is not newer`.
  Create `WEARTEST/WatchLinkRuleTest.kt` for the pure rule, one line for each row of the table in design.md section 3. Scenarios L10 to L14, L23, G1.
- [ ] 3.2 `WEAR/WatchState.kt`: the settings of design.md section 3 (`s_ringThroughDnd`, `s_openOnWatch`; `startLocalRest` reads
  `prefs.getBoolean("s_ringThroughDnd", prefs.getBoolean("ringThroughDnd", false))`). Scenarios L6, L8, R3, R4.
- [ ] 3.3 `WEAR/WorkoutStarted.kt` and `WatchState.onWorkout`: the two tables and `cardDue` of design.md section 4. `onWorkoutBegan(ctx, startedAt: Long = 0L, switchOn: Boolean = true, alreadyOpen: Boolean = false)`. Add
  `WatchState.workoutStart(ctx)`. Log lines: `workout start: opening the watch app`, `workout start: not opened, switch off`, `workout start: not opened, same workout`,
  `workout start: not opened, finished or older workout`, `workout start: not opened, workout already open here`, `workout start: no card, the workout is closed`. The
  lines that exist in `open` stay. Scenarios S1 to S8, L9, G1.
- [ ] 3.4 `WatchState.clearOver` also calls `RestAlerts.overTapped(ctx)`; when `overAt` was above 0 it logs `rest over card removed`. Scenarios R1, R2.
- [ ] 3.5 `WatchState.recover`: one buzz for a rest that ended 0 to 5 seconds ago (design.md section 5), log `rest ended <n> ms before the restart: one buzz`.
  `RestAlerts.buzz` logs `rest buzz: through Do Not Disturb <on|off>` and calls `internal var onBuzz: (Boolean) -> Unit = {}` first, for tests only. Scenarios R5, R6, R7, G1.
- [ ] 3.6 `WEAR/WatchLayout.kt` `PhoneApp.missing(..., declared: Boolean = false)`, `WatchState.phoneAppDeclared` with `markPhoneAppDeclared` and `clearPhoneAppDeclared`, and
  `MainActivity.checkPhoneApp` (design.md section 5). `WatchSync.apply` calls `clearPhoneAppDeclared` only when `fresh` is true; `ForgeListenerService` calls it for
  `/forge/open`. Tests in `WEARTEST/WatchLayoutTest.kt`: declared and empty = missing; never declared but seen = not missing; not connected = not
  missing; with a workout open `ScreenSelector` does not give PHONE_APP_MISSING. Scenarios P1, P2, P3, P4, P5.
- [ ] 3.7 `MainActivity.qaWorkout` (works only on a test build of the watch system, as today): read `workoutStart`, `openOnWatch`, `ringThroughDnd` when they are in
  the JSON; with `eOn` true give `SetEntry(wOn = true, rOn = true, w = 60.0, r = 8, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 60)` in place of
  null; with `qaDone` true call `sender.doneTapped()` 500 ms after the item; and `delayMs` (0 to 10000): the call to `WatchState.onWorkout` then runs after that
  time with `applicationContext`. Proof: the cloud checks of task 4.2 use it; `SelfDim.testOs` still guards it.

## 4. Tests and UAT (apps/mobile, scripts, .github, cards R-1160 to R-1162)

- [ ] 4.1 Create `WEARTEST/WatchLinkTest.kt` (Robolectric, `FakePhone`, `ShadowAlarmManager.setCanScheduleExactAlarms(true)`, openings counted with
  `shadowOf(app).nextStartedActivity`, cards with the notification manager's shadow, buzzes with `RestAlerts.onBuzz`). For the age of a saved rest
  write the preferences `forgeai_watch` directly. Cases:
  - onRest: a rest sets the countdown; the same `seq` twice gives one; a rest 2 s over buzzes once; a rest 10 s over does not buzz;
    `ended` during a running rest buzzes once; a skip does not buzz.
  - onWorkout: S1 in both orders gives 1 opening, not 2; S2 gives 0 openings and no card 51003 after 5 s; S3 with and without the closed
    item gives a second opening; S4 gives 0; S5 gives 0; S6 gives 1; S7 with the switch off gives 0; L9 gives 1.
  - S8: message, then the closed item at 2 s: no card 51003 at 5 s. The closed item with this start first, then the message: 0 openings, no card.
    `FakePhone(old = true)`: message, then the closed item at 2 s: no card. An old closed item from yesterday, then the message: 1 card.
  - link: L10 and L11 for both items; L12 gives no second buzz; L13 with the old item's `seq` HIGHER than the new one's: the read-back is dropped and
    the new install's set stays; L14 applies the stored items; L23 follows the new phone, and the old phone's stored item is dropped.
  - settings: L6 (turning on in a workout opens nothing); L8; R3; R4 (never heard: not through Do Not Disturb).
  - P5: capability seen, then a new item, then two empty answers: not missing. P1: capability seen after the last new item, then a read-back of
    the stored item, then two empty answers: missing.
  - R1 card 51002 and `overAt` are gone; R2 both stay.
  - R5: `recover` twice and `onAlarm` for the same end give 1 buzz, and no `endsAt` is left; R6 gives 0; R7
    `aRunningRestComesBackAfterARestart`. R8 for `shiftRest` and `skipRest`, and both with no rest running.
  - L5 with `FakePhone(old = true)`: message then item = 1 opening; item then message = 1; a rest works; a watch-started rest after a
    phone rest with the switch on goes through Do Not Disturb.
  - `finishStillShowsWorkoutSaved` (N1) and `lockedItemWithNewKeysOpensNothing` (L19).
- [ ] 4.2 `scripts/ci/watch_keep_screen_uat.sh`, after check A and before "B: the workout is over": push items with
  `am start -n $ACT --es qaWorkout '<json>'` (the way watch_dim_aod_off_uat.sh does it), `delayMs` 3000, then `input keyevent KEYCODE_HOME`, then wait 10 s. For each case
  push a closed item first and give each push a higher `seq`.
  - `K-start-on` (S1): `openOnWatch` true, a new `workoutStart`: MettleUp is in front, or notification 51003 is there.
  - `K-start-off` (S2): `openOnWatch` false, a new `workoutStart`: neither, and the log has `workout start: not opened, switch off`.
  - `K-start-same` (S1): the first `workoutStart` again, `openOnWatch` true: neither.
  - `K-over-card` (R1): a saved rest that ends in 6 s, HOME, wait: 51002 is there; push the item with "Set 4 of 4": 51002 is gone.
  - `K-done-home` (D11), without `delayMs`: push `logFlow`, `eOn` and `qaDone` true and a `done` row with a `setKey`, wait 1.5 s, HOME, wait 2 s: the log has
    `set sent without effort: the screen closed` once.
  After these, put the workout state of check A back, with its old end time, so that check B still works.
- [ ] 4.3 `scripts/ci/watch_dim_uat.sh`, new check `R-restart` (R5): with the app stopped, save a rest that ends 0, 1 and then 2 seconds from now and start
  the app, until the log has `before the restart: one buzz` (3 tries). Then: this line is there once, `endsAt` is gone from the preferences,
  notification 51002 is there. If no try hits the 5 seconds, the result is INFO "not reached; WatchLinkTest proves it", never FAIL.
- [ ] 4.4 Second try-out: push everything to `lab/watch-and-phone-agree`, start wear-build.yml and ci.yml once each. Read the unit tests, the new checks on
  all 3 watches and the old checks (N2, dim rest). Look at the pictures: rest bright and dim, "Rest over", next set, effort. They look the same as
  in run 49168349819. Write the run id and the real extra minutes here: run ______, extra minutes ______. Fix all faults in one round.
- [ ] 4.5 Papers in the same commit (docs, not code):
  - `docs/ios/PARITY.yaml`: add `forge-rest.setWatchOpen, forge-rest.setWatchWorkout` to `functions` of `watch-link-phone-side`; add to the reason of `watch-app`: "It follows
    openspec/specs/watch-phone-link: settings as settings, a start time for each workout, a saved counter with an install id, and Done
    keeps the set." Scenario L0.
  - `docs/legal/data-flows.json`, row `watch-link`, `keep_for`: "on the phone as phone-local-db; on the watch until the workout is handed over; the
    two switch choices, the start time of the newest workout and a random link id stay on the watch until the watch app is uninstalled".
  - `docs/system-map/features.json`: name `REST/WearWire.kt`, `REST/WatchSignalRead.kt` and `REST/WearLink.kt` in F-phone-1212; `WEAR/SetSender.kt` in F-watch-106;
    `WEAR/WatchLink.kt` in F-watch-116. Update the text of F-watch-113 (one opening for each workout, follows the switch) and F-phone-631.
  - `docs/changes/R-825.json`: `status` "replaced by openspec watch-and-phone-agree". `docs/changes/R-824.json`: add to `waiting_for` "W2 is built by openspec
    watch-and-phone-agree, W1 by openspec watch-first-sets; the rest waits".
  - `PROGRESS.md`, "Waiting for release": "Your watch and your phone now agree. Done on the watch always saves the set you finished. The
    watch stays quiet at the start of a workout when you turn off 'Open MettleUp on my watch'." The release task runs these words through
    the member-words skill before a member reads them.
  - READY-FOR-MY-YES.md, one line: the next watch release and phone release carry this change; the 2-minute check comes after the release.
  - Send the main manager one line for the gap register: type "two devices act on the same thing at the same moment"; stage "list of
    user states in the plan"; case R-674.
- [ ] 4.6 Rebase on origin/main and push to `land/watch-and-phone-agree` as a new commit. Read ci.yml (vitest, type check) and the wear-build.yml run started by hand on this
  branch. Proof: both green, run ids here: ______, ______.
- [ ] 4.7 Phone runs for the neighbours, through `scripts/ci/qa_dispatch.py`: the part that runs `apps/mobile/qa/run-device-qa.sh` with the notif.py checks, and the
  flow `apps/mobile/qa/uat-rel-r355-a-last-set.yaml`. They prove N4 and the log line "watch next". No iPhone run: no iPhone code path changes, and the two new
  JS calls do nothing without the native module (`phase2RestPresence.test.ts` covers this with a module that lacks them).
- [ ] 4.8 Review by a fresh helper at high effort: the whole diff against design.md, the frozen files, and the questions "can the watch open
  twice, never, or ignore the phone for ever?" and "can a finished set get lost?". Fix every real finding.
- [ ] 4.9 A fresh agent at high effort runs openspec-verify-change and writes `verify.md`: one row for each scenario with its exact title, built
  or not, the proof (run id, test name or picture) and PASS. The points of "What stays unproven in the cloud" stand in it as
  "not proven: needs a real watch", with the owner's 2-minute check copied from design.md. No version number and no tag in this change.

## Open from build
