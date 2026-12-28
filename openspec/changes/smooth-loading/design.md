# Design: smooth-loading (R-1287)

Read at commit 2ca7e0935, repaired on 25 Dec 2026 after the critic (review.md). Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`. Line numbers are of that commit; find the place by the quoted code.

No new design: every screen keeps its cards, order and colours; the moment when things show changes. One new text (section 5.3).

## 0. The order with `polish-one`

(a) Film the "before" numbers (tasks group 0). (b) First part of this plan (F1 to F4). (c) `polish-one`. (d) Second part of this plan (F5 to F9). The "after" film of the first part holds no code of `polish-one`.

| Place | Who does what |
|---|---|
| Page change in `src/app/_layout.tsx` | The first part keeps `fade_from_bottom`. `polish-one` then changes it to the phone's own page change. The second part of this plan keeps that new one |
| Gym opening over an open workout (polish G5) | At the start each workout counts as open (`workoutOpen` = `active` or not `hydrated`). `polish-one` must ask `active` or `openingDraft != null` (3.1) |
| "Good to see you" on the Workout tab (polish T15) | Its reads become a part of `WorkoutFirst` (3.2), never a read of their own |
| "Internet is back" on the Gym tab (polish F7) | It calls `newVisit()` of the gate (6.1), so the held cards may come in |
| `WorkoutRoutines.tsx`, `Screen.tsx`, `HeroCard.tsx` | This plan first; `polish-one` builds on the new state |
| `Skeleton.tsx` | This plan: only the still plate of the test build. `polish-one`: the two light colours |
| `finish.tsx`, Profile, `calendar.tsx`, `routines/[id].tsx`, `routines/view/[id].tsx` | `polish-one` first. Task 4.1 finds the places again on that code |

## 1. The limits (one place: `src/lib/firstView.ts`; the store and gym limits stand in their own files)

| Name | ms | What happens at the limit |
|---|---|---|
| `QUIET_MS` | 300 | Before it the page shows its title and fixed parts only; from it the grey shapes that exist today |
| `FIRST_VIEW_CAP_MS` | 800 | The page shows what it has. A part with a kept place stays grey there. The rest waits for the next visit |
| `NOTICE_GRACE_MS` | 120 | After the reads answered: this much more time for the guests (notice cards, tip, easy-week offer), never past the cap |
| `PLACE_FAIL_MS` | 3000 | A part with a kept place that has not answered counts as failed (3.3). Its later answer shows at the next visit |
| `AWAY_VISIT_MS` | 60000 | The app comes back after this or more: a new visit. Shorter (share sheet, picker, permission box): the same visit |
| `FADE_MS` | 160 | Opacity only, only when grey shapes were on screen, none with reduced motion |
| `RESTORE_TARGETS_WAIT_MS` | 3000 | As today: the saved workout opens although its numbers are not ready |
| `RESUME_TAP_WAIT_MS` | 300 | The same after a tap on Resume or Discard |
| `NUMBERS_FAIL_MS` | 10000 | From the moment the saved text is read: numbers that have not answered count as failed (3.1) |
| `SPLASH_APP_MS` | 800 | The logo leaves although no page has said "ready" |
| `SPLASH_HARD_MS` | 9000 | From `ready`: the logo leaves in every case (gate limit 5 s + sign-in question 3 s + 1 s) |
| `START_SLOW_MS` | 15000 | From the first frame, start-up not ready: the logo leaves, the page of 5.3 shows |
| `GYM_QUIET_MS`, `GYM_READY_CAP_MS` | 100, 1500 | "Loading your gym…" shows from the first; the Gym tab shows what it has at the second (was 4000). `src/shop/gymReady.ts` |
| `GYM_TAP_CAP_MS` | 4000 | A visit that began with a tap on a gym notification: late cards may come in until then, as today |
| `AGE_LINE_MS` | 4000 | The gym has not answered: the age line of the kept plan shows |

## 2. The shared pattern

Four small files. Packages: only React, React Native, zustand and reanimated, all in the app.

```ts
// src/lib/firstView.ts (PURE, no React)
export type Reads<T> = { [K in keyof T]: () => Promise<T[K]> };
export type Answer = 'wait' | 'ok' | 'failed';
export interface FirstRead<T> { values: Partial<T>; answers: Record<keyof T, Answer> }
/** Starts all reads together. Resolves when each one answered or failed, or at capMs. Never rejects.
 *  A read that answers after capMs goes to onLate, once. */
export function readTogether<T>(reads: Reads<T>, o: { capMs: number; onLate?: <K extends keyof T>(key: K, a: { ok: true; value: T[K] } | { ok: false }) => void }): Promise<FirstRead<T>>;
/** What the page draws now. `shown` never goes back to another phase. */
export type Phase = 'quiet' | 'grey' | 'shown';
export function phaseAt(i: { shown: boolean; openedAt: number; now: number }): Phase;
/** Page drawn now? All answered and (guests ready, or NOTICE_GRACE_MS after the final answer), or the cap. */
export function mayShow(i: { allAnsweredAt: number | null; guestsReady: boolean; openedAt: number; now: number }): boolean;
/** The one rule for things that come late. `open` = this visit's first picture is drawn. Not open: the new value.
 *  `now`: the new value. Else the held one. */
export function heldValue<T>(i: { held: T; value: T; open: boolean; now: boolean }): T;
export function isNewVisit(awayMs: number): boolean;   // awayMs >= AWAY_VISIT_MS

// src/lib/useVisit.ts
/** +1 when the screen gets the focus, when the app comes back after AWAY_VISIT_MS or more, and at a new day. */
export function useVisit(): number;

// src/lib/useFirstView.ts
export interface FirstView<T> {
  phase: Phase;
  data: Partial<T>;                  // one state: set once per read round, in one update
  answers: Record<keyof T, Answer>;  // of the newest round
  open: boolean;                     // see rule 5
  faded: boolean;                    // true when grey shapes were shown: the page fades in with FADE_MS
  reread: () => void;                // after a change made on this page: the new values show at once
}
/** `placeKeys` are the parts with a kept place: their late value shows at once, in that place. */
export function useFirstView<T>(reads: Reads<T>, o: { visit: number; capMs?: number; placeKeys?: (keyof T)[]; guestsReady?: boolean }): FirstView<T>;

// src/lib/useHeldValue.ts
/** heldValue as a hook. `now: true` for the answer to a tap. */
export function useHeldValue<T>(value: T, o: { open: boolean; now?: boolean }): T;
```

Rules for each user of the pattern:
1. The read functions are the present ones, also `readWithRetry`. No new query, except where 3.2 says so.
2. The answer of a read is stored only while the screen is mounted. A second round started before the first ended wins; the older answers are dropped (a round number, as in `src/lib/useLoad.ts`). A key that failed keeps its former value.
3. `useFirstView` never holds a tap. A button that is drawn works at once.
4. Later rounds: the old data stays, then one update. No grey, no quiet phase.
5. `open` goes to false at the start of each visit and to true when that visit's round is drawn (all answered plus guests, or the cap). So a card that answers in a new visit shows in that same visit, not one visit later. A `reread()` does not change `open`.
6. The log line of the QA build only: `[stable] <screen> first-view <ms> late=<keys>`. It has no member data.

## 3. Workout tab (F1)

### 3.1 The open workout comes first, and never with a wrong number

What the code does today: `restoreSaved` reads the saved text, reads PREVIOUS again and the Targets (one limit of 3 s for both), then sets `active` and `hydrated`. `restDoneRun.ts` puts in the sets ticked while the app was closed only after `hydrated` (`restDoneRun.ts:277-283`). `readStandIn` is only a tool of the test build that makes reads fail; it reads no ticks. After the 3 s limit the rows show the previous numbers, and a fast tick would save them.

`src/tracker/store/activeWorkoutStore.ts`, additive:

```ts
/** The saved workout that is being opened: known as soon as its text is read. No set count: sets ticked while the app was closed are not in it yet. */
openingDraft: { name: string | null; startedAt: number } | null;   // start value null
/** The start time of the workout that is open while its numbers are still read; null = none. Not saved. */
numbersFor: number | null;                                          // start value null
/** A tap on Resume or Discard while it opens: the workout opens after RESUME_TAP_WAIT_MS with what is there. */
hurryRestore: () => void;
// beside the store
export const waitsForNumbers = (s: ActiveWorkoutState): boolean => s.active && s.numbersFor != null && s.numbersFor === s.startedAt;
/** PURE. The cards of now, with the six PREVIOUS fields of `read` on each card that `read` changed and that has no ticked set now. Match by key. */
export function withReadPrevious(live: DraftExercise[], saved: DraftExercise[], read: DraftExercise[]): DraftExercise[];
```

`restoreSaved`, in the branch `else if (snap && typeof snap.startedAt === 'number' && Array.isArray(snap.exercises))`:
1. First line: `set({ openingDraft: { name: snap.workoutName ?? null, startedAt: snap.startedAt } })`.
2. Three promises: `limit` (3000 ms, as today), `hurry` (its `resolve` goes into a module variable; `hurryRestore` calls it once, after 300 ms; no variable: `hurryRestore` does nothing), `fail` (10000 ms). `previousAgain` and `targetsBeforeHints` get `fail` in the place of `limit`. `numbers` = both, one after the other, as today.
3. Wait for `numbers`, `limit` or `hurry`, the first of them. The check `busy() || !draftUnread` stays right after it.
4. `numbers` was first: everything goes on as today (`active`, then `hydrated`).
5. `limit` or `hurry` was first: the same `set({ active: true, … })` with the saved cards and with `numbersFor: snap.startedAt`. `hydrated` stays false. `restoreSaved` returns `'open'`, so every `await hydrate()` goes on with the open workout. The rest runs on beside it, in the new function `finishNumbers(startedAt, saved, numbers, fail)`:
   - wait for PREVIOUS, then `set({ exercises: withReadPrevious(get().exercises, saved, read) })`;
   - then a loop: `q` = the query of the cards of now; `await loadTargets(q)`; when the query of the cards of now is still the same, stop; else once more;
   - `fail` first: `giveUpTargets(q)`;
   - at the end, when `waitsForNumbers(get())` and the start time is the same: `set({ numbersFor: null, hydrated: true })` and save the draft. Another or no workout by then: only `numbersFor: null`.
6. All timers are cleared at the end of `finishNumbers` or of step 4.

- `restoreOnce`, in its `finally`: `if (get().openingDraft) set({ openingDraft: null })`. The only place that clears it. `active: true` is set before it, so there is no moment without both.
- `hydrate()`, its first lines: `if (get().active) { if (!waitsForNumbers(get())) set({ hydrated: true }); return; }`. It is called where it is called today.
- `fillForSet`, first line: `if (waitsForNumbers(useActiveWorkout.getState())) return null;`. One place for the set row, the bar over the keyboard, the notification card and the watch.
- `toggleDone`, for a set that is not done: while `waitsForNumbers`, `const box = untypedBox(lt, s)`; when it is not null: `missing = box`, the set stays as it is. A done set can be unticked as today.

`src/tracker/services/setTick.ts`, new and pure: `untypedBox(lt: LogType, s: DraftSet): TickMissing | null`: the first empty box that this kind of set has, in the order weight, reps, time, distance (`hasWeight`, `hasReps`, `hasTime`, `hasDistance`). It matters for "weighted" and "assisted" moves: today an empty weight box there means 0 kg, so a set with only its reps typed would be saved with 0.

`src/tracker/store/targetStore.ts`: `loadTargets` on a query that is already read gives back that same running promise (today it returns at once, so nobody can wait for it). New `giveUpTargets(q)`: the running read is dropped and an empty answer is stored for `q`, the same state as a failed read today. A number then never changes under her finger; the next change of a card asks again.

What the other files do while `waitsForNumbers`:

| File | Change |
|---|---|
| `src/app/session/active.tsx`, effect `[targetSig]` | No `loadTargets` while it waits (the store asks); the effect also depends on `waitsForNumbers`, so it runs when the wait ends |
| `src/tracker/components/ExerciseLogCard.tsx` | `const numbersWait = useActiveWorkout(waitsForNumbers)` goes into the list of `rows` and `kgLine`. With suggestions on and an open working set, the place of the box `target-box-*` holds a grey plate (`Skeleton`, 100 % wide, 70 high, `radius.sm`), so the set rows do not jump when the box comes |
| `src/tracker/components/EntryBar.tsx`, `useEntryBar` | Gives null: a step from an empty box would start at 0 |
| `src/tracker/services/workoutPresence.ts` | `update()` returns at its top: the card and the watch keep what they show. The catch-up of the rest runs also when the wait begins (`(s.hydrated || waitsForNumbers(s)) && !wasHydrated`), so a running rest shows at once |
| `src/tracker/services/idlePause.ts`, `checkIdlePause` | Returns: sets from the closed app are not in yet |
| `restDone.ts`, `restDoneRun.ts` | No change. A "Done" from the card or the watch waits with the phone until `hydrated`, as today, and is then ticked with the right numbers |

What she sees: the column PREVIOUS as saved, empty boxes, and the grey numbers a moment later. A tick on a set with an empty box says "Add the weight first" or "Add reps first" and puts the cursor there, as today for a set without a number. Typed numbers are ticked and saved at once. With suggestions off, or without MettleUp Plus, there are no Targets: only PREVIOUS is waited for.

`src/app/(tabs)/workout.tsx`:
- `open` is `active && !editing ? {...as today} : !active && opening ? { name, countsLine: '', started: startedWords(startedAt, todayISO()) } : null`. `upNextCard` leaves out an empty count line (test in 1.2); the count comes with `active`.
- `busyWithWorkout = active || opening != null` goes to `GymWodCard hidden`, `WorkoutRoutines active` and `FirstWorkoutVideo active`.
- Action `resume` while `!active`: the button shows its busy state (`starting`), `hurryRestore()`, `await hydrate()`, then `goActive()` when `active` is true. When it is false (the text was broken), the tab reads again and shows the normal tab.
- Action `discard` while `!active`: the question as today. On yes: Resume and "Discard workout" are disabled and Resume shows its busy state, `hurryRestore()`, `await hydrate()`, `await discard()`. `workoutPresence` posts no card for it (the wait), and `watchOpen.ts` opens the watch only for a workout that began less than 60 s ago.

### 3.2 One first view
New `src/tracker/services/workoutFirstView.ts`: `export function workoutReads(day: string): Reads<WorkoutFirst>` with

```ts
export interface WorkoutFirst {
  up: TodayPlan;            // getTodayPlan(day)
  kinds: { routineIds: (string | null)[]; gymPlan: boolean };   // recentRoutineIds(3) + hasGymPlanRoutines()
  plan: PlanNow | null;     // getPlanNow
  goal: number | null;      // readPlanGoal
  counts: { total: number; daysThisWeek: number };              // getWorkoutCounts(day)
  folders: Folder[];        // getWorkoutFolders
  savedFrom: Record<string, string>;   // readSavedFrom, startedRoutineIds, prune; NOT the pending save
  restDay: string | null;   // readNoticeRestDay
  wod: TodayWod | null;     // the kept copy, 3.5
  tipKept: KeptTip | null;  // the kept tip, 3.6
}
/** "Save as routine and finish" that the closed app did not make: makes it, once. True = a routine was made. */
export function makePendingRoutine(): Promise<boolean>;
```

- `workout.tsx` calls `useFirstView(workoutReads(day), { visit, placeKeys: ['up', 'kinds', 'folders'], guestsReady })`. The states `today`, `following`, `upFolderId`, `plan`, `planGoal`, `startKinds`, `upAnswered`, `counts` and `restDay` are computed from its `data`. A failed `kinds` gives `'failed'` (then the full body-part card, as today), a failed `up` gives `today = null` with `upAnswered = true`. `readFailed` = a failed key other than `savedFrom`, `wod` and `tipKept`.
- `makePendingRoutine()` runs at each focus, outside the capped reads. When it gives true: `forgetWorkoutFolders()` and `reread()`: the new routine shows at once (it is the answer to her act).
- `WorkoutRoutines` gets `folders`, `loadFailed`, `savedFrom` and `onRetry` as props and has no first read of its own. Its three drag functions (`moveFolder`, `reorderWithin`, `moveWithin`) write to a local state `localFolders: Folder[] | null`. `list` is the pure `shownFolders(localFolders, folders)` in the new `src/tracker/lib/shownFolders.ts`: `local ?? folders ?? []`. `localFolders` goes back to null when the prop `folders` is a new array, or when the save fails. `useFolderOpen.prune` runs when `folders` changes. `withRoutines` and `routinesLayout` do not change.
- `settleMovedHints` runs after the first view is shown.
- `NotSavedCard`: its three reads stay; the card goes through `useHeldValue` with `open`.

### 3.3 What the tab draws: `workoutTabView`
New pure `src/tracker/lib/workoutTabView.ts`. It holds the whole decision; `workout.tsx` only draws what it says, so a test without a screen can prove it.

```ts
export interface TabFacts {
  phase: Phase; msSinceOpen: number; answers: Record<'up' | 'kinds' | 'folders', Answer>;
  draft: 'reading' | 'opening' | 'active' | 'editing' | 'none';   // 'reading' = !hydrated && !openingDraft && !active
  saved: SavedWorkout; notice: NoticeKind | null; wod: boolean;
}
export interface TabView {
  upNext: 'nothing' | 'grey' | 'card'; card: 'open' | 'editing' | 'plan' | null;
  bodyPart: 'nothing' | 'grey' | 'drawn'; routines: 'nothing' | 'bars' | 'list' | 'failed';
  savedCard: boolean; notice: NoticeKind | null; wod: boolean;
}
export function workoutTabView(f: TabFacts): TabView;
```

| Facts | Draws |
|---|---|
| `quiet` | Title, logo corner, the heading "Routines" |
| `grey` | The present grey bars |
| draft `active` or `opening`, in any phase | The card "Workout in progress" with "Resume workout" at once. From then on `open` is true: nothing comes in above it. No body-part card |
| `shown`, all answered | Everything, in one update |
| `shown`, draft `reading` | The place of Up next is one grey card (`Skeleton`, 100 % wide, 176 high, `radius.lg`), as long as it is read. It never shows "Start" |
| `shown`, `up` or `kinds` is `wait` | The same one grey card. The body-part card shows with the answer of both |
| `shown`, `folders` is `wait` | The present grey bars under "Routines" |
| `PLACE_FAIL_MS`, still `wait` | That key counts as `failed`: `up` = no Up next; `kinds` = the full card "Train by body part" with "Empty workout"; `folders` = "Couldn't load your routines" with "Try again" |
| `saved` is `unread` or `kept` | The card "Your earlier workout is saved", as today. Only the store says this; a slow read never does |

`draft !== 'reading'` is part of "all answered". Every Start on this tab already waits for `hydrate()`; that code stays.

### 3.4 One notice for each visit
- `pickNotice` in `src/lib/workoutNotices.ts` does not change. New beside it: `AT_ONCE: ReadonlySet<NoticeKind>` = `link`, `verified`, `backupStopped`, `gymAdded`, and the pure `noticeForVisit({ picked, held, open, heldStillWants }): NoticeKind | null`. Not open: `picked`. `picked` in `AT_ONCE`: `picked`. The held one was closed (`!heldStillWants`): `null` until the next visit. Else: the held one.
- "Iron Gym added you as a member" is in `AT_ONCE`: its check runs when the app comes to the front (`gymAddedYouApi.ts:288`), and a new member stands at the desk with it.
- The notice cards stay mounted and hidden as today and report through `useReportWant`. No notice card file changes.
- `UpdateLine` goes through `useHeldValue` for "shows or not". Its text may change in place, also to "Restart".
- `SafekeepNudgeCard` stands in the same slot rule. `SavedWorkoutCard` shows at once: it is a problem, not a notice.

### 3.5 The gym's workout of the day
`src/tracker/services/gymWodSync.ts` keeps the whole answer (`TodayWod`: `ok`, `gymId`, `gymName`, `wod`) also on the phone: AsyncStorage key `GYM_WOD_STORAGE_KEY = 'forgeai-gym-wod'`, value `{ memberKey, day, at, answer }`. AsyncStorage, as "My membership" does, so it is in no backup.
- Written only after `stillMine()`, at the place where the memory copy `kept` is set. An answer `null` (no workout, or "see the desk") deletes it.
- `readKeptWod(link, day)` gives it only for the same `memberKey` and the same day, and only when `hasFeature(link, 'trainerPlans')`. Anything it cannot read = null.
- `GymWodCard` starts from the prop `kept` and asks the network as today. A changed text of a card on screen changes in place; Start always uses the answer that is on screen. A new card, or one that goes away, waits for the next visit.
- It is deleted in `leaveGym()` (`src/shop/gymActions.ts`, beside `MEMBERSHIP_STORAGE_KEY`) and in the erase (`src/onboarding/eraseDevice.ts`, beside the same key).

### 3.6 The muscle tip and the easy-week offer
- `stalledLiftsInPlan` starts with the reads, `muscleTipFor` as soon as `up` answered. Both are guests: `guestsReady` = a notice wants to show, or both answered. An answer in time is part of the first view. A later one goes through `useHeldValue`.
- The tip is also kept, so that a member who opens the app, trains and closes it still sees it: `setMeta('muscle_tip_kept', JSON)` = `{ routineId, sig, tip }`, through `enqueueWrite`, only when it changed; no tip = the key is cleared. `sig` = the ids and exercise ids of all her routines, in order (pure `tipSignature(folders)`). The kept tip shows in the first view when `sig` is the same, the routine is Up next, and she has not said "Not now" or "Skip" for that muscle. "Add" already says "Your routine has changed" when it no longer fits.
- `tipSignature` and `tipFor(held, nextId)` stand in the new pure `src/tracker/lib/heldTip.ts`. A held tip shows only while its `routineId` is the routine of Up next. Another plan or routine: it goes at once.
- After a tap on the tip (`onApply`, `onNotNow`, `onSkip`) the change shows at once (`now: true`).

## 4. One entrance for each page (F2)

`entering=` is removed at these 18 places; `Animated.View` becomes `View`, unused imports go: `src/components/ui/Card.tsx:19`, `GlassCard.tsx:19`, `HeroCard.tsx:27`, `EmptyState.tsx:21`, `StatTile.tsx:140`, `Screen.tsx:138` and `:152`; `src/components/analytics/Section.tsx:28` and `:103`, `ReportsCard.tsx:59`, `WeekCard.tsx:42`, `WelcomeCard.tsx:13`; `src/components/exercise/ExerciseCharts.tsx:47`, `:63`, `:80`; `src/tracker/components/ExerciseMetricChart.tsx:137`, `ExercisePrRows.tsx:94`; `src/app/exercise/[id].tsx:382`. Styles, sizes, test ids and spoken labels stay.

Allowed list, unchanged: `SaveProblemBanner.tsx`, `chat/MessageBubble.tsx`, `ui/UndoBar.tsx`, `tracker/components/RecordToast.tsx`, `onboarding/components/WelcomeScreen.tsx`. They answer an act of the member.

The page change of the navigator: the first part keeps `fade_from_bottom`; `polish-one` then changes it to the phone's own page change; the second part of this plan keeps that new one (section 0). A tab change has none, as today.

## 5. The logo at the start (F3)

### 5.1 The rule: new `src/lib/splashGate.ts`

```ts
export interface SplashFacts { ready: boolean; status: 'loading' | 'welcome' | 'ready' | 'error' | 'restore'; signInShown: boolean; firstShown: boolean; gymOpening: boolean; sinceStartMs: number; sinceReadyMs: number; sinceAppMs: number }
/** PURE. May the logo leave now? */
export function splashMayGo(f: SplashFacts): boolean;
export const useFirstShown: UseBoundStore<StoreApi<{ shown: boolean }>>;
export function noteFirstShown(): void;
```

| Facts | Answer |
|---|---|
| `ready` is false, `sinceStartMs < START_SLOW_MS` | no |
| `ready` is false, `sinceStartMs >= START_SLOW_MS` | yes: the page of 5.3 |
| `sinceReadyMs >= SPLASH_HARD_MS` | yes, always |
| `welcome` or `error` | yes |
| `gymOpening` (a gym with its own look) | yes, at `ready`, as today: its opening covers the loading |
| `restore` with a sign-in screen up (`gate === 'signFirst'`, or `upView === 'ask'`) | yes |
| `restore` while the phone is asked | no |
| `ready` and (`firstShown` or `sinceAppMs >= SPLASH_APP_MS`) | yes |

### 5.2 `src/app/_layout.tsx`
- Only the line `SplashScreen.hideAsync()` leaves the `[ready]` effect. All else in that effect (gym refresh, counts, listeners) stays where it is.
- New state `splashGone`. An effect works out `splashMayGo` when a fact changes and with three timers (`START_SLOW_MS` from the first frame, `SPLASH_HARD_MS` from `ready`, `SPLASH_APP_MS` from the first frame with status `ready`). When it says yes: `setSplashGone(true)`. A second effect on `splashGone` calls `hideAsync()`, so the page is drawn before the logo leaves.
- `BrandOpening` is drawn as today (`ready && opening`), with the same length and the same start.
- `noteFirstShown()` is called by: the Workout tab (first view shown, or the Resume card drawn); `PathNote`, when the page is not `/` and not `/workout` (a check-in poster or a join link opens its page first); the `[ready]` effect, when an invite or check-in waits (`peekPendingInvite() != null`, or the new `peekPendingCheckIn()` in `src/shop/pendingInvite.ts`); `openWorkout` in `WorkoutPresenceHost.tsx`, first line (a tap on a notification or on the rest card). None of these gets extra logo time.
- `ErrorBoundary` keeps its own `hideAsync()`.

### 5.3 Start-up gives no answer
There is a page for a start that failed: `src/onboarding/components/BootErrorScreen.tsx`. It gets a prop `slow?: boolean`. `RootFrame` draws `<BootErrorScreen slow />` in the place of the empty view when `!ready` and `START_SLOW_MS` has passed (`startSlow`).
- Words, new pure `bootSlowMessage()` in `bootFailure.ts`. Title: "MettleUp is still starting". Text: "This is taking longer than usual. Your workouts are still on this phone. If MettleUp does not open, close it fully, then open it again."
- One button, "Try again". It calls the present `retry()`, which waits for the start-up that still runs; it never opens the database a second time (a slow upgrade may still be writing). The button is busy for 10 s at most, then it can be tapped again. "Save my data file" and "Details" do not show here.
- When start-up answers, `ready` turns true and the app opens by itself.
- Fonts that never answer: from `START_SLOW_MS` on they count as failed (the phone's own font), as `useAppFonts` does for an error.

## 6. Gym tab (F4)

### 6.1 The gate
- `src/shop/gymReady.ts`: `GYM_READY_CAP_MS = 1500`, `GYM_QUIET_MS = 100`, `GYM_TAP_CAP_MS = 4000`; `noteGymTap()` and `takeGymTap()` (one module flag). `WorkoutPresenceHost.openWorkout`, route `/shop`, calls `noteGymTap()`.
- `src/shop/gymSectionReady.tsx`: the context also gives `open: boolean` and `newVisit(): void`. A visit begins with the focus, a return after `AWAY_VISIT_MS`, a pull to refresh (`refreshKey`) and `newVisit()`. `open` goes to false when a visit begins and to true when all parts have reported again, or at 1500 ms; when `takeGymTap()` is true, at 4000 ms.
- New `useGateHeld(has: boolean): boolean` = `useHeldValue(has, { open })`. It answers "is this card there or not". A card whose content is gone goes away at once: old facts never stay. Numbers and texts inside a card change in place. The answer to a tap on a card (claim an offer, reply, "Renew my plan") shows at once.
- `src/shop/ShopScreen.tsx`: `GymReadyGate` is mounted at the first visit to "My gym" and stays mounted; with another part open it lies in a `View` with `display: 'none'`. The key stays the gym's code. The row "Loading…" (`!hasList && loading`) goes. The error with "Try again" stays as it is.

### 6.2 What each part does with the phone's copy

| Part | Kept on the phone | `answered` is true when |
|---|---|---|
| Membership | Yes | The kept answer or the gym's answer is there (as today) |
| Opening hours | Yes (`hours`) | The kept hours are there, or the sync is done (as today) |
| Offer, "Bring a friend", messages | Yes | New: also when a fresh kept offer, the kept pass (`readPass`) or the kept count or row was read |
| Diet row | Yes | As today |
| Busy now | No: an old number must not stay | The gym answered. Later: held until the next visit |
| Machine tip | No | As busy |

With nothing kept, each waits for its answer or the limit.

### 6.3 "Check in" stays where it is
`src/shop/MembershipCard.tsx`. What stands in the place is decided by the new pure `membershipPlace({ shown, answered, gateOpen, sinceAskMs, offline }): { card: 'grey' | 'real' | 'none'; ageLine: 'none' | 'empty' | 'words' }` in `src/shop/membershipPlace.ts`:
- **Nothing kept and the gym has not answered when the gate opens:** a grey card stands in its place (`Skeleton`, 100 % wide, 176 high, `radius.lg`, `marginBottom: space.md`, test id `membership-wait`). For that visit the wrapper keeps `minHeight: 176`, so a shorter real card does not pull "Check in" up. When the read fails with nothing kept, the place goes, as today.
- **The age line "No internet. As of …":** today it shows on each visit until the gym answers, also with internet. Now its place is kept empty (one caption line high, not read aloud) while the kept answer is on screen, for the whole visit. The words come into that place when the read fails for lack of internet or after `AGE_LINE_MS`; they go when the gym answers. **Changed on 28 Dec 2026 (a fresh look at the film saw a wide gap above "Pause my plan"):** when the card keeps the place of the plan's buttons (15.6), there is no empty line. The words stand in the place of the buttons, as high as they are. The empty line stays only for a card with no such place.
- **`GymReportPanel`** uses `useGateHeld` on "has something to show": a late one shows at the next visit, after a pull, or at once after a tap on a gym notification.
- **`PlanRequestPanel` ("Pause my plan", "Renew my plan", a request) and `MembershipPayPanel` (a fee) never wait** (changed on 26 Dec 2026: they are money, and often the reason why the member opens the tab). New `useMoneyPlace(has): 'card' | 'below' | 'none'` in `gymHeld.ts`. In time: in the membership card, as today. Late, also after a tap on a gym notification: at once, in a card with no title right under "Check in" (new `src/shop/gymLate.tsx`: `GymLate` and `GymLateMoney`, test id `gym-late-money`), the plan before the fee. The next visit's picture puts them back into the membership card. The part itself stays in its place in the tree, so what it knows and an open sheet are kept. The plan's buttons have a kept place from the second visit on (15.6); a fee has none: a first fee has no last state, and a kept place would stand empty for a member who has paid.

## 7. Measuring (F0)

### 7.1 The test build: `src/lib/qaSteady.ts`
Only in a build whose `extra.qaStandIns` has `'steady'` (as `src/tracker/services/qaDraft.ts` does for `readFail`). The store build does nothing of this. It lands before the "before" film, so both films have the same tool.
- **Still shimmer:** `Skeleton.tsx` draws the plate without its sweep when `steadyBuild()` is true (the same branch as reduced motion). Without this the page is never still under a grey shape, and all moves melt into one step.
- **Slow phone:** `mettleup://qa-steady?slow=<ms>` (0 to 1000) keeps the number in the phone's database (`qa_slow_reads`); it works from the next start. `&hang=<ms>` (0 to 30000, key `qa_start_hang`): the first read of the next start waits that long, one time, for the page of 5.3. `src/db/index.ts`: `getDb()` gives `slowReads ? slowReads(db) : db`; `setSlowReads(fn)` is called from `_layout.tsx` beside `setDraftReadStandIn`, only in this build. The wrapper waits that many ms before each `getAllAsync` and `getFirstAsync`; writes and transactions pass straight through.
- `.github/workflows/qa-device.yml`, the list `qaStandIns` (line 285): add `'steady'`. iPhone: see 7.4.

### 7.2 The counting script: `qa/tools/steady.py` (Python, Pillow, numpy, imageio-ffmpeg)

`python3 qa/tools/steady.py VIDEO --name c1 --density 480 --top 24 --bottom 0 [--button BUTTON.png] [--splash RRGGBB] --out rows.jsonl`

1. All frames with their real times: `ffmpeg -i VIDEO -vsync 0 -vf showinfo,scale=360:-2`; the time is `pts_time` from the output. No fixed frame rate: `screenrecord` writes a frame only when the picture changes.
2. Left out: the status bar (`--top` dp), the bar of the phone (`--bottom` dp), and "turning areas": a box smaller than 3 % of the page that changes in 8 or more frames in a row at the same place (spinner, workout clock, moving exercise clip). Each such box is printed.
3. A frame is changed when more than 0.4 % of the pixels left differ by more than 12 of 255 from the frame before.
4. A step = changed frames in a row, closed by 100 ms without a change.
5. The start (t = 0) = the first changed frame after the still picture before the act. Each film is still for 1 s before the act.
6. Step 0 = the step in which the page comes in (cold start: the first step that ends with a page that is not plain). Plain = 98 % of the page in one colour.
7. **Total movement:** for each step after step 0, the still picture before it and the still picture after it are cut into bands 8 dp high. For each band that is not plain, its best place in the second picture is looked for in the same columns, up to 400 dp up or down (normalised difference under 0.08). The move of the step = the largest move that at least 10 % of the bands share. Total = the sum over the steps, in dp.
8. `--button`: a cut-out of Start, Resume, Check in or "Empty workout" from the still end picture. **First usable picture** = the first frame where it is found at full strength. **Button moved** = the largest difference of its top edge from then on, in dp.

It prints one line for each film and one table for all: `name | films | total movement dp (middle, worst) | button moved dp (worst) | first usable picture ms (middle, worst) | steps (middle, worst) | ms until still (middle) | plain frames after the logo | left out`. Steps are printed, never judged alone: two cards that slide at the same time are one step today.

`qa/tools/test_steady.py` draws four small films with Pillow: a page in one step; a page with 3 late cards that push the button by 20 dp each; the same three moves with a gap under 100 ms; a page with only a turning spinner. Wanted: 0, 3, 1 and 0 steps; 0, 60, 60 and 0 dp in total; 0, 60, 60 and 0 dp for the button.

### 7.3 Android: part `uload`
`part_uload` in `qa/run-device-qa.sh`, called through `upart` like `u1154`, alone with `only=uload`.
- The three animation scales go to 1 as in `part_anim`, and back to 0 at the end, also after a red flow (`trap … RETURN`).
- History: `qa/tools/make_big_hevy.py` (about 500 workouts), imported with the flows that part W uses (`qa/real-workout-w1.yaml`). Gym: the join steps of `part_ugym`, in the same order.
- Each case is filmed with `adb shell screenrecord --time-limit 8 --bit-rate 12000000` (12 s for c10, c14), started 1 second before the act.
- Setting A = his phone (`wm density 480`, `font_scale 1.3`): all cases. Setting B = 360 wide with text 1.0: c1, c2, c3 and c13. Both are put back at the end.

| Case | Act | Films |
|---|---|---|
| c1 | Cold start to the Workout tab | 5 |
| c2 | Cold start after `am force-stop` with a workout open | 5 |
| c3 | First tap on Gym, plan on the phone | 5 |
| c4 | First tap on Profile | 3 |
| c5 | Charts | 3 |
| c6 | Back to the Workout tab | 3 |
| c7 | Exercise page from the library | 3 |
| c8 | Finish page | 3 |
| c9 | "Empty workout" | 3 |
| c10 | c1 and c3 on a slow line (`adb emu network speed gprs`, `delay gprs`, as `net=flaky`) | 3 each |
| c11 | c1 and c3 in airplane mode | 3 each |
| c12 | Cold start, new member, no data | 3 |
| c13 | Tap on Start, until the workout page stands | 5 |
| c14 | Slow phone (`slow=120`): c1; c2 with a tap on Resume as soon as it shows; first tap on Gym with nothing kept | 3 each |
| c15 | Cold start of a member of a gym with its own look (the join steps of `qa/brand-theme.yaml`; the opening is `brand-opening`) | 3 |

About 85 films: weight 45 minutes in `qa_shards.py`. In c14 the flow also reads the page. The seed makes one routine whose suggested weight is not the previous one (the seed stops with an error when they are the same). The flow reads set 1 before the app is closed. After Resume: while no number shows, a tap on the tick of set 1 leaves it open; the first number that comes is the one that was read before.

The part is only red when a film is missing or the script fails. The numbers get their limits in task 3.2, after the repair.

### 7.4 iPhone: a trial run `ios-uload`
A trial, alone, as `ios-r1132`: `ios-uload:steady` in `TRIAL_SWITCHES` of `.github/workflows/ios.yml` (line 72) and in `TABLE` of `scripts/ci/test_ios_switches.py`. So its build has the still shimmer, and the build of the other runs does not change. It films as the step "Install, open and photograph (simctl)" does (`film`), with all frames, and runs `qa/tools/steady.py`. New flow `qa/ios-uload.yaml`: the start steps of `qa/ios-full-workout.yaml`, then the join steps of `qa/ios-gym-tab-join.yaml`.
Cases, 3 films each: i1 cold start; i2 first tap on Gym with a gym, plan on the phone; i3 Profile; i4 cold start with a workout open; i5 tap on Start; i6 first tap on Gym without a gym (before the join).

### 7.5 Better or worse: the rule
1. **Noise.** The "before" build is filmed in two runs. The noise of a number = the difference between the middles of the two runs, for each case.
2. **The noise must be small.** For total movement and "button moved": at most one third of the gain that is wanted (before minus goal), and never above 8 dp. A case above that is filmed again with 9 films in each run. Still above: write it under "Open from build" and stop.
3. **Better** = the middle is lower than before by more than 2 times the noise. **Worse** = higher by more than the noise. Else "the same". The table has a column with this word for each case and number.
4. The first part lands only when: each goal below is met; no case is worse in total movement or button moved; no case is worse in time.

| Number | Goal |
|---|---|
| Total movement: c1, c2, c3, c6, c11, c12, i1, i2, i4 | 0 dp in the middle, at most 8 dp in the worst film |
| Total movement: c10, c14 | at most 40 % of before, and Start, Resume and Check in 0 dp (nothing kept: Check in at most one move) |
| Start, Resume or Check in moved: all other cases | 0 dp in every film |
| First usable picture: c1, c2, c3, c11, c12, i1, i2, i4 | not later than before by more than the noise or 100 ms, whichever is more |
| First usable picture: c2 and c14 with a workout open | "Resume workout" is in it, in every film; "Start" never before it |
| Tap on Start until the workout page: c13, i5 | not later than before by more than the noise or 50 ms, whichever is more |
| Tap on Resume in c14 until the page | at most 700 ms, no wrong number saved |
| c15: from the start until the gym's opening has left | not later than before by more than the noise |
| c3 on a slow line or without internet, plan on the phone | first usable picture within 1500 ms |
| Plain frames between the logo and the page: c1, c2, c12, i1 | 0 |

The emulator draws in software: its ms are for before and after, not a promise for a real phone.

## 8. Impact map

The scan (`openspec_guard.py --impact`) ran on 25 Dec 2026 after the repair: 0 named journeys without a check.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `activeWorkoutStore.ts` restore | Rest timer and notification card; Android watch; Apple Watch; "Resume" from another page | still works: the rest timer and notification card after a restart; still works: the watch after a restart (Android watch, Apple Watch); still works: Resume from another page | `test/tracker/hydrateFailure.test.ts`, new `r1287OpeningDraft.test.ts` and `r1287NumbersWait.test.ts` (with `restDoneRun`); parts `u1132`, `anim`; `qa/ios-full-workout.yaml` |
| `fillForSet`, `toggleDone`, `targetStore.ts` | A normal workout; an edit of a saved workout; a past workout; suggestions off; RPE that ticks a set | still works: ticking a set in a normal workout; still works: suggestions off | `test/tracker/packetCTargets.test.ts`, `r576TargetBox.test.ts`, `targetSettings.test.ts`, `test/db/f350PreviousReal.test.ts`, unchanged |
| `workoutPresence.ts`, `idlePause.ts` | The rest bar; the pause after an hour without a set | still works: the pause after an idle hour; still works: the rest bar | `test/tracker/idlePause.test.ts`, `r731IdleEverywhere.test.ts`, unchanged |
| Workout tab reads | Routine start; empty workout start; "Train by body part"; "Coming from Hevy or Strong?" card; help video | still works: routine start; still works: empty workout start; still works: train by body part; still works: the Hevy or Strong card and the help video | `test/tracker/upNext.test.ts`, `f438RoutinesFirst`, `f438PlanB`, `f438SwitcherBottom`; parts `uf438a`, `uf438b` |
| `WorkoutRoutines.tsx` | "Save as routine and finish"; drag of a routine or folder; a plan sent by the gym | still works: save as routine and the order of routines; still works: a plan sent by the gym | new `test/tracker/r1287WorkoutReads.test.ts`; parts `uf438a`, `uf438b` |
| Notice slot | What's new; plan ends; backup stopped; membership verified; link answer; gym added you | still works: What's new, plan ends and backup stopped cards; still works: membership verified and the link answer; still works: Join from "added you" | new `test/lib/r1287NoticeVisit.test.ts`, `test/lib/linkNotice.test.ts` |
| Muscle tip and easy week | Add, Swap, Undo, "Not now"; following another plan | still works: Add, Swap, Undo and "Not now" on the muscle tip; still works: following another plan | new `test/tracker/r1287Tip.test.ts` |
| Gym workout of the day | Leave gym; Erase all data; a change of member | still works: leave gym and erase forget the kept gym workout; still works: a change of member | `test/shop/gymWod.test.ts`, new `test/tracker/r1287KeptWod.test.ts` |
| `Card`, `Screen`, `Section` and the other shared parts | Every screen of the app; join pages; onboarding welcome | still works: every screen looks the same when it is still; still works: join pages and the onboarding welcome | new `test/components/r1287OneEntrance.test.ts`; pictures of the parts `uat` and `ulook` |
| Splash in `_layout.tsx` | Restore sign-in; welcome; start-up error; gym logo opening; join link, check-in poster and notification tap from a cold start | still works: restore sign-in, welcome and start-up error; still works: gym logo opening; still works: a join link, a check-in poster and a notification from a cold start | new `test/lib/r1287SplashGate.test.ts`, `test/onboarding/restoreGate.test.ts`; parts `ulook`, `ugym`; cases c15, i1 |
| `BootErrorScreen.tsx` | The page of a start that failed; "Save my data file" | still works: restore sign-in, welcome and start-up error; still works: Save my data file | new `test/onboarding/r1287SlowStart.test.ts` |
| Gym tab gate | Check in; Verify your membership; Leaderboard; Shop; offer; pause, renew, pay and report panels; a tap on a gym notification | still works: check in and verify your membership; still works: Leaderboard and Shop; still works: claim an offer; still works: renew, pause, pay and report; still works: a tap on a gym notification | `test/shop/gymSectionReady.test.ts`; part `ugym`; `qa/ios-gym-tab-join.yaml` |
| `getDb()` | Every read of the app, in the test build only | still works: the store build reads as before | new `test/db/r1287SlowReads.test.ts`: without the stand-in, `getDb()` gives the same object |

## 9. Who sees what

| Who | Sees | Can do |
|---|---|---|
| New member, no data | The empty tab in one step, no grey shapes on a normal phone | Empty workout, New routine, Find a plan |
| Member with routines, about 500 workouts | The whole tab in one step; the tip from the phone's copy | Start at once |
| Member with a workout open, after a restart | "Workout in progress" first; then her sets, the suggested numbers a moment later | Resume, Discard, type and tick |
| Gym member | The kept plan, then fresh facts in place | Check in, Verify |
| Gym member, first visit, weak signal | A grey card, then her membership, and "Check in" under it | Check in |
| Member of a gym with its own look | The gym's opening, as long as today | As today |
| Member without a gym | The page to join a gym, as today | Join |
| Weak phone or slow read | Title, grey shapes from 0.3 s, all that is ready at 0.8 s, the rest in its own place | Every drawn button |
| Start-up gives no answer for 15 s | "MettleUp is still starting" | Try again |
| No internet | The same first view, from the phone | All as today without internet |
| Reduced motion | The same, no fade | As today |

## 10. Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Gym sets the workout of the day | Member | The card on the Workout tab | No message, as today | Next visit to the tab, after the answer |
| Gym adds the member's number | Member | "Iron Gym added you as a member." with Join | On the Workout tab, as today | At once, when the check has answered |
| Gym answers a message | Member | The number on the Gym tab | Push, as today | As today |
| Desk asks for a payment | Member | The pay panel on "My membership" | Push, as today | At once on the visit that he makes: in the card, or under "Check in" when it comes late |
| Member checks in | Front desk | The list of check-ins | As today | As today |

## 11. Truth and refresh

| Data | Source of truth | Refresh |
|---|---|---|
| Routines, plan, counts | The phone's database | Each visit, one update; after a change on the page at once |
| Open workout | The saved draft on the phone; sets ticked while the app was closed: the phone's list (`restDoneRun.ts`) | At start, once |
| Suggested numbers | `targetStore.ts` | After the restore; until they answer or fail no number shows |
| Membership, hours, offer, busy, messages | The gym's server; kept copy on the phone | Each visit and pull to refresh; in place |
| Notices | The phone; update and plan end also the network | Picked once for each visit |

## 12. Android and iPhone

The same code. Different: the restore question at the start is Android only; the plain start screen of a gym with its own look is Android 13 and later only; the system splash on iPhone is a still picture that `hideAsync` takes away in the same way; `screenrecord` on Android, `simctl` on iPhone; the slow-phone case is filmed on Android only (the same shared code).

## 13. Risks

| Risk | Guard |
|---|---|
| The logo never leaves | `START_SLOW_MS` and `SPLASH_HARD_MS`; a test for each row of 5.1, for a page that never says ready and for a start-up that never answers |
| A wrong weight is saved after Resume | One rule in `fillForSet` and one in `toggleDone`; tests for each kind of set; case c14 |
| The numbers never answer | After 10 s they count as failed: the rows show the previous numbers and do not change any more |
| A saved workout that is never read (a read that hangs) | As today: no Start works before it, and the place stays grey. It is not called "saved" and not "none" |
| One slow read holds the tab | The cap; the log line names the slow read; c10, c14 |
| A late notice is never seen by a member who only stays on the tab | Coming back after a minute counts as a visit; the log line names late notices; on the test phone no local notice may be late in c1 |
| Hidden gym cards keep asking the network behind Shop | Same asks as today with the part open; counted in the log of part `ugym` |
| Old tests read the tab's former states | Changed in the same commit, never weakened (task 1.11) |

## 14. Second part (F5 to F9), after `polish-one`

The page change of `polish-one` (the phone's own) stays as it is then. No file of this part sets a page change.

| # | Pages | Change | Never waits |
|---|---|---|---|
| F5 | `src/app/exercise/[id].tsx`, `StrengthLevelLine.tsx`, `TrainerVideoLink.tsx`, `LibraryList.tsx`, `ExercisePickerList.tsx`, `src/app/routines/view/[id].tsx`, `src/app/routines/[id].tsx` | `useFirstView` with the side reads (warm-ups, strength level, trainer video; done dates with the list; log types with the routine). The filter row keeps its 48 high place. The routine page is one layout, so its header is made once | Start routine |
| F6 | `src/app/(tabs)/profile.tsx`, `BadgeShelf.tsx`, `BackupReminderCard.tsx` | One first view: chart, goal, months, badges, hint, backup card; the feed below (what shows: the pure `profileView(answers)` in the new `src/lib/profileView.ts`). Grey circle 84 becomes 76 | Settings |
| F7 | `src/app/stats.tsx`, `BalanceCard.tsx`, `src/app/session/finish.tsx`, `src/app/(tabs)/workout.tsx` | Charts: the start date before the range read. Finish: milestone, badge and routine offer with the summary, limit 500 ms. "Update routine?" opens `FINISH_STILL_MS` = 1200 after the first draw of the finish page (the movement of `polish-one` takes 880), 300 with reduced motion. Empty workout: the remembered exercises before the page, limit 300 ms | "Workout complete", Done, the save, the rest timer |
| F8 | `src/app/settings/index.tsx`, `src/app/calendar.tsx`, `src/app/find-gym.tsx` | The rows Health Connect and Your watch, the calendar's top and the known name are read before the first draw (limit 300 ms); after the limit a row waits for the next visit | Verify |
| F9 | `KeyboardRoom.tsx`, `src/components/ui/useTypingRoom.ts` | Measured only. A repair is a new change with its own plan | The set being typed |

## 15. Finds in the films of 27 Dec 2026 (run 52023458942), repaired in the first part

The films were read picture by picture. The count said 0 dp for three places that a member sees change.

### 15.1 Gym tab: "Renew my plan" was always late
Cause: the page opened from the kept plan (6.2), and the buttons and the fee were asked only after the gym's fresh answer. So on the first visit after a start they came after the picture each time, and pushed "Message your gym" down. This was also the case on a good line.
- New `src/shop/gymEarly.ts`: `askEarly(part, key, ask)` and `takeEarly(part, key, ask)`, for `plan`, `renewInfo`, `report` and `pay`. An answer is used once, for the same member only, and not after `EARLY_MS` = 10000.
- `MembershipCard.tsx`: on the first read, when the kept answer says that she is a member, `askMoneyEarly()` asks them together with the plan. A pass does not ask `plan` and `renewInfo`. The number of calls stays the same.
- `gymReady.ts`: `GYM_LATE_KEYS` gets `money`: false from that moment until the gym's fresh answer. The picture waits for it, and never longer than `GYM_READY_CAP_MS`. On a slow line 6.3 stays as it is: a late fee shows at once under "Check in".

### 15.2 A tap on Start: one change, not two
Cause: the store says "a workout is open" before the workout page is drawn (0.5 to 2 seconds on the cloud phone). The tab drew "Workout in progress" and "Resume workout" in between.
- New pure `src/tracker/lib/startHold.ts` and hook `src/tracker/components/useStartHold.ts`. The tab stays as it was until the workout page covers it (`transitionEnd` of `session/active` in `_layout.tsx`, `workoutPageCovers()`), or until it has the focus again. A fixed second after the lost focus was too short: in 3 of 5 films of 27 December (run 52094677450) the tab turned for 0.3 seconds before the page was drawn. The page was not asked for within `START_OPENS_MS` = 300 (a start on the watch): the card shows then. It never holds longer than `START_HOLD_MAX_MS` = 6000.
- `workoutStart.ts`: `workoutPageAskedAt()`. `workout.tsx`: `active` is false while it holds; the busy sign stays on Start; taps on the page do nothing while it holds.
- A saved workout that comes back after a restart never holds.

### 15.3 Profile opens as one picture (F6 of section 14, taken forward)
New `src/lib/useOnePicture.ts` (`onePicture({ known, sinceMs })`, pure, and its hook) and `src/components/ui/OnePicture.tsx`. The page is drawn unseen until the five parts of the first view have their first answer (name and numbers, chart, goal, note, backup card), or `PLACE_FAIL_MS`. The workouts, the months and the badges stand below the first view: they come into their own places and the page does not wait for them (film of 28 Dec 2026, run 52153370850: with all eight parts the page came up to 1 second later than before). Grey shapes stand there from `QUIET_MS`, counted beside the app's own work (`withDelay`), so they also come while the page is being built. Then the page comes in while the shapes go, both in `FADE_MS`, so the place is never empty between them; the page is one sheet in that moment (`needsOffscreenAlphaCompositing`), else Android shows the shadow of each card as a grey frame. The title and its three buttons never wait. A part that failed counts as answered and shows its own "Try again". Later visits refresh in place, as before.

### 15.4 The grey shapes could not be seen on the light look
`Skeleton.tsx` drew a white plate of 5.5 % on a cream page. On the light look it is now a dark plate of 7 %. The dark look does not change.

### 15.6 Gym tab: the plan's buttons keep their place (film of 27 Dec 2026, run 52053927789)
Seen in the film: the page waited 0.9 s for the gym, then a second card "My membership" with "Pause my plan" came under "Check in" and pushed "Message your gym" down, and the text of that row changed while it was on screen.
- `membershipKept.ts`: the kept answer also holds `planRoom`, how high the buttons stood (`keepPlanRoom`; 0 = none). No new saved name: it goes with the kept answer. The two writers run one after the other.
- `MembershipCard.tsx`: with a known `planRoom` the page does not wait for the money parts. A grey place of that height (`PlanRoom.tsx`, test id `membership-plan-wait`) stands in the card until the gym answers, and the buttons come into it. Without internet the words "No internet. As of …" stand in that place (28 Dec 2026). With no known place (the first visit after a join) 15.1 stays as it is.
- `gymHeld.ts`: `useMoneyPlace(has, room)` gives 'card' when there is a place; new `useGateValue`: `GymTalkRow.tsx` keeps its words for the visit.

### 15.5 The count sees a swap
`qa/tools/steady.py` prints "swapped % of the page" for each case, and names each film above 3 %: a person must look at it. It is a hint, not a limit: a soft page change can be above it too.
