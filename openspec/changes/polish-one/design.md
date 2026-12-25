# Design: R-1288, the first group of polish

Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`. Code read at commit 2ca7e0935. The words are in the table "Texts and functions that change" of proposal.md (T1 to T19, F1 to F10); that table wins.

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

### C.1 The page and its button block

`JoinQuiet` stands on two pages: the welcome (`src/onboarding/components/WelcomeScreen.tsx`) and the page that a gym's QR code opens (`src/shop/InviteScreen.tsx`). The rule for both: **the page gives the room for the keyboard, `JoinQuiet` fills what is left.**

`src/onboarding/components/JoinQuiet.tsx` draws one frame in each of its states (loading, offline, failed, none, form, verified):

```tsx
<View style={{ flex: 1 }} onLayout={/* frameH */} testID={/* form and verified only, as today: the phone tests wait for this name to know that the form is back */}>
  <ScrollView ref={scrollRef} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
    contentContainerStyle={{ flexGrow: 1, gap: space.lg, paddingBottom: space.lg }} /* onLayout: viewH, onScroll: offsetY, scrollEventThrottle 32 */>
    {/* head, name and phone card, captions, benefits card, 18+ box, "Not your gym? Other ways to start", then the video row as the last thing */}
  </ScrollView>
  {/* only in form and verified: the button block */}
</View>
```

- States without the block (loading, offline, failed, none) have `paddingBottom: space.xxl + usePinnedBarEnd()` in the scroll and keep their words and buttons. Their `testID`s stay.
- The button block, from top to bottom: a line of 1 (`borderTopWidth: 1`, `borderColor: color.border`, `paddingTop: space.sm`), the sharing line (C.2), the button `join-quiet-go` with its error above it as today (`VerifyTapButton`), "Verify later" (`join-quiet-later`) as today. `gap: space.xs`. `paddingBottom` is `usePinnedBarEnd()` with the keyboard closed and `space.sm` with it open.
- The page keeps the phone's bottom bar clear through that number only. No other bottom room: in `InviteScreen` `<BubbleRoom />` is drawn only when the page scrolls.
- "Not your gym? Other ways to start" stays in the scrolling part. At the end of the scroll the whole line, 48 high, is above the block, so it never lies under the phone's bottom bar.
- Logo, photo and first letter: 48 (were 64); the picture in the logo tile 39 (was 52), the letter 22 (was 28). Title: `type.size.h2` (was `h1`).

`WelcomeScreen.tsx`: the three uses (lines 1039, 1073, 1085) leave the `ScrollView` of line 910. In their place, inside the same `KeyboardAvoidingView` (909):

```tsx
const before = (!started && ((view === 'phone' && phoneOn) || view === 'gym' || view === 'bring')) || (joinVerifyShown && joined != null);
const quietHere = !before && !started && shownJoinView === 'quiet' && !!quietCode;
const backHere = !before && !quietHere && !started && back && !quietCode && !joined && pastSignIn;
const backForm = backHere && (backFind?.route?.kind === 'verified' || (backFind?.route?.kind !== 'taken' && !backVerifyShown));
// quietHere or backForm: <Animated.View key="quiet" or "backFind" entering={as today} style={{ flex: 1, paddingTop: space.lg }}><JoinQuiet …/></Animated.View>
// else: the ScrollView of today with every other view, unchanged
```

`InviteScreen.tsx:512`: `const quietShown = (quietVerified || quietFresh) && !!code && look.state === 'found' && hydrated && !opening && !shownProgress;`. `<Screen scroll={!quietShown} …>`; when `quietShown`, `JoinQuiet` stands inside `<KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>`. `Screen` itself makes no keyboard room when it does not scroll (`Screen.tsx:282`), so this view is needed on the iPhone. On Android `KeyboardRoom` makes the room for the whole app. `useTypingRoom` is never used inside this view (two rooms for one keyboard).

### C.2 The sharing line in the block

- Left the words T19 (`type.size.sub`, `color.inkSecondary`, `flex: 1`, at most 3 lines), right the link "Change" (`TextLink`, spoken "Change additional benefits", `testID="join-quiet-benefits-change"`). Row `minHeight: 48`. `testID="join-quiet-benefits-line"`.
- Pure `sharingLine(choice, keys)` in new `src/onboarding/joinBlock.ts`: the names of the shown benefits that are on, in the order trainers, machines, messages: "Trainer coaching", "live gym crowd", "gym news"; the first one starts with a capital; joined with ", " and " and "; then " is on." for one, " are on." for more. None on: "Additional benefits are off."
- It shows in form and verified, also with the keyboard open, and it changes in the same frame as the switches. It never goes away, so the block does not jump.
- "Change": `Keyboard.dismiss()`, then the page scrolls to the card "Additional benefits". No switch changes, and the list stays open or closed as it was. While the page waits (`wait`) the link still scrolls; the switches are off as today.
- The card, its switches and "Review benefits" stay as they are.

### C.3 Words at the place of the mistake

- Pure `scrollToShow({ top, bottom, viewH, offset })` in `joinBlock.ts`: `null` when `top - space.md >= offset` and `bottom + space.md <= offset + viewH`; else `Math.max(0, top - space.md)`. Four places are measured with `onLayout`, each as its top in the page (the top of its card added): `name` (both boxes), `phone` (the row with its error), `benefits` (the card), `terms` (the 18+ box). `show(place)` calls `scrollRef.current?.scrollTo({ y, animated: !reduced })`.
- Phone error: new state `phoneError`. Wrong number: `phoneError` gets `JOIN_VERIFIED_WORDS.phoneError` (T2, `src/onboarding/joinVerified.ts:14`) when `onLater` is there, else `typed.error` as today. It stands in the phone card under the box (`InlineError`), the row gets a border of 1 in `color.criticalText` (transparent before, so nothing moves), `show('phone')`, the cursor goes in the box, `warn()`. Nothing is sent. Typing or a new tap takes it away. The general words (`error`, `storeError`) keep their two places.
- Missing name: as today, and `show('name')`.
- Missing 18+ tick: the words of today at the button (`AGREE_NEEDED`), and `show('terms')`. When the box comes only now (`terms.ask` was still unread), a ref `termsWanted` is set and the box's `onLayout` calls `show('terms')`.
- The box with the cursor stays in sight: `onFocus` of first name, last name and phone notes the place, `onBlur` clears it, and each new height of the scrolling part calls `show(place)`. This covers the opening keyboard and a block that grows, on both phones.

### C.4 "Verify later" when there is little room

Pure `laterShown({ keyboardOpen, namesLater, frameH, blockH })`: `true` when the keyboard is closed, or `namesLater` (`phoneError` is on screen), or `frameH - blockH >= 200`. `blockH` is the height of the block when "Verify later" was last drawn in it. Nothing else in the block ever hides. The keyboard state is new `useKeyboardOpen()` in `src/components/KeyboardRoom.tsx`: Android `useKeyboardFrame() != null`, iPhone `keyboardWillShow` and `keyboardWillHide`.

### C.5 The line "No internet" goes when the internet is back

- Which lines: `findProblemWords('OFFLINE')` ("No internet. Connect and try again.") and `joinErrorText` for kind `offline` ("No internet. Try again when you're online."). No other words are ever taken away.
- Pure `offlineLine({ seen, offline })` in `joinBlock.ts` gives `{ seen, drop }`: an offline event gives `seen: true, drop: false`; an online event gives `seen: false, drop: seen`. `JoinQuiet` keeps `seen` in a ref. It feeds it each event of its `NetInfo` listener, and one `readNet()` when one of the two lines comes on screen. `drop`: `setError` and `useGymFirst` lose the line only when it is one of the two.
- When the phone never said "offline" (Wi-Fi that is connected but dead), the line stays until the next tap: it is still true.
- It never joins by itself: she taps the button.

### C.6 The first page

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
- **A past workout that is being logged** has its own words since R-1292 (branch `build/night-apps-3`, `openWorkoutQuestion` in `workoutStart.ts`): "You are logging a past workout", "It is not saved yet. Resume it, or discard it and go on. Discarding deletes its 2 sets." (nothing ticked: "Discarding deletes what you typed."), "Resume logging". This change keeps those words, all of them, and only gives this question `safeFirst`. Task F1 starts after R-1292 is in this branch.
- `src/app/calendar.tsx:136`: pure `streakCards(streak, total)` in `src/tracker/lib/streakCards.ts`. Weeks 0 and total over 0: T13. Rest days over 7: T14 with the date. No workout: as today.
- Idea 12: pure `warmLine({ firstName, daysSince, total, trainerPlan })` in `upNext.ts`: 14 days or more, total over 0, no plan from a trainer. No first name: "Good to see you. All your numbers are still here."
- `DateLineChart.tsx` gets `zeroBase?: boolean` and `openEnd?: boolean` (the final part dashed, open dot). Only `HistoryChartCard` on Profile gives them, and only when the period still runs. Body weight, measures, calories, protein, strength and lifts keep their scale.

## G. Pages, cursor, switch, Restore, opening (changes 24, 25, 27, M7, idea 9)

- After the first part of R-1287 is on main: `src/app/_layout.tsx:853`: `animation: 'default'` in place of `fade_from_bottom`; `session/active`: `slide_from_bottom`; `session/finish`: `fade`. The four pages of `NO_SWIPE_BACK` keep `gestureEnabled: false`. The title rise in `Screen.tsx` on pages with a back arrow: R-1287 owns it; this change does not edit it.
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

## Order with smooth-loading (R-1287)

1. The films of R-1287 that show the app of today ("before"). They hold no code of this change.
2. The first part of R-1287, with its "after" films.
3. This change, packages A to H.
4. The second part of R-1287.

| Place | What R-1287 leaves | What this change does then |
|---|---|---|
| Page change, `src/app/_layout.tsx` | Its first part keeps `fade_from_bottom` | G3 puts the page change of the phone in its place. The second part of R-1287 keeps that |
| Gym opening, `src/app/_layout.tsx` | `openingDraft` says that a saved workout is being opened | "Open workout: no opening" reads `active` or `openingDraft`, never the state "not known yet" |
| "Good to see you" (T15), `workout.tsx` | One first view with `WorkoutFirst` | T15 is worked out from the values of `WorkoutFirst` and shows in the same update. It never comes in later, so it never pushes Start |
| Gym tab without internet (T17, F7) | Late cards wait for the next visit | "The internet is back" counts as a visit |
| `WorkoutRoutines.tsx` | New props | Only the question about the open workout changes |
| `Screen.tsx`, `HeroCard.tsx` | The entrances are gone | This change does not edit these two files |
| `Skeleton.tsx` | When the shapes come and go | Only the two colours of the light look |
| `src/app/session/finish.tsx`, Profile, `calendar.tsx`, `routines/[id].tsx`, `routines/view/[id].tsx` | Not touched in the first part | This change edits them first; the second part of R-1287 builds on it |

## Impact map

The impact scan ran on 25 Dec 2026 for the four files of the join page and its words. For the other packages the rows come from a word search in the code, tests and flows; task 0.2 runs the scan for them.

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
| Join form | join from an invite link | still works: join from an invite link | `r1288JoinFooter.test.ts`, `heldAppResume.test.ts`, `uat-rel-r1023-a-join.yaml`, `ios-r1023-join.yaml`, `ios-r917-join.yaml` |
| Join form | the number that she verified a moment ago | still works: a number that is verified already | `keptProof.test.ts`, `uat-rel-night-g-found-join.yaml` |
| Join form | welcome back on a new phone, without a gym code | still works: welcome back on a new phone | `r1061BackNoCode.test.ts`, `uat-rel-night-d-comeback.yaml` |
| Join form | the page after WhatsApp was opened | still works: the page waits for WhatsApp | `verifyTapPages.test.ts`, `uat-verify-tap-answers.yaml`, `ios-verify-tap-answers.yaml` |
| Join form | "Verify later" and the remembered name | still works: verify later | `pendingGymDoor.test.ts`, `uat-gym-tab-join.yaml`, `ios-gym-tab-join.yaml` |
| Join form | the page without internet | still works: the join page without internet | `joinQuietNetBack.test.ts`, `uat-rel-r1023-c-offline.yaml` |
| Join form | the video in Hindi | still works: the video row on the join page | `helpVideoPlaces.test.ts` |
| `WelcomeScreen.tsx` | the phone sign-in | still works: the phone sign-in on the welcome | `phoneSignIn.test.ts`, `uat-rel-f203-phone-sign-in.yaml` |
| `WelcomeScreen.tsx` | typing a gym code | still works: typing a gym code on the welcome | `welcomeGym.test.ts`, and a picture of that page with the keyboard open (task C2; no phone test types a code there today) |
| `WelcomeScreen.tsx` | setup steps | still works: the setup steps of the welcome | `uat-1a-signup.yaml` |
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

1. **The keyboard covers the fixed join button.** It blocks a new member. Proof on both pages: Android with the owner's phone settings (font 1.3, large display) and the iPhone SE (3rd generation), before anything else of package C.
2. **Long movement on a cheap phone.** The rest colour runs for minutes. The native driver moves it; a weak test phone (2 GB) shows it in a video, with the count of slow frames.
3. **Many flows read changed words.** Each package changes its flows in the same commit and tries them first on `lab/`.
4. **The short click on Android can be too weak, or silent** when touch vibration is off. A cloud phone cannot feel it. Only a real phone can.
5. **R-1287 edits `Screen.tsx`, `_layout.tsx`, `HeroCard.tsx` and `Skeleton.tsx` too.** The section "Order with smooth-loading" says who lands first and what each one leaves.
