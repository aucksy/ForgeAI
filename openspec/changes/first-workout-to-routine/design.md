# Design: save a workout as a routine at Finish (F438 part B)

## Context

See proposal.md (Why, Owner summary) and the two specs. Facts from origin/main 562b06fc8:

- `FinishSheet` (`src/tracker/components/FinishSheet.tsx`) has one main button "Finish workout" (testID
  `finish-save`) and "Keep going"; `askName` shows the "Name" box for a workout with no routine; `onFinish(choice)`
  gets `{ keepUnticked, endedAt, name, note }`.
- `active.tsx` `onFinish` saves through the store's `finish()`, works out the LW-11 "Update routine" offer before the
  save, hands it to the summary with `holdRoutineOffer(id, offer)` (`src/tracker/services/routineOffer.ts`), then
  `router.replace('/session/finish')`. A failed save shows "Could not save" and keeps the sheet.
- The summary (`src/app/session/finish.tsx`) already offers "Save as routine" to a member with 0 routines
  (`offersFirstRoutine`, `saveFirstRoutine`, words `SAVE_FIRST_ROUTINE` in
  `src/tracker/services/saveFirstRoutine.ts`); it saves to "My routines" (`createRoutineFromWorkout`, folderId null,
  RP-08) and handles the Basic limit with `showIfRoutineLimit`.
- Own routines and the limit: `countOwnRoutines()` (`src/plan/routineLimit.ts`), `memberAccessNow()`,
  `ownRoutinesWouldGoOver(access, have, adding)`, `FREE_OWN_ROUTINES` (4).
- R-436 memory: `last_empty_workout_v1` (`src/tracker/services/emptyWorkoutMemory.ts`) holds `{ at, items: [{ id,
  sets }] }`; it is in `META_IN_BACKUP` (`src/backup/backupCoverage.ts`) and in the cloud copy as packed item
  `'empty'` (`src/cloud/pack.ts`).
- The Routines section (`WorkoutRoutines.tsx`) draws `RoutineCard` (name, badge, `exerciseLine(r)`), the guide card
  `FirstRoutineCard` (`guideCardShows` in `src/tracker/lib/firstRoutine.ts`: 0 routines, not demo, not done), and
  "No routines yet. Make your own, or explore ready programs." when empty.
- 47 flow files in `apps/mobile/qa` tap `text: "Finish workout"` in the sheet (most with `above: text: "Keep
  going"`), many through `sub-uat-r358-finish.yaml`.
- Part A adds `homePart(ex)` (`src/tracker/lib/partExercises.ts`) and `PART_ORDER`, `PART_LABEL`
  (`src/tracker/store/pickStore.ts`); part B uses them and is built after part A lands.

## Goals / Non-Goals

**Goals:**
- One pure eligibility rule and one pure naming rule, both tested.
- Reuse today's summary save path, limit pop-up and failure words; no second way to make a routine.
- Keep every flow that finishes a workout working with one mechanical change.

**Non-Goals:**
- No folder choice at Finish; no automatic save; no change to "Update routine", the workout menu's "Save as routine",
  the routine editor, plans or the watch.
- No change for gym owner, staff, trainer or HQ.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
| --- | --- | --- | --- |
| `FinishSheet.tsx`: two finish buttons and a line when eligible | Every finish; 47 flows tap "Finish workout" | still works: finish a routine workout; still works: test flows that finish a workout | `test/tracker/finishFlow.test.ts`, `finishName.test.ts` (existing); qa whole run; part u358 |
| `active.tsx` `onFinish`: carries the save choice to the summary | Every finish, edits, LW-11 | still works: finish an edit; finish fails | new `routineSave.test.ts`; parts u358, u576 |
| `finish.tsx` summary: saved card, failure, "Will you do these exercises again?" | Every summary; LW-11 "Update routine"; target box (R-673) | save and finish; just finish with no routines | qa part `uf438b`; part u576 (summary with Update routine) |
| `saveFirstRoutine.ts`: new words, name from body parts | Summary offer at 0 routines | just finish with no routines | new tests in `test/tracker/saveFirstRoutine.test.ts` |
| R-721 limit (`routineLimit.ts`, `routineLimitPrompt.ts`, read only) | Every routine add | Basic member at the routine limit; the limit is reached at the same moment | `test/plan/r721RoutineLimit.test.ts` stays green; new eligibility test |
| `WorkoutRoutines.tsx` `RoutineCard`: "You did these exercises on <day>." | Every routine card; drag order (R-725) | saved routine on the next open; started once | `test/tracker/dragGrip.test.ts`, `r725DragScroll.test.ts` green; part `uf438b` |
| `WorkoutRoutines.tsx` empty state: "<Weekday>’s workout" card | Members with 0 routines | coming back without saving; do it again | part `uf438b`; parts u436, u444 |
| `FirstRoutineCard` / `guideCardShows`: waits for a first workout | F186 guide (F-phone-725, F-phone-1111) | brand-new member; still works: the guide after a workout with nothing to repeat | `test/tracker/firstRoutine.test.ts` updated; part u725 |
| New meta key `routine_from_workout_v1` | Backup file, cloud copy, restore | restored backup | `test/backup/backupCoverage.test.ts`; `test/cloud/pack.test.ts` |
| `deploy/panel/helpArticles.js` routines article | Help page | help says where saved routines are | grep check |
| Gym panel | Gym staff | none: routines are never shown to the gym | none |

## Who sees what

| Role or state | Sees at Finish | Sees on the summary | Sees in the Routines section |
| --- | --- | --- | --- |
| New member, first workout, Chest and Arms | Name "Chest & Arms", the line, "Save as routine and finish", "Just finish", "Keep going" | "Saved as a routine" card, or after "Just finish" "Will you do these exercises again?" | The routine with "You did these exercises on Monday.", or "Monday’s workout" |
| Member with routines, a new set of exercises, room left | Same sheet as above | Saved card, or nothing after "Just finish" | The new routine with its line |
| Same exercises as an own routine | "Finish workout" as today | As today | As today |
| Started from a routine or plan day | "Finish workout" as today | "Update routine" when changed, as today | As today |
| Editing a past workout | As today | As today | As today |
| Basic with 4 own routines | "Finish workout" as today (no pop-up) | As today | As today, with the Plus offer where it is today |
| Plus member | The save choice whenever eligible | Saved card | The new routine |
| Demo | The save choice when eligible (demo plan routines are not own routines) | Saved card | The guide card stays hidden in the demo, as today |
| Offline | Same; all on the phone | Same | Same |
| Gym owner, staff, trainer, HQ | none: they never see routines | none | none |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
| --- | --- | --- | --- | --- |
| Member saves a routine at Finish | Nobody (member-only data) | Nothing | Not told | n/a |
| Member finishes the workout | Their gym, if any | "Last workout" date, as today | Cloud sync, as today | As today |

## Sources of truth and refresh

| Data | Source of truth | Read again when |
| --- | --- | --- |
| Own routines, their exercises and names | Local SQLite (`listAllRoutines`, `countOwnRoutines`) | The Finish sheet opens; the tab comes into view |
| Member access (Basic or Plus) | `memberAccessNow()` | The Finish sheet opens |
| The save choice | `onFinish` choice, handed to the summary in memory (`holdRoutineSave`) | Once, when the summary opens |
| "Saved from a workout" date per routine | New meta key `routine_from_workout_v1` (`{ v: 1, r: { [routineId]: dateISO } }`), backup and cloud pack item `'rfrom'` | The tab comes into view |
| Remembered empty workout | `last_empty_workout_v1` (R-436) | The tab comes into view |

## Android and iPhone

Same code. The sheet's footer has 3 buttons with the save choice; on a short or sideways screen (`tight`, R-705)
only "Save as routine and finish" stays pinned and "Just finish" and "Keep going" end the part that scrolls, as
"Keep going" does today. The rename box uses the same `TextInput` set-up as the sheet's Name box on both.

## Decisions

**D1. Eligibility is one pure function.** `routineSaveChoice({ fromRoutine, editing, doneExerciseIds,
ownRoutineExerciseSets, access, ownCount })` in `src/tracker/lib/routineSaveChoice.ts`: true only when not
`fromRoutine` (routine id or plan day id set), not `editing`, `doneExerciseIds` not empty, no own routine with the
same set of ids, and `!ownRoutinesWouldGoOver(access, ownCount, 1)`. `active.tsx` reads the inputs when the sheet
opens (one `Promise.all`; any failure = no choice, today's sheet). Alternative: work it out inside the sheet. Rejected:
the sheet stays a view.

**D2. The name is one pure function.** `routineNameFor(exercises, takenNames, fallback)` in the same file: parts by
`homePart` in `PART_ORDER`, words from `PART_LABEL`, joined "A", "A & B", "A, B & C", 4+ "Full body", none =
`fallback` (the time-of-day name from `defaultWorkoutName`); " 2", " 3" added against `takenNames` (case-blind). When
eligible, the sheet's `defaultName` becomes this name; otherwise it stays as today, so no default changes for other
workouts.

**D3. Two buttons, one handler.** `FinishChoice` gets `saveRoutine: boolean`. "Save as routine and finish" (testID
`finish-save-routine`) sends true; "Just finish" (testID `finish-save`, the plain finish as today) sends false.
Without the choice, "Finish workout" keeps testID `finish-save`.

**D4. The routine is made on the summary, after the workout is saved.** `onFinish` saves as today; with
`saveRoutine`, it calls `holdRoutineSave(id, name)` (new, next to `holdRoutineOffer`). The summary takes it once and
runs `saveFirstRoutine(data, name)` (extended with an optional name), then shows the saved card; failure shows
`SAVE_FIRST_ROUTINE.failed` with "Try again"; the limit race shows the pop-up through `showIfRoutineLimit`. This keeps
"nothing waits between the save and the summary" (LW-11) and reuses one save path. Trade-off: if Android kills the
app in the second between the two screens, the routine is not made (the workout is); see Risks.

**D5. The "Saved from" link is a small meta map.** On every routine made from a workout (D4 and the
"<Weekday>’s workout" card), write `routineId -> workout dateISO` into `routine_from_workout_v1`. The tab drops ids
whose routine was finished once (`SELECT DISTINCT routine_id FROM workout_sessions WHERE routine_id IN (...)`) or no
longer exists. Added to `META_IN_BACKUP` and to the cloud pack as item `'rfrom'`, the same way R-436 added `'empty'`.

**D6. The "<Weekday>’s workout" card replaces the empty line.** Shown when own routines = 0, R-436 memory exists, and
no workout is open. "Do it again" calls the tab's existing `onStartEmpty`; "Save as routine" builds the routine from
the memory items (`id`, `sets` as working sets) with `routineNameFor`, then writes D5 with the memory's `at` date.

**D7. The guide card waits.** `guideCardShows` gets two inputs: `finishedTotal` (from `getWorkoutCounts`) and
`notSavedCard`; it shows only when `finishedTotal > 0` and not `notSavedCard`, plus today's rules (question 1).

**D8. Flows.** In every `apps/mobile/qa/*.yaml` and `.maestro/**/*.yaml`, a `tapOn` of `"Finish workout"` that taps
the sheet's button (it has `above:` "Keep going", or it follows a wait for `'Finish workout\?'`) becomes
`"Finish workout|Just finish"`. The tap that opens the sheet (the button under the cards) stays "Finish workout".

**D9. Words.** New and changed words are in the proposal; they pass member-words before the board is redrawn. The
summary offer's words change: line "Will you do these exercises again?", buttons "Save as routine" and "Not now";
saved text "Saved as a routine" + "Next time, find it under Routines on the Workout tab.".

**D10. Design board.** The Finish sheet's footer and the summary cards are new layout: stage 2 of the board is
redrawn and labelled with this change.

## Risks / Trade-offs

- [47 flows tap "Finish workout" in the sheet] → D8's one rule, applied by a script and checked by a grep that finds
  no sheet tap without "Just finish"; the whole qa-device run before land.
- [App killed between the save and the summary] → The routine is not made; the workout is saved, and at 0 routines the
  "<Weekday>’s workout" card offers "Save as routine" on the next open. Rare (under a second).
- [A member trains many different mixes] → They get the choice each time; "Just finish" costs the same one tap as
  today. Basic stops at 4 own routines with no pop-up at Finish.
- [Name clash with a gym plan routine called "Chest"] → `takenNames` holds own routines only; a gym routine with the
  same name is in another folder and allowed, as today.
- [Removing the summary's old line "Do this again next time? ..."] → Replaced by the new card with the same button
  "Save as routine"; flows that tap "Save as routine" on the summary keep working.

## Migration Plan

No data migration: the new meta key starts empty; routines saved before this change show no "You did..." line.
Preview first (Gate "Preview: yes"), land after his "Preview yes", with part A already landed. Rollback: revert the
commit; the meta key is ignored by older code.

## Open Questions

none: the 3 product questions are in the proposal; every technical choice is above.
