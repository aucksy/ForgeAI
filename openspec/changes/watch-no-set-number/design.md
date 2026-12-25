# Design: watch-no-set-number
Card R-1177, tracker row F604. Short names: WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = the same path under `src/test`. The code was read in `wt-watch-kept` on 24 Dec 2026, and again at 6540717f2 (13:15). Search by name, not by line. All sizes are design px: the screen is 456 wide, and `Px` scales everything by width / 456. So one set of numbers holds for each round watch.

## 1. The rule
The phone keeps sending its label ("Set 3 of 4", "Set 4 of 4 · drop", "Warm-up 1 of 2"). The watch keeps it in `SetCard.setLabel` for its rules, and the logging pages never draw it: they draw only the kind of set. (The old pages of section 5 still draw it.)

Unchanged, because they read the label: `LogMath.firstSet`, `setName`, `showsTip`, `LogFlow.named`, `newExercise`, `WatchCopy.parseSet`, `SetCard`, `RingMath.segments`, `WatchState.setKey`, and the check `card.setLabel.isEmpty()` for "no set is named".

## 2. WEAR/WatchLayout.kt, `object WatchCopy`
**New**, after `WARM_UP_CHIP`:
```kotlin
  /** R-1177 (F604): a drop set, on the set page and on "Rest over". */
  const val DROP_SET = "Drop set"
  /** R-1177: the orange line of the rest screen when the next set is known but has no numbers. */
  const val NEXT_SET = "Next set"
```
**New**, after `parseSet`:
```kotlin
  /**
   * R-1177 (F604, owner, 24 Dec 2026: "remove the phrase set x of x"): the kind of the set, "Warm-up" or "Drop set"; ""
   * for a normal set. Never which set it is: the phone shows that. [label] is the phone's ("Set 4 of 4 · drop"). PURE.
   */
  fun kindOfSet(label: String, warm: Boolean): String = when {
    warm || LogMath.warmLabelPill(label) -> WARM_UP_CHIP
    label.contains("drop", ignoreCase = true) -> DROP_SET
    else -> ""
  }
```
**Changed:**
- `restNext`: the `return when { ... }` becomes
```kotlin
    val kind = kindOfSet(c.setLabel, warm).lowercase()
    return if (kind.isEmpty()) "Next: $goal" else "Next: $kind, $goal"
```
- `restLine`: its last `return` becomes
```kotlin
    val kind = kindOfSet(card.setLabel, warm).lowercase()
    return restNext(card, warm) ?: when {
      kind.isNotEmpty() -> "Next: $kind"
      card.setLabel.isNotEmpty() -> NEXT_SET
      else -> END_REST
    }
```
`statusLine`, `nextSetHeader`, `nextSetLine`, `isLongName`, `setNumber`, `setOf` and `SET_OF` stay: the pages for older phone apps use them (section 5).
The comments over `restNext`, `restLine` and `NEW_EXERCISE` get the new words.

| Label from the phone | Numbers | The line |
|---|---|---|
| Set 3 of 4, Set 4 of 4 | 62.5 kg × 8 | Next: 62.5 kg × 8 |
| Set 4 of 4 · drop | 40 kg × 10 | Next: drop set, 40 kg × 10 |
| Warm-up 1 of 2 | 20 kg × 10 | Next: warm-up, 20 kg × 10 |
| Set 1 of 3 | none | Next set |
| Set 2 of 2 · drop | none | Next: drop set |
| Warm-up 1 of 2 | none | Next: warm-up |
| none | none | End rest |

Bright, the screen adds " ›" as today. The size (24), the place and the tap area of the line do not change.

## 3. The set page (WEAR/LogScreens.kt, `NextSetScreen`)
**Numbers.** The words stand in a box from 78.4 to 185.4 (107 high). The number boxes stand at 191.4 to 277.4, and Done at 304. All three stay.

**The last line** of the group is one line 25 high that is always there. It holds, in this order: "Saved" for 2 seconds; "Set reps first" and the like; "Turn the crown"; the tip; "Previous workout ..."; or an empty space of the same height. So the name does not move when this line changes. It moves by 10.5 only when the tip had its own line over "Set reps first" and that line goes (no kind line).

| What stands in the box | Lines, from the top | Space between lines | Free space over and under |
|---|---|---|---|
| Normal set, also with no previous | Name 22, the last line 20 | 12 (today 4) | 22.9 each |
| Normal set, name on two lines | The same | 12 | 10.8 each |
| Warm-up, drop set or new exercise | Name, the kind line 20, the last line 20 | 4, as today | 12.4 each |
| The same, name on two lines | The same | 4 | 0.3 each |
| The tip and "Set reps first" together, no kind line | Name, the tip, the last line | 4 | 12.4 each, or 0.3 with a name on two lines |

No text size changes. The group stands in the middle of its box; today it stands at the bottom. The name of a normal set stays at its height (101, today 103). "Previous workout ..." moves up by 23, away from the boxes.

**Corrected in the build (24 Dec 2026):** a line really takes the font's own height, about 27.3 in place of 25. So the free spaces in this table are a little smaller, and the last line is held by a line with no words (`EmptyLine`), not by a box of 25: "Saved", the words and the empty line are exactly as high. See "Open from build" in tasks.md.

**The limit.** A kind line, the tip and "Set reps first" together are 111.2 high with a name on one line: the boxes go down by 4.2. With a name on two lines it is 135.4: they go down by 28.4. Both happen today too, on each first set; now only with a kind line.

**The kind line** (`KindLine`, also on "Rest over"):
| State | What stands there |
|---|---|
| Normal set | Nothing. The line is gone, not empty |
| Warm-up | "Warm-up" in the pill of today, bold white |
| Drop set | "Drop set", bold white, no pill |
| New exercise | "New exercise", bold orange, no dot after it |
| New exercise and warm-up | "New exercise", 8 space, the pill "Warm-up" |
| New exercise and drop set | "New exercise · Drop set", the dot grey, 6 space on both sides |
| Dim | The same words; "New exercise" grey as today |

**"Saved" with no rest.** With rest "Off", and before a drop set, no rest page comes after Done, and two equal sets look the same. So "Saved" stands in the last line while `LogFlow.showSaved(ui, now)` is true: 2 seconds (`SAVED_MS`). `MainActivity` draws again 2.05 seconds after "Saved" (its effect on `ui.savedAt`), so it goes by itself. No code there changes.
- It is the chip of the rest page, 28 high here (34 there), so it keeps 2.5 clear of the pill over it. It stands in the box of 25 and may stand out by 1.5 on both sides. So no height changes: the name, the kind line, the boxes and Done stay.
- It wins over all other words of that line. With the tip alone it takes the tip's line for 2 seconds.
- **Done sleeps for 1 second after "Saved"** (`DONE_WAKE_MS`), and also from the tap until the phone's answer. This stays: "Saved" is on the screen all that time and 1 second more. A tap in the second second logs the next set, as today.
- After "Not saved", `savedAt` is 0 (`LogFlow.sent` clears it), so "Saved" cannot show. Only when the phone answers late that it has the set, "Saved" shows: then it is true, as today.

**Code.** In `LogLayout`, after `tight`:
```kotlin
  /** R-1177: the space between the lines over the boxes: 12 px for the name and one more line, as before with more ([rows] = lines under the name). */
  fun nextSetGap(k: Float, rows: Int): Float = if (rows <= 1) 12f else if (tight(k)) 2f else 4f

  /** R-1177: the "Saved" chip: on the rest screen, and over the boxes when no rest comes. */
  const val SAVED_H = 34f
  const val SAVED_H_SET = 28f
```
Two private composables, before `NextSetScreen`. The chip is the `Row` of `RestScreen`, moved; `RestScreen` calls `SavedChip(px, ink, k, LogLayout.SAVED_H)` in its `Centered`:
```kotlin
/** "Saved": the phone has the set. */
@Composable
private fun SavedChip(px: Px, ink: LogInk, k: Float, height: Float, tag: String = "") {
  Row(
    Modifier
      .height(px.dp(height))
      .clip(RoundedCornerShape(px.dp(18f)))
      .background(ink.surf)
      .border(px.dp(1.5f), ink.line, RoundedCornerShape(px.dp(18f)))
      .padding(start = px.dp(12f), end = px.dp(16f))
      .testTag("saved"),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    StrokeIcon(px.dp(20f), "savedIcon", "savedCheck", ink.acc) { strokeIcon(listOf(IconPath(CHECK, ink.acc)), 3f, StrokeCap.Round, StrokeJoin.Round) }
    Spacer(Modifier.width(px.dp(6f)))
    Line(WatchCopy.SAVED, px, LogLayout.grown(20f, 18f, k), FontWeight.Bold, ink.ink, tag = tag)
  }
}

/** R-1177 (F604): only what is special about this set ([kind] = [WatchCopy.kindOfSet]). Which set it is stands on the phone. */
@Composable
private fun KindLine(px: Px, isNew: Boolean, kind: String, size: Float, lineHeight: Float, newInk: Color, kindInk: Color, edgeInk: Color) {
  if (!isNew && kind.isEmpty()) return
  Row(verticalAlignment = Alignment.CenterVertically) {
    if (isNew) Line(WatchCopy.NEW_EXERCISE, px, size, FontWeight.Bold, newInk, lineHeight = lineHeight, tag = "newExercise")
    if (kind == WatchCopy.WARM_UP_CHIP) {
      if (isNew) Spacer(Modifier.width(px.dp(8f)))
      val chip = RoundedCornerShape(px.dp(14f * px.labelScale))
      Box(Modifier.border(px.dp(1.5f), edgeInk, chip).padding(horizontal = px.dp(10f)).testTag("warmUp"), contentAlignment = Alignment.Center) {
        Line(kind, px, size, FontWeight.Bold, kindInk, lineHeight = lineHeight, tag = "setKind")
      }
    } else if (kind.isNotEmpty()) {
      if (isNew) {
        Spacer(Modifier.width(px.dp(6f)))
        Line("·", px, size, FontWeight.SemiBold, edgeInk, lineHeight = lineHeight)
        Spacer(Modifier.width(px.dp(6f)))
      }
      Line(kind, px, size, FontWeight.Bold, kindInk, lineHeight = lineHeight, tag = "setKind")
    }
  }
}
```
In `NextSetScreen`, before `Column(Modifier.fillMaxWidth().padding(top = px.dp(top)) ...`, stand these values. `tipHere`, `need`, `hint` and `sub` move up from inside the column with no change in their text:
```kotlin
    val kind = WatchCopy.kindOfSet(card.setLabel, e.warm)
    val isNew = LogFlow.newExercise(ui, snap)
    val saved = LogFlow.showSaved(ui, now)
    val lh = if (tight) 1.1f else 1.25f
    // tipHere, need, hint, sub: moved here
    val rows = 1 + listOf(kind.isNotEmpty() || isNew, tipHere && sub.isNotEmpty()).count { it }
```
The inner column gets `verticalArrangement = Arrangement.spacedBy(px.dp(LogLayout.nextSetGap(k, rows)), Alignment.CenterVertically)`. After the name, all of its old content (the `Row` with "New exercise", chip and set label; the tip; the `sub` line) becomes:
```kotlin
      KindLine(px, isNew, kind, small, lh, if (ambient) ink.grey else ink.acc, ink.ink, ink.grey)
      if (tipHere && !(saved && sub.isEmpty())) {
        Line(WatchCopy.DIAL_TIP, px, small, FontWeight.SemiBold, ink.ink, lineHeight = lh, maxWidth = 360f, tag = "dialTip", minSize = 14f)
      }
      if (saved) {
        // The chip stands out of its line a little, so nothing moves when it comes and goes: its own box is 0 high.
        Box(contentAlignment = Alignment.Center) {
          EmptyLine(px, small, lh)
          Box(Modifier.height(0.dp).wrapContentHeight(unbounded = true)) {
            SavedChip(px, ink, k, LogLayout.SAVED_H_SET, tag = "savedLine")
          }
        }
      } else if (sub.isNotEmpty()) {
        val loud = hint || need != null
        Line(sub, px, small, if (loud) FontWeight.Bold else FontWeight.Medium, if (loud) ink.acc else ink.grey, lineHeight = lh, tabular = true, maxWidth = 360f, tag = if (need != null) "missing" else "previous")
      } else if (!tipHere) {
        // The empty last line: the name stays where it is when words come.
        EmptyLine(px, small, lh)
      }
```
The comments of today over the tip and over `need` move with their values. The small chip for a very old phone app (14 px) goes: the pill does the same work. `LogMath.showsWarmChip` has no caller then: delete it, with its 3 lines in `WatchR674Test.theWarmUpIsWrittenOut`. `warmLabelPill` stays.

## 4. The rest screen and "Rest over" (WEAR/LogScreens.kt)
- `RestScreen`: only its "Saved" chip moves into `SavedChip` (section 3), with the same look. It gets the new line from `restLine`. The previous line, the vitals and the tap area stay.
- `RestOverScreen` gets one more parameter, `ui: LogUi` (after `now`); `LogScreens` passes it. `Line(card.setLabel, ... tag = "setLabel")` becomes
```kotlin
      KindLine(px, LogFlow.newExercise(ui, snap), WatchCopy.kindOfSet(card.setLabel, snap.entry?.warm == true), small, 1.25f, text, text, text)
```
"Rest over" (52) stays the largest, then the next numbers (48, or 36 when they are longer than 10 letters). When the next set starts another exercise, "New exercise" stands where the set line stood, by the rule of section 3, so the page still says that something changes. All of it is black on orange; dim, `#BDBDBD`. The block stands in the middle as today, so it closes up by itself when there is no such line. A first-time normal set with no numbers shows only "Rest over" for its 5 seconds, then its boxes.

## 5. Not built: the pages for old phone apps
`RestTimerScreen`, `RestIsOverScreen` and `BetweenRestsScreen` (WEAR/WatchScreens.kt) show a set only with a phone app from before watch logging (3 Nov 2026). Today's phone app always sends `logFlow = true` (`WearWire.kt`), and `LogFlow.screen` then picks the pages of sections 3 and 4. Real members came on 23 Dec 2026 with newer apps. So these pages keep "Set 2 of 4", and `WatchScreens.kt` and `WatchScreensRenderTest.kt` do not change. With today's phone app the "between" page shows only "All sets done. Tap Finish on your phone." or "Add an exercise on your phone.", with no set number.

## 6. The alert, dim screens, screen reader, old and new apps
- **Alert.** `RestText.nextLine` (WEAR/RestText.kt) feeds the watch's countdown card and its "Rest over" card. Its last `return` becomes `return if (n.startsWith("All sets done")) n else "Next: ${withoutNumber(n)}"`, with
```kotlin
  private val NUMBER = Regex(", (?:set|(warm-up|drop set)) [0-9]+$")

  /** R-1177 (F604): "Bench Press, set 3" -> "Bench Press"; "Squat, warm-up 1" -> "Squat, warm-up". Only at the end. PURE. */
  fun withoutNumber(next: String): String =
    NUMBER.replace(next) { m -> m.groupValues[1].let { if (it.isEmpty()) "" else ", $it" } }
```
  The phone always sends "Bench Press, set 3", "Bench Press, warm-up 1" or "Bench Press, drop set 1" (`nextUpLabel`, `rowLabel`), or "All sets done". "Rest", "Resting", "Time for your next set", "Complete set", "+15 s" and "Skip" stay.
- **Dim screens** use the same functions, so the same words, without " ›" and without "End rest", as today.
- **Screen reader.** It reads the drawn words, so the number is gone there too. The tap area over the bottom line says that line itself (`WatchCopy.restLineSpoken`, R-1173): "Next: 62.5 kg × 8. End the rest and open the next set". Its code does not change, because it takes the line of `restLine`. "End the rest and open the next set", "Done", "8 reps" and the heart rate stay. "Saved" is read as on the rest page.
- **Watch face and tiles.** There is no tile and no complication. The chip says "Rest 1:23".

| Phone app | Watch app | What shows |
|---|---|---|
| New or today's | New | No set number |
| New or today's | Older | "Set 2 of 4", as today: the phone sends the same |
| From before 3 Nov 2026 | New | The old pages, with "Set 2 of 4", as today (section 5) |

## 7. Sizes of watches
The picture tests draw each page on 7 round watches, bright and dim: 192, 198, 204, 212, 226, 228 and 233 dp. 192 is the smallest Pixel Watch (41 mm); 204 and 228 are the Pixel Watch 3 and 4 (41 and 45 mm). The owner's Pixel Watch is one of 192, 204 or 228. No text gets wider and no place moves nearer to the edge than a page of today, so nothing needs its own size.

## 8. Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| The label from the phone | The phone's live card and notification | still works: the phone's card | `liveCard.test.ts`, `notifAudit.test.ts`, `r638DropSet.test.ts`, unchanged |
| `SetCard`, `firstSet`, `setName` | The tip, "New exercise", which set was added | still works: the tip ("New exercise"; which set was added) | `WatchLogTest`, unchanged; L23, L26, L27, and L10 for "New exercise" |
| `restLine` | The tap that ends the rest; the 3 seconds of waiting | still works: a tap on the bottom line (the tap that ends the rest; the 3 seconds of waiting) | `RestTapTest`; K-end-rest in `watch_feel.sh` |
| The words over the boxes | "Set reps first", "Turn the crown", "Log this set on your phone" | still works: what a grey Done says ("Set reps first"; "Turn the crown"; "Log this set on your phone") | L43 to L45, L03, L04, unchanged words |
| "Saved" over the boxes | The chip of the rest page; the 1 second in which Done sleeps | still works: "Saved" on the rest page | L08, L58; `SetSenderTest` (the late second tap), unchanged |
| The words over the boxes | A long name | still works: a long name | L05, L22 |
| `statusLine` | "All sets done", "Add an exercise" | still works: no set is left ("All sets done"; "Add an exercise") | x7, x10, x11, x13, L61, unchanged |
| `RestOverScreen` | "Rest over" and its 5 seconds | still works: "Rest over" | L09, L72; R-end in the watch run |
| `RestText.nextLine` | The countdown card and the "Rest over" card, their buttons and buzz | still works: the alert (the countdown card; the "Rest over" card; their buttons and buzz) | `RestTextTest`, `WatchLinkTest` |
| The words "Next: set" | `watch_feel.sh` uses them to know the dim rest screen | still works: the cloud checks | K- checks (`watch-feel.yml`), D- and R- checks (`wear-build.yml`) |
| Pictures of the watch | Play Store, website | N10 the pictures (Play Store; website) | Task 4.1, read by eye |

**Source of truth:** the phone. The watch redraws when the phone's item comes. This change adds no message and no stored value.

## Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Member, new watch app | No set number | The same as today |
| Member, older watch app | "Set 2 of 4" | The same as today |
| Member, phone app from before 3 Nov 2026 | The old pages, as today | The same as today |
| iPhone member, gym, HQ | Nothing new | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How fast |
|---|---|---|---|
| Member taps Done on the watch | Their phone | The set ticked, its card with "Set 3 of 4" | 2 seconds |
| Member logs a set on the phone | Their watch | The next numbers | 2 seconds |

## 9. Tests and pictures, file by file
No picture is kept in git: each wear-build run draws new ones as the file `watch-screens`. So no golden picture changes; the names below show the new look.

| File | What changes |
|---|---|
| WEARTEST/WatchLayoutTest.kt | `theOrangeLineNamesTheNextSetWithItsNumbers`, `theOrangeLineNamesTheNextSetWithoutNumbers`; new `theKindOfASet`, `theSpaceOverTheBoxes` |
| WEARTEST/WatchR674Test.kt | `restOverNamesTheSetTheRestLineNamed`, `theWarmUpIsWrittenOut` |
| WEARTEST/WatchWordPicksTest.kt | `theRestScreenSaysWhichSetIsNext`, `theSetScreenKeepsItsSetCount` |
| WEARTEST/FirstSetPathTest.kt | The two `restLine()` lines. The `assertShows` lines read what the phone sent: unchanged |
| WEARTEST/RestTapTest.kt | The spoken line of the tap area, 4 expectations |
| WEARTEST/RestTextTest.kt | `nextLine` |
| WEARTEST/WatchLogTest.kt | New `savedNeverShowsAfterNotSaved` |
| WEARTEST/WatchLogRenderTest.kt | L10, L22, L47, L48, L49, L60, `nextLine` for L50 to L66; a check in `shot` and in `seen`; new L68 to L72 |
| scripts/ci/watch_feel.sh | `d_is`, K-new-exercise, the alert text |
| scripts/ci/watch_dim_uat.sh, watch_dim_aod_off_uat.sh, watch_keep_screen_uat.sh, watch_video.sh | The alert text, as the phone sends it. No check in them compares it: they look only for the number of the card |

**Unchanged on purpose:** `NextSetTextTest` (its code is used by no screen), `OutlineTextRenderTest` ("Set 2" is only a sample of thick letters), `WatchScreensRenderTest` (the old pages, section 5), `SelfDimTest`, `SetSenderTest`, `test_watch_vital.py` (a recording of a real screen), the app tests, and `run-device-qa.sh` with `watch_lock_items.py` (they read the phone's log line "watch next: ... | Set 2 of 2", which is what the phone sends).

## 10. Store, website, help and What's new
| Place | Shows the set number? | What happens |
|---|---|---|
| Play Store watch pictures 1 (rest) and 4 (long name), in `branding/mettleup/store/wear` | Yes | New picture |
| Pictures 2 (rest is over) and 3 (between sets) | Yes, and they show pages that only an old phone app opens | New pictures of today's "Rest over" and set page |
| Website: `watch-next-set`, `watch-dial`, `watch-rest-over` | Yes | New pictures, live with the release |
| Website: `watch-gym-orange`, `-green`, `-navy`, `watch-saved` | Yes, also the 4 that wait in the folder of `f378-watch-rest-screen` | New pictures from this change take the place of those that wait |
| `watch-rest`, `watch-exercise-done` | Yes, but no page uses them | Stay |
| Website words | No | Stay |
| Help article "Watch, widgets and health apps" | No | Stays true |
| What's new, draft 0.87.0 | No | No new line: the draft has 3 watch lines and the watch shows 2. The line stands in PROGRESS.md, so the owner can pick it at the release |

## 11. What the Full lane asks here
| Kind of check | What it is here | Proof |
|---|---|---|
| Happy path | Sets, a warm-up, a drop set, another exercise, a rest and its end | L pictures, K- checks |
| Negative | No page says a set number; "Not saved" never shows "Saved" | The check in `shot` and `seen`; `savedNeverShowsAfterNotSaved` |
| Interrupted | The app is ended after Done: "Saved" does not show after the start, the set is safe as today | `SetSenderTest` and `WatchLinkTest`, unchanged |
| Phone away | "Not saved", then the next set | K-not-saved |
| App update in a workout | The stored label has the same form; the new app only draws less | `SetCard` is read from the same storage: `WatchLinkTest`, unchanged |
| Dim and small screens | 7 sizes, bright and dim | The picture review |
| Fresh eyes on the code | One review at high effort | `code-review.md` |
