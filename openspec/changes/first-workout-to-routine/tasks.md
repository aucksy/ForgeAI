# Tasks (F438 part B: save a workout as a routine at Finish)

Read first: proposal.md, design.md (decisions D1 to D10), specs/routine-from-workout/spec.md and
specs/workout-tab-routines/spec.md. Build only after part A (`pick-exercises-by-body-part`) is on main: this change
imports `homePart` (`src/tracker/lib/partExercises.ts`) and `PART_ORDER`, `PART_LABEL`
(`src/tracker/store/pickStore.ts`). Paths are under `apps/mobile/` unless they start with another top folder.
Nothing heavy on this laptop: tests, type checks and builds run in GitHub Actions; locally at most one small test
file. Stage path-scoped; never `git add -A`. Commit with `git commit -F`.

## 1. Member app: rules (apps/mobile)

- [ ] 1.1 Create `src/tracker/lib/routineSaveChoice.ts` (pure): `routineSaveChoice({ fromRoutine, editing,
  doneExerciseIds, ownRoutineExerciseSets, access, ownCount })` as design D1, using `ownRoutinesWouldGoOver` from
  `src/plan/routineLimit.ts`. Proof: new `test/tracker/routineSaveChoice.test.ts`: first workout with 0 routines
  gives true (scenario "a new member's first workout"); the same ids in another order as an own routine gives false
  (scenario "same exercises as a routine"); Basic with 4 gives false (scenario "Basic member at the routine limit");
  Plus with 12 gives true (scenario "Plus member with many routines"); 0 own routines with a followed gym plan gives
  true (scenario "gym plan routines do not count"); negative: `fromRoutine` true and `editing` true each give false
  (scenarios "still works: finish a routine workout", "still works: finish an edit").
- [ ] 1.2 In the same file, `routineNameFor(exercises, takenNames, fallback)` as design D2. Proof: tests: Barbell
  Bench Press, Incline Dumbbell Press, Triceps Pushdown give "Chest & Arms" (scenario "two body parts"); Chest, Back,
  Legs, Core give "Full body" (scenario "four body parts"); "chest & arms" taken gives "Chest & Arms 2", both taken
  gives "Chest & Arms 3" (scenario "name already used"); a cardio-only list gives the fallback (scenario "cardio
  only"); three parts give "Chest, Arms & Core" (scenario "three body parts").
- [ ] 1.3 Create `src/tracker/services/routineFromWorkout.ts`: `ROUTINE_FROM_KEY = 'routine_from_workout_v1'`;
  `markSavedFrom(routineId, dateISO)`, `readSavedFrom(): Promise<Record<string, string>>`,
  `pruneSavedFrom(existingRoutineIds, startedRoutineIds)` (pure part tested), stored as JSON `{ v: 1, r: {...} }`
  in the meta table. `savedFromLine(dateISO, todayISO)` (pure): weekday name ("Monday") when 1 to 6 days before or
  the same day, else short date ("3 Nov"); returns `You did these exercises on ${day}.`. Proof: new
  `test/tracker/routineFromWorkout.test.ts`: Monday seen on Wednesday gives "You did these exercises on Monday."
  (scenario "saved routine on the next open"); 10 days gives "You did these exercises on 3 Nov." (scenario "an older
  routine"); prune drops a started id (scenario "started once"); negative: a broken JSON value reads as `{}`.
- [ ] 1.4 Backup and cloud: add `'routine_from_workout_v1'` to `META_IN_BACKUP` in `src/backup/backupCoverage.ts`;
  in `src/cloud/pack.ts` add the packed item id `'rfrom'` (`[1, [routineRef, dateISO], ...]`), written and read the
  same way as `'empty'` (R-436) is. Proof: `test/backup/backupCoverage.test.ts` and `test/cloud/pack.test.ts` with a
  new case: a map of 2 routines packs and unpacks to the same map (scenario "restored backup"); negative: an unknown
  routine ref is dropped on unpack.

## 2. Member app: the Finish sheet (apps/mobile)

- [ ] 2.1 `src/tracker/components/FinishSheet.tsx`: new optional props `saveChoice?: boolean` and `onFinish` choice
  field `saveRoutine: boolean` (add `saveRoutine` to `FinishChoice`; existing callers send false). With
  `saveChoice`: under the Name box the line "Save it as a routine to start it in one tap next time." (type.sub,
  inkSecondary); the footer: `PrimaryButton` "Save as routine and finish" (testID `finish-save-routine`, icon check,
  sends `saveRoutine: true`), then a secondary button "Just finish" (testID `finish-save`, sends false), then "Keep
  going"; when `tight`, only the main button stays pinned and "Just finish" and "Keep going" end the part that
  scrolls. Without `saveChoice`: exactly today's sheet. Both finish buttons are disabled while `saving` or with no
  ticked set. Proof: `test/tracker/finishFlow.test.ts` gets cases: with `saveChoice` both labels show and send the
  right flag; without it only "Finish workout" (testID `finish-save`) shows (scenario "still works: finish a routine
  workout").
- [ ] 2.2 `src/app/session/active.tsx`: when the sheet opens, read in one `Promise.all` `listAllRoutines()`,
  `countOwnRoutines()` and `memberAccessNow()`; compute `saveChoice` with `routineSaveChoice` (done ids = cards with a
  ticked set; own routine sets = own routines' exercise ids) and, when true, `defaultName = routineNameFor(...)` with
  the own routine names; any read failure = `saveChoice` false (log `[finish] save choice`). In `onFinish`, after
  `finish()` returns `id`, when `choice.saveRoutine` call `holdRoutineSave(id, name)` before `router.replace`.
  Proof: new `test/tracker/routineSave.test.ts` for `holdRoutineSave` / `takeRoutineSave` (taken once; negative: a
  second take gives null) (scenario "double tap on a finish button" with the existing `finishing` guard); scenario
  "finish fails": the existing failure path is unchanged and no hold is written (test: `finish()` throws, no hold).
- [ ] 2.3 Add `holdRoutineSave(sessionId, name)` and `takeRoutineSave(sessionId)` to
  `src/tracker/services/routineOffer.ts`, next to `holdRoutineOffer` and built the same way. Proof: task 2.2's test.

## 3. Member app: the summary (apps/mobile)

- [ ] 3.1 `src/tracker/services/saveFirstRoutine.ts`: `saveFirstRoutine(data, name?)` uses `name` when given;
  after `createRoutineFromWorkout` returns the id, call `markSavedFrom(id, data.session.dateISO)`. New words in
  `SAVE_FIRST_ROUTINE`: `ask: 'Will you do these exercises again?'`, `button: 'Save as routine'` (kept),
  `notNow: 'Not now'`, `savedTitle: 'Saved as a routine'`, `savedLine: 'Next time, find it under Routines on the
  Workout tab.'`, `rename: 'Rename'`, `save: 'Save'`, `failed: "Couldn't save the routine. Your workout is saved."`
  (kept), `retry: 'Try again'`; remove `line` and `saved`. Proof: `test/tracker/saveFirstRoutine.test.ts` updated:
  the given name is used; the saved-from date is written.
- [ ] 3.2 `src/app/session/finish.tsx`: on load, `takeRoutineSave(id)`; when present, run
  `saveFirstRoutine(data, held.name)` once and show the card "Saved as a routine" (green check, the name, the
  exercise names one per line, "Rename", and the line `savedLine`). Failure: the card shows `failed` with a "Try
  again" button that runs the save once more; a limit refusal shows the pop-up via `showIfRoutineLimit` and the card
  shows nothing more. Proof: scenarios "save and finish", "the routine cannot be saved", "the limit is reached at the
  same moment", "offline" in UAT 6.1 (offline: airplane mode step) and a unit test of the card state machine in
  `test/tracker/routineSave.test.ts`.
- [ ] 3.3 "Rename" turns the name into a `TextInput` (max 60, same style as the sheet's Name box) with "Save";
  "Save" calls `updateRoutine(routineId, { name })` from `src/tracker/db/routineRepo.ts` and shows the new name; the
  workout's own name does not change. Proof: scenario "rename on the summary" in UAT 6.1.
- [ ] 3.4 Today's offer (`offersFirstRoutine`, 0 routines, not held): replace the line and button with the card
  "Will you do these exercises again?", the exercise names, a name box filled with `routineNameFor(...)` (own routine
  names taken), "Save as routine" and "Not now". "Save as routine" runs `saveFirstRoutine(data, name)` and turns the
  card into the saved card of 3.2; "Not now" hides the card for this summary. Proof: scenarios "just finish with no
  routines" and "just finish with routines" in UAT 6.1; `saveFirstRoutine.test.ts` keeps the `offersFirstRoutine`
  cases green.

## 4. Member app: the Routines section (apps/mobile)

- [ ] 4.1 `src/tracker/components/WorkoutRoutines.tsx`: on load, read `readSavedFrom()` and the routine ids that have
  a finished workout (new read `startedRoutineIds(ids)` in `src/tracker/db/startKinds.ts` from part A:
  `SELECT DISTINCT routine_id FROM workout_sessions WHERE routine_id IN (...)`); prune with `pruneSavedFrom`; in
  `RoutineCard`, under `exerciseLine(r)`, show `savedFromLine(date, todayISO())` in type.sub, inkSecondary, when the
  routine is in the map. Proof: scenarios "saved routine on the next open", "an older routine", "started once" in
  UAT 6.1; `dragGrip.test.ts` and `r725DragScroll.test.ts` stay green.
- [ ] 4.2 Same file: when own routines = 0, R-436 memory exists (`readRemembered()`), and no workout is open, show
  in place of "No routines yet. Make your own, or explore ready programs." a card: title "<Weekday>’s workout" (memory
  `at` 0 to 6 days before, weekday of `at`) or "Your previous workout" (older), the exercises' pictures in a row (up
  to 6, then "+n"), "Do it again" (main, calls `onStartEmpty`) and "Save as routine" (secondary: build items from
  memory `{ exerciseId: id, workingSets: sets }`, name `routineNameFor`, `createRoutineFromWorkout({ name, dayType:
  'full', items, folderId: null })`, then `markSavedFrom(id, dateISO of at)`; limit refusal → `showIfRoutineLimit`).
  Proof: scenarios "an older remembered workout" (unit test of the title rule in `routineFromWorkout.test.ts`),
  "coming back without saving", "do it again", "save it later", "a member with routines" in UAT 6.1;
  parts u436 and u444 stay green.
- [ ] 4.3 `src/tracker/lib/firstRoutine.ts` `guideCardShows`: add inputs `finishedTotal: number | null` and
  `notSavedCard: boolean`; show only when `finishedTotal > 0` and not `notSavedCard`, plus today's rules;
  `FirstRoutineCard` gets them from `WorkoutRoutines` (`getWorkoutCounts` total, the 4.2 state). Proof:
  `test/tracker/firstRoutine.test.ts` new cases: total 0 hides (scenario "brand-new member"); total 3, no memory
  shows (scenario "still works: the guide after a workout with nothing to repeat"); negative: `notSavedCard` hides.
  Part u725 stays green (its setup has finished workouts; if its first step has 0 workouts, write it under "## Open
  from build" and stop).

## 5. Test flows that finish a workout (apps/mobile/qa, .maestro)

- [ ] 5.1 Write `scripts/qa/f438_finish_taps.py`: in every `apps/mobile/qa/*.yaml` and `.maestro/**/*.yaml`, a
  `tapOn` whose text is `"Finish workout"` and that has `above:` with `"Keep going"`, or that comes after an
  `extendedWaitUntil` for `'Finish workout\?'` in the same file before any other `tapOn`, gets the text `"Finish
  workout|Just finish"`. Run it once; commit the flows and the script. Proof: the script's `--check` mode finds no
  sheet tap left without "Just finish"; scenario "still works: test flows that finish a workout" in the whole qa run.

## 6. UAT on both platforms (apps/mobile/qa, .maestro, .github)

- [ ] 6.1 Android: add `apps/mobile/qa/uat-rel-f438b-routine.yaml` and `part_uf438b` in
  `apps/mobile/qa/run-device-qa.sh` (pattern of `part_u444`; add `uf438b` to `GATE_PARTS`). Start: gate-demo, then
  "Remove demo data" (as `uat-rel-r704-b-erase.yaml`). Steps with pictures `rel-f438b-*.png`, each read: (a) pick
  Chest and Arms, start, tick a set each, "Finish workout": the sheet shows "Chest & Arms", the line, "Save as routine
  and finish", "Just finish"; (b) "Save as routine and finish": "Saved as a routine", "Rename" to "Push day", "Save";
  (c) the tab: "Push day" with "You did these exercises on <weekday>."; (d) start "Push day" from its card, finish:
  the sheet shows "Finish workout" (no choice), the line is gone; (e) a new empty workout with exactly Push day's
  exercises: no choice; (f) on a fresh empty app: "Just finish" then "Will you do these exercises again?" then "Not
  now"; the tab shows "<weekday>’s workout"; "Do it again" opens the remembered list; finish with "Just finish";
  "Save as routine" on the card: the routine shows with its line; (g) airplane mode, save and finish: saved card;
  (h) a Basic member with 4 own routines (create 3 more with "New routine"): no choice, no pop-up at Finish;
  (i) the guide card is not on a new member's tab. Proof: `only=uf438b` passes; pictures attached.
- [ ] 6.2 iPhone: add `.maestro/ios/f438b-routine.yaml` (steps a, b, c, f of 6.1) to `.github/workflows/ios.yml` with
  the same loop pattern as the `plus-*` flows. Proof: the ios.yml run passes with its pictures.
- [ ] 6.3 Regression, no new code: the whole qa-device phone test on the land/ branch (parts u358, u436, u444, u576,
  u725, u721 and every flow that finishes a workout). Any red from a test's own setup gets a row in
  `docs/TIME-LOST/time-lost-to-faulty-tests.md` the same day.

## 7. Words, help and notes (deploy/panel, apps/mobile, docs)

- [ ] 7.1 Every new word is exactly as quoted in proposal.md; words_guard passes on commit.
- [ ] 7.2 Help: in `deploy/panel/helpArticles.js`, in the routines article, add the sentence 'When you finish a
  workout, tap "Save as routine and finish" to keep its exercises. Your routines are under "Routines" on the Workout
  tab.' in the same commit. Proof: grep finds it once.
- [ ] 7.3 Member What's new draft: "When you finish a workout, you can save it as a routine. Next time, start the
  same exercises in one tap." Proof: the What's new list test stays green.
- [ ] 7.4 PROGRESS.md waiting list line for F438 part B; docs/system-map rows F-phone-725, F-phone-832, F-phone-1111
  and the finish rows updated in the same push.

## 8. Preview, land, verify (.github, docs)

- [ ] 8.1 Push to `preview/first-workout-to-routine` (workflow `preview.yml`, F408) with part A already on main.
  Send him the link and "what to try": finish a Chest and Arms workout, save it, rename it, come back; "Just finish"
  and "Not now", then "Do it again". Fix his finds on that branch. If `.github/workflows/preview.yml` is not on
  origin/main when you reach this task, write that under "## Open from build" and stop.
- [ ] 8.2 After his "looks good": a NEW commit that writes `Preview yes: "<his words>" (<date time>)` here; push it as
  the head of `land/first-workout-to-routine`; read the GitHub Actions result.
- [ ] 8.3 UAT for the Full lane on Android and iPhone at his phone settings (Pixel width, large display size, his
  font scale), on a Monday and a 1st of the month; read every picture.
- [ ] 8.4 Fresh-eyes review: `fresh-eyes-screens` gets only the before and after pictures of the Finish sheet (with
  and without the choice), the summary cards and the Routines section; fix every real finding; then `screen-critic`.
- [ ] 8.5 A fresh agent runs openspec-verify-change and writes `verify.md`: one row per scenario with its exact title,
  built, proof and PASS.

## Workflow follow-up

- Archive after verify.md is all PASS; the archive updates openspec/specs and docs/system-map.

## Open from build
