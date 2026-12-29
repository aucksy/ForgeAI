# Design: Make my plan

All paths are under apps/mobile unless they start with another folder. Lines are those of version 0.88.0 (9e413c584).

## Facts from the code

| # | Fact | Where |
| --- | --- | --- |
| F1 | "Start training" always lands on the Workout tab | src/onboarding/connectGym.ts, afterSetupPath |
| F2 | The body-part card's size comes from 2 steps: `cardSize` (full or slim) in the tab, then `withRoutines` in the routines part, which answers 'full' only with 0 routines (or a failed folder read) | src/app/(tabs)/workout.tsx 312-330; src/tracker/components/WorkoutRoutines.tsx, `const bodySize =`; src/tracker/lib/bodyPartCard.ts 13-41 |
| F3 | So "full" with 0 routines already means: follows no plan, no gym plan, no routine | same |
| F4 | Finished workouts: `getWorkoutCounts(day).total`, read by the tab on each focus | src/tracker/services/upNextService.ts |
| F5 | The first screens never pre-choose goal or experience (`welcomeDraft` = null) | src/onboarding/form.ts 83-95 |
| F6 | One place picks them for the member: `finishStraightIn` with `straightInDraft` (Build muscle, New to lifting): a member the gym knows, and "Verify later". It writes `straight_in_note` = 'due' first; closing the line writes 'done'. This mark is not part of a backup | src/onboarding/phoneSignInApi.ts 168-200; src/onboarding/straightInNote.ts; src/backup/backupCoverage.ts 107 |
| F7 | 'done' is also written when that set-up failed and the member then answered the questions | src/onboarding/phoneSignInApi.ts 156 |
| F8 | "Save and follow": roomForRoutines, saveBuiltPlan (follow, easyWeeks), clearPlan, forgetWorkoutFolders, setOpen, dismissTo('/workout') | src/app/plan/build.tsx, `onSave` |
| F9 | build.tsx resets the answers from the Profile each time it opens (`start(...)` in its first effect) | src/app/plan/build.tsx, first `useEffect` |
| F10 | 5 days makes 5 routines (mix), 6 days makes 6 (push, pull, legs twice), 4 makes 4, 3 makes 3, 2 makes 2 | src/tracker/plans/builder.ts 211-231 |
| F11 | Suggested weights and rep ranges read the Profile's experience and goal | src/tracker/services/coachTargets.ts; src/tracker/db/routineRepo.ts |
| F12 | With no equipment "Pull A" gets 2 exercises and the 5-day "Pull" gets 3, at every level | src/tracker/plans/builder.ts 149-153, 172-178, 203-204, 253-262 |
| F13 | Goal words differ: the first screens and Profile say "General fitness", the plan maker says "Stay fit" | WelcomeScreen.tsx 145-150; ProfileCard.tsx 66-71; build.tsx GOALS |
| F14 | iPhone pages with their own Back have the edge swipe off by one list | src/lib/swipeBack.ts 7; test/lib/r715Iphone.test.ts 107 |
| F15 | The help text has 13 characters of room left (47,487 of 47,500) | deploy/panel/helpArticles.test.mjs 18 |
| F16 | `finishStraightIn` writes 'due' also when a saved profile is used | src/onboarding/phoneSignInApi.ts 178-193 |
| F17 | The answers store starts with Build muscle, beginner, 3 days, gym | src/tracker/store/planBuilderStore.ts 42-51 |
| F18 | The tab keeps its old state until its reads finish after coming into view | src/app/(tabs)/workout.tsx 186-286; src/tracker/components/WorkoutRoutines.tsx 339, 357-379 |
| F19 | The help button has a 64 dp strip on top of the tab bar; the page ends above it | src/lib/feedbackButton.ts 111-112, 163-166; src/tracker/components/TrackerTabBar.tsx 278-281 |
| F20 | Every scrolling page needs `<BubbleRoom />` | test/lib/bubbleListRoom.test.ts 118-128 |

## Decisions

- D1 **Where the card is drawn.** In WorkoutRoutines, directly above the body-part card. One pure rule `planCard` decides:
  'show', 'wait' (draw neither card yet) or 'no' (the tab as before). It needs F2's size, the routine count, the open
  workout, the finished count, the read of D3 and D14's just-saved plan. 'wait' stops a jump of the page.
- D2 **Which questions.** `planQuestions(askGoal)` gives days and place, or goal, experience, days and place.
- D3 **Default or answer (the smallest honest rule).** `askGoal` is true only when `straight_in_note` is 'due' or 'done'
  AND the Profile still says Build muscle and New to lifting. After the answers are saved the mark becomes 'asked', so
  nobody is asked twice. A saved profile no longer writes 'due' (F16), which also ends the false line of today. Known limits, all harmless: (a) F7's rare member is asked once more; (b) after a restore on a
  new phone the mark is gone, so the Profile counts as answered; (c) members from before the first screens stopped
  pre-choosing, and a file imported over the demo, carry no mark and count as answered. "Change my answers" serves all 3.
- D4 **Failed read of the Profile or the mark.** The card says "4 quick questions." and 4 questions come. On this
  path the save writes the Profile too.
- D5 **One store.** The page uses `usePlanBuilder` (answers and plan) and keeps only its own step number.
- D6 **Saving.** The page calls the same functions as F8 in the same order, with `follow: true`. Order: limit check,
  Profile (when asked), plan. While it runs a busy state stops both buttons, the link and Back. `build.tsx` keeps its own handler; it gets one more line for asked answers.
- D7 **Start.** First routine = `listFolders()`, the folder with the id that saveBuiltPlan gave, its first routine. Then
  `startShownWorkout(router, id, () => void showActiveWorkout(router))`: this replaces the page, so Back from the workout
  is the Workout tab.
- D8 **"Change my answers"** replaces the page with `/plan/build?answers=kept` (`&asked=1` when goal and experience were
  asked). build.tsx skips its reset then. Back or close there leads to the Workout tab, not to a stale plan page.
- D9 **Words of the goal.** The card, the question and the plan line use the first screens' words ("General fitness"), so
  the card repeats what the member chose. The plan maker's "Stay fit" is not touched.
- D10 **No minutes on the plan.** The page says "6 exercises"; a time would be a guess.
- D11 **Places.** "Gym" = 'gym', "Home, with dumbbells" = 'dumbbells', "Home, no equipment" = 'none'. Pictures as drawn: building (the Gym tab's
  own), dumbbell, house. With 'none' and 5 or 6 days the split is 'full' (F12): 3 full-body workouts that repeat. A bench or a
  pull-up bar can be chosen behind "Change my answers".
- D12 **All exercises of workout 1 show** (at most 6). The drawing's "See 2 more exercises" is one more state for no gain.
- D13 **Basic.** The days question shows only the days that fit: `routineRoom()` = 4 less the own routines, or no limit. A
  failed count shows all 5 rows. The present check at the save stays. The full plan maker still offers 5 and 6 days with the
  present message: accepted.
- D14 **No old card after a save (F18).** A small store in memory holds the saved folder's id. Until the tab has read that
  folder (and, when followed, that a plan is followed) `planCard` answers 'wait'. A failed read ends the wait. build.tsx sets
  it too. A member with 3 or more finished workouts is never held back.
- D15 **Rows look chosen only after a tap (F17).** The page keeps its own set of answered questions.

## Layout of the card (360 x 800, text 1.0)

| Part | Height in dp | Ends at |
| --- | --- | --- |
| Status bar and page title (real picture of today) | 122 to 132 | 132 |
| Plan card: padding 12, title 23, gap 4, line in 1 row 19, gap 12, button 54, padding 12 | 136 | 268 |
| Gap | 16 | 284 |
| Body-part card to the end of the buttons: padding 12, heading 23, gap 12, 6 pictures 244, gap 12, buttons 50 | 353 | 637 |
| The page ends (the 64 dp strip of the help button, then the tab bar at 716) | | 652 |

About 15 dp are free. The short line "Goal: Build muscle. 2 quick questions." keeps the line in 1 row, which saves 19 dp. These
are sums from the pictures and the styles, not a measurement: task 5.2 reads it on the real picture. At text 1.3, or with a
notice or a gym logo above, "Empty workout" and "Next" fall below the edge. No layout keeps them there without shrinking the 6
pictures that were picked, so the phone tests look for the buttons before they tap (next section).

## Phone tests that the card moves

Method: a script read every flow of apps/mobile/qa and .maestro (633 files) and took each tap and check on a body part, "Empty
workout" or "Next" of the card: 192 steps. It asked: is the nearest look before it (`scrollUntilVisible`, `sub-find`, `sub-see`,
`sub-see-id`, `sub-workout-fresh`, `sub-open-body-row`) a look for the same thing? One flow of the whole run taps without it:
.maestro/ios/f438a-pick.yaml line 68 ("Next" after a look for Chest). The 5 waits right after the first screens (ios-sub-welcome,
ios-r1060-door-light, ios-r878-camera, ios-first-screens, sub-after-join) are optional and a scroll follows. No flow taps right
after the welcome without a look. The old heading in the words is the other kind of break:

| Flow | Line | Why it breaks | Repair |
| --- | --- | --- | --- |
| qa/uat-rel-f438a-pick.yaml | 153, 159, 572 | heading words of a new member | add `\|Or pick the body parts to train` |
| qa/uat-rel-f438a-pick.yaml | 675, 743, 971, 978, 1169, 1197, 1268 | same words, other states | same, so the check stays true in both states |
| qa/uat-rel-f438b-routine.yaml | 63, 69, 550, 556 | heading words of a new member | same |
| .maestro/ios/f438a-pick.yaml | 30 | heading words | same |
| .maestro/ios/f438a-pick.yaml | 68, 71 | taps "Next", then Chest, with no look for it first | a look (sub-see-id) before each |
| .maestro/ios/plus-life.yaml | 45, 50 | the way back when iOS closed the app is found by the heading | same, inside `^...$` |
| qa/ios-sub-welcome.yaml | 45 | first wait after the first screens | same |
| qa/ios-r1060-door-light.yaml | 63 | same wait | same |
| qa/ios-r878-camera.yaml | 72 | same wait | same |

Not in the whole run: qa/uat-lab-f438-tab.yaml (lab only) stays as it is.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow |
| --- | --- | --- | --- |
| Workout tab: the slot above the routines | First screens to the Workout tab | still works: first screens to the Workout tab | uf438b, ios-sub-welcome |
| Body-part card: heading | Pick body parts and start | still works: pick body parts and start | uf438a, iPhone f438a-pick |
| Body-part card: position | Start an empty workout | still works: start an empty workout | u444, uf438a |
| Followed plan and Up next | The next workout after workout 1 | still works: the next workout after workout 1 | uf649 |
| Routine count | Save a workout as a routine at Finish | still works: save a workout as a routine at Finish | uf438b |
| Routine folders | A gym plan arrives | still works: a gym plan arrives | test/tracker/makePlan.test.ts (gym plan = slim = 'no') |
| `straight_in_note` mark | The line about what the app picked | still works: the line about what the app picked | qa/uat-rel-f203-phone-sign-in.yaml |
| plan/build.tsx: its first effect | Build a plan from Find a plan | still works: Build a plan from Find a plan | test/tracker/phase4Plans.test.ts, test/tracker/makePlanPage.test.ts |
| finishStraightIn: when the mark is written | A returning member with a saved profile | still works: a returning member with a saved profile | test/cloud/phoneAccount.test.ts |
| Finished count | Demo data | still works: demo data | gate-demo.yaml in uf649 |
| Shared code | Android and iPhone | still works: Android and iPhone | .maestro/ios/make-my-plan.yaml |
| Profile: goal and experience | Suggested weights, the chat coach and Profile | still works: Suggested weights, the chat coach and Profile | test/tracker/makeMyPlanSave.test.ts |
| The watch | none: gets the routines as from any followed plan | none: same save function, no watch file is touched | none: no change |
| Help article "Find a ready plan or build your own" | The help page and the help chat | still works: Build a plan from Find a plan | deploy/panel/helpArticles.test.mjs |

## Who sees what

| Who | Workout tab | Can do |
| --- | --- | --- |
| New member, chose a goal | Plan card with the goal and "2 quick questions." | Make a plan, pick body parts, empty workout |
| Went straight into the gym, goal never asked | Plan card with "4 quick questions." | The same; the answers go into Profile |
| Plan saved or followed | "Up next" and the slim body-part row | Start, see exercises, pick body parts |
| Plan from the gym | As now | As now |
| 1 routine or more, or 3 finished workouts | As now | As now |
| A workout is open | "Resume workout" as now | As now |
| Basic, no own routine | The plan card; the days question shows 2, 3 and 4 | The same |
| Demo | As now | As now |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
| --- | --- | --- | --- | --- |
| Member saves the plan | nobody | routines are not shown to the gym | none | none |
| Member starts or finishes workout 1 | the gym, as today | the same as for any workout | as today | as today |
| Goal and experience saved | the member's own account copy | nothing new | the present account copy | as today |

## Sources of truth and refresh

- Routines, followed plan, finished workouts: the phone's database, read each time the tab comes into view.
- Goal and experience: the Profile row on the phone. The mark: `meta`, key `straight_in_note`.
- Answers on the way: memory only. The app closed = gone, by design.

## User states

States that do not apply: signed out or unverified (the card needs no account and no gym), paused or expired gym plan and request pending (the card reads only routines, the followed plan and finished workouts on this phone), offline and slow network (nothing here uses the network).

## Android and iPhone

Same code. iPhone has no routine limit and no edge swipe on this page (F14). Android's back key goes one question back.
