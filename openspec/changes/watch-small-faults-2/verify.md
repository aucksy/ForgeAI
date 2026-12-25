# Verify: watch-small-faults-2 (R-1179)

The table of the 18 scenarios comes when the green runs have ended.

## The red proof (task 1.2)
Commit ae3501e69 on check/watch-small-faults-red: only tests, no app code. Both runs are red ON PURPOSE, and only the planned tests are red.

| Run | Red | Green |
|---|---|---|
| wear-build **51689339467**, job `build` | Of 1,276 watch tests 22: `sendingSaysSaving` (T6) and `greyDoneIsAButtonThatIsOff` (T7) on 7 watches each, `allowAndNotNowStandApart` (T8) on 7 watches, `WatchWordPicksTest.theTipNamesTheCrown` (T5, the text of `DIAL_TIP`). Of 148 tests of forge-rest 1: `RestCardNoteTest` (T9) | All other watch tests |
| ci **51689343834**, job `watch-tests` | The same 22 and 1 | |
| ci 51689343834, jobs `mobile` and `mobile-zones` | 9 cases: `restDone.test.ts` 3 (Z1: the row keeps 22.5 kg; the two texts of the note), `watchLogging.test.ts` 6 (Z1 three times, Z3, Z4, Z5) | 698 of 700 test files, the typecheck, all other jobs |
