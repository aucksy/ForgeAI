# R-698 example table (gates G1 and G3)

What the exercise card suggests for the next set today, for every history kind the card R-698 brief asked for, and
what an experienced coach would expect instead. Finding F227: "the next-set suggestion repeats last time instead of
adding one (again)".

## How these answers were made

- **Engine columns (the line under the exercise name, the per-set goals, the box): run on the real engine.** A
  scratch script (outside the repo, not committed) loaded `apps/mobile/src/tracker/engine/progression.ts` and
  `apps/mobile/src/tracker/lib/units.ts` straight from this worktree with Node's type stripping, built each history
  below, and called the same functions the app calls (the progression rules, `toEasyTarget`, `fromOtherRoutine`,
  `targetFill`, `rowTargetFill`, `beatMode`, `targetLine`). 37 histories, each under kg and lb, normal week and easy
  week: 148 runs, all finished.
- **Row hints (the grey numbers in each set row): traced from the code**, because the store needs the app's
  installed packages, which this worktree does not have. The rule traced (`activeWorkoutStore.ts`, `rawFillForSet`):
  when the engine gives a fill, each row shows that set's goal; when the fill is empty, each row shows the same set
  from last time, and an extra row copies the nearest row above. So **"fill: none" means the rows show last time's
  numbers exactly.**
- Rows T1-T4 have no engine call at all (no Target is made); they are traced from the code and say so.
- The numbers are made-up examples, not anyone's real workouts. Case 3a is shaped like the reported case (a
  body-weight squat, two sets far past the 20-rep limit, a harder version linked).

Settings unless a row says otherwise: today is Monday 30 Nov 2026, kg, easy week off, "Same routine", Plus plan, a
routine workout. "x" means "times": 60 x 8, 8, 8 is three sets of 8 at 60 kg. "Limit" is the rep count where the
app stops adding reps to a body-weight move (catalogue limit, or 20 for an unknown body-weight name) or the hold time
where it stops adding seconds.

**Verdict key.** **REPEAT** = the rows show last time's numbers where a coach would add one (the F227 family, cause
A or B in the design note). **REPEAT (no Target)** = the same, because no Target is made (cause C). **WRONG** = a
wrong answer with a different cause, for a later card. **ok** = what a coach would expect. **by design** = repeats
on purpose and a promise says so.

## The table

| # | History (last time) | Setting | Line under the name today | Rows today | A coach would expect | Verdict |
|---|---|---|---|---|---|---|
| 3a | Air Squat (reps only) 60, 40; limit 20; harder version Pistol Squat linked; routine plans 2 sets | kg and lb | "Bodyweight, try a harder version" (engine goals 40, 40; rule B2cap) | 60, 40 (fill: none) | 61, 41 (one more each), plus the tip to try Pistol Squat | **REPEAT** |
| 3a-E | the same | easy week | "Easy week, Bodyweight, 1 set" | 40, 37 | about 50 on one set (an easy week drops a set and some reps from last time, not from the limit) | WRONG (coach, G2 round 1; was "ok (easy week); note: set 1 drops 20 reps because the goals start from the limit, while 3d-E drops 3"; a later card) |
| 3b | the same, routine now plans 3 sets | kg and lb | "Bodyweight, try a harder version" | 60, 40, 40 (third row copies the row above) | 61, 41, 41, plus the tip | **REPEAT** |
| 3c | the same, logged as weight x reps at 0 kg | kg and lb | "Bodyweight, try a harder version" | 0 x 60, 0 x 40 | 61, 41, plus the tip | **REPEAT** |
| 3d | Air Squat 60, 40; limit 20; no harder version linked | kg and lb | "Bodyweight, 60, 40" (box: reps) | 60, 40 (fill 60, 40) | 61, 41 | **REPEAT** |
| 3d-E | the same | easy week | "Easy week, Bodyweight, 1 set" | 57 (one row) | about 50 on one set | WRONG (coach, G2 round 1; was "ok"; a later card) |
| 3e | Push-ups 25, 25, 25; limit 25; harder Decline Push-up | kg and lb | "Bodyweight, try a harder version" | 25, 25, 25 (fill: none) | 26, 26, 26, plus the tip | **REPEAT** |
| 3f | Push-ups 30, 28, 26 (past the limit 25); harder linked | kg and lb | "Bodyweight, try a harder version" (engine goals 26, 26, 26: under last time on sets 1 and 2) | 30, 28, 26 (fill: none) | 31, 29, 27, plus the tip; never 26 on a set that did 30 | **REPEAT** (and the engine's own goals sit under last time) |
| 3g | Push-ups 24, 22, 20 (under the limit) | kg and lb | "Bodyweight, 25, 23, 21" | 25, 23, 21 | 25, 23, 21 | ok |
| 3h | Pull-ups 16, 15, 15 (limit 15); harder Weighted Pull-up | kg and lb | "Bodyweight, try a harder version" | 16, 15, 15 (fill: none) | 17, 16, 16, or add 2.5 kg for 8-12, plus the tip | **REPEAT** |
| 3i | Pull-ups 15, 13, 11 | kg and lb | "Bodyweight, 15, 14, 12" | 15, 14, 12 | 16, 14, 12 (set 1 holds at the limit) | ok (set 1 holds at the limit, the rest add) |
| 3j | Pull-ups with 10 kg added, 10 x 8, 8, 8; range 6-10 | kg (lb 20 lb) | "10 kg, aim for 9" | 10 x 9, 9, 9 | 10 x 9, 9, 9 | ok |
| 3k | Plank 60, 60, 60 s (hold limit 60 s); harder Side Plank | kg and lb | "Hold 1 min, try a harder version" | 60 s, 60 s, 60 s (fill: none) | 65 s or so on each, plus the tip | **REPEAT** |
| 3k-E | the same | easy week | "Easy week, Hold 1 min, 2 sets" | 60 s, 60 s (the fill carries the 60 s hold) | 45-60 s on 2 sets | ok (one set fewer is the easy part; for the coach check) |
| 3l | Pull-ups 5, 4, 3 for 4 workouts in a row (under the 8-12 range); easier Assisted Pull-up linked | kg and lb | "Bodyweight, try an easier version" (engine goals 6, 5, 4 with the reason "Under 8 reps for 4 workouts. Assisted Pull-up builds you up to it, then come back.") | 5, 4, 3 (fill: none) | 6, 5, 4, plus the tip | **REPEAT** (the engine worked out +1 and the rows throw it away) |
| 3l-E | the same | easy week | "Easy week, Bodyweight, 2 sets" | 2, 1 | 3, 3 or so | WRONG (an easy week of 1 rep is not a set; for the coach check) |
| 3m | Assisted Pull-up, 2.5 kg of help x 12, 12, 12 (all at the top) | kg | "Try it without help" (engine Target: still 2.5 kg of help x 8, because a harder move is linked, rule A2zero; with no harder move linked it is 0 kg x 8) | 2.5 kg help x 12, 12, 12 (fill: none) | no help x 8, 8, 8 in the rows, and a line that agrees | **REPEAT** (and the line and the Target disagree) |
| 3m-lb | the same, in lb | lb | "Assist 0.5 lb, aim for 8" (rule R2) | 0.5 lb help x 8 | no help x 8, the same answer as kg | WRONG (a 0.5 lb setting does not exist on a machine; lb gives a different answer from kg; a later card) |
| 2a | Custom body-weight move 18, 16, 15 | kg and lb | "Bodyweight, 19, 17, 16" | 19, 17, 16 | 19, 17, 16 | ok |
| 2b | Custom body-weight move 25, 22, 20 (past the limit 20 an unknown body-weight name gets) | kg and lb | "Bodyweight, 25, 22, 20" (box: reps) | 25, 22, 20 | 26, 23, 21 | **REPEAT** |
| 2c | Custom cable move 15 x 12, 11, 10; range 10-12 | kg (lb 32.5 lb) | "15 kg, 12, 12, 11" | 15 x 12, 12, 11 | 15 x 12, 12, 11 | ok |
| 4a | Lateral Raise 8 x 14, 13, 12; range 12-15 | kg | "8 kg, 15, 14, 13" | 8 x 15, 14, 13 | 8 x 15, 14, 13 | ok |
| 4a-lb | the same weight shown in lb (17.6 lb, rounded to 20 lb) | lb | "20 lb, 12, 12, 11" | 20 lb x 12, 12, 11 | 20 lb x 12, 12, 12 or stay at 17.5 lb x 15, 14, 13 | WRONG (coach, G2 round 1; was "ok (heavier weight, so fewer reps; the coach check decides)"; a later card) |
| 4b | Lateral Raise 8 x 16, 15, 11 (two sets past the top) | kg | "8 kg, 16, 15, 12" | 8 x 16, 15, 12 | 8 x 16, 15, 12, or a step up | ok |
| 4b-lb | the same in lb | lb | "20 lb, 12, 12, 7" | 20 lb x 12, 12, 7 | 20 lb x 12, 12, 12 (never under the range bottom of 12) | WRONG (set 3 aims 7, under the range; a later card) |
| 4c | Lateral Raise 8 x 15, 15, 15 (all at the top) | kg (lb 20 lb) | "10 kg, aim for 12" | 10 x 12, 12, 12 | 10 x 12, 12, 12 | WRONG (coach, G2 round 1; was "ok"; a later card) |
| 4d | Lateral Raise 8 x 20, 18, 16 in the default 8-12 range | kg | "10 kg, 12, 11, 9" | 10 x 12, 11, 9 | 10 x 12, 11, 9 or so | WRONG (coach, G2 round 1; was "ok"; a later card) |
| 1a | Bench 60 x 8, 8, 8 | kg (lb 130 lb) | "60 kg, aim for 9" | 60 x 9, 9, 9 | 60 x 9, 9, 9 | ok |
| 1a-E | the same | easy week | "Easy week, 60 kg, 2 sets" | 60 x 5, 5 | 60 x 5, 5 | ok |
| 1b | Bench 60 x 12, 12, 10 | kg | "60 kg, 12, 12, 11" | 60 x 12, 12, 11 | 60 x 12, 12, 11 | ok |
| 1c | Bench pyramid 60 x 10, 70 x 8, 80 x 6; range 6-10 | kg and lb | "80 kg, aim for 7" (only the top set) | 60 x 10, 70 x 8, 80 x 6 (fill: none) | 60 x 10, 70 x 8, 80 x 7: the top row shows the goal the line names | **REPEAT** (the line says 7, the top row says 6) |
| 1d | Bench 60 x 8, 8, 8, routine now plans 4 sets | kg | "60 kg, 9, 9, 9, 8" | 60 x 9, 9, 9, 8 | 60 x 9, 9, 9, 8 | ok |
| 6a | Bench heavy day 80 x 6, 6, 5 in the heavy routine, light day 60 x 12, 12, 11 in another; Same routine | Same routine | "80 kg, 7, 7, 6" | 80 x 7, 7, 6 | 80 x 7, 7, 6 | ok |
| 6b | the same two days | Anywhere, or Same folder with both routines in it | "62.5 kg, aim for 8" (reads the newer light day) | 62.5 x 8, 8, 8 | 80 x 7, 7, 6 in the heavy routine | WRONG (the setting reads the light day; a setting choice, a later card) |
| 5a | Bench new in Push B, done in Push A 60 x 8, 8, 8 | Same routine | "60 kg, aim for 9" with "New in this routine" | 60 x 9, 9, 9 | 60 x 9, 9, 9 | ok |
| 5b | Chest Press Machine new in Push B, done in Push A 50 x 10, 10, 9 | Same routine | "Pick a weight, 11, 11, 10" | blank weight x 11, 11, 10 | the same (machines differ) | WRONG (coach, G2 round 1; was "ok"; a later card) |
| 5c | Push-ups new in Legs, done in Push A 20, 18, 16 | Same routine | "Bodyweight, 21, 19, 17" | 21, 19, 17 | 21, 19, 17 | ok |
| 5d | Never done anywhere | any | "First time, find a weight for 8-12 reps" | blank | blank | ok |
| 7a | Bench 80 x 8, 8, 7, then 7 weeks off | kg (lb 160 lb) | "72.5 kg, aim for 6" | 72.5 x 6, 6, 6 | 72.5 x 6-8 | WRONG (coach, G2 round 1; was "ok"; a later card) |
| 7b | Push-ups 22, 20, 18, then 7 weeks off | kg and lb | "Bodyweight, aim for 8" | 8, 8, 8 | about 18, 16, 14 (the weighted rule takes 10 %, so body weight should drop a few reps, not to the range bottom) | WRONG (a later card) |
| 7c | Bench 80 x 8, 8, 7, 4 weeks ago | kg | "80 kg, 9, 9, 8" | 80 x 9, 9, 8 | 80 x 9, 9, 8 | ok |
| 8a | Pushdown 40 x 12, 11, 10, then drops 25 x 12, 15 x 12 | kg | "40 kg, 12, 12, 11" | 40 x 12, 12, 11; drop rows 25 x 12, 15 x 12 | the same | ok (drop rows show last time by design) |
| 9a | Bench warm-ups marked: 40 x 10 (W), 60 x 5 (W), then 80 x 8, 8, 8 | kg | "80 kg, aim for 9" | warm-ups 40 x 10, 60 x 5; then 80 x 9, 9, 9 | the same | ok (warm-ups show last time by design) |
| 9b | Bench warm-ups typed as normal sets: 40 x 10, 60 x 5, 80 x 8, 8, 8; routine plans 3 sets | kg and lb | "80 kg, 11, 9, 9" | 80 x 11, 9, 9 | 80 x 9, 9, 9 | WRONG (set 1 compares with the 40 kg warm-up; a later card) |
| 9c | the same, routine plans 5 sets | kg and lb | "80 kg, 9, 9, 9, 8, 8" | 80 x 9, 9, 9, 8, 8 (the two warm-up rows become 80 kg working rows) | 40 x 10, 60 x 5, then 80 x 9, 9, 9 | WRONG (a later card) |
| T1 | Empty workout (not from a routine); the move was done last week, 60 x 8, 8, 8 | any setting | no line (no Target is made without a routine) | 60 x 8, 8, 8 (last time, from the history scope) | 60 x 9, 9, 9 | **REPEAT (no Target)**, traced from the code |
| T2 | Routine workout, a move added on the spot that the routine does not list; done last week 60 x 8, 8, 8 | Same routine | no line (the routine has no row for it) | 60 x 8, 8, 8 | 60 x 9, 9, 9 | **REPEAT (no Target)**, traced from the code |
| T3 | Free plan, routine workout, 60 x 8, 8, 8 last time | any | no line (Targets are a Plus feature) | 60 x 8, 8, 8 | (a product choice) | by design, traced from the code |
| T4 | Same folder, the move done only in this routine | Same folder | the same answers as Same routine (rows 1a-9c) | the same | the same | ok, traced from the code |
| C1 | Bench 60 x 8, 8, 8, then 60 x 7, 6, 6 twice (a stall, then a drop) | kg | not run yet (added at G2 by the coach) | to run at G3 | hold 60 kg once, then cut 5-10 % | to run at G3 |
| C2 | Lateral Raise 4 kg x 15, 15, 15 (small move, the next step is a big share) | kg | not run yet | to run at G3 | add reps first, then the smallest step (5 kg is a 25 % jump) | to run at G3 |
| C3 | Bench, only 1 of 3 sets logged last time (60 x 8); the routine plans 3; a full session the week before | kg | not run yet | to run at G3 | 60 x 9 on set 1; sets 2 and 3 not invented from nothing | to run at G3 |

## After this card (exact numbers the G3 test asserts)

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
| 3k | 65 s, 65 s, 65 s; after a tick at 60 s the next row still 65 s | 60 s each | "Hold 1:05 · or try a harder version" |
| 3l | 6, 5, 4 | 6, 5, 4 (not at the limit, so H1 does not apply) | "Bodyweight · 6, 5, 4 · or try an easier version" |
| 3m | 0 kg help x 8, 8, 8 (Target, line, box, rows and Profile agree) | the same | "No help · aim for 8 · or try Pull-up" |
| 2b | 26, 23, 21 | 25, 22, 20 | "Bodyweight · 26, 23, 21" |
| 1c | 60 x 10, 70 x 8, 80 x 7 (also after ticking the first two rows) | the same | "80 kg, aim for 7" (unchanged) |
| T1 | 60 x 9, 9, 9 (Plus; H2 = a) | the same | "60 kg, aim for 9" |
| T2 | 60 x 9, 9, 9 (Plus; H2 = a) | the same | "60 kg, aim for 9" |

If H2 = b, T1 and T2 stay as today, and the free "Suggested weight and reps: MettleUp Plus" line hides there. If
H3 = b, row 1c becomes 60 x 11, 70 x 9, 80 x 7. Easy-week rows (3a-E, 3k-E and the rest) are worked out from the new
goals, so G3 re-runs them and the coach reads them again; N4 (never above last time) must hold.

## Coach check, round 1 (G2, 30 Nov 2026)

A numbers coach read this table cold. It agreed with every REPEAT row and with the exact numbers above (it accepts
either +1 with the tip, or a hold that says so: that is H1). It marked 7 rows WRONG that the table had as ok. Every
row below has a cause other than F227 and goes to its own later card; this card does not fix them.

| # | The coach's view, in one line |
|---|---|
| 3a-E | the line says "1 set" but two rows show; an easy week should cut about a third (about 40 on one set) |
| 3d-E | 57 on one set is only 5 % under last time, and the same history gives 40 when a harder move is linked |
| 3l-E | an easy week of 2 and 1 reps is not a working set |
| 3m-lb | 0.5 lb of help does not exist on an assist machine, and lb gives a different answer from kg |
| 4a-lb | 17.6 lb should round to 17.5 lb, not up to 20 lb (an unearned jump on a small move) |
| 4b-lb | set 3 aims 7, under the bottom of the range (12) |
| 4c | 8 kg to 10 kg is a 25 % jump on a lateral raise; add reps first, then the smallest step |
| 4d | small isolation moves want a 12-20 default range, not 8-12 (repRanges, finding O-11 / F254) |
| 5b | "Pick a weight" for the same named machine; the weight is in the history |
| 6b | under "Anywhere" the heavy day gets a weight that matches neither day |
| 7a | after 7 weeks off, cutting both the weight and the reps is a double cut |
| 7b | after 7 weeks off, 22 push-ups become 8: far too big a cut |
| 9b | warm-ups typed as normal sets make set 1 aim 80 x 11 |
| 9c | warm-ups typed as normal sets become two extra heavy working sets |

Two side remarks, also later items: Side Plank is linked as the "harder" Plank but works different muscles (3k), and
the guessed limit 20 for an unknown body-weight name is low for moves like calf raises (2b). Its three missing
histories are rows C1-C3 above, to be run at G3.

## Count

- **REPEAT where a coach would add: 14 rows** in kg, normal week: 3a, 3b, 3c, 3d, 3e, 3f, 3h, 3k, 3l, 3m, 2b, 1c
  (12 run on the real engine) plus T1 and T2 (2 traced from the code). In lb the same, less 3m (lb gives a
  different wrong answer, 3m-lb).
- **WRONG with another cause: 14 rows**: 3l-E, 3m-lb, 4b-lb, 6b, 7b, 9b, 9c (found at G1), plus 3a-E, 3d-E, 4a-lb,
  4c, 4d, 5b, 7a (the coach, G2 round 1). They go to later cards; this card only lists them.
- **To run at G3: 3 rows**, C1-C3 (the coach's missing histories).
- **ok or by design: the rest.** Easy week never repeats last time (it is meant to be lower), so easy week does not
  add any REPEAT rows.

## The three settings

The engine does not read the "Same routine / Same folder / Anywhere" setting itself; the setting only chooses which
past workout the engine is handed. So every row above gives the same answer under all three settings when the move
lives in one routine. Rows 6a and 6b show the one case where the setting changes the answer, and rows 5a-5c show a
move new to a routine under "Same routine". With "Anywhere" or "Same folder", T1 (empty workout) still makes no
Target.
