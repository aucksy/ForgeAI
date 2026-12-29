# Design: R-1147, names and numbers agree

Code read on 24 December 2026 at branch build/train-3 (bcf2aba97). All paths are under `apps/mobile/` when they start with `src/`, `test/` or `qa/`.

**Base for the build:** a fresh worktree of the branch that holds R-1144 (`build/train-3`), or of main after that batch has landed. Check first: `git grep -n "WELCOME_ONCE_KEY" -- apps/mobile/src/shop/autoReminders.ts` must give a line.

**Never edit:** `src/engine/*`, `src/db/schema.ts`, `src/db/repos/*`, `src/services/*`, `supabase/*`, `deploy/*` (one sentence of `deploy/panel/helpArticles.js` is the only exception), `apps/dashboard/*`, `apps/hq/*`, `android/wear/*`.

## Proof of each find in the code of today

| Find | Proof | Still there? |
|---|---|---|
| A-32 plate | `PlateCalcSheet.tsx:211` calls `showW(p, units)`, which is `trimNum(kg, 1)`. Run on 24 Dec: 1.25 gives "1.3", 61.25 gives "61.3". `test/tracker/plateSetup.test.ts:213` passes a third value (2) that the screen does not pass, so the test was green. | Yes |
| A-32 picture and others | `kgNum`, `fmtWeight` and `showW` use 1 decimal; `setW`, `wNum`, `targetKgText` and `recordText` use 2 in kilos | Yes |
| A-32 weight box | `kgToTyped` in kilos is `String(kg)`: 135 lb shows as "61.23496995" | Yes |
| A-32 body weight change | `headline.ts:88` rounds in kilos, then the report turns it into pounds (80.3 to 81.0 kg: 1.543, so "+1.5"). The Body page (`measures/index.tsx:199`) subtracts the numbers before they are rounded (also "+1.5"), while the weights show as 177 and 178.6. | Yes, on both screens |
| A-32 money | `src/shop/money.ts` `rupees` shows paise when there are some; `src/plan/planWords.ts` `rupees` gets whole prices only | No, already right in the member app |
| D-38 AI text | `aiSummary.ts:94` divides by 4 always | Yes |
| D-38 month report | `reportsService.ts` `getMonthReport` hands over the month before without a look at the first workout | Yes |
| D-38 effort line | `withEffort` (`progression.ts:326`) adds the effort sentence to a target that has `breakWeeks` | Yes |
| D-38 Profile goal | `todayGoal.ts` `todayGoalFrom` takes the larger of plan and previous, also after a break | Yes |
| C-59 rename | `renameWorkout` writes the title and sends nothing | Yes |
| C-59 gym plan | `saveImportedFolder` updates only the settings of a folder that exists, never its name | Yes, left out (proposal, "Not in this change") |
| C-59 two name rules | `getWorkoutNames` and `sessionTitle` skip the routine's name. But `src/app/session/active.tsx` (`savedName`) always hands a name to `finish`, so the title is never empty for a finished workout. | Only for old workouts |
| D-50 welcome | Repaired: `autoReminders.ts` `longTime` (R-1144) | No |
| D-50 first routine card | `FirstRoutineCard.tsx` is used by no screen | No |
| D-50 upgrade news | `whatsNewToShow` gives nothing when no version was seen before | No, already right |

## Decisions

**D1. One rule for a set's weight, and one rounding.** The rule exists: `wNum` in `src/lib/units.ts` (2 decimals in kilos, 1 in pounds, `Math.round`, no zeros at the end). Everything calls it, so two places can never round the same number in two ways (61.235 kg is "61.24" by `wNum` and "61.23" by `trimNum`).
- `src/lib/format.ts`: `kgNum(kg, u)` returns `wNum(kg, u)`; `fmtWeight(kg, units)` returns `fmtW(kg, units)`.
- `src/tracker/components/unitText.ts`: `showW(kg, u = displayUnits(), dp?: number)` returns `wNum(kg, u, dp)`; `showWU` has the same optional `dp`. An absent `dp` takes the rule of `wNum`.
- `src/tracker/engine/progression.ts`: `targetKgText(kg)` returns `fmtW(kg, displayUnits())`.
- `src/tracker/services/recordText.ts`: `kg(n, units, dp?)` returns `${wNum(n, units, dp)} ${weightUnit(units)}`; an estimate still passes 1.
- `trimNum` keeps its default of 1 decimal, because averages, RPE, sizes and body weight use it. The comments that say "1 decimal" or "exactly trimNum(kg)" are corrected.

**D2. What keeps 1 decimal, written at the call.** Body weight and an estimated 1-rep max pass `1`: `bodyCheck.ts:88`, `:90`, `:107` (`showWU(x, u, 1)`), `one-rep-max.tsx:136` (`showW(check.e1rmKg, units, 1)`).

**D3. A plate passes 2 in both units.** A 1.25 lb plate is a real plate. `PlateCalcSheet.tsx:211` and the `higherPerSide` list at `:227`, and `one-rep-max.tsx:161`, call `showW(p, units, 2)`.

**D4. Six one-off texts use the same function.** `exerciseHeadline.ts:19-20` use `wNum(kg, units)`; `exerciseWorkoutStats.ts:49`, `liveRecords.ts:322`, `progressTop.ts:311` and `exerciseStats.ts:210` ("Least help") use `fmtW(kg, units)`. `prevKgText` in `progression.ts:1898` returns `targetKgText(kg)`. `setW` in `setRowLayout.ts` returns `showW(kg, units ?? displayUnits())`.

**D5. The weight box.** `kgToTyped` returns `wNum(kg, u)` in both units (pounds as today, kilos with 2 decimals). The box is text only. The stored kilos change only when the member types or taps plus or minus, as today for pounds. `typedWeightMatches` stays as it is: for 61.23496995 it says "no match", the effect writes the same text "61.23" one time, and nothing repeats, because the effect follows only the stored weight and the unit.

**D6. Body weight change: the difference of the two numbers that show.** One pure function in `src/lib/format.ts`, for numbers that are already in the member's unit:

```ts
/** The change a member can check by eye: the difference of the two numbers as they show (1 decimal). PURE (A-32). */
export function shownDiff(from: number, to: number): number {
  return Math.round((Number(trimNum(to)) - Number(trimNum(from))) * 10) / 10;
}
```

- `src/tracker/engine/headline.ts`: `weightChangeShown(c: Pick<WeightChange, 'changeKg'> & Partial<Pick<WeightChange, 'fromKg' | 'toKg'>>, units)` returns `shownDiff(kgToShown(c.fromKg, units), kgToShown(c.toKg, units))` when both weights are there, else as today.
- `src/app/report/[period].tsx` `BodyweightLine`: `weightChangeShown({ changeKg: change.change, fromKg: change.start, toKg: change.end }, units)` for the sign and the number.
- `src/app/measures/index.tsx:199` (Body page, body weight and sizes): `shownDiff(shown(chip, sorted[0].value), shown(chip, sorted[sorted.length - 1].value))`. `changeSinceText` in `src/tracker/lib/measuresView.ts` stays as it is: it gets a number with 1 decimal now.

Example, the same on both screens: 80.3 kg to 81.0 kg in pounds is 177 to 178.6, so "+1.6".

**D7. Month report.** `getMonthReport` reads `SELECT MIN(date_iso) AS first FROM workout_sessions` and gives `previous` only when `fullPeriodBefore({ prev: { from: prev.from } }, first)` (from `src/tracker/engine/statistics.ts`) is true, else `[]`. The report already hides "Against <month>" and the words "more than <month>" when `previous` is empty. This is the rule of Statistics: the log must start on or before the 1st of that month. A start on the 2nd gives no comparison with that month. An imported history counts.

**D8. AI text.** `aiSummaryText(workouts, today, firstISO: string | null = null)`. `firstISO` is the member's first workout ever. `started` is true when `firstISO` is later than `addDays(today, -(AI_SUMMARY_DAYS - 1))`. Then `days = daysBetween(firstISO, today) + 1`, and:
- line 1: `My gym workouts since I started to log them (${from} to ${today}).`
- line 2, days under 14: `${plural(n, 'workout')} in ${plural(days, 'day')}.`
- line 2, days 14 to 27: `${plural(n, 'workout')} in ${days} days, about ${rate} a week.` with `rate = Math.round((n / (days / 7)) * 10) / 10`
- muscles: `Muscles with under 4 sets so far: ...`

The page itself (`src/app/settings/ask-ai.tsx:63`) says: "This makes a short text of your workouts of the last 4 weeks, or since you started, with a question at the end." The help article `ask-an-ai` in `deploy/panel/helpArticles.js` says: "The page shows a short text of your workouts of the last 4 weeks, or since you started: each exercise, your best set and how it is going, with a question at the end."

Not started inside the window: every line as today. `getAiSummary` reads the first day with the same `MIN(date_iso)` query. The text still holds no name, no phone number and no body weight.

**D9. No effort line on a comeback target.** In `withEffort`: `if (t.breakWeeks != null) return t;`. The plan's week number stays as it is.

**D10. Profile goal after a break.** `breakWeeks` belongs to one exercise (`progression.ts:819`: the newest day of that exercise), so one workout can have both kinds. In `todayGoal.ts`:
- `GoalTarget` also picks `'breakWeeks'`; `GoalPart` gets `back?: boolean`, set when `t.breakWeeks != null`.
- The sum is `p.easy || p.lower || p.back ? next : Math.max(next, before)`.
- `TodayGoal` gets `afterBreak?: 'all' | 'some'`. It is absent when no counted part with `back` has `next < before`. Else it is `'all'` when every counted part has `back`, and `'some'` when not.
- `noteOf`, mode `volume`, when `g.afterBreak && !g.easy && g.last != null && g.volumeKg < g.last.volumeKg - 0.5`: for `'all'` "You had a long break, so this goal is lower to start with."; for `'some'` "Some exercises start lighter after a long break."

**D11. Rename goes to Health Connect, for workouts of MettleUp on this phone.** Workouts that the old ForgeAI app wrote belong to that app, and MettleUp cannot replace them (`healthConnect.ts`, head comment). So a rename sends only a workout that started at or after `pastSince()`, or any workout when `pastSince()` is null. At the end of `renameWorkout`, after the write:

```ts
  // C-59: a rename sends the workout again, as an edit does. Never one from before MettleUp ran on this phone:
  // the old ForgeAI app may have written it, and a second copy would show there.
  void import('../phone/healthConnect')
    .then(async (m) => {
      const since = await m.pastSince();
      const row = await getDb().getFirstAsync<{ started_at: number }>('SELECT started_at FROM workout_sessions WHERE id = ?', [sessionId]);
      if (row && (since == null || row.started_at >= since)) await m.sendWorkoutToHealth(sessionId);
    })
    .catch((e: unknown) => console.warn('[ForgeErr] health: the renamed workout was not sent', e));
```

`sendWorkoutToHealth` checks the member's switch itself, updates the same record, and keeps a refusal for the next app start. The import stays inside the function, because the trainer sync loads this file too. Known limit: a workout from a Hevy or Strong import that started before the first run was sent at the import, and it keeps its old name there.

**D12.** Taken out on 24 December 2026 (the gym plan's folder name). See the proposal, "Not in this change".

**D13. Two rules that are true today get a test:** a finished workout is always saved with a name; a phone with no older version gets no upgrade news and no "it moved" hint.

## Source of truth and refresh

| Data | Source | How a screen gets it |
|---|---|---|
| A set's weight | the stored kilos on the phone, never changed here | drawn again when the unit or the set changes |
| A workout's name | `workout_sessions.title` | the workout page reloads after a rename; lists read at focus; the trainer's and gym mates' copy goes at the next share |
| First workout day | `MIN(date_iso)` of the phone's workouts, read each time | the report and the AI page read it when they open |

## Android and iPhone

The same shared code for all parts, with one difference: Health Connect exists on Android only, so D11 does nothing on an iPhone.

## User states

| State | What applies |
|---|---|
| New member, no workouts | The report, the AI page and the goal show their empty words as today |
| Returning member on a new phone | After a restore the first workout is old, so the comparison shows |
| Signed out, unverified, paused, request pending, plan expired, no gym | No part needs a gym, an account or a plan. All work on the phone alone |
| Offline or slow line | All numbers are on the phone. A rename needs no internet for Health Connect |
| App closed in the middle | The new name is saved first. If the app closes before the send, Health Connect keeps the old name until the next edit or rename |
| Second phone | The first run day is one for each phone, so a workout brought over from another phone is not sent at a rename |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `src/lib/units.ts`, `src/lib/format.ts` (one weight rule) | the set row; the target box; the share picture; Statistics; quick workout | still works: a whole or half kilo reads as before (set row, target box, share picture, Statistics, quick workout) | test/tracker/unitsScreens.test.ts; test/tracker/f146Share.test.ts; test/tracker/auditC1LiveWorkout.test.ts |
| `src/tracker/components/unitText.ts` | pounds in the weight box; the 1-rep max page; bars | still works: pounds in the weight box, the 1-rep max page and the bars | test/tracker/entryBar.test.ts; test/tracker/plateSetup.test.ts; qa/uat-rel-r709-plates.yaml |
| `src/tracker/engine/bodyCheck.ts` | the body weight question | still works: the body weight question keeps 1 decimal | test/tracker/a32WeightWords.test.ts (new) |
| `src/tracker/engine/headline.ts` | the body weight change in kilos | still works: the body weight change in kilos | test/tracker/phase3Numbers.test.ts |
| `src/tracker/services/reportsService.ts` | the report's share picture; the year in review; the Profile row of the report | still works: the share picture, the year in review and the Profile row of a report | test/tracker/phase3Share.test.ts; test/tracker/r858Previews.test.ts; test/tracker/phase3Progress.test.ts |
| `src/tracker/engine/aiSummary.ts` | the page "Ask an AI about your workouts" | still works: the AI text of a member with a longer log | test/tracker/engine/aiSummary.test.ts; qa/uat-rel-f61-ask-ai.yaml |
| `src/tracker/engine/progression.ts` | the effort line on a normal week; the watch; the Today widget | still works: the effort line on a normal week; the watch and the Today widget read the same target words | test/tracker/phase4Effort.test.ts; test/tracker/r660StepUp.test.ts |
| `src/tracker/lib/todayGoal.ts` | the Next line in an easy week; the goal of a normal week | still works: the Next line and the goal in an easy week and a normal week | test/tracker/r499NextGoal.test.ts; test/tracker/r515GoalWords.test.ts |
| `src/tracker/db/workoutNames.ts` | the exercise page's History tab; the trainer's copy; "Send past workouts" | still works: the History tab of an exercise, the trainer's copy and Send past workouts | test/tracker/healthR267.test.ts; test/tracker/healthOldForgeAi.test.ts; test/tracker/c59Rename.test.ts (new) |
| `src/app/measures/index.tsx` | body sizes; the chart of the Body page | still works: body sizes and the chart of the Body page | test/tracker/auditPhase5Body.test.ts; test/tracker/phase3Numbers.test.ts |
| `src/app/settings/ask-ai.tsx`, `deploy/panel/helpArticles.js` | sharing the text; the search in the help pages | still works: sharing the text and the search in the help pages | qa/uat-rel-f61-ask-ai.yaml; the help article tests of the CI run |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Member, kilos | 11.25 kg everywhere for a set of 11.25 kg | As today |
| Member, pounds | Weights as today, 1 decimal; plates with their true weight; a body weight change, on the Body page and in the report, that equals its two weights | As today |
| New member | No "Against <month>" until the log covers a full month before; the AI text with their own days | As today |
| Member with an imported history | The comparison from the first report on | As today |
| Member back after 6 weeks or more | A lighter goal with its reason; "Start lighter" without an effort number | As today |
| Member with or without a gym | The same: no part needs a gym | As today |
| Member with workouts from the old ForgeAI app or an import | Their new name in MettleUp; Health Connect keeps the old one | As today |
| Older app version | As today | As today |
| iPhone member | All parts except the rename to Health Connect, which does not exist there | As today |
| Trainer, owner, staff, HQ | No change | As today |
| Watch (Wear OS) | No change; the target's words come from the phone, so a comeback target has no effort line | As today |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The member renames a workout that was started in MettleUp on this phone, Android with Health Connect on | Health Connect and apps that read it | The new name on the same workout, never a second one | The phone sends the workout again | Under 5 seconds; after a refusal at the next app start |
| The member renames a workout and shares with the trainer | The trainer | The new name | The next share of the phone, as today | At the next app start |
| The member renames an older workout (old ForgeAI app, import) | Nobody | Health Connect keeps the old name | Not told | Not needed |

## Every place that shows a weight

"2/1" means up to 2 decimals in kilos and 1 in pounds. After this change every "2/1" is `wNum`, directly or through the function in the last column.

| Place | Formatter today | After |
|---|---|---|
| Weight box of a set (`SetRow.tsx`) | `kgToTyped`: kilos in full, pounds 1 | `kgToTyped`: 2/1 |
| Grey hint and PREVIOUS (`setRowLayout.ts` `setW`) | `showW` 2/1 | `showW` 2/1 |
| Target line (`progression.ts` `targetKgText`) | `trimNum` 2/1 | `fmtW` 2/1 |
| Target reasons, previous weight (`progression.ts` `prevKgText`) | `trimNum` 1 | `targetKgText` 2/1 |
| Target box and its reasons (`ExerciseKgRow.tsx`, `ExerciseLogCard.tsx` 292, 298, 405, 435) | `fmtWeight` 1 | `fmtWeight` 2/1 |
| Question for a typing slip in a set (`setTick.ts`) | `showWU` 1 | `showWU` 2/1 |
| Plate calculator: target, bar, loads (`PlateCalcSheet.tsx`) | `showW` 1 | `showW` 2/1 |
| Plate calculator and 1-rep max page: each plate | `showW` 1 | `showW` 2 in both units |
| 1-rep max page: loads and bar | `showW` 1 | `showW` 2/1 |
| 1-rep max page: the estimate | `showW` 1 | 1, written at the call |
| Plates and bars page (`PlateSetupCard.tsx`) | own, 2 | the same |
| Routine page, planned weight (`routines/view/[id].tsx`) | `showWU` 1 | `showWU` 2/1 |
| New exercise, weight step (`library/new.tsx`) | `showWU` 2 | the same |
| Quick workout, Statistics strength line, gym mate's best | `fmtW` 2/1 | the same |
| Workout page, summary, Share as text (`logTypes.ts` `fmtSetCompact`, `shareText.ts`) | `wNum`, `fmtW` 2/1 | the same |
| Workout page, assisted set (`workoutDetail.ts`) | `showW` 1 | `showW` 2/1 |
| Share picture, top set (`share/workoutInput.ts`) | `kgText` 1 | `kgText` 2/1 |
| Coach note, compared sets | `fmtW` 2/1 | the same |
| Coach note, records (`coachNote.ts:348`) | `kgNum` 1 | `kgNum` 2/1; an estimate arrives with 1 decimal already |
| Exercise page, sets in the history (`exerciseHeadline.ts`, `exerciseWorkoutStats.ts`) | `trimNum` 1 | `wNum`, `fmtW` 2/1 |
| New record line, "before:" (`liveRecords.ts`) | `trimNum` 1 | `fmtW` 2/1 |
| Records (`recordText.ts`) | own `kg` with `trimNum`, 2/1; an estimate 1 | `wNum`, the same decimals |
| Exercise page, "Least help" (`exerciseStats.ts:210`) | own, 1 | `fmtW` 2/1 |
| Exercise chart (`exerciseChart.ts`) | heaviest set 2/1; estimates 1; totals grouped | the same |
| Today widget, "previous ... next" (`widgets.ts`) | `targetKgText` 2/1 | the same |
| Lift rows of the old Progress tab (`progressTop.ts:311`) | `trimNum` 1, on no screen | `fmtW` 2/1 |
| Body weight: Body page, add page, typo question, report | 1 | 1 |
| Body weight change in the report | rounded kilos, then pounds | `shownDiff`: difference of the two shown numbers |
| Change on the Body page, body weight and sizes (`measures/index.tsx:199`, `measuresView.ts:76`) | difference before rounding, then 1 | `shownDiff`: difference of the two shown numbers |
| Totals ("kg lifted") | `fmtVol`, `fmtInt`: whole | the same |
| Import, example of a pound set (`import/index.tsx`) | 1 | the same: it is an example |
| Coach chat (`src/ai/unitText.ts`) | kilos 1 | the same: the chat is switched off |
| Old target maths (`src/engine/overload.ts`) | 1 | the same: frozen |
| Copies for the trainer and gym mates (`trainerRecent.ts`, `trainerShare.ts`, `mateProfile.ts`) | 1 decimal, and the server rounds to 1 | the same: a database change |
| Watch | written by the phone, 1 in pounds | the same: watch-and-phone-agree |

## Every place that shows a workout's name

| Place | Rule today | After |
|---|---|---|
| Finish screen, its share text, share picture, Share as text | saved name, else routine, else cardio or muscles (`workoutName`) | the same |
| Workout page, Profile feed card and menu, History card | saved name, else day (`sessionTitle`) | the same; the saved name is always there for a finished workout (test) |
| Exercise page, History tab | saved name, else day (`getWorkoutNames`) | the same |
| Trainer's view of the member (panel) | `getWorkoutNames`, sent by the phone | the same; a rename goes with the next share |
| Gym mates' profile | `sessionTitle`, sent by the phone | the same |
| Health Connect (Android) | saved name, else routine, else day (`healthTitle`), sent at finish and at an edit | also sent at a rename, when MettleUp logged it on this phone |
| History file (export) | day and saved name (`workoutTitle`) | the same |
| Routine made from a workout | saved name, else day and date | the same |
| Gym plan's folder | the name of the first version, for ever | the same: not in this change |
| Routines inside a gym plan | the newest name, unless the member named it (C3-25) | the same |

## Every place that shows money

| Place | Formatter today | After |
|---|---|---|
| Shop, bag, orders, product, gym fee, plan request, UPI and online pay (`src/shop/*`) | `rupees(paise)` in `src/shop/money.ts`: paise show when there are some | the same |
| MettleUp Plus prices (`src/plan/planWords.ts`, `playBilling.ts`) | `rupees` of whole prices, or the store's own text | the same |
| HQ, panel assistant, gym's web page | whole rupees | not in this change |
