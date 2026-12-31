# Design: move sets to another exercise

## Main decision

The move is one pure function on the draft (`tracker/services/moveSets.ts`, new) and one store action. Take the rows off, let the existing code build the card, put the rows on. Finish and Save stay the only writers of sets. No formula is written a second time.

## Why the outline does not stop this mistake

The outline follows the newest tick (`liveCard.ts:133-150`). After the first tick on the wrong exercise it moves to the wrong exercise and confirms it. This is the second report: R-951 (F230, 18 Nov 2026) added the outline for the same mistake.

## Decisions

| # | Point | Decision | Why |
|---|---|---|---|
| D1 | Way in | Exercise menu, above "Swap exercise": "Move sets to another exercise". Only with at least one ticked set; also in an edit and a past workout | Swap is hidden in an edit (`ExerciseLogCard.tsx:510`) |
| D2 | Sheet | "Sets to move" (all chosen), then "Move to", then one button "Move 3 sets", off until an exercise is chosen. Nothing is chosen for the member | A wrong guess in a repair makes a second mistake |
| D3 | Order of "Move to" | This workout's exercises, then the rows of its routine that are not in it, compared by exercise AND card number, most alike first (same main muscle, then shared name words without equipment words), then "Choose another exercise". The routine is read when the sheet opens; the sheet does not wait for it, and a failed read shows nothing extra | A finished workout holds only exercises with saved sets, so the right one is often missing there. A routine can have the same exercise twice |
| D4 | Drop sets | A set and its drops are one line and move together. "Add drop set" puts the drop at the end of the list, so a done drop belongs to the nearest done set above it | No drop without its set |
| D5 | Place on the target | The done sets, those that were there and the moved ones, stand in the order of their tick times, each with its drops, and fill the places of the card from the top. With no tick times (finished workout) the moved ones stand after the others. A place keeps its routine numbers (`plan`) and its type; the row that comes to it takes them. The open rows that stay keep their keys, the one that the watch names first; the places run out from the bottom. No place left: a new row, no routine numbers. Warm-ups the same, in the warm-up places | Someone who logged on the right card has them in this order, so set 1 meets Previous set 1 next time. The row that the watch shows stays as long as a set is open |
| D6 | Rows on the target with typed numbers that are not done | They stay in their place | Never throw away what a member typed |
| D7 | Source, running workout | It gets open rows back with new keys and the types it started with (`startTypes`); without `startTypes` normal rows only, up to `startRows` | No false "Update routine?" |
| D8 | Source, edit or past workout | The rows are taken out. The exercise leaves when no row is left that Save would write | A finished workout has no open sets. An empty row must not hold a note that Save then drops |
| D9 | Cards of one swap (`splitFrom`, also through a second swap) | Rows are taken out, not given back, and an empty card leaves. The target then gets open rows until all cards of the swap together have the `startRows` of the first one, and that number goes to the new first one when the first one leaves | A swap gives the new card only the open rows (`activeWorkoutStore.ts:3474`), so a move would lose a planned set and ask a false "Update routine?" |
| D10 | Target not in the workout | New card by `buildDraftExercise`, right after the source (after its superset). Rows: running = the normal and failure rows of the source; finished = the moved rows that are no warm-up and no drop. Card number: that of the chosen routine row, else the next free one | Same code as "Add exercise" |
| D11 | Numbers and counting (point a) | Numbers stay as typed. In an edit every moved row gets a counting written on it, never an empty one: that of the target's own saved rows of this workout, else the target's of now. In a running workout the row has none, as after logging it there; the exercise's own counts | An empty counting is read as the new exercise's: 50 kg could become 50 kg in each hand. An edit writes it on every row anyway (`draftSets.ts:118-119`, `150`) |
| D12 | Kinds of logging | Weight kinds move between each other; reps only to body weight + added weight (0 kg); weight to reps only when every weight is 0; time, distance, both: only to the same kind. Else the row is faded with the reason | No number may disappear |
| D13 | Running rest (point h) | Keeps its end, points at the target card; its "next set" text is posted again | An untick must still cancel it, and a new rest length must find it |
| D14 | Record pop-up | None at a move. `recordToasted` is cleared on the source unless a ticked set that stays is a record itself (`liveRecordHits`). The target gets no mark, so its next record still shows | A true record later must still show, also when only some sets moved |
| D15 | Undo | "3 sets moved to Incline Barbell Press" with Undo; puts the whole list of exercises back exactly, supersets and notes too. It goes as soon as anything in the workout changes | The move can change a superset. A tick from the watch must never be lost |
| D16 | App closed before Undo | The move is saved at once, Undo is not; the same menu moves the sets back | Same as "Set removed" |
| D17 | Ticks during the open sheet | The sheet reads the live card; the store checks the chosen rows again at the move | Watch and phone at the same moment |
| D18 | Note | Stays on the exercise it was written on. When that exercise leaves the workout (D8, D9), its note goes to the target; a note that is there already stands first, then a new line | It can be a carried note, but a typed word is never lost |
| D19 | Records (point g) | Full record rebuild for both exercises after an edit; one time for all exercises after the update | Closes the gap in calculations.md, also on phones that have it already |
| D20 | Watches | The Android watch has no exercise menu and no swap, and there is no Apple Watch app yet (`docs/ios/PARITY.yaml:96-103`). The repair is on the phone. Needs the owner's yes by name | Parity rule |
| D21 | Assisted sign (point b) | The move never touches a stored weight. The draft holds the typed number; Finish and Save set the minus by the kind of the target (`draftSets.ts:103`) | Help of 10 kg must not become a lift of -10 kg, or the other way |
| D22 | Card number (point c) | A moved row has no card number of its own; Finish and Save write the number of the card it stands on (`draftSets.ts:73, 120`). In a finished workout this needs task 1.6 first | The second card reads its own sets for Previous and the suggestion |
| D23 | Measured rest (point d) | Running workout: nothing to do, it is measured at Finish from the tick times on the right card. Finished workout: the seconds of a moved row stay only when the row above it moved too. The planned rest becomes the first that exists: that of the target's saved rows in this workout, that of its routine row, its own, the default. No rest when that is 0 or the target is in a superset. On the source the first row after a gap loses its rest | A rest that is "much longer than planned" stops a weight increase (`restTaken.ts:46-49`, `progressionHistory.ts:103`). A live card takes the routine's rest first too (`activeWorkoutStore.ts:1418`) |
| D24 | Warm-ups (point e) | Chosen by default, and they move. The member can leave them | "Main exercises" and "Recent" count warm-ups: a warm-up left behind keeps the wrong exercise there |
| D25 | A late "Done" (point f) | A set key is never used twice. (1) The set was moved: it is looked up by its key in the whole workout; done there = "already", nothing is said. (2) The row that the watch names on the right exercise keeps its key while a set is open there (D5): a "Done" with numbers from the watch, a late one and one from the phone's list tick that set; one from the notification opens it, because its suggestion changed. (3) No set is open there any more: the card remembers the key (`goneKeys`), and the app says in every case that the set is not saved, also when the tap is late or the app is in front, where it says nothing today. It never ticks a set on an exercise that the watch did not name, and never a working set for a warm-up | A "Done" for an open row is always a new set. The first two versions of this plan lost it without a word (critic, runs 1 and 2) |
| D26 | "Check this number" question | It goes for the moved rows; Undo does not bring it back | It asked about the best of the wrong exercise |
| D27 | Which sets can move | Running workout: ticked rows. Finished or past workout: every row that Save would write, ticked or not (`draftSets.ts:134-152`). Never a row with `keep` | In a past workout many members type and do not tick |
| D28 | Failure sets | A type that the member did not change takes the type of its new place; a type that the member set goes along. "Not changed" = the row has the type of `startTypes` at its place. A finished workout has no `startTypes`: there a failure mark goes along | Else a false "You changed the set types" on one of the two |
| D29 | "Rest is over" is showing at the move | It goes, and the workout card comes with the new next set | Its button named a set that is not open any more |
| D30 | While a new card is read | The button is off and shows that it works. After the read the store looks again: same workout, not saving, sets still there | A second tap or a Finish in that moment must not split the sets |
| D31 | A gym challenge that counts kg | While it runs, it follows the right exercise: the kg of the day change when one exercise counts for each hand and the other does not, so "You hit the goal: 5 free days" can come or go. A challenge that is over stays as it is. The app says nothing extra at the move. The owner summary says it openly | The server compares the day totals with the goal at each read (`0037_leaderboard.sql:373-391`) and keeps the result after the last day (`0048_security_fixes.sql:381-404`); the owner gives the free days only then. The new number is what correct logging would have given. The ready-made challenges never count kg (`readyChallenges.ts:32`), so only an owner's own kg challenge is touched |
| D32 | Price | Free for everybody. No lock on the menu line, the sheet or Undo. The suggested weight stays part of Plus: a member on Basic sees Previous and, in its place, the present line about MettleUp Plus (`ExerciseLogCard.tsx:978-980`) | The website and the help promise that the workout log stays free |

## Exact words

| Place | Words |
|---|---|
| Menu line | Move sets to another exercise |
| Sheet title and line | Move sets / Did you log these sets on the wrong exercise? Move them to the right one. |
| Headings | Sets to move / Move to |
| A set | Set 1 · 60 kg × 8, Warm-up 1 · 20 kg × 10, with a drop: Set 2 · 60 kg × 8, drop 40 kg × 10 |
| Label, row | In your routine / Choose another exercise |
| Second card of one exercise | In the workout: Barbell Bench Press, exercise 4 of 6. Only in the routine, when the workout has the same exercise: Barbell Bench Press, exercise 5 in your routine |
| Button | Choose an exercise / Choose at least 1 set / Move 1 set / Move 3 sets / Moving... (off, while it works) |
| Counting note, only when one side counts for each hand and the other does not | The numbers stay as you typed them. |
| Reasons | This exercise is logged by time, so these sets do not fit. / This exercise is logged by distance, so these sets do not fit. / This exercise has no weight, so these sets do not fit. / This exercise needs a weight, so these sets do not fit. |
| Full list | Title: Move sets. Line: From Incline Dumbbell Press. Action of a row: Move to |
| Undo bar | 3 sets moved to Incline Barbell Press. In a finished workout: 3 sets moved to Incline Barbell Press. Tap "Save changes" to keep it. |
| Errors | These sets changed. Look at the list, then move them again. / The sets did not move. Please try again. |
| A "Done" for a set that is not there any more (box in the app, or notification) | Title: This set is not saved. Text: The sets of Incline Barbell Press changed, and your watch or the notification still showed the old list. If you did one more set, add it in the app. |
| Swap sheet, only with ticked sets | The sets you did stay on Incline Dumbbell Press. To move them, use "Move sets to another exercise" in the menu. |

## Help texts (task 3.7)

The room, counted on 31 Dec 2026 the way `deploy/panel/helpArticles.test.mjs:158-161` counts: 92 articles (limit 95), 47,491 characters of text; the total must stay under 47,500, so **8 are free**. The new article needs 417. So three present texts get shorter, by 420 together. After that the total is 47,488 and 11 are free. The limits (120 words for one article, 47,500 for all) are never raised for this.

**New article**, after `log-a-workout`. `id`: `move-sets-to-another-exercise`. `who`: `member`. `title`: I logged my sets on the wrong exercise. No `screens` line, because "Add exercise" has its article already. `unreleased`: `app 0.90.0: the menu line "Move sets to another exercise"`. Text (78 words):

> From app version 0.90.0: during a workout, tap ⋯ on the wrong exercise, then "Move sets to another exercise". All done sets are chosen; tap a set to leave it out. Choose the right exercise and tap the button, for example "Move 3 sets". Your weight and reps go with the sets. "Undo" takes the move back. After the workout: open it on the Profile tab, tap ⋯, then "Edit workout". Move the sets, then tap "Save changes".

0.90.0 stands for the first version after the one in `apps/mobile/app.json` on the day of the build (0.89.0 on 31 Dec 2026, and its tag exists). It stands two times: in `unreleased` and in the text.

**Shorter present texts.** No button name goes, except the example "Main muscle".

| Article | From, to | New words |
|---|---|---|
| `ready-today-and-quick-workout` (switched off since 5 Nov 2026, so no member reads it) | 550, 206 | The whole text: On the Workout tab, tap the "Muscles ready for your next workout" card to see which muscles are rested. Tap "Quick workout for the time you have": the app picks the exercises. Then tap "Start this workout". |
| `past-workouts` | 436, 411 | "On its page, tap Share for" becomes "Tap Share for". "To find a day: on Profile, tap Calendar. Tap a day to see its workout, or" becomes "To find a day, tap Calendar on the Profile tab. Tap a day, or" |
| `exercises-and-your-own` | 571, 520 | "then tap each row, such as "Main muscle", and pick from the list. Tap "Save exercise" at the bottom." becomes "then tap each row and pick from the list. Tap "Save exercise"." "To hide one you never do, open it" becomes "To hide one, open it" |

When another change has used the room before the build, these words leave the new article, in this order, until the test is green: first `"Undo" takes the move back. ` (28 characters), then `; tap a set to leave it out` (27). Still too long: the builder writes the number under "Open from build" and stops.

`past-workouts` gets no line about a wrong exercise: it is live now, and the button is not in the app yet. The new article names "Edit workout" and "Save changes" instead.

## Where the state lives and how each screen refreshes

The draft in `activeWorkoutStore` is the one source in a running workout; every screen, the notification and the watch follow the store. After Finish or Save it is `set_entries`. Android and iPhone run the same code; the only difference is how the running rest is posted (`scheduleRestEnd`, `workoutAlerts.ts:693-700`), and "+15 s" already posts a running rest again through it (`restTimerStore.ts` `addSec`).

Screens: the menu and the Swap sheet are the present ones. The full list is the present "Add exercise" page with a third mode beside `?swap=`. The sheet "Move sets" is new, because no present sheet chooses sets.

## Who sees what

| Who | Sees | Can do | Why |
|---|---|---|---|
| Member, running workout, a set ticked | The menu line | Move, undo | The mistake is seen here first |
| Member, no set ticked | No line | Swap, as today | Nothing to move |
| Member, finished or past workout | The menu line in the editor | Move, then save | The mistake is often seen later |
| Member on a watch | The new next set | Log sets, as today | The watch has no exercise menu |
| Trainer, gym owner, staff | The right exercise after the next share | Nothing new | They see what was really done |
| HQ | No change | Nothing new | It has no view of sets |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Move in a running workout | The member's watch and notification | The next open set | Through the phone, as after a tick | 1 second on the phone |
| Finish after a move | Trainer, gym mates, leaderboard, when the member shares | The right exercise only | The share after Finish, no new message | As today |
| Save of a finished workout after a move | The same people | The corrected workout | The share after an edit (`phoneSync.ts:30-85`), no new message | As today |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `activeWorkoutStore.ts`, new action | the outline, the phone notification, both watches | still works: the outline, the phone notification and both watches name the next set | new `test/tracker/f676MoveStore.test.ts` |
| `restDone.ts`, `restDoneRun.ts`, `WorkoutPresenceHost.tsx` | a late "Done" from the watch or the notification | still works: a late "Done" from the watch or the notification | new `test/tracker/f676LateDone.test.ts` |
| `restTimerStore.ts`, new action | the running rest | still works: the running rest | new `test/tracker/f676MoveStore.test.ts` |
| Rows given back to the source | "Update routine?" | still works: "Update routine?" at Finish | new `test/tracker/f676MoveSets.test.ts` |
| Order of the exercises | supersets | still works: supersets | new `test/tracker/f676MoveSets.test.ts`; `test/tracker/phase2PacketE.test.ts` |
| `draftSets.ts` input (no edit) | the finish page, history, charts, gym mates, the shared picture | still works: the finish page, history, charts, the feed of gym mates and the shared picture | new `test/db/f676EqualReal.test.ts` |
| `saveEdits` (no edit) | the trainer, the leaderboard, a trainer's plan | still works: the trainer, the leaderboard and a trainer's plan | new `test/db/f676EqualReal.test.ts` |
| Number of workouts (no edit) | gym visits, a challenge that counts workouts or visits, the workout offer, Plus for life | still works: gym visits, a challenge that counts workouts or visits, the workout offer and Plus for life | new `test/db/f676EqualReal.test.ts` |
| Kg of a day (no edit) | a challenge that counts kg, the leaderboard | It changes on purpose (D31): "A running challenge that counts kg follows the right exercise". Still works: "A challenge that is over stays as it is" | new `test/db/f676EqualReal.test.ts` for the kg that the phone sends; the present server test `supabase/tests/0037_leaderboard.sql`, checks 10kg, 13late and 13memberLate |
| `prRebuild.ts` | the cloud copy, a second phone, a backup | still works: the cloud copy, a second phone and a backup | new `test/db/f676RecordLogReal.test.ts` |
| `ExerciseLogCard.tsx`, `SwapSheet.tsx`, `add-exercise.tsx` | swap, remove, undo of a deleted set | still works: swap, remove, and undo of a deleted set | `test/tracker/phase2PacketE.test.ts`, `test/tracker/phase4ReviewStore.test.ts`, `test/tracker/r750CarryStore.test.ts` |

## Files that other work can touch at the same time

F673, F674, F675 and the gym feed change the finish page, the Plan page and the gym screens. This change touches the workout store, the exercise card, the Swap sheet, the add-exercise page and the active workout page. No local branch changed these files on 31 Dec (14 newest branches looked at). Order: group 1 first and alone; then F673 to F675; then groups 2 to 5. Shared risk: `finish.tsx` is not touched here, `active.tsx` can be.

## Prevention: one small idea, separate and optional

Today nothing beside the name says which equipment it is; the small label under the name is the muscle (`ExerciseLogCard.tsx:322`), and two look-alikes have the same muscle. Idea: "Chest · Barbell" and "Chest · Dumbbell" in that label. Cost: one line of layout, one picture round. It is not in this change; it needs its own yes.

## Not proven yet

- The time of the full record rebuild with 500 workouts (task 1.3).
- A late "Done" was read, not run (task 4.3). One fault of today stays, and case (3) of D25 can meet it: the watch says "Saved" when the phone names another set (`WatchLog.kt:375-376`), also when the phone saved nothing. The phone now says in every case that the set is not saved. It needs a tap on a watch that has not heard of the move yet. It is not repaired here: it needs a new watch app.
- The 15 steps of task 2.1 were run only as a small model outside the app (`move_model.py`: the examples and about 74,000 random workouts, 0 faults). The app code does not exist yet.
- Rows marked "List" in calculations.md were read by one of the three separate lists, not a second time.
- Hevy and Strong: one web search gave no answer on moving logged sets. Hevy's help names adding, removing, swapping and reordering exercises.
- The Gemini style pass on the words: the account answered "prepayment credits are depleted" on 31 Dec.
