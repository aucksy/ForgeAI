# Code review: watch-small-faults-3 (R-1274)

Fresh reviewer, 25 Dec 2026. Commits 8cf0c640f, 95a2c767b, 019edf68f, 2f27c6d61, 613ff2947, 0c3071f46. Read only: nothing was compiled or run. Paths: WEAR and WEARTEST as in design.md. The column "Answer" is for the builder.

## Finds

| # | How bad | File:line | What happens to the member | Repair | How sure | Answer |
|---|---|---|---|---|---|---|
| 1 | blocks | WEAR/WatchScreens.kt:1289-1290 and 1313-1314, `PermissionScreen` | Nothing. But the unchanged test `allowAndNotNowStandApart` (WEARTEST/WatchScreensRenderTest.kt:594) turns red on all 7 watch sizes, so wear-build is red and its job `uat` does not start. Before, `clickable` stood before the inner padding and gave the node the bounds of the whole button. Now the tag is the only semantics of the inner box and stands after `padding(horizontal = 28)` / `padding(horizontal = 24)`, so its bounds are only the part inside the padding. The left edges differ by 4 px of the design (3.4 to 4.2 px on the screen, 1.5 allowed), and the check of the outline looks at a point inside the button | Put `.testTag("allow")` and `.testTag("notNow")` before `.padding(horizontal = ...)`. Do not change the old test. The design (2.3) has the same wrong order | I am sure from the code | Repaired, fccdc20fe |
| 2 | blocks | WEARTEST/WatchScreensRenderTest.kt:427, `offerWaitsWithNoJump`, the line `val texts = nodesOf(..., merged = false, ...)` | Nothing: the app is right, the test is wrong. `clearAndSetSemantics` clears only the merged tree. In the unmerged tree the text "Turn on rest alerts" under the hidden button is still there, so "a screen reader reads the button" fails on each size | `merged = true` in that line: that is the tree a screen reader gets | I am sure: the Compose reference says of the unmerged tree "nothing is actually cleared" | Repaired, fccdc20fe |
| 3 | should | WEAR/WatchLog.kt:419, `LogFlow.fromPhone` | A wrong weight can be saved. They turn the weight on the watch to 60 kg, then change kilos to pounds on the phone before Done. The phone sends 132.3 lb with the same hint, so it does not count as typed, and the turned number stays: the box says 60 lb, and Done saves 60 lb (27.2 kg). Before 019edf68f the box took 132.3. The number is on the screen, but nobody turned it to 60 lb. `heldNow` already looks at the unit, `fromPhone` does not | Keep the unit of the copy in `LogUi` (set in `own` and `notSaved`). When `e.unit` is another one, take the phone's two numbers and set `mineW = false`. One test in WatchR689Test: 60 kg turned, then 132.3 lb | I am sure from the code. Rare | Repaired, c0d826da4 |
| 4 | should | WEAR/WatchLog.kt:419, `fromPhone(..., typed: Typed = Typed())`; WEAR/MainActivity.kt:1032 | Nothing today. But if the fourth argument is lost in MainActivity, everything compiles and each test stays green, while a number typed on the phone never reaches a box that they turned (V19). The tests use their own copy of that line (`phoneSpoke`) | Take the default value away, and give `Typed()` in the old three-argument calls of WatchR689Test. Or one line in `watchContract.test.ts` that MainActivity.kt holds `LogMath.typedOnPhone(snap.row, it)` | I am sure from the code | Repaired, c0d826da4 |
| 5 | small | WEAR/WatchAsks.kt, `offerReady`; WEAR/MainActivity.kt:1319 | Steps are the only thing that is off, and the watch gives no word whether it can count (Health Services has an error): the place of the button stays empty for the whole opening, so the page stands about 35 px too high, with no button | After `stepsWaited` with `stepsCan == null`, give no offer (null) for steps | I am sure from the code. Rare | Left, reason below |
| 6 | small | WEAR/WatchLog.kt, `typedOnPhone`, the open row | The phone app is open and its hint has a weight but no reps. The row is then open with a weight, and that weight counts as typed: a later hint of the phone replaces the weight that they turned | Leave it, or let the phone send `values` for an open row too | I guess: I did not find a hint like this in the app | Left, reason below |

### Answers of the builder (25 Dec 2026)
Nothing was compiled or run; the next cloud run proves it.
1. **Repaired in fccdc20fe.** "allow" and "notNow" stand before the inner padding, so each tag has the bounds of the whole drawn button. "offer" of the calm page had the same order and is repaired too. Design 2.1 and 2.3 say it now. "openOnPhone" and "gotIt" have the older order; this change does not touch those buttons, and they stay.
2. **Repaired in fccdc20fe.** The test reads the merged tree, and proves first that it reads the words of the page. The other new tests were read for the same mistake: each one that reads the unmerged tree looks for tags, places or words that are drawn. None of them says that something is hidden from a screen reader.
3. **Repaired in c0d826da4.** The copy knows its unit. In another unit the phone's weight stands in the box and does not count as turned; the turned reps stay. A second place had the same fault: when the unit changed during the effort question and the phone did not answer, "Not saved" gave 62.5 kg back as 62.5 lb. SetSender.kt keeps the entry of Done in that case. A set that waits or is on its way was right before: it goes with its own unit. Help and added weight follow the same rule; when the phone's row has no weight, the box is empty (known limit, design 3).
4. **Repaired in c0d826da4.** `typed` has no default value. MainActivity.kt, SetSenderTest.kt and FirstSetPathTest.kt had the fourth argument already; the calls in WatchR689Test.kt name it now.
5. **Left.** The repair is short but not safe: the button's place would go 3 seconds after each opening, and the texts would move while the member reads them. V6 forbids that. Today the page stands still, about 35 px higher, and nothing on it is wrong. It stands in design 3 as a known limit.
6. **Left: it cannot come from the open phone app.** `fillForSet` (activeWorkoutStore.ts) gives no hint at all when it has no reps ("if (reps == null) return null"), so its hint never has a weight alone. A weight in an open row without reps was then typed on the phone, and `typedOnPhone` is right to say so.

## A. Will it compile?
I found no compile error, in the app or in the tests, also not in the red commit alone. I read it.
- `onSkipHeartRate = if (openedOffer != null) ::skipOffer else { { answered(KEY_ASKED_HR) } }`: the outer braces are the block of `else`, the inner ones the lambda. Right.
- New parameters of `WatchScreen`, `NothingOpenScreen` and `PermissionScreen` stand at the end and have a default, so RestTapTest.kt and WatchLogRenderTest.kt compile unchanged.
- `SavedChip` has two callers, both changed. `fingerArea`: `Constraints.offset` and `layout` have their imports. `fitsOneLine` is called only in composables. `EmptyLine` / `KindLine` stand in an `if` / `else` as statements.
- The imports of the five changed test files hold every new name.
- `when` over `Offer` is complete or has an `else` in each place.
- The text tests over MainActivity.kt (`askFaults`, `againFaults`, `screenFaults`, `heartFaults`, `resumeFaults`, `boxFaults`, StepsPrivateTest, SelfDimTest, RestTickTest, watchBridge.test.ts) stay green: I compared each text that they look for.

## B. The three questions of task 6.3
1. **Can an offered page or button stand over a set, log one, or save an answer that was not given? No.** `openedOffer` and `offer` are null in the same drawing in which the workout opens (`calm`). Touches are dropped for 500 ms when the button goes, when a question comes or goes, and when a workout opens. The watch's box does not open over a workout (`mayOpenBox`), and an empty answer of a closed box returns before `offerAnswered`. The 30 days are saved only after "Not now" or a "no". Known limit, in the design: Android refuses without a box and needs more than a second for it.
2. **Can a weight that the watch showed be lost or changed? Yes, in one case: number 3.** Else no: the empty box stays empty (open, closed, late), "Not saved" gives the number and its mark back, and a set that was kept on the watch's disk keeps `wMine` / `rMine`.
3. **Can a typed number be taken for one that the phone made, or the other way round?** Typed taken for made: only when it is the grey hint's own number, as the design says (also a typed 0 kg where there is no hint). Made taken for typed: only number 6. Rounding is right: at most 0.005 kg and 0.05 lb, under the limits of 0.006 and 0.06.

## C. Are the tests real?
Red before the repair, for the reason of "Red first": yes for T5, T6, T7, T8, T9, T10, T11 (4 cases) and T15 (2 cases). T12 is green before and after, as the plan says. After the repair they are green, except the two of numbers 1 and 2.
- T6: today both areas grow to 48 dp and lie about 16 dp over each other, so the red is real.
- T7: I measured with the app's font files. The name with 62 letters needs 236.6 and 243.8 of 248 px at size 16 (bold): whole, with 4 px to spare. The name with wide letters needs 306.8: it is cut, as allowed.

These would stay green with their repair taken out:
- the fourth argument in MainActivity (number 4);
- all of the new code in MainActivity.kt: the dropped touches, `skipOffer`, `offerAnswered`, the way to the settings. Only K-offer and K-offer-tap on the cloud watch see it, so an INFO there is no proof;
- `PhoneApp.connected`: the test proves the rule, not that `checkPhone` uses it.

## D. The 29 scenarios
None is without code, and none has code that does something else. V15 and "still works" have old code on purpose. V18 has the hole of number 3. V6 has the hole of number 5.

## E. Faults next to it
- **A crash:** none found.
- **A page with no way out:** none. "Not now" is on each opened page, and a watch with no settings page closes it.
- **A set lost or doubled:** none found.
- **Old state after a restart, a new workout with an old turned number:** a set has a key of its own (`uuid`), `own` starts each new set with `mineW = mineR = false`, and `fromPhone` looks only at the same key.
- **Two watches:** each has its own turned number and its own 30 days. The first Done moves the row on for both.
- **The phone app closed:** an open row with all its numbers counts as made by the phone. Right.
- **A dim screen:** the button and the questions take no tap.

## Not checked
- Nothing was compiled, and no picture was seen: places and heights on the glass are the plan's sums.
- `scripts/ci/watch_feel.sh`: I read K-offer and K-offer-tap and saw no fault; `bash -n` is quiet. I did not follow the older helpers that it calls.
- The new case of restDone.test.ts runs two times in one test with the same set key. I did not prove that nothing of the first round stays for the second.

## Picture review (25 Dec 2026, a fresh reader, pictures of wear-build 51744329593)
| # | Find | Answer |
|---|---|---|
| 1 | Under the long name of a NEW exercise the chip says "Next set", so it reads as one more set of it | Right. Repaired: the chip says "Saved · New exercise" there (V11, `savedWithNoRest`) |
| 2 | "New on your watch" says "tap Done" and the page has a tick | A made-up text of the test. The real lines come from the phone with each release; the lines of this release do not say "tap Done" (read 25 Dec) |
| 3 | A very long name in capitals is still cut | As planned: whole up to about 60 letters (V8), the longest name in the library has 38 (catalogData.ts, 401 names) |
| 4 | The second line of a long name stands close to the round buttons | As planned, it touches nothing on 396, 466 and 480 px; the 6 lines of this page stay (owner) |
| 5 | "Warm-up" and the chip stand close | Seen before in R-1177, for 2 seconds; more space would move the name and the boxes |
| 6 | "Open settings" on the rest alerts page does not say what to turn on | The watch opens the alert settings of MettleUp itself (`ACTION_APP_NOTIFICATION_SETTINGS`), not the whole settings list. Which switches stand there on each watch is not looked at |
| 7 | "Get alerts on time" does not say which alerts | Kept: the page after the tap says it ("Alerts on time ... so the buzz is not late"). If the longer words fit in the button is not measured |
| 8 | "2 of 3" in one picture and "3 of 3" in another | Both right: the count goes over the questions that are still open |
| 9, 10 | Taste: small space at the top, a gap over the chip | The gap is the line where "New exercise" comes back, so nothing jumps |
