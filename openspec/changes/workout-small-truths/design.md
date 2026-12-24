# Design: workout-small-truths (R-1141, audit families B-43 and B-27)

Paths are under apps/mobile. Read at 262f6376d; the faults are on origin/main too (24 Dec 2026). Three parts that land alone: 0 first, then A, then B. The audit family D-32 is not here: it becomes its own card, R-1143.

## Part 0: the Profile menu works again after Repeat or Edit

- Fault, in the live app 0.86.0 and on main (24 Dec 2026, by reading; the red test of task 0.1 proves it): Repeat and Edit answer `'left'` (src/tracker/lib/useWorkoutActions.ts:73, 77, 93, 104), and `runGuarded` then never frees the guard (src/lib/guardedAction.ts:36). That is right for the workout page, which goes away. The Profile feed menu (src/app/(tabs)/profile.tsx:650) is on a tab and stays. So after one Repeat or Edit from that menu, also after "Resume workout", the next Repeat, Edit and Save as routine there do nothing and say nothing until the app restarts. Delete, the two shares, and the menu on the workout's own page still work.
- D0. In useWorkoutActions.ts one function takes the place of the four pairs `open(); return 'left' as const;`:

```ts
/** The workout page goes away, so its guard stays held. A tab stays: its buttons work again after the slide. */
const opened = async (): Promise<void | 'left'> => {
  open();
  if (!show) return 'left';
  await new Promise<void>((done) => setTimeout(done, 700));
  return undefined;
};
```

- The same cause in one more place: "Create" on Pick exercises, then "Resume workout" (src/app/session/pick.tsx:202). The page stays under the open workout with "Start workout" and "Create" dead until the page is closed. Repair: `'left'` only when a workout was started, as `onStart` does at :180. The other users of `'left'` replace or close their own page; no change there.

## Part A (B-43): the member's own first line stays

- Fault: `shownNotes(title, notes)` in src/tracker/lib/workoutText.ts:11 hides line 1 of a note when it equals the workout name, for every workout. It was meant for imports from Hevy.
- Used in two places: src/tracker/components/WorkoutDetail.tsx:38 (the workout page) and src/tracker/services/shareText.ts:188 ("Share as text"). The share picture, the watch, the gym and the trainer never show this note.
- The saved note is never changed. The edit page and the saved history file show it whole today; that stays.
- D1. `shownNotes(session)` takes `{ title, notes, source, startedAt, endedAt }`. It hides line 1 only when it equals the name AND the workout is an import: source is 'manual', startedAt % 1000 === 0, and endedAt is null or endedAt % 1000 === 0. Every other workout shows the note whole. No new column and no change of saved data.
- Why this sign: no column says "import". src/tracker/services/importClockRepair.ts already uses the same sign. The app's own starts never fall on a whole second (`liveStart`, activeWorkoutStore.ts:2182; also a past workout at :3653 and a changed start time at :3642).
- A changed date (`computeEditedTiming`, src/tracker/services/sessionTiming.ts) moves start and end by whole days, so the sign stays for both kinds. One exception: a workout moved to this day that would end after now slides back and ends "now". An import then no longer looks like one and shows its name line again. A slide alone does not make a member's own workout look like an import, because its end is then "now"; the one rare way is in the limits.
- Known limits, all harmless, because the saved note itself is whole: a member's own workout that slid to exactly midnight (sessionTiming.ts:55) and whose length is edited after that (activeWorkoutStore.ts:3625) starts and ends on a whole second, so it reads as an import; a workout that came back through the member's own history file reads as an import; an import whose start time was changed, or that slid as above, shows the repeated name.

## Part B (B-27): two quick taps do one thing

Safe today (a ref or a store latch): every Start, Finish, New routine, New folder, first routine, add exercise, new exercise, measurements, backup file, Ask an AI, help message, message to the gym, place order, join, verify. No change there. Repeat and Edit ignore a second tap too; their guard stuck on Profile, which is part 0.

| Button | Where | What two taps can do | Repair |
|---|---|---|---|
| Recommend MettleUp to my gym (Gym tab door) | src/shop/ShopScreen.tsx:190 | two share lists | shareOnce |
| The same button on Find my gym | src/app/find-gym.tsx:331 | two share lists | shareOnce |
| Invite a friend | src/shop/BringFriendCard.tsx:99 | two share lists | shareOnce |
| Save to phone gallery | src/app/photos/index.tsx:241 | "Couldn't hand the photo over" over a good share list | shareOnce |
| Send as text, Send as a file (routine) | src/tracker/services/routineShare.ts | two share lists | shareOnce |
| Share as text in a workout's menu | src/tracker/services/shareText.ts:452 | two share lists | shareOnce |
| Import a routine file | src/app/programs/index.tsx:63 | two file pickers, or "Could not open that file" | runGuarded |
| Pay for a renewal (three buttons) | src/shop/PlanRequestPanel.tsx:284-292 | the payment app opens twice, or two asks to the server | runGuarded + holdAtLeast |
| Duplicate routine, Workout tab | src/tracker/components/WorkoutRoutines.tsx:600 | two copies | the same |
| Duplicate routine, routine page, after the folder pick | src/app/routines/[id].tsx:546 | two copies | the same |
| Save as routine, after the folder pick | src/app/session/[id].tsx:206, src/tracker/components/profile/FeedMenu.tsx, src/tracker/lib/useWorkoutActions.ts | two routines | the same |

- D2. New src/lib/shareOnce.ts. `shareOnce(open)` returns true when it ran and false when the tap was ignored. A second call does nothing while the first runs, and for 1 second from the first tap, because on Android `Share.share` answers before the list covers the page. After 10 seconds it is free in any case, so it never sticks. It uses timers, not the clock, so a changed phone clock cannot block it:

```ts
let held = false;
let turn = 0;
export const SHARE_GAP_MS = 1000;
export const SHARE_CAP_MS = 10_000;
export async function shareOnce(open: () => Promise<unknown>): Promise<boolean> {
  if (held) return false;
  held = true;
  turn += 1;
  const mine = turn;
  const free = (): void => {
    if (mine === turn) held = false;
  };
  const gap = new Promise<void>((r) => setTimeout(r, SHARE_GAP_MS));
  const cap = setTimeout(free, SHARE_CAP_MS);
  try {
    await open();
    return true;
  } finally {
    void gap.then(() => {
      clearTimeout(cap);
      free();
    });
  }
}
```

  An ignored tap shows no message: `savePhotoToGallery` and `shareRoutinesAsFile` answer true for it (false means "this phone has no share list" there).
- D2a. Two places do NOT use it. src/onboarding/services/saveDataFile.ts opens two lists in a row on purpose. src/tracker/components/ShareSheet.tsx keeps its own guard: it is the button that proves D4, and shareOnce would hide the answer.
- D3. src/lib/guardedAction.ts gets one more function; nothing that is there changes. Why: a copy is saved in a few hundredths of a second, so the guard alone is free again while the menu still slides away.

```ts
/** Runs with `work`, but never ends sooner than `ms`; a failure ends at once, so the member can try again. */
export async function holdAtLeast<T>(ms: number, work: Promise<T>): Promise<T> {
  const [r] = await Promise.all([work, new Promise<void>((done) => setTimeout(done, ms))]);
  return r;
}
```

  Duplicate and Save as routine hold 700 ms (as `navigateOnce`), payment 1000 ms. The guard is taken at the tap, not in the timer. Errors that have their own words today are caught inside the action as now, so `runGuarded` never logs a Basic limit as a fault. For the same reason a caught failure (Duplicate, payment) does not end the hold: the button works again 1 second after the first tap at the latest.
- D3a. Payment and "Take back my request" share one guard, `payTap`. Pay can wait 12 seconds (src/shop/memberPayApi.ts:17), and taking back closes only the payments that exist by then (`renewCancel`, deploy/panel/pay.js), so a payment page could open for a request that was taken back. While one of them runs, the pay buttons and "Take back my request" are greyed. "Opening…" goes away as soon as the answer is there.
- Accepted limit: the file list of Import has no time cap. If the phone never answers it, the button waits until the member leaves the page and comes back.
- D4. Eight more buttons have only a state guard (`if (busy) return; setBusy(true)`): app/nutrition.tsx:107, RoutineImportSteps.tsx:343, PlanRequestPanel.tsx:191, PayPanel.tsx:166, LogPastSheet.tsx:114, photos/index.tsx:189, WorkoutPhotos.tsx:92, ShareSheet.tsx:136. React Native's new architecture (android/gradle.properties:41) should show the new state to the second tap. That is reasoning, not proof. The proof is one real double tap on "Share picture" (qa/phase3-e.yaml): when the guard fails, a second share list or "Could not make the picture" shows.
  - The test is green: the eight stay as they are.
  - The test is red because of the app: seven of them get a ref beside the state, task 5.5 with its exact lines. nutrition.tsx stays: the page is hidden from members.
  - "Log a past workout" cannot be the proof: `openActiveWorkout` has its own latch, so two taps look like one there.
- Renewal, server side: two asks at the same moment can still make two open payments in deploy/panel/pay.js (its own lane, already told); D3 stops this from one phone, not from two phones or an old app.

## Phone tests with a real double tap (Maestro doubleTapOn)

| # | Phone | Flow that exists | Taps two times | Must show |
|---|---|---|---|---|
| T1 | Android | qa/uat-rel-r1060-door.yaml | gym-door-recommend | one share list: one Back, and the door is there |
| T2 | iPhone | qa/ios-r1060-door-light.yaml | gym-door-recommend | one share list: closed one time, and the door is there |
| T3 | Android | qa/uat-f420-save-routine.yaml | Duplicate routine | "My routines folder, 2 routines, open", never 3 |
| T4 | iPhone | qa/ios-f420-save-routine.yaml | Duplicate routine | the same |
| T5 | Android | qa/phase3-e.yaml | Share picture | one share list, no "Could not make the picture" (D4) |
| T6 | Android | qa/uat-rel-r436-a-memory.yaml | the folder in "Where should the routine go?" | "My routines folder, 1 routine", never 2 |

The other buttons are proven by unit tests of the two helpers and a source check that each button uses them. The renewal cannot be tapped on a test phone without a real gym payment.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member who typed the workout's name as line 1 of the note | the whole note on the workout page and in "Share as text" | edit it, as now |
| Member with imported workouts | the note without the repeated name, as now | as now |
| Member who used Repeat or Edit from the Profile menu, then comes back | the same menu, and each choice works | repeat, edit or save another workout |
| Member who taps a button two times, new or returning, with or without a gym | one share list, one copy, one payment page | tap again after 1 second |
| Member with an older app version | as today | update |
| Owner, staff, trainer, HQ | no change | as now |

## Other side

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| The member pays for a renewal | the desk | the renewal payment in the admin app, one time | as now | as now |
| The member shares a workout as text | the person who gets it | the whole note | the message | at once |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow |
|---|---|---|---|
| src/tracker/lib/workoutText.ts | the workout page, share as text | still works: an imported note without its repeated name on the workout page and in share as text | test/tracker/todayPlan.test.ts, test/tracker/shareText.test.ts |
| src/lib/guardedAction.ts | the Start buttons, Repeat and Edit | still works: Repeat, Edit and the Start buttons | test/tracker/pickSafeStart.test.ts; qa/redesign-r.yaml |
| src/tracker/lib/useWorkoutActions.ts | the workout page menu, the Profile feed menu | still works: Repeat, Edit and the Start buttons | test/tracker/r1141ProfileMenu.test.ts; qa/uat-rel-r436-a-memory.yaml |
| src/app/session/pick.tsx | Start workout, Create, Resume workout | still works: Create on Pick exercises starts a workout | test/tracker/pickSafeStart.test.ts |
| src/app/routines/[id].tsx | the typed note and name are saved before the copy | still works: a typed note and name are in the copy | test/tracker/routineNew.test.ts:563 |
| src/app/session/[id].tsx, FeedMenu.tsx | the workout page menu, the Profile feed menu | still works: save as routine from the workout page menu and the Profile feed menu | qa/uat-rel-r454-a-history.yaml, qa/uat-rel-r366-reps.yaml |
| src/tracker/services/shareText.ts | the finish screen, the month report | still works: share as text from the finish screen and the month report | test/tracker/shareText.test.ts; qa/phase9-p.yaml |
| src/tracker/services/routineShare.ts | share a routine, import a routine file | still works: share a routine and import a routine file | qa/uat-rel-r729-import-limit.yaml |
| src/shop/PlanRequestPanel.tsx | send and pay, take back a request | still works: send and pay, and take back the request | test/shop/r1014Declined.test.ts; the source check in test/lib/r1141TwoTaps.test.ts; phone parts u1014 and ios-r1014 |
| src/tracker/components/WorkoutRoutines.tsx | Basic's limit of 4 routines | still works: the limit of 4 routines answers a duplicate | test/plan/r721RoutineLimit.test.ts |

## Data, refresh, platforms

- Source of truth: the workout on the phone. Nothing is read from the network, so offline is the same. The renewal reads its payment from the server as now; "try again" asks the server fresh.
- App closed in the middle: the guards live in memory, so a new start is free. A copy that was saved stays, one time.
- Android and iPhone: the same code. On iPhone the share list covers the page at once, so there the repair is mostly for safety.
- No new words. One button uses the word "Opening…" that the shop's pay button has today.
