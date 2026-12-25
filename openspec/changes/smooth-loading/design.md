# Design: smooth-loading (R-1287)

Read at commit 2ca7e0935. Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`. Line numbers are of that commit; find the place by the quoted code.

No new design: every screen keeps its cards, order, colours and words; only the moment when things show changes.

## 1. The limits (one place: `src/lib/firstView.ts`)

| Name | ms | What happens at the limit |
|---|---|---|
| `QUIET_MS` | 300 | Before it the page shows its title and fixed parts only; from it the grey shapes that exist today |
| `FIRST_VIEW_CAP_MS` | 800 | The page shows what it has. A part that has a kept place stays grey in that place. The rest waits for the next visit |
| `NOTICE_GRACE_MS` | 120 | After the reads answered and no notice wants to show: this much more time for the notice cards, never past the cap |
| `FADE_MS` | 160 | Opacity only, only when grey shapes were on screen, none with reduced motion |
| `DRAFT_WAIT_MS` | 3000 | The saved workout is still not read: see 3.3 |
| `RESUME_TAP_WAIT_MS` | 300 | A tap on Resume during the restore: the restore ends its extra reads after this |
| `SPLASH_APP_MS` | 800 | The logo leaves although no page has said "ready" |
| `SPLASH_HARD_MS` | 9000 | From `ready`: the logo leaves in every case (gate limit 5 s + sign-in question 3 s + 1 s) |
| `GYM_READY_CAP_MS` | 1500 | The Gym tab shows what it has (was 4000), in `src/shop/gymReady.ts` |

## 2. The shared pattern

Four small files. Packages: only React, React Native, zustand and reanimated, all in the app.

```ts
// src/lib/firstView.ts (PURE, no React)
export type Reads<T> = { [K in keyof T]: () => Promise<T[K]> };
export interface FirstRead<T> { values: Partial<T>; failed: (keyof T)[]; late: (keyof T)[] }
/** Starts all reads together. Resolves when each one answered or failed, or at capMs. Never rejects.
 *  A read that answers after capMs goes to onLate, once. A failed read counts as answered. */
export function readTogether<T>(reads: Reads<T>, o: { capMs: number; onLate?: <K extends keyof T>(key: K, value: T[K]) => void }): Promise<FirstRead<T>>;
/** What the page draws now. `shown` never goes back to another phase. */
export type Phase = 'quiet' | 'grey' | 'shown';
export function phaseAt(i: { shown: boolean; openedAt: number; now: number }): Phase;
/** The one rule for things that come late. Not open yet: the new value. A new visit or `now`: the new value. Else the held one. */
export function heldValue<T>(i: { held: T; value: T; open: boolean; newVisit: boolean; now: boolean }): T;

// src/lib/useVisit.ts
/** +1 each time the screen gets the focus and each time the app comes back from the background. */
export function useVisit(): number;

// src/lib/useFirstView.ts
export interface FirstView<T> {
  phase: Phase;
  data: Partial<T>;          // one state: set once per read round, in one update
  failed: (keyof T)[];       // of the newest round
  faded: boolean;            // true when grey shapes were shown: the page fades in with FADE_MS
  reread: () => void;        // after a change made on this page: the new values show at once
}
/** Reads on focus. First round: phase quiet, grey, shown. Later rounds: the old data stays, then one update.
 *  A key that failed keeps its former value. A late key goes to `held` and shows with the next round.
 *  `placeKeys` are the parts with a kept place: their late value shows at once, in that place. */
export function useFirstView<T>(reads: Reads<T>, o: { visit: number; capMs?: number; placeKeys?: (keyof T)[] }): FirstView<T>;

// src/lib/useHeldValue.ts
/** heldValue as a hook. `now: true` for the answer to a tap. */
export function useHeldValue<T>(value: T, o: { visit: number; open: boolean; now?: boolean }): T;
```

Rules for each user of the pattern:
1. The read functions are the present ones, also `readWithRetry`. No new query, except where 3.2 says so.
2. The answer of a read is stored only while the screen is mounted. A second round started before the first ended wins; the older answers are dropped (a round number, as in `src/lib/useLoad.ts`).
3. `useFirstView` never holds a tap. A button that is drawn works at once.
4. The log line of the QA build only: `[stable] <screen> first-view <ms> late=<keys>`. It has no member data.

## 3. Workout tab (F1)

### 3.1 The open workout comes first
`src/tracker/store/activeWorkoutStore.ts`, additive:

```ts
/** The saved workout that is being opened: known as soon as its text is read, before Previous and the Targets. */
openingDraft: { name: string | null; startedAt: number; countsLine: string } | null;   // start value null
/** A tap on Resume while it opens: the extra reads get RESUME_TAP_WAIT_MS more, then the workout opens with what is there. */
hurryRestore: () => void;
```

- In `restoreSaved`, in the branch `else if (snap && typeof snap.startedAt === 'number' && Array.isArray(snap.exercises))`, first line: `set({ openingDraft: { name: snap.workoutName ?? null, startedAt: snap.startedAt, countsLine: liveCountsLine(snap.exercises) } })`.
- In `restoreOnce`, in its `finally`: `if (get().openingDraft) set({ openingDraft: null })`. This is the only place that clears it: success, busy, broken text and error all pass there. `active: true` is set before it, so no moment without both.
- `limit` in `restoreSaved` keeps its 3000 ms and its one timer. Its `resolve` is also kept in a module variable; `hurryRestore` calls it after `RESUME_TAP_WAIT_MS`. The variable is cleared with the timer.
- The order of the restore does not change: the ticks of the closed app are read first (`readStandIn` in `readSavedDraft`), then the text.
- `hydrate()` is called where it is called today. No earlier call.

`src/app/(tabs)/workout.tsx`:
- `const opening = useActiveWorkout((s) => s.openingDraft)`; `open` is `active && !editing ? {...as today} : !active && opening ? { name, countsLine, started: startedWords(startedAt, todayISO()) } : null`. `upNextCard` does not change.
- `busyWithWorkout = active || opening != null` goes to `GymWodCard hidden`, `WorkoutRoutines active` and `FirstWorkoutVideo active`.
- Action `resume` while `!active`: the button shows its busy state (`starting`), `hurryRestore()`, `await hydrate()`, then `goActive()` when `active` is true. When it is false (the text was broken), the tab reads again and shows the normal tab.
- Action `discard` while `!active`: `await hydrate()` before the question's answer is carried out.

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
  savedFrom: Record<string, string>;   // the present chain of WorkoutRoutines (pending save, readSavedFrom, startedRoutineIds, prune)
  restDay: string | null;   // readNoticeRestDay
  wod: KeptWod | null;      // the kept copy, 3.5
}
```

- `workout.tsx` calls `useFirstView(workoutReads(day), { visit, placeKeys: ['up', 'folders'] })`. The states `today`, `following`, `upFolderId`, `plan`, `planGoal`, `startKinds`, `upAnswered`, `counts` and `restDay` are computed from its `data`. A failed `kinds` gives `'failed'`, a failed `up` gives `today = null` with `upAnswered = true`, as today. `readFailed` = a failed key other than `savedFrom` and `wod`.
- `WorkoutRoutines` gets `folders`, `loadFailed`, `savedFrom` and `onRetry` as props and has no first read of its own. Its layout functions (`withRoutines`, `routinesLayout`) do not change: they get final values in one update.
- `settleMovedHints` runs after the first view is shown.
- `stalledLiftsInPlan` and `muscleTipFor` start after the first view is shown. Their answers go through `useHeldValue`, so they show at the next visit. After a tap on the tip itself (`onApply`, `onNotNow`, `onSkip`) the change shows at once (`now: true`).
- `NotSavedCard`: its three reads stay; the card goes through `useHeldValue` with `open`.

### 3.3 What the tab draws
| Moment | Draws |
|---|---|
| Before `QUIET_MS` | Title, logo corner, the heading "Routines" and nothing below it |
| From `QUIET_MS` | The present grey bars |
| `active` or `openingDraft` is known | The card "Workout in progress" at once, also before the rest. From then on nothing may come in above it: `open` of the held values is true |
| All reads answered, or the cap | Everything in one update |
| Cap, and the saved workout is not read yet (`!hydrated && !openingDraft`) | The rest of the tab. The place of Up next holds a grey card (`Skeleton`, 100 % wide, 176 high, `radius.lg`). It never shows "Start" |
| `DRAFT_WAIT_MS`, still not read | In that place the present card of `savedWorkoutCard('unread', …)`: "Your earlier workout is saved", with its button "Try again". When the read ends without a workout, the normal Up next card replaces it |
| Cap, and `up` not answered, saved workout read | The same grey card, until `up` answers or fails |

`draftReady = hydrated || openingDraft != null` is part of "all answered". Every Start on this tab already waits for `hydrate()` before it starts; that code stays.

### 3.4 One notice for each visit
- `pickNotice` in `src/lib/workoutNotices.ts` does not change. New pure function beside it: `noticeForVisit({ picked, held, open, newVisit, heldStillWants }): NoticeKind | null`. Not open: `picked`. New visit: `picked`. `picked` is `'link'`, `'verified'` or `'backupStopped'`: `picked`, at once. The held one was closed (`!heldStillWants`): `null` until the next visit. Else: the held one.
- The notice cards stay mounted and hidden as today and report through `useReportWant`. No notice card file changes. `NOTICE_GRACE_MS` gives them time.
- `UpdateLine` goes through `useHeldValue` for "shows or not". Its text may change in place.
- `SafekeepNudgeCard` stands in the same slot rule. `SavedWorkoutCard` shows at once: it is a problem, not a notice.

### 3.5 The gym's workout of the day
`src/tracker/services/gymWodSync.ts` (the file that `GymWodCard` uses today): the newest answer is also kept with `setMeta('gym_wod_kept', JSON)` = `{ gymCode, dayISO, wod, at }`, written through `enqueueWrite`. `readKeptWod(gymCode, day)` returns it only for the same gym and the same day. `GymWodCard` starts from `kept` and asks the network as today. A changed text of a card on screen changes in place. A new card, or one that goes away, waits for the next visit. Leaving the gym and "Erase all data" delete the key.

## 4. One entrance for each page (F2)

`entering=` is removed at these 18 places; `Animated.View` becomes `View`, unused imports go: `src/components/ui/Card.tsx:19`, `GlassCard.tsx:19`, `HeroCard.tsx:27`, `EmptyState.tsx:21`, `StatTile.tsx:140`, `Screen.tsx:138` and `:152`; `src/components/analytics/Section.tsx:28` and `:103`, `ReportsCard.tsx:59`, `WeekCard.tsx:42`, `WelcomeCard.tsx:13`; `src/components/exercise/ExerciseCharts.tsx:47`, `:63`, `:80`; `src/tracker/components/ExerciseMetricChart.tsx:137`, `ExercisePrRows.tsx:94`; `src/app/exercise/[id].tsx:382`. Styles, sizes, test ids and spoken labels stay.

Allowed list, unchanged: `SaveProblemBanner.tsx`, `chat/MessageBubble.tsx`, `ui/UndoBar.tsx`, `tracker/components/RecordToast.tsx`, `onboarding/components/WelcomeScreen.tsx`. They answer an act of the member.

The page animation of the navigator (`fade_from_bottom`) stays. A tab change has none, as today.

## 5. The logo at the start (F3)

New `src/lib/splashGate.ts`:

```ts
export interface SplashFacts { ready: boolean; status: 'loading' | 'welcome' | 'ready' | 'error' | 'restore'; signInShown: boolean; firstShown: boolean; sinceReadyMs: number; sinceAppMs: number }
/** PURE. May the logo leave now? */
export function splashMayGo(f: SplashFacts): boolean;
export const useFirstShown: UseBoundStore<StoreApi<{ shown: boolean }>>;
export function noteFirstShown(): void;   // called once by the Workout tab: first view shown, or the Resume card drawn
```

| Facts | Answer |
|---|---|
| `ready` is false | no |
| `sinceReadyMs >= SPLASH_HARD_MS` | yes, always |
| `welcome` or `error` | yes |
| `restore` with a sign-in screen up (`gate === 'signFirst'`, or `upView === 'ask'`) | yes |
| `restore` while the phone is asked | no |
| `ready` and (`firstShown` or `sinceAppMs >= SPLASH_APP_MS`) | yes |

`src/app/_layout.tsx`:
- Only the line `SplashScreen.hideAsync()` leaves the `[ready]` effect. All else in that effect (gym refresh, counts, listeners) stays where it is.
- New state `splashGone`. An effect works out `splashMayGo` when a fact changes and with two timers (`SPLASH_APP_MS` from the first frame with status `ready`, `SPLASH_HARD_MS` from `ready`). When it says yes: `setSplashGone(true)`. A second effect on `splashGone` calls `hideAsync()`. So the page or the gym's opening is drawn before the logo leaves.
- `BrandOpening` is drawn when `splashGone && opening`. Its clock then starts when the member can see it.
- `ErrorBoundary` keeps its own `hideAsync()`.
- A page opened by a link never calls `noteFirstShown`: `SPLASH_APP_MS` lets the logo go.

## 6. Gym tab (F4)

- `src/shop/gymReady.ts`: `GYM_READY_CAP_MS = 1500`. New `GYM_QUIET_MS = 300`: the row "Loading your gym…" is drawn only from then.
- `src/shop/OfferCard.tsx`: `answered` also becomes true when a fresh kept offer was read. `src/shop/BringFriendCard.tsx`: also when the kept pass was read (`readPass`). `src/shop/GymTalkRow.tsx`: also when its kept count or row is on the phone. With nothing kept, each waits for its answer or the limit.
- `src/shop/gymSectionReady.tsx`: the context also gives `open: boolean` and `visit: number`. New `useGateHeld(has: boolean): boolean` = `useHeldValue(has, { visit, open })`. A pull to refresh counts as a visit (`refreshKey`). Used for "is this card there or not" in `GymBusyCard`, `MachineTipCard`, `GymHoursRow`, `GymTalkRow`, `OfferCard`, `BringFriendCard` and the diet row. A card whose content is gone goes away at once: old facts never stay. Numbers and texts inside a card change in place.
- The answer to a tap on a card (claim an offer, reply) shows at once.
- `src/shop/ShopScreen.tsx`: `GymReadyGate` is mounted at the first visit to "My gym" and stays mounted; with another part open it lies in a `View` with `display: 'none'`. The key stays the gym's code. The row "Loading…" (`!hasList && loading`) goes. The error with "Try again" stays as it is.
- `MembershipCard` and its line "As of …" do not change. "Check in" stays inside the gate (F433), which now opens after 1.5 seconds at the latest.

## 7. Measuring (F0)

### 7.1 The counting script: `qa/tools/steady.py` (Python, Pillow, numpy, imageio-ffmpeg)

`python3 qa/tools/steady.py VIDEO --name c1 --density 480 --top 24 --bottom 0 [--button BUTTON.png] [--splash RRGGBB] --out rows.jsonl`

1. All frames with their real times: `ffmpeg -i VIDEO -vsync 0 -vf showinfo,scale=360:-2`; the time is `pts_time` from the output. No fixed frame rate: `screenrecord` writes a frame only when the picture changes.
2. Left out: the status bar (`--top` dp), the bar of the phone (`--bottom` dp), and "turning areas": a box smaller than 3 % of the page that changes in 8 or more frames in a row at the same place (spinner, workout clock, moving exercise clip). Each such box is printed, so nothing is left out in silence.
3. A frame is changed when more than 0.4 % of the pixels left differ by more than 12 of 255 from the frame before.
4. A step = changed frames in a row, closed by 100 ms without a change.
5. Step 0 = the step in which the page comes in (cold start: the first step that ends with a page that is not plain). Plain = 98 % of the page in one colour.
6. `--button`: a cut-out of Start or Resume from the still end picture, found again in each frame from step 0 on (best match in the same column, normalised difference under 0.08). Move = the largest difference of its top edge, in dp.

It prints one line for each film and one table for all: `name | films | steps after the first (middle, worst) | ms until still (middle, worst) | plain frames after the logo | button moved dp (worst) | left out`.

`qa/tools/test_steady.py` draws three small films with Pillow: a page in one step; a page with 3 late cards that push the button by 60 dp; a page with only a turning spinner. Wanted: 0, 3 and 0 steps; 0, 60 and 0 dp.

### 7.2 Android: part `uload`
`part_uload` in `qa/run-device-qa.sh`, called through `upart` like `u1154`, alone with `only=uload`.
- The three animation scales go to 1 as in `part_anim`, and back to 0 at the end, also after a red flow (`trap … RETURN`).
- History: `qa/tools/make_big_hevy.py` (about 500 workouts), imported with the flows that part W uses (`qa/real-workout-w1.yaml`). Gym: the join steps of `part_ugym`, in the same order.
- Each case is filmed with `adb shell screenrecord --time-limit 8 --bit-rate 12000000`, started 1 second before the act.
- Two phone settings, one after the other: 360 wide with text 1.0 (`wm density 480`, `font_scale 1.0`), then his phone (`font_scale 1.3`). They are put back at the end.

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

The part is only red when a film is missing or the script fails. The numbers get their limits in task 3.2, after the repair.

### 7.3 iPhone: one step
`.github/workflows/ios.yml`, group `launch`, after "Install, open and photograph (simctl)": step "Steady check (numbers)", `if: env.TRIAL != '1' && matrix.group == 'launch'`, `continue-on-error: true`, `timeout-minutes: 12`. It uses the `film` way of that step, with all frames, and `qa/tools/steady.py`. Cases: i1 cold start with a set-up phone (3 films), i2 first tap on Gym without a gym, i3 Profile, i4 cold start with a workout open. New flow `qa/ios-uload.yaml` for the taps; the phone is set up with the start steps of `qa/ios-full-workout.yaml`.

### 7.4 Targets (robot phone, middle of the films)
| Number | Goal |
|---|---|
| Steps after the first: c1, c2, c3, c12, c11, i1 to i4 | 0 (one step is the page itself) |
| Same, worst film; and c10 | at most 1 |
| Steps on a return, c6 | 0 |
| Start or Resume moved | 0 dp in every film |
| Plain frames between the logo and the page, c1, c2, c12, i1 | 0 |
| c3 on a slow line or without internet, plan on the phone | still within 1500 ms |
| c2: the first page picture has "Resume workout" | in every film |
| Tap on Start to the open workout | not slower than before (middle, 10 % room) |

The emulator draws in software: its ms are for before and after, not a promise for a real phone.

## 8. Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `activeWorkoutStore.ts` restore | Rest timer and notification card; Android watch; Apple Watch; "Resume" from another page | still works: the rest timer and notification card after a restart; still works: the watch after a restart (Android watch, Apple Watch); still works: Resume from another page | `test/tracker/hydrateFailure.test.ts`, new `test/tracker/r1287OpeningDraft.test.ts`; parts `u1132`, `anim`; `qa/ios-full-workout.yaml` |
| Workout tab reads | Routine start; empty workout start; "Train by body part"; "Coming from Hevy or Strong?" card; help video | still works: routine start; still works: empty workout start; still works: train by body part; still works: the Hevy or Strong card and the help video | `test/tracker/upNext.test.ts`, `f438RoutinesFirst`, `f438PlanB`, `f438SwitcherBottom`; parts `uf438a`, `uf438b` |
| Notice slot | What's new; plan ends; backup stopped; membership verified; link answer | still works: What's new, plan ends and backup stopped cards; still works: membership verified and the link answer | new `test/lib/r1287NoticeVisit.test.ts`, `test/lib/linkNotice.test.ts` |
| Gym workout of the day | Leave gym; Erase all data | still works: leave gym and erase forget the kept gym workout | new `test/tracker/r1287KeptWod.test.ts` |
| `Card`, `Screen`, `Section` and the other shared parts | Every screen of the app; join pages; onboarding welcome | still works: every screen looks the same when it is still; still works: join pages and the onboarding welcome | new `test/components/r1287OneEntrance.test.ts`; pictures of the parts `uat` and `ulook` |
| Splash in `_layout.tsx` | Restore sign-in; welcome; start-up error; gym logo opening; join link cold start | still works: restore sign-in, welcome and start-up error; still works: gym logo opening; still works: a join link from a cold start | new `test/lib/r1287SplashGate.test.ts`, `test/onboarding/restoreGate.test.ts`; parts `ulook`, `ugym`, step i1 |
| Gym tab gate | Check in; Verify your membership; Leaderboard; Shop; offer | still works: check in and verify your membership; still works: Leaderboard and Shop; still works: claim an offer | `test/shop/gymSectionReady.test.ts`; part `ugym`; `qa/ios-gym-tab-join.yaml` |

## 9. Who sees what

| Who | Sees | Can do |
|---|---|---|
| New member, no data | The empty tab in one step, no grey shapes on a normal phone | Empty workout, New routine, Find a plan |
| Member with routines, about 500 workouts | The whole tab in one step; the tip at the next visit | Start at once |
| Member with a workout open, after a restart | "Workout in progress" first | Resume, Discard |
| Gym member | The kept plan, then fresh facts in place | Check in, Verify |
| Member without a gym | The page to join a gym, as today | Join |
| Weak phone or slow read | Title, grey shapes from 0.3 s, all that is ready at 0.8 s | Every drawn button |
| No internet | The same first view, from the phone | All as today without internet |
| Reduced motion | The same, no fade | As today |

## 10. Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Gym sets the workout of the day | Member | The card on the Workout tab | No message, as today | Next visit to the tab, after the answer |
| Gym answers a message | Member | The number on the Gym tab | Push, as today | As today |
| Member checks in | Front desk | The list of check-ins | As today | As today |

## 11. Truth and refresh

| Data | Source of truth | Refresh |
|---|---|---|
| Routines, plan, counts | The phone's database | Each visit, one update; after a change on the page at once |
| Open workout | The saved draft on the phone | At start, once |
| Membership, hours, offer, busy, messages | The gym's server; kept copy on the phone | Each visit and pull to refresh; in place |
| Notices | The phone; update and plan end also the network | Picked once for each visit |

## 12. Android and iPhone

The same code. Different: the restore question at the start is Android only; the system splash on iPhone is a still picture that `hideAsync` takes away in the same way; `screenrecord` on Android, `simctl` on iPhone.

## 13. Risks

| Risk | Guard |
|---|---|
| The logo never leaves | `SPLASH_HARD_MS`, a test for each status, and a test with a page that never says ready |
| One slow read holds the tab | The cap; the log line names the slow read; part c10 |
| A late notice is never seen by a member who only stays on the tab | Coming back to the app counts as a visit; the log line names late notices; on the test phone no local notice may be late |
| Resume opens before the Targets are ready | Only after a tap, 300 ms more; the card then fills as it does today at the 3-second limit |
| Hidden gym cards keep asking the network behind Shop | Same asks as today with the part open; counted in the log of part `ugym` |
| Old tests read the tab's former states | Changed in the same commit, never weakened (task 1.9) |

## 14. Second part (F5 to F9)

| # | Pages | Change | Never waits |
|---|---|---|---|
| F5 | `src/app/exercise/[id].tsx`, `StrengthLevelLine.tsx`, `TrainerVideoLink.tsx`, `LibraryList.tsx`, `ExercisePickerList.tsx`, `src/app/routines/view/[id].tsx`, `src/app/routines/[id].tsx` | `useFirstView` with the side reads (warm-ups, strength level, trainer video; done dates with the list; log types with the routine). The filter row keeps its 48 high place. The routine page is one layout, so its header is made once | Start routine |
| F6 | `src/app/(tabs)/profile.tsx`, `BadgeShelf.tsx`, `BackupReminderCard.tsx` | One first view: chart, goal, months, badges, hint, backup card; the feed below. Grey circle 84 becomes 76 | Settings |
| F7 | `src/app/stats.tsx`, `BalanceCard.tsx`, `src/app/session/finish.tsx`, `src/app/(tabs)/workout.tsx` | Charts: the start date before the range read. Finish: milestone, badge and routine offer with the summary, limit 500 ms; "Update routine?" 300 ms after the page is still. Empty workout: the remembered exercises before the page, limit 300 ms | "Workout complete", Done, the save, the rest timer |
| F8 | `src/app/settings/index.tsx`, `src/app/calendar.tsx`, `src/app/find-gym.tsx` | The rows Health Connect and Your watch, the calendar's top and the known name are read before the first draw (limit 300 ms); after the limit a row waits for the next visit | Verify |
| F9 | `KeyboardRoom.tsx`, `src/components/ui/useTypingRoom.ts` | Measured only. A repair is a new change with its own plan | The set being typed |
