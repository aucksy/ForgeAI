# Code review: watch-small-faults-2
Fresh reviewer, 25 Dec 2026, `git diff 4d129e5ce 0faee715b`. Read only: no build and no test run, so "right" below means read and worked out, not run.

**The main question.** No path found where a weight that he chose on the watch becomes another number than the one he saw. The planned kilos are used only when the box of the plan and his number are the same (0.1 lb, 0.01 kg). A planned weight can still be saved rounded in two rare cases (finds 2 and 3); both gave the same number before this change.

## Finds
| # | Priority | Where | What goes wrong | Repair |
|---|---|---|---|---|
| 1 | P3 | `restDoneRun.ts:333` (`openOrNote`, nothing missing); words from design.md, point 6 | The app is open behind and just started, its targets are not back. The phone's card carried 82.5 x 8, the row now hints 75 x 8, he taps "Complete set". `decideRestDone` gives `open` with nothing missing, and the Done is already taken from the phone. The note says "Set 1 is not saved yet / Bench Press. Open MettleUp to save it." He opens the app and nothing is saved: he must tick the set. The old words ("Nothing was saved yet.") did not promise it. It does not touch a Done with the watch's own numbers: that one always has a missing number here | Only for this case: "Bench Press. Open MettleUp and tick it." Change `restDone.test.ts:502` and the table in design.md. The Kotlin note may keep its words: there the Done does wait for the app |
| 2 | P4 | `restDone.ts:321` and `:373`, a Done with `values` null on an empty row | The planned number is rounded when the card carried no hint. Example, app closed: set 1 has 22.5 kg typed and no reps (an open row), set 2 is empty. He logs set 1 as 49.6 lb x 8: 22.5 is saved. The phone copies 49.6 lb into set 2; its Done has no `values` and its row is empty, so `rowKg` is null and 22.498 is saved: two weights again. A weight typed in pounds does not show it (22.49818 is the same at three decimals); it needs kilos that came another way, for example typed before he changed the unit. A late Done (`:371`) with no hint does the same | Leave it and name it under "Known limits" (the line there says "the row as it is now", which is empty here), or hand `rowFill` to `decideQueuedTick` for `values` null: set 1 is ticked by then, so the hint is 22.5 |
| 3 | P4 | `restDone.ts:373`, a number typed on the phone after the card was sent | Plan 22.5 kg, the watch shows 49.6 lb, he types 25 kg on the phone and taps Done on the watch before the new card arrives: 22.498 is saved, not 22.5. The test for Z2 fixes this on purpose | None needed. If wanted: compare with the carried hint too, after the typed number |
| 4 | P4, older than this change, suspected | `restDone.ts:371` and `watchFill` | The hint of now still fills a weight that the watch did not send. Weighted pull-up, target 0 kg, last workout 10 kg: the box is empty, `values` is "0\|8\|\|", he logs 8 reps. When the app has just started, the hint of now is 10 kg, so 10 kg is saved. I did not prove that a target of 0 after 10 kg can happen | Use the carried hint in `watchFill` too when `req.values` is there, as the late path does. Own card |
| 5 | P4 | `openspec/changes/watch-no-set-number/specs/watch-workout/spec.md:55`, `openspec/changes/watch-weight-reps-always/specs/watch-workout/spec.md:80` | Both still say "Tap a number, then turn the crown". When they are archived, the specs hold two different tips | The new words in both, as was done for F14 and X7 |
| 6 | P4 | `LogScreens.kt:674`; design.md, point 2 | "The highest place of this line is 136" is not right. With "Set reps first" under it (a new member, one-line name) the tip's top is about 119 px. There the glass is about 407 px wide at the tops of the letters, so 392 still fits, with about 1.5 px to spare to the 2 dp edge rule. No picture has the tip and a missing number together | One more picture: `nextSet(e = empty, n = firstTime)` with `tip = true`, on the smallest watch; correct the sentence |
| 7 | P4 | Comments: `MainActivity.kt:164`, `WatchLog.kt:240`, `WatchScreens.kt:229`, `WatchLogRenderTest.kt:65` | They still quote "Tap a number, then turn the dial" | Name `WatchCopy.dialTip` instead |

## Numbers worked out
| Planned | Box in lb | Back, old | Saved now |
|---|---|---|---|
| 22.5 kg | 49.6 | 22.498 | 22.5 |
| 32.5 kg | 71.7 | 32.523 (false record) | 32.5 |
| 100 kg | 220.5 | 100.017 | 100 |
| 10 kg (belt) | 22 | 9.979 | 10 |
| 45.359 kg, box in kg | 45.36 | 45.36 | 45.359 |

A small sum over 2.6 million pairs (plan 0 to 300 kg, chosen 0 to 661 lb or 330 kg): his number is never replaced when it differs from the box, and a second pass (`tickFromWatch`, `keepFirst`, the queue) gives the same kilos again. The largest gap between the number he saw and the kilos saved is 0.023 kg, the rounding of the box itself.

## Read and found right
- **App open, behind, just started, late (3 hours):** `rowKg` takes the typed number first, then the hint that the card carried. Late and queued Dones use the carried hint for the save too.
- **App closed, numbers carried from the set above:** `OfflinePlan.find` puts the plan's own `values` in the queue, also when the changed card had none. Set 1 at 50 lb, set 2 planned 22.5: 50 lb is not 49.6, so 22.68 is saved. Set 1 at 49.6 with fewer reps: `carried` keeps the planned weight, so 22.5 is saved.
- **`carried` with the planned weight** runs only when the row's plan has the same box as the set above, so the kilos of the row are the right ones.
- **The watch makes no next set of its own.** The next numbers come from the phone's Kotlin part; the watch sends the row back as it got it, with two decimals at most.
- **Drop set, warm-up, superset, assisted, weighted, reps only, two Dones in a row, a corrected Done:** the same function, keyed by row; no other row's kilos can come in. A weight of 0 stays 0.
- **App ends before its save:** the queue keeps the exact kilos in `values`; the next start gives them again.
- **TypeScript:** `same ? kg : ...` narrows (a const condition on a parameter that is never assigned, TypeScript 6.0). No circular import: setEntry.ts and setTick.ts take only types from the store, and neither imports restDone.ts or liveCard.ts.
- **Kotlin:** imports, signatures and nullability read right. `width(IntrinsicSize.Max)` is safe: a `Line` without `minSize` is one plain text, no sub-composition; `fillMaxWidth` inside gives both pills the width of the wider one. The semantics block sets no click.
- **"Saving…"** takes the one line of the tip or of "Previous"; the number of lines and the gap do not change, so nothing moves.
- **The two note texts** agree for set, drop set, warm-up, a name with a comma, no label, blank, and a label with no set. The labels come from one function, `rowLabel`.
- **New tests:** each red case has the right cause on the old code (22.498, 32.523, `ramp` true, no "saving" line, no role, 8 px between the buttons, the old title). The cases for `rowKg`, `dialTip`, `waitingNote` and `noteParts` need the new code to exist.
- **Old words:** none left in the app code, the phone flows (`apps/mobile/qa`, `.maestro`) or `scripts/ci`. `watch_done.py` reads the new title; its helper gives the planned words.
- **Moves that the plan names:** Allow and what stands over it go up 11 px. No other move found.

## What was done with each find (planning chat, 25 Dec 2026)
| # | Answer |
|---|---|
| 1 | Repaired: the note of this case says "Bench Press. Open MettleUp and tick it." The test and design.md say so too. The Kotlin note keeps its words, because there the Done waits for the app |
| 2 | Left as it is, now named under "Known limits" in design.md with the example |
| 3 | Left as it is: the plan and its test want it so. The gap is 0.002 kg |
| 4 | Not in this change. It is older; it gets its own card after this one |
| 5 | Repaired: both older specs hold the new tip |
| 6 | Repaired: the sentence in design.md and the comment in the code are right now, and a new picture, L23-dial-tip-no-reps, shows the tip over "Set reps first" on each watch |
| 7 | Repaired in WatchLog.kt, WatchScreens.kt and WatchLogRenderTest.kt. MainActivity.kt is outside this plan and keeps its old comment |
