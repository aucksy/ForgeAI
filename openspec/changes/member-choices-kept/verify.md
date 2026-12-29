# Verify: member-choices-kept

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker B, 29 Dec 2026 00:25 IST, built nothing

R = phone round 52311252438 (picture opened). C = cloud check 52273798018, job "mobile" (test file seen green in the log, test read). Test paths are under apps/mobile/test.

| Scenario | Grade | Proof |
|---|---|---|
| skip on Up next | PASS | C tracker/r1143Quiet "I skip this on purpose on Up next: Charts does not name the calves" (real database). R rel-r482-c1-tip, c2-skipped-gone; rel-r1143-charts-quiet shows no calves card |
| Not now on Charts | PASS | C r1143Quiet "Not now on Charts: 4 weeks on both pages, not counted" (day 27 quiet, day 28 free). R rel-r482-c4-settings-skipped-calves shows the row "Muscles you asked to skip: calves" |
| a part of a bigger group | PARTLY | C r1143Quiet "a part quiets its bigger group, and only its own muscle" proves the rule alone. No test or picture shows that a legs tip stays away after it |
| a bigger group and its parts | PARTLY | C r1143Quiet "a bigger group quiets its parts" proves the rule alone. No test or picture runs tips and Charts after a skip of the legs |
| Bring back | PASS | C r1143Quiet: "Not now on Charts ... Bring back frees it" and "the switch off ... on again: it is back". R rel-r482-c5-brought-back |
| Not now from before the update | PASS | C r1143Quiet "Not now from before the update moves into the one list, once" |
| the Muscle tips switch is off | PASS | C r1143Quiet "the switch off: no Balance check on Charts" and "an 8-week swap from before shows in each case". R rel-r482-f2-setting-off, f3-off-no-tip |
| still works: Settings brings back a second Not now | PASS | C r1143Quiet "a second Not now on a tip stays until Bring back", and Charts 4 weeks each time |
| still works: Charts shows the Balance check without a swap | PARTLY | C r1143Quiet: the card and a running swap come back from the service. The buttons "Not now", "Keep it", "Go back" are only read as text of the code (balanceCheckNoSwap). No picture shows this card |
| a hidden exercise | PASS | C tracker/r1143Fits "a hidden exercise: another calf exercise" |
| Quick workout | PASS | C r1143Fits "Quick workout for the legs never has a hidden exercise" |
| a plan with dumbbells only | PASS | C r1143Fits "a plan with dumbbells only" |
| nothing fits | PASS | C r1143Fits "nothing fits: no tip" |
| still works: a swap in a workout and on a routine, nothing hidden | PASS | C r1143Fits "swapContextFor: the same as before with nothing hidden" |
| still works: Quick workout, nothing hidden | PASS | C r1143Fits (the setup is equal to the old one); plans/quickWorkout 63 tests green |
| still works: Up next shows no tip in a trainer's plan | PARTLY | C r1143Fits "a ready program gets no tip". No test here reads a plan from the trainer |
| 5 kg steps | PARTLY | R rel-r1143-plus-5: "- 5" and "+ 5" at a machine. C tracker/r1143Step: plus at 50 gives 55. The warm-up part is only a check of the code's text plus warmupMath |
| the watch | PARTLY | C r1143Step: one step is 5. "A change counts at once" is only a check of the code's text; no watch picture |
| still works: the keyboard bar and warm-ups on Automatic | PASS | C r1143Step "Automatic, a barbell and the old call say the text as before", "Automatic: 52.5"; warmupMath green |
| still works: "Complete set" with the app closed | PASS | C tracker/offlineTick "saves each tick once, in order, with the numbers shown" |
| still works: the watch on Automatic | PASS | C r1143Step "one step of the dial is the step of the phone" (learn 2.5, barbell own step) |
| two dumbbells of 10 kg | PASS | C shop/r1143SharedNumbers "600 kg for all three" |
| the member changed the counting | PASS | C r1143SharedNumbers "the old workout keeps 600, the next one counts one time" |
| an old app or an old server | PASS | R rel-r862-m1, m3, m4: the mate page shows 4,200, 6,100 and 3,300 kg exactly as in its sample. C shop/mateShare "a server without 0040" |
| offline | PARTLY | C mateShare "waits ... a minute after a failure"; each send is built whole from the log. No test does offline, then online, and reads all days |
| a failed read on the phone | PARTLY | C r1143SharedNumbers: 4 tests, nothing is built. That the next try comes after 6 hours or the next workout is not tested for this failure |
| still works: a pull-up workout shares no body weight | PASS | C r1143SharedNumbers "pull-ups share no body weight" |
| still works: only workouts since joining | PARTLY | For the trainer: PASS (C shop/trainerSince, r1143NewBests "before the member joined"). The gym mate page has no such limit: it holds up to 30 workouts of the last 60 days, and the switch says so in these words. The scenario's text does not fit the build |
| Start records fresh | PASS | C shop/r1143NewBests, first test |
| the first workout of an exercise | PASS | C r1143NewBests |
| a new member's second workout | PASS | C r1143NewBests; the order: dashboard test crm/trainerView "who to talk to first" (job "panel" green) |
| still works: My members in the admin app | PASS | dashboard test crm/trainerView "help first, then quiet, then a new best" and "who to talk to first". The live panel itself: not mine |
| a plan and no own goal | PASS | R rel-r1143-goal: "This week: 4 of 3 workouts" with a followed 3-day plan. C tracker/r1143WeekGoal "3 stated days and 2 routines: 3" and the coach's goal |
| a plan that states no days | PASS | C r1143WeekGoal (one routine, seven, a gym plan). R rel-r482-e1-new-plan-no-tip has no goal line |
| two workouts on one day | PASS | C r1143WeekGoal "two on one day are 2"; phoneFeatures "This week counts workouts" (the widget) |
| the own goal wins | PASS | C r1143WeekGoal (coach 4, then 3 again); upNext "the weekly goal line". R p9-02-workout-goal |
| Settings says that the number comes from the plan | PASS | R rel-r1143-goal-settings, rel-r1143-goal-page: the exact words |
| a picked number replaces the number of the plan | PASS | C phase9Goals stepper (3 plus 1 = 4) and r1143WeekGoal "4 a week". R p9-01-weekly-goal: own number 3, no line about the plan |
| no plan and no goal | PASS | C r1143WeekGoal ("Off", coach null). R p9-10-weekly-goal-own-gone |
| still works: the widget's goal | PASS | C phoneFeatures "This week: ... against the plan"; phase9Goals |
| still works: the workout reminders | PASS | C phase6PhoneA "falls back to the plan" and "spreads a plan of N days" |
| still works: the coach's snapshot | PASS | C r1143WeekGoal (all other facts are there) |

## Screen finds

| Screen | What | Picture | Bad |
|---|---|---|---|
| Workout, Up next | After the goal is reached it reads "This week: 4 of 3 workouts" and "7 of 3 workouts". The number is true but reads like a fault | rel-r1143-goal, p9-02-workout-goal | small |
| Weekly goal | It says "The Workout tab shows how many are left". The tab shows how many are done | rel-r1143-goal-page, p9-01-weekly-goal | small |
| Charts, Sets per muscle group | The title says "24 sets since 28 Sep", the three bars show about 15, 10 and 15. The title counts each set once, the bars share a set between muscles; nothing on the page says so | rel-r1143-charts-quiet | middle |
