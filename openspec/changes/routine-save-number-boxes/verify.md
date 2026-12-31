# Verify: routine-save-number-boxes (R-1133)

Written 25 Dec 2026, evening, by a fresh helper from the runs, the tests and the picture review.

Runs (each one read on 25 Dec 2026: ended, and with the result named here):
- **CI** = 51689967952 on e41d90831, green. Its job "mobile" ran 731 test files, 10,005 tests passed, 19 skipped. The run of the landing commit b1ac9876a (51745717568, green) took over these results and did not run the app's tests again.
- **Android** = 51690471644 (default phone, green at attempt 2; attempt 1 was red in one group) and 51690474456 (owner's phone settings, green), both on e41d90831, the whole phone set.
- **iPhone** = 51643216867 (Save routine and number boxes), green, on 2d68d3cf2; the app code is the same as e41d90831.

The scenarios are proven. The card stays open for two findings of the picture review on the routine page (gate G5 in the card).

How to read it. "Test" = a test with a fitting title in a file that is green in CI; the title was matched and the file's result was read, not each test body. Pictures were read by the picture review of 25 Dec 2026, not again by the writer of this file. OPEN = no full proof was found. iPhone and Android share this code; where only one phone has a picture, the other one has the test.

Count: 17 PASS, 0 OPEN.

## workout-boxes

| Scenario | Proof | Result |
|---|---|---|
| Save a new routine | Android pictures f420-02 and 03 (both phones); iPhone run 51643216867, pictures ios-f420-big and -small 02 and 03. Test: routineNew. | PASS |
| Save a new routine as a member with a plan | Picture f420-03, "My routines (1)" is open under the followed plan. Test: routineNew, "its folder is open, every other folder stays as it was". | PASS |
| Start a new routine straight away | Test: routineNew, "the saves, the question, the workout, then its page" | PASS |
| Empty new routine | Android pictures f420-01 (both phones); iPhone run 51643216867, pictures ios-f420-big and -small 01. Both buttons are grey. | PASS |
| A note fails, then the name saves | Test: routineNew, "note fails, name saves, page stays" and "Try again saves every failed change" | PASS |
| A typed note is kept by Save | Test: routineNew, the same title | PASS |
| Swipe back clears the new mark | Test: routineNew, "the mark survives a re-read and goes when forgotten"; routineNew, "still works: edit an existing routine: only Start routine" | PASS |
| a typed number on iPhone | iPhone: picture ios-r1132-02 (run 51547619355), the typed reps sit in the middle; ios-f420 05 for the treadmill box. Test: boxText. | PASS |
| Android does not change | Android pictures f420-05 and -07. Test: boxText, "Android does not change: 0". | PASS |
| a number above the top | Android pictures f420-05 to 07 (both phones); iPhone run 51643216867, pictures ios-f420-big and -small 05 to 07. 45 typed, 4 stays; both flows read "incline 4%" in History. | PASS |
| a second decimal point | Test: machineBoxTyping, "8.5." keeps 8.5 | PASS |
| a tick from the Incline box | Android pictures f420-05 to 07 (both phones); iPhone run 51643216867, pictures ios-f420-big and -small 05, 05b, 06. The pad is closed and the set is ticked with 4. | PASS |
| body fat of 150 | Test: phase3Progress, 3 cases: 150 is not saved, the words, both forms No picture. | PASS |
| still works: edit an existing routine | Android pictures f420-04 (both phones); iPhone run 51643216867, pictures ios-f420-big and -small 04. Only "Start routine". | PASS |
| still works: type, tick and select-all in a set box | Android: flow uat-rel-r709-machine (a tap selects the number, the next key replaces it, then the tick) and part u725 (drag) in both Android runs. Tests: selectAllOnTap, r725DragScroll. iPhone: typing and the tick in run 51643216867; the drag from a box has only the tests there. | PASS |
| still works: a treadmill set keeps speed, incline and level | Tests: cardioMachineReal, "saves and reads back the details" and the history file; cardioMachine, "reads as History shows it". On both phones History shows the incline (rel-709-b8, ios-f420 07); speed and level in History have the tests only. | PASS |
| still works: other measures have no top | Test: phase3Progress, "a waist of 150 is saved" | PASS |
