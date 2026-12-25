# Design: R-1288, the first group of polish

Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`. Code read at commit 2ca7e0935. The words are in the table "Texts and functions that change" of proposal.md (T1 to T18, F1 to F7); that table wins.

## The one file with motion values

New `src/theme/motion.ts`, pure numbers, no import. `src/theme/tokens.ts` gets `export { motion } from './motion'` in place of its own object, so each old import still works.

```ts
export const motion = {
  fast: 160, base: 240, slow: 380, big: 900,          // ms
  easeOut: [0.215, 0.61, 0.355, 1] as const,           // Easing.bezier(...motion.easeOut), RN Animated and Reanimated
  spring: { damping: 18, stiffness: 180, mass: 0.9 },  // Settle: as today
  pop: { damping: 18, stiffness: 420, mass: 0.7 },     // only for success
  press: { scale: 0.97, tick: 0.94, inMs: 50, outMs: 160, listWaitMs: 60, tint: 0.06 },
  tick: { scale: 1.14, upMs: 90, downMs: 150, runMs: 240, offMs: 120 },
  rest: { inMs: 240, inY: 24, outMs: 200, outY: 16, beatScale: 1.06, beatMs: 160, beatFrom: 3 },
  finish: { cardMs: 240, tickDelay: 160, tickFrom: 0.4, countDelay: 240, countMs: 600, countFrom: 0.7, countStepMs: 50, arrowDelay: 700, arrowMs: 180, arrowY: 6, dotDelay: 900 },
  bar: { delay: 80, ms: 300, wordsMs: 160, wordsFrom: 0.6, wordsY: 3 },
  beaten: { wordsMs: 200, wordsFrom: 0.4, wordsY: 6, iconDelay: 80, iconFrom: 0.5, iconTop: 1.2, iconUpMs: 140, iconDownMs: 180 },
  record: { cardMs: 220, medalDelay: 120, medalTurn: -20, rowDelay: 300, rowMs: 320, rowTop: 1.2, confettiMs: 900, pieces: 20, fallMin: 0.3, fallMax: 0.55, delayMax: 120 },
  checkIn: { from: 0.4, lineDelay: 100, lineMs: 240, ringDelay: 200, ringMs: 500, ringTo: 1.8, ringFrom: 0.35 },
  button: { workingAfterMs: 400, slowAfterMs: 4000, wordsMs: 120, savedMs: 1000 },
  opening: { laterOutMs: 160 },
} as const;
```

Guard: new `test/theme/oneMotionFile.test.ts` reads the files of this change as text and fails on a number after `duration:`, `delay(`, `damping:` or `stiffness:`. The old `TICK_POP` (1.3, for the effort sheet) and `OPENING_MS` keep their own place; the guard names them as the only two exceptions.

Rules for every movement: only `transform` and `opacity`; the native driver (RN Animated) or the UI thread (Reanimated); the state is saved first and the movement starts after it; `pointerEvents="none"` on each layer that only moves; `useReduceMotion()` true gives the final picture in the first frame, and the buzz stays; the first draw of a row or card never plays; a second tap stops the running movement and goes on from where it is.

## Buzz (idea 1)

`src/lib/haptics.ts` is the one place. `tap`, `thud`, `success`, `warn` keep their names. The iPhone keeps its calls.

| Name | Android | When the phone is older |
|---|---|---|
| `tap` | `performAndroidHapticsAsync(Virtual_Key)` | the same (all versions) |
| `thud` | `Confirm` when `Platform.Version >= 30` | `impactAsync(Medium)` as today |
| `warn` | `Reject` when `Platform.Version >= 30` | `notificationAsync(Warning)` as today |
| `success` | as today | as today |

The choice is a pure function `androidBuzz(kind, version)`, so a test covers it. No number-step buzz here: M12 is another group.

## A. The set tick (change 5, M1, idea 3 for the workout page)

- `src/tracker/components/SetRow.tsx`, tick at the end of the row. Open: no icon, `backgroundColor: color.surface`, `borderWidth: 2`, `borderColor: color.borderStrong`. Done: as today, and the box colour changes in the first frame. Size and place stay. The spoken label and `testID` stay.
- `onPress`: `onTick()` first, then the buzz: `thud()` for a tick, `tap()` for an untick, nothing when the store says that this tick made a record (the record card buzzes). A tick that is refused because a number is missing: `warn()`, no movement.
- `rowBg` stays opaque (`color.surface`), because the row covers the swipe buttons. A new layer over it, `rgba(12,163,12,0.12)`, `borderRadius: radius.sm`, inside a box with `overflow: 'hidden'`: `translateX` from the row width to 0 in `tick.runMs`; untick: opacity to 0 in `tick.offMs`.
- `popScale` is shared: effort sheet 1.3 (as today) wins over 1.14 when both come from one tap. It plays when `set.done` changes from false to true after the first draw, also for a tick from the watch.
- Press: new shared `src/components/ui/PressTint.tsx`: `{ onPress, style, children, kind: 'row' | 'icon' | 'button', inList?: boolean, ...PressableProps }`. `row`: a tint of `press.tint` of the text colour, no scale; `icon`: opacity 0.6; `button`: scale 0.97. In at most `press.inMs`; in a list it waits `listWaitMs`; out `outMs`. The buzz stays on `onPress`. In this package it replaces the bare `Pressable` in `SetRow.tsx` and `ExerciseLogCard.tsx`.

## B. The rest bar (change 7, M2, idea 8)

- `src/tracker/components/RestTimerBar.tsx`. Clock text `type.size.h3` becomes 24 with `fontVariant: ['tabular-nums']`; the word "Resting" stays at `type.size.sub`. The line under it: `inUseBarHint(auto, kit)`, one row. `inUseClockHint` stays for the spoken hint.
- `src/tracker/lib/inUse.ts`: `autoShort: 'In use: on'`, `inUseBarHint(autoOn, kit)` returns it when on, and the tap line of today when off.
- Colour layer: full width, `transform: [{ translateX }]`, RN `Animated.timing`, `Easing.linear`, `useNativeDriver: true`, for `endsAt - now`. Not Reanimated: that would do layout work on each frame. −15 and +15: `base` ms to the new place, then linear again. App to the front: start again from the time that is left.
- `useRestRemaining` sets state only when the whole second changes. `restDone.ts` and `restDoneRun.ts` are not touched; the end of the rest comes from the timer, never from the movement.
- In: `rest.inMs`, `inY`. Out: `rest.outMs`, `outY`. `MachineInUse` and the question sheet stay outside the moving view. The beat in the final 3 seconds is on the clock text only.
- `tabular-nums` also: the workout clock, the totals box, the kg and reps columns of `SetRow.tsx`, `AnimatedNumber.tsx`, `KgHeroCard.tsx`. At 360 wide and font 1.3 the set row must keep each digit; if a column cuts, that column stays as today.

## C. Join and the first page (changes 1, 2, 3)

- `src/onboarding/components/JoinQuiet.tsx`. The last block (`join-quiet-go` and "Verify later") leaves the scrolling part. `JoinQuiet` owns its layout: a `flex: 1` view with its own `ScrollView` (the form, and the Hindi video row as its last thing) and the button block under it. New prop `scrollRef`. In `src/onboarding/components/WelcomeScreen.tsx` (three uses: 1039, 1073, 1085) the quiet form stands in place of the `ScrollView` of line 910, inside the same `KeyboardAvoidingView` (909), never inside a second scroll. In `src/shop/InviteScreen.tsx:512` the `Screen` gets `scroll={false}` while the quiet form shows. The keyboard lifts the button block on both phones; when less than 200 of height is left above it, "Verify later" hides while the keyboard is open and comes back after it. Logo 48 (was 64), title one size smaller.
- Phone error: `JOIN_VERIFIED_WORDS.phoneError` (`src/onboarding/joinVerified.ts:14`) gets the words T2 and shows under the phone box, not in `VerifyTapButton`. Red border, scroll into view, focus, `warn()`. Other errors stay at the button.
- `src/onboarding/components/SignFirst.tsx`: three lines with small icons in the empty middle, 48 high at most each, gone when the window has less than 560 of height, so the sign-in buttons stay in view. The third line replaces the grey sentence. "Your trainer's workouts on your phone" shows only when the gym has that feature on; else two lines.
- `GoogleG` in `WelcomeParts.tsx`: new prop `brand?: boolean`; true gives #4285F4, #34A853, #FBBC05, #EA4335 to the four paths. Used on the white button only.

## D. Check-in (change 17, M8, idea 4)

- New `src/components/ui/SuccessMark.tsx`: `{ play: boolean; ring?: boolean; size?: number }`. Circle 96, `color.good`, white tick with `strokeDashoffset` as in `RingGauge.tsx`. `play` false draws the final picture.
- `src/shop/CheckInScreen.tsx`, state done: mark, headline "You're checked in", line `<time> at <gym>`, the count (T10), then the "not active" box directly under the time when `planOk === false`. The buttons go to the bottom. Already checked in: no movement, no buzz, and the sentence of today stays ("You were already checked in at … today. Nothing more to do.").
- `src/shop/checkIn.ts`: `doneHeadline()` returns "You're checked in"; new `doneTime(a)`; `doneDetail` stays for the already-in case and for the name of the member.
- The count comes from the membership answer that the Gym tab reads (`visitsThisMonth`, `src/shop/membership.ts:270`). If it is not there after 2 seconds, the line does not show; it never holds the page.
- State working: the ready card stays. New `src/components/ui/WorkingButton.tsx`: `{ label, workingLabel, slowLine, busy, onPress, testID }`. 0 to 400 ms pressed look only; then a small spinner and the working label; after 4 s the slow line. A second tap does nothing. `CheckInScreen` uses it here; the other places of idea 4 (join, Edit profile, body weight, photos) use it in package H.
- Buzz: `success()` when the server says yes; `warn()` when the plan is not active.

## E. Finish page and record (change 11, M3, M4, M5, M6, idea 5)

- `src/tracker/services/kgHero.ts` does not change its rules. New pure `src/tracker/lib/finishHeadline.ts`: `finishHeadline(hero, records): { line, tone, plain }`. One lift with a record: "New record: <exercise>, <weight> × <reps>". More: `liftsUpText(n)` with a full stop. `plain` is `hero.lastLine`. No record: the hero of today.
- `finishAnswer` (`src/tracker/services/finishSummary.ts:200`) gets `opts.recordShown`; true leaves out its lifts part. The rule "no record on a first workout" (`withoutFirstWorkoutRecords`) comes before both.
- `KgHeroCard.tsx`: medal in place of the trend icon when a record shows. `AnimatedNumber` gets `from`, `durationMs`, `stepMs`; without them it does what it does today. One touch on the page ends the count. Played one time for each workout id.
- Idea 5: `goalLine(goal, done)` of `src/tracker/lib/upNext.ts` with the counts of `getWorkoutCounts`. New `weekLine(goal, done)`: at or over the goal "Weekly goal done: 3 of 3 workouts". The code counts days, so the line does not show when an earlier workout was finished on the same day. No goal: no line. The dots (at most 7) are drawn for a goal of 7 or less.
- M4: `ExerciseLogCard.tsx`, `target-bar-*`: full-width layer, `translateX`, the track is measured with `onLayout`. The `testID` stays. No play on the first draw.
- M5: when `kgLine.beaten` changes from false to true. `success()` one time, never together with a record.
- M6: `RecordToast.tsx` medal, `SetRow.tsx` small medal, `Confetti.tsx` values. The card keeps 6.2 seconds.

## F. Safe question, streak, warm line, chart (changes 9 and 13, ideas 6 and 12)

- `src/tracker/services/workoutStart.ts:84`: `askAboutOpenWorkout({ rest })` with `rest: 'start new' | 'edit this one' | 'log the past one' | 'start this one'`; the button is `Discard <n> set(s) and <rest>` when sets are done. With no set done: "Discard and start new", "Discard it and <rest>". `ConfirmSheet` gets `safeFirst?: boolean`: the cancel button is first as `PrimaryButton`, the other one second, red outline. Six callers: `useWorkoutActions.ts` (2), `calendar.tsx`, `routines/[id].tsx`, `routines/view/[id].tsx`, `session/pick.tsx`, `WorkoutRoutines.tsx`. Closing the sheet does what it does today. "You are editing a saved workout" keeps its words and also gets `safeFirst`.
- `src/app/calendar.tsx:136`: pure `streakCards(streak, total)` in `src/tracker/lib/streakCards.ts`. Weeks 0 and total over 0: T13. Rest days over 7: T14 with the date. No workout: as today.
- Idea 12: pure `warmLine({ firstName, daysSince, total, trainerPlan })` in `upNext.ts`: 14 days or more, total over 0, no plan from a trainer. No first name: "Good to see you. All your numbers are still here."
- `DateLineChart.tsx` gets `zeroBase?: boolean` and `openEnd?: boolean` (the final part dashed, open dot). Only `HistoryChartCard` on Profile gives them, and only when the period still runs. Body weight, measures, calories, protein, strength and lifts keep their scale.

## G. Pages, cursor, switch, Restore, opening (changes 24, 25, 27, M7, idea 9)

- `src/app/_layout.tsx:853`: `animation: 'default'`; `session/active`: `slide_from_bottom`; `session/finish`: `fade`. The four pages of `NO_SWIPE_BACK` keep `gestureEnabled: false`. The title rise in `Screen.tsx` on pages with a back arrow: R-1287 owns it; this change does not edit it.
- Android cursor: `colorAccent`, `colorControlActivated` and `colorControlNormal` stay out of `styles.xml` (one colour cannot follow a gym look). In place of it `cursorColor`, `selectionColor` (accent at 30%) and `selectionHandleColor` in the one shared `ScaledTextInput` (`src/components/ui/scaledText`), Android only, from `color.accent`. Task G1 first proves that the 43 files with a `TextInput` get this part; a file that does not gets it by import.
- New `src/components/ui/AppSwitch.tsx`: Android 52 × 32, knob inside, `color.accent` when on, `base` ms, `accessibilityRole="switch"`, touch area 48; iPhone: the `Switch` of the phone. Four places: `SettingRow.tsx:109`, `JoinQuiet.tsx:589`, `GymTalkScreen.tsx:352`, `TermsSheetParts.tsx:79`.
- `src/plan/planWords.ts:102`: `restoreNone` becomes title and text; `plus.tsx:236` calls `tell(title, text)`.
- Opening: a stored value `openingDay` (gym id and day). Same day: no hold, `laterOutMs`. Open workout: no opening. The welcome after a join does not read it.

## H. Quiet waits (ideas 2, 3, 4, 10, 11)

- `Skeleton.tsx`: light look plate `rgba(22,18,10,0.07)`, sweep `rgba(255,255,255,0.55)`; dark as today. R-1287 owns when the shapes come and go. If R-1287 lands first, this change edits only these two colours.
- `PressTint` on the other touch areas without an answer; page backgrounds get none.
- `src/lib/offlineLine.ts`: `useOfflineLine()` shows T17 after 2 seconds without internet and calls `onBack()` once when the internet is back. Used on the Gym tab and gym messages. Join, find a gym, payment and check-in keep their words.
- Import: `src/app/import/index.tsx:460` has the true count already (`onProgress(done, total)`). Text T18, at most 4 updates a second, never backwards. The final line reads the date of the first workout from the phone. The restore on a new phone (`welcomeBack.ts:40`) keeps its words: it gives no true total while it runs.

## Source of truth and refresh

The saved workout decides each look; a movement never holds a state. Counts of the week: `getWorkoutCounts`. Count of visits: the membership answer. No new request to the server.

## Android and iPhone

The same, except: Android gets the cursor, the switch and the short clicks; the iPhone keeps its own. Page changes come from each phone. `docs/ios/PARITY.yaml`: one line `android-click-and-switch`, ios `n-a`, reason: "The iPhone has its own switch, cursor and clicks."

## Dropped or changed after reading the code

- Change 5: the tick box is still as in the report. R-1154 did not change it.
- M4 and M5: R-1154 moved the box. The bar is a layer inside `target-bar-*`, and the words are in `kgLine.box`. The movement is planned on the new form.
- Change 6 is not here, so the bar keeps its height.
- Change 27 names three switches; there are four.
- Idea 11: "Couldn't load" on workout pages comes from the phone itself, not from the internet, so the new line is only on gym pages.

## Impact map

The impact scan has not run: it takes long on this laptop. Task 0.2 runs it. These rows come from a word search in the code, tests and flows.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| Tick in `SetRow.tsx` | a tick from the watch | still works: a tick from the watch | `r1288Tick.test.ts`, flow part `anim` |
| Tick in `SetRow.tsx` | the effort sheet | still works: the effort sheet | `r1288Tick.test.ts` |
| Tick in `SetRow.tsx` | the In use page | still works: the In use page | `machineInUse.test.ts` |
| Rest bar | the end of the rest | still works: the end of the rest | the rest parts on Android, `qa/ios-full-workout.yaml` |
| Rest bar | the lock screen card | still works: the lock screen card | the rest parts on Android |
| Rest bar | the rest on the watch | still works: the rest on the watch | the watch part |
| "Discard …" words | discard an open workout | still works: discard an open workout | `phase2PacketE.test.ts`, `phase2ReviewFixes.test.ts`, `uat-r.yaml`, `uat-v.yaml`, `v0260-g.yaml`, `v0290-l.yaml` |
| "Discard …" words | log a past workout from the calendar | still works: log a past workout from the calendar | `r1288OpenWorkout.test.ts`, `audit3-n.yaml` |
| "Discard …" words | start a routine | still works: start a routine | `uat-rel-r673-f-easy-week.yaml`, `uat-rel-r750-life-a.yaml`, `uat-rel-r750-swap.yaml` |
| "beat its best" | the monthly report | still works: the monthly report | `phase3-d.yaml`, `phase3-e.yaml`, `v0251-f.yaml` |
| "beat its best" | the Progress tab | still works: the Progress tab | `d05CountsRecords.test.ts` |
| Finish page | the share picture | still works: the share picture | `finishFlow.test.ts` |
| "Lighter than previous" | finish without a record | still works: finish without a record | `r147KgHero.test.ts`, `d05OneRuleGuard.test.ts`, `uat-rel-r344-b-line.yaml`, `uat-rel-r792-b-verdict.yaml` |
| "checked in at" | check-in from the poster | still works: check-in from the poster | `checkin-f2.yaml`, `checkin-f3.yaml`, `uat-rel-7-gym-checkin.yaml`, `uat-rel-14-pass-member.yaml`, `uat-rel-r781-a-card.yaml` |
| "checked in at" | check-in at a gate on the iPhone | still works: check-in at a gate on the iPhone | `ios-gate-qr.yaml`, `ios-slow-line.yaml` |
| "in a row" | a living streak | still works: a living streak | `streakCards.test.ts`, `historyChartReal.test.ts`, `phase3-d.yaml` |
| "in a row" | the Plus page | still works: the Plus page | `f462PlusStays.test.ts` |
| `DateLineChart` | the body weight chart | still works: the body weight chart | `r1288Chart.test.ts`, `phase3Progress.test.ts` |
| `DateLineChart` | the strength chart | still works: the strength chart | `r1288Chart.test.ts` |
| Backup sentence | sign in | still works: sign in | `signFirst.test.ts`, `r1057SignIn.test.ts`, `uat-rel-r1011-a-gym.yaml` |
| Backup sentence | cancel a sign-in | still works: cancel a sign-in | `uat-rel-r1011-b-cancel.yaml` |
| Join form | join from an invite link | still works: join from an invite link | `r1288JoinFooter.test.ts` |
| `OPENING_MS` | the welcome after a join | still works: the welcome after a join | `r1288Opening.test.ts` |
| `OPENING_MS` | verify with WhatsApp | still works: verify with WhatsApp | `waCheckPhase.test.ts` |
| `OPENING_MS` | the offer of the gym icon | still works: the offer of the gym icon | `gymIconOffer.test.ts` |
| `haptics.ts` | the buzz on the iPhone | still works: the buzz on the iPhone | `haptics.test.ts` |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| New member | The join buttons fixed, the message at the box, the first page with three lines | Join, verify later |
| Member in a workout | The tick, the rest bar and the record answer | As today |
| Gym member, plan active | The big green tick and the count | As today |
| Gym member, plan not active | The tick without ring and the box "not active" | Go to the desk |
| Member with "less motion" | The final picture | As today |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Check-in | The desk | The visit, as today | As today | Within 10 seconds, as today |
| Tick a set | The watch | The next set | Through the phone | Within 2 seconds, as today |
| Join | The gym | The request, as today | As today | As today |

## Risks

1. **The keyboard covers the fixed join button.** It blocks a new member. Proof on Android (font 1.3, large display) and on the smallest and largest iPhone before anything else of package C.
2. **Long movement on a cheap phone.** The rest colour runs for minutes. The native driver moves it; a weak test phone (2 GB) shows it in a video, with the count of slow frames.
3. **Many flows read changed words.** Each package changes its flows in the same commit and tries them first on `lab/`.
4. **The short click on Android can be too weak, or silent** when touch vibration is off. A cloud phone cannot feel it. Only a real phone can.
5. **R-1287 edits `Screen.tsx`, `_layout.tsx`, `HeroCard.tsx` and `Skeleton.tsx` too.** Task 0.3 says who lands first.
