# Design: R-1288, the first group of polish

Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`. Code read at commit 2ca7e0935. The words are in the table "Texts and functions that change" of proposal.md (T1 to T20, F1 to F12); that table wins.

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

**One tap, one buzz.** `afterTick(exKey, setKey, watchAt?)` in `src/tracker/services/tickFollowUp.ts:32` returns `boolean`: `true` only in the branch `if (hit)` (it has buzzed with `success()`), `false` at each other end, also at the two early returns. `restDoneRun.ts:360` and `ExerciseLogCard.tsx:1429, 1499` do not read the value and are not changed for it. In `SetRow.tsx` `onTick` returns `'missing' | 'undone' | 'done' | 'record'`; `'record'` when `afterTick` gave true. The box (`SetRow.tsx:685`) then buzzes: `'done'` = `thud()`, `'undone'` = `tap()`, `'record'` and `'missing'` = nothing more (`warn()` is in `onTick` already, `:348`). The green words of the target box have no buzz of their own: the buzz of the tick is the answer.

**The phone's own setting.**
- Android: `performAndroidHapticsAsync` uses `View.performHapticFeedback`, which follows the system setting for touch feedback (`HAPTIC_FEEDBACK_ENABLED`) and needs no permission. Source: developer.android.com/develop/ui/views/haptics/haptic-feedback. So `tap`, `thud` and `warn` are silent when touch vibration is off.
- Android, the older calls (`impactAsync`, `notificationAsync`) use the Vibrator service (docs.expo.dev/versions/latest/sdk/haptics). They are left for `success`, and for `thud` and `warn` below Android 11. The Android page says that all haptic methods follow the setting by default, but no source shows it for these Expo calls. Task A2 measures it. If the phone still buzzes with the setting off, `success` uses `Confirm` on Android 11 and later, and nothing else changes.
- iPhone: the calls stay. Apple's engine does nothing when System Haptics is off, in Low Power Mode, while the camera is open and during dictation (the same Expo page).
- No buzz is ever the only answer. Each `warn()` of today stands beside words on the page or a question sheet (read on 25 Dec 2026: import, routine import, chat, account, backup, data, phone sign-in, set row). The new `warn()` at check-in stands beside the box "not active". That the words are on the page was read in the code; that a screen reader says each of them was not. Task A2 checks it: words that come in without `InlineError`, `announceForAccessibility` or a sheet get `accessibilityLiveRegion="polite"` and one `announceForAccessibility` on the iPhone, with the same words.

## A. The set tick (change 5, M1, idea 3 for the workout page)

- `src/tracker/components/SetRow.tsx`, tick at the end of the row. Open: no icon, `backgroundColor: color.surface`, `borderWidth: 2`, `borderColor: color.borderStrong`. Done: as today, and the box colour changes in the first frame. Size and place stay. The spoken label and `testID` stay.
- `onPress`: `onTick()` first, then the buzz of the section "Buzz" (one tap, one buzz). A tick that is refused because a number is missing: `warn()`, the line of today (visible and spoken), no movement.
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
- `src/shop/checkIn.ts`, pure words:
  - `doneHeadline()` returns "You're checked in", with no argument.
  - New `doneWhere(a: { checkedInAt: number; gymName: string }): string | null`: time and gym "12:14 pm at Iron Gym"; no time (0 or not a number): only "Iron Gym"; no gym name: only "12:14 pm"; neither: null, and no line.
  - `doneDetail(a)`: already in: the sentence of today. Else "Have a good workout, <memberName>." with the name as the gym has it, because the desk compares it. No name: "Have a good workout." (T20).
  - New `doneSpoken(a)`: "You're checked in, 12:14 pm at Iron Gym."
  - New `daysLine(done: { day: string }, m: MembershipAnswer | null): string | null`: "3 days at the gym this month." or "1 day at the gym this month." (the words of `membership.ts:270`), only when `m.ok`, `m.day.slice(0, 7) === done.day.slice(0, 7)` and `m.visitsThisMonth >= 1`. A missing number is read as 0 (`membership.ts:116`), so it gives no line.
- `src/shop/CheckInScreen.tsx`, state done, from top to bottom in the card: mark, headline, `doneWhere`, the box "not active" when `planOk === false`, `doneDetail`, the count as the last line. Nothing stands under the count, so a count that comes in moves nothing. The buttons, and `next.line` above them, stand in a block at the bottom: `<Screen scroll={false}>`, a `ScrollView` with `flex: 1` for the card, then the block with `paddingBottom: usePinnedBarEnd()`, as in C.1. Already checked in: no movement, no buzz.
- **The count is one new read.** After the server said yes: one `apiMembership(link.memberKey)`. Not the kept copy, not the answer of the Gym tab: both can be older than this check-in. An answer that comes more than 2 seconds after the yes, fails, or gives no `daysLine` is dropped. It never holds the page, the buzz or the buttons.
- **The card that she tapped stays.** The state `working` goes away from `View_`. New `const [busy, setBusy] = useState(false)`: `run()` sets it, and a `finally` ends it together with the new view. So the ready card, the card with the phone box, the cards "not on the list", "ask the desk" and "too many times", and the card of a failed try each stay while the phone waits. In each, the button `check-in` is the `WorkingButton`. `sendPhone` calls `Keyboard.dismiss()`; while busy the phone box has `editable={false}` and "Change my number" is disabled. "Not now" and Back work, as Back does today. `run()` does nothing while busy. The start from "Check in now" (`goNow`) shows the ready card with the button at work.
- **Spoken.** `AccessibilityInfo.announceForAccessibility` for "Checking you in…" (when the words show, at 400 ms), for the slow line (at 4 s), and one time for `doneSpoken`. The headline loses its `accessibilityLiveRegion`, so nothing is said two times, and it gets no `accessibilityLabel`, because the iPhone tests read that in place of the words.
- New `src/components/ui/WorkingButton.tsx`: `{ label, workingLabel, slowLine, busy, onPress, testID }`. 0 to 400 ms pressed look only; then a small spinner and the working label; after 4 s the slow line. A second tap does nothing. `accessibilityState={{ busy }}`, the `testID` never changes. `CheckInScreen` uses it here; the other places of idea 4 (join, Edit profile, body weight, photos) use it in package H.
- Buzz: `success()` when the server says yes and `alreadyIn` is false; `warn()` in its place when `planOk === false`.

## E. Finish page and record (change 11, M3, M4, M5, M6, idea 5)

- `src/tracker/services/kgHero.ts` does not change its rules. New pure `src/tracker/lib/finishRecord.ts`: `finishRecordLine(records: readonly RecordEventRow[]): string | null`. (`finishHeadline` is taken: `finishSummary.ts:174`.)
  - n = `liftsBeatingBest(…)`, as `finishAnswer` counts it. 0: null. 2 or more: `liftsUpText(n)` with a full stop: "3 lifts beat their best."
  - 1: "New record: <exerciseName>, <value>". **Which record wins** when that lift has more than one: the first that is there in this order: `weight`, `rep_record`, `best_set`, `reps`, `duration`, `pace`, `distance`, `best_session`, `e1rm`. A number that she really did comes before a total and before an estimate.
  - `<value>` is `recordValueText(r, r.info)`: "100 kg", "100 kg × 6", "+10 kg × 8", "20 kg each × 12", "1:30", "5:12 /km", "15 reps". Two kinds need their name, or the number reads as a lifted weight: `best_session` "best workout 4,250 kg" and `e1rm` "estimated 1-rep max 116.5 kg" (`RECORD_LABEL` in small letters, then the value).
- **Where it stands.** Only when the kg card is drawn (`hero?.hero != null`): the line takes the place of `hero.line`; `hero.lastLine` ("Previous: …") stays under it. No kg card (a run): no bold line, and the small line keeps "1 lift beat its best".
- **It waits for the milestone.** `finish.tsx`: `milestone` starts as `undefined` (not read yet); `workoutMilestone` never throws and gives a text or null. While it is `undefined` and the workout has records, the bold line keeps its room with `opacity: 0` and the small line has no lifts part. Then both show in one update. Records first go through `withoutFirstWorkoutRecords`, so a first workout never has a bold record. No records: nothing waits.
- `finishAnswer` (`src/tracker/services/finishSummary.ts:200`) gets `opts.recordShown`; true leaves out its lifts part. `finish.tsx` gives true when the bold record line shows or waits.
- `KgHeroCard.tsx`: medal in place of the trend icon when a record shows. `AnimatedNumber` gets `from`, `durationMs`, `stepMs`; without them it does what it does today. One touch on the page ends the count. Played one time for each workout id.
- Idea 5: new pure `weekLine(goal, done)` in `src/tracker/lib/upNext.ts`. Under the goal: `goalLine(goal, done)`, "This week: 2 of 3 workouts". At the goal: "Weekly goal done: 3 of 3 workouts". Over it: "Weekly goal done: 4 workouts this week". No goal, or a count of 0 or null: null. `goal` is `weeklyGoal ?? planGoal`, as on the Workout tab (`workout.tsx:332`), with `planGoal` from `readPlanGoal`. `done` is `getWorkoutCounts(data.session.dateISO).daysThisWeek`: the week of the workout's own date (the day it started), so a workout that ends after midnight on Sunday counts in the week that ends. The code counts days, so the line does not show when another workout of the same day started before this one: new `workoutsBeforeOnDay(dateISO, startedAt)` in `src/tracker/services/upNextService.ts` (`SELECT COUNT(*) FROM workout_sessions WHERE date_iso = ? AND started_at < ?`). A read that fails: no line. The dots (at most 7) are drawn for a goal of 7 or less.
- M4: `ExerciseLogCard.tsx`, `target-bar-*`: full-width layer, `translateX`, the track is measured with `onLayout`. The `testID` stays. No play on the first draw.
- M5: when `kgLine.beaten` changes from false to true. No buzz of its own (section "Buzz").
- M6: `RecordToast.tsx` medal, `SetRow.tsx` small medal, `Confetti.tsx` values. The card keeps 6.2 seconds.

## F. Safe question, streak, warm line, chart (changes 9 and 13, ideas 6 and 12)

- `src/tracker/services/workoutStart.ts`, on the code of R-1292 (commit fb4ae32da): `openWorkoutQuestion(s, rest: OpenRest = 'start new')` and `askAboutOpenWorkout({ rest })`, with `export type OpenRest = 'start new' | 'edit this one' | 'log the past one' | 'start this one'`. `startLabel` goes away.
- **What is counted.** `n` = each set with `done`, warm-ups too. Only when `n` is 0: `typed` = a set that is not done, has `editedAt`, and has a number in `weightKg`, `reps`, `durationSec`, `distanceM` or `machine`. `editedAt` is set when she types, so numbers that the app filled in do not count.

| State | Text | Red button, `rest` = "start new" | Red button, each other `rest` |
|---|---|---|---|
| Open workout, n = 1 | You have a workout open with 1 done set. Resume it, or discard it. | Discard 1 set and start new | Discard 1 set and `<rest>` |
| Open workout, n of 2 or more | You have a workout open with 2 done sets. Resume it, or discard it. | Discard 2 sets and start new | Discard 2 sets and `<rest>` |
| Open workout, only typed numbers | Resume it, or discard it. If you discard it, your typed numbers will be deleted. | Discard and start new | Discard it and `<rest>` |
| Open workout, nothing in it | Resume it, or discard it. | Discard and start new | Discard it and `<rest>` |
| A past workout that is not saved yet | The words of R-1292, letter for letter | Discard and start new | Discard it and `<rest>` |
| A saved workout in the editor | The words of today, letter for letter | Discard changes and start new | Discard changes and `<rest>` |

- The titles and the names of the safe buttons ("Resume workout", "Resume logging", "Resume editing") stay.
- **The eight callers:**

| Caller | `rest` |
|---|---|
| `src/tracker/lib/useWorkoutActions.ts:79` (Repeat) | start new |
| `src/tracker/lib/useWorkoutActions.ts:97` (Edit workout) | edit this one |
| `src/app/calendar.tsx:109` (Log a past workout) | log the past one |
| `src/app/routines/[id].tsx:657` | start new |
| `src/app/routines/view/[id].tsx:128` | start new |
| `src/app/session/pick.tsx:164` (was "Start workout") | start this one |
| `src/tracker/components/WorkoutRoutines.tsx:512` | start new |
| `src/tracker/services/todayStart.ts:48` (asks only over an edit or a past workout) | start new |

  "start new" is the default, so five callers do not change.
- `ConfirmOptions` and `ConfirmSheet` get `safeFirst?: boolean`, and `ConfirmHost` passes it on: the cancel button is first as `PrimaryButton`, the other one second with the red outline of today. `openWorkoutQuestion` sets it in all states. Closing the sheet does what it does today.
- **A past workout that is being logged** has its own words since R-1292 (branch `build/night-apps-3`, `openWorkoutQuestion` in `workoutStart.ts`): "You are logging a past workout", "It is not saved yet. Resume it, or discard it and go on. Discarding deletes its 2 sets." (nothing ticked: "Discarding deletes what you typed."), "Resume logging". This change keeps those words, all of them; only `safeFirst` and the button for another `rest` are new. Task F1 starts after R-1292 is in this branch.
- `src/app/calendar.tsx:136`: pure `streakCards({ weeks, restDays, total, today })` in `src/tracker/lib/streakCards.ts`, the props of the two `CountCard`s.
  - Weeks 0 and total over 0: label "Workouts", icon `dumbbell`, value `fmtInt(total)`, no unit, caption "in total", spoken "Workouts: 48 in total" (T13). `total` is `getWorkoutCounts(today).total`, read together with the page's own data, before the cards are drawn.
  - `restDays` over 7: label "Previous workout", value `tinyDateWithYear(addDays(today, -restDays), today)`: "2 Dec", or "2 Dec 2025" when it is another year; no unit, an empty caption that keeps its row, spoken "Previous workout: 2 Dec 2025" (T14).
  - No workout: both cards as today.
- Profile says the same (`src/app/(tabs)/profile.tsx:436`): with 0 weeks and 1 or more workouts the "Streak" number does not show, and "Workouts" and "Records" share the row (F11). It is back with the next workout. No workout yet: as today.
- Idea 12: pure `warmLine({ firstName, daysSince, total, trainerPlan })` in `upNext.ts`: 14 days or more, total over 0, no plan from a trainer. **It is a part of the first read of the Workout tab.** `WorkoutFirst` (R-1287, `src/tracker/services/workoutFirstView.ts`) gets one new part, `previousISO: string | null`, read by the new `previousWorkoutISO()` in `upNextService.ts` (`SELECT MAX(date_iso) FROM workout_sessions`) inside `workoutReads(day)`. `total` is `counts.total`, `trainerPlan` is `kinds.gymPlan`, and the first name is in the phone's memory. The tab has no other read for this line. When one of these parts is not in the first view, the line does not show in that visit, so it never comes in later and never pushes Start. No first name: "Good to see you. All your numbers are still here."
- `DateLineChart.tsx` gets `zeroBase?: boolean` and `openEnd?: boolean` (the final part dashed, open dot). Only `HistoryChartCard` on Profile gives them, and `openEnd` only when the period still runs (`today` is not after `end` of the last bar).
  - T9: new pure `runningLine(bars, metric, range, units, today): string | null` in `src/tracker/engine/historyChart.ts`: "This week so far: " (`range === 'weeks'`) or "This month so far: ", then `chartValueText(barValue(bar, metric), metric, units)`: "49,800 kg", "6h 20m", "1,240 reps", never the short "49.8k". Null when the period is over or the value is 0.
  - It stands on its own row directly above the hint "Tap a point to see one week". She picks a point: the line is hidden (`opacity: 0`, and hidden for the screen reader) and keeps its room, so the chart does not move.
  - Value 0 (a Monday without a workout yet): no line, and the final point is not drawn, so the line of the chart does not fall to zero. `points`, `xs` and the touch places are then made from the bars without the final one; the totals do not change.
  - Body weight, measures, calories, protein, strength and lifts keep their scale.

## G. Pages, cursor, switch, Restore, opening (changes 24, 25, 27, M7, idea 9)

- After the first part of R-1287 is on main: `src/app/_layout.tsx:853`: `animation: 'default'` in place of `fade_from_bottom`; `session/active`: `slide_from_bottom`; `session/finish`: `fade`. The four pages of `NO_SWIPE_BACK` keep `gestureEnabled: false`. The title rise in `Screen.tsx` on pages with a back arrow: R-1287 owns it; this change does not edit it.
- Android cursor: `colorAccent`, `colorControlActivated` and `colorControlNormal` stay out of `styles.xml` (one colour cannot follow a gym look). In place of it `cursorColor`, `selectionColor` (accent at 30%) and `selectionHandleColor` in the one shared `ScaledTextInput` (`src/components/ui/scaledText`), Android only, from `color.accent`. Task G1 first proves that the 43 files with a `TextInput` get this part; a file that does not gets it by import.
- New `src/components/ui/AppSwitch.tsx`: Android 52 × 32, knob inside, `color.accent` when on, `base` ms, `accessibilityRole="switch"`, touch area 48; iPhone: the `Switch` of the phone. Four places: `SettingRow.tsx:109`, `JoinQuiet.tsx:589`, `GymTalkScreen.tsx:352`, `TermsSheetParts.tsx:79`.
- `src/plan/planWords.ts:102`: `restoreNone` becomes title and text; `plus.tsx:236` calls `tell(title, text)`.
- Opening: a stored value `openingDay` (gym id and day). Same day: no hold, `laterOutMs`. **No opening over a workout:** new pure `openingAllowed({ active, openingDraft })` in `src/theme/gymTheme.ts` is true only when `!active && openingDraft == null`. `openingDraft` (R-1287, `activeWorkoutStore.ts`) says that a saved workout is being opened again. `workoutOpen()` of `_layout.tsx:120` is not used here: it also says yes while nothing is known yet, and then the logo would never show. A day without the logo because of a workout does not write `openingDay`. The welcome after a join does not read it.

## H. Quiet waits (ideas 2, 3, 4, 10, 11)

- `Skeleton.tsx`: light look plate `rgba(22,18,10,0.07)`, sweep `rgba(255,255,255,0.55)`; dark as today. R-1287 owns when the shapes come and go. If R-1287 lands first, this change edits only these two colours.
- `PressTint` on the other touch areas without an answer; page backgrounds get none.
- New `src/lib/offlineLine.ts`, for two pages: the Gym tab (`src/shop/ShopScreen.tsx:352-358`) and the gym messages (`src/shop/InboxScreen.tsx:72`).
  - Pure `gymPageLine({ offlineForMs, reloading, problem, offlineText }): { kind: 'offline' | 'problem' | 'none'; text: string | null; tryAgain: boolean }`. `offlineForMs` (null = the phone has a connection) of 2,000 or more: `offline`, grey, no button. Else `reloading`: `none`. Else a `problem`: `problem`, the failure words of today, with "Try again". Else `none`.
  - Hook `useGymPageLine({ problem, reload, offlineText })`: listens with NetInfo (`isConnected === false` = without internet, as in C.5). Back on the internet: one `reload()`; not a second one while it runs. It never touches `problem`.
  - **The red words go only after a load that worked.** `problem` is changed only by the page's own `refresh` (`ShopScreen.tsx:297`, `InboxScreen.tsx:36`): null after a load that worked, words after one that failed. So on Wi-Fi without internet, where the phone never says "offline", the words of today stay with "Try again" until a load works. When the reload after the internet is back fails, its failure words and "Try again" show.
  - Gym tab: `offlineText` is T17. With a list on the page the age stays behind it: `withListAge(text, listAgeText(…))`. `kind: 'problem'` draws what is there today: red with "Try again" without a list, the grey line with a list.
  - Messages: `offlineText` is T16 with one or more messages, T17 with none. `gymActions.ts:339` returns T16 for `offline`. Under the failure words comes a `GhostButton` "Try again" (F12).
  - **"The internet is back" counts as a new visit of the Gym tab.** `reload` there is `newVisit()` of the gate of R-1287 (`src/lib/useVisit.ts`) and then `refresh(false)`, so the cards that waited may come in. It is the same visit rule as coming back to the tab.
  - The shared `OFFLINE` text (`gym.ts:342`) does not change: join and the orders use it (`gym.ts:355, 367, 955`). `refreshErrorText` does not change. Join, find a gym, payment and check-in keep their words.
- Import (`src/app/import/index.tsx`): `onProgress(done, total)` (`:460`) has the true count. While it runs, "140 of 512 workouts" takes the place of "Importing 140 / 512 workouts" (`:875`); the bar stays; at most 4 updates a second and always the final one; never backwards (`Math.max`). At the end, pure `importedLine({ total, here, leftOut, firstISO, today })` in the new `src/lib/importedLine.ts` takes the place of "Your … history is now in MettleUp." (`:915`), when 1 or more workouts were added:
  - `total` = workouts in the file (`progress.total`); `here` = `imported + skippedExisting + skippedSameWorkout`; `leftOut` = `emptyWorkouts + preview.skippedRows + preview.badDateRows`; `firstISO` = `preview.dateRange.fromISO`, from the file and never from the phone.
  - Nothing left out and `here === total`: "All 512 workouts are here. The first is from 12 Mar 2023." For one: "Your workout is here. It is from 12 Mar 2023." (`tinyDateWithYear`; no `dateRange`: without the second sentence.)
  - `here` is less than `total`: "498 of 512 workouts are here. The others have no sets in the file." (one: "The other one has no sets in the file.") No date.
  - All workouts are here but rows were left out: "512 workouts are here." or "1 workout is here." No "All", no date. The rows that were left out stand in the list of the page as today.
  - No workout added: the sentence of today stays. The restore on a new phone (`welcomeBack.ts:40`) keeps its words: it gives no true total while it runs.

## Source of truth and refresh

The saved workout decides each look; a movement never holds a state. Counts of the week: `getWorkoutCounts`. Count of visits: one new `apiMembership` read after each check-in that the server accepted; it is the only new request of this change. After the internet is back, the Gym tab and the messages load one time more.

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
| Gym opening, `src/app/_layout.tsx` | `openingDraft` says that a saved workout is being opened | `openingAllowed` reads `active` and `openingDraft`, never the state "not known yet" (design G, task G5) |
| "Good to see you" (T15), `workout.tsx` | One first view with `WorkoutFirst` | Its one new read, `previousISO`, is a part of `WorkoutFirst` and shows in the same update. It never comes in later, so it never pushes Start (design F, task F3) |
| Gym tab without internet (T17, F7) | Late cards wait for the next visit | "The internet is back" calls `newVisit()` and counts as a new visit (design H, task H4) |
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
| "Discard …" words | an edit of a saved workout that is open | still works: an edit of a saved workout is open | `homeStart.test.ts`, `phase2PacketE.test.ts` |
| "Discard …" words | pick exercises, then "Start workout" | still works: start from the exercises she picked | `pickSafeStart.test.ts`, `uat-rel-f438a-pick.yaml` |
| "Discard …" words | log a past workout from the calendar | still works: log a past workout from the calendar | `r1288OpenWorkout.test.ts`, `audit3-n.yaml` |
| "Discard …" words | start a routine | still works: start a routine | `uat-rel-r673-f-easy-week.yaml`, `uat-rel-r750-life-a.yaml`, `uat-rel-r750-swap.yaml` |
| "beat its best" | the monthly report | still works: the monthly report | `phase3-d.yaml`, `phase3-e.yaml`, `v0251-f.yaml` |
| "beat its best" | the Progress tab | still works: the Progress tab | `d05CountsRecords.test.ts` |
| Finish page | the share picture | still works: the share picture | `finishFlow.test.ts` |
| "Lighter than previous" | finish without a record | still works: finish without a record | `r147KgHero.test.ts`, `d05OneRuleGuard.test.ts`, `uat-rel-r344-b-line.yaml`, `uat-rel-r792-b-verdict.yaml` |
| "checked in at" | check-in from the poster | still works: check-in from the poster | `checkin-f2.yaml`, `checkin-f2b.yaml`, `checkin-f2c.yaml`, `checkin-f3.yaml`, `uat-rel-7-gym-checkin.yaml`, `uat-rel-8-gym-plan.yaml`, `uat-rel-14-pass-member.yaml`, `uat-rel-r781-a-card.yaml`, `uat-rel-r781-c-first.yaml`, `uat-rel-r781-d-again.yaml`, `xc-2b-checkin-online-done.yaml`, `xj-4-checkin.yaml`, `xj-4-checkin-done.yaml`, `xj-5-checkin.yaml`, `xj-5-checkin-done.yaml`, `checkIn.test.ts`, `c6S4.test.ts` |
| Card of the check-in page | the page left open until the next day, and the poster of another gym | still works: the check-in page of another day | `xc-2g-open.yaml`, `xc-2g-next-day.yaml`, `xc-2g-other-gym.yaml`, `xc-2e-checkin-back.yaml` |
| Card of the check-in page | a declined join request | still works: check-in after a declined request | `r1014Declined.test.ts` |
| `apiMembership` | the plan card on the Gym tab | still works: the plan card on the Gym tab | `membership.test.ts`, `gymApi.test.ts` |
| "checked in at" | check-in at a gate on the iPhone | still works: check-in at a gate on the iPhone | `ios-gate-qr.yaml`, `ios-slow-line.yaml` |
| "in a row" | a living streak | still works: a living streak | `streakCards.test.ts`, `historyChartReal.test.ts`, `phase1-a.yaml`, `phase3-d.yaml`, `real-workout-w1.yaml`, `redesign-r.yaml`, `audit3-n.yaml` |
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
| `haptics.ts` | a warning on another page | still works: a warning on another page | `haptics.test.ts`, the vibration log of the test phone (task A2), a picture of an import that failed |
| `afterTick` | a set ticked from the lock screen card or the watch | still works: a record from the watch | `auditC1LiveWorkout.test.ts`, `r1136Alerts.test.ts`, `r638DropSet.test.ts`, `f438TickClosesKeyboard.test.ts` |
| `getWorkoutCounts`, `readPlanGoal` | the goal line on the Workout tab | still works: the goal line on the Workout tab | `r1288Finish.test.ts` |
| `refreshProducts` | the shop list | still works: the shop list without internet | `offlineLine.test.ts`, `slowGymStop.test.ts` |
| `refreshProducts` | the bag | still works: the bag without internet | `offlineLine.test.ts` (`BagScreen.tsx:59` keeps its words) |
| `refreshInbox` | the bell | still works: the bell on the Gym tab | `offlineLine.test.ts` (`gymActions.ts:296` ignores the words) |
| Gym opening | a saved workout that is opened again after the app was closed | a workout is being opened again | `r1288Opening.test.ts`, `uat-saved-workout.yaml`, `ios-saved-workout.yaml` |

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
