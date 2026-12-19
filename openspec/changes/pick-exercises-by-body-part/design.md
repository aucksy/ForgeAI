# Design: pick body parts, then exercises (F438 part A)

## Context

See proposal.md (Why, Owner summary) and the two specs for what must happen. Facts from origin/main 562b06fc8 that
shape the approach:

- The Workout tab (`src/app/(tabs)/workout.tsx`) shows, from the top: the update line, the gym mark, one notice, the
  Up next card, the danger link, the safekeeping nudge, the gym's workout of the day (F151), the Hevy/Strong import
  offer, then `WorkoutRoutines`. `WorkoutRoutines` starts with the big "Start empty workout" tile button
  (hidden while a workout is open), then the Routines heading, "New routine" and "Find a plan", the first-routine
  card (F186) and the folders.
- The Up next card comes from `upNextCard()` (`src/tracker/lib/upNext.ts`) fed by `getTodayPlan()`
  (`src/tracker/services/todayService.ts`). Without a followed plan, `upNextWithoutPlan()` still picks a routine
  from every folder (Redesign R1), so a member with one saved routine sees "Up next: <routine>" on top today.
  `following` is known on the tab from `tp.following`.
- "Start empty workout" runs `startEmptyRemembered()` (R-436, `src/tracker/services/emptyWorkoutMemory.ts` and
  `activeWorkoutStore`): it opens at once (R-444) and fills the exercises of the previous finished empty workout.
  A workout counts as "empty" when `startedEmpty` is true at finish.
- `addExercises(list)` builds each card with `buildDraftExercise(ex, 1, …)`: one set per new card today.
- Each finished workout is one `workout_sessions` row, written only at finish (`createSession`), with a
  `routine_id` column (empty or null when not started from a routine). Saving a routine from a finished workout
  (`createRoutineFromWorkout`) does not link that workout.
- `COMMON_FIRST` (`src/tracker/services/exerciseSearch.ts`, R-788 B1) is the "most common first" order per area;
  an exercise's home area is the first word of `BODY_AREA[firstPrimaryMuscle]` (chest, back, shoulder, arm, core,
  leg). `filterExercises`, `didYouMean` and `createOffer` are the forgiving search.
- The body drawings exist: `src/tracker/catalog/bodyMapPaths.ts` (male and female, front and back, by region) and
  `src/tracker/lib/bodyMapColors.ts` (`MAP_BODY`, `MAP_IDLE`, light variants, `mapOutline`). The member's figure is
  `bodyFigure` in `trackerPrefsStore`. The gym's colour reaches every screen through `color.accent` in
  `@/theme/tokens` (repainted by `theme/gymTheme.ts`).
- 83 Maestro flows in `apps/mobile/qa` and `.maestro` tap the words "Start empty workout".

## Goals / Non-Goals

**Goals:**
- One card component in two sizes, one pure rule for the size, one new screen, one new store action.
- Reuse the forgiving search, the common-first order, the body map paths and the demo sheet; no second copy of any.
- Everything works offline and from data on the phone.

**Non-Goals:**
- No change to the mid-workout "Add exercise" list, Swap, the library, the watch, the gym panel or HQ.
- No new stored data, no database migration, no backup change (the picks live in memory only).
- No change to how R-436 remembers or words its line (see Risks for the existing "last" word).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
| --- | --- | --- | --- |
| `WorkoutRoutines.tsx`: the "Start empty workout" tile becomes the body-part card (F-phone-832) | Workout tab for every member; 83 flows tap "Start empty workout" | still works: start empty workout with a remembered list; test flows that tap Start empty workout | `qa/*.yaml` whole qa-device run; parts u436, u444 |
| `workout.tsx` Up next card (F-phone-102, F-phone-234) hides "Up next"/"Done" for full-card members | Plan followers, routine starters, open and edited workouts | still works: open workout on top; member who follows a plan; member moves to routines | new `bodyPartCard.test.ts`; flows u482, u484 |
| Muscle tips on Up next (F-phone-534, R-58) show only with a "next" card | Members who start from routines or follow a plan | member moves to routines (tips still show there) | flow u482 (setup checked in task 6.3) |
| `activeWorkoutStore`: new `startPicked` | R-436 memory, finish, discard, the watch | start with picks; still works: start empty workout with nothing remembered | new `startPicked.test.ts`; existing `emptyWorkoutMemory` tests |
| `exerciseSearch.ts` (read only: `filterExercises`, `COMMON_FIRST`, `BODY_AREA`) | "Add exercise", Swap, Library, routine editor | still works: add exercises mid-workout; swap an exercise | existing `exerciseSearch` tests stay green |
| `bodyMapPaths.ts`, `bodyMapColors.ts` (read only) | Progress body map, share picture | Progress body map unchanged | existing BodyMap tests and goldens |
| `session/active.tsx`: first-set hint | Every workout, edits, the watch | no hint later; still works: watch shows the picked workout | new `firstSetHint.test.ts`; flow part w |
| `deploy/panel/helpArticles.js:681` ("Tap "Start routine" on a routine, or "Start empty workout"") | Help page on the website and in the app | help words match the tab | grep check in task 7.2 |
| Member What's new draft (`whatsNew.ts`) | What's new card after the update | one line, added before release | task 7.3 |
| `docs/system-map` rows F-phone-102, F-phone-234, F-phone-832 | Next plans | map says how the tab works | archive step |
| Gym panel "last workout" | Gym owner, staff, trainer | none: a finished workout syncs as today | none: no panel code changes |

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| New member, first open after sign-up | Full card on top (heading, 6 tiles, greyed-out "Next", "Start empty workout"), import offer at the bottom after the routines (his yes 18 Dec 2026) | Tick parts, "Next", or start empty |
| Member who picks by body part (fewer than 2 of the previous 3 workouts from a routine), no plan | Full card on top; no "Up next: <routine>"; routines in the Routines section | Same as above, or start a routine from its card |
| Member who started 2 of the previous 3 from a routine | "Up next: <routine>" on top as today; slim row; "Start empty workout" link | Start Up next; open the full card; start empty |
| Plan follower | Up next as today; slim row and link in place of today's tile | Same as above |
| A workout open | "Workout in progress" / Resume on top; no card | Resume or discard |
| Editing a past workout | "Editing a workout" on top; no card | Resume editing or discard |
| Offline, signed out, no gym, demo | Same as their row above; nothing needs the network | Same |
| Branded gym member | Lit muscles and ticks in the gym's colour | Same |
| Gym owner, staff, trainer, HQ | none: nothing new; routines and picks stay on the member's phone | none |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
| --- | --- | --- | --- | --- |
| Member starts a workout from "Pick exercises" | Nobody | Nothing new | Not told (no other role sees open workouts today) | n/a |
| Member finishes that workout | The gym (if a member of one) | The gym panel's "last workout" date, as for any workout | The member's normal cloud sync, as today | As today (at sync) |

## Sources of truth and refresh

| Data | Source of truth | When the screen reads it again |
| --- | --- | --- |
| Exercises, hidden exercises | Local SQLite (`getAllTrackerExercises`, `getHiddenExerciseIds`), list version `useExerciseList` | Pick screen mount, Try again, list version change |
| "Started from a routine" for the previous 3 | `workout_sessions.routine_id`, newest finished first | Workout tab comes into view (existing `useFocusEffect`) |
| Followed plan | `getActivePlan()` / `followedFolder()` | Same focus read as today |
| Body figure | `trackerPrefsStore.bodyFigure` | Live (store subscription) |
| Accent colour | `color.accent` in `@/theme/tokens` (gym theme) | As every screen today |
| Ticked parts and picked exercises | New in-memory store `pickStore` | Live; cleared when a workout starts from it; gone when the app closes |

## Android and iPhone

One shared code base. Differences the builder must handle:
- Back: Android's back button and the iPhone swipe from the left edge both leave "Pick exercises" (expo-router
  stack default); both keep the picks.
- The tray and button sit above the bottom safe area (iPhone home bar) using the screen's safe-area inset.
- With the search keyboard open, the button stays visible: the pinned-bar pattern of `add-exercise.tsx`
  (`ScreenBottomHeld`, `usePinnedBarEnd`) and the root `KeyboardRoom` do it; no `KeyboardAvoidingView`.
- Tap feel: `tap()` from `src/lib/haptics.ts` on both; Android may feel weaker; no difference in code.

## Decisions

**D1. One `BodyPartCard` with two sizes, placed where the tile button is.** It replaces the "Start empty workout"
tile inside `WorkoutRoutines` (same place, same hide-while-open rule), so the tab order and the notices above stay.
Alternative: a new card in `workout.tsx` above the gym's workout of the day. Rejected: it would push the gym's own
workout and the import offer down and break the order members know.
Owner, 18 Dec 2026, after the part A preview: the "Coming from Hevy or Strong?" offer moves to the bottom of the tab,
after the routines ("For my target audience, that card needs to go at the bottom after the routines"). When it shows
does not change. Tab order: notices, the gym's workout of the day, the body-part card or Up next, the routines, then
the import offer. Built in workout.tsx with test f438SwitcherBottom.test.ts.

**D2. The size rule is one pure function over data the phone has.** `startsFromRoutines({ following,
recentRoutineIds })` returns true when `following`, or when at least 2 of the newest 3 finished workouts have a
non-empty `routine_id`. Data: a new additive repo read `recentRoutineIds(limit = 3)` (newest `date_iso`, then
`started_at`). Read in the tab's existing focus effect, next to `getTodayPlan`. Alternatives: a count of saved
routines (saving is not using) or a member setting (one more thing to learn). Rejected for those reasons.

**D3. Hiding "Up next" for full-card members is a filter on the existing card, not a change to its maker.** A pure
`topCard(card, fullCard)` returns `kind: 'none'` for `next` and `doneToday` when the full card shows; `continue` and
`editing` pass through. `upNextCard()` and `getTodayPlan()` stay as they are. The muscle tip follows the card (it
needs `kind === 'next'`), so it hides with it.

**D4. Picks live in a small in-memory zustand store, `src/tracker/store/pickStore.ts`.** `parts: Part[]` (kept in
body order), `picks: string[]` (exercise ids in pick order), with `togglePart`, `togglePick`, `clear`. Not
persisted: the spec says a closed app starts clean, and nothing is lost because no workout started.

**D5. Body drawings are generated once into a TS file, then lit at run time.** A script
(`apps/mobile/scripts/gen-body-part-art.py`, from the board's `bodyart.py`) reads `bodyMapPaths.ts` and writes
`src/tracker/catalog/bodyPartArt.ts`: for each part and figure, the crop `viewBox`, the base paths inside it and
the ids of the lit paths. `BodyPartArt.tsx` draws them with `react-native-svg`: base `MAP_BODY`, idle muscles
`MAP_IDLE` (light look: the `_LIGHT` pair), lit muscles in `color.accent` with a top-to-bottom gradient (opacity 1
to 0.78) and a thin accent rim (opacity 0.28). Generated paths keep the 6 small drawings fast on low-end Android;
`React.memo` stops redraws on taps. Alternatives: PNG pictures (cannot take the gym's colour) or the full
`BodyMap` six times (too many paths per frame). Owner, 18 Dec 2026: the lit muscles must match the gym's exact colour; `color.accent` is that colour, the same one every button uses, so no fixed palette is drawn.

**D6. "Pick exercises" is a new stack screen, `src/app/session/pick.tsx`, with its own rows.** Sections come from a
pure `partExercises(all, part)` in `src/tracker/lib/partExercises.ts`: exercises whose home area is the part, in
`COMMON_FIRST` order, then A to Z; hidden ones left out; first 5 until "See all". Search uses `filterExercises`,
`didYouMean` and `createOffer` unchanged. Rows are a new `PickRow` (picture opens `ExerciseDemoSheet`, name,
equipment word, number badge) because `ExerciseListRow` shows the muscle and a trailing icon and is shared.

**D7. Starting builds first, then opens in one step (review.md items 1-3).** `startPicked(list)` copies `startQuick`:
build every card with 3 sets, then open the workout in one `set()` with `startedEmpty: true` (R-436 remembers it;
part B's "Do it again" relies on this). Before it, the screen runs `hydrate()` and `askAboutOpenWorkout()`, like every
other start, so an open workout is never replaced. The button shows its loading state; the picks clear only after the
workout opened. Alternative: open at once and fill after (R-444 pattern). Rejected: the screen scrolls to the last
card, hides the hint, and an early "+ Add exercise" drops the picks.

**D8. "Create" from search starts first, then opens the existing form.** `startPicked(picks)` then
`router.push('/library/new?for=workout&name=<typed>')`, the same path "Add exercise" uses today, so Save adds the
new exercise to the open workout.

**D9. The first-set hint reads the finished-workout count once.** `active.tsx` reads
`getWorkoutCounts(todayISO()).total` on mount; when it is 0 and `!isCorrecting({ editingSessionId, pastLog })`, the
first set row shows the hint until any set is ticked. No stored flag. The watch gets nothing new.

**D12. Trainer plans keep "Up next" (promises.md item 1).** A member with any routine in a gym-plan folder counts
as "starts from routines", so the trainer's day stays on top (a paid Pro promise on the website hero).

**D13. No flash on a cold open (review.md item 6).** The card slot renders nothing until the plan read and the
start-kinds read answer; if they give up after the retry, the full card shows. `topCard` also hides `emptyPlan`, and
`WorkoutRoutines` gets an empty Up-next reference when the full card shows, so no "Up next" tag sits under a hidden
card. Widgets, reminders, app-icon shortcuts and the watch keep today's "Up next" (outside the tab).

**D14. One remembered workout, a true line (owner question 2, pick A).** Body-part workouts and empty workouts share
the R-436 memory; the line becomes "We added the exercises you did on <day>." (no "last").

**D10. Words.** Every new member word is in the proposal and went through member-words (Gemini style pass, draft3).
The slim row reads "Pick body parts for a different workout" (owner, 18 Dec 2026: a member with a next routine must see that body parts start a different workout, so they do not repeat their routine by hand; Gemini style pass draft5). The button under the tiles always reads "Next", greyed out until a tick (owner asked what "Pick a body part" did; a greyed "Next" is the common pattern). The help article lines are in task 7.2 and 7.2b (Gemini style pass,
draft4: "check" removed from the Up next line). Owner, 18 Dec 2026 ("Yes, same fix"): the Pick screen's hint button "Pick exercises to start" became a greyed
"Start workout", the same pattern as the card's greyed "Next".

**D11. Design board needed.** A new card and a new screen. The board is redrawn from this plan after the critic
review and labelled "change pick-exercises-by-body-part design".

## Risks / Trade-offs

- [83 flows tap "Start empty workout"] → The words stay, as a link in the card and under the slim row. The build
  runs the whole qa-device phone test before land; any flow that breaks because of its own setup gets a time-lost
  row the same day.
- [A no-plan member who mostly ignores routines loses the "Up next: <routine>" suggestion] → It follows their own
  last 3 workouts and comes back after 2 routine starts; routines stay one scroll below. The owner asked for this.
- [The full card is tall on his phone (large display size)] → 6 tiles in 2 rows of 3, tile art 72 dp; the
  Routines heading may start below the fold. Members who use routines get the slim row.
- [R-436's line says "We added the exercises from your last empty workout." for a body-part workout too, and "last"
  breaks the word rule] → Existing words; not changed here, so the u436 and u444 flows stay. Listed for the owner as
  a small separate fix.
- [A member hides all 5 common exercises of a part] → The section fills from the next ones in order; "See all"
  still shows the rest.
- [Draw cost of 6 SVGs] → Generated, cropped paths and `React.memo` (D5); the build checks the tab's first draw on
  the cloud emulator in the u-part pictures.

## Migration Plan

No data migration and no stored data. The change goes to `preview/pick-exercises-by-body-part` first (Gate
"Preview: yes"), reaches a `land/` branch only with his "Preview yes", then main through the test robot. Rollback:
revert the commit; nothing on the phone needs cleaning (the picks are in memory).

## Open Questions

none: every decision above is final or asked in the proposal's questions.
