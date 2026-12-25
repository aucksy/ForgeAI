# Code review: watch-no-set-number (24 Dec 2026, fresh reader, read only)

Read: commits 58af5c1ef, 63884a0d3, 07ecac6e8. Nothing was compiled or run; every answer comes from reading the code.
WEAR and WEARTEST as in design.md.

**Result:** 1 P1 (a rare false set), 0 P2, 5 P3. Would compile: yes, as far as reading can show.

## Finds

| # | P | File, line | What goes wrong | Smallest repair |
|---|---|---|---|---|
| 1 | P1, rare | WEAR/MainActivity.kt 551-552, with 698 | A set with no rest gets no answer in 10 seconds: "Not saved", and the set's key is kept (`timeUp`, `keepKey = true`). The member taps OK. `dismiss` sets the phase to IDLE and leaves `sentKey`. Then the phone answers late and names the next set. `waiting` is only SENDING or NOT_SAVED, so `confirmed` does not run: no "Saved", and Done does not sleep. With two equal sets nothing on the page changes. The member thinks that the set is still not logged, taps Done, and logs the next set, which was not lifted. Before this change "Set 3 of 4" became "Set 4 of 4" there. | In the effect at 551: `val waiting = logUi.phase == LogPhase.SENDING \|\| logUi.phase == LogPhase.NOT_SAVED \|\| (logUi.phase == LogPhase.IDLE && logUi.sentKey.isNotEmpty())`. In IDLE a key is left only after this OK: `confirmed`, `closed` and `notSaved` without `keepKey` all clear it. Then "Saved" shows and Done sleeps 1 second. The plan says that MainActivity is not touched, so tasks.md needs a line for it. `SetSenderTest.phoneSpoke` holds a copy of this condition and must change too; `aLateAnswerShowsTheNextSetsNumbers` with `okFirst = true` already walks this path and can then expect "Saved". |
| 2 | P3 | WEAR/MainActivity.kt 564-568, LogScreens.kt 631 | "Saved" goes by a `delay` of 2.05 seconds. On the set page no wake lock is held (the one of the rest is only for a rest). If the watch's own always-on screen comes within these 2 seconds and the processor sleeps, the dim page can keep "Saved" until the next redraw, up to about 1 minute. It is true, but it hides "Previous workout ..." longer than the plan says. | Accept and write it in the plan, or do not draw "Saved" when `ambient` (then L71 dim and N8 change too). |
| 3 | P3, older rule, now visible | WEAR/SetSender.kt 205-216; WatchLog.kt `confirmed` | "Saved" means "the phone names another set", not "the phone wrote it". Two ways to a wrong "Saved": the member deletes that set on the phone while it is on its way; or the phone named another set during the effort question, `confirmed` runs before `transmit`, and the message then fails (`!ok` does nothing, because the phase is IDLE). With no rest nothing showed before; now the set page says "Saved". | None in this change. Write it under "Open from build". |
| 4 | P3 | proposal.md 47 | The risk line covers the first 2 seconds. A member who looks at the watch 3 seconds after Done, with no rest and two equal sets, sees the same page as before Done and cannot tell if it was taken. | No code. Say this in "What you lose", so that the owner's yes covers it. |
| 5 | P3 | tasks.md 1.3 | The list of green tests in the red run is not complete. Also green: `effortTitleKeepsClearOfTheButtons` (L68-effort-title), and `theTopRowKeepsItsSize` on 4 of the 7 sizes, where it returns at once. | Add both, so that nobody reads them as a fault of the run. |
| 6 | P3 | WEARTEST/WatchLogRenderTest.kt `savedWithNoRest` | No case has "Saved" together with the tip (LogScreens.kt 660, the tip gives its line) or with an empty box ("Set reps first" under "Saved"). Both can happen: a first set after a set with no rest. | Two more cases: `tip = true` with "Set 1 of 3", and `empty` with `openRow`. The next round is enough. |

## 1. Can a second tap on Done log a false set more easily than before?
In one rare state yes (find 1); else no, except for what the plan already accepts (find 4).
- **On its way:** Done is grey (`DoneButton(... canLog(...) && !sending`, LogScreens.kt) and `doneTapped` returns in SENDING and EFFORT (SetSender.kt 143).
- **First second after "Saved":** `if (u.savedAt > 0L && t - u.savedAt in 0L until LogMath.DONE_WAKE_MS) return` (SetSender.kt 146). Unchanged, and tested by `aSecondTapOnDoneNeverLogsTheNextSet`.
- **Rest "Off", a drop set next, a warm-up with rest off:** all three come back to `NextSetScreen` through the same path, and "Saved" shows 2 seconds. From second 1 to 2 a tap logs the next set, as before.
- **Phone away:** "Not saved" fills the screen; with "not sent" the key is cleared, so no late answer comes.
- **Late answer while "Not saved" is on the screen:** `waiting` is true, "Saved" shows, Done sleeps. Good.
- **Late answer after OK:** find 1.

## 2. Does any rule now read the drawn words?
No. Each rule still gets the phone's label:
- First set and tip: `showsTip(dialTip, card.setLabel, ...)` -> `firstSet`.
- "New exercise": `firstSet(snap.next.set)` and `setName(snap.next.set) == ui.exercise.first`.
- Which set was added: `named` keeps `setName(snap.next.set)`.
- "All sets done": `card.setLabel.isEmpty() && status == ALL_SETS_DONE`, and `restLine` gives "End rest" only when `setLabel` is empty.
- `card()` still puts `next.set.trim()` in `setLabel`. `kindOfSet` reads the label and its result is only drawn.
- The label never holds the exercise name (`setPosition`, liveCard.ts), so a name with "drop" in it cannot make a drop set.

## 3. Can "Saved" be wrong, stay too long, or hide a needed line?
- **Not saved:** `sent` sets `savedAt = 0`, and `notSaved` and `dismiss` do not set it, so not after "Not saved". The two rare ways are in find 3.
- **Too long:** bright no. On the system's dim screen it can (find 2).
- **Hides a line:** for 2 seconds it stands over "Set reps first", "Turn the crown" and "Log this set on your phone". Done is grey or asleep for the first two needs, and the line comes back. "Not saved" is a page of its own and is never hidden.

## 4. Does any place still say a set number (today's phone app)?
No.
- Set page, "Rest over", dim: `KindLine` draws only "New exercise", "Warm-up", "Drop set". No `Line(card.setLabel` is left in LogScreens.kt.
- Rest page: `restLine` / `restNext`, no count. The screen reader gets the same line through `restLineSpoken`.
- Alerts: both cards use `RestText.nextLine` (RestAlerts.kt 217 and 300). `rowLabel` (restDone.ts) sends only the three forms that the pattern removes. The chip says "Rest 1:23".
- The only `Line(card.setLabel` left is in `BetweenRestsScreen` (WatchScreens.kt 766). With `logFlow` it shows only when there is no entry, and today's phone sends an entry with each named set (`watchEntry`, liveCard.ts), so there the label is empty.

## 5. Would it compile, and are the tests red and green as planned?
**Compile: yes, by reading.**
- Imports: all used names are there (`wrapContentHeight`, `heightIn`, `clearAndSetSemantics`, `dp`, `RoundedCornerShape`); `assertFalse` is new in the render test and used; nothing in WatchR674Test lost its last use.
- Types: `Line(...)` gets `modifier` as the sixth value in `EmptyLine`; `KindLine` gets 8 values in both calls; `RestOverScreen` gets `ui` before `status` in its one call. `need` is a local `val`, so the null check holds. `px.dp`, `Px.labelScale` and `LogInk` are used as before.
- Order: `kind`, `isNew`, `saved`, `lh`, `tipHere`, `need`, `hint`, `sub` stand before `rows` and before the column.
- `showsWarmChip` has no caller left, in the app or in tests. `DROP_SET` and `NEXT_SET` are new names in `WatchCopy` (the other `NEXT_SET` are in `LogScreen` and `RestTimerSizes`). In the pattern of `RestText`, the `$` before the closing quote is plain text in Kotlin.

**Commit 1 (red run):** it uses only functions that exist there. The tests of 1.1 are red. Render pages with a named set are red by `noSetNumber` or by the orange line; the green ones are those of the plan and those of find 5.

**Commit 2 (green run):** I expect green.
- `theBoxesKeepTheirPlace`: 78.4 + 107 + 6 + 43 = 234.4. With rounding on the sizes that I worked out (384, 396, 408 and 450 px) it is 233.9 to 234.6; the limit is 2.5. A name on two lines fits the 107, also with the font's own height (about 60 + 12 + 27).
- `savedWithNoRest`: "Saved" and the previous line both have the height of one line of 20 px, and the chip's own box is 0 high, so nothing moves. The word (20 px, about 27.3 high) fits the chip of 28. The tightest is 198 dp: 24 px in 24 px.
- At `now - 2_000` `showSaved` is false, because the end is not included.
- `newExerciseDropSet`: `firstSet` is true for "Set 1 of 2 · drop", so both words are drawn.
- `savedNeverShowsAfterNotSaved` is green on the old code too: it guards the rule, it does not prove the change. The plan does not call it red, so this is right.

## 6. Is another old test going to be red?
None found.
- WEARTEST: the old words are left only in `WatchLayoutTest` 503 and 521 (`nextSetLine`, old pages, unchanged code), `WatchScreensRenderTest` (old pages) and tests on `c.setLabel`, which still holds the label. `NextSetTextTest` tests code that did not change.
- apps/mobile/test: no test holds the old watch words. `memberWords`, `watchContract` and `r910Words` read Kotlin files, but not a line that changed (`RestAlerts.kt` and the contract files are untouched; the new words are plain).
- scripts/ci: `test_watch_vital.py` holds "Next: set 3 of 4" as a sample of a screen and only reads the numbers under it: green. `d_is` knows the rest page by "Next: " and "Next set"; the set page and "Rest over" have neither.

## Answers (Watch chat, 24 Dec 2026)
| Find | Answer |
|---|---|
| 1 | Repaired as proposed: `LogFlow.awaits` is true on the way, on "Not saved", and after OK while the key is kept. The app and `SetSenderTest.phoneSpoke` both call it, so there is no copy any more. The test path with OK first now expects "Saved" and a Done that sleeps; it is red on the old condition. Two negative tests: a refused set never says "Saved", and a late answer does not close the next effort question |
| 2 | Accepted: the word is true and goes at the next minute. Written under "Open from build" |
| 3 | Older rule, not changed here. Written under "Open from build" |
| 4 | Written in "What you lose" of the proposal |
| 5 | Both added to task 1.3 |
| 6 | Two new cases: "empty-boxes" in `savedWithNoRest`, and `savedThenTheTip` |

No cloud run yet: the answers are proven by the run of task 3.3.
