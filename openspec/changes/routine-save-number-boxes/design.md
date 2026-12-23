# Design

All paths are under apps/mobile/. The builder makes no decision.

## D1. "Save routine" (F420)
Start from `origin/try/first-day-app-part:openspec/changes/first-day-fixes/app-part-patches/app-code-only.patch`: `git apply` it with `--exclude='apps/mobile/src/shop/findGym.ts' --exclude='apps/mobile/test/shop/findGym.test.ts'`. The design of the patch is openspec/changes/first-day-fixes/design.md "F420", with this change:

- `lastSaveFailed` (one flag) goes away. New ref `failedSaves: Set<() => Promise<void>>`. In `save(job)`: a success removes `job` from the set; a failure adds it. `saveError` = when the set is not empty: `{ retry: () => for each job of the set: save(job) }`; when it becomes empty: null. So the present line "Couldn't save your last change. It is still shown here." with "Try again" stays until every failed change is kept.
- A new save starts with `setSaveError(null)` today; change: only when the set is empty.
- An older failed job must not write over a newer change of the same thing: `save(job, what?: string)`: `what` = `name`, `note:<row id>`, else none. When a job with the same `what` starts, the older failed one is removed from the set.
- `saveNewRoutine`'s `failed()` = `failedSaves.current.size > 0`.
Words: "Save routine" (main, icon check), "Start routine" (second, icon dumbbell). Both are off with 0 exercises.

## D2. iPhone: the number in the middle (F472)
New `src/tracker/components/boxText.ts`, PURE: `boxTopPad(os: string, boxHeight: number, fontSize: number): number` = os 'ios' ? `Math.max(0, Math.floor((boxHeight - 2 - fontSize * 1.276) / 2))` : 0. (1.276 = the line height of Space Grotesk; 2 = the two borders.)
- `SetRow.tsx` `inputStyle(fontSize)`: `paddingTop: boxTopPad(Platform.OS, SET_ROW.height, fontSize)`, `paddingBottom: 0` in place of `paddingVertical: 0`.
- `MachineDetailsRow.tsx`: the same with BOX_H and `type.size.sub * fontScale` (`useWindowDimensions().fontScale`).
Why not a one-line box on iPhone: it is another kind of text box there, and the select-all tap, the go key and the drag would all need new proof.
Android: 0, so no change.

## D3. The treadmill box takes only what it saves (C-50)
`src/tracker/engine/cardioMachine.ts`: new PURE `typedMachineText(old: string, next: string, field): string`: clean `next` as today (digits, dot, comma, 5 letters); when the cleaned text is empty, or `parseMachineValue(text, field)` is a number, or it is a lone "." or ",": return it; else return `old`. `MachineBox.onChangeText` uses it, then stores `parseMachineValue` of the result. So 45, or "8.5.", keeps the text that was there.
In miles the top stays 40 for the shown number, as today.

## D4. Body fat (C-50)
`src/tracker/engine/measurements.ts`: `MEASURE_MAX: Partial<Record<MeasureKind, number>>` = body fat 75; `measurementsToSave` puts a body fat above it (or below 1) in `bad`. `src/app/measures/add.tsx` `readyToSave`: `plan.bad` holds the labels that `entryPlan` (src/tracker/lib/measuresView.ts) made; when it holds only `MEASURE_LABEL.body_fat`: title "Check the numbers", text "Body fat: type a number from 1 to 75, like 18.5."; else the present text. The edit of an entry uses the same function; if it calls `parseMeasure` alone, it gets the same limit and text. Values that are saved already stay as they are.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| routines/[id].tsx | edit an existing routine, add exercise, duplicate, start routine | still works: edit an existing routine | test/tracker/routineNew.test.ts (edit an existing routine), qa/uat-f420-save-routine.yaml (add exercise, start routine), qa/ios-f420-save-routine.yaml, part u721 (duplicate) |
| SetRow.tsx | live workout set boxes, edit a past workout, watch-ticked set | still works: type, tick and select-all in a set box | qa/ios-full-workout.yaml (live workout set boxes, watch-ticked set), test/db/editPast.test.ts (edit a past workout) |
| MachineDetailsRow.tsx, cardioMachine.ts | cardio set details, Hevy export of the details, online copy | still works: a treadmill set keeps speed, incline and level | test/db/cardioMachineReal.test.ts (cardio set details, Hevy export of the details, online copy) |
| measurements.ts, measures/add.tsx | body page, measurements file, waist and other measures | still works: other measures have no top | test/tracker/measurementsExport.test.ts (measurements file), new cases in the measurements test (body page, waist and other measures) |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| New routine, 0 exercises | both buttons grey | add an exercise |
| New routine, 1 or more | "Save routine", "Start routine" | either |
| Existing routine | "Start routine" | start |
| A change could not be saved | the present line and "Try again" | try again; the page stays |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Member saves a routine | the member's other phone | routine list | next bring-back | next app start |
| Member logs a treadmill set | trainer | weekly numbers | as now | as now |

## Truth and refresh
The phone's database. The Workout tab reads the list again when it opens.
States that do not apply: sign-in, gym, plan states (no such part is touched). Offline: the same, all is on the phone.
