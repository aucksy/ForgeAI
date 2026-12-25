# Verify: saved-data-safe (R-1132)

Written 25 Dec 2026, evening, by a fresh helper from the runs, the tests and the picture review.

Runs (each one read on 25 Dec 2026: ended, and with the result named here):
- **CI** = 51689967952 on e41d90831, green. Its job "mobile" ran 731 test files, 10,005 tests passed, 19 skipped. The run of the landing commit b1ac9876a (51745717568, green) took over these results and did not run the app's tests again.
- **Android** = 51690471644 (default phone, green at attempt 2; attempt 1 was red in one group) and 51690474456 (owner's phone settings, green), both on e41d90831, the whole phone set.
- **iPhone** = 51547619355 (only the kept workout), green, on 401cd4f75.

Not in this build: tasks 3.1, 3.2, 4.1 and 6.1. The card stays open for them.

How to read it. "Test" = a test with a fitting title in a file that is green in CI; the title was matched and the file's result was read, not each test body. Pictures were read by the picture review of 25 Dec 2026, not again by the writer of this file. OPEN = no full proof was found. iPhone and Android share this code; where only one phone has a picture, the other one has the test.

Count: 43 PASS, 12 OPEN.

## saved-data

| Scenario | Proof | Result |
|---|---|---|
| app start before the data is ready | Test: f462PlusStays (Android and iPhone store), the same title: the check waits for the data, and Plus stays | PASS |
| expired sign-in, offline | Test: f462PlusStays (Android and iPhone store), 2 cases: Plus stays, and it is never open for ever | PASS |
| really signed out | Test: f462PlusStays (Android and iPhone store), the same title: the record goes at once | PASS |
| another account signs in | Test: f462PlusStays (Android and iPhone store), the same title: the first person's Plus goes at once | PASS |
| a workout of 600 sets | Test: copyPlan, "a workout of 600 sets is sent". It proves that the app sends it, not what the live account keeps. | PASS |
| the server still has the old limit | Test: cloudCopy, "the server still has the old limit": the rest is saved, 1 change is named, tried again after 6 hours | PASS |
| longer than the new limit | Test: cloudCopy, "longer than the new limit"; accountWords, the line that names it | PASS |
| Start over with a too-long workout | Test: cloudCopy, "longer than the new limit": "Start over" warns | PASS |
| a detail this phone does not know | Test: cloudCopy, "bring back, then scan: nothing is sent" | PASS |
| after the app update | Test: cloudCopy, "after an app update the copy comes back one time, before anything is sent" | PASS |
| the first copy after the update fails | Test: cloudCopy, "it fails": the new workout counts as waiting and "Start over" warns | PASS |
| the first copy after the update is slow | Test: cloudCopy, "the bring-back takes longer than Start over waits: it warns" | PASS |
| deleted before or during a bring-back | Test: cloudCopy, "deleted offline, the delete still waits" and "deleted while the saved copy is being read" | PASS |
| still works: a later edit on another phone | Test: cloudCopy, "still works: deleted here long ago, edited on another phone later" | PASS |
| another phone chose "Start fresh" | Test: cloudCopy, "another phone chose Start fresh: this phone keeps its workouts, weight and rest times" | PASS |
| the phone is erased while a copy is still reading | Test: slowJobsStop, "erased during the read: the phone stays empty" | PASS |
| a job with the gym is still running when the phone, the account or the gym changes | Test: slowGymStop, 113 tests, each gym job with each change | PASS |
| a join ends after an erase | Test: slowGymStop, "the phone is erased while the gym answers: it is in no gym, and the gym is told" | PASS |
| a phone with someone's own data and no workouts | Test: slowJobsStop, "no workout: the other account is refused, the same one is not" | PASS |
| only the set-up answers are on the phone | Test: slowJobsStop, "only the set-up answers: the other account is let in" | PASS |
| the refusal names what the member can do on that screen | A test holds the two kinds of words (slowJobsStop). No picture of the screen was found. | OPEN |
| two phones imported the same history | Test: cloudCopy, "both imported the same history: each workout stays one time" | PASS |
| a full bring-back waits and there is no internet | Test: cloudCopy, the same title: Settings does not say "saved", and says it again after it | PASS |
| an own exercise is gone here and another phone changes a rest time | Test: cloudCopy, 2 cases: it stays deleted, and a workout of the other phone still brings it with its name | PASS |
| an older edit waits here and another phone edited later | Test: cloudCopy, "an older edit waits here", and the negative case | PASS |
| a workout that grew too long | Test: cloudCopy, "a workout copied while short, now too long: the phone keeps the long one"; copyPlan | PASS |
| still works: rest times of two phones | Test: cloudCopy, "still works: the rest times and the unit of this phone go into the merged copy" | PASS |
| a real edit | Test: cloudCopy, "a real edit is sent; a second bring-back makes no doubles" | PASS |
| a delete stops half-way | This part of the plan is not in this build, so there is no proof. | OPEN |
| records fail after a delete | This part of the plan is not in this build, so there is no proof. | OPEN |
| the app closes during a record repair | This part of the plan is not in this build, so there is no proof. | OPEN |
| the "done" mark cannot be read | This part of the plan is not in this build, so there is no proof. | OPEN |
| the first starts cannot be read | This part of the plan is not in this build, so there is no proof. | OPEN |
| the exercises of a workout cannot be read | This part of the plan is not in this build, so there is no proof. | OPEN |
| the first read fails | Test: draftUnread, "the app reads again and the workout opens" | PASS |
| all reads fail, then a new workout | Test: draftUnread, "then a new workout: the new one is saved, and the older one opens at the next start" | PASS |
| all reads fail, the member sees that the workout is kept | Pictures rel-r1132-01 and -02 (Android, both phones); ios-r1132-01 and -02 (iPhone run 51547619355, green, on 401cd4f75; the app files of this card are the same on main). Test: draftUnread. | PASS |
| try again fails too | Test: draftUnread, the same title: the workout stays on the phone; savedWorkoutCard, the words | PASS |
| a new workout is open, an earlier one is kept | Pictures rel-r1132-03 to -05 (the set of 61 x 9 is still there) and ios-r1132-03 to -05, runs as above. Test: draftUnread, after "Finish" and after "Discard". | PASS |
| two parts of the app open the kept workout at the same time | Test: draftUnread, "it opens one time with all sets, and no caller hears that there is no workout" | PASS |
| Apple takes the sign-in back, or the under-18 delete | Test: f462PlusStays (Android and iPhone store), 2 cases: the record goes at once | PASS |
| still works: close the app in the middle of a workout | Test: draftUnread, the same title: all sets are there, Finish saves one time | PASS |
| a watch set from before the pause arrives late | Test: r731IdleEverywhere, green; the 2 new cases are named in tasks.md 3.5 No real watch was used. | PASS |
| still works: a set done after the pause began | Test: r731IdleEverywhere, green; the 2 new cases are named in tasks.md 3.5 No real watch was used. | PASS |
| sample data and one own workout | This part of the plan is not in this build, so there is no proof. | OPEN |
| sample data only | This part of the plan is not in this build, so there is no proof. | OPEN |
| the sample data is removed | This part of the plan is not in this build, so there is no proof. | OPEN |
| still works: a really signed-out phone loses the record | Test: f462PlusStays (Android and iPhone store), "sign-out: the record goes at once" | PASS |
| still works: a backup file reads and restores | Test: slowRestoreStop, "no erase": the profile, the workouts and the settings arrive, from a file and from Drive | PASS |
| still works: sign in on a second phone brings all back | Test: slowReadsStop, "nothing happens: the profile and both workouts arrive"; cloudCopy, "no duplicate workouts" | PASS |
| still works: the backup line names the true reason | Test: accountWords, "says what is true now, most urgent first" | PASS |
| still works: delete a workout | Android shows that it leaves the calendar and the counts (uat-h step 3, both Android runs). No proof was found for Health Connect, the widgets and the photos, and none from an iPhone. | OPEN |
| still works: records after an edit | Android: uat-h step 2, pictures uh-05 to uh-07, 82.5 x 5 gives heaviest 82.5 kg, still there after a restart (both Android runs). iPhone: tests sessionEdit and phase8Records. | PASS |
| still works: import the same file again | Android: v0280-j, picture 150-reimport-preview, "All 12 workouts are already here". iPhone: test importsPacketCReal. | PASS |
| still works: the spreadsheet with no sample data is the same, letter for letter | This part of the plan is not in this build, so there is no proof. | OPEN |
