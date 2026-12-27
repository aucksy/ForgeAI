# Design: F350, PREVIOUS is the newest number when the routine's own is old

Code read on 24 December 2026 in `wt-mobile-crash`. Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`.

**Never edit:** `src/engine/*`, `src/db/schema.ts`, `src/db/repos/*`, `restDone.ts`, `restDoneRun.ts`. No database change. No server change.

**The exact code is `code.patch` in this folder** (6 files, made again on 24 December 2026 after the code review, base 810fed144). With it, `test/db/f350PreviousReal.test.ts` is 42 of 42 green in the small runner. It has not been type-checked.

## How PREVIOUS is chosen today

1. Settings, "Any workout" (the default since R-61): the newest workout with the exercise. An empty workout also reads every workout.
2. "Same routine": only workouts of this routine count. A workout counts by its routine id, or, for an import with no id, by its name (`inHistoryScope`, `historyScopeSql`). The import also writes the routine id when a routine has the name of the Hevy workout (`routineIdForName`).
3. Only when the routine has nothing at all, the newest workout anywhere is used (R-727). The age of the routine's own workout is not looked at.

So one imported workout of 2024 with the routine's name wins for ever over the workout of last week.

## Proof of each cause

The test file is `test/db/f350PreviousReal.test.ts` (real database code, real import, real "Add exercise"). The day of the newest workout is 4 days ago, the old one has the same day and month two years before.

| Possible cause | Result | Proof |
|---|---|---|
| The routine's own old workout wins, whatever its age | **Proven in the code. It makes his exact picture, in both of his reports** | "the fault", cases 1 to 5; red today with the picture's own numbers |
| "Any workout" or an empty workout | Ruled out: shows the newest | "ruled out", case 1 |
| The import made a second "Machine Lat Pulldown" | Ruled out: "Lat Pulldown (Machine)" of Hevy lands on the library exercise | "ruled out", case 2 |
| The year is lost in an import (17 Dec in both years) | Ruled out for four date forms (Hevy's own, with the year first, and Excel's with 4 and with 2 digits for the year): both workouts keep their own year, day and weights | "ruled out", case 3 |
| The clock repair or a second import of the same file | Ruled out: the repair moves a start by hours, never the day; the second import adds and changes nothing | "ruled out", case 4 |
| Another counting (one side, both sides), or a workout moved by an edit | Ruled out: still the newest | "ruled out", case 5 |
| The workout of 17 Dec 2026 is saved on another exercise (for example "Lat Pulldown") | Possible, and only his data can show it. It cannot explain both reports: with one line of workouts, the card can never show 17 Dec 2024 after it showed 26 Dec 2024 | "also shows an old workout", case 1 |
| The newest workout was an easy week, or had only warm-ups | Possible, on purpose. Only his data can show it | case 2 there |
| The exercise was in the workout already, and this was its second card | Possible: the second card reads the last workout that had it twice. He would see two cards | case 3 there |
| The watch | Not a separate cause: the watch gets PREVIOUS from the phone's card (`liveCard.ts`); read in the code, not run | F227-F350-diagnosis.md |
| A stored old value | Not for a card that is added now: `addExercise` reads the database each time. A workout that stays open keeps the numbers it opened with | read in `buildDraftExercise` |

**What the two reports prove without his data.** On 8 Dec the card said 26 Dec 2024. On 21 Dec, later, it said 17 Dec 2024, an earlier day. The newest workout of one line can only go forward. So two different lines of workouts were read, and that happens only with "Same routine" on. That his phone has "Same routine" on is therefore a conclusion, not a reading.

## Decisions

**D11. The same exercise twice (code review A1, 24 December 2026).** The Target picks its workout as PREVIOUS does. (1) How old the routine's own record is, is asked of the exercise, not of the card (`newestDays` in `coachTargets.ts`). (2) A second card counts its own last sets only in the exercise's newest 12 workouts (`CARD_LOOKBACK`, now in `historyScope.ts`; `place` in `progressionHistory.ts`); with none there, both read the first card of the newest workout. The look-back is the same code for "Any workout", so the same mix is cured there too. No number changes for a first card or an exercise that is in the workout once. The Targets that are read at the start of a routine, Up next and the AI coach follow the same rule without the `own` mark of D6.

**D1. One rule, in one place (`src/tracker/db/historyScope.ts`).** With "Same routine", PREVIOUS is the routine's own newest workout while it is at most 56 days older than the day of the workout. When the routine has none, or its own is older and a newer one exists anywhere, PREVIOUS is the newest workout anywhere. It is the same for every exercise: in the routine, added or swapped in. `scopeIsStale` loses the line that asked the switch; `STALE_SCOPE_RULE`, `ROUTINE_LINE` and `ROUTINE_LINE_8_WEEKS` are deleted: a switch that nobody turns on is how this fault stayed. `preferAnywhere` and its 4 callers do not change.

**D2. Why there is no second rule for an added exercise.** Row F350 asks for an own record that is "old (for example over 8 weeks)", and R-698 H2 (5 Dec 2026) keeps this routine's own numbers for an added exercise. So "added, own number 5 weeks old, newer one elsewhere" stays the routine's number on purpose. "Any workout" is the way to the newest number.

**D3. The workout (`src/tracker/store/activeWorkoutStore.ts`).** `prefetchCardFacts`, `buildDraftExercise` and `startEditingSession` call the rule already. They change only for the note (D5).

**D4. The weight box of a machine or cable (`rawFillForSet`).** Today `prevElsewhere` alone empties the box, so the rule would show PREVIOUS 80 kg, a Target of 80 kg and an empty box; the notification would say "add the weight in the app". New: the box stays empty only when the Target itself asks for the weight (`pickWeight`: a machine never done in this routine), or when the card fell back and has no Target at all.

```ts
  const machineElsewhere = ex.prevElsewhere === true && (ex.equipment === 'machine' || ex.equipment === 'cable');
  const noTgtKg = target?.pickWeight === true || (machineElsewhere && target == null);
```

`target`, not `tgt`: warm-up and drop rows of a card with a Target show their own previous weight, as with "Any workout". The notification card, the watch, the entry bar and the "Done" of a rest use the same function, so they need no edit.

| The card (machine or cable) | The box |
|---|---|
| Never done in this routine, done elsewhere | Empty, asks for the weight, as today |
| Done here over 8 weeks ago, newer one elsewhere | The Target's weight |
| The same, but no Target: no suggested weights, an old workout that is edited, or the Target is not read yet | Empty, asks for the weight, as today for a card that fell back |

One exercise type falls outside `null` = "asks for the weight": an assisted machine. With no Target its empty weight became a grey 0 kg, which "Done" would save (code review C4). A card done here long ago has no grey number then (`ownIsOld` on the card). The first time in a routine keeps the grey 0 kg, as today: the old mark on the card could not tell the two apart, and that case is not part of this fault. It is worth a row of its own.

**D5. The note (`src/tracker/db/exercisePrefs.ts`, new `getNotesFrom`).** Narrowed on 24 December 2026: no note goes away for members outside this fault.

| The card | The note |
|---|---|
| "Any workout", or an empty workout | Found exactly as today: the newest workout with the exercise, also an easy week or one with only warm-ups |
| "Same routine", the routine's own record is at most 56 days old, or no newer workout exists | Found exactly as today, in this routine's workouts |
| "Same routine", and PREVIOUS fell back to the newest workout anywhere because the own record is over 56 days old | The note of the workout that PREVIOUS names; no note there = no note |
| "Same routine", the first time in a routine | As today: no note from another workout |

`getCarriedNote` and `getCarriedNotes` stay for every "as today" row, and their tests do not change. The store marks a fallen-back card of the third row with `ownIsOld` and reads its note with `getNotesFrom`; a card that fell back because the routine has none keeps today's note. The routine's own note still comes first; a past workout carries no note. A failed read is no note, as today.

**D6. A workout that is opened again (`previousAgain` in the store, `own` in `src/tracker/store/targetStore.ts` and `src/tracker/services/coachTargets.ts`).** Cards are saved with their PREVIOUS, but the Target is planned again at each opening. So after the update an open workout would show PREVIOUS of 2024 beside a Target of last week.
- A card with no ticked set reads PREVIOUS again before its Target is planned. Only the rule's own case changes a card. The rows, what was typed and the note stay: the member can have written that note in this workout. After the update this card can keep a note of the routine's old workout.
- A card with a ticked set keeps its numbers. `targetQuery` marks each card that shows the routine's own numbers with `own: true`; `targetsFor` then plans the Target from the routine's own workouts, whatever their age. The mark also keeps PREVIOUS and Target together when a workout runs past midnight on day 56.
- PREVIOUS and the Targets together wait at most 3 seconds (`RESTORE_TARGETS_WAIT_MS`, one limit for both). The history is read first; when nothing is old, nothing else is read. A slow or failed read opens the workout as it was saved.
- "Done" pressed while the app was closed (code review C2): the phone hands these ticks over once, after the workout is open, and there is no way to look without taking them. Taking them earlier could lose a set when the app is closed again in those seconds. So the store keeps the numbers it replaced (`replacedLastTimes`), and a tick from before the opening gives them back to its card (`toggleDone`). The set is saved with the numbers that the notification showed. One rare tap goes another way: a tap that the phone could not place itself. It opens the set when the numbers have changed and saves nothing, as today; that card has no ticked set, so it shows the new numbers.

**D7. The words under "Same routine"** (`PREVIOUS_FROM_CHOICES`, a plain `line` again):

"Previous, Target and notes come from the previous time you did the exercise in this routine. The first time in a routine, Previous and Target come from your newest other workout with this exercise. If you have not done it in this routine for 8 weeks but did it in another workout since then, Previous, Target and notes come from that workout. Applies from your next workout."

The help article `more-workout-choices` in `deploy/panel/helpArticles.js`, in the same commit: `With "Same routine", an exercise that is new to a routine gets its numbers from your newest other workout with it. The same happens when you have not done it in this routine for 8 weeks but did it in another workout since then.` in place of `With "Same routine", an exercise new to a routine gets its target from your other workouts.`. It goes live with the next panel deploy after the release.

**D8. Why 8 weeks.** A routine that is in use gives its own number every 1 or 2 weeks. After 8 weeks the number is no help for the next set. The Target already treats 6 weeks without an exercise as a long break. It is the example that row F350 gives.

**D9. What Hevy does.** The notes in this repository say: Hevy has the same two choices. They do not say what Hevy shows for an exercise that is added during a workout, so this plan does not claim it (see "Open from build" in tasks.md).

## Every place that shows or uses a previous number

| Place | Where it gets it | After |
|---|---|---|
| PREVIOUS column, "Previous: <day> · <workout>" line | the card (`previousSets`, `lastFrom`) | D1 |
| The note on the card | as today; the workout of `lastFrom` when PREVIOUS left the routine's old workout | D5 |
| Grey number in the boxes, fill at a tick | the Target, else the card | D1, D4 |
| Target line, live box total, kg to beat | `coachTargets` | D1, D6 |
| Record line "on previous" after a tick (`vsLastTime.ts`) | the card | follows D1 |
| Notification card, watch, "Done" of a rest | the card and the Target (`liveCard.ts`, `fillForSet`) | follow D1, D4 |
| Finish screen, targets met, coach note | the card and the Target of this workout | follow D1, D4 |
| Up next, the day page, the start screen, Profile goal, the AI coach's answer about the next workout | `getTodaysWorkoutWithTargets`, `getTargetsForPlanDay` | D1 |
| Edit or log a past workout | `startEditingSession`, the card | D1, counted back from that workout's day |
| "vs previous" for a whole routine (`getLastRoutineTotals`) | the same routine's workout before | the same: it compares a routine with itself |
| Records, exercise page, charts, Statistics, reports | every workout | the same: never limited to a routine |

## Source of truth and refresh

| Data | Source | How a screen gets it |
|---|---|---|
| Which workout PREVIOUS shows | the phone's own workouts, chosen when a card is made | an added card reads at once; an open workout keeps its numbers; when it is opened again, cards with no ticked set read again (D6) |
| The Target of a card | the same workout as the card's PREVIOUS, also for a second card of the exercise (D11) | planned again when the cards change or the workout is opened again |

## Android and iPhone

The same shared code on both. The Android watch and the notification card follow the phone.

## User states

| State | What applies |
|---|---|
| New member, no workouts | No PREVIOUS, no line, no Target, no note, as today |
| "Any workout" (the default) | The same numbers and the same notes |
| Imported history | The case of this plan |
| A member without suggested weights (the free part) | PREVIOUS shows the newest number too. The box of a machine that fell back is empty and asks for the weight, as today for a card that fell back |
| An old workout is edited | The routine of now decides: its id and its name of now, also when the exercise is no longer in the routine. The 8 weeks count back from the old workout's day; a later workout never shows |
| The app is updated with a workout open, or closed in the middle | D6 |
| New phone after a restore | The restored workouts decide; the setting comes with the backup |
| Signed out, no gym, paused, plan ended | The same: no part needs an account or a gym |
| Offline | The same: all reads are on the phone |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `src/tracker/db/historyScope.ts` (the rule, the setting's words) | the setting page; body-weight moves; renaming a routine | still works: the setting page, body-weight moves and renaming a routine | test/tracker/historyScope.test.ts; test/db/historyScopeReal.test.ts |
| the rule for an added exercise | this routine's own fresh number (R-698 H2) | still works: an added exercise keeps this routine's own fresh number | test/tracker/r698LooseReal.test.ts (R1, line 140, no edit); test/db/f350PreviousReal.test.ts |
| `src/tracker/store/activeWorkoutStore.ts`, start of a routine | the routine's own recent number; first time in a routine; warm-up and drop rows | still works: the routine's own recent number, first time in a routine, and warm-up and drop rows | test/db/r727PreviousFallback.test.ts; test/db/warmupPreviousReal.test.ts; qa/uat-rel-r727-previous.yaml |
| `src/tracker/store/activeWorkoutStore.ts`, edit of a past workout | numbers before that day | still works: an edit shows only numbers before that day | test/db/r727PreviousFallback.test.ts (rows 8, 8a); test/db/editPast.test.ts |
| `src/tracker/store/activeWorkoutStore.ts`, opening a saved workout | ticked sets, typed numbers, a paused workout | still works: ticked sets, typed numbers and a paused workout, opened again | test/db/pauseWorkoutReal.test.ts; qa/uat-rel-r951-b.yaml |
| `src/tracker/db/exercisePrefs.ts` (the note) | a routine's own note; a note that was cleared | still works: a routine's own note, and a cleared note stays away | test/db/routinesHevyReal.test.ts; test/db/auditC3RoutinesReal.test.ts; test/db/realRepos.test.ts |
| `getCarriedNote`, `getCarriedNotes` (kept) | every note outside this fault: "Any workout", a fresh own record, the first time in a routine | still works: no note goes away outside this fault: "Any workout", a fresh own record and the first time in a routine keep the note of today | test/db/f350PreviousReal.test.ts; test/db/historyScopeReal.test.ts; test/tracker/phase8Batch.test.ts |
| `src/tracker/services/coachTargets.ts`, `src/tracker/store/targetStore.ts` | Up next; the start screen; the Profile goal | still works: Up next, the start screen and the Profile goal | test/db/f350PreviousReal.test.ts; test/db/targetsReal.test.ts; test/db/r138KgToBeat.test.ts; test/tracker/r499NextGoal.test.ts |
| `getTodaysWorkoutWithTargets` | the AI coach (`src/ai/localCoach.ts`, `src/ai/tools.ts`; found by the impact scan of the build) | still works: the AI coach names the same Target as Up next | test/db/f350PreviousReal.test.ts (the function that both call); test/db/targetsReal.test.ts |
| the card's numbers | the notification card; the watch; the finish screen | still works: the notification card, the watch and the finish screen | test/db/r688LiveTotalReal.test.ts; test/db/finishReal.test.ts; qa/uat-rel-r951.yaml |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Member, "Any workout" | The same numbers and notes | As today |
| Member, "Same routine" | The routine's own number for 8 weeks, then the newest one, with its day and workout | As today |
| Member who edits an old workout | The same rule, counted back from that day | As today |
| Older app version | As today | As today |
| Trainer, gym owner, staff, HQ | No change | As today |

## The new phone flow (D10)

New file `qa/uat-rel-r951-c-machine.yaml`, word for word. Four steps were added in the build (24 Dec 2026), each against a faulty red: the free month is set again (flow b ends with the plan reset, which locks the suggested weights), "In use" is closed after the tick (it opens by itself after a set on a machine), the shade is pulled a second time when it did not open, and two `# in-view` reasons:

```yaml
# Part UAT, R-951, flow c of three (F350, 24 Dec 2026): under "Same routine" a machine that is NOT in the routine is added
# during the workout. The routine's own record of it is of 26 Dec 2024 (105 kg), a newer one stands in "R951 Pull Day"
# (80 kg). The line, the weight box and the notification show the newer one; the box is not empty.
# Called with R951DAY. Pictures rel-r951-07, -08, -09.
appId: com.mettleup.app
---
# Flow b ends with the plan reset, and the suggested weights belong to the free month: day 5 again, as in flow a.
- openLink: "mettleup://qa-plan?day=5"
- runFlow: sub-back-to-tabs.yaml
- runFlow:
    file: sub-settings-page.yaml
    env:
      PAGE: "Previous numbers"
- scrollUntilVisible:
    element: "^Same routine$"
    timeout: 30000
- tapOn: "^Same routine$"
- runFlow: sub-back-to-tabs.yaml
- tapOn:
    text: "^Workout$"
    index: 0
- scrollUntilVisible:
    element: "^R727 Arms$"
    centerElement: true
    timeout: 20000
- tapOn: "^R727 Arms$"
- scrollUntilVisible:
    element:
      id: "(routines|view)-start-routine"
    centerElement: true
    timeout: 20000
- tapOn:
    id: "(routines|view)-start-routine"
# in-view: the workout screen has just opened at its top, where the first card sits
- extendedWaitUntil:
    visible: "More for Barbell Curl"
    timeout: 30000
- runFlow:
    file: sub-uat-r439-add.yaml
    env:
      SEARCH: "machine lat pulldown"
      EX: "Machine Lat Pulldown"
- scrollUntilVisible:
    element:
      text: '^Previous: ${R951DAY}(.·.R951.Pull.Day)?$'
      below: "More for Machine Lat Pulldown"
    centerElement: true
    timeout: 20000
- assertNotVisible: "^Previous: .*2024.*"
- takeScreenshot: rel-r951-07-machine-added
# The box is not empty: a tick with nothing typed counts the set.
- runFlow:
    file: sub-uat-tick.yaml
    env:
      WHO: "Machine Lat Pulldown set 1"
# In use opens by itself after a set on a machine (R-304) and covers the page: it gets out of the way.
- runFlow: sub-inuse-close.yaml
- takeScreenshot: rel-r951-08-machine-ticked
- tapOn:
    text: "Skip rest"
    optional: true
- swipe:
    start: 50%, 1%
    end: 50%, 75%
    duration: 600
- waitForAnimationToEnd:
    timeout: 3000
# The shade swipe sometimes lands beside it: try once more (as uat-rel-r638-b-shade.yaml).
- runFlow:
    when:
      notVisible: 'Set 2 of 3.*'
    commands:
      - swipe:
          start: 50%, 0%
          end: 50%, 80%
          duration: 800
# in-view: the notification shade lies over the page
- extendedWaitUntil:
    visible: 'Set 2 of 3 · .*[0-9].kg.*'
    timeout: 15000
- assertNotVisible: '.*add the weight in the app.*'
# The number of 2024 is not there either: the step above is green with any weight.
- assertNotVisible: '.*105.kg.*'
- takeScreenshot: rel-r951-09-machine-notification
- back
- runFlow: sub-uat-r576-discard.yaml
- runFlow:
    file: sub-settings-page.yaml
    env:
      PAGE: "Previous numbers"
- scrollUntilVisible:
    element: "^Any workout$"
    timeout: 30000
- tapOn: "^Any workout$"
- openLink: "mettleup://qa-plan?reset=1"
- runFlow: sub-back-to-tabs.yaml
```

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The member adds an exercise during a workout | The member's own watch and notification card | The same PREVIOUS and Target as the phone | Through the phone's card, as today | At once |
| The member finishes the workout | The trainer who gets shared workouts | The sets that were done, as today | The next share, as today | As today |
