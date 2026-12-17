# Tasks (F438 part A: pick body parts, then exercises)

Read first: proposal.md, design.md (decisions D1 to D11), specs/workout-start/spec.md and
specs/exercise-picking/spec.md. Every path below is under `apps/mobile/` unless it starts with another top folder.
Nothing heavy on this laptop: tests, type checks and builds run in GitHub Actions; locally at most one small test
file. Work in a fresh worktree of origin/main. Stage path-scoped; never `git add -A`. Commit with `git commit -F`.

## 1. Member app: data and rules (apps/mobile)

- [ ] 1.1 Create `src/tracker/store/pickStore.ts` (zustand, NOT persisted): `type Part = 'chest' | 'back' |
  'shoulder' | 'arm' | 'leg' | 'core'`; `PART_ORDER: Part[] = ['chest','back','shoulder','arm','leg','core']`;
  `PART_LABEL = { chest: 'Chest', back: 'Back', shoulder: 'Shoulders', arm: 'Arms', leg: 'Legs', core: 'Core' }`;
  state `parts: Part[]` (always kept in PART_ORDER), `picks: string[]` (exercise ids, pick order); actions
  `togglePart(p)`, `togglePick(id)`, `clear()`. Proof: new `test/tracker/pickStore.test.ts`: ticking Arms then
  Chest gives `['chest','arm']` (scenario "several body parts"); toggling Chest twice gives `[]` (scenario "untick
  the only part"); picks A, B, then untick A gives `[B]` (scenario "untick the first pick"); negative: `clear()`
  empties both.
- [ ] 1.2 Export the gear words: in `src/tracker/components/ExercisePickerList.tsx` change `const GEAR_LABEL` to
  `export const GEAR_LABEL` (no other change). Proof: type check green in CI.
- [ ] 1.3 Create `src/tracker/lib/partExercises.ts` (pure): `homePart(ex)` = first word of
  `BODY_AREA[ex.muscles.primary[0]]` mapped to a `Part` (none for cardio or no primary muscle);
  `partExercises(all, part, hidden: Set<string>)` = the exercises whose `homePart` is `part`, not in `hidden`, sorted
  by their index in `COMMON_FIRST` (catalog key; not in the list = after it), then by name A to Z. Proof: new
  `test/tracker/partExercises.test.ts` with the real library (`getLibrary`-style fixture the search tests use):
  Chest's first 5 are Barbell Bench Press, Dumbbell Bench Press, Incline Dumbbell Press, Incline Barbell Press,
  Push-Up (scenario "most common first"); hiding Push-Up makes Pec Deck Fly the 5th (scenario "a hidden
  exercise"); negative: Deadlift is in Back and not in Legs (scenario "deadlift is a back exercise").
- [ ] 1.4 Add the repo read `recentRoutineIds(limit = 3): Promise<(string | null)[]>` in a NEW file
  `src/tracker/db/startKinds.ts`: `SELECT routine_id FROM workout_sessions ORDER BY date_iso DESC, started_at DESC
  LIMIT ?`. Create `src/tracker/lib/bodyPartCard.ts` (pure): `startsFromRoutines({ following, recentRoutineIds })`
  returns true when `following` or when at least 2 entries are non-null and non-empty; `topCard(card, fullCard)`
  returns `{ ...card, kind: 'none', primary: null, secondary: null }` when `fullCard` and `card.kind` is `'next'` or
  `'doneToday'`, else `card` unchanged. Proof: new `test/tracker/bodyPartCard.test.ts`: 2 of 3 routine ids gives
  true (scenario "member moves to routines"); 1 of 3 gives false (scenario "one routine workout does not move the
  card"); following with no workouts gives true (scenario "member who follows a plan"); `topCard` keeps
  `continue` and `editing` (scenario "still works: open workout on top"); negative: an empty-string routine id
  does not count.
- [ ] 1.5 Add the store action `startPicked: (list: Exercise[]) => Promise<void>` to
  `src/tracker/store/activeWorkoutStore.ts` (additive; do not change `addExercises` or `startEmpty`): call
  `get().startEmpty()` at once, remember `startedAt`, then build cards exactly as `addExercises` does but with
  `buildDraftExercise(ex, 3, …)`, and apply them only if the workout is still untouched (copy the `untouched()` check
  from `startEmptyRemembered`). Proof: new `test/tracker/startPicked.test.ts`: 4 exercises give 4 cards in order with
  3 sets each (scenario "start with picks"); `startedEmpty` is true after; negative: if the member added an exercise
  before the cards arrive, nothing is replaced. Existing `emptyWorkoutMemory` tests stay green (scenario "still
  works: start empty workout with a remembered list").

## 2. Member app: body drawings (apps/mobile, scripts)

- [ ] 2.1 Add `apps/mobile/scripts/gen-body-part-art.py` (copy of the board's
  `D:/Apps/ForgeAI/review-pictures/f438-brainstorm/board/bodyart.py` parser) that reads
  `src/tracker/catalog/bodyMapPaths.ts` and writes `src/tracker/catalog/bodyPartArt.ts` with, for each part and
  figure (`male`, `female`): the view (`front` or `back`), `viewBox` from these crops (x, y, size as fractions of
  the 724 x 1448 view): Chest front (0.17, 0.10, 0.66) lit `chest`; Back back (0.13, 0.09, 0.74) lit `lats`,
  `upper_back`, `traps`, `lower_back`; Shoulders front (0.17, 0.10, 0.66) lit `front_delts`; Arms front (0.04,
  0.13, 0.92) lit `biceps`, `triceps`, `forearms`; Legs front (0.16, 0.42, 0.68) lit `quads`, `adductors`,
  `calves`; Core front (0.19, 0.17, 0.62) lit `abs`, `obliques`; the outline and idle paths inside the crop; the lit
  paths. Header comment: generated, MIT source (react-native-body-highlighter), how to re-run. Proof: run the script
  once, commit the generated file; new `test/tracker/bodyPartArt.test.ts`: 6 parts x 2 figures exist and each has
  at least one lit path.
- [ ] 2.2 Create `src/tracker/components/BodyPartArt.tsx` (`React.memo`, props `part`, `figure`, `size`, `dark`):
  draws the generated paths with `react-native-svg`: body `MAP_BODY` (light look `MAP_BODY_LIGHT`), idle muscles
  `MAP_IDLE` (light `MAP_IDLE_LIGHT`), a thin outline `mapOutline(dark)`, lit muscles filled with a
  `LinearGradient` from `color.accent` opacity 1 (top) to 0.78 (bottom) and stroked with `color.accent` at opacity
  0.28, width = size / 40. `accessible={false}` (the tile carries the label). Proof: scenarios "gym colour reaches
  the drawings", "female figure", "light look" in the UAT pictures of task 6.1 (blue gym, female figure, light look).

## 3. Member app: the Workout tab card (apps/mobile)

- [ ] 3.1 Create `src/tracker/components/BodyPartCard.tsx`, props `size: 'full' | 'slim'`, `onNext`,
  `onStartEmpty`. Full: heading "Which body parts do you want to train?" (type.h3, Sora), a 3 x 2 grid of tiles in
  PART_ORDER, each tile = `BodyPartArt` (72 dp) over the label ("Chest", "Back", "Shoulders", "Arms", "Legs",
  "Core"); a tap calls `tap()` from `src/lib/haptics.ts` and `togglePart`; a ticked tile has a 2 dp `color.accent`
  border, `accentTint(0.1)` fill and a small check badge; `accessibilityRole="checkbox"`,
  `accessibilityState={{ checked }}`. Under the grid one full-width button: "Pick a body part" disabled with no
  tick, "Next" with one or more (calls `onNext`); under it the text link "Start empty workout" (calls
  `onStartEmpty`). Slim: one pressable row (small `BodyPartArt` of Chest, 28 dp; the same heading; a down arrow
  icon), `accessibilityRole="button"`, `accessibilityState={{ expanded }}`; a tap opens the full card in place (local
  state, starts closed each time the component mounts) and the arrow turns up; under the row the link "Start empty
  workout". Proof: scenarios "new member sees the full card first", "slim row opens the full card", "untick the
  only part" in UAT 6.1 pictures; type check in CI.
- [ ] 3.2 In `src/tracker/components/WorkoutRoutines.tsx`, replace line
  `{!active ? <TileButton label="Start empty workout" icon="plus" onPress={onStartEmpty} /> : null}` with
  `{!active ? <BodyPartCard size={cardSize} onNext={onPickNext} onStartEmpty={onStartEmpty} /> : null}`; add props
  `cardSize: 'full' | 'slim'` and `onPickNext: () => void`. Keep `TileButton` (still used by "New routine" and
  "Find a plan"). Proof: scenario "still works: new routine and find a plan" (flow part j or the whole run); the
  test files that name this component (`test/plan/r721RoutineLimit.test.ts`, `test/tracker/dragGrip.test.ts`,
  `test/tracker/r725DragScroll.test.ts`) stay green.
- [ ] 3.3 In `src/app/(tabs)/workout.tsx`: in the existing focus effect next to `getTodayPlan`, also read
  `recentRoutineIds(3)` (failure = treat as `[]`, report with `reportCaught('workout/start-kinds', e)`); keep it in
  state; compute `fullCard = !startsFromRoutines({ following, recentRoutineIds })`; pass `topCard(card, fullCard)`
  wherever `card` is used today (the Up next card, `onRoutine`, `week`, the tip and `upNextExtra`), so a hidden card
  also hides its tip; pass `cardSize={fullCard ? 'full' : 'slim'}` and `onPickNext={() =>
  router.push('/session/pick')}` to `WorkoutRoutines`. Proof: scenarios "returning member who picks by body part sees
  the same full card", "member moves to routines", "member goes back to body parts", "member who follows a plan" in
  UAT 6.1; unit test 1.4.
- [ ] 3.4 Starting a workout from anywhere clears the picks: call `usePickStore.getState().clear()` inside
  `startPicked` after `startEmpty()` (task 1.5) only. The card's ticks stay after Back from "Pick exercises" (no
  clear there). Proof: scenarios "back from the exercises keeps the ticks" and "app killed before a start" in UAT 6.1.

## 4. Member app: the "Pick exercises" screen (apps/mobile)

- [ ] 4.1 Create `src/tracker/components/PickRow.tsx` (`memo`): the exercise picture (tap opens the demo, as
  `ExerciseListRow` does), the name (type.bodySemi), the gear word from `GEAR_LABEL`, and on the right a 28 dp round
  badge: empty ring when not picked, `color.accent` fill with the pick number when picked. The whole row (except the
  picture) toggles; `accessibilityRole="checkbox"`, `accessibilityState={{ checked }}`, label "<name>, <gear>" plus
  ", number <n>" when picked. Proof: scenarios "pick in order" and "untick the first pick" in UAT 6.1.
- [ ] 4.2 Create `src/app/session/pick.tsx`: header title "Pick exercises" with a back control; search box
  placeholder "Search exercises"; a horizontal row of 6 `Chip`s (PART_LABEL words, ticked = `parts`), a tap calls
  `tap()` and `togglePart`, adding a part scrolls the list to its section; the line "Tap each exercise you want to
  do."; then one section per ticked part (all 6 when none is ticked) in PART_ORDER, each a `PART_LABEL` heading, the
  first 5 of `partExercises(...)`, then the link "See all <word> exercises" with words chest, back, shoulder, arm,
  leg, core (for example "See all chest exercises"); a tap shows the whole section in place and the link goes. Data:
  `getAllTrackerExercises()` and `getHiddenExerciseIds()` on mount and when `useExerciseList` version changes;
  failure shows `<LoadError what="your exercises" onRetry=… />`. Proof: scenarios "one body part", "most common
  first", "see all", "add a part on the exercise screen", "remove a part that has picks", "every chip off", "the card
  follows the chips", "exercises cannot be read" (negative: the load fails once, Try again reads again; unit test
  with a throwing reader in `test/app/pickScreen.test.ts` only if the screen test harness exists, else UAT 6.1).
- [ ] 4.3 Search on the same screen: a typed query replaces the sections with
  `filterExercises(visible, query)` rows (PickRow, same toggling); no match shows `didYouMean` as today's list does
  and the row "Create “<typed>”" from `createOffer`; "Create" runs `startPicked(picked)` then
  `router.replace('/session/active')` and `router.push('/library/new?for=workout&name=' + encodeURIComponent(typed))`.
  Clearing the box shows the sections again. Proof: scenarios "search and pick", "clear the search", "create from
  search" in UAT 6.1; still works "add exercises mid-workout" (whole run).
- [ ] 4.4 The tray and the button, pinned at the bottom above the safe area and the keyboard (copy the
  `KeyboardAvoidingView` set-up of `src/app/session/add-exercise.tsx`): with picks, a horizontal row of 40 dp
  pictures with their numbers (a tap unticks); the button "Pick exercises to start" (disabled, no pick), "Start
  workout (1 exercise)", "Start workout (<n> exercises)". The button runs
  `runGuarded(startingRef, async () => { await startPicked(pickedExercises); router.replace('/session/active'); },
  () => setStartError(START_FAILED))` from `src/lib/guardedAction.ts`; the error line shows "Couldn't start the
  workout. Try again." under the button and the picks stay. Proof: scenarios "start with picks", "an exercise done
  before", "double tap on start" (negative: 2 quick taps open exactly one workout), "start fails" in UAT 6.1 and
  unit test 1.5.
- [ ] 4.5 Back (header back, Android back, iPhone edge swipe) leaves with the picks and parts kept (no clear). Proof:
  scenario "back and return" in UAT 6.1 (Android) and 6.2 (iPhone).

## 5. Member app: the first-set hint (apps/mobile)

- [ ] 5.1 In `src/app/session/active.tsx`: on mount, when not editing, read `getWorkoutCounts(todayISO()).total`
  once; when it is 0, the first set row of the first exercise card shows a small accent callout "Do your set, then
  tap this box." with an arrow to its tick box, until any set is ticked or the workout ends. Put the rule in a pure
  `showsFirstSetHint({ finishedTotal, editing, anyTicked })` in `src/tracker/lib/firstSetHint.ts`. Proof: new
  `test/tracker/firstSetHint.test.ts`: total 0, not editing, nothing ticked shows it (scenario "first workout shows
  the hint"); after a tick it goes (scenario "the hint goes after a tick"); total 1 hides it (scenario "no hint
  later"); negative: an edit never shows it. Still works: "watch shows the picked workout" (flow part w).

## 6. Tests and UAT on both platforms (apps/mobile/qa, .maestro, .github)

- [ ] 6.1 Android UAT: add `apps/mobile/qa/uat-rel-f438a-pick.yaml` and a part `part_uf438a` in
  `apps/mobile/qa/run-device-qa.sh` (copy the `part_u444` pattern; add `uf438a` to `GATE_PARTS`). Start: gate-demo,
  then "Remove demo data" as `uat-rel-r704-b-erase.yaml` does (an empty app = a new member). Steps, each with a
  picture `rel-f438a-*.png` read by you: (a) the full card shows the heading, 6 tiles, disabled "Pick a body part",
  "Start empty workout"; (b) tap Chest twice (button disabled again), then Chest and Arms, "Next"; (c) Chest section
  lists the 5 in order; "See all chest exercises"; (d) tap Barbell Bench Press, Incline Dumbbell Press (1, 2), untick
  1 (the other shows 1), pick Triceps Pushdown; (e) tap the "Back" chip (section appears), untick "Arms" (Triceps
  Pushdown stays in the tray); (f) search "lat pull", pick Lat Pulldown, clear; (g) Back to the tab: Chest and Back
  ticked; "Next" again: picks kept; (h) "Start workout (3 exercises)": 3 cards, 3 sets each, the hint "Do your set,
  then tap this box."; tick set 1: the hint goes; finish; (i) the tab shows the full card, no "Up next" routine card;
  (j) seed 2 routine workouts (start a routine from its card twice and finish) and the tab shows "Up next" on top and
  the slim row; tap it: the full card opens; (k) "Start empty workout" link opens the remembered empty workout;
  (l) light look and a blue gym (the `ulook` part's switch) pictures of the card; (m) female figure (Profile, "Body
  figure") picture. Steps (a), (b), (i), (j) also prove the scenarios "six tiles in order", "the card sits above
  the Routines heading", "the screen opens from Next", "slim row with the link" and "no routine suggestion above the
  full card". Proof: the part passes in qa-device with `only=uf438a`; pictures attached to the run.
- [ ] 6.2 iPhone UAT: add `.maestro/ios/f438a-pick.yaml` (steps a, b, d, g, h of 6.1 on an empty app) and run it in
  `.github/workflows/ios.yml` with the same loop pattern as the `plus-*` flows (fresh install, `save_tree`, an error
  line on failure). Proof: the ios.yml run passes and its pictures show the card, the screen and the workout.
- [ ] 6.3 Regression, no new code: run the whole qa-device phone test once on the land/ branch (it holds every flow
  that taps "Start empty workout" and parts u436, u444, u482, u484). Scenarios "still works: test flows that tap Start
  empty workout", "still works: start empty workout with nothing remembered", "still works: a workout is already
  open", "still works: gym workout of the day", "still works: import offer on an empty app", "still works: swap an
  exercise", "still works: a long-time member with many workouts and no routines" (the demo + 500 workouts profile).
  Any red that comes from a test's own setup gets a row in `docs/TIME-LOST/time-lost-to-faulty-tests.md` the same day.

## 7. Words, help and notes (deploy/panel, apps/mobile, docs)

- [ ] 7.1 Member words: every new word in this change is exactly as quoted in proposal.md "Words members read" and
  these tasks. Proof: grep the built strings against that list in the PR text; words_guard passes on commit.
- [ ] 7.2 Help: in `deploy/panel/helpArticles.js` (line ~681), replace 'Open the Workout tab. Tap "Start routine" on
  a routine, or "Start empty workout".' with 'Open the Workout tab. Tap the body parts you want to train, tap "Next",
  then tap your exercises. Or tap "Start empty workout".' in the same commit as the app code. Proof: grep shows the
  new line once and the old line nowhere.
- [ ] 7.3 Member What's new draft (in `src/` What's new list, not live until release): "Pick the body parts you want
  to train on the Workout tab, then tap the exercises you want. The most common ones come first, with pictures."
  Proof: the What's new test file for the draft list stays green.
- [ ] 7.4 PROGRESS.md waiting list: one line for F438 part A. docs/system-map rows F-phone-102, F-phone-234,
  F-phone-832 updated in the same push as the code. Proof: the system-map check in CI passes.

## 8. Preview, land, verify (.github, docs)

- [ ] 8.1 Push to `preview/pick-exercises-by-body-part` (workflow `preview.yml`, F408). Send him the Preview app
  link with "what to try": a new member's card; Chest and Arms; change parts on the screen; start; finish; the tab
  after 2 routine workouts. Fix his finds on that branch. If `.github/workflows/preview.yml` is not on origin/main
  when you reach this task, write that under "## Open from build" and stop.
- [ ] 8.2 After his "looks good": a NEW commit that writes `Preview yes: "<his words>" (<date time>)` in this file;
  push it as the head of `land/pick-exercises-by-body-part`; read the GitHub Actions result (tests, type check,
  qa-device whole run, ios.yml).
- [ ] 8.3 UAT for the Full lane on Android and iPhone with pictures (6.1, 6.2) at his phone settings (Pixel width,
  large display size, his font scale), on a Monday and a 1st of the month; read every picture.
- [ ] 8.4 Fresh-eyes review: the `fresh-eyes-screens` helper gets only the before and after pictures of the Workout
  tab (new member, routine starter, plan follower), "Pick exercises" (sections, search, tray) and the first workout
  with the hint; fix every real finding; then `screen-critic` on the same pictures.
- [ ] 8.5 A fresh agent runs openspec-verify-change and writes `verify.md`: one row per scenario with its exact
  title, built, proof (run id, picture or test name) and PASS.

## Workflow follow-up

- Part B (`first-workout-to-routine`) ships in the same release; its build starts after this change's land/ push.
- Archive with openspec-archive-change after verify.md is all PASS; the archive updates openspec/specs and
  docs/system-map.

## Open from build
