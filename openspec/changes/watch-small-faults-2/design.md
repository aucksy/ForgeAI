# Design: watch-small-faults-2
Short names: WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = the same path under `src/test`, REST = `apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest`, RESTTEST = `apps/mobile/modules/forge-rest/android/src/test/java/com/forgeai/rest`, JS = `apps/mobile/src/tracker/services`.

**Base.** WEAR lines are of the branch `watch-no-set-number` (97d49b20c, folder wt-watch-asks), because it lands before this change. There `NextSetScreen` has the words `kind`, `saved`, `rows`, `KindLine` and `EmptyLine`; `watch-first-lab` (121833b40) has the older text with "Set x of y". WatchScreens.kt and all phone files of this plan are the same in both.

**On its own.** This change can be built and landed without `erase-clears-the-watch`, and that one without this. They share no code file.

## 1. The causes, in the code
- **Pounds:** the box is `boxWeight` = kilos in pounds, rounded to 0.1 (JS/liveCard.ts:91-94). `watchPatch` (JS/restDone.ts:86-91) turns each number that comes back into kilos again: 49.6 lb is 22.498. The closed-app path was checked: forge-rest holds no pounds-to-kilos sum; it keeps the watch's numbers as they are (`OfflineTick`, `OfflinePlan`), and `decideQueuedTick` in the same restDone.ts turns them into kilos later. So the repair is in TypeScript only.
- **What the wrong kilos do today:**
  - **A false record at 32.5 kg.** The box says 71.7 lb and comes back as 32.523 kg. The records take a weight as heavier from 0.0227 kg on (`beatsKg`, src/tracker/engine/records.ts:394-396), so the same dumbbell gives "Heaviest weight". By my sum over all steps of 2.5 kg up to 300 kg it is the only one; of whole kilos 119 kg does it too.
  - **Two weights in place of one.** `summarise` (src/tracker/engine/progression.ts:1636-1660) counts the sets of each weight by three decimals. One set of 22.5 from the phone and one of 22.498 from the watch read as a pyramid (`ramp`), so the target is for one set only.
  - **No false "up" arrow:** the comparison of two workouts needs 5 % (src/tracker/lib/workoutCompare.ts:113).
- **The second half of the pounds fault, a cold start:** for a set under 10 minutes old `decideRestDone` takes the hint of now (`fillFor`, JS/restDone.ts:350). Right after the app starts that is the weight of the workout before, until the targets are back (its own header, :13-16). The box on the watch was made from the hint in `req.values`.
- **Tip:** `WatchCopy.DIAL_TIP` (WEAR/WatchLayout.kt:286) says tap first. `LogFlow.crown` (WEAR/WatchLog.kt, "with nothing selected the turn selects the reps") and `LogMath.crownPick` need no tap.
- **No word while sending:** `need = if (sending) null else ...` (WEAR/LogScreens.kt:640), and `DoneButton(... && !sending)` (:705) is grey for up to `CONFIRM_MS`, 10 seconds.
- **Grey Done is no button:** `.then(if (enabled && !ambient) Modifier.clickable(...) else Modifier)` with only a `contentDescription` (WEAR/LogScreens.kt:470-472).
- **"Not now":** no border, no fill, 46 px high, 8 px under Allow (WEAR/WatchScreens.kt:1136, 1196-1205).
- **Note:** `noteQueued` (REST/RestCard.kt:896) puts the label "name, set 4" at the end of the title, and says "Open it within 10 min". That is no longer true: a watch set is saved for up to 3 hours (`LATE_MAX_AGE_MS`, JS/restDone.ts:111, since R-1164); only the note itself goes after 10 minutes. The app's own note "Open MettleUp to log <name, set 1>" (JS/restDoneRun.ts:325) has the long name first too.

## 2. The change
1. **The weight that he did not change.** `boxWeight` moves from JS/liveCard.ts to JS/setEntry.ts (which has `kgToShown` already), word for word; liveCard.ts and livePlan.ts import it from there. So the number on the box and the number we compare with come from one function. In JS/restDone.ts:
```ts
/** R-1179: the kilos of this row now (typed, else its grey hint), as the watch's box is made from them; null = empty. PURE. */
export function rowKg(s: DraftSet, fill: SetFill | null, lt: LogType): number | null {
  return shownValues(s, fill, lt).weightKg ?? null;
}

/**
 * The boxes a watch log fills on a row of this log type (stored kg). R-1179: a weight that is the one the box showed for
 * the row (`kg`, from `rowKg`) was not changed on the watch: the row keeps its own kilos, as with a tick on the phone. PURE.
 */
export function watchPatch(log: WatchLog, lt: LogType, kg: number | null = null): { weightKg?: number; reps?: number } {
  const out: { weightKg?: number; reps?: number } = {};
  if (hasWeight(lt) && log.w != null) {
    const same = kg != null && Math.abs(boxWeight(kg, log.unit === 'lb' ? 'imperial' : 'metric') - log.w) < 0.001;
    out.weightKg = same ? kg : log.unit === 'lb' ? Math.round(log.w * KG_PER_LB * 1000) / 1000 : log.w;
  }
  if (hasReps(lt) && log.r != null) out.reps = log.r;
  return out;
}
```
   The five callers give the third value:

   | Place | `kg` |
   |---|---|
   | `watchFill(log, lt, fill, kg)`: a new last parameter, handed on to `watchPatch` | from its caller |
   | `decideQueuedTick`: once, before `watchFill`; used in `watchFill` and in `tickValues` | `rowKg(s, fillFromSignature(q.values), lt)` |
   | `decideRestDone`, the part `if (req.log)`: once, after `hint`; used in both | `rowKg(s, req.values != null ? fillFromSignature(req.values) : hint, lt)` |
   | JS/restDoneRun.ts `tickFromWatch` (:107) | `rowKg(s, fill, ex.logType ?? 'weight_reps')` |
   | JS/restDoneRun.ts `keepFirst` (:210) | `rowKg(s, step.fill, lt)` |

   In `decideRestDone` the `hint` itself does not change: it still fills a number that the watch did not send. The comment over the new line: `// R-1179: the box was made from the hint that the card carried; after a cold start the hint of now is last session's.` The last two callers get a `fill` that already holds the right kilos, so they give the same answer again.

   The rule is for kilos too: a row of 45.359 kg (100 lb, before he changed the unit) shows 45.36 and stays 45.359. A number typed on the phone in the same moment gives another box, so the watch's number counts, as today.
2. **The tip.** In `WatchCopy` (WEAR/WatchLayout.kt), in place of the old `DIAL_TIP`:
```kotlin
  /** R-1179: the one-time tip on the first set of an exercise. The crown changes the reps at once (R-455), so it stands first. */
  const val DIAL_TIP = "Turn the crown for reps, tap for weight"
  const val DIAL_TIP_REPS = "Turn the crown to change the reps"
  const val DIAL_TIP_WEIGHT = "Turn the crown to change the weight"

  /** The tip for the boxes that this set has, as [LogMath.crownPick] turns them. PURE. */
  fun dialTip(e: SetEntry): String = if (e.wOn && e.rOn) DIAL_TIP else if (e.rOn) DIAL_TIP_REPS else DIAL_TIP_WEIGHT
```
   In `NextSetScreen` the tip's `Line` gets `WatchCopy.dialTip(e)` and `maxWidth = 392f` (was 360). The line stands highest when "Set reps first" is under it (a new member, a one-line name): its top is at about 119 px, and the glass has about 407 px at the tops of the letters. So 392 fits, with about 1.5 px to spare to the edge rule. `minSize = 14f` stays.
3. **"Saving…"** New `const val SAVING = "Saving…"` after `SAVED`. In `NextSetScreen`:
   - `val tipHere = !sending && LogMath.showsTip(dialTip, card.setLabel, e, adjust, ambient)`
   - `sub`: a new first line `sending -> WatchCopy.SAVING`
   - `val loud = !sending && (hint || need != null)`, so "Saving…" is grey and Medium, as "Reading…" of the heart rate
   - the tag: `if (sending) "saving" else if (need != null) "missing" else "previous"`

   It takes the line of "Previous workout …" or of the tip, so nothing moves. It shows at once, bright and dim. Then "Saved" takes the same line, or "Not saved" its own page. When a rest follows, the rest screen shows at once as today and says nothing about saving.
4. **Grey Done.** The `semantics` block of `DoneButton` becomes the code below, with the imports `androidx.compose.ui.semantics.Role`, `role` and `disabled`. The clickable part stays, so a grey Done takes no tap and catches none.
```kotlin
      .semantics {
        contentDescription = WatchCopy.DONE
        // R-1179: a grey Done is still a button for a screen reader, one that is off. The dim screen has no buttons.
        if (!ambient) {
          role = Role.Button
          if (!enabled) disabled()
        }
      }
```
5. **"Not now".** In `PermissionScreen` (WEAR/WatchScreens.kt), for heart rate, rest alerts, Alarms & reminders and steps, the box `notNow` becomes, in this order: `.padding(top = px.dp(16f))`, `.height(px.dp(52f))`, `.widthIn(min = px.dp(184f))`, `.clip(Pill)`, `.border(px.dp(2f), pal.done, Pill)`, then the click, the side padding 24 and the tag as today. Text, size and weight stay. `pal.done` is #6A6A6A bright (3.9 to 1 on black) and #4A4A4A dim, quieter than Allow.

   | At 456 px | Before | After |
   |---|---|---|
   | Free space between Allow and Not now | 8 px | 24 px (10 dp on 192 dp, 12 dp on 233 dp) |
   | From the middle of one to the middle of the other | 57 px | 76 px (32 dp / 39 dp) |
   | Width | the words + 48 px | the same as the button over it: 184 px, on the Alarms page about 193 px ("Open settings" is wider; both stand in one column with the width of the wider one) |
   | The page with "1 of 3" and two lines of reason | 89 to 379 px | 78 to 390 px |

   The lowest edge of the new pill is 177 px from the middle of the glass (the glass: 228), so it stays whole. No clock stands on this page. All parts over the gap move up 11 px.
6. **The note.** REST/RestWords.kt:
```kotlin
  /** R-1179: a note's two lines. */
  data class Note(val title: String, val text: String)

  private val SET_LABEL = Regex("^(.*), ((?:set|drop set|warm-up) [0-9]+)$")

  /**
   * R-1179: the note about a set that waits for the app. The set stands first, so a long exercise name at a larger text
   * size never cuts it; the name begins the second line. No time in it: a watch set is saved for up to 3 hours (R-1164).
   * Twin: restDone.ts noteParts.
   */
  fun waitingNote(label: String?): Note {
    val full = label?.trim().orEmpty()
    val m = SET_LABEL.find(full)
    val name = m?.groupValues?.get(1) ?: full
    val set = m?.groupValues?.get(2)?.replaceFirstChar { it.uppercase() } ?: "Your set"
    val save = "Open MettleUp to save it."
    return Note("$set is not saved yet", if (name.isEmpty()) save else "$name. $save")
  }
```
   `noteQueued`: `val n = RestWords.waitingNote(label); postNote(ctx, n.title, n.text)`. `postNote` also gets `.setStyle(Notification.BigTextStyle().bigText(text))`, so the whole second line can be read when he opens the note out; the note still goes by itself after 10 minutes, and in the comment over it the words "when a Done tap is no longer acted on" become "a watch set is still saved for up to 3 hours (R-1164)". JS/restDone.ts, the same for the app's own note:
```ts
/** R-1179: "Bench Press, set 2" for a note: the set first, then the name. Twin: RestWords.waitingNote (Kotlin). PURE. */
export function noteParts(label: string | null): { set: string; name: string } {
  const full = label?.trim() ?? '';
  const m = /^(.*), ((?:set|drop set|warm-up) \d+)$/.exec(full);
  if (!m) return { set: 'Your set', name: full };
  return { set: m[2][0].toUpperCase() + m[2].slice(1), name: m[1] };
}
```
   JS/restDoneRun.ts `openOrNote`: title `${set} is not saved yet`; text = `${name}. ` (nothing with an empty name) + `Open MettleUp. ${missingText(missing)}.` when something is missing, else `Open MettleUp and tick it.` (this Done is used up: the phone does not keep it, so opening the app saves nothing). The const `name` above it goes. The note 'Open MettleUp to log your set' (:337) stays: it names no set.

   | Note | Before | After |
   |---|---|---|
   | A watch set, the phone app closed | Open MettleUp to save Bench Press, set 4 / MettleUp was closed. Open it within 10 min to log this set. | Set 4 is not saved yet / Bench Press. Open MettleUp to save it. |
   | The app is open behind, a number is missing | Open MettleUp to log Bench Press, set 1 / Add reps first — nothing was saved. | Set 1 is not saved yet / Bench Press. Open MettleUp. Add reps first. |
   | The app is open behind, nothing is missing | Open MettleUp to log Bench Press, set 1 / Nothing was saved yet. | Set 1 is not saved yet / Bench Press. Open MettleUp and tick it. |
7. **The checker.** apps/mobile/qa/watch_done.py: `NOTE = " is not saved yet"`; new pure `note_words(label)`: `re.fullmatch(r"(.*), ((?:set|drop set|warm-up) \d+)", label)`, else `ValueError`; gives the title (`set` with a capital first letter + NOTE) and the start of the text (`name + ". "`). `cmd_note` reads `(notif.title(b), notif.text_of(b))` for each record; a note is a title that ends with NOTE; `up` = exactly one note, its title equals, its text starts with the name; `none` = no title that ends with NOTE. The help text in lines 21-23 follows. The three calls in run-device-qa.sh (2929, 2933, 2939) do not change.

**Source of truth:** the phone, for the sets and the weight. The watch shows a copy, rounded for the eye.

**Known limits.**
- **Old sets:** a set that was saved as 22.498 kg stays so, and it still counts as another weight than 22.5 in the workout where it stands. No repair: 71.7 lb can also be what he chose.
- **He turns the crown away and back to the same number:** the planned weight is saved, because he sees the planned number.
- **The card carried no hint** (`values` is empty, because a box was empty): the row as it is now is used, as today. When that row is empty too, the box number is saved, as today. Example: set 1 has 22.5 kg typed and no reps, set 2 is empty, the app is closed; set 1 is saved as 22.5, set 2 as 22.498. It needs kilos that were typed before he changed the unit.

## Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| Member in pounds, new phone app, any watch app | The planned weight in his history, no false record, one weight for watch sets and phone sets | Nothing to do |
| Member, new watch app, any phone app | The new tip, "Saving…", "Not now" with an outline | The same as today |
| Member with a screen reader | "Done, button, off" and, over the boxes, why | Wait, or set the number |
| Member whose phone app was closed | "Set 4 is not saved yet" with the exercise under it | Tap the note |
| iPhone member, gym, staff, trainer, HQ | Nothing new | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member logs an unchanged weight in pounds | His phone | The planned weight | The Done message of today | 2 seconds |
| Member taps Done on the watch, no rest follows | His phone, then the watch again | Phone: the set ticked. Watch: "Saving…", then "Saved" or "Not saved" | The Done message of today | At once; the answer in 2 seconds, at most 10 |
| Watch set, the phone app is closed | The member | The note "Set 4 is not saved yet" | A quiet note on the phone | 2 seconds |

## Impact map
Made by reading the files named here. The main chat ran the impact scan on 25 Dec 2026, on the branch with `watch-no-set-number` and the watch batch in it; its list is `impact-scan.txt`; task 1.1 says what the builder does with it.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `watchPatch`, `watchFill`, `boxWeight` | Done from the watch with the app open, closed or late; the plan of the next sets (livePlan.ts) | still works: a weight that he changed (with the app open, closed or late, and in the plan of the next sets) | watchLogging.test.ts, firstSetPath.test.ts, restDone.test.ts, liveCard.test.ts |
| The saved weight of a watch set | Records (liveRecords.ts, `beatsKg`), the next target (`summarise`), history, the backup | Z3 (Records), Z4 (the next target); still works: a weight that he changed; none: history and the backup copy the saved number as it is, and nothing in them changes | watchLogging.test.ts, the cases of T2 and T3; the engine's own tests unchanged |
| The line over the boxes, `NextSetScreen` | "Set reps first", "Turn the crown", "Previous workout …", "Saved", "New exercise", "Warm-up", "Drop set" | still works: the other lines over the boxes ("Set reps first", "Turn the crown", "Previous workout …", "New exercise", "Warm-up", "Drop set"); still works: "Saved" after "Saving…" | WatchLogRenderTest L23, L26, L27, L45, L47 to L49, L67, L71 |
| `DoneButton` | The dim screen, "Log this set on your phone", the second tap after "Saved" | still works: a grey Done with a number missing (also the dim screen, "Log this set on your phone" and the second tap after "Saved") | WatchLogRenderTest `doneIsGreyWhileASetIsOnItsWay` and the `seen` cases |
| `PermissionScreen` | Heart rate, rest alerts, Alarms & reminders, steps; the watch's own Allow box | still works: the questions (Heart rate, rest alerts, Alarms & reminders, steps, and the watch's own Allow box) | WatchScreensRenderTest 08 to 09, 21; WatchAsksTest |
| `postNote` | The app's three notes, the live card that waits behind a note | still works: the note and the live card (the app's three notes, the live card that waits behind a note) | RestCardNoteTest; part uf510 on the cloud phone |

**Added in the build (task 1.1), from `impact-scan.txt`:** every app file of the list that the table above does not name.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| liveCard.ts: `boxWeight` moves out | ExerciseLogCard.tsx, RestTimerBar.tsx, restCard.ts, workoutPresence.ts | still works: a weight that he changed (ExerciseLogCard.tsx, RestTimerBar.tsx, restCard.ts, workoutPresence.ts) | They use `currentExerciseKey`, `liveCardContent`, `liveCardKey` and a type; none uses `boxWeight`. liveCard.test.ts, watchBridge.test.ts, watchNextSet.test.ts, r638DropSet.test.ts, r698Repeats.test.ts |
| livePlan.ts: the import of `boxWeight` | workoutPresence.ts, restDoneRun.ts | still works: a weight that he changed (workoutPresence.ts, restDoneRun.ts) | `livePlan`, `watchWithPlanRest`, a type. numbersCarry.test.ts, offlineTick.test.ts, watchNextExercise.test.ts, OfflinePlanTest, NumbersCarryTest, ClosedAppDoneTest |
| restDone.ts: `watchPatch`, `watchFill`, the two `decide` functions | liveCard.ts, livePlan.ts, restCard.ts, restDoneRun.ts, tickFollowUp.ts, workoutAlerts.ts, restTimerStore.ts | still works: a weight that he changed (liveCard.ts, livePlan.ts, restCard.ts, restDoneRun.ts, tickFollowUp.ts, workoutAlerts.ts, restTimerStore.ts) | Only restDoneRun.ts runs the changed parts; the others use `cardDoneTarget`, `restTarget`, `parseWatchLog`, `watchRestStart` and types. restDone.test.ts, firstSetPath.test.ts, watchContract.test.ts, r660Box.test.ts, r731IdleEverywhere.test.ts, r919PausedWords.test.ts |
| restDoneRun.ts: `tickFromWatch`, `keepFirst` | RestTimerBar.tsx, SetRow.tsx, WorkoutPresenceHost.tsx, tickFollowUp.ts, workoutPresence.ts | still works: a weight that he changed (RestTimerBar.tsx, SetRow.tsx, WorkoutPresenceHost.tsx, tickFollowUp.ts, workoutPresence.ts) | Only WorkoutPresenceHost.tsx (`startRestDone`) runs the changed parts; the others use `rowFill`, `rowCarry`, `nextForCard`, `LATE_DONE_TEXT`. restDone.test.ts, watchWorkoutSaved.test.ts, r910Words.test.ts |
| restDoneRun.ts: `openOrNote` | WorkoutPresenceHost.tsx | still works: the note and the live card (WorkoutPresenceHost.tsx) | restDone.test.ts, oneNotification.test.ts, notifAudit.test.ts |
| setEntry.ts: `boxWeight` comes in | active.tsx, EntryBar.tsx, SetRow.tsx, liveCard.ts, activeWorkoutStore.ts, workoutUiStore.ts | still works: a weight that he changed (active.tsx, EntryBar.tsx, SetRow.tsx, liveCard.ts, activeWorkoutStore.ts, workoutUiStore.ts) | The bar over the keyboard on the phone and the copy to the sets below do not change. entryBar.test.ts, r660Box.test.ts |
| WatchLayout.kt: `DIAL_TIP`, `SAVING` | the other words of `WatchCopy` | still works: the other lines over the boxes (the other words of `WatchCopy`) | Only `DIAL_TIP` changes. WatchLayoutTest, WatchLogTest, WatchWordPicksTest |
| LogScreens.kt: `NextSetScreen` | Effort, the rest screen, "Rest over", "Not saved" | still works: "Saved" after "Saving…" (Effort, the rest screen, "Rest over", "Not saved") | They stand in the same file and do not change. WatchLogRenderTest L06 to L11 and L50 to L72, StepsPrivateTest |
| LogScreens.kt: `DoneButton` | `NextSetScreen` | still works: a grey Done with a number missing (`NextSetScreen`) | The only page with this button. WatchLogRenderTest L43 to L46, L67 |
| WatchScreens.kt: `PermissionScreen` | "Open on phone", the lock page, between rests | still works: the questions ("Open on phone", the lock page, between rests) | They stand in the same file and do not change. WatchScreensRenderTest 01 to 21, StepsPrivateTest |
| RestWords.kt: new `waitingNote` | the rest card of the phone | still works: the note and the live card (the rest card of the phone) | Its buttons and its line do not change. RestWordsTest, phoneCardsNoSave.test.ts |
| RestCard.kt: `noteQueued`, `postNote` | RestActionReceiver.kt, ForgeRestModule.kt | still works: the note and the live card (RestActionReceiver.kt, ForgeRestModule.kt) | The rest card, "Rest is over" and the sounds do not use them. RestCardNoteTest, firstSetNative.test.ts (the note goes after 10 minutes), RestSkipTest, AlertRingTest, BridgingTest, RestCardActionsTest |
| watch_done.py: `note` | run-device-qa.sh, the four parts of uat-rel-f510 | still works: the note and the live card (run-device-qa.sh, the four parts of uat-rel-f510) | The other orders of the script do not change. The check of task 4.2; part uf510 on the cloud phone |
| The words "Not now" | the panel, the website, the sheets of the phone app | still works: the questions (the panel, the website, the sheets of the phone app) | Other buttons with the same words; the words do not change. WatchAsksTest, BridgingSyncTest |
| The words "Open MettleUp to save" | RestCard.kt, RestCardNoteTest.kt, watch_done.py | still works: the note and the live card (RestCard.kt, RestCardNoteTest.kt, watch_done.py) | The scan found no place, because the code builds the line from parts; these three were found by hand, and all three change. RestCardNoteTest; part uf510 |

## Test cases
`box(kg)` below = what `liveCardContent(w, hints(…), 'imperial')` gives in `watch.entry.w`, so the test takes the number from the app and does not write it.
- **T1 (Z1, Z5):** `watchLogging.test.ts`: 22.5 kg planned, pounds: the box says 49.6; `decideRestDone` with 49.6 gives 22.5 (old: 22.498). The same with 100 kg (box 220.5, old: 100.017), a typed number, a queued tick (`decideQueuedTick`, app closed), a late tick, a weighted pull-up, and 45.359 kg in kilos (box 45.36). **Cold start:** `values` "22.5|8" while the row's hint says 20 kg: 22.5 (old: 22.498). `restDone.test.ts`: through `tickFromWatch` the stored row has 22.5.
- **T2 (Z3):** 32.5 kg planned: the box says 71.7; the saved weight is 32.5 (old: 32.523), and `beatsKg(saved, 32.5)` is false (old: true).
- **T3 (Z4):** one set of 22.5 ticked on the phone and one from the watch, both as saved, in one `ProgSession`: `summarise` gives `mainSets.length` 2 and `ramp` false (old: 1 and true). Two sets of each: `mainSets.length` 4.
- **T4 (Z2 and its still-works, negative):** 50 lb gives 22.68; 49.6 lb on a row that says 25 kg by now gives 22.498; 49.7 lb on 22.5 gives 22.544; an empty row gives the watch's number; kilos, an assisted exercise and reps only give what they gave; the case at :70 with two values does not change.
- **T5 (Z6):** `WatchWordPicksTest.theTipNamesTheCrown`: the three texts; each starts with "Turn the crown"; `dialTip` for a set with both boxes, reps only, weight only. Pictures L23 and L49: the line is whole on every watch, and its size (`TextFit.size["dialTip"]`) is 17 or more.
- **T6 (Z7):** `WatchLogRenderTest.sendingSaysSaving`, "L73-saving": `nextSet()` with `waitingFor(300L)`: the line "saving" is "Saving…" and whole, "missing" and "previous" are absent, bright and dim; the name, the boxes and Done stand where they stand in L01 (1.5 px). "L73-saving-first-set" with the tip on: no tip. Negative: before Done and after "Saved" there is no "saving".
- **T7 (Z8):** `WatchLogRenderTest.greyDoneIsAButtonThatIsOff`: the node "done" has `Role.Button` and `Disabled`, and no click, while sending and with no reps; lit: `Role.Button`, not `Disabled`, a click; dim: no role.
- **T8 (Z9):** `WatchScreensRenderTest.allowAndNotNowStandApart`, for heart rate, alerts, alarms and steps on each size of `WatchSizes`: at least 9.5 dp free between "allow" and "notNow", at least 31.5 dp from middle to middle, the same left and right edge, both on the glass, the outline is drawn. Pictures 08, 09 and 21, bright and dim.
- **T9 (Z10):** `RestWordsTest`: set, drop set, warm-up, a name with a comma, no label, a label with no set; no text holds "minutes". `RestCardNoteTest`: "Set 2 is not saved yet" / "Bench Press. Open MettleUp to save it.", also as the big text. `restDone.test.ts` :463 and :500 get the new words (:500: "Bench Press. Open MettleUp and tick it."); a new case compares `noteParts` for the same labels.

**Red first.** The first commit holds only tests that use names which exist today, so everything compiles and each red has one cause.

| Check | In the first commit |
|---|---|
| ci.yml, job `mobile`, step "Typecheck (mobile)"; the jobs `check`, `panel`, `journeys`, `database`, `razorpay-test-mode` | Green |
| ci.yml, job `mobile`, step "Unit tests (mobile)", and job `mobile-zones` (the same tests in two other time zones) | Red: T1, T2, T3 and the two note texts of T9. All other cases green |
| ci.yml, job `watch-tests`, and wear-build.yml, job `build` | Red: T5 (only the text of `DIAL_TIP`), T6, T7, T8, `RestCardNoteTest`. Both run Gradle without `--continue`, so it may stop after `:wear` and not reach `RestCardNoteTest`; then its red is not shown, and verify.md says so |
| wear-build.yml, job `uat` | Not started: it needs `build` |

T4 and the tests with new names (`rowKg`, `dialTip`, `waitingNote`, `noteParts`) come with the repair.

**User states.** New member: Z6, Z9. Workout open, closed, paused: Z7, Z10. Phone app closed, or just started: Z1, Z5, Z10. Phone away: Z7 ("Not saved" comes). Dim screen: Z7, Z9. kg and lb: Z1 to Z5. Records on or off, a target or none: Z3, Z4. Signed out, no gym, plan expired: the same screens. Slow network: no, nothing here goes over the internet.

**Cloud time:** 2 runs of wear-build.yml, 2 of ci.yml, 1 run of the phone part uf510. **Unproven in the cloud:** the voice of a real screen reader. **His 1-minute check after the release:** log one planned set from the watch with no change, and read its weight on the phone.
