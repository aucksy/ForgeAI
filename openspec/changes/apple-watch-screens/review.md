# Review: apple-watch-screens

Reviewer: goldfish-critic, 24 Dec 2026, extra high effort. 20 finds: 8 blockers, 11 fixes, 1 note. The answers stand in the last section.

I found 20 problems. Eight are blockers: four can stop or spoil tonight's pictures, and four can save a wrong set in part B. I read the plan and the code but ran nothing and changed nothing.

**File names used below**
- PLAN = `D:/Apps/ForgeAI/wt-watch-plan/openspec/changes/apple-watch-screens`
- LINK = `D:/Apps/ForgeAI/wt-watch-foundation/apps/mobile/modules/forge-rest/ios/Link/Sources/WatchLink`
- FOUND = `D:/Apps/ForgeAI/wt-watch-foundation/openspec/changes/apple-watch-foundation`
- WEAR = `D:/Apps/ForgeAI/wt-watch-rest-screen/apps/mobile/android/wear/src/main/java/com/forgeai/wear`
- PHONE = `D:/Apps/ForgeAI/wt-watch-rest-screen/apps/mobile/src/tracker`

## Problems

| # | Grade | Where | What goes wrong | Smallest change |
|---|---|---|---|---|
| 1 | BLOCKER, part A, proven from the plan | design 9; tasks A.3, A.6 | **The rest pictures go missing.** Design 9 says each page takes a fixed `now`. `RestFace` in A.3 has no `now`, and A.6 freezes only the dim sample. The bright page uses `TimelineView(.periodic(from: .now, by: 1))`, so the digits change between two pictures. After 6 tries the picture is dropped. W13 to W20 are at risk, and W13 and W14 are his only question. | A.3: "`RestFace` has `now`." A.6: "The page draws only from `face.now`. The timeline sits outside the page, and the samples use none." |
| 2 | BLOCKER, part A, suspected | tasks A.10 (`needs: kit`) | **No Mac starts if any link test is red.** Job `kit` runs the whole `swift test`. FOUND tasks 2.1 to 2.6 and 5.1 say "not run yet", and the code review was "read, not run". A fault in the link tests, which have nothing to do with the screens, stops all pictures. | A.10: "`kit` must pass `swift build`. `swift test` runs after it with `continue-on-error`." Or name a green `kit` run id first. |
| 3 | BLOCKER, part A suspected, B.14 proven | tasks A.1, A.3, B.5b, B.14 | **The Mac build can fail while Linux is green.** The picture project takes only 3 LINK files. `LogRules` copies rules that need a row, and the natural Swift type is `LinkRow` in `LinkTypes.swift`, which is not in the list. `kit` compiles the whole package, so it cannot see this. In part B `takeAbove(row, logged)` needs that type for certain. | A.1 and B.14: add `LinkTypes.swift` (Foundation only, needs no other file). A.3: write the exact signatures. |
| 4 | BLOCKER, part A. Missing rule proven; overflow suspected | design 3, 4 | **The rest page does not fit by the plan's own numbers.** No text has a line height; Android gives one for nearly every line. With the font's own line box (about 1.37 × size, from memory), W13 on 40 mm is 6 points too high, and W20 with both numbers is 15 too high on 46 mm. The give-way list cannot save W20. Sums are below. | Design 3: "Line box = 1.0 × size for the countdown and the large numbers, 1.2 × size for all other text. The frame in `Fact` is this box." |
| 5 | BLOCKER, part B, proven | design 4; task B.6 | **A set he did not do is saved.** Track RPE on, a superset or the set before a drop set (rest 0). Done at 0 s. He double-taps Skip at 2 s. The first tap opens the next set at once; the second lands on its Done, because Skip lies inside the area of Done. "A second Done within 1 second" counts from the first Done, so it does not help. OK on a notice page also lies about where Done is. Android sleeps until "Saved" plus 1 second (WEAR `SetSender.kt:43-45`). | B.6: "Done does nothing in the first second after the set page appears or its row changes." Add tests for Skip, an effort number and OK. |
| 6 | BLOCKER, part B, proven | design 5, points 6 and 7 | **His number is thrown back.** Phone away, set 1 logged with 60 × 8. Set 2 is empty and takes 60 × 8. He turns it to 62.5. The phone comes back and sends 60 × 8 for set 2. The remembered phone value was "empty", so rule 6 sees a phone change and puts 60 back. He taps Done and 60 is saved (rule in WEAR `WatchLog.kt:390-402`). | Point 7: "The taken numbers also count as the numbers the phone sent." Test exactly this sequence. |
| 7 | BLOCKER, part B, proven | tasks A.3; spec "a set with no numbers" | **A hold with no time can be "logged".** FOUND task 4.4 sends such a row to the Apple Watch with a key, so the copied `canLog` gives true. Done is orange, but the phone has nothing to save and answers `kept`. The watch then says "This set was removed on your phone", which is false. The phone card for `kept` sets is not built. Android shows a grey Done and "Log this set on your phone" (WEAR `WatchLog.kt:198-201`). | A.3: "A row with no box and `open` true: Done is grey, and the third line says 'Log this set on your phone'." Add a picture, a scenario and a test. |
| 8 | BLOCKER, part B, proven from the signature, short window | task B.6 `done(now:)` | **Done can hit another row than the one on screen.** He ticks set 2 on the phone. The message changes the engine on a background thread while the page still shows set 2. He taps Done, and `done(now:)` can only read the newest row: set 3 is saved with the numbers of set 2. `ShownSet` was made to stop this (LINK `LinkEngine.swift:37-43`, `:105`). | B.6: "`done(shown:w:r:now:)`: the page gives back the row and numbers that it drew." Test: a message arrives between drawing and tap. |
| 9 | FIX, proven | design 7, "Rest" | **The rest comes back, or disappears.** (a) The phone starts its rest at the Done time, so both rests have the same `startedAt`, and the plan has no rule for a tie. Phone away, he taps the orange line: the stored phone rest still runs, so the rest page can return. (b) During the effort question, any phone message newer than Done with no rest ends the watch's own rest. | "Same start: the phone's end counts, unless he tapped a rest button after that message." And: "A message with no rest ends the watch's rest only when that set has left the outbox." |
| 10 | FIX, proven | design 7, row 6 | **The orange line opens the wrong page.** It sets the end to now. Row 6 then says "the rest ended less than 5 seconds ago", so he gets 5 seconds of "Rest over". The spec promises the boxes at once. On Android only the alarm gives "Rest over". | Row 6: "The rest ran to its end by itself less than 5 seconds ago." |
| 11 | FIX, proven | tasks B.5, B.11 | **+15s is lost when it arrives with its set.** He taps +15s right after Done, or with the phone away. Set and ask come in one message. The ask is handled first, finds no rest, and `PhoneEngine` never gives it again. The phone rings 15 seconds early. | B.11: "Handle the ask after the sets of the same message are settled. An id counts as used only when it changed a rest or its rest is over." |
| 12 | FIX, proven | design 5, point 7; B.5b | **The words for an empty set are wrong or cannot be made.** On Wear OS `setWordsForm` fills the "Next: set 2 of 3, 60 kg × 8" line, not the third line. In the third line it would read like a previous workout. `from` holds only a key, so the watch cannot write "each", "+20 kg" or "assistance" (PHONE `services/livePlan.ts:32-36`). The rule "only when the units are the same" is missing too. | "`from` = `{setKey, w, bare}` as in `livePlan.ts`. The words go into the goal (orange line, Rest over). The third line stays empty. Nothing is taken when the units differ." |
| 13 | FIX, proven by absence | design 7, 11 | **App killed during a rest, phone away: the rest is gone.** The watch's own rest lives only in memory. Android writes it to disk (WEAR `WatchState.kt:437-449`). | "The own rest and the newest ask go into `rest.json` through `LinkStorage`." Add a test with a new start. |
| 14 | FIX, floor missing proven, crash suspected | design 6, 7 | **-15s near the end has no rule.** Android never goes below 1 second from now and moves the start too (WEAR `WatchState.kt:456-464`). Without it, two taps on a short rest put the end before the start. `Text(timerInterval: start...end)` crashes on such a range. | "The new end is at least now + 1 second; start = the smaller of start and end." |
| 15 | FIX, proven | design 6; spec "Rest over on the dim screen" | **Two rules exclude each other.** The dim page draws only on the full minute. A rest that ends at 10:41:10 stays until 10:42, and its 5 seconds of "Rest over" are over by then. | "Dim: a timeline with the full minutes, the end of the rest, and 5 seconds after it." |
| 16 | FIX, proven | tasks B.1, B.7, B.14 | **Part B has no working test run.** `apple-watch.yml:10` starts only for `main` and `try/apple-watch-link`, not for `try/apple-watch-screens-live`. B.7 changes `App.swift`, but FOUND task 3.4 names the files `MettleUpWatchApp.swift` and `WatchSession.swift`. A second start file does not build, and a second session can take the messages of the first. | B.1: add the branch to `apple-watch.yml`. B.7: name the two real files and change them. |
| 17 | FIX, suspected | design 9, 10; task A.9 | **Time runs out on the wrong pictures.** - He is shown the 46 mm sheet and W13/W14 in 3 sizes, but the order is 40, 46, 49. - Each start may take 8 minutes, so three slow ones leave about 5 minutes for pictures. - "After 34 minutes" does not say from when. From the script's start it passes the 40-minute limit. - A watch that needs an iPhone costs a whole round. | "Order 46, 40, 49; W13 and W14 first on each. The 34 minutes count from the job's start. Start the first simulator before the build. No READY line on the first size: pair an iPhone in the same run. Create a simulator that is not there." |
| 18 | FIX, suspected | design 9 checks; A.11; spec "he picks the look" | **The report can never reach 0 finds.** On W21 the whole page is orange, so "bright pixels" is not only the clock. READY is written at layout, so two equal black start pictures can pass as stable. The spec shows him the pictures only when there are no finds. | "W21 is left out of the clock check. A picture is kept only when two are equal and `ink` passes. He sees the pictures when every find is repaired or explained." |
| 19 | FIX, proven unless marked | design 1, 4, 6 | **Android behaviour changed without saying so.** - The reps box has the orange outline before any tap (WEAR `WatchLog.kt:176`, `LogScreens.kt:626`); the plan speaks only of a "picked" box. - No effort question after a warm-up (`WatchLog.kt:430`); the Swift engine checks only `askEffort` (suspected fault). - "Not saved" goes when he logs the set on the phone (`WatchLog.kt:537`); W22 waits for OK. - The dim page keeps the outline of a tapped box. - The digits change in step with the rest; `.periodic(from: .now)` is not in step. - "Get MettleUp on your phone" has no Apple page. | Add one line each to the table in section 1: "same as Android" or "different, because ...". |
| 20 | NOTE, proven | design 4, 7, 8 | **Decisions left to the builder.** - How `WatchPages` learns that the phone is near. - When "saved less than 4 seconds ago" starts; `ended` has no time. - The gaps on the effort page. - "Most 5 lines" against about 6 lines on the lock page. - The answer "Add the weight on your phone." (FOUND design, line 108) has no page. - Ten waiting sets of a deleted workout give ten OK pages. - No picture of a long name with "New exercise" and the warm-up pill on 40 mm. | One sentence for each in design.md, and one more picture. |

## Layout sums

All values are points under the clock band. "Font line box" uses about 1.37 × size. "Proposed" is the repair in row 4.

| Page | Room | Needs, font line box | Needs, proposed |
|---|---|---|---|
| Set, two-line name, 46 mm | 204 | 206 (2 over; about 4 with the warm-up pill) | 196 |
| Set, two-line name, 40 mm | 169 | 162 | 154 |
| Set, two-line name, "New exercise" and pill in two rows, 40 mm | 169 | about 181 (12 over) | about 170 (1 over) |
| Rest W13, 46 mm | 204 | 200 | fits |
| Rest W13, 40 mm | 169 | 175 (6 over) | 145 |
| Rest W20, both numbers shown, 46 mm | 204 | 219 (15 over) | 182 |
| Rest W20, both numbers shown, 40 mm | 169 | 176 (7 over) | fits |

The give-way list makes the countdown 42 on all sizes. The owner summary would then have to say about 2 tenths larger, not 3.

## Checked and found right

**The link and lost sets**
- A set is on the disk before Done returns, and a second Done on the same row gives back the same set.
- Closing the effort question when the wrist goes down fits the engine; the set is safe either way.
- Writing the notice before the set leaves the outbox is the right order, and a repeated answer makes no second notice while the set is gone.
- An older phone ignores `restAsk`, and an older watch ignores `from`.
- "Workout deleted on the phone" ends in a notice with the numbers.
- With MettleUp Plus missing, the link names no row.

**Words and numbers**
- The words of W22, W26 to W28 and W30 match the Android code, and the lock text matches the phone's.
- The crown steps, limits and the 700 ms rule match.
- There are 35 pictures, 105 in 3 sizes, 106 with X01.
- The countdown is 22% of the screen width against 17% on Android.

**The picture project, from knowledge, not run**
- The relative paths in `project.yml` lead to the right folders.
- The Info.plist keys, the `simctl` options, the crown call, `isLuminanceReduced`, `Text(timerInterval:)` with `pauseTime`, loading a font by its file, and the symbols all exist for watchOS 11.
- The three simulator names and their point sizes are right.

**The owner's words**
- I found no contradiction. The plan says openly that Apple's clock cannot get larger and offers option B.
- No Skip on the rest screen, heart rate left and steps right, and the clear space under the clock are all kept.

## Not checked

- The XcodeGen version and its checksum, Apple's own pages, and the real height of the clock band.
- Whether `kit` has run since the task file was written.
- The phone's Apple Watch TypeScript: I did not find it in the folders I looked in.
- `openspec/specs` and the full watch rows of `features.json`: I only searched `features.json`, and its long lines were cut off.

## Answers

Written on 24 Dec 2026 by the planning helper. All 20 finds are right and all are repaired. "Design 7" = design.md, section 7.

| # | What was changed | Where |
|---|---|---|
| 1 | `RestFace` has `now` and `frozen`. Each page draws only from its face; the timelines stand around the page in part B. The samples have a fixed `now` | Design 7 "Who draws when", design 9; tasks A.3, A.6, A.8, B.7, B.10 |
| 2 | The Mac waits only for a green `swift build`. `swift test` runs after it, stops nothing, and its result stands in the job summary | Design 9; task A.10 |
| 3 | `LinkTypes.swift` is the 4th LINK file of the picture project. The exact Swift signatures stand in the tasks | Design 9; tasks A.1, A.2, A.3, B.6, B.14 |
| 4 | Fixed line boxes, 1.0 and 1.2 × size. New sums for all pages in 3 sizes, made with our own font file. Boxes 50, Done 44, bottom margin 8, gaps 4. The countdown stays 46, so "about 3 tenths larger" stays true. New order for giving way; W20 fits everywhere | Design 3 (sums), design 4; task A.4 |
| 5 | Done does nothing in the first second after the set page appeared or its set changed. Three tests: Skip, an effort number, OK | Design 7 "Done"; task B.6; scenario "a late second tap" |
| 6 | The taken numbers also count as the numbers that the phone sent. The exact order is a test | Design 5 point 7; tasks B.3, B.6; scenario "his number stays when the phone comes back" |
| 7 | The same as Android: grey Done and "Log this set on your phone". New picture W32 | Design 1, 4, 7; tasks A.3, B.2; scenario "a hold with no time" |
| 8 | `done(shown:w:r:now:)`: the page gives back the row, the unit and the numbers that it drew | Design 7 "Done"; task B.6; scenario "Done saves the set that he saw" |
| 9 | Same start = the same rest, the phone's end counts; his button counts more until the phone has heard it; a message with no rest ends the rest only when the set has left the outbox. Found in the dry read and added: an older rest never comes back, and a workout that he finishes on the phone ends the rest | Design 7 "The rest" 1 to 3; task B.6; scenarios "the rest does not come back", "a message on its way does not end the rest" |
| 10 | "Rest over" only when the rest ran to its end by itself. After the orange line the boxes open at once | Design 7 row 6 and "The rest" 4; task B.6; scenario "the orange line ends the rest" |
| 11 | The phone looks at the button after the sets of the same message; it waits when that rest has not started; the id counts as used only by the table. Found in the dry read and added: the watch sends a button until the phone has heard it, else the orange line would never reach the phone | Design 7, table "On the phone"; tasks B.5, B.11; scenario "a rest button that arrives with its set" |
| 12 | `from` = `{ setKey, w, bare }` as `PlanFrom` of the phone. The words stand in the orange line and on "Rest over"; the third line stays empty; nothing is taken when the units differ | Design 5 point 7; task B.5b; scenario "an empty set takes the numbers of the set above" |
| 13 | The own rest and the newest button go into `rest.json` | Design 7 "The rest" 5, design 11; task B.6; scenario "the watch app ends during a rest" |
| 14 | -15s: at least now + 1 second; the start is never after the end; the dim countdown is drawn only with start before end | Design 6, design 7; task B.6; scenario "-15s near the end" |
| 15 | The dim screen draws at the full minutes, at the end of the rest and 5 seconds after it | Design 6; tasks B.6, B.7, B.10; scenario "Rest over on the dim screen" |
| 16 | The branch goes into `apple-watch.yml`. The two real files are named and changed: one start file, one session | Tasks B.1, B.7; impact map |
| 17 | Order 46, 40, 49, with W13 and W14 first; 34 minutes from the start of the job; the first simulator boots beside the build; an iPhone is paired in the same run; a missing simulator is made; 6 minutes at most for one boot | Design 10; tasks A.9, A.10; scenario "the time gets short" |
| 18 | W21 is left out of the clock check; a picture is kept only when two are equal and "ink" passes; he sees the pictures when each find is repaired or explained | Design 9; tasks A.9, A.11, B.14; scenarios "no wrong picture", "he picks the look" |
| 19 | Second table in design 1: ten things that stay the same as Android. Three things differ with a reason: no page "Get MettleUp", "Not saved" stays when the workout closed first, and when Done sleeps. No effort question after a warm-up is built into the engine | Design 1, 4, 6, 7, 8; tasks B.4, B.6, B.10; scenarios "no effort question after a warm-up", "he logs the set on the phone after all" |
| 20 | Each one has its sentence: the phone is near = `isReachable`; "saved" counts from the first message with a new `ended.id`; the gaps of the effort page; the locked page has most 2 lines for each sentence (6 lines on 40 mm, it fits); "Add the weight on your phone." has a page; more waiting sets of one workout share one page; new picture W33 | Design 4, 7, 8, 9; tasks A.2, B.4, B.14; scenarios "three sets of one deleted workout", "the phone needs the weight" |

**Taken in another way than the critic wrote it**
- Find 4: also the numbers of the boxes, Done and the margins went down a little, because W33 on 40 mm would else be 4 points too high.
- Find 9: "unless he tapped a rest button after that message" has a time limit of 3 seconds and a rule for old messages, because a message that was on its way at the tap would else bring the old end back.
- Find 19: "Not saved" goes by itself only while the workout is open. When it closes first, the page stays, because the set would be lost without a word.
