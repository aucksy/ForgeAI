# R-698 example table (gates G1 and G3)

What the exercise card suggests for the next set today, for every history kind the card R-698 brief asked for, and
what an experienced coach would expect instead. Finding F227: "the next-set suggestion repeats last time instead of
adding one (again)". Revised after G2 round 2 (30 Nov 2026).

## How these answers were made

- **Engine columns (the line under the exercise name, the per-set goals, the box): run on the real engine.** A
  scratch script (outside the repo, not committed) loaded `apps/mobile/src/tracker/engine/progression.ts` and
  `apps/mobile/src/tracker/lib/units.ts` straight from a worktree with Node's type stripping, built each history
  below, and called the same functions the app calls (the progression rules, `toEasyTarget`, `fromOtherRoutine`,
  `targetFill`, `rowTargetFill`, `beatMode`, `targetLine`). 37 histories, each under kg and lb, normal week and easy
  week: 148 runs, all finished.
- **Row hints (the grey numbers in each set row): traced from the code**, because the store needs the app's
  installed packages, which the worktree did not have. The rule traced (`activeWorkoutStore.ts`, `rawFillForSet`
  line 1680): when the engine gives a fill, each row shows that set's goal; when the fill is empty, each row shows the
  same set from last time, and an extra row copies the nearest row above. So **"fill: none" means the rows show last
  time's numbers exactly.**
- Rows T1-T4 have no engine call at all (no Target is made); they are traced from the code and say so.
- **Rows added at G2 round 2** (the second table) are traced from the code, not run; each says "to run at G3" where
  the today column is not certain. Their "after" numbers are exact and are what the G3 test asserts.
- The numbers are made-up examples, not anyone's real workouts. Case 3a is shaped like the reported case (a
  body-weight squat, two sets far past the 20-rep limit, a harder version linked).

Settings unless a row says otherwise: today is Monday 30 Nov 2026, kg, easy week off, "Previous values" set to "Same
routine", body-weight switch on, a routine workout. Plus is switched off in the app today, so every member gets
Targets. "x" means "times": 60 x 8, 8, 8 is three sets of 8 at 60 kg. "Limit" is the rep count where the app stops
adding reps to a body-weight move (catalogue limit, or a guess from the name: 20 for an unknown name) or the hold time
where it stops adding seconds. "(box: reps)" means the card's bar counts reps, not kilos.

**Verdict key.** **REPEAT** = the rows show last time's numbers where a coach would add one (the F227 family, cause
A or B in the design note). **REPEAT (no Target)** = the same, because no Target is made (cause C). **WRONG** = a
wrong answer with a different cause, for a later card. **ok** = what a coach would expect. **by design** = repeats
on purpose and a promise says so. **guard** = right today; the test keeps it right after the build.

## The table

| # | History (last time) | Setting | Line under the name today | Rows today | A coach would expect | Verdict |
|---|---|---|---|---|---|---|
| 3a | Air Squat (reps only) 60, 40; limit 20; harder version Pistol Squat linked; routine plans 2 sets | kg and lb | "Bodyweight · try a harder version" (engine goals 40, 40; rule B2cap) | 60, 40 (fill: none) | 61, 41 (one more each), plus the tip | **REPEAT** |
| 3a-E | the same | easy week | "Easy week · Bodyweight · 1 set" | 40, 37 (two rows) | one set of 40 | WRONG (a later card) |
| 3b | the same, routine now plans 3 sets | kg and lb | "Bodyweight · try a harder version" | 60, 40, 40 (third row copies the row above) | 61, 41, 41, plus the tip | **REPEAT** |
| 3c | the same, logged as weight x reps at 0 kg | kg and lb | "Bodyweight · try a harder version" | 0 x 60, 0 x 40 | 61, 41, plus the tip (and reps only on screen: a later item) | **REPEAT** |
| 3d | Air Squat 60, 40; limit 20; no harder version linked | kg and lb | "Bodyweight · 60, 40" (box: reps) | 60, 40 (fill 60, 40) | 61, 41 | **REPEAT** |
| 3d-E | the same | easy week | "Easy week · Bodyweight · 1 set" | 57 (one row) | one set of 40, the same as with a harder move linked | WRONG (a later card) |
| 3e | Push-ups 25, 25, 25; limit 25; harder Decline Push-up | kg and lb | "Bodyweight · try a harder version" | 25, 25, 25 (fill: none) | 26, 26, 26, plus the tip | **REPEAT** |
| 3f | Push-ups 30, 28, 26 (past the limit 25); harder linked | kg and lb | "Bodyweight · try a harder version" (engine goals 26, 26, 26: under last time on sets 1 and 2) | 30, 28, 26 (fill: none) | 31, 29, 27, plus the tip; never 26 on a set that did 30 | **REPEAT** (and the engine's own goals sit under last time) |
| 3g | Push-ups 24, 22, 20 (under the limit) | kg and lb | "Bodyweight · 25, 23, 21" | 25, 23, 21 | 25, 23, 21 | ok |
| 3h | Pull-ups 16, 15, 15 (limit 15); harder Weighted Pull-up | kg and lb | "Bodyweight · try a harder version" | 16, 15, 15 (fill: none) | 17, 16, 16 (a coach would rather add 2.5 kg for 8-10: a later item; the tip offers it) | **REPEAT** |
| 3i | Pull-ups 15, 13, 11 | kg and lb | "Bodyweight · 15, 14, 12" | 15, 14, 12 | 15, 14, 12 (set 1 holds at the limit) | ok |
| 3j | Pull-ups with 10 kg added, 10 x 8, 8, 8; range 6-10 | kg | "10 kg, aim for 9" | 10 x 9, 9, 9 | 10 x 9, 9, 9 | ok |
| 3j-lb | the same, shown in lb (10 kg = 22 lb) | lb | "20 lb, aim for 9" | 20 lb x 9, 9, 9 | 22.5 lb x 9, 9, 9 (never a lighter load than was lifted) | WRONG (round 2; a later card) |
| 3k | Plank 60, 60, 60 s (hold limit 60 s); harder Side Plank | kg and lb | "Hold 1 min · try a harder version" | 60 s, 60 s, 60 s (fill: none) | 65 s on each, plus the tip | **REPEAT** |
| 3k-E | the same | easy week | "Easy week · Hold 1 min · 2 sets" | 60 s, 60 s | 2 sets at the same hold | ok |
| 3l | Pull-ups 5, 4, 3 for 4 workouts in a row (under the 8-12 range); easier Assisted Pull-up linked | kg and lb | "Bodyweight · try an easier version" (engine goals 6, 5, 4 with the reason "Under 8 reps for 4 workouts. Assisted Pull-up builds you up to it — then come back.") | 5, 4, 3 (fill: none) | 6, 5, 4 (the range and the tip are a later item) | **REPEAT** (the engine worked out +1 and the rows throw it away) |
| 3l-E | the same | easy week | "Easy week · Bodyweight · 2 sets" | 2, 1 | 2 sets of 4, 3 | WRONG (a later card) |
| 3m | Assisted Pull-up, 2.5 kg of help x 12, 12, 12 (all at the top) | kg | "Try it without help" (engine Target: still 2.5 kg of help x 8, because a harder move is linked, rule A2zero; with no harder move linked it is 0 kg x 8) | 2.5 kg help x 12, 12, 12 (fill: none) | no help x 8, 8, 8 in the rows, and a line that agrees | **REPEAT** (and the line and the Target disagree) |
| 3m-lb | the same, in lb | lb | "Assist 0.5 lb, aim for 8" (rule R2) | 0.5 lb help x 8 | no help x 8, the same answer as kg | WRONG (a later card) |
| 2a | Custom body-weight move 18, 16, 15 | kg and lb | "Bodyweight · 19, 17, 16" | 19, 17, 16 | 19, 17, 16 | ok |
| 2b | Custom body-weight move 25, 22, 20 (past the limit 20 an unknown body-weight name gets) | kg and lb | "Bodyweight · 25, 22, 20" (box: reps) | 25, 22, 20 | 26, 23, 21 | **REPEAT** |
| 2c | Custom cable move 15 x 12, 11, 10; range 10-12 | kg (lb 32.5 lb) | "15 kg, 12, 12, 11" | 15 x 12, 12, 11 | 15 x 12, 12, 11 | ok |
| 4a | Lateral Raise 8 x 14, 13, 12; range 12-15 | kg | "8 kg, 15, 14, 13" | 8 x 15, 14, 13 | 8 x 15, 14, 13 | ok |
| 4a-lb | the same weight shown in lb (17.6 lb, rounded to 20 lb) | lb | "20 lb, 12, 12, 11" | 20 lb x 12, 12, 11 | 17.5 lb x 15, 14, 13 | WRONG (a later card) |
| 4b | Lateral Raise 8 x 16, 15, 11 (two sets past the top) | kg | "8 kg, 16, 15, 12" | 8 x 16, 15, 12 | 8 x 16, 15, 12 | ok |
| 4b-lb | the same in lb | lb | "20 lb, 12, 12, 7" | 20 lb x 12, 12, 7 | 17.5 lb x 16, 15, 12 | WRONG (a later card) |
| 4c | Lateral Raise 8 x 15, 15, 15 (all at the top) | kg (lb 20 lb) | "10 kg, aim for 12" | 10 x 12, 12, 12 | 9 kg x 12, 12, 12 if the gym has it; else 8 kg x 16, 16, 16 | WRONG (a later card) |
| 4d | Lateral Raise 8 x 20, 18, 16 in the default 8-12 range | kg | "10 kg, 12, 11, 9" | 10 x 12, 11, 9 | 10 x 12, 11, 9 | ok (round 2's coach says right; round 1's said the 8-12 range is low: that stays with O-11 / F254) |
| 1a | Bench 60 x 8, 8, 8 | kg (lb 130 lb) | "60 kg, aim for 9" | 60 x 9, 9, 9 | 60 x 9, 9, 9 | ok |
| 1a-E | the same | easy week | "Easy week · 60 kg · 2 sets" | 60 x 5, 5 | 60 x 5, 5 | ok |
| 1b | Bench 60 x 12, 12, 10 | kg | "60 kg, 12, 12, 11" | 60 x 12, 12, 11 | 60 x 12, 12, 11 | ok |
| 1c | Bench pyramid 60 x 10, 70 x 8, 80 x 6; range 6-10 | kg and lb | "80 kg, aim for 7" (only the top set) | 60 x 10, 70 x 8, 80 x 6 (fill: none) | 60 x 10, 70 x 8, 80 x 7: the top row shows the goal the line names | **REPEAT** (the line says 7, the top row says 6) |
| 1d | Bench 60 x 8, 8, 8, routine now plans 4 sets | kg | "60 kg, 9, 9, 9, 8" | 60 x 9, 9, 9, 8 | 60 x 9, 9, 9, 8 | ok |
| 6a | Bench heavy day 80 x 6, 6, 5 in the heavy routine, light day 60 x 12, 12, 11 in another | Same routine | "80 kg, 7, 7, 6" | 80 x 7, 7, 6 | 80 x 7, 7, 6 | ok |
| 6b | the same two days | Any workout | "62.5 kg, aim for 8" (reads the newer light day) | 62.5 x 8, 8, 8 | 80 x 7, 7, 6 in the heavy routine | WRONG (a later card) |
| 5a | Bench new in Push B, done in Push A 60 x 8, 8, 8 | Same routine | "60 kg, aim for 9" with "New in this routine" | 60 x 9, 9, 9 | 60 x 9, 9, 9 | ok |
| 5b | Chest Press Machine new in Push B, done in Push A 50 x 10, 10, 9 | Same routine | "Pick a weight, 11, 11, 10" | blank weight x 11, 11, 10 | 50 x 11, 11, 10 | WRONG (a later card) |
| 5c | Push-ups new in Legs, done in Push A 20, 18, 16 | Same routine | "Bodyweight · 21, 19, 17" | 21, 19, 17 | 21, 19, 17 | ok |
| 5d | Never done anywhere | any | "First time, find a weight for 8-12 reps" | blank | blank | ok |
| 7a | Bench 80 x 8, 8, 7, then 7 weeks off | kg (lb 160 lb) | "72.5 kg, aim for 6" | 72.5 x 6, 6, 6 | 72.5 x 8, 8, 7 | WRONG (a later card) |
| 7b | Push-ups 22, 20, 18, then 7 weeks off | kg and lb | "Bodyweight · aim for 8" | 8, 8, 8 | 18, 16, 14 | WRONG (a later card) |
| 7c | Bench 80 x 8, 8, 7, 4 weeks ago | kg | "80 kg, 9, 9, 8" | 80 x 9, 9, 8 | 80 x 8, 8, 7 (after 4 weeks off a coach repeats) | WRONG (round 2, was "ok"; a later card) |
| 8a | Pushdown 40 x 12, 11, 10, then drops 25 x 12, 15 x 12 | kg | "40 kg, 12, 12, 11" | 40 x 12, 12, 11; drop rows 25 x 12, 15 x 12 | the same | ok (drop rows show last time by design) |
| 9a | Bench warm-ups marked: 40 x 10 (W), 60 x 5 (W), then 80 x 8, 8, 8 | kg | "80 kg, aim for 9" | warm-ups 40 x 10, 60 x 5; then 80 x 9, 9, 9 | the same | ok (warm-ups show last time by design) |
| 9b | Bench warm-ups typed as normal sets: 40 x 10, 60 x 5, 80 x 8, 8, 8; routine plans 3 sets | kg and lb | "80 kg, 11, 9, 9" | 80 x 11, 9, 9 | 80 x 9, 9, 9 | WRONG (a later card) |
| 9c | the same, routine plans 5 sets | kg and lb | "80 kg, 9, 9, 9, 8, 8" | 80 x 9, 9, 9, 8, 8 (the two warm-up rows become 80 kg working rows) | 40 x 10, 60 x 5, then 80 x 9, 9, 9 | WRONG (a later card) |
| T1 | Empty workout (not from a routine); the move was done last week, 60 x 8, 8, 8 | any setting | no line (no Target is made without a routine) | 60 x 8, 8, 8 (last time, from the history scope) | 60 x 9, 9, 9 | **REPEAT (no Target)**, traced from the code |
| T2 | Routine workout, a move added on the spot that the routine does not list; done last week 60 x 8, 8, 8 | Same routine | no line (the routine has no row for it) | 60 x 8, 8, 8 | 60 x 9, 9, 9 | **REPEAT (no Target)**, traced from the code |
| T3 | Plus switched ON (forced in the test), free member, routine workout, 60 x 8, 8, 8 last time | any | no line (Targets are a Plus feature once Plus is on) | 60 x 8, 8, 8 | (a product choice) | by design, traced from the code; today no member is in this state |
| T4 | A member who had saved the retired "Same folder" choice | Same folder (saved) | the same answers as "Any workout" (a saved Same folder reads as Any workout, `historyScope.ts` 289-290) | the same | the same | ok, traced from the code |
| C1 | Bench 60 x 8, 8, 8, then 60 x 7, 6, 6 twice (a stall, then a drop) | kg | not run yet (added at G2 round 1) | to run at G3 | 57.5 x 8, 8, 8 (cut now, not hold once more) | to run at G3 |
| C2 | Lateral Raise 4 kg x 15, 15, 15 (small move, the next step is a big share) | kg | not run yet | to run at G3 | 4 kg x 16, 16, 16 and on toward 20, then the smallest step at about 12 reps | to run at G3 |
| C3 | Bench, only 1 of 3 sets logged last time (60 x 8); the routine plans 3; a full session the week before (60 x 8, 8, 8) | kg | not run yet | to run at G3 | 60 x 9 on set 1; sets 2 and 3 from the last full session (60 x 9, 9), never invented | to run at G3 |

## Rows added at G2 round 2 (traced from the code; the G3 test runs them)

| # | History (last time) | Setting | Today | After this card (exact, H1 = a, H2 = a, H3 = a) | Verdict today |
|---|---|---|---|---|---|
| 3k-v | Plank 60, 75, 70 s (limit 60 s); harder Side Plank | kg | line "Hold 1 min · try a harder version" (one hold goal for the card: the shortest, 60 s); rows 60 s, 75 s, 70 s (fill: none) | rows 65 s, 80 s, 75 s; line "Hold 65, 80, 75 s · or try a harder version". H1 = b: 60 s, 75 s, 70 s, line "Hold 60, 75, 70 s · at the top for Plank" | **REPEAT** |
| 3k-nh | Plank 60, 60, 60 s; no harder move linked | kg | line "Hold 1 min"; reason "... Hold it there, or make it harder."; rows 60 s each | rows 65 s each; line "Hold 1 min 5 s"; reason W2h ("... 5 seconds more each, or make it harder.") | **REPEAT** |
| 3k-t | 3k, mid-workout: row 1 ticked | kg | the next row repeats the time above | ticked as shown at 65 s: row 2 hints 65 s. Typed 60 s: row 2 hints 60 s. Typed 45 s: row 2 hints 60 s (its own last time), never 45 s and never 65 s | (after-tick rule) |
| A1 | Assisted Pull-up, 0 kg of help x 12, 12, 12 (range 8-12); harder Pull-up linked | kg | A2zero fires again; line "Try it without help"; rows 0 kg help x 12, 12, 12 (fill: none); the engine's hidden Target is 0 kg help x 8 | rows 0 kg help x 13, 13, 13; line "No help · 13, 13, 13"; reason W9; Switch to Pull-up in the opened box. Never 8 | **REPEAT** (and a hidden drop to 8) |
| L1 | Bench 60 x 10, 80 x 8, 80 x 8 (a lighter first set at the top of its reps; range 6-10) | kg | row 1 hints 80 kg (the released `liftUp` rule) | exactly as today (the guard compares with today's run) | guard |
| L2 | 1c, but row 1 at 60 x 10 is at the top of its 6-10 range | kg | row 1 hints 60 x 10 (a pyramid has no fill, so `liftUp` never fires) | row 1 hints 60 x 10; never 80 kg | guard |
| P2 | Bench 5-step pyramid 60 x 10, 65 x 9, 70 x 8, 75 x 7, 80 x 6; range 6-10 | kg | fresh card: each row its own last-time set (80 row: 80 x 6); after ticking 75 x 7 as shown, the 80 row hints 75 kg | 60 x 10, 65 x 9, 70 x 8, 75 x 7, 80 x 7, before and after ticking the first four rows as shown | **REPEAT** (top row), and wrong after ticks |
| P3 | 1c, the member TYPES 80 kg in row 1 | kg | to run at G3 | rows 2 and 3 hint 80 x 7 (a typed weight that differs from the row's own last time carries down) | guard |
| P4 | Reverse pyramid 80 x 6, 70 x 8, 60 x 10; range 6-10 | kg | rows 80 x 6, 70 x 8, 60 x 10 (fill: none) | 80 x 7, 70 x 8, 60 x 10 (the top row is the heaviest set's row, here the first) | **REPEAT** (top row) |
| E1 | Editing a saved empty workout, and logging a past one, with Bench done before (60 x 8, 8, 8) | kg | no Target; rows show the saved or typed values | exactly as today: no H2 Target, no new hint, no bar | guard |
| R1 | "Start again" from a Push A workout (no routine day; the workout counts as Push A); Bench last in Push A 60 x 8, 8, 8 and last anywhere 70 x 5, 5, 5 | Same routine | no Target; PREVIOUS shows 60 x 8, 8, 8 | 60 x 9, 9, 9 from Push A, the same workout PREVIOUS shows | **REPEAT (no Target)** |
| B1 | Empty workout; Push-ups last done 20, 18, 16 in Push A | Same routine, body-weight switch on | no Target; PREVIOUS shows 20, 18, 16 | 21, 19, 17 (the body-weight switch reads any workout, as PREVIOUS does) | **REPEAT (no Target)** |
| B1-off | the same, body-weight switch off | Same routine | no Target; PREVIOUS shows the same workout the switch-off scope reads | the Target reads exactly the workout PREVIOUS shows; if PREVIOUS is blank, no Target | guard |
| F1 | Empty workout; Curl 12 x 20, 20, 20 (always trained without a routine); default range for the member's goal 8-12 | kg | no Target; rows 12 x 20, 20, 20 | "14 kg, aim for 12"; rows 14 x 12, 12, 12 (the same step-up as row 4c, so it shares 4c's later card) | **REPEAT (no Target)** |
| M1 | Routine workout; a second Bench card added beside the routine's Bench; last time's second Bench card 50 x 10, 10 (back-off) | Same routine | no Target on the second card; rows 50 x 10, 10 | second card: 50 x 11, 11; the main card unchanged (60 x 9, 9, 9). Last time with no second card: no Target, never the main card's sets | **REPEAT (no Target)** |
| Q1 | 3a, 3k, 1c and T1, each ticked from the notification card's "Complete set" (or the rest card's "Done", or while the app is closed) | kg | the tick saves the row hint, which is last time's numbers today | the tick saves last time's numbers (3a: 60; 3k: 60 s; 1c top row: 80 x 6; T1: 60 x 8); the notification card names those numbers; the phone row still shows the new goal (61; 65 s; 80 x 7; 60 x 9) | guard |
| D1 | Push-ups 20, 18, 16; an empty workout in the morning (done 21, 19, 17) and another in the evening | kg | evening: no Target; rows 21, 19, 17 | evening: 22, 20, 18 (today's morning workout counts, `includeToday`): a fact for H1 and H2, not a fault | (a fact) |
| C4 | Squat 100 x 12, 12, 12; range 8-12 | kg and lb | not run yet (coach, round 2) | to run at G3: the step size on a big lift (2.5 kg, or 5 lb plates) and reps back into the range | to run at G3 |
| C5 | Bench top sets 100 x 5, 5, then back-off 85 x 8, 8 | kg | not run yet | to run at G3: top sets compared with top sets, back-off with back-off; never 85 kg compared with 100 kg | to run at G3 |
| C6 | Dumbbell press logged at 25 lb x 12, 12, 12, now viewed in kg | kg | not run yet | to run at G3: the weight shown near 11.3 kg and never rounded up past what was lifted | to run at G3 |

## After this card (exact numbers the G3 test asserts, first table)

Under the owner's answers H1 = a, H2 = a, H3 = a (the design note's picks). Each row hints its own set; a row with
no set last time hints the row above's goal.

| # | Rows after (H1 = a) | Rows after if H1 = b | Line after (draft words, W1) |
|---|---|---|---|
| 3a | 61, 41 | 60, 40 | "Bodyweight · 61, 41 · or try a harder version" |
| 3b | 61, 41, 41 | 60, 40, 40 | "Bodyweight · 61, 41, 41 · or try a harder version" |
| 3c | 0 kg x 61, 0 kg x 41 | 0 kg x 60, 0 kg x 40 | as 3a |
| 3d | 61, 41 | 60, 40 | "Bodyweight · 61, 41" |
| 3e | 26, 26, 26 | 25, 25, 25 | "Bodyweight · 26, 26, 26 · or try a harder version" |
| 3f | 31, 29, 27 | 30, 28, 26 (never 26 on set 1) | "Bodyweight · 31, 29, 27 · or try a harder version" |
| 3h | 17, 16, 16 | 16, 15, 15 | "Bodyweight · 17, 16, 16 · or try a harder version" |
| 3k | 65 s, 65 s, 65 s (after a tick: row 3k-t) | 60 s each | "Hold 1 min 5 s · or try a harder version" (H1 = b: "Hold 1 min · at the top for Plank") |
| 3l | 6, 5, 4 | 6, 5, 4 (not at the limit, so H1 does not apply) | "Bodyweight · 6, 5, 4 · or try an easier version" |
| 3m | 0 kg help x 8, 8, 8 (Target, line, reasons, rows and Profile agree) | the same | "No help · aim for 8" (no "or try Pull-up": no help is a pull-up; the Switch button stays in the opened box) |
| 2b | 26, 23, 21 | 25, 22, 20 | "Bodyweight · 26, 23, 21" |
| 1c | 60 x 10, 70 x 8, 80 x 7 (also after ticking the first two rows as shown) | the same | "80 kg, aim for 7" (unchanged) |
| T1 | 60 x 9, 9, 9 (H2 = a) | the same | "60 kg, aim for 9" |
| T2 | 60 x 9, 9, 9 (H2 = a) | the same | "60 kg, aim for 9" |

The numbers coach (round 2) gave the same exact numbers for every row above, and asked that 3m's line not name
Pull-up twice (done).

If H2 = b, T1, T2, R1, B1, F1 and M1 stay as today, and the free "Suggested weight and reps: MettleUp Plus" line
hides there the day Plus goes on. If H3 = b, row 1c becomes 60 x 11, 70 x 9, 80 x 7 and P2 every row +1 at its own
weight. Easy-week rows (3a-E, 3k-E and the rest) are worked out from the new goals, so G3 re-runs them and the
numbers coach reads them again; N4 (never above last time) must hold.

## Coach check, round 1 (G2, 30 Nov 2026)

A numbers coach read the table cold. It agreed with every REPEAT row and with the exact numbers above (it accepted
either +1 with the tip, or a hold that says so: that is H1). It marked 7 more rows WRONG that the table had as ok
(3a-E, 3d-E, 4a-lb, 4c, 4d, 5b, 7a). Side remarks, later items: Side Plank is not a harder plank (3k), and the guessed
limit 20 for an unknown body-weight name is low for calf raises and crunches (2b). Its three missing histories are
rows C1-C3.

## Coach check, round 2 (G2, 30 Nov 2026)

A second numbers coach read the 52 rows cold and marked 29 wrong: the 14 REPEAT rows (its exact numbers match the
"After this card" table) and 15 rows with other causes. Its exact numbers for those 15 rows, each for a later card:

| # | Today | The coach's exact numbers |
|---|---|---|
| 3a-E | 40, 37 (line says 1 set) | one set of 40 |
| 3d-E | 57 | one set of 40, the same with or without a harder move linked |
| 3l-E | 2, 1 | 2 sets of 4, 3 |
| 3m-lb | 0.5 lb help x 8 | no help x 8 (as in kg) |
| 4a-lb | 20 lb x 12, 12, 11 | 17.5 lb x 15, 14, 13 |
| 4b-lb | 20 lb x 12, 12, 7 | 17.5 lb x 16, 15, 12 |
| 4c | 10 x 12, 12, 12 | 9 kg x 12, 12, 12 if it exists, else 8 kg x 16, 16, 16 |
| 5b | blank x 11, 11, 10 | 50 x 11, 11, 10 |
| 6b | 62.5 x 8, 8, 8 | 80 x 7, 7, 6 |
| 7a | 72.5 x 6, 6, 6 | 72.5 x 8, 8, 7 |
| 7b | 8, 8, 8 | 18, 16, 14 |
| 7c | 80 x 9, 9, 8 | 80 x 8, 8, 7 |
| 9b | 80 x 11, 9, 9 | 80 x 9, 9, 9 |
| 9c | 80 x 9, 9, 9, 8, 8 | 40 x 10, 60 x 5, then 80 x 9, 9, 9 |
| 3j-lb | 20 lb x 9, 9, 9 | 22.5 lb x 9, 9, 9 |

Notes on the "after" numbers, all later items: 3l (pull-ups suit a 3-8 range; keep pull-ups and suggest negatives
instead of the easier tip), 3c (a body-weight move should show reps only, not "0 kg x 61"), 3h (adding load is the
better answer past 15 pull-ups). Row 4d: this coach says right, the round-1 coach said wrong; the range question
stays with O-11 / F254. Its three missing histories are rows C4-C6.

## Count

- **REPEAT where a coach would add, first table: 14 rows** in kg, normal week: 3a, 3b, 3c, 3d, 3e, 3f, 3h, 3k, 3l,
  3m, 2b, 1c (12 run on the real engine) plus T1 and T2 (2 traced from the code). In lb the same, less 3m (lb gives
  a different wrong answer, 3m-lb): 13.
- **REPEAT found at G2 round 2 (second table): 9 more shapes**: 3k-v, 3k-nh, A1, P2, P4 (cause A or C) and R1, B1,
  F1, M1 (no Target; H2).
- **WRONG with another cause: 15 rows**: 3a-E, 3d-E, 3l-E, 3m-lb, 4a-lb, 4b-lb, 4c, 5b, 6b, 7a, 7b, 9b, 9c, 3j-lb
  and 7c. 4d is no longer counted (the two coaches disagree; it stays with O-11). They go to later cards; this card
  only lists them.
- **To run at G3: 6 rows**, C1-C6, plus P3.
- **Guard rows: L1, L2, P3, E1, B1-off, Q1, T3.**
- **ok or by design: the rest.** Easy week never repeats last time (it is meant to be lower), so easy week does not
  add any REPEAT rows.

## The two settings, and the body-weight switch

"Previous values" has two choices today: "Any workout" and "Same routine". A third, "Same folder", was retired; a
saved one reads as "Any workout" (row T4). The engine does not read the setting itself; the setting only chooses
which past workout the engine is handed. So every row above gives the same answer under both settings when the move
lives in one routine. Rows 6a and 6b show the one case where the setting changes the answer, and rows 5a-5c show a
move new to a routine under "Same routine". The body-weight switch (on by default) makes moves with no weight read
any workout, even one started without a routine; rows B1 and B1-off test that an H2 Target reads exactly the workout
the PREVIOUS column shows under both positions. With either setting, T1 (empty workout) makes no Target today.
