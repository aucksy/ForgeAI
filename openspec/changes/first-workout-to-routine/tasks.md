# Tasks (F438 part B: save a workout as a routine at Finish)

Read first: proposal.md, design.md (decisions D1 to D13), specs/routine-from-workout/spec.md and
specs/workout-tab-routines/spec.md. Build only after part A (`pick-exercises-by-body-part`) is on main: this change
imports `homePart` (`src/tracker/lib/partExercises.ts`) and `PART_ORDER`, `PART_LABEL`
(`src/tracker/store/pickStore.ts`). Paths are under `apps/mobile/` unless they start with another top folder.
Nothing heavy on this laptop: tests, type checks and builds run in GitHub Actions; locally at most one small test
file. Stage path-scoped; never `git add -A`. Commit with `git commit -F`.
Owner picks: the Gate's "Owner yes" line names his answers to the 2 questions. Tasks follow pick A; a task marked
"(pick B)" says what changes when he picked B.

## 1. Member app: rules (apps/mobile)

- [ ] 1.1 Create `src/tracker/lib/routineSaveChoice.ts` (pure): `routineSaveChoice({ routineId, routineExists,
  planDayId, editing, doneExerciseIds, ownRoutineExerciseSets, ownCount })` as design D1: false when `routineId` is a
  non-empty string and `routineExists` is true, when `planDayId` is set, when `editing`, when `doneExerciseIds` is
  empty, when a set in `ownRoutineExerciseSets` equals the done ids (order-blind), or when `ownCount >=
  FREE_OWN_ROUTINES` (`src/plan/routineLimit.ts`); else true. (pick B: replace the last test with
  `ownRoutinesWouldGoOver(access, ownCount, 1)` and add `access` to the input.) Proof: new
  `test/tracker/routineSaveChoice.test.ts`: 0 routines, Chest and Arms ids gives true (scenario "a new member's first
  workout"); the same ids in another order as an own routine gives false ("same exercises as a routine"); ownCount 4
  gives false ("Basic member at the routine limit", "Plus member with 4 routines"); ownCount 0 with gym plan
  routines not counted gives true ("gym plan routines do not count"); `routineId: ''` gives true, and an id with
  `routineExists: false` gives true ("a repeat of a deleted routine"); negative: an existing routine id, a plan day
  id and `editing` each give false ("still works: finish a routine workout", "still works: finish an edit").
- [ ] 1.2 In the same file, `routineNameFor(exercises, takenNames, fallback, ownName)` as design D2; `exercises` is
  `{ muscles: { primary: string[] } }[]`. A non-empty trimmed `ownName` is returned as it is. Proof: tests: Barbell
  Bench Press, Incline Dumbbell Press, Triceps Pushdown give "Chest & Arms" ("two body parts"); Chest, Back, Legs,
  Core give "Full body" ("four body parts"); "chest & arms" taken gives "Chest & Arms 2", both taken gives "Chest &
  Arms 3" ("name already used"); a cardio-only list gives the fallback ("cardio only"); three parts give "Chest, Arms
  & Core" ("three body parts"); `ownName` "Morning pump" gives "Morning pump" ("a repeated workout keeps its name").
- [ ] 1.3 Create `src/tracker/services/routineFromWorkout.ts`: `ROUTINE_FROM_KEY = 'routine_from_workout_v1'`;
  `markSavedFrom(routineId, dateISO)`, `readSavedFrom(): Promise<Record<string, string>>`, pure
  `pruneSavedFrom(map, startedRoutineIds)` that drops ONLY the started ids (ids with no routine stay in the map and
  are only hidden by the card), stored as JSON `{ v: 1, r: {...} }` in the meta table. Pure `savedFromLine(dateISO,
  todayISO)`: the weekday name ("Monday") when 0 to 6 days before, else "3 Nov", with " 2025" added when the year is
  not this year; returns `You did these exercises on ${day}.`. Pure `notSavedTitle(atMs, nowMs)`: `${weekday}’s
  workout` when 0 to 6 days before, else "Your previous workout". Proof: new `test/tracker/routineFromWorkout.test.ts`:
  Monday seen on Wednesday gives "You did these exercises on Monday." ("saved routine on the next open"); 10 days
  gives "You did these exercises on 3 Nov." ("an older routine"); a date last year gives "3 Nov 2025"; prune drops a
  started id and keeps a missing one ("started once"); 9 days gives "Your previous workout" ("an older remembered
  workout"); negative: a broken JSON value reads as `{}`.
- [ ] 1.4 Backup and cloud (design D5): add `'routine_from_workout_v1'` to `META_IN_BACKUP` in
  `src/backup/backupCoverage.ts`. In `src/cloud/pack.ts` add `ROUTINE_FROM_ID = 'rfrom'`, `packRoutineFrom(rows)` =
  `JSON.stringify([1, ...rows.map((r) => [yyyymmdd, r.ref])])` and `unpackRoutineFrom(json)` (refuses anything whose
  first value is not 1 or whose rows do not start with a number), next to `packEmptyWorkout`. In
  `src/cloud/copyLocal.ts` collect it like the `'empty'` item (near line 111) and add an `a.id === ROUTINE_FROM_ID`
  branch next to the `EMPTY_WORKOUT_ID` apply branch (near line 565, pattern of `applyEmptyWorkout`); unknown routine
  refs are dropped. In `src/backup/backupRestore.ts` add the same branch next to the `EMPTY_WORKOUT_ID` one (near
  line 72). Proof: `test/cloud/pack.test.ts` new cases: a map of 2 routines packs and unpacks to the same map
  ("restored backup"); every packed row starts with a number, so an old-style "Add to what's here" plan (first value
  must be a string) keeps none of them; negative: an unknown routine ref is dropped on apply.
- [ ] 1.5 `src/tracker/lib/narrowWindow.ts`: add `'Save as routine and finish': 'Save routine and finish'` to `SHORT`. Proof:
  `test/tracker/narrowWindow.test.ts` new case: a 300 dp bar at font scale 1.3 gives "Save routine and finish" ("narrow
  screen").

## 2. Member app: the Finish sheet (apps/mobile)

- [ ] 2.1 `src/tracker/components/FinishSheet.tsx`: new optional props `saveChoice?: boolean` and `defaultName`
  (already there) read once; add `saveRoutine: boolean` to `FinishChoice` (existing callers send false). With
  `saveChoice`: under the Name box the line "Save these exercises as a routine to start them in one tap next time." (type.sub,
  inkSecondary); the footer: `PrimaryButton` with `buttonLabel('Save as routine and finish', barW, fontScale)` (testID
  `finish-save-routine`, icon check, sends `saveRoutine: true`), then a secondary button "Just finish" (testID
  `finish-save`, sends false), then "Keep going"; when `tight`, only the main button stays pinned and "Just finish"
  and "Keep going" end the part that scrolls. Without `saveChoice`: exactly today's sheet. Both finish buttons are
  disabled while `saving` or with no ticked set. Proof: `test/tracker/finishFlow.test.ts` new cases: with
  `saveChoice` both labels show and send the right flag; without it only "Finish workout" (testID `finish-save`)
  shows ("still works: finish a routine workout").
- [ ] 2.2 `src/app/session/active.tsx` (design D11): in the handler that OPENS the sheet, before it sets the sheet
  open, run one `Promise.all` of `listAllRoutines()`, `countOwnRoutines()` and `getTrackerExercisesByIds(done ids)`
  raced against a 300 ms timer. Inputs: done ids = cards with a ticked set; own routines = routines outside gym and
  demo folders (`folderKind`); `routineExists` = the draft's routine id is in the list. Then `saveChoice =
  routineSaveChoice(...)` and, when true, `defaultName = routineNameFor(exercises, own names, today's time-of-day
  name, draft name)`. Time out or any error: `saveChoice` false, today's name (log `[finish] save choice`). Store both
  in state and pass them to the sheet; do not recompute while it is open. In `onFinish`, after `finish()` returns
  `id`, when `choice.saveRoutine` call `await holdRoutineSave(id, name)` before `router.replace`. Proof: new
  `test/tracker/routineSave.test.ts`: a read slower than 300 ms gives `saveChoice` false ("slow read"); `finish()`
  throws, no hold is written ("finish fails"); with the existing `finishing` guard two taps give one hold ("double
  tap on a finish button").
- [ ] 2.3 Add to `src/tracker/services/routineOffer.ts`, next to `holdRoutineOffer` and built the same way:
  `holdRoutineSave(sessionId, name)` (memory plus meta key `routine_save_pending_v1` = `{ v: 1, s, n }`),
  `takeRoutineSave(sessionId)` (memory or key, then clears both; once) and `takePendingRoutineSave()` (key only, any
  session; once). Proof: `routineSave.test.ts`: taken once; negative: a second take gives null; the key alone (memory
  lost, as after the app was closed) is taken by `takePendingRoutineSave` ("app closed before the summary").

## 3. Member app: the summary (apps/mobile)

- [ ] 3.1 `src/tracker/services/saveFirstRoutine.ts` (design D12, D13): `offersFirstRoutine` treats an empty
  `routineId` as none (`!data.session?.routineId`); `routineCount()` returns `countOwnRoutines()`;
  `firstRoutineInput` counts working sets as `!x.isWarmup && x.setType !== 'drop'`; `saveFirstRoutine(data, name?,
  fillId?)`: with `fillId` only `syncRoutineToWorkout(fillId, items)`; else `createRoutine` then
  `syncRoutineToWorkout`; a fill error throws `RoutineFillError { routineId }` (new, exported); on success
  `markSavedFrom(id, data.session.dateISO)`. New words in `SAVE_FIRST_ROUTINE`: `ask: 'Will you do these exercises
  again?'`, `button: 'Save as routine'` (kept), `askLine: 'Save these exercises as a routine to start them in one tap next time.'`, `notNow: 'Not now'`, `savedTitle: 'Saved as a routine'`, `savedLine:
  'Next time, find it in "My routines" on the Workout tab.'`, `rename: 'Rename'`, `save: 'Save'`, `failed: "Couldn't
  save the routine. Your workout is saved."` (kept), `retry: 'Try again'`; remove `line` and `saved`. Proof:
  `test/tracker/saveFirstRoutine.test.ts`: `routineId: ''` with 0 routines offers ("just finish with no routines");
  the given name is used; the saved-from date is written; a fill error then a retry with `fillId` makes one routine
  ("the routine cannot be saved"); a drop set is not counted.
- [ ] 3.2 `src/app/session/finish.tsx`: on load, `takeRoutineSave(id)`; when present, run `saveFirstRoutine(data,
  held.name)` once and show the card "Saved as a routine" (green check, the name, the exercise names one per line,
  "Rename", and `savedLine`). Failure: `isRoutineLimitError(e)` shows `failed` only (no button, no pop-up);
  `RoutineFillError` keeps its `routineId` and "Try again" calls `saveFirstRoutine(data, name, routineId)`; any other
  error: "Try again" runs the save once more. Proof: scenarios "save and finish", "the routine cannot be saved", "the
  limit is reached at the same moment" (unit test: create throws `RoutineLimitError`, the card state is `failed`
  with no retry), "offline" in UAT 6.1.
- [ ] 3.3 "Rename" turns the name into a `TextInput` (max 60, same style as the sheet's Name box) with "Save";
  "Save" calls `updateRoutine(routineId, { name })` from `src/tracker/db/routineRepo.ts` and shows the new name; the
  workout's own name does not change. Proof: scenario "rename on the summary" in UAT 6.1.
- [ ] 3.4 Today's offer (`offersFirstRoutine`, 0 own routines, not held): replace the line and button with the card
  "Will you do these exercises again?", the line `askLine`, the exercise names, a name box filled with `routineNameFor(...)` (muscles from
  `getTrackerExercisesByIds`, own routine names taken, the workout's own name kept), "Save as routine" and "Not now".
  "Save as routine" runs `saveFirstRoutine(data, name)` and turns the card into the saved card of 3.2; "Not now" hides
  the card for this summary. Proof: scenarios "just finish with no routines" and "just finish with routines" in UAT
  6.1.

## 4. Member app: the Routines section (apps/mobile)

- [ ] 4.1 `src/tracker/components/WorkoutRoutines.tsx`: on load, read `readSavedFrom()` and the started ids (new read
  `startedRoutineIds(ids)` in `src/tracker/db/startKinds.ts` from part A: `SELECT DISTINCT routine_id FROM
  workout_sessions WHERE routine_id IN (...)`); write back `pruneSavedFrom(map, started)` only when it changed; in
  `RoutineCard`, under `exerciseLine(r)`, show `savedFromLine(date, todayISO())` in type.sub, inkSecondary, when the
  routine is in the map. Also on load: `takePendingRoutineSave()`; when present, `getSessionSummary(s)` then
  `saveFirstRoutine(data, n)` once (no card; errors logged `[routines] pending save`). Proof: scenarios "saved routine
  on the next open", "an older routine", "started once", "app closed before the summary" in UAT 6.1;
  `dragGrip.test.ts` and `r725DragScroll.test.ts` stay green.
- [ ] 4.2 Same file (design D6): when `countOwnRoutines()` = 0, `readRemembered()` has items, no workout is open and
  the demo is off, show a card directly under the "New routine" / "Find a plan" row, above any folder (and in place of
  "No routines yet. Make your own, or explore ready programs." when there are no folders): title `notSavedTitle(at,
  now)`, the exercises' pictures in a row (up to 6, then "+n"), "Do it again" (main, calls `onStartEmpty`) and "Save
  as routine" (secondary: items from memory `{ exerciseId: id, workingSets: sets }`, name `routineNameFor` with
  muscles from `getTrackerExercisesByIds`, `createRoutineFromWorkout({ name, dayType: 'full', items, folderId: null
  })`, then `markSavedFrom(id, dateISO of at)`; `isRoutineLimitError` → `showIfRoutineLimit`). Proof: scenarios
  "coming back without saving", "do it again", "save it later", "a member with routines", "a member who follows a gym
  plan", "the demo" in UAT 6.1; parts u436 and u444 stay green.
- [ ] 4.3 Same file (design D7): stop drawing `FirstRoutineCard`. Keep `src/tracker/components/FirstRoutineCard.tsx`,
  `guideCardShows` and `CARD_WORDS` unchanged; remove only the import and the render. (pick B: keep the render and add
  to `guideCardShows` the inputs `finishedTotal` and `notSavedCard`: show only when `finishedTotal > 0` and not
  `notSavedCard`.) Proof: `test/tracker/firstRoutine.test.ts` stays green; UAT 6.1 step (i) ("brand-new member",
  "member with workouts and no routines").

## 5. Test flows that finish a workout (apps/mobile/qa, .maestro)

- [ ] 5.1 Write `scripts/qa/f438_finish_taps.py`: in every `apps/mobile/qa/*.yaml` and `.maestro/**/*.yaml`, a
  `tapOn` whose text is `"Finish workout"` and that has `above:` with `"Keep going"`, or that comes after an
  `extendedWaitUntil` for `'Finish workout\?'` in the same file before any other `tapOn`, gets the text `"Finish
  workout|Just finish"`; a `tapOn` with `id: "finish-save"` stays (it is "Just finish" now). Also list every flow that
  taps "Done" on a summary of an app with 0 own routines and add `scrollUntilVisible` for "Done" before that tap.
  Run it once; commit the flows and the script. Proof: the script's `--check` mode finds no sheet tap left without
  "Just finish"; scenario "still works: test flows that finish a workout" in the whole qa run.

## 6. UAT on both platforms (apps/mobile/qa, .maestro, .github)

- [ ] 6.1 Android: add `apps/mobile/qa/uat-rel-f438b-routine.yaml` and `part_uf438b` in
  `apps/mobile/qa/run-device-qa.sh` (pattern of `part_u444`; add `uf438b` to `GATE_PARTS`). Start: gate-demo, then
  "Remove demo data" with `uat-rel-r704-b-erase.yaml`. Steps with pictures `rel-f438b-*.png`, each read: (a) pick
  Chest and Arms, start, tick a set each, "Finish workout": the sheet shows "Chest & Arms", the line, "Save as routine
  and finish", "Just finish" (picture at his large display size: "Save routine and finish" if it does not fit); (b) "Save as
  routine and finish": "Saved as a routine", "Rename" to "Push day", "Save"; (c) the tab: "Push day" with "You did
  these exercises on <weekday>."; (d) start "Push day" from its card, finish: the sheet shows "Finish workout" (no
  choice), the line is gone; (e) a new empty workout with exactly Push day's exercises: no choice; (f) erase again
  with `uat-rel-r704-b-erase.yaml`: "Just finish" then "Will you do these exercises again?" then "Not now"; the tab
  shows "<weekday>’s workout" under "New routine"; "Do it again" opens the remembered list; finish with "Just
  finish"; "Save as routine" on the card: the routine shows with its line; (g) airplane mode, save and finish: saved
  card; (h) `openLink: "mettleup://qa-plan?day=31"` (pattern `uat-rel-r721-routines.yaml:46`), make 3 more routines
  with "New routine" (4 own), finish a new set of exercises: no choice, no pop-up; (h2) `openLink:
  "mettleup://qa-plan?reset=1"` (free month), same finish: no choice (4 own routines); (i) erase again: the guide card
  "Make your first routine" is not on the tab before or after a first workout; (j) back up, erase, restore: "Push
  day" still shows its line. Proof: `only=uf438b` passes; pictures attached.
- [ ] 6.2 iPhone: add `.maestro/ios/f438b-routine.yaml` (steps a, b, c, f of 6.1) to `.github/workflows/ios.yml` with
  the same loop pattern as the `plus-*` flows. Proof: the ios.yml run passes with its pictures.
- [ ] 6.3 Regression, no new code: the whole qa-device phone test on the land/ branch (parts u358, u436, u444, u576,
  u725, u721 and every flow that finishes a workout). Any red from a test's own setup gets a row in
  `docs/TIME-LOST/time-lost-to-faulty-tests.md` the same day.

## 7. Words, help and notes (deploy/panel, apps/mobile, docs)

- [ ] 7.1 Every new word is exactly as quoted in proposal.md; words_guard passes on commit.
- [ ] 7.2 Help, in `deploy/panel/helpArticles.js`, same commit: in the routines article add
  'A routine is a saved list of exercises that you can start again in one tap. When you tap "Finish workout" on a workout that did not start from a routine, you may see "Save as routine and finish". Tap it to save the workout and keep its exercises as a routine. Your routines are in "My routines", under "Routines" on the Workout tab.'; in the start-a-workout article (near line 684) step 4 becomes
  'When you are done, tap "Finish workout". If your workout did not start from a routine, tap "Save as routine and finish" to save the workout and save its exercises as a routine, or tap "Just finish" to save only the workout.' Proof: grep finds each once.
- [ ] 7.3 Member What's new draft: "When you finish a workout, you can save its exercises in "My
  routines" to start them with one tap next time." (108 characters; Gemini style pass 18 Dec 2026, merged: Gemini
  added where the routine lives; its "Finish screen" name was dropped because no screen has that title.) Proof: the What's new list test stays green.
- [ ] 7.4 PROGRESS.md waiting list line for F438 part B; docs/system-map rows F-phone-725, F-phone-832, F-phone-1111
  and the finish rows updated in the same push.

## 8. Preview, land, verify (.github, docs)

- [ ] 8.1 One combined Preview (his words, 18 Dec 2026: "I won't be able to know unless the complete journey is
  experienced ... give me the final preview"): push part B on top of part A to `preview/pick-exercises-by-body-part`
  (workflow `preview.yml`, F408), in one batch with part A's preview fixes.
  Send him the link and "what to try": finish a Chest and Arms workout, save it, rename it, come back; "Just finish"
  and "Not now", then "Do it again". Fix his finds on that branch. If `.github/workflows/preview.yml` is not on
  origin/main when you reach this task, write that under "## Open from build" and stop.
- [ ] 8.2 After his "looks good": ONE new commit that writes `Preview yes: "<his words>" (<date time>)` here AND in
  part A's tasks.md; push it as the head of `land/pick-exercises-by-body-part` (one land for both parts); read the
  GitHub Actions result.
- [ ] 8.3 UAT for the Full lane on Android and iPhone at his phone settings (Pixel width, large display size, his
  font scale), on a Monday and a 1st of the month; read every picture.
- [ ] 8.4 Fresh-eyes review: `fresh-eyes-screens` gets only the before and after pictures of the Finish sheet (with
  and without the choice, normal and narrow), the summary cards and the Routines section; fix every real finding;
  then `screen-critic`.
- [ ] 8.5 A fresh agent runs openspec-verify-change and writes `verify.md`: one row per scenario with its exact title,
  built, proof and PASS.

## Workflow follow-up

- Archive after verify.md is all PASS; the archive updates openspec/specs and docs/system-map.

## Open from build
