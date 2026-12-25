# Code review: apple-watch-phone-silent (R-1273)

Fresh reviewer, 25 Dec 2026. Diff `6ec960556..f440246a7`. Everything is marked [READ]: found by reading the code. Nothing was run: no Swift was compiled, and no find needed a Python test.

LINK = apps/mobile/modules/forge-rest/ios/Link/Sources/WatchLink, LINKTEST = the tests beside it, WATCH = apps/mobile/targets/watch.

**Result: no blocker. 3 "should", 4 "small". No way was found in which a set is lost or saved two times.**

## Finds

| # | Weight | Where | What goes wrong, and when | Repair | Answer (25 Dec 2026) |
|---|---|---|---|---|---|
| 1 | should [READ] | LINK/WatchPages.swift:467-472, with 591-596 | **The words start on the dim page.** State: phone in reach and silent, set 1 has no rest and waits for 70 s, so the set page shows and the words were never there. Action: Done on set 2 (it has a rest and asks for the effort), then the arm goes down in the 4 seconds of the question. `leaveScreen` calls `closeEffort` BEFORE `silent.slept()`; `newestLeft` asks `isSilent`, the arm still counts as up, `isSaying` becomes true. Result: the dim rest says "Open MettleUp on phone". When the phone answers now, the dim page can stay wrong until the next raise. That breaks "The words SHALL NOT start while the arm is down". To log and lower the arm at once is the normal movement | In `leaveScreen`: `silent.slept()` and `toSpeak = nil` first, then `closeEffort`. Words that stood there before still stay. New test: `noRest` first row, 70 s, second row with rest 120 and `askEffort`, Done, `leaveScreen`: status "" and the previous numbers; `woke`, 5 s: the words. Design.md section 2 point 4 names the wrong order and must change too | Repaired in ae3190533: `slept` comes first in `leaveScreen`; design.md section 2 point 4 says so. `testTheArmGoesDownInTheEffortQuestionOfASilentPhone` |
| 2 | should [READ] | LINK/WatchPages.swift:511-514, LINK/RowsAhead.swift:12-14 | **A turned number is lost when another row stands in front for a moment.** State: phone out of reach, the next row is a hold with no time (only the phone can log it), so the watch passes over it and shows set B with 8 reps. Action: turn B to 10; the phone comes in reach (also a short on and off of the reach) and the hold is in front; `edit` belongs to B, so it becomes nil. Then the phone is away again, or the hold is ticked on the phone. Result: B shows 8 again, and Done saves 8. The same when set 1 is unticked on the phone, or a set is put before B, while B holds a turned number. The spec says that the number stays "until that set is done". The page does show the 8, so the saved number is the one on the page | Let `edit` go only when its row is no longer in the rows of the message, is logged, or its unit or workout changed; not when another row is in front. `numbersNow`, `own` and `tap` already compare the set. A turn on the other row then replaces it: one kept copy is enough. New test: hold + B, away, turn, near, away: 10 | Repaired in ae3190533, one step further than proposed: each set keeps its own copy (`edits`), because with one copy a turn on the row in front would still lose the number of B. It goes only with Done, another unit or another workout; a typed number wins, also while another row is in front. `testATurnedNumberStaysWhenAnotherRowStandsInFront`, `testATurnedNumberNeverGoesToAnotherSet`, and two guards |
| 3 | should, test [READ] | LINK/WatchPages.swift:607-608; LINKTEST/WatchPagesTests.swift:1766 and 1777 | **A weight typed on the phone can stop to win, and every test stays green.** `opened` hands `typedW` on. The two page tests with `typed` hold "wr" on ANOTHER set, and "r" on this one. `LogRulesTests` make their own `SetPlace` with a helper, not with `opened`. Planted fault: leave `typedW: row.typedW` out. Then a member turns 62.5 kg on the watch, types 70 kg on the phone for the same set, the watch keeps 62.5 and Done saves 62.5 | In `testTheTypedNumberOfThePhoneShows` the same again with `typed` "w": weight turned to 62.5, reps to 10, message 70 kg × 6 "w": the page and Done say 70 × 10. Also in `LogRulesTests`: weight turned, the SAME weight comes with `typed` "w": the phone's weight (today only the reps have this case) | Tests in ae3190533: `testTheTypedNumberOfThePhoneShows` (70 kg typed on the phone wins over 62.5) and `testANumberTypedOnThePhoneWins` (the same weight typed again) |
| 4 | small [READ] | apps/mobile/src/tracker/services/appleWatch/appleWatchLink.ts:259-263, 72-73, 488 | **"Open MettleUp on your phone" while it is open.** State: the workout was finished on the phone, sets of the watch arrive late, and the member is correcting an old workout on the phone: `ready()` is false, so no answer comes until the correction is closed. After 1 minute the watch asks to open an app that is open. The same for a set in `stuck` (a tick that did nothing): it gets no answer until the app starts again. The set is safe in both cases, and a new workout takes the page away, so it is no dead end | No code now. A line in the table of hard cases of design.md, and point 1 of `real-watch.md` watches for it | Left as it is: it is rare, no set is lost, and the tap does no harm. A line in the hard cases of design.md section 2 |
| 5 | small [READ] | WATCH/Screens/RestPage.swift:197 | **No sign of the finger with a black, white or grey gym.** The orange line turns white under a finger. For such a gym it is white already, so a tap on "Next: 62.5 kg × 8" shows nothing until the page changes | Pressed = `paint.grey` when `gym?.bright` is white. No tap is lost, so it may wait | Repaired in ae3190533: with a gym the pressed line has 60 % opacity; with no gym it is as before. No test and no picture shows a finger |
| 6 | small [READ] | LINK/SilentPhone.swift:14, WATCH/WatchModel.swift:209-219, 69-72 | **The first start with the arm down.** `isAsleep` starts as false. When `WatchPages` is made only after the arm went down (files still locked after a restart, then a message or the change of reach calls `ready()`), `left()` had no pages to tell. The words may start on the dim page and the tip may count, until the next raise | `WatchModel` keeps "the arm is down" itself and tells a new `WatchPages` in `ready()` | Repaired in ae3190533: `WatchModel` keeps `isArmDown` and gives it to new pages. `testPagesThatAreMadeWithTheArmDown`; `test_new_pages_know_that_the_arm_is_down` reads the Swift file |
| 7 | small, test [READ] | WATCH/Screens/SetPage.swift:211-218 | **No test holds "the tip with the arm down".** `WatchPages` still gives `tip: true` for a dim page; only `shownFace` takes it away. The only picture with a tip is W42, bright. Planted fault: remove `shown.tip = false`: all tests and pictures stay green, and the dim page says "Tap a box, turn the crown" where nothing can be tapped | A dim picture of W42, or give `tip` only when `!isAsleep` in `addTip`, which a Linux test can hold | Repaired in ae3190533: `addTip` gives no tip with the arm down. `testNoTipWithTheArmDown`. No new picture |

## Answers

### 1. Can a set be lost, saved two times, or saved with a wrong number?
No loss and no double set was found.
- **Done:** `Outbox.freeze` writes the file first and throws when it cannot; then "Not saved" shows and `edit` stays. The same row again gives back the set that waits, with its first numbers.
- **Phone near:** a set leaves the outbox only with a final answer, after the notices are written.
- **Phone silent:** the new sending at 45 s is `engine.connected()`: the same set with the same id and a new counter. `Inbox.store` keeps the first copy, `findHandled` gives the first answer again. One sending for each newest set, none out of reach or with the arm down.
- **Phone back after a long time:** the same road; only the minute of the words begins anew for sets that were done away.
- **App ended in between:** state first, then notices, then outbox. A set may be answered again, never zero times. `tip.json` cannot stop the app: broken contents are set aside, and it is read in the same folder as `rest.json`.
- **kg and lb:** the unit is part of `isSameSet`, `Done` takes unit, row and numbers of the page that was drawn, and `takeAbove` refuses another unit. A turn is dropped at a change of unit, as the plan says.
- **`typed`:** the rule is right for hint, target, typed, typed the same as the hint, typed again after a turn, emptied, and only one box. It fails only through find 2. The mark comes from the member's boxes: a tick writes hints with `autoFilled` and an untick takes them away again. The rows of "Add warm-up sets" count as typed; no hint changes those, so no harm.

### 2. Stuck, or something false?
- No dead end. Pages 7b and 9b have no button, and they go with an answer, a new set or a new workout.
- "Saved" and "Saved · Next set" come only from an answer `saved` of the newest set with no rest. "Saved on your watch" comes only after the file is written.
- **Silent:** right but for finds 1 and 6. **Late answers:** gone at the message, `heard` draws at once. **Old phone app:** the set has the answer `update`, its own page. **Ended or deleted on the phone:** the notices, and "Open MettleUp" only without an answer. False words are possible in find 4.

### 3. WHEN/THEN
Broken in the code: "with the arm down" (find 1; in a rare start also find 6), "A number that they turned stays" (find 2). All others hold by reading.

With no automatic test of the behaviour:
| Scenario | What holds it today |
|---|---|
| A number typed on the phone after the turn, for the weight | nothing on the page level (find 3) |
| The tip with the arm down: "the previous numbers show" | nothing (find 7); the counting has a test |
| Saved · Next set: a set with no rest, a long name | pictures W37 and W78 only; the choice of the words is in `SetPage` |
| A gym with a colour: "no orange is left on any page" | pictures of the set, rest, "Rest over" and question; the message, news and effort pages only by a text check; dim only the rest |
| The screen reader really says the words | a text check of `drew(at:)`; only a real watch shows it |
| The phone goes out of reach after the words, then a new Done | the two halves have a test, not the two together |

### 4. Swift 6, watchOS 11
Nothing found that the compiler must refuse. Checked: `import Accessibility` with `AccessibilityNotification.Announcement(AttributedString)` (watchOS 10 and later), `EnvironmentKey` with a Sendable value, order of arguments of `SetPlace`, `SetEdit`, `SetFace` and `LinkRow`, `didSet` on `phoneNear` and access to `silent`, the main actor in `LinkTestCommands`, the inits of `GymColour`, optional `Pill.none` in the tests, names that exist two times in the link folder and the watch target. The new files reach the watch target (whole folder is copied), the iPhone pod (`Link/Sources/**`) and the picture app (`project.yml`). This is reading only; the first run of `kit` and `watch` is the proof.

### 5. The gym's colour
Text can be read in every case. Black words on `bright` have the same contrast as `bright` on black, so 4.5 or more, and `dim` is lifted to 4.5 too. The picked box is at most `#292929` under white text. Very light colours stay as they are with black words on them. A wrong text or no gym gives orange. Only find 5 remains.

### 6. TypeScript
Nothing breaks. An older watch app ignores the field. An older phone app sends none: a turned number then stays also against a typed one, as the plan says. A `typed` of a wrong kind gives nil and the row stays. The native iPhone part reads the state into `LinkRow` and writes it again, and `typed` is in its `CodingKeys`; an older native part drops it, which is the case "older phone app". A number typed the same as its hint changes only `typed`, and that is enough for a new message.

### 7. Planted faults that stay green
1. `typedW` left out in `opened` (find 3). The one that matters most: a wrong weight is saved.
2. `place.typedW && !was.typedW` removed for the weight (find 3).
3. `closeEffort` before `slept` in `leaveScreen`: it is in the code now, and no test has the effort question, a silent phone and the arm down together (find 1).
4. `edit` dropped when another row is in front: it is in the code now, no test (find 2).
5. `shown.tip = false` removed for the dim page (find 7).
6. `place.typedW = false` or `typedR = false` removed in `opensWith`: Done would wait one second when a number is only marked. No number is wrong.
7. `greyRange` anywhere from about 27 to 70 in the place of 40: the table has no colour in between. Suggest two lines in the table: `#708090` (32 apart: white) and `#6B7F9A` (47 apart: stays a blue).

## Not checked
- Nothing was compiled or run; no Linux, Mac, pair or picture run was read.
- How `isReachable` behaves when a real watch sleeps, and when Apple delivers a message to a sleeping app (`real-watch.md`).
- `scripts/ci/test_apple_watch_pair.py` and `test_watch_pictures.py` were read only for two text checks and not run; the changes in `apple_watch_pair.py` and `watch_pictures.py` were read in the diff, without finds.
- The sums of the widths in design.md section 3, and the table of colours, were not computed again.
- `docs/ios/PARITY.yaml`, `docs/system-map/features.json`, `docs/changes/R-1273.json`, `real-watch.md`, and the changes in `LinkTypesTests.swift`, `WatchWordsTests.swift` and `try-apple-watch-screens.yml` were not read.
- The Wear OS twin (`BrandColour.kt`, `WatchLog.kt`) was not compared line by line.

## Answer to the planted faults (part 7)
Faults 1 to 4 could save a wrong number or say wrong words: each has a test in ae3190533 that is red with the fault. Fault 5 can do no harm now, because the pages give no tip with the arm down (tested). Faults 6 and 7 make no number wrong and no false "Saved": no test was added. All of this is by reading; the next run of the job `kit` is the proof.
