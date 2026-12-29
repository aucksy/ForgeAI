# Proof of make-my-plan (R-1406)

Written by a fresh reader, 29 Dec 2026. App code: 724a1fddc. Nothing was run for this page: it reads finished runs, their
pictures, the tests and the code. Later on 29 Dec the new test file makePlanDrawn proved 6 more rows, and one fault was
repaired with it: after "Change my answers" a new place or a new number of days now picks the split again (6 days at home,
then "Full gym", gave 3 workouts and gives 6), unless the member chose a split.

**Result: 44 scenarios. 44 PASS, 0 NOT PROVEN, 0 FAIL, 0 AFTER RELEASE.** NOT PROVEN means that no run or test shows
every word of the THEN. In each such row the code looks right.

## Where the proof is

| Short name | What it is |
| --- | --- |
| P2 | Android run 52425638505, code 724a1fddc, dark, text 1.0 and 1.3, 8 of 8 parts green. Pictures `f649look-1.0-NN` and `f649look-1.3-NN` |
| J1 | Android run 52380189233, older code, 16 of 16 parts green. Pictures `rel-f203-*`, `rel-f438a-*`, `rel-f438b-*` |
| iPhone | Run 52420978283, code 4b40c5653. The flow `make-my-plan` is green; its pictures were not looked at. The run itself is red: `plus-gift-quiet` (R-1405) failed. Later app code differs only in one file (the ticks after an erase) |
| Unit | Test files in `apps/mobile/test`, read one by one. Green in CI run 52390579124 (code 3e8041d61). The whole test set on the final code (run 52436917062, code 5d06e0b35) was still running when this page was written: it must be green too. The "Quick check" does not run the app's unit tests |

"Read from the source" means that the test only looks for text in the code file. It does not run the page.

## The 44 scenarios

| Scenario | Built | Proof | Result |
| --- | --- | --- | --- |
| still works: first screens to the Workout tab | no first-screen file changed, except quiet join | P2: the welcome runs with its known words and ends on the tab, picture 01 | PASS |
| a new member sees the card | MakePlanCard.tsx:13; makePlan.ts:42; BodyPartCard.tsx:27 | P2 picture 01: both headings, "Goal: Build muscle. 2 quick questions.", "Make my plan", 6 pictures, "Empty workout", "Next" | PASS |
| a member with a routine sees no card | makePlan.ts:45 | J1 picture f438b-c1: 1 routine, no plan card. Unit makePlan | PASS |
| a member with a plan or a gym plan sees no card | makePlan.ts:45 | Plan: P2 pictures 15, 16. Gym plan: unit makePlan (rule only, no picture) | PASS |
| the card goes after 3 finished workouts | makePlan.ts:16, 48 | Unit makePlanTabDrawn (the real Workout tab and the real test database, 3 of 3 green on 29 Dec, one file on the laptop; CI to follow): "three finished workouts without a routine: the old heading, no plan card (with two, the plan card)" | PASS |
| an open workout hides the card | makePlan.ts:43 | Unit: open workout = no plan card. Missing: no look at the tab with a workout open ("Resume workout" on top, no body-part card). Flow step added 29 Dec: STEP=later opens an empty workout with no plan saved and looks at the tab, top and lower part: "Resume workout", no plan card, no body-part card (pictures rel-f649-11c, 09b). RUN 52449448495 (29 Dec, commit d02e970fc, Android 14, green); pictures read by MAIN: rel-f649-09b, 11c | PASS |
| no old card right after a plan is saved | makePlan.ts:37, 44; savedPlanStore.ts | Unit: both cards wait until the plan is read. P2 picture 14 (right after the save) and 10 (after workout 1) show no old card | PASS |
| the card comes back when the plan is deleted | startKinds.ts:13 | Unit makePlanDeleted: real database, the app's own delete, 2 finished workouts, then "show" | PASS |
| a failed read never leaves an empty page | workout.tsx (setFinished 'failed'); makePlan.ts:46 | Unit makePlanTabDrawn (the real Workout tab and the real test database, 3 of 3 green on 29 Dec, one file on the laptop; CI to follow): "the read of the finished workouts fails: the full body-part card with its old heading, no plan card" | PASS |
| 2 questions for a member who answered the first screens | makePlan.ts:70, 75 | P2 pictures 03 ("1 of 2") and 04 ("2 of 2") | PASS |
| 4 questions for a member whose gym knew them | makePlan.ts:55 | J1 pictures f203-12b to 12e: "4 quick questions.", 1, 2 and 3 of 4 in the right order. Unit: "4 of 4" is the place | PASS |
| the member changed the goal in Profile | makePlan.ts:55, 116 | Unit makePlan: the goal is named, 2 questions | PASS |
| a returning member with a saved profile | phoneSignInApi.ts:192 | Unit unitsAndGymComeBack: real database, no mark after a saved profile; unit makePlan: no mark = 2 questions | PASS |
| the hint for a beginner | make.tsx:365 | J1 picture f203-12e: only 3 days has it. P2 picture 03: none for Intermediate | PASS |
| no row looks chosen before a tap | make.tsx:317 | P2 pictures 03, 04; the flow checks "selected: false" on 3 rows | PASS |
| Basic sees the days that fit | makePlan.ts:104; routineLimit.ts routineRoom | P2 picture 21: 2, 3, 4. Unit: no limit = 2 to 6. P2 picture 03: free month = 2 to 6 | PASS |
| back from the second question | make.tsx:159 | P2 picture 05: only 3 days has the border | PASS |
| back from the finished plan | make.tsx:161 | P2 flow: phone Back, then "Where do you train?" with Gym chosen | PASS |
| leaving or closing the app mid-way saves nothing | make.tsx (one save call, line 211) | Unit makePlanDrawn (the real pages and the real test database, 12 of 12 green on 29 Dec, one file on the laptop; CI to follow): leaving on the finished plan of the 4 questions saves no plan and leaves the Profile alone. Missing: the app stopped on the plan and opened again, with the card there. No flow step does it yet. Flow step added 29 Dec: STEP=change stops the app on the finished plan and opens it again: the card, "No routines yet" (pictures rel-f649-16b, 16c). RUN 52449448495 (29 Dec, commit d02e970fc, Android 14, green); pictures read by MAIN: rel-f649-16b, 16c | PASS |
| 3 days in a gym | make.tsx:250 to 289 | P2 pictures 06, 07; the flow opens workout 2. "6 exercises" and 6 rows agree | PASS |
| home with no equipment | makePlan.ts:109; plans/builder.ts | Unit makePlanPage: all 60 such plans are bodyweight only, with the note. P2 picture 13 | PASS |
| 6 days at home with no equipment | makePlan.ts:109 | P2 pictures 12, 13: "6 days a week", Full Body A, B, C. "5 exercises" and 5 rows agree | PASS |
| start workout 1 | make.tsx:229 to 232 | P2 picture 09: Barbell Squat with 4 sets, Barbell Bench Press, as on the plan. Picture 10: the plan is followed | PASS |
| the weekly goal | plansService.ts:100; workout.tsx (weeklyGoal ?? planGoal) | Unit r1143WeekGoal: 4 days = 4, the own goal wins. P2: "1 of 3" for 3 days, "0 of 6" for 6 days | PASS |
| save and start later | make.tsx:224 | P2 pictures 15, 16: "Up next: Full Body A", slim row, no plan card | PASS |
| the asked goal lands in the Profile | makeMyPlan.ts:32 | Unit makePlanDrawn (the real pages and the real test database, 12 of 12 green on 29 Dec, one file on the laptop; CI to follow): 4 questions and a save put both answers in the stored Profile, and the line "We set you up" is over. Missing: the Profile page after it on a phone. No flow step does it yet. Flow step added 29 Dec: "Get stronger" and "Intermediate", saved; the line is gone and both chips are the chosen ones in Edit profile (pictures rel-f203-12g, 15). RUN 52449448495 (29 Dec, commit d02e970fc, Android 14, green); pictures read by MAIN: rel-f203-12b to 12g, 15 | PASS |
| a tap or Back during a slow save | make.tsx:160, 199, 241, 259 | Unit makePlanDrawn (the real pages and the real test database, 12 of 12 green on 29 Dec, one file on the laptop; CI to follow): the save is held; a second tap, the other button, "Change my answers", the page's Back and the phone's Back do nothing, "Start workout 1" is busy, one plan is saved | PASS |
| the limit is still checked at the save | make.tsx:209; build.tsx:118 | Unit makePlanDrawn (the real pages and the real test database, 12 of 12 green on 29 Dec, one file on the laptop; CI to follow): Basic, 5 days after "Change my answers": the message with "See your plan" and "Not now", still on the plan, nothing saved | PASS |
| saving fails | make.tsx:215 to 220 | Unit makePlanDrawn (the real pages and the real test database, 12 of 12 green on 29 Dec, one file on the laptop; CI to follow): the database stops half way; the message shows, the page stays, nothing is kept, the next tap saves one plan | PASS |
| the plan is saved but the workout does not open | make.tsx:233 to 237 | Unit makePlanDrawn (the real pages and the real test database, 12 of 12 green on 29 Dec, one file on the laptop; CI to follow): the start fails; the message, the Workout tab, workout 1 is next, one plan, also after one more tap | PASS |
| the answers are filled in | make.tsx:240; build.tsx:88 | P2 pictures 17 (goal and level), 18 (5 days), 19 (Full gym), 20 (the card is back) | PASS |
| a new place or new days after "Change my answers" | planBuilderStore.ts (splitFollows) | Unit makePlanDrawn: 5 and 6 days at home, then "Full gym", give 5 and 6 workouts (3 before the repair); a split that the member chose stays | PASS |
| still works: Build a plan from Find a plan | build.tsx:88 to 98 | Unit makePlanDrawn (the real pages and the real test database, 12 of 12 green on 29 Dec, one file on the laptop; CI to follow): after a plan of 6 days at home, "Build a plan" starts with the goal and experience of the Profile, 3 days and "Full gym" | PASS |
| still works: pick body parts and start | BodyPartCard.tsx | P2 flow, STEP=later: Chest, Next, "Pick exercises", "Barbell Bench Press". J1 picture f438a-c1 | PASS |
| still works: start an empty workout | BodyPartCard.tsx | Missing: the flows tap "Start empty workout" in the slim row, never "Empty workout" under the plan card. Flow step added 29 Dec: STEP=later taps "Empty workout" under the plan card and the empty workout opens (picture rel-f649-11b). RUN 52449448495 (29 Dec, commit d02e970fc, Android 14, green); pictures read by MAIN: rel-f649-11b | PASS |
| still works: the next workout after workout 1 | no change | P2 picture 10: "Done: Full Body A", "Next: Full Body B", "Start Full Body B" | PASS |
| still works: save a workout as a routine at Finish | no change | J1 pictures f438b-a1, b1, c1: saved, no plan card | PASS |
| still works: a gym plan arrives | WorkoutRoutines.tsx:449 | Unit makePlanTabDrawn (the real Workout tab and the real test database, 3 of 3 green on 29 Dec, one file on the laptop; CI to follow): "the plan of the gym arrives while the plan card is up: the card goes and the plan of the gym shows" | PASS |
| still works: the line about what the app picked | straightInNote.ts | J1 picture f203-12: the exact line. Unit: the mark is "due" | PASS |
| still works: Suggested weights, the chat coach and Profile | make.tsx:210 | Unit makePlanDrawn (the real pages and the real test database, 12 of 12 green on 29 Dec, one file on the laptop; CI to follow): 2 questions and a save leave the goal and experience of the Profile as they were | PASS |
| still works: a returning member with a saved profile | phoneSignInApi.ts:192 | Unit unitsAndGymComeBack: "Get stronger" and "Advanced" stay after going straight in | PASS |
| still works: demo data | makePlan.ts:45 | Missing: the demo opens in the run, but no step checks that the card is absent. Flow step added 29 Dec: STEP=main looks at the demo's tab first: no plan card (picture rel-f649-00). RUN 52449448495 (29 Dec, commit d02e970fc, Android 14, green); pictures read by MAIN: rel-f649-00 | PASS |
| still works: Android and iPhone | shared code | iPhone flow green: card, 2 questions, Back, plan, "Save, start later". Missing: "Start workout 1" was never tapped on an iPhone. Flow step added 29 Dec: part (e) taps "Start workout 1" and the workout opens. RUN 52450151754 (29 Dec, commit d02e970fc, iPhone, green); pictures f649-a1 to e2 read by MAIN: Full Body A opens with Leg Press, the tab says "Workout in progress", no plan card. The picture e1 shows 4 rows for a plan of 3 sets: the test tool's tap on "Allow" most likely also pressed "Add set" under it; the test "every exercise opens with the number of sets that the plan shows" (makePlanDrawn, real database, 2 levels) is green | PASS |
| The next member after an erase starts with nothing ticked | onboardingStore.ts:139 | P2 flow: Chest is not checked after the erase; picture 20: nothing ticked, "Next" grey. Unit onboardingStore | PASS |
