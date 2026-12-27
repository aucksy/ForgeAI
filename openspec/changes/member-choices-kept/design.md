# Design: member-choices-kept (R-1143, audit family D-32)

Paths are under apps/mobile. Read at fc2a35253 (24 Dec 2026). The same lines are on origin/main. All proofs of the faults are by reading; the red tests prove them by running. Three parts that land alone: A, then B, then C. Only C waits (for R-856); A and B never wait for it. Checked again after the critic's review on 24 Dec 2026.

## The faults, proven again

| Finding | Today |
|---|---|
| Trainer's kg (sent, on no screen today) | src/shop/trainerShare.ts:126 adds weight x reps; src/shop/trainerSync.ts:129 reads no load_mode |
| Gym mates' kg | src/shop/mateProfile.ts:103 `sharedKg`, the same |
| New bests after "Start records fresh" | src/shop/trainerSync.ts:136 reads every older set, with no records_from |
| Weekly goal on Up next | src/app/(tabs)/workout.tsx:317 passes only the own goal; src/tracker/phone/widgets.ts:333 has the plan's days as well |
| Coach without the goal | src/ai/tools.ts:1010 |
| Balance check and tips (3 findings, one cause) | src/tracker/services/balanceCheck.ts:85 and :123 use their own list; src/tracker/services/muscleTips.ts:246 another one |
| A tip offers a hidden or not fitting exercise (2 findings) | src/tracker/services/muscleTips.ts:186 checks neither |
| A swap offers a hidden exercise | `swapContextFor`, src/tracker/services/plansService.ts:145, does not read the hidden list |
| Plus, minus and warm-ups ignore the machine step (2 findings) | the step: src/tracker/store/activeWorkoutStore.ts:3003; the text on the buttons: src/tracker/services/setEntry.ts:331; warm-ups: src/tracker/components/ExerciseLogCard.tsx:567; the watch: src/tracker/services/liveCard.ts:104 |

Dropped as repaired: none. The rest of the family is in the proposal under "later".

## Part A: the trainer's new bests

- D2. New bests: the phone's own records, not a second rule. `buildSummary` calls `getRecordsByExercise(ids)` for the exercises with a set in the last 30 days, then `flattenEvents`, and keeps the events with kind 'weight', a set with more than 0 kg, and a day from the later of `recordFrom` and `from` until today. `trainerSummaryFrom` takes this list in place of the map `before`: the newest event of each exercise, newest day first, at most 5, the same name rule as now. The query for `prior` goes away. A failed read of the records stops this send, as each failed read in `buildSummary` does today.
- What moves, because the list now follows the phone: records after "Start records fresh" show; an exercise that is new in the last 30 days shows from its second, heavier workout; a workout in an easy week makes no record.

### Who reads the new bests in the admin app (no code of it changes)

| Reader (apps/dashboard/src/crm) | What the trainer sees after the change |
|---|---|
| logic/trainerView.ts `memberLine` | "New best: Leg press 45 kg × 8" in My members, for 14 days |
| logic/trainerView.ts `sortMembers` | a member with a new best stands above the members with only "2 workouts this week", under "Asked for help" and "No workout for 9 days". New members come there sooner |
| logic/trainerView.ts `wellDoneMessage` | the ready message names this lift; the trainer reads it before it is sent |
| logic/memberProgress.ts `upsellLine` | "No new best in 6 weeks" does not show while a new best is in the list, so the two never disagree |
| ui/ProgressView.tsx strength score and tag | no change: it counts all shared workouts, so after "Start records fresh" the tag can say "Dropping" beside a new best. The news line says it |

- "Best lifts" (`bestLifts`) is on the screen only for a member with an old app, and that app sends the old list. So it never stands beside a record of the new kind.
- Old app version: it sends the old list until the member updates. Old server: the same fields, the same names, the same limits. No database step.
- Told: one line in the admin app's What's new. It goes out on the day of the app release that has part A, not before and not after (task 1.6).

## Part A: the weekly goal

- D3. Up next and the coach use only the days that the plan itself states. A folder that the member made with "New routine", an imported folder and a plan from the gym state no days: then no goal shows, as today. src/tracker/services/planState.ts splits its rule in two; the answers of `planDaysPerWeek` do not change:

```ts
/** The days a week that the plan itself states: the folder's setting, its ready program or the plan builder's answer. Else null. 1 to 7. PURE. */
export function statedDaysPerWeek(settings: FolderSettings): number | null {
  const builderDays = settings.builder?.days;
  const days =
    settings.daysPerWeek ??
    programByKey(settings.program)?.daysPerWeek ??
    (typeof builderDays === 'number' && Number.isFinite(builderDays) ? Math.round(builderDays) : null);
  return days == null ? null : Math.max(1, Math.min(7, days));
}
export function planDaysPerWeek(settings: FolderSettings, routineCount: number): number | null {
  return statedDaysPerWeek(settings) ?? (routineCount > 0 ? Math.min(7, routineCount) : null);
}
/** The followed plan's stated days a week, or null. The member's own goal always wins over it. */
export async function readPlanGoal(): Promise<number | null> {
  const [plan, folder] = await Promise.all([getActivePlan(), followedFolder()]);
  return plan != null && plan.days.length > 0 && folder ? statedDaysPerWeek(folder.settings) : null;
}
```

- `getActivePlan` comes from '@/db/repos/planRepo', as in widgets.ts. The widget, the reminders and the muscle tips keep `planDaysPerWeek`; no line of them changes for this part.
- The Workout tab reads `readPlanGoal` where it reads `getPlanNow` (on focus, with the same retry) and passes `weeklyGoal ?? planGoal`. A failed read means no goal line, as today.
- (R-1346, 27 Dec 2026: both count workouts now, `{ goal, workoutsDone }` and `thisWeek`; the next line is how it was built first.) One count for both: the coach gets the same two numbers as the Workout tab, in one field `weekGoal: { goal, daysDone }`. `goal` is the own goal, else `readPlanGoal()`. `daysDone` is `getWorkoutCounts(todayISO()).daysThisWeek` (src/tracker/services/upNextService.ts). No goal, or one of the two reads failed: `weekGoal: null`. `workoutsThisWeek` stays as it is: two workouts on one day are 2 workouts and 1 day.
- The words stay: "This week: 1 of 3 workouts". No plan and no goal: no line, as today.
- Settings says where the number comes from (review of 24 Dec 2026). With no own goal and a plan that states its days, the row "Weekly goal" says "From your plan: 3 a week" (`weeklyGoalLine(goal, planGoal)` in settingsLines.ts). The Weekly goal page shows 3 and the line "This number comes from your plan. Pick your own number to replace it."; minus and plus start from 3. Both read `readPlanGoal` at each visit. "Off" stays for a member with no own goal and no such plan. Nothing new is stored.
- The week card on Charts stays as it is: it speaks of the goal that the member typed.

## Part B: one answer about a muscle

- D4. One list: the store of the muscle tips (src/tracker/store/muscleTipsStore.ts). It is in the backup today. New file src/tracker/lib/quietAdvice.ts, PURE, used in both places:

```ts
/** The smallest tip group with this muscle: rear_delts -> rear_shoulders, lats -> back, quads -> quads. */
export function groupOfMuscle(m: Muscle): BalanceGroup | null {
  const small = BALANCE_ORDER.filter((g) => g !== 'legs' && g !== 'shoulders');
  return small.find((g) => musclesOfGroup(g).includes(m)) ?? (musclesOfGroup('shoulders').includes(m) ? 'shoulders' : null);
}
/**
 * What the member put away, for each place. A group is also quiet when all its muscles are put away ("legs" quiets
 * quads, hamstrings and glutes), and a bigger group is quiet when one of its parts is.
 */
export function quietAdvice(put: ReadonlySet<BalanceGroup>): { groups: Set<BalanceGroup>; muscles: Set<Muscle> } {
  const muscles = new Set<Muscle>([...put].flatMap((g) => [...musclesOfGroup(g)]));
  const groups = new Set(BALANCE_ORDER.filter((g) => put.has(g) || musclesOfGroup(g).every((m) => muscles.has(m))));
  if (['quads', 'hamstrings', 'glutes'].some((g) => put.has(g as BalanceGroup))) groups.add('legs');
  if (['side_shoulders', 'rear_shoulders'].some((g) => put.has(g as BalanceGroup))) groups.add('shoulders');
  return { groups, muscles };
}
```

- The tips use `quietAdvice(quietGroups(prefs, today)).groups`. The Balance check uses `.muscles` together with `quietMuscles(state, today)`.
- "Not now" from before the update moves into the one list, so Settings names it and "Bring back" frees it. New in src/tracker/services/balanceCheck.ts:

```ts
/** "Not now" from before R-1143 (the row `balance_check`) moves into the one list. Safe to run again; an old backup is moved too. */
export async function moveOldQuiet(): Promise<void> {
  await muscleTipsLoaded();
  // Not read yet: a write now would save the defaults over the member's stored choices.
  if (!useMuscleTips.persist.hasHydrated()) return;
  const old = await readState();
  const list = Object.entries(old.snoozed) as [Muscle, string][];
  if (list.length === 0) return;
  for (const [m, until] of list) {
    const g = groupOfMuscle(m);
    if (g) useMuscleTips.getState().quietUntil(g, until);
  }
  await enqueueWrite(async () => setMeta(BALANCE_KEY, JSON.stringify({ ...(await readState()), snoozed: {} })));
}
```

- It runs in three places, each with `.catch` and one log line, and the caller goes on: first in `getBalanceCard`, in `muscleTipFor` in place of `muscleTipsLoaded()`, and once when `MuscleTipsCard` in Settings opens (`useEffect` with an empty list).
- "Not now" on the Balance check writes to the store with a new method `quietUntil(group, untilISO)`: it keeps the later day and does not touch the count of "Not now". So it is always 4 weeks, as today. "Go back" writes its 8 weeks the same way. The old list only gets emptied; `withSnooze` and its test stay in engine/balanceBlock.ts.
- "Bring back" in Settings clears the one list, so it now brings back both. "Muscles you asked to skip" also names a muscle that was put away on Charts. This row shows each time something is put away, also when the switch "Muscle tips" is off (today it hides then): the condition in WorkoutPrefsCard.tsx:496 is only `skipped.length > 0`.
- The Balance check waits for `muscleTipsLoaded()` (inside `moveOldQuiet`). The card has `on`, `muted` and `snoozedUntil` of the store in the list of its effect, so a change in Settings shows at once.
- An 8-week swap that a member started before ("Keep it", "Go back") always shows. No quiet choice hides it.
- D5. NOT BUILT, waits for the owner's answer (taken out of 0.88.0 on 27 Dec 2026, a4e6ab2d8). The switch (owner's question, pick A): `getBalanceCard` gives 'none' in place of 'weak' when `on` is false. The text under the switch gets one more sentence: "When this is off, Charts does not show the balance check." With answer B, task 2.3 is ticked "not needed".
- After "Add" on a tip the Balance check can still show the muscle for some weeks: it counts the workouts that are done. That is right, and "Not now" stops it.

## Part B: exercises that the member does not want

- D6. `swapContextFor` adds the catalogue keys of the hidden exercises to `avoid`: `getHiddenExerciseIds()` (src/tracker/db/exerciseManage.ts), then `getTrackerExercisesByIds(ids)`, then each `catalogKey`. This repairs three places at once, because all three use it: the swap in a workout (ExerciseLogCard.tsx:520), the swap on a routine (app/routines/[id].tsx:586) and Quick workout (src/tracker/services/quickWorkoutService.ts:67). The plan builder does not use it (app/plan/build.tsx:132) and stays as it is; it is under "later". A failed read of the hidden list means no hidden keys, with a log line.
- The tip takes the same context, `swapContextFor(routine.id)`. The member's own pick and the library's pick must pass `fits` (src/tracker/plans/fit.ts). An exercise that the member made has no catalogue key and always passes; the app lets nobody hide such an exercise. When no default pick fits, the tip takes the first answer of `alternativesFor(<the group's first default key>, { ...ctx, exclude: <the catalogue keys in this routine> }, 1)`. When there is none, no tip shows.

## Part B: the machine step

- D7. New file src/tracker/lib/memberStep.ts, PURE. The condition is the one of the suggestions (src/tracker/engine/progression.ts:580):

```ts
export function memberStepKg(ex: { equipment?: string | null; logType?: LogType | null; incrementKg?: number | null }, machineStep: unknown): number {
  const own = ex.incrementKg != null && ex.incrementKg > 0 ? ex.incrementKg : 2.5;
  const stack = (ex.equipment === 'machine' || ex.equipment === 'cable') && (ex.logType ?? 'weight_reps') === 'weight_reps';
  return (stack ? machineStepKg(machineStep) : null) ?? own;
}
```

- "Automatic" keeps the exercise's own step. Pounds use the same change of the step as today. Five readers, one rule, one commit:

| Reader | Change |
|---|---|
| src/tracker/services/setEntry.ts `entryBarModel` | a last parameter `machineStep: unknown = null`; `const stepKg = memberStepKg(ex, machineStep)` goes into `ctx.incrementKg` and into `stepLabels`, so the text, what a screen reader says and the "cannot go lower" state follow |
| src/tracker/components/EntryBar.tsx `useEntryBar` | reads `useTrackerPrefs((s) => s.machineStep)` and passes it |
| src/tracker/store/activeWorkoutStore.ts `stepSetValue` | `incrementKg: memberStepKg(ex, useTrackerPrefs.getState().machineStep)` |
| src/tracker/components/ExerciseLogCard.tsx `onWarmup` | the same, in place of `exercise.incrementKg ?? 2.5` |
| src/tracker/services/liveCard.ts `watchEntry` | `WatchOpts` gets `machineStep?: unknown`; `step: weightStepShown(memberStepKg(ex, opts.machineStep), units)` |

- The watch: src/tracker/services/workoutPresence.ts:181 passes `machineStep: useTrackerPrefs.getState().machineStep` in `watchOpts` (the live card and the sets ahead both get it), and the subscription at :366 also calls `update()` when `machineStep` changed. The watch app reads the step from the phone today, so no watch code changes and an old watch app works too. The iPhone has no watch app.

## Part C: the kg number (waits for R-856)

- When it may start: only together with, or after, the change that gives the leaderboard's kg the same rule (R-856, question 5 to the owner). Until then the phone sends the kg as today. When the owner's answer keeps the leaderboard as it is, part C is not built: tick its tasks "not needed" and leave L1b as it is.
- D1. The rule is `barSetKg` (src/tracker/engine/volume.ts:60, R-858). It counts two dumbbells or two sides, leaves out warm-ups and never counts body weight. The share picture and the share text use it. The trainer and the gym mates get the same function, and after R-856 the leaderboard's kg uses the same rule.
- Trainer: `TrainerSetRow` gets a field `kg`. `buildSummary` also reads `se.load_mode`, reads the exercises with `getTrackerExercisesByIds`, and fills `kg` with `barSetKg({ weightKg, reps, isWarmup: false, loadMode: isLoadMode(load_mode) ? load_mode : null }, info ?? { logType: 'weight_reps', loadMode: 'one' })`. `trainerSummaryFrom` adds `r.kg`. The limit of 2,000,000 stays.
- Gym mates: `LocalWorkout` gets a field `barKg`. `mateSync` fills it with `pictureTotals([item], { exercises: infos, setModes }, 0).kg` (src/tracker/services/reportsService.ts:27) and `getSetModesForSessions(ids)` (src/tracker/services/volumeService.ts:88). `sharedKg` returns `barKg`, not below 0 and not above the app's own total, as today. The limit of 60,000 stays.
- A failed read stops this send. In mateSync.ts:68 the `.catch(() => new Map(...))` goes away and `getSetModesForSessions` gets none, so `build` fails. The sharer then logs "share failed" and sends nothing (mateShare.ts:105-122). It tries again after the next workout, or when the app opens and the last send is 6 hours old. Never a half count and never an empty list of exercises.
- The best sets (weight and reps) do not change: "10 kg x 10" is what the member typed.

| Number | Who sees it | Change |
|---|---|---|
| kg of a workout on the mate page | gym mates who can see this member | higher for members with two-dumbbell or one-side exercises: 2 times for these sets, 4 times for "two dumbbells, one leg at a time" |
| kg lifted per week, 12 weeks | nobody today: the phone sends it, and no screen of the admin app shows it (`weekLine` and `weekPoints` have no caller) | the same rule, for the day when a screen shows it |
| Best sets, workouts per week, strength score | all | no change |
| Leaderboard, kg challenge | all | not in this plan: R-856 |

- Old app version: it sends the old count until the member updates. Then the phone sends the last 60 days (trainer: all 12 weeks) again with the new count, so one member's page never mixes both ways. Two members of one gym can be counted in two ways until both have the update.
- Told: one line in the member's What's new. No line in the admin app's What's new, because nobody sees the number there.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member who follows a ready plan or one from the plan builder, no own goal | "This week: 1 of 3 workouts" on Up next | set an own goal in Settings; it wins |
| Member who follows an own folder, an imported one or a plan from the gym, no own goal | no goal line, as today | set an own goal in Settings |
| Member with an own goal, or with no plan | as today | as now |
| Member who put a muscle away | no advice about it on both pages until the day, or until "Bring back" | "Bring back" in Settings |
| New member, under 4 weeks of workouts | no Balance check and no tip, as today | as now |
| Member with no gym, signed out or offline | the same as the others; all choices are on the phone | as now |
| Member with the old app | as today | update |
| Member with an Android watch | the dial moves in the same step as the phone's buttons | as now |
| Trainer, owner, staff | the phone's records as "New best" | as now |
| Gym mate | after part C: the member's kg with both dumbbells | as now |

## Other side

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| The member saves a workout | trainer, gym mates | "New best" in My members; after part C the kg on the mate page | as now | some seconds after the save; offline: with the next send |
| The member opens the new app for the first time | trainer | the new bests by the phone's rule | What's new in the admin app, on the release day | with the first send, at most 6 hours after the one before |
| The member changes the machine step during a workout | nobody; the member's own watch | the dial | none | at once, with the next message to the watch |
| The member taps "Start records fresh" | trainer | new bests from that day | as now | with the next send |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow |
|---|---|---|---|
| src/shop/trainerSync.ts, trainerShare.ts | My members in the admin app (the readers are in the table under D2) | still works: only workouts since joining; still works: My members in the admin app | test/shop/trainerSince.test.ts, trainerRecentYear.test.ts; apps/dashboard/test/crm/trainerView.test.ts |
| src/shop/mateSync.ts, mateProfile.ts | the mate page | still works: a pull-up workout shares no body weight | test/shop/mateProfile.test.ts, test/tracker/r858OutboundBodyWeight.test.ts; qa/uat-rel-r862-mate.yaml |
| src/tracker/services/recordsService.ts (read only) | finish screen, Records | none: only read, no line of it changes | test/tracker/phase8Records.test.ts |
| src/tracker/services/planState.ts | widgets, reminders, muscle tips (`planDaysPerWeek`) | still works: the widget's goal; still works: the workout reminders; still works: Up next shows no tip in a trainer's plan | test/tracker/r320Widgets.test.ts, phase6PhoneA.test.ts, muscleTipsRoutines.test.ts |
| src/ai/tools.ts | the coach | still works: the coach's snapshot | test/ai/toolResultText.test.ts |
| src/tracker/store/muscleTipsStore.ts | backup, erase, Settings | still works: Settings brings back a second Not now | test/tracker/muscleTips.test.ts, test/backup/backupRoundTrip.test.ts, test/onboarding/eraseCoverage.test.ts |
| src/tracker/services/balanceCheck.ts, BalanceCard.tsx | Charts | still works: Charts shows the Balance check without a swap | test/tracker/balanceCheckNoSwap.test.ts |
| src/tracker/services/muscleTips.ts | Up next | still works: Up next shows no tip in a trainer's plan | test/tracker/muscleTipsRoutines.test.ts; qa part u482 |
| src/tracker/services/plansService.ts `swapContextFor` | swap in a workout, on a routine; Quick workout (quickWorkoutService.ts:67) | still works: a swap in a workout and on a routine, nothing hidden; still works: Quick workout, nothing hidden | test/tracker/phase4Review.test.ts, test/tracker/plans/quickWorkout.test.ts |
| src/tracker/services/setEntry.ts, EntryBar.tsx, store/activeWorkoutStore.ts, ExerciseLogCard.tsx | the keyboard bar, warm-ups | still works: the keyboard bar and warm-ups on Automatic | test/tracker/entryBar.test.ts, warmupMath.test.ts; qa part u194 |
| src/tracker/services/liveCard.ts, workoutPresence.ts | the live card, the watch, "Complete set" with the app closed | still works: the watch on Automatic; still works: "Complete set" with the app closed | test/tracker/liveCard.test.ts, r750CarryStore.test.ts, offlineTick.test.ts |

## Data, refresh, platforms

- Source of truth: the workouts and the choices on the phone. The gym has a copy that each send replaces whole.
- App closed in the middle: a choice is saved at the tap. A send that failed is tried again as today, with fresh numbers.
- A second phone or a restore: the list of put-away muscles comes with the backup, as today.
- Android and iPhone: the same code. The home-screen widget with the goal does not change on either.
