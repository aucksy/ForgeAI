# Review: apple-watch-health-and-testflight

Reviewer: goldfish-critic, 24 Dec 2026, extra high effort, files only (no web, nothing run). 20 finds: 12 P1, 7 P2, 1 P3. Every claim about our own code was read again before the answer. "Design" and "tasks" = the files of this change, repaired 24 Dec 2026.

The critic's own summary: finds 1 to 4 share one cause. The watch had no record of its own run and no reliable word from the phone about how a workout ended.

| # | Grade | Find | Answer |
|---|---|---|---|
| 1 | P1 proven | A forgotten workout ends after 60 minutes and is saved; he goes on; a second session saves again: two workouts | **Changed.** Nothing is saved at the 60 minutes any more. `run.json` keeps the last 10 workouts with a state; one id gives one entry, with one name in Apple Health (design 2, points 2, 3). Scenario "he comes back after 60 minutes" |
| 2 | P1 proven | The 60-minute rule is asked only at messages, in a rest or in front, and each reconnect counts as use: it may never run | **Changed.** Asked every 60 seconds while a session runs. Use = a set, a touch or a message with something new (`PhoneState.body`). Also in a pause. A failed save waits and is tried again (design 2.3). Two scenarios, tests in 3.1 |
| 3 | P1 proven | A thrown-away workout stays in Apple Health: `ended` lives in the phone app's memory only, and the next workout clears it | **Changed, another way than proposed.** No new store on the phone: the phone's database already knows it (`readWorkoutState`). The watch asks for each workout it does not know (`asks`), the phone answers from the database (`fates`). No answer = nothing saved. Erase = nothing saved |
| 4 | P1 proven | The end in Apple Health is the time of the message, not of Finish; an earlier end he picks is ignored | **Changed.** `endedAt` = the saved row's `ended_at`, the same two times that Android gives to Health Connect. Three scenarios, tests in 5.3 |
| 5 | P1 proven | Expo links every pod it finds in `ios/`, so a normal iPhone build gets the Apple Health code; the two places for the file disagree | **Changed.** File and pod in `ios/Health/`, and `podspecPath` is named, so Expo does not search. New check `no_health_in_iphone.py` in `ios.yml` (that build is made without the switch already, so no extra build) and before each upload |
| 6 | P1 proven | No buzz when the phone has no alert for the rest | **Changed.** `rest.alertAt` = the alert that is really set and allowed; without it the watch buzzes itself. "Always" is gone from the owner summary; the limit stands there |
| 7 | P1 proven | The watch would also hide "Time's up" of a plank | **Changed.** Only `forgeai-rest-end`, only for the same or a moved rest. Test in 4.3, scenario "another alert of MettleUp" |
| 8 | P1 rules proven | Most members never see the question: the app is gone at Finish | **Changed.** `asked` goes to the phone; after a saved workout the phone opens the watch app one more time until he answered; the page "Your watch" has one line. The other sessions of Apple stand in the mentor view with the reason why not (no H5: a gym app is none of the named kinds) |
| 9 | P1 plan proven | "Not now" is a dead end | **Changed.** Line "Show heart rate and steps ›" on "Start a workout on your phone" (picture W44, for his yes) |
| 10 | P1 proven | H1 = yes would start sessions for members who said no | **Changed.** H1 is gone: no session before Allow, whatever a simulator does |
| 11 | P1 proven | It ends Apple's own workout every time, and the words do not say so | **Changed.** The question says it. Two workouts in a row lost to another app: no session until he turns it on again. In the owner summary |
| 12 | P1 proven | The real Apple Health code first runs on Aakash's wrist | **Changed.** Task 4.5: the real class on the simulator, five counts of the workouts in Apple Health. Two more points on his list (8 and 9) |
| 13 | P2 proven | The next normal upload takes the watch app off every watch | **Changed.** Task 7.2: the upload stops when the newest build had a watch app and this one has none. 7.4: on by default |
| 14 | P2 suspected | `audio` stands under the wrong key | **Changed.** Two keys. Task 4.1 reads both names in a built app of Apple's template |
| 15 | P2 suspected | Dim without a session gives no buzz | **Changed.** Own line in the table of design 4: there the phone's alert buzzes |
| 16 | P2 proven | H2 = no has no plan and hides a default that he decides | **Changed.** Then section 7 leaves this change, with an own card for his decision. Written in L7 |
| 17 | P2 proven | A member without Plus gets the Plus page on his wrist at each workout | **Changed.** No call while locked, on iPhone as on Android. Scenario and test in 5.2 |
| 18 | P2 proven | A workout deleted later stays in Apple Health | **Accepted, and told.** It stands in "What it cannot do" and in the help words. The name in Apple Health lets a later change find it, and stops a double entry when the iPhone row `health` is built |
| 19 | P2 proven | Half a yes is not covered | **Changed.** Scenario "half a yes"; our sentence on Apple's own page says what Workouts is for |
| 20 | P3 proven | Checks that go red, the Swift news file that nothing makes, old words on the settings page, a test target that nobody makes, the hours | **Changed.** 4.1 names the two checks, 7.2 runs `watch_news.py --swift`, 5.2 names `NOT_ON_IPHONE_YET`, 1.2 names the target, 10 hours everywhere |

**Found while repairing (not by the critic):** the picture numbers W31 to W33 were in use in `apple-watch-screens`. The new pages are W41 to W44.

**Still open for a real watch (part B):** the double buzz (design 4), battery, how often a dim page draws, and which app wins when Apple's Workout runs already.

(The words and section numbers in the table above are those of 24 Dec 2026. "Show heart rate and steps ›" is now the button "Turn on heart rate and steps"; task 4.5 is now 5.5, 5.2 is 9.2, 7.2 is 1.2, 7.4 is section 10; design section 8 is now 11 and section 9 is 12. The task numbers in the second round below are those before the third round.)

## Second round, 25 Dec 2026: the new plan attacked by its writer

18 hard questions after the 8 changes of 25 Dec 2026 (gap list `apple-gap-list-25dec.md`). Files and Apple's pages only, nothing run. "Changed" = the plan was repaired in this round.

| # | Question | Answer |
|---|---|---|
| 1 | Wet hands: what can a wrong tap or a drop on the glass start? | "Continue" and "Turn on heart rate and steps" only open a page, and Apple's page asks again. The words of design 8 have no button on purpose. The heart rate takes no tap. No change |
| 2 | The arm hangs and the rest ends: the page draws seldom while dim. Who buzzes? | **Changed.** The plan hung the buzz on the same second as the drawing. Now one `Task` sleeps until the end and does not need a drawing (4.1, task 5.3 with a test without drawing) |
| 3 | MettleUp is in front, dim, without a session: does the phone's alert come through at all? | **Changed.** Apple gives an alert to the front app and shows nothing by itself when our code gives no answer. The old plan spoke only of hiding. Now `willPresent` answers every alert, and hides one only when the watch itself buzzes. Scenario "dim without a session", test in 5.3, checked in both test versions |
| 4 | The phone lies in the locker for 20 minutes, then he comes back: do the words "Open MettleUp" jump at him? | **Changed.** The minute counts from the later of Done and "phone near again" (`nearSince`). Scenario "he comes back from the locker" |
| 5 | The phone stays in the locker for the whole workout and he finishes at home | Each set counts as use, so the session goes on. The end comes from the phone's database later, by the plain way. Scenarios "Finish while the phone is away", "a workout of 3 hours". No change |
| 6 | Two watches | **Changed.** Apple: with more than one watch a local alert shows only on the device that made it. So the phone's alert never reaches a wrist there. Named as a known limit in 4.1. Both watches could add the same workout only when he wears both in one workout; both use the same name in Apple Health. That Apple keeps one: not known, accepted |
| 7 | Health refused: Apple does not say so. Does "Reading…" stand there for ever? | **Changed.** 60 seconds, one time in his life, then the place is empty (3.1, lines 5 and 7) |
| 8 | He had numbers for months and then switches heart rate off: "Check strap" for ever? | **Changed.** After one whole workout with no number the watch forgets that it ever had one (`seen`). Scenario "heart rate is switched off later" |
| 9 | Low Power Mode, or a watch with no Always-on screen | **Changed.** New point 2.9 and the scenario "a watch whose screen goes dark". If the heart rate is measured then: Apple's support pages do not agree; point 12 of his list |
| 10 | A rest of 5 minutes, dim: can an old number stand there? | **Changed.** The page asks to draw at 7, 10 and 60 seconds after the newest number. How late Apple draws: not known; point 6 of his list, and the way to go on stands in 3.1 |
| 11 | A workout of 3 hours | The 60 minutes start again at each set. One session, one entry. The battery: two numbers in point 12. **Changed:** a scenario of its own |
| 12 | watchOS 11: the cloud has no simulator for it | The project is built for 11.0, so the compiler refuses a newer call without a check (job `watch`). The look and the buzz there stay unproven; point 10 of list 1 when such a watch is at hand |
| 13 | A gym with a very dark colour | **Changed.** By our sums the Android rule gives a contrast of 3.0 on the dim screen, and the numbers of the next set stand in it. The dim colour is made lighter too: 4.5. Black, white and grey gyms become white, not a grey that looks like a Done that is off |
| 14 | A gym with a very bright colour: is "Rest over" a lamp in a dark gym? | It is a full page for 5 seconds, as on Android; black words have more contrast there, not less. He sees the green one in W75. No change |
| 15 | Does our own buzz spoil the heart rate? | **Changed.** Yes, Apple says so: the measuring stops while the watch buzzes or clicks. So a number can turn grey while he turns the crown. Written down in 3.1, so that nobody "repairs" it with an old number |
| 16 | The iPhone app is open and still gives no answer. Then "Open MettleUp" is wrong | True and rare (its store cannot be read). "Saved" stays true, the watch sends one time more, and he keeps his sets. More words would need a reason that the watch does not know. Accepted; point 12 of list 1 shows how often it is |
| 17 | The plan was asked to follow the phone's switch "Ring through Do Not Disturb" | **Changed.** The switch is not on the iPhone (`WorkoutPrefsCard.tsx`: Android only). So there is nothing to follow; a value from an Android backup must not make the watch silent. The honest table stands in 4.2 |
| 18 | Test version 1 holds no Health code, but the app name already has the Health right: does Apple stop it? | **Changed.** Not checked, so not risked: his yes is asked one time for both, but the right is switched on only for version 2 (tasks 1.1 and 8.1) |

**Not proven until a real watch shows it:** the phone's alert on the wrist without a session; one buzz and not two; the buzz in a Focus; the tone and Silent Mode; how often a dim page draws; the usual time between two heart rates; heart rate in Low Power Mode; which app wins when Apple's Workout runs already; battery; the path to the Health switch on the iPhone; a closed iPhone app that takes a set.

## Third round, 25 Dec 2026: a fresh critic

16 finds (`critic-25dec.md`), each checked against our code first. None refused; find 12 is solved in another way. Files and Apple's pages only, nothing run.

| # | Find | Answer |
|---|---|---|
| 1 | P1 The session goes on after the workout | **Changed.** No open workout and no answer within 10 seconds: the session ends, the run waits. Design 2.3 "End"; spec "the workout is closed and no answer comes"; task 4.2 |
| 2 | P1 The 60-minute end is not final | **Changed.** A start needs a use in the last 60 minutes, and "use" is defined; "opened by the phone" counts for one id and 60 seconds. Design 2.3 "Start"; spec "a forgotten workout stays quiet"; task 4.2 |
| 3 | P1 The upload check blocks normal iPhone builds | **Changed.** It only warns until the public release, then it stops. Design 11; two scenarios under "Each test version and the release need his yes"; tasks 1.2, 10.3 |
| 4 | P2 Version 1 cannot build as written | **Changed.** The package is installed in the upload, and the archive is checked for the watch app and its icon. Task 1.2 |
| 5 | P2 `alertAt` promises an alert that our iPhone app hides | **Changed.** It is null while the iPhone app is active, and each change is sent. Design 4.1; spec "the iPhone lies open beside him"; task 6.2; a line in the owner summary |
| 6 | P2 Late second buzz after −15s or an ended rest | **Changed.** `startedAt` in the alert's data; three reasons to hide it. Left over: with another app in front the old alert still comes, Apple does not ask us there. Design 4.1; spec "an old alert of the phone"; tasks 4.2, 5.3, 6.2 |
| 7 | P2 The watch opens after every Finish, for ever | **Changed.** Out of test version 2. Later only with the switch on and the question never answered or left. Design 7; spec "he left the question 3 times"; task 9.2 with a test for each |
| 8 | P2 The start time in Apple Health | **Changed.** The live way only when the session began within 60 seconds and got the workout's own start. Task 5.5 also tries 10 minutes late; if Apple Health is right then, the limit goes. Design 2.3 `whole`; spec "he opens the watch 10 minutes late" |
| 9 | P2 A session that fails to start | **Changed.** 3 tries for each id, only when the app comes to the front. Design 2.4; spec "a session that does not start"; task 4.2 |
| 10 | P2 Apple's own page can cover a set | **Changed.** Two scenarios; list 2 point 2 shows it on his watch. Design 5 |
| 11 | P2 −15s near the end contradicts the code | **Changed.** The words are out; new scenario "he shortens the rest to its last second" with one buzz. Design 4.1; task 4.2 |
| 12 | P3 "Open MettleUp" can jump at him on wake | **Changed, another way.** The critic counts the minute again from each wake. He raises his arm more often than once a minute, so the words would never come. Now 5 seconds after a wake: the watch has sent the sets again by then, and an iPhone that lives has answered. Design 8; spec "he raises the arm"; task 9.3 |
| 13 | P3 Two buzzes for one rest | **Changed.** The mark "buzzed" moves with the start of the rest. Design 4.1; spec "the set was ticked on the phone first"; tasks 4.2, 4.3 |
| 14 | P3 Steps "the same as in the Health app" | **Changed.** Marked [NOT KNOWN]; list 2 point 8. Design 3.3 |
| 15 | P3 Decisions a medium builder would have to make | **Changed.** All five are in the tasks: a git tag for each upload with the watch app (1.2), empty stubs before the red tests (4.1), the way of `asks` and `fates` (4.3, design 2.5), who tells the link and the background time (6.2), what `on` checks (design 7, 6.1) |
| 16 | P4 The purpose sentence | **Changed.** "MettleUp saves your workouts to Apple Health and stays on your watch screen while you train." It is one complete sentence that says how and why, as Apple's guide asks. "Watch" is added so that it is clear which screen is meant. Design 12 |

**Left test version 2:** it opens by itself and the opening after Finish, the settings page, the words for an iPhone that does not answer, the gym's colour, the spoken line, the tip. "New on your watch" comes last.

**New question for a cloud test (H5):** does Apple's page open on the watch when only the watch app has the Health right? Both ways to go on stand in design 1. Found while repairing: with "no" the check `off` would have stopped the upload of version 2 itself, so it has a third mode `right` (design 7, tasks 6.1 and 8.1).

(25 Dec 2026: the tasks 1.1 to 1.4 that the tables above name are now R-1275, `apple-watch-first-test-build`.)
