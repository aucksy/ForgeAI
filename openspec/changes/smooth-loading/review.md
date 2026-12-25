# Review: smooth-loading (goldfish-critic, 25 Dec 2026)

The plan was repaired on 25 Dec 2026. Line numbers "design:…" are of the plan before the repair.

# Review of `smooth-loading`: 14 findings, most serious first

**Do not build yet.** Findings 1, 2 and 4 undo the plan's own promises. The step count cannot judge better or worse yet (see Measurement).

Paths are under `D:/Apps/ForgeAI/wt-mobile-polish/apps/mobile/` unless noted. "design" and "tasks" mean `D:/Apps/ForgeAI/wt-mobile-polish/openspec/changes/smooth-loading/design.md` and `tasks.md`.

**1. On a slow phone the Workout tab can have no Up next, no "Train by body part" and no "Empty workout" for the whole visit.** Proven by code.
- **Who and how bad:** a new member with no routine sees only "New routine" and "Find a plan". Uncommon, but it blocks training. A phone with 500 workouts is the likely victim.
- **Why:** only `up` and `folders` may arrive late in place (design:107). A late `kinds` waits for the next visit. Without it the card size is null and Up next is hidden.
- **Evidence:** `src/app/(tabs)/workout.tsx:323-338`; `src/tracker/lib/bodyPartCard.ts:17-34`; `src/tracker/components/WorkoutRoutines.tsx:673`.
- **Repair:** add `kinds` to `placeKeys`, with a grey place until it answers. Test each key arriving late, alone.

Answer: changed. `kinds` is a part with a kept place; one grey card stands there; after 3 s it counts as failed and the full card with "Empty workout" shows (design 1, 3.2, 3.3). Each key late alone: task 1.4. Spec: "The way to train never stays away".

**2. A quick "Resume workout" can save the wrong weight or reps.** Proven by code that the guard is removed; how often is suspected.
- **Who and how bad:** a member back in the middle of a workout, most likely with a long history. Wrong data in the log.
- **Why:** `hurryRestore` ends the wait for Targets after 300 ms (today 3 s). The rows then show the previous numbers, and a fast tick logs them. The code says this wait exists to stop exactly that.
- **Evidence:** design:80 and design:291; `src/tracker/store/targetStore.ts:8-11`; `src/tracker/store/activeWorkoutStore.ts:1507-1534`. PREVIOUS is also never read again after the limit (`activeWorkoutStore.ts:1598`).
- **Repair:** open the page at 300 ms, but show no suggested number, and do not let an untyped set be ticked, until Targets answer or fail.

Answer: changed. The page opens after 300 ms; no number shows and an empty box cannot be ticked until the numbers answer or fail (10 s). The rule stands in `fillForSet` and `toggleDone`, so it also holds for the notification card and the watch (design 3.1, spec "A reopened workout never saves a wrong number", task 1.3). Two more cases found: the same happened after the present 3 s limit, and a weighted or assisted move with only the reps typed would have been saved with 0 (`src/tracker/services/setTick.ts:75`). PREVIOUS is read to its end and put in by card.

**3. The plan misreads how sets ticked while the app was closed come back.** Proven by code.
- **What she sees:** "3 sets done" on the Resume card, then 5 a moment later.
- **Why:** design:81 says `readStandIn` reads those ticks. It is a test-build tool that makes reads fail (`activeWorkoutStore.ts:765-769`). The real ticks are applied only after `hydrated` (`src/tracker/services/restDoneRun.ts:277-283`).
- **Effect on the build:** the tick test in task 1.2 aims at the wrong file. A builder could add a second tick reader.
- **Repair:** correct design 3.1. Leave the set count off the card while it opens. Move that test to the `restDoneRun` path.

Answer: changed. Design 3.1 says what `readStandIn` is and that `restDoneRun.ts:277-283` puts in the ticks after `hydrated`. `hydrated` now comes after the numbers, so these ticks get the right ones. The card has no set count while it opens. The tick test is in task 1.3 with the real `restDoneRun`.

**4. On the Gym tab, "Check in" can again stand alone, then be pushed down.** Proven by code.
- **First visit, weak signal:** with nothing kept, `MembershipCard` draws nothing until the gym answers (`src/shop/MembershipCard.tsx:261`). At 1.5 s the gate opens without it, then "Verify with WhatsApp" arrives above "Check in". This is F433, which the plan locks. It is likely at a gym.
- **Every online visit:** the "As of" line leaves and three panels are added only after the fresh answer (`MembershipCard.tsx:283, 344, 363, 365`). When a panel has something to show, "Check in" moves. The goal of 0 steps for case c3 is then out of reach.
- **Repair:** after 1.5 s, hold the membership's place with a grey card. Put the three panels under the same hold as the other cards.

Answer: changed. Grey card in the place of the membership; the three panels under the same hold; the age line keeps its place and shows its words only when the gym cannot be reached (design 6.3, tasks 1.14). The line said "No internet" on each visit with internet (`src/shop/membership.ts:361`, `MembershipCard.tsx:132`): number 14 of the owner's table. With nothing kept, "Check in" may move one time (design 7.5).

**5. Members of a gym with its own look get a slower start.** Proven by code.
- **What she sees:** on Android 13 and later their start screen is plain on purpose, with no logo (`src/theme/gymTheme.ts:72-78`). The plan holds it up to 0.8 s more, then plays the full 1.28 s gym opening (`src/components/BrandOpening.tsx:28`).
- **Why it is worse:** today the opening already hides the loading. This hits every cold start, also on the way to "Resume workout".
- **Repair:** when `opening` is set, let the start screen go at `ready`, as today.

Answer: changed. With a gym's own opening the start screen goes at `ready`, as today, and the opening keeps its start and length (design 5.1, 5.2). Filmed: c15.

**6. The logo: can it stay for ever?** Proven by code.
- **After `ready`:** no. The 9 s limit covers it.
- **Before `ready`:** yes, as today. A database open or upgrade that hangs keeps `status` at `loading` with no limit (`src/app/_layout.tsx:453`). The spec line "SHALL always leave after a fixed limit" is therefore false.
- **New delay:** each cold start from a check-in poster, join link or notification gets up to 0.8 s more logo (design:169).
- **Repair:** limit the spec line to "after start-up is ready", or add a limit for start-up itself. Call `noteFirstShown()` for any page other than the Workout tab.

Answer: changed. 15 s without an answer: the logo leaves and the present start-error page shows with new words and "Try again" (design 5.3, task 1.13). "Try again" waits for the running start, because a second opening of the database during an upgrade is not safe. No extra logo time for a poster, a link or a notification (design 5.2).

**7. A member with no open workout can be told "Your earlier workout is saved".** Proven by plan and code; rare.
- **Why:** after 3 s without an answer, nobody knows whether a workout exists. The card still says "It is still on this phone" (`src/tracker/lib/savedWorkoutCard.ts:17-18`, design:121).
- **Dead button:** "Try again" only joins the same stuck read (`activeWorkoutStore.ts:2714-2716`).
- **Repair:** keep the grey place. Show that card only when the store says `unread`, as today.

Answer: changed. The 3 s card is gone from the plan; the place stays grey; only the store says `unread` or `kept` (design 3.3, spec "The saved workout is slow to read").

**8. "Next visit" often means the visit after that, and one urgent notice is missing from the at-once list.** Proven by code.
- **Why:** after the first view, `open` stays true. Answers read on a new visit count as late again.
- **Urgent one:** "Iron Gym added you as a member", with Join. Its check starts at the same moment the app's return is counted (`src/shop/gymAddedYouApi.ts:288-290`). A new member at the desk may have to leave and return twice.
- **Should also not wait (suspected):** the update line when it says "Restart".
- **Almost lost:** the muscle tip shows only while Up next is "next" (`workout.tsx:369`). A member who opens the app, trains and closes it never sees it.
- **Repair:** add `gymAdded` to the at-once list. On each new visit, set `open` to false until that visit's reads answer or reach the cap.

Answer: changed. `open` goes to false at each new visit until its first picture; `gymAdded` shows at once; the tip is also kept on the phone (design 2 rule 5, 3.4, 3.6). The update line stays held: "Restart" follows a download that began on that same line, so its text changes in place.

**9. A held muscle tip can belong to a different routine.** Proven by plan.
- **What she sees:** after she follows another plan, the old tip shows inside the new routine's card. "Add" then changes a routine she is not looking at.
- **Evidence:** today it is cleared at once (`workout.tsx:204-213`). `heldValue` keeps it (design:35, design:110).
- **Repair:** drop a held tip when its `routineId` is not the Up next routine.

Answer: changed. `tipFor(held, nextId)`: a tip of another routine goes at once (design 3.6, task 1.8).

**10. The kept gym workout needs the right key and all fields.** Proven by code.
- **Key:** the kept gym workout is keyed by member, keeps the whole answer, and goes with the gym and with an erase (today's memory copy is keyed by member: `src/tracker/services/gymWodSync.ts:54`).
- **Missing fields:** Start needs `gymId` and `gymName`, which the kept shape lacks (design:133, `src/tracker/components/GymWodCard.tsx:50`).
- **Missing files:** task 1.6 names no file for leave gym or erase.
- **Repair:** key by `memberKey`, keep the whole answer, write only after `stillMine()`, and name the leave and erase files.

Answer: changed. Design 3.5: key `memberKey`, whole answer, written after `stillMine()`, deleted in `leaveGym()` (`src/shop/gymActions.ts:562`) and in the erase (`src/onboarding/eraseDevice.ts:322`). Task 1.9.

**11. Moving the routine reads out of `WorkoutRoutines` drops two behaviours.** Proven by code.
- **A saved routine goes missing:** "Save as routine and finish", completed after the app was closed, runs inside the `savedFrom` read (`WorkoutRoutines.tsx:384-416`). The folders are read beside it, and the `onChanged()` that re-reads them has no place in `workoutReads(day)`. She can see "No routines yet".
- **A drag snaps back:** the new order shows at once through local `setFolders` (`WorkoutRoutines.tsx:529, 538, 548`). As props, it has no home.
- **Repair:** run the pending save outside the capped read, then call `reread()`. Keep a local order until the new read arrives.

Answer: changed. `makePendingRoutine()` runs outside the capped reads and then `reread()`; a dragged order stands in `localFolders` until the new list (design 3.2, task 1.6).

**12. "Discard workout" while it opens has a race.** Suspected.
- **What she sees:** after "Discard", the card can stay up to 3 s with Resume still active. A tap on Resume opens a workout that is then deleted.
- **Side effect:** the restore also makes the workout active first, which can post its card and open the watch app.
- **Repair:** on "yes", call `hurryRestore()` and disable both buttons until it is done.

Answer: changed. On yes: both buttons off, `hurryRestore()`, then discard (design 3.1). The watch part is not a fault: `src/tracker/services/watchOpen.ts:26-33` opens the watch only for a workout that began less than 60 s ago. The notification card is held back by the wait.

**13. The planned tests cannot prove "drawn once".** Proven by search.
- **Why:** no test uses a React renderer. Tasks 1.3, 1.4 and 4.3 ask what is drawn, and "No package change" is stated.
- **Repair:** put the whole decision in a pure function, `workoutTabView(state)`, and test that. The film proves the drawing.

Answer: changed. The whole decision is the pure `workoutTabView` (design 3.3, task 1.4); also `membershipPlace`, `shownFolders`, `profileView`. The film proves the drawing.

**14. Other decisions left to the builder.** Proven by plan.
- How long away counts as a visit. The code already uses 60 s so that a share sheet or picker does not count (`gymTheme.ts:203-204`).
- The kept-copy rule for hours, busy and machine tip (design section 6 defines only offer, friend and messages).
- When a page is "still", for "Update routine?" (design:301).
- **Repair:** write one line for each.

Answer: changed. A visit: 60 s away (design 1, 2). Kept-copy rule for each part: table in design 6.2. "Update routine?": 1200 ms after the first draw, 300 ms with reduced motion (design 14, F7).

## Can the measurement show better or worse?

**Not with the step count.** Button movement and plain frames can show it.

- **Grey shapes hide moves.** They shimmer in an endless loop (`src/components/ui/Skeleton.tsx:38`). The page is never still for 100 ms, so all moves under them merge into one step. Mask the shimmer or freeze it in the test build.
- **The count can get worse after a real repair (suspected).** Today's overlapping slides can merge into one step. Without slides, two late cards count as two. Report the total movement in dp as well.
- **The noise is as big as the signal.** Two runs may differ by 1 step (task 0.5), while the goal is a fall from about 2 to 0. Set a noise limit below the wanted gain, or film more.
- **The main risk has no goal.** Nothing limits the time to the first usable picture, so a slower start would pass. "Tap on Start" has a goal, but no case films it (design 7.2 and 7.4).
- **No slow phone is filmed.** c10 and c11 slow only the internet, but the Workout reads come from the phone. Findings 1, 2 and 7 would pass. Add a test-build delay for each read.
- **iPhone:** the Gym tab is filmed only without a gym.

Answer: changed, design 7. The shimmer stands still in the test build. The numbers that decide are the total movement in dp, the movement of the button, the time to the first usable picture and the time from a tap on Start (c13, i5). A slow phone is filmed (c14: a wait before each read). Noise: two runs before; at most one third of the wanted gain and 8 dp, else more films, else stop. "Better" needs more than 2 times the noise. A case that is worse stops the landing. The iPhone films the Gym tab with a gym (i2). Steps are printed, not judged.

## Clashes with `polish-one`

| Place | Clash | First |
|---|---|---|
| `src/app/_layout.tsx`, page change | This plan keeps `fade_from_bottom`; polish G3 replaces it | smooth-loading |
| `src/app/_layout.tsx`, gym opening | Polish G5 says no opening over an open workout, but at the start every workout counts as open (`_layout.tsx:119-123`). It needs `openingDraft` | smooth-loading |
| Workout tab | "Good to see you" (T15) is a new line with its own reads. It must join `WorkoutFirst`, or it pushes Start down | smooth-loading |
| Gym tab | Polish F7 loads the page by itself when the internet returns; this plan holds late cards. The offline line also comes in after 2 s | smooth-loading, and count "internet is back" as a visit |
| `WorkoutRoutines.tsx` | New props here; new open-workout question there | smooth-loading |
| `Screen.tsx`, `HeroCard.tsx` | Entrances removed here; polish only supplies values | smooth-loading |
| `Skeleton.tsx` | Polish changes the two light colours only | either |
| `src/app/session/finish.tsx` | Polish adds about 1 s of movement and a week line; F7 waits for "still" | polish E, then F7 |
| Profile, `calendar.tsx`, `routines/[id].tsx`, `routines/view/[id].tsx` | Both edit them | polish, then the second part |

**Order:**
1. Film the "before" numbers.
2. Land the first part of smooth-loading.
3. Land polish-one. Packages A to D may go earlier, but only after the filming.
4. Land the second part of smooth-loading.

The "after" film must not contain any polish-one code.

Answer: taken over, design 0 and the order of tasks.md. The first part keeps `fade_from_bottom`; `polish-one` then changes it to the phone's own page change; the second part keeps that new one, and is measured against new "before" films (task 4.1). Still to be written in `polish-one`: the gym opening asks `openingDraft`, the reads of "Good to see you" join `WorkoutFirst`, "internet is back" calls `newVisit()`.

## Not checked

I read code only; nothing was run. I did not open the second-part pages in depth, the full iPhone workflow, or whether the update line is kept between starts.
