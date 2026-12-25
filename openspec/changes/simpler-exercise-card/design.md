# Design: R-1154, a simpler exercise card

Code read on 24 December 2026 in `wt-mobile-f350` (branch `build/previous-newest`, commit 2562a14d7). Paths that start with `src/`, `test/` or `qa/` are under `apps/mobile/`. Line numbers move: search by function name.

**Never edit:** `src/engine/*`, `src/db/schema.ts`, `src/db/repos/*`, `restDone.ts`, `restDoneRun.ts`. `src/tracker/engine/*` is open. No database change. No server change, except one help article in `deploy/panel/helpArticles.js`.

## The three parts

| Order | Part | Branch | Needs | Changes a number | Size | Safe alone because |
|---|---|---|---|---|---|---|
| 1 | New weight, Lighter weight | `land/r1154-1-weight-head` | F350 on main | No, words only | Small: 5 app files | The numbers and the rows are the same |
| 2 | X on a tip | `land/r1154-2-tip-x` | Part 1, for the shorter tips. No code of it | No | Small: 4 app files, 1 new small file | Every tip of today stays and has a key; a closed tip comes back with the "i" |
| 3 | The switch | `land/r1154-3-switch` | No code of parts 1 and 2 | Only when a member turns it off | Medium: 16 app files, most with one or two lines | On by default: with it on, no line of code gives another answer |

**One branch, one landing (25 December 2026).** He said yes to the whole look at once, and one phone round costs less cloud time than three. So the three parts are three commits on `build/r1154-card`, in this order, with one preview and one landing. The branch names in the table are not used.

Each part can be taken back with one revert: the saved keys (`closedTips`, `suggestNext`) are ignored by an app that does not know them. A part that waits never holds up a part before it.

F350 (`previous-is-the-newest`) lands before part 1: both touch `activeWorkoutStore.ts`, `targetStore.ts` and `coachTargets.ts`.

The rule for the reps, once part 4 of this plan, is the change `one-rule-best-of-three` (R-1155) since 24 December 2026. Nothing here waits for it. The numbers T16, T19, T20, T22 and T24 are words of that plan.

## Decisions

### Part 1: the head on a weight-change day (D3, F376)

**W1. The plan names the day.** `KgPlan` in `src/tracker/lib/kgTarget.ts` gets `weightDay?: { dir: 'up' | 'down'; kg: number }`. `planOf` sets it when `t.breakWeeks == null`, the plan is not in reps, and `t.change` is `'up'` or `'down'`; `kg` is `t.targetWeightKg`. It is set also when the total still beats Previous: one head for one kind of day. `lower` stays as it is and still decides the green line. `stayedPlan` deletes `weightDay` too: a member who ticks set 1 at the old weight gets the normal head.

**W2. The words.** `liveBox(p, g, total, weight?)` gets a 4th, optional argument `weight: WeightFmt`. With `p.weightDay` and `weight`: up is `New weight ${weight(kg)} · Target ${total}`, down is `Lighter weight ${weight(kg)} · Target ${total}`. Without it: as today. The card passes `kgWords` (it adds " each" for dumbbells).

**W3. The heading moves.** "TOTAL OF ALL SETS: New weight 105 kg" is wrong: a weight is no total. So `LiveBox` gets `titleOn: 'head' | 'done'`. On a weight-change day the small heading stands before the done line: "TOTAL OF ALL SETS: 0 kg done · 3,150 kg to go". On every other day it stays before the head, as decided in D24.

**W4. The spoken label.** `spokenBox(text, isBox, titleOn = 'head')`. With `'done'` it says "New weight 105 kg · target 3,150 kg. Total of all sets: 0 kg done · 3,150 kg to go."

**W5. The tips on these days.** `whyText` in `kgTarget.ts` and the two drop notes in `progression.ts` get the words of the table "Every word" below: Rule 3 gets T6, the block "R-660 (B)" (one workout far under the range) gets T21. The weight leaves the tip: the head names it.

**W6. "See exercises" (`ExerciseKgRow.tsx`).** The heading "TOTAL OF ALL SETS" stands directly above `toBeat`, so a weight must never be on that line. New in `kgTarget.ts`: `weightDayLine(p, weight): string | null` = "New weight 105 kg" or "Lighter weight 35 kg". The row draws it as its own line above the heading (`bodySemi`, `accentBright`), and `kgToBeatLine` says only "3,150 kg target" (the words "heavier weight" and "lighter weight" go). Spoken: "Bench Press. 105 kg · aim for 10. New weight 105 kg. Total of all sets: 3,150 kg target."

**W7. Profile "Next" (`todayGoal.ts`).** On a weight-up day the line says today "450 kg less than previous": the same bad news as F376. `TodayGoal` gets `ups` and `downs` (how many exercises go up or down, from `weightDay`). In kilos, when the goal is under the previous total and it is no easy week: `ups > 0` gives T23a, else `downs > 0` gives T23b, and the trend is null, so no arrow down. In every other case the line is as today. When the goal is over the previous total, the line is as today.

### Part 2: the X on a tip (F352)

**X1. One control for one tip.** A tip that is open has an X on its right side. A tip that is closed leaves the "i" at the end of the line with what is done (X10). The two never show together for the same tip.

**X2. What the X closes.** All tips that the box shows at that moment (`boxNotes`, and the note that leads the box, `headIsNote`). The Target line, the totals and the bar stay. The box itself never goes away: when the tip was its only line, the box shows the short news of `boxNews`, else the Target line, with the "i".

**X3. How long.** For this exercise, for all workouts, until the "i" is tapped. A tip counts as the same tip by its key, never by its words:

| Kind in the code today (`Why`, `kgTarget.ts`) | What the member reads | Key |
|---|---|---|
| `break` | "Back after 8 weeks, so a lighter start." | `break:<weeks>` |
| `stepBack` | "You did under 8 reps in 2 workouts in a row, so the weight goes down." | `stepBack` |
| `heavier` | "You reached 12 reps on every set, so the weight goes up. ..." | `heavier` |
| `said` | An easier or a harder version, no help needed, the top of a hold; an easy week | `said:<rule>:<version id, or none>`; an easy week `easy` |
| `notAbove` | "2 sets planned, 3 in the previous workout, so the target is not above previous." or "Even with 2 extra reps a set, ..." | `notAbove` |
| `cannotReach` | "The sets left can't reach the target. That's fine, the next workout aims again." | `cannotReach` |
| `counting` | "You changed how this weight is counted, ..." | `counting` |
| `again` | "Set 2 fell short in the previous workout, so it aims again for 10." | `again` |
| `extra` | "Set 1 gets an extra rep so the total beats previous." | `extra` |
| `held` | "Set 3 came after a long rest in the previous workout, so it is not raised." | `held` |
| `catchUp` | "Sets 2 and 3 aim for up to 2 extra reps to reach the target." | `catchUp` |
| `liftUp` | "Set 3 reached the top of its range, so it moves up to 40 kg." | `liftUp` |

These are all 12 kinds of today, and every one has a key, so no tip is without an X. The last five speak about some sets only. A `switch` with no default in `tipKey` makes the type check fail when a new kind has none. "Back after 8 weeks" stays closed, and "Back after 7 weeks" next year shows again.

**X4. Where it is kept.** `trackerPrefsStore.ts`: `closedTips: Record<string, string[]>`, by exercise id, at most the 5 newest keys for each. Actions `closeTips(exerciseId, keys)` and `openTips(exerciseId, keys)`. It is in the backup (`backupFormat.ts`). A bad saved value is read as empty (`cleanClosedTips`).

**X5. New small file `src/tracker/lib/tipClose.ts`, PURE:** `tipKey(w: Why, t): string`, `splitTips(why, closed): { open: Why[]; closed: Why[] }`, `cleanClosedTips(v): Record<string, string[]>`, `withClosed(list, keys): string[]`.

**X6. The "i".** `boxWhy` gets `closedTips: boolean` in place of `canSwitch`. Today a reason about some sets only (the last five kinds) waits behind the "i"; that stays. So `showI` is true when a tip is closed, or when a reason about some sets waits. A tap on the "i" opens everything: the closed tips (`openTips`) and the waiting reasons (`showWhy`, a state of the card, as today). The X closes everything that is open: `closeTips` for the tips, and `showWhy` goes to false. The X and the "i" stand together in one case only: a tip is open and a reason about some sets still waits (picture P4: the step-back tip with its X, and the "i" for "Set 1 gets an extra rep ..."). A tap on the "i" then leaves only the X. For a closed tip the look is `seen`: accent colour, still, no pulse; a waiting reason looks as today.

**X7. The Switch button.** "Switch to Assisted Pull-Up" stands directly under its open tip, no longer behind the "i". When the tip is closed, the button is closed with it.

**X8. The X itself, and how an iPhone reaches it.** On an iPhone, a control inside an accessible block cannot be reached or found. So the box is a plain `View` with no label and no press. Inside it stand two text blocks, and the controls stand beside them, never inside:

| Piece | Accessible | Name for tests | Spoken |
|---|---|---|---|
| Totals block: head, done line (the bar stands under it, hidden from a screen reader) | yes, one block | `target-box-<exercise name>` | "Target ... . Total of all sets: ..." as today, without the tips |
| Tip block: the words of the open tips | yes, one block | `target-reason-<exercise name>` | the tips |
| X, right of the tip block, at its first line | a button | `target-tip-close-<exercise name>` | "Close this tip" |
| "i", beside the totals block, on the line of the done words (X10) | a button | `target-tip-open-<exercise name>` | "Show the tip again" |
| Switch button, under the tip block | a button | as today | "Switch to ..." |

When the box has no totals, the tip block is its first line (`headIsNote`), and this block has the name `target-box-<exercise name>` and says "Target ... ." before the tip, so a phone test still finds the box. The X: `Icon` name `close` (as in `HoldTimerSheet.tsx`), size 16, colour `color.inkMuted`, touch area 48 x 48 dp (`hitSlop`), pressed opacity 0.6, a light tap (`tap()`).

**X9. No question before closing.** It is easy to undo with the "i".

### Four repairs from the pictures (25 December 2026)

The 14 pictures of run 51767855143 showed four small faults. Each repair belongs to the part that it names.

**W8 (part 1). The done line breaks only at the "·".** In P2 the word "go" stood alone on a line ("2,835 kg to / go"). New in `kgTarget.ts`, pure: `glueParts(s: string): string`: split at " · ", put a no-break space (`NBSP`) for each space inside a part, join with `${NBSP}· `. `liveBoxLine` uses it for `words`, with the same result as today. `ExerciseLogCard.tsx` draws `glueParts(kgLine.box.done)`. The spoken label keeps `kgLine.box.done` with normal spaces. A phone test that reads the drawn done line writes `.` for each space inside a part.

**W9 (part 1). One word: "target".** In P12 one row says "2,100 kg target" and the next "908 kg to beat". `kgToBeatLine` and `repsToBeatLine` in `kgTarget.ts` say `target` on every day: "908 kg target · +10% on previous", "45 reps target · +3 on previous", "45 reps target per side · +3 on previous". The names of the functions stay. The finish page keeps "Your number to beat next time.": it speaks about the next workout, not about a target.

**X10 (part 2). The head keeps the full width.** In P4 the "i" took room beside the head, so the head broke in the middle. The "i" stands on the right of the done line, not of the head. The done line is the last line of the totals block, so: a plain `View` holds the totals block (head and done line, `flex: 1` not needed) and the "i"; the "i" is `position: 'absolute', right: 0, bottom: 0`; the done line gets `paddingRight: 32` while the "i" shows, and nothing when it does not. The bar moves out of the accessible block to directly under this `View`: it is hidden from a screen reader today, and it stays hidden. When the box has no done line (a finished line, or a note that leads the box), the "i" stands beside the first line as in X8. The "i" stays a sibling of the accessible block, never inside it. The icon inside the button has no name of its own (an iPhone hides it): every test reads `target-tip-open-*`.

**S12 (part 3). The page before the workout says what it shows.** In P13 the page says "6 exercises, pre-filled with your previous numbers.", but with the switch off its rows show only sets and reps. In `src/app/today.tsx`, with `suggestNext` false and Plus, both sentences end with T26: "6 exercises. Your previous numbers show when you start." With the switch on, and for a member without Plus, the sentence of today stays.

### Part 3: the switch (D4)

**S1. The setting.** `trackerPrefsStore.ts`: `suggestNext: boolean`, default `true`, action `setSuggestNext`. A saved blob without the key reads `true`; `merge` accepts only a boolean. No new `version`. It is in the backup list `'forgeai-tracker-prefs'`. An older app ignores the key.

**S2. One gate.** `targetStore.ts` gets `export function suggestionsOn(): boolean { return canUseNow('weightSuggestions') && useTrackerPrefs.getState().suggestNext !== false; }`. It replaces `canUseNow('weightSuggestions')` in `loadTargets`, `preloadTargets`, `seedTargets` and the plan subscription. The same reload runs from `useTrackerPrefs.subscribe` when `suggestNext` changed, so an open workout follows at once. When the kept answer is right again (the switch on and off at once), `loadTargets` drops the reading that is still on its way, so no Target comes in late.

**S3. The rows show the previous numbers, and nothing else.** With no Target, `fillForSet` still suggests today: after a tick, `sameSetOf` (`lib/sameSetHint.ts`) scales the next set ("11 done after 10" turns 9 into 10), and without it the row copies the row above. Both are wrong when the switch is off. So `fillForSet` reads `useTrackerPrefs.getState().suggestNext === false` and gives it to `baseFillForSet` as a 4th argument `previousOnly`. With `previousOnly`, a working row that has its own previous set returns that set: weight and reps, or seconds, or metres. One thing above it can move its weight, never its reps. **Another weight on a set above** (`weightFromAbove`, for `weight_reps` and `weighted` only): when the previous sets had one weight, from that set down to this row, and the nearest working row above with a weight that the member typed or ticked holds another weight, the row takes that weight and keeps its own previous reps. Previous 60 kg x 10, 9, 8 and set 1 done at 65 kg: sets 2 and 3 show 65 x 9 and 65 x 8, because a member who changed the weight does not go back to the old one. Sets with different previous weights (a pyramid: 60, 70, 80) keep their own. A warm-up, a drop set and an open row that only shows its numbers give nothing. More or fewer reps above change nothing. This stands after the rule of the plan's own numbers (a trainer's plan stays) and before `mineOff`. A row with no previous set copies the row above, as today. A machine of another routine still asks for its weight, as today. Warm-up and drop rows: no change. A card that was swapped in with "Use my <old move> numbers" (R-750) has no previous set; its carried numbers count as its own here, so they are not scaled either. The card adds `suggestNext` to the inputs of its `rows`, and `workoutPresence.ts` sends again when `suggestNext` changes (beside the settings it watches already). So the watch, the notification card and the "Done" of a rest show the same numbers.

**S4. The box with only Previous.** `previousPlan(previousSets, workingSets, logType)` in `kgTarget.ts` returns a `KgPlan` with `previousOnly: true`; `sets` are `previousOnCard(previousSets, workingSets)`: new and pure in `kgTarget.ts`, the first N working sets of the previous workout, drops left out, N = the working rows on the card. It serves this box only; with the switch on, Previous is the whole previous workout, as today. `total` and `last` are their sum, and `lastFor` (the number of rows) is set when the previous workout had more sets (T17, T18). Beside `lastFor`, `setDiffWords` says no "1 set fewer". It is in reps for a move with no kilos, and null for holds, distance, assisted moves, added weight on a body-weight move, a first time, an easy week and a corrected past workout. `liveBox`, `kgLiveLine` and `repLiveLine` read `previousOnly` for the words in "Every word".

**S5. When the card shows it.** `target == null`, and the workout is live, and `suggestNext` is false with Plus. He has not answered question 1 (25 December 2026), so B is built: Plus only. The condition stands in ONE small pure function, `previousBoxFor(hasPlus: boolean, suggestNext: boolean): boolean` in `kgTarget.ts`, so that his answer A changes one line there. The sentence T26 of S12 reads the same function. The card asks through `previousBoxOnCard(hasPlus, suggestNext, card)`: a machine or a cable whose previous sets are another routine's (`prevElsewhere`) has no box, because its rows ask for the weight. While a Target is still being read with the switch on, nothing shows: no flicker.

**S6. Before the workout.** `getTodaysWorkoutWithTargets` and `getTargetsForPlanDay` do not read the store of S2. With `suggestNext` false they return each Target through `offTarget(t)` (new, `progression.ts`): `{ ...t, free: true, off: true, action: t.action === 'start' ? 'start' : 'hold', version: null, tipNumbers: undefined, change: null, dropNote: undefined, setGoals: [], repGoal: null, reason: '' }`. The action must change too: with only `change: null`, the AI coach would still read "increase". The list must stay, because "See exercises" draws its rows and its Start from it. Distance work and timed cardio (`t.free` already) never had a Target: `offTarget` gives them back unchanged, so they still say "Time and distance". `targetLine` reads `off` before `free`: "3 sets · 8–12 reps", "3 sets" for a hold.

**S7. Profile "Next".** `goalParts` in `todayGoal.ts`: for `t.off` with previous sets, `planned` and `last` are both the previous sets, `counted` is true. The goal is then the previous total, counted with the body weight of the previous day on both sides. Its line is the one that exists for an equal goal. In an easy week `planned` is `previousOnCard(last, targetSets)`, the sets that the workout has, so the note "This is an easy week, so the goal is lower." stays true. An exercise with no previous sets stays "not counted", as with the switch on.

**S8. The AI coach.** `src/ai/tools.ts`, before the `t.free` branch: `t.off ? \`suggestions are off in Settings: ${targetLine(t)}\``, and `last` is given as on other days (its `t.free` test becomes `t.free && !t.off`); `action: t.off ? 'none' : t.action`. `src/ai/localCoach.ts`: the filter becomes `!t.free || t.off`. The coach's card reads a saved copy of the Target, so `off` must travel with it: `src/components/chat/payload.ts` (`PlanTargetView` gets `off?: true`; the parser copies it beside `free`), and `src/components/chat/cards/WorkoutPlanCard.tsx` writes `targetLine(line)` alone for `off`: "3 sets · 8–12 reps", never "Target: 3 sets · 8–12 reps · 3 sets", with no badge. The line under the card's title loses " · overload targets" when no exercise has a Target. `docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md` gets one line in the same commit.

**S9. Settings.** `NextWeightCard` in `WorkoutPrefsCard.tsx`: a `ToggleRow` is the first row of the card that holds "Weight step" and "Reps to aim for", `testID="workout-prefs-suggest-next"`. **Both rows stay visible when the switch is off** (D28: "Reps to aim for" stays as it is; the switch only stands above the two rows). "Reps to aim for" still sets the range that shows before a workout. "Weight step" waits, and the caption says so (T12). "Easy weeks" stays. A member without Plus sees the row off, with the Plus line as its caption; a tap calls `explainLocked('weightSuggestions', ...)` as on the card, and nothing is saved.

**S10. An easy week with the switch off.** The plan still gives half the sets (`easySets` in the store does not need a Target). The rows show previous numbers. No box.

**S11. The phone widget.** `beatLine` in `src/tracker/phone/widgets.ts` leaves out every `free` Target, so with the switch off all its lines would vanish. Before that test: `t.off` with a previous set gives T25, the previous numbers alone. The other rules of `beatLine` stay (no line for body weight, a hold or a first time). `NextWeightCard` calls `refreshWidgets()` when the switch changes, as the weekly goal does.

## Every word

| Id | Where | Words |
|---|---|---|
| T1 | Head, weight up | `New weight 105 kg · Target 3,150 kg` (dumbbells: `New weight 22.5 kg each · Target 608 kg`) |
| T2 | Head, step back | `Lighter weight 35 kg · Target 840 kg` |
| T3 | Under T1 and T2 | `TOTAL OF ALL SETS: 0 kg done · 3,150 kg to go` |
| T4 | Tip, weight up | `You reached 12 reps on every set, so the weight goes up. It is normal to do fewer reps at a heavier weight.` Some sets: `You reached 12 reps on sets 1, 2 and 3, so the weight goes up. ...` |
| T5 | Tip, a heavier rack weight that was not earned | `The weight is heavier. It is normal to do fewer reps at a heavier weight.` |
| T6 | Tip, step back | `You did under 8 reps in 2 workouts in a row, so the weight goes down.` |
| T7 | See exercises | On its own line above the heading `New weight 105 kg` (or `Lighter weight 35 kg`), under the heading `3,150 kg target`. Every other day too: `908 kg target · +10% on previous`, `45 reps target · +3 on previous` |
| T8 | X, spoken | `Close this tip` |
| T9 | "i", spoken | `Show the tip again` |
| T10 | Settings, title | `Suggest my next weight and reps` |
| T11 | Settings, on | `Each exercise shows the weight and the reps to aim for.` |
| T12 | Settings, off | `Each exercise shows only your previous numbers and your previous total. Weight step works again when you turn this on.` |
| T13 | Previous-only box | `TOTAL OF ALL SETS: Previous 1,620 kg`, under it `600 kg done · 1,020 kg to match`, past it `1,700 kg done · +80 kg on previous` |
| T14 | Previous-only box, all sets ticked | `Previous total beaten! +180 kg` and `Done 1,800 kg · Previous 1,620 kg`; `Previous total matched`; else `Done 1,500 kg · Previous 1,620 kg`. In reps: `Previous 55 reps`, `41 reps done · 14 to match` |
| T15 | Before a workout, switch off | `3 sets · 8–12 reps`; a hold `3 sets` |
| T17 | Previous-only box, fewer sets than in the previous workout | `Previous 800 kg for 2 sets`; one set: `for 1 set`; reps: `Previous 40 reps for 2 sets` |
| T18 | Previous-only box, all sets done, fewer sets | `Previous beaten for 2 sets! +80 kg` and `Done 880 kg · Previous 800 kg for 2 sets`; the same total: `Previous matched for 2 sets` |
| T21 | Tip, one workout far under the range | `Your range is 12-20 reps, so the weight goes down.` |
| T23 | Profile "Next", a goal under the previous total | a: `The weight goes up on 1 exercise, so you do fewer reps.` (`on 2 exercises`); b: `The weight goes down on 1 exercise.` |
| T26 | See exercises, switch off | `6 exercises. Your previous numbers show when you start.` (after a finished workout: `<name> · <line>. 6 exercises. Your previous numbers show when you start.`) |
| T25 | Phone widget, switch off | `Bench Press: previous 60 kg × 10` |

Kept word for word: "Back after 8 weeks, so a lighter start.", the version tips, "Previous total beaten!", "Previous total matched" (both only with the same number of sets, or more), "Target reached!", "Done: 1,560 of 1,800 kg · 240 kg less, fine for this workout", "First time · find a weight for 8–12 reps", the easy-week note.

**Help article `kg-to-beat-box`** (`deploy/panel/helpArticles.js`), each edit in the commit of its part. Part 1: `When the weight goes up, the target asks for fewer reps, so it can be lower than your previous total. ` becomes `When the weight goes up, the box shows the new weight and a target with fewer reps. When the weight goes down, it shows the lighter weight. `. Part 2: `Tap the box to see the suggested weight and why.` becomes `Tap the X to close a tip. The "i" brings it back.`. Part 3 adds to the article with "How the app picks your next weight": `Turn off "Suggest my next weight and reps" to see only your previous numbers and your previous total.`.

## Numbers

No number of the app changes in this plan. `examples.md` in this folder has the rows that the tests of parts 1 to 3 read, with the numbers of today. The rule for the reps, its tips and the coach's answers are the change `one-rule-best-of-three` (R-1155).

## Pictures (his yes to the look)

Real cloud pictures of the actual build on `lab/r1154-design`, part `u1154d`: 360 x 800 dp, dark, text size 1.0. One check run at his own 1.3, shown only where a line breaks badly. Every picture shows parts 1 to 3 only, with the numbers of today. (The bounce-back line and "fewer sets" with the switch on were P7 and P14 before the split; they are pictures of R-1155 now, and P7 and P14 show two states of parts 2 and 3.) All but P12 and P13 come from the fixture of "The phone test" with "Reps to aim for" on "Higher reps" (12 to 20).

| # | State | How the flow gets there | What to look at |
|---|---|---|---|
| P1 | A normal day | Lateral Raise | "Previous 430 kg · Target 460 kg", the card as it is today, for the comparison |
| P2 | New weight day, tip open | Barbell Bench Press | "New weight 52.5 kg · Target 2,835 kg", the heading on the done line, the X |
| P3 | New weight day, dumbbells | Dumbbell Curl | "New weight 22.5 kg each · Target 1,080 kg" wraps only at the "·" |
| P4 | Lighter day, a tip open and a reason waiting | Barbell Squat | "Lighter weight 55 kg · Target 2,035 kg", its tip with the X, and the "i" for the reason about set 1 |
| P5 | A long tip with the X, the Switch button under it | Pull Up | The height of the card |
| P6 | The same, tip closed | tap the X | The "i"; the sets move up |
| P7 | The same day after a tap on the "i" | Barbell Squat, tap the "i" | Both reasons open, one X, no "i" |
| P8 | Settings, switch on | the page "How the app picks your next weight" | Weight step and Reps to aim for under it |
| P9 | Settings, switch off | tap the switch | **The two rows stay**; the caption changes |
| P10 | The card with the switch off, one set ticked | Barbell Row, tick set 1 | "Previous 1,520 kg", the bar, "to match", set 2 stays at 13 |
| P11 | The same, all sets ticked | tick sets 2 and 3 | The green words |
| P12 | See exercises, a new weight day | the demo routine, before the import: the first steps of `uat-rel-r957.yaml`, then scroll to `^New weight .*` | The new weight on its own line above the heading, the total under it |
| P13 | See exercises, switch off | the same list | Sets and range for each exercise, for example "3 sets · 8–12 reps", and Start |
| P14 | Switch off, fewer sets than before | Lateral Raise, set 3 removed through "Change set type", "Remove set" | "Previous 290 kg for 2 sets" and "0 kg done · 290 kg to match" |

**The smallest code for these pictures.** The lab branch is never merged; each part is built again on its own branch.

| Step | Code, and nothing more | Pictures |
|---|---|---|
| L1 | Part 1 as it is in tasks 1.2 and 1.3: `weightDay`, the 4th argument of `liveBox`, `titleOn`, `spokenBox`, `weightDayLine`, T4 to T7 in `kgTarget.ts`; T6 and T21 in `progression.ts`; the two components. Not W7 | P1 to P3, P12, and the head of P4 |
| L2 | `tipKey` and `splitTips` in `tipClose.ts`; the two text blocks, the X, the "i" and the Switch button of X8 in `ExerciseLogCard.tsx`. The closed keys are a `useState<string[]>([])` of the card. No store, no backup | P4 to P7 |
| L3 | `suggestNext` and `setSuggestNext` in `trackerPrefsStore.ts`; `suggestionsOn` in `targetStore.ts` (S2); `previousOnly` in `fillForSet` (S3); `previousOnCard`, `previousPlan` and T13, T14, T17 in `kgTarget.ts`; the `ToggleRow` (S9); `offTarget`, `targetLine` and the two readers in `coachTargets.ts` (S6). Not the backup, Profile, the AI coach or the widget | P8 to P11, P13, P14 |
| L4 | The fixture, `part_u1154d` (a copy of `part_u951` without the life events) and one flow `qa/uat-lab-r1154.yaml` with the steps of the flows a and b, and a picture at each state | all |

## The phone test (part `u1154`)

**Fixture `qa/fixtures/qa-r1154.csv`**, the same 14 columns as `qa-r951.csv`, 4 workouts of one hour that start at 6:10: "R1154 A" on 1 Nov 2026, "R1154 B" on 4 Nov, "R1154 C" on 7 Nov, "R1154 D" on 10 Nov. `dated_hevy qa-r1154.csv 2026-11-15` moves them to the phone's day. Every row is `"normal"`, set numbers 0, 1, 2.

| Exercise title in the file | A | B | C | D |
|---|---|---|---|---|
| `Pull Up` (no weight) | 5, 4, 3 | 5, 4, 3 | 5, 4, 3 | 5, 4, 3 |
| `Bench Press (Barbell)` | none | none | 50 kg × 18, 18, 18 | 50 kg × 20, 20, 20 |
| `Squat (Barbell)` | none | none | 60 kg × 11, 11, 11 | 60 kg × 11, 11, 11 |
| `Bent Over Row (Barbell)` | none | none | 40 kg × 16, 16, 15 | 40 kg × 13, 13, 12 |
| `Bicep Curl (Dumbbell)` | none | none | 20 kg × 18, 18, 18 | 20 kg × 20, 20, 20 |
| `Lateral Raise (Dumbbell)` | none | none | 10 kg × 14, 13, 13 | 10 kg × 15, 14, 14 |

The squat must stand at 11 reps, not at 9: with a best under 10 in a range of 12 to 20, the rule of one workout ("Your range is 12-20 ...") answers first, and the words of flow a would never show.

The flow sets "Reps to aim for" to "Higher reps", so every range is 12 to 20. The names in the app are "Pull Up", "Barbell Bench Press", "Barbell Squat", "Barbell Row", "Dumbbell Curl" and "Lateral Raise" (`src/db/seed/exercises.ts`). Numbers worked out by hand: bench 52.5 kg × 18, 18, 18 = 2,835 kg; squat 55 kg × 13, 12, 12 = 2,035 kg over 1,980 kg (the extra rep of today); curl 22.5 kg × 16, 16, 16 = 1,080 kg over 1,200 kg; raise 10 kg × 16, 15, 15 = 460 kg over 430 kg. With the switch off: row 13, 13, 12 = 1,520 kg, raise with 2 sets 290 kg.

**Flow `qa/uat-rel-r1154-a.yaml`.** It starts with the import of `qa/uat-rel-r951.yaml`, copied from `- runFlow: sub-back-to-tabs.yaml` down to the check of the imported count, with `qa-r951` written as `qa-r1154` and `2` workouts as `4`. Then:

```yaml
- runFlow: sub-back-to-tabs.yaml
- runFlow:
    file: sub-settings-page.yaml
    env:
      PAGE: "How the app picks your next weight"
- scrollUntilVisible:
    element:
      id: "workout-prefs-card-reps-to-aim-for-change"
    timeout: 20000
- takeScreenshot: rel-r1154-01-settings-on
- tapOn:
    id: "workout-prefs-card-reps-to-aim-for-change"
- extendedWaitUntil:
    visible: "Higher reps"
    timeout: 15000
- tapOn: "Higher reps"
- runFlow: sub-back-to-tabs.yaml
- tapOn:
    text: "^Workout$"
    index: 0
- runFlow: sub-open-body-row.yaml
- scrollUntilVisible:
    element: "Start empty workout"
    timeout: 20000
- tapOn: "Start empty workout"
- runFlow:
    file: sub-uat-r439-add.yaml
    env:
      SEARCH: "barbell bench press"
      EX: "Barbell Bench Press"
# Part 1: the new weight leads the head; the heading stands on the done line.
- runFlow:
    file: sub-find.yaml
    env:
      FIND: "^New.weight.52[.]5.kg.· Target.2,835.kg$"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^TOTAL OF ALL SETS: 0.kg.done.· 2,835.kg.to.go$"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^You reached 20 reps on every set, so the weight goes up[.] It is normal to do fewer reps at a heavier weight[.]$"
- takeScreenshot: rel-r1154-02-new-weight
- runFlow:
    file: sub-uat-r439-add.yaml
    env:
      SEARCH: "barbell squat"
      EX: "Barbell Squat"
- runFlow:
    file: sub-find.yaml
    env:
      FIND: "^Lighter.weight.[0-9.]+.kg.· Target.[0-9,]+.kg$"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^You did under 12 reps in 2 workouts in a row, so the weight goes down[.]$"
- takeScreenshot: rel-r1154-03-lighter-weight
- runFlow:
    file: sub-uat-r439-add.yaml
    env:
      SEARCH: "pull up"
      EX: "Pull Up"
# Part 2: the X closes the tip, the "i" brings it back.
- scrollUntilVisible:
    element:
      id: "target-tip-close-Pull Up"
    centerElement: true
    timeout: 20000
- takeScreenshot: rel-r1154-04-tip-open
- tapOn:
    id: "target-tip-close-Pull Up"
- extendedWaitUntil:
    visible:
      id: "target-tip-open-Pull Up"
    timeout: 5000
- assertNotVisible: "^Under 12 reps for 4 workouts.*"
- takeScreenshot: rel-r1154-05-tip-closed
- tapOn:
    id: "target-tip-open-Pull Up"
- extendedWaitUntil:
    visible: "^Under 12 reps for 4 workouts.*"
    timeout: 5000
- tapOn:
    id: "target-tip-close-Pull Up"
# D20, his case of 12 December: a tick on the exercise at the bottom moves the border there.
- runFlow:
    file: sub-uat-tick.yaml
    env:
      WHO: "Pull Up set 1"
- extendedWaitUntil:
    visible: "Pull Up, doing now.*"
    timeout: 5000
- takeScreenshot: rel-r1154-06-doing-now
- runFlow: sub-uat-r576-discard.yaml
```

**Between flow a and flow b** part `u1154` closes the app for real and opens it again, as part `u951` does: the home key, `am kill`, the app's icon. The sub flow `xc-sub-reopened.yaml` of `u951` needs an open workout, and flow a discarded its workout, so flow b starts with the same wait for an app without one.

**Flow `qa/uat-rel-r1154-b.yaml`** (after flow a on the same phone). It first proves "The next workout" of the spec, also after the app was closed: flow a closed the tip of Pull Up, and it is still closed (picture `rel-r1154-09-tip-stays-closed`). Then part 3. Picture 08 is taken before set 2 is ticked, so that it shows one set done.

```yaml
# As in xc-sub-reopened.yaml, for an app with no workout open.
- tapOn:
    text: "Wait"
    optional: true
- extendedWaitUntil:
    visible: "^Profile$"
    timeout: 120000
    optional: true
- runFlow: sub-back-to-tabs.yaml
# ---------------------------------------------------------------- the next workout: the closed tip stays closed
- tapOn:
    text: "^Workout$"
    index: 0
- runFlow: sub-open-body-row.yaml
- scrollUntilVisible:
    element: "Start empty workout"
    direction: DOWN
    timeout: 20000
- tapOn: "Start empty workout"
- runFlow:
    file: sub-uat-r439-add.yaml
    env:
      SEARCH: "pull up"
      EX: "Pull Up"
- scrollUntilVisible:
    element:
      id: "target-tip-open-Pull Up"
    direction: DOWN
    centerElement: true
    timeout: 20000
- assertNotVisible: "^Under 12 reps for 4 workouts.*"
- takeScreenshot: rel-r1154-09-tip-stays-closed
- runFlow: sub-uat-r576-discard.yaml
- runFlow: sub-back-to-tabs.yaml
# ---------------------------------------------------------------- the switch off; both rows under it stay (D28)
- runFlow:
    file: sub-settings-page.yaml
    env:
      PAGE: "How the app picks your next weight"
- runFlow:
    file: sub-see-id.yaml
    env:
      FIND: "workout-prefs-suggest-next"
# in-view: the step above brought the switch onto the screen
- tapOn:
    id: "workout-prefs-suggest-next"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^Each exercise shows only your previous numbers and your previous total[.].*"
- runFlow:
    file: sub-see-id.yaml
    env:
      FIND: "workout-prefs-card-weight-step-change"
- runFlow:
    file: sub-see-id.yaml
    env:
      FIND: "workout-prefs-card-reps-to-aim-for-change"
- takeScreenshot: rel-r1154-07-settings-off
- runFlow: sub-back-to-tabs.yaml
# ---------------------------------------------------------------- a workout with the previous numbers alone
- tapOn:
    text: "^Workout$"
    index: 0
- runFlow: sub-open-body-row.yaml
- scrollUntilVisible:
    element: "Start empty workout"
    direction: DOWN
    timeout: 20000
- tapOn: "Start empty workout"
- runFlow:
    file: sub-uat-r439-add.yaml
    env:
      SEARCH: "barbell row"
      EX: "Barbell Row"
- runFlow:
    file: sub-find.yaml
    env:
      FIND: "^TOTAL OF ALL SETS: Previous.1,520.kg$"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^0.kg.done.· 1,520.kg.to.match$"
- assertNotVisible: ".*Target.*"
- runFlow:
    file: sub-uat-tick.yaml
    env:
      WHO: "Barbell Row set 1"
- runFlow:
    file: sub-find.yaml
    env:
      FIND: "^520.kg.done.· 1,000.kg.to.match$"
- takeScreenshot: rel-r1154-08-off-one-set
# Set 2 keeps its own previous number after the tick: no suggestion.
- runFlow:
    file: sub-uat-r454-hint.yaml
    env:
      EX: "Barbell Row"
      N: "2"
      KG: "40"
      REPS: "13"
- runFlow: sub-uat-r576-discard.yaml
- runFlow: sub-back-to-tabs.yaml
# ---------------------------------------------------------------- the switch on again
- runFlow:
    file: sub-settings-page.yaml
    env:
      PAGE: "How the app picks your next weight"
- runFlow:
    file: sub-see-id.yaml
    env:
      FIND: "workout-prefs-suggest-next"
# in-view: the step above brought the switch onto the screen
- tapOn:
    id: "workout-prefs-suggest-next"
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^Each exercise shows the weight and the reps to aim for[.]$"
- runFlow: sub-back-to-tabs.yaml
```

**Flow `qa/uat-rel-r1154-c-before.yaml`** (part 3, runs before flow a, on the demo routine, because the import of flow a replaces the demo). Switch off, Workout, "See exercises": the sentence T26, a row "3 sets · 8–12 reps", no "target", the picture `rel-r1154-10-see-exercises-off`, the Start button is there. Then the switch goes on again. This is the picture of task 3.8.

**iPhone, in `qa/ios-r951-active.yaml`,** after the picture `ios-r951-01-box-and-doing-now-${TAG}`. The demo history of this flow has an exercise whose weight goes up (its own comment, run 48480412647), so a tip is there. This is read from a comment, not seen: the try-out round of task 2.5 proves it. The new weight-day words also change line 100 of this flow: `'.*(Total of all sets: (Previous [0-9,]+.(kg|lb|reps) . )?target [0-9,]+.(kg|lb|reps)|(New|Lighter) weight [0-9.]+.(kg|lb)( each)? . target [0-9,]+.(kg|lb)[.] Total of all sets: [0-9,]+.(kg|lb) done).*'`.

```yaml
- scrollUntilVisible:
    element:
      id: "target-tip-close-.*"
    centerElement: true
    timeout: 30000
- tapOn:
    id: "target-tip-close-.*"
- extendedWaitUntil:
    visible:
      id: "target-tip-open-.*"
    timeout: 5000
- takeScreenshot: ios-r1154-tip-closed-${TAG}
- tapOn:
    id: "target-tip-open-.*"
- extendedWaitUntil:
    visible:
      id: "target-tip-close-.*"
    timeout: 5000
- scrollUntilVisible:
    element: '.*, doing now\. Open its history and how-to$'
    direction: UP
    centerElement: true
    timeout: 30000
```

The last step goes back up: the tip can stand on a card further down, and the check after Home and back reads ", doing now".

## Source of truth and refresh

| Data | Source | How a screen gets it |
|---|---|---|
| The goals of the sets | `computeProgressionTarget`, from the workouts on the phone | Planned when a workout opens, when its cards change, when the switch changes |
| The switch, the closed tips | `trackerPrefsStore`, on the phone | At once; in the backup |
| The numbers of the watch and the notification | the phone's rows (`fillForSet`) | Sent again when the Targets change |

## Android and iPhone

The same shared code. Nothing looks or works differently. The Android watch and the notification follow the phone. The Apple Watch app gets its numbers from the same presence data where it exists.

## User states

| State | What applies |
|---|---|
| New member, first time on an exercise | "First time · find a weight for 8–12 reps", as today. Switch off: no box and no line |
| Member with history, or imported history | The whole plan. An imported workout counts like any other |
| Plus, free month, gym plan | The switch works |
| No Plus, or Plus ends during a workout | Suggestions go away at once, as today. The switch keeps its saved value for later; with the saved value off, the rows show the previous numbers alone (S3) |
| A workout is open while the app is updated | Ticked sets and open rows keep their numbers; the words of the box change. Nothing that was typed changes |
| The app is closed in the middle of a workout | The switch and the closed tips are saved; the workout opens as it was |
| New phone, restore of a backup | The switch and the closed tips come back. An old backup without them: switch on, no closed tip |
| An old backup, from before the switch, restored on a phone in use | The switch keeps the value of this phone, and the closed tips become empty: every tip shows again. That is fine; no code for it |
| Kilos or pounds | The words use the member's unit |
| Offline, signed out, no gym, paused | The same: nothing here needs a network, an account or a gym |
| A past workout is corrected | No Target and no box of part 3, as today |

## Impact map

The impact scan was not run (the laptop stays quiet tonight). Task 0.2 runs it. This table comes from reading the code.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `kgTarget.ts` (head, tips) | See exercises (`ExerciseKgRow.tsx`) | still works: See exercises | test/tracker/r957TotalEverywhere.test.ts; qa/uat-rel-r957.yaml |
| `progression.ts` through `getTodaysWorkoutWithTargets` | Up next | still works: Up next | test/db/targetsReal.test.ts |
| `getTodaysWorkoutWithTargets` | the start page | still works: the start page | qa/uat-rel-r957.yaml; test/tracker/r1154Switch.test.ts |
| `getTodaysWorkoutWithTargets` (`src/tracker/phone/widgets.ts`) | the phone widgets | still works: the phone widgets | test/tracker/r320Widgets.test.ts (switch on: the line of today; switch off: T25) |
| `progression.ts` through `todayGoal.ts` | Profile "Next" | still works: Profile Next | test/tracker/r499NextGoal.test.ts; test/db/r138KgToBeat.test.ts |
| `beatRows`, `fillForSet` | the watch and the notification card (`workoutPresence.ts`, `liveCard.ts`) | still works: the watch and the notification card | test/db/r688LiveTotalReal.test.ts; qa part u951 |
| `fillForSet` (read by `restDoneRun.ts`, not edited) | the "Done" of a rest | still works: the "Done" of a rest | test/tracker/r1154Switch.test.ts (switch off, row 73: "Done" saves 9 reps, as the row shows) |
| `targetsMet.ts` | the finish page, "Every target met." | still works: the finish page | test/db/finishReal.test.ts; qa/uat-rel-r673-every-target-met.yaml |
| `previousPlan`, `offTarget` | import from another app | still works: import | test/db/f350PreviousReal.test.ts |
| `toEasyTarget` | an easy week | still works: an easy week | test/tracker/r660EasyWeek.test.ts; qa/uat-rel-r673-f-easy-week.yaml |
| `computeAt`, Rule 2 | the weight goes up or down | still works: when the weight goes up or down | test/tracker/r660StepUp.test.ts; qa/uat-rel-r791-b-target.yaml |
| `computeAt`, B1 and assisted | body-weight and assisted moves | still works: body-weight and assisted moves | test/tracker/r698Repeats.test.ts; qa part u698 |
| `holdTarget` | timed exercises | still works: timed exercises | test/tracker/r698Repeats.test.ts; test/tracker/progression.test.ts |
| the card | supersets and the doing-now border | still works: supersets and the border | test/tracker/r951ActiveWorkout.test.ts; qa/uat-rel-r951.yaml |
| a saved open workout | the app update | still works: a workout that is open during the update | test/db/pauseWorkoutReal.test.ts; qa/uat-rel-r951-b.yaml |
| `trackerPrefsStore.ts`, `backupFormat.ts` | backup and restore | still works: backup and restore of settings | test/backup/backupRoundTrip.test.ts; test/backup/backupCoverage.test.ts |
| `getTodaysWorkoutWithTargets` | the AI coach (`src/ai/tools.ts`, `src/ai/localCoach.ts`) | still works: the AI coach | test/ai/auditC3Coach.test.ts; test/tracker/progression.test.ts (the coach's card, `parseWorkoutPlan`) |
| goals from the routine row | a plan that a trainer or gym made | still works: a gym plan by a trainer | test/db/targetsReal.test.ts |
| `onLbRack`, `WeightFmt` | kilos and pounds | still works: kilos and pounds | test/tracker/r660Units.test.ts |
| shared code | the iPhone app | still works: iPhone | qa/ios-r951-active.yaml; qa/ios-full-workout.yaml |
| the choice "Previous numbers" (F350) | "Same routine" | still works: "Same routine" | test/db/historyScopeReal.test.ts; test/db/f350PreviousReal.test.ts |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Member with Plus, switch on | Parts 1 and 2 | Close a tip, bring it back, turn the switch off |
| Member with Plus, switch off | Previous numbers, the previous total and its bar | Turn it on again |
| Member without Plus | As today | The switch opens the Plus page |
| Member with an older app | As today | As today |
| Trainer, gym owner, staff, HQ | No change | As today |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The switch goes off or on during a workout | The member's watch and notification card | The same numbers as the rows on the phone | The phone sends them again | 2 seconds |
| The member closes a tip | nobody | nothing: tips are only on the phone card | not needed | not needed |
| The workout is finished | The trainer who gets shared workouts | The sets that were done | The next share, as today | As today |

## Risks

| Risk | Check |
|---|---|
| A phone test reads old words and goes red | Tasks 1.4, 2.5 and 3.6 name each flow; a try-out round on `lab/` comes first |
| A number changes although only words should | With the switch on, the whole `r660Pack` gives the same goals before and after each part (tasks 1.1 and 3.1) |
| An open workout changes under the member's fingers after the update | Only words change; the test "a workout that is open during the update" |
| Two changes in one workout file | F350 lands first; this branch is made again from main after it |
