# Critic review: goldfish-critic (fresh agent, extra high effort, 17 Dec 2026, ~23:00)

Plan reviewed: f867d5d4b. Verdict: "ready after fixes, not a full rework". The critic read code only; nothing ran.
Each item: the find, then the fix decided by the planning chat (owner away; decisions listed for his review).

## Serious
1. BLOCKER (data loss, proven): `startEmpty()` overwrites an open workout with no check. Ways in: widget or app-icon
   "Start" leaves "Pick exercises" under the workout (Back returns to a live "Start workout"); a cold open before the
   saved workout loads (the tab only calls `void hydrate()`). Other starts run `askAboutOpenWorkout()`.
   FIX: Start and Create run `await hydrate()`, then `askAboutOpenWorkout()` (`src/tracker/services/workoutStart.ts`);
   'resume' opens the open workout with `openActiveWorkout`; a negative test "a workout is open, Start on Pick
   exercises does not replace it".
2. BLOCKER (proven): task 3.4 cleared the picks right after `startEmpty()`; a later failure leaves an empty workout open
   and the picks gone, so "start fails" cannot pass. FIX: with 3, the cards are built first and the workout opens in one
   step; picks clear only after success; on failure nothing opens and the picks stay.
3. SHOULD FIX (proven): D7 ("opens at once") and task 4.4 (`await startPicked`) disagree; not awaiting scrolls to the
   last card, hides the hint, and "+ Add exercise" before the cards drops every pick. FIX: `startPicked` builds the cards
   first, then sets the workout in one `set()` the way `startQuick` does (activeWorkoutStore ~2551), with
   `startedEmpty: true`; the button shows its loading state meanwhile.

## Should fix
4. Body-part workouts replace the R-436 "Start empty workout" memory, and its line says "from your last empty workout"
   ("last" breaks the word rule). FIX (owner question 3, my pick A): keep one memory and change the line to "We added
   the exercises you did on <Monday>." (date of the memory; short date after 6 days); update parts u436 and u444.
5. Routines section tags ("Up next") and the folder that opens by itself still come from the raw plan answer
   (workout.tsx ~517). FIX: pass an empty Up-next reference to `WorkoutRoutines` when the full card shows. Widgets,
   reminders, app-icon shortcuts and the watch keep today's "Up next" (outside the tab; listed in the owner summary).
6. Cold open flashes the tall card, then the slim row (`following` starts false). FIX: the card slot draws nothing
   until both reads answer; if the reads give up after the retry, the full card shows.
7. `emptyPlan` can pass `topCard`. FIX: `topCard` also hides `emptyPlan` when the full card shows; unit test.
8. No `KeyboardAvoidingView` exists in add-exercise.tsx; the root `KeyboardRoom` already makes room. FIX: tasks name
   the pinned-bar pattern of add-exercise.tsx (`Screen scroll={false}`, `ScreenBottomHeld`, `usePinnedBarEnd`,
   `buttonLabel`, R-705 short-window rules).
9. Visible-only waits on "Start empty workout" fail when the link sits below the fold (brand-theme.yaml:69,
   ios-first-screens.yaml:51). FIX: a task greps every visible-only wait on those words and adds a scroll step first.
10. Proof gaps: "member goes back to body parts", "an exercise done before", "create from search", "picture opens the
    demo", "offline", "second phone or restored backup" had no step; "start fails" and "double tap" need unit tests;
    three scenarios were duplicated in workout-start. FIX: UAT steps added, unit tests made mandatory, duplicates removed.
11. The first-set hint could show while logging a past workout. FIX: use `isCorrecting({ editingSessionId, pastLog })`;
    `getWorkoutCounts(todayISO())`.
12. "See all" may draw hundreds of rows. FIX: a `SectionList` with `scrollToLocation` for "add a part scrolls to it".

## Nits
13. `filterExercises(list, { query, muscle: null, equipment: null })`; a failed hidden-exercises read means "none
    hidden" as today; only the exercise list read shows the load error. FIXED in tasks.
14. Crops are fractions of EACH view's own box; keep every path and crop with the viewBox only; the script is copied
    into the change folder (`assets/gen-body-part-art.py`) with a path relative to the repo. FIXED in tasks.
15. The Legs tile lights the front view only (quads, adductors, calves). Kept: the most recognisable "legs" picture.
16. Hevy importers may land on the slim row (imports carry routine ids). Intended: they used routines before.
17. Part B's mentor wording "no routine suggestions on top" now says "while the member picks by body part". FIXED.
