# Verify: names-and-numbers-agree

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026, built nothing

CI = run 52273798018 (tests read, all green). Phone = run 52311252438 (pictures opened and read). "Weights" = apps/mobile/test/tracker/a32WeightWords.test.ts (14 of 14). "Report" = test/db/d38NewMemberReportReal.test.ts. "AI" = test/tracker/engine/aiSummary.test.ts. "Rename" = test/tracker/c59Rename.test.ts.

| Scenario | Grade | Proof |
|---|---|---|
| A new phone or a new install | PASS | CI, d50NoUpgradeNews.test.ts: no card, no "it moved" note, no dot |
| A phone with an older version | PARTLY | The same file: the lines show. "One time" is not tested there |
| A log that is too new for Statistics today | OPEN | No proof found in this lot |
| The first full month of a new member | PASS | CI, Report "a start on 25 December" |
| The month after that | PASS | The same case: February compares with January |
| A start on the 1st | PASS | CI, Report |
| A start on the 2nd | PASS | CI, Report |
| An imported history | PARTLY | CI, Report "an old log (or an imported one)": the same rule by date, no real import in the test |
| A pause is not a new log | PASS | CI, Report: "12 more than December" |
| Started 5 days ago | PASS | CI, AI |
| Started 16 days ago | PASS | CI, AI: "6 workouts in 16 days, about 2.6 a week." |
| The page and the help article say the same | PASS | CI, AI (both files). Phone, rel-f61-02-ask-ai-text: the page says it |
| No workout yet | PASS | CI, AI |
| Back after 8 weeks with effort on | PASS | CI, phase4Effort.test.ts "D-38 (R-1147)" |
| An exercise without a break in the same workout | PASS | The same test, last line |
| A lighter goal with its reason | PASS | CI, r499NextGoal.test.ts: 4,600, 5,200 and both sentences. No picture |
| Only some exercises are back after a break | PASS | CI, r499NextGoal.test.ts |
| No reason without a break | PASS | CI, r499NextGoal.test.ts |
| still works: the share picture, the year in review and the Profile row of a report | PARTLY | Phone, 41-month-report and 44-month-share-picture: the same 207,650 kg and 402 sets. Year in review not opened |
| still works: the AI text of a member with a longer log | PASS | CI, AI. Phone, rel-f61-02: "23 workouts in 4 weeks, about 5.8 a week." |
| still works: sharing the text and the search in the help pages | PARTLY | Phone, rel-f61-04-share-sheet: the share list opens with the text. The help search has no proof read |
| still works: the effort line on a normal week; the watch and the Today widget read the same target words | PARTLY | CI, phase4Effort.test.ts: normal week. Watch and widget not shown |
| still works: the Next line and the goal in an easy week and a normal week | PASS | CI, r499NextGoal.test.ts: easy week note, normal goal never under the previous |
| The set row and the target line today | PARTLY | CI, Weights: the same functions at 61.25 and 61.235. Not with 41.25 on a screen |
| The shared picture shows the weight that was lifted | PASS | CI, Weights: "11.25 kg × 10" as the picture's top set |
| The target box and the planned weight | PARTLY | CI, Weights: the shared text functions. No screen with 21.25 |
| The history of an exercise | PASS | CI, Weights: "61.25 kg × 5" and "before: 11.25 kg × 10" |
| A member who uses pounds | PASS | CI, Weights part B |
| Two places never round one number in two ways | PASS | CI, Weights "one rounding" |
| A set in kilos of a pound plate | PASS | CI, Weights: 22.68 kg |
| A gym mate's profile is an exception | OPEN | No test of "61.3 kg" read |
| A new place with its own rounding is caught | PASS | CI, Weights part D |
| 62.5 kg on a 20 kg bar | PASS | Phone, rel-709-c2b-plates-62-5: "20" and "1.25" |
| A pound plate of 1.25 | PASS | CI, Weights part B and E |
| A set that was logged in pounds | PARTLY | CI, Weights: the box shows 61.23. That the saved weight stays exact is not in the test |
| The member types in the box | PASS | CI, Weights: 61.5 |
| Two weigh-ins in pounds | PASS | CI, phase3Numbers.test.ts: 2.7 |
| The Body page and the report agree | PASS | CI, phase3Numbers.test.ts: 1.6 both ways, and both screens use it |
| One weigh-in only | OPEN | No proof read |
| still works: a whole or half kilo reads as before | PASS | CI, Weights part C. Phone, uk-05: 72.5 and 60 |
| still works: pounds in the weight box, the 1-rep max page and the bars | PASS | CI, Weights part B: 220.5, 135, 45 lb |
| still works: the body weight question keeps 1 decimal | PASS | CI, Weights part C |
| still works: the body weight change in kilos | PASS | CI, phase3Numbers.test.ts: 1.2 |
| still works: body sizes and the chart of the Body page | PASS | CI, phase3Numbers.test.ts: -1.5. Phone, 52-waist-trend: "−0.3 cm since 5 Oct" fits the chart (80.5 to 80.2) |
| still works: an estimate and money | PASS | CI, Weights part C |
| A routine workout today | PARTLY | CI, Rename: every finish hands over a name (source). The three screens are not shown with it |
| Rename with Health Connect on | PARTLY | CI, Rename: one send after the save. Health Connect itself was not run |
| A workout from the old ForgeAI app | PASS | CI, Rename |
| A workout from an import | PASS | CI, Rename |
| Health Connect refuses or is not ready | PASS | CI, Rename: the new name stays. healthR267.test.ts (27 of 27): the same send puts the workout on the waiting list, "on open: sent and cleared when Health Connect allows workouts" |
| Health Connect off, or an iPhone | PARTLY | CI, healthR267.test.ts "nothing is marked while sending is off": the same send writes nothing. iPhone not shown |
| An empty name | PASS | CI, Rename |
| still works: the History tab of an exercise, the trainer's copy and Send past workouts | PARTLY | CI, healthOldForgeAi.test.ts: only workouts since the first run. History tab and trainer's copy not shown |

## Screen finds
| Screen | What | Picture | Bad |
|---|---|---|---|
| Workout, an exercise new to the routine | Previous 9, 8, 7 reps, the boxes say 11, 11, 11, and nothing explains it. The rule that aims again at a missed goal, with its box hidden. Same in 0.87.0 | rel-r727-02 | middle |
| Statistics, "Sets per muscle group" | "24 sets" over bars of 15 + 10.5 + 15. Meant so (a set counts 1 for its main muscle and 0.5 for a helper), but no word on the page says it. Same in 0.87.0 | rel-r1143-charts-quiet | small |
| Share as a picture | The words "any app." touch the picture under them | 44-month-share-picture, 62-workout-share-picture | small |
| Body, chart | The label "77.6" is written over the line | 47b-body-weight-span | small |
