# R-750 example histories (G3 examples check)

The rule in `apps/mobile/src/tracker/lib/carryOver.ts`, run on 36 example swaps. Today = 30 Nov 2026. Units kg unless
the setting says lb. The member's gym has the usual steps (bar plates 2.5 kg / 5 lb; dumbbells 2.5 kg steps / 5 lb).
"Line" = what the new card's information line shows from the old move ("weight and reps" or "reps only"; never PREVIOUS).
"Hints" = the grey numbers in the new card's boxes (and the watch's next set), per row; a tick saves them.
"Compared with" = which record the numbers come from. Order of sources: today's ticked sets on the old card, else
the old card's last workout, else (a chain) the first move's numbers.
Rule: hints only for a close variation (hand-made list, same equipment, same Counting, plain log type); 70% of each
old set rounded DOWN to a loadable weight; when nothing lighter can be loaded, the same weight; a barbell never below
the empty bar (or the lighter technique bar the member used); never above the old set; same reps; no weight hints when
the old numbers are over 42 days old; none in an easy week. A set logged in another Counting is converted, not dropped.
A bodyweight move gives no line at all unless both moves are in the same close group.
Every hint number below is pinned by `apps/mobile/test/tracker/r750CarryOver.test.ts`.

| # | Old move: its sets | New move (never logged) | Setting | Line | Hints | Compared with |
|---|---|---|---|---|---|---|
| 1 | Barbell Bench Press (barbell): 60 kg × 8, 60 kg × 8, 60 kg × 7 | Incline Barbell Press (barbell) | kg, switch on | weight and reps | 40 kg × 8, 40 kg × 8, 40 kg × 7 | old move, last workout 4 days ago |
| 2 | Barbell Bench Press (barbell): 60 kg × 8, 60 kg × 8, 60 kg × 7 | Incline Barbell Press (barbell) | kg, switch OFF | none | none | nothing (today's blank card) |
| 3 | Barbell Bench Press (barbell): 135 lb × 8, 135 lb × 8 | Incline Barbell Press (barbell) | lb | weight and reps | 90 lb × 8, 90 lb × 8 | old move, last workout 4 days ago |
| 4 | Barbell Bench Press (barbell): 20 kg × 10, 20 kg × 10 | Incline Barbell Press (barbell) | kg, empty bar | weight and reps | 20 kg × 10, 20 kg × 10 | old move, last workout 4 days ago |
| 5 | Barbell Bench Press (barbell): 15 kg × 12 | Incline Barbell Press (barbell) | kg, 15 kg technique bar | weight and reps | 15 kg × 12 | old move, last workout 4 days ago |
| 6 | Barbell Bench Press (barbell): 100 kg × 5, 100 kg × 5, 70 kg × 8 (drop) | Decline Barbell Bench Press (barbell) | kg, last set a drop | weight and reps | 70 kg × 5, 70 kg × 5, 47.5 kg × 8 (drop) | old move, last workout 4 days ago |
| 7 | Barbell Squat (barbell): 100 kg × 5, 100 kg × 5, 100 kg × 5 | Front Squat (barbell) | kg | weight and reps | 70 kg × 5, 70 kg × 5, 70 kg × 5 | old move, last workout 4 days ago |
| 8 | Front Squat (barbell): 80 kg × 5, 80 kg × 5 | Barbell Squat (barbell) | kg | weight and reps | 55 kg × 5, 55 kg × 5 | old move, last workout 4 days ago |
| 9 | Decline Barbell Bench Press (barbell): 90 kg × 6, 90 kg × 6 | Incline Barbell Press (barbell) | kg | weight and reps | 62.5 kg × 6, 62.5 kg × 6 | old move, last workout 4 days ago |
| 10 | Overhead Press (barbell): 50 kg × 5, 50 kg × 5 | Seated Barbell Shoulder Press (barbell) | kg | weight and reps | 35 kg × 5, 35 kg × 5 | old move, last workout 4 days ago |
| 11 | Barbell Row (barbell): 70 kg × 8, 70 kg × 8 | Pendlay Row (barbell) | kg | weight and reps | 47.5 kg × 8, 47.5 kg × 8 | old move, last workout 4 days ago |
| 12 | Dumbbell Bench Press (dumbbell): 22.5 kg × 10, 22.5 kg × 9 | Incline Dumbbell Press (dumbbell) | kg | weight and reps | 15 kg × 10, 15 kg × 9 | old move, last workout 4 days ago |
| 13 | Dumbbell Bench Press (dumbbell): 50 lb × 10 | Incline Dumbbell Press (dumbbell) | lb | weight and reps | 35 lb × 10 | old move, last workout 4 days ago |
| 14 | Lateral Raise (dumbbell): 10 kg × 12, 10 kg × 12 | Seated Lateral Raise (dumbbell) | kg | weight and reps | 5 kg × 12, 5 kg × 12 | old move, last workout 4 days ago |
| 15 | Lateral Raise (dumbbell): 2.5 kg × 15 | Seated Lateral Raise (dumbbell) | kg, very light | weight and reps | 2.5 kg × 15 | old move, last workout 4 days ago |
| 16 | Dumbbell Curl (dumbbell): 12.5 kg × 10, 12.5 kg × 10 | Hammer Curl (dumbbell) | kg | weight and reps | 7.5 kg × 10, 7.5 kg × 10 | old move, last workout 4 days ago |
| 17 | Barbell Bench Press (barbell): 60 kg × 8, 60 kg × 8 | Incline Barbell Press (barbell) | kg, old numbers 50 days ago | weight and reps | none | old move, last workout 50 days ago |
| 18 | Barbell Bench Press (barbell): 60 kg × 8, 60 kg × 8 | Incline Barbell Press (barbell) | kg, easy week | weight and reps | none | old move, last workout 4 days ago |
| 19 | Barbell Bench Press (barbell): 62.5 kg × 8, 62.5 kg × 8 | Incline Barbell Press (barbell) | kg, old move ticked today (last workout was 60 kg) | weight and reps | 42.5 kg × 8, 42.5 kg × 8 | today's ticked sets on the old card (they beat the last workout) |
| 20 | Dumbbell Bench Press (dumbbell): 45 kg × 10 (other Counting), 22.5 kg × 10 | Incline Dumbbell Press (dumbbell) | kg, set 1 logged in another Counting | weight and reps | 15 kg × 10, 15 kg × 10 | old move, last workout 4 days ago |
| 21 | Dumbbell Bench Press (dumbbell): 22.5 kg × 10 | Incline Dumbbell Press (dumbbell) | kg, new card's Counting set to 'Weight as typed' | reps only | none | old move, last workout 4 days ago |
| 22 | Pull-Up (bodyweight): 8, 7, 6 | Neutral-Grip Pull-Up (bodyweight) | reps | reps only | 8, 7, 6 | old move, last workout 4 days ago |
| 23 | Chin-Up (bodyweight): 10, 9 | Pull-Up (bodyweight) | reps | none | none | old move, last workout 4 days ago |
| 24 | Pull-Up (bodyweight): 25 kg × 8, 25 kg × 7 | Neutral-Grip Pull-Up (bodyweight) | both logged assisted (25 kg help) | weight and reps | none | old move, last workout 4 days ago |
| 25 | Rack Pull (barbell): 140 kg × 5, 140 kg × 5 | Sumo Deadlift (barbell) | kg | reps only | none | old move, last workout 4 days ago |
| 26 | Romanian Deadlift (barbell): 80 kg × 8, 80 kg × 8 | Good Morning (barbell) | kg | reps only | none | old move, last workout 4 days ago |
| 27 | Barbell Hip Thrust (barbell): 120 kg × 10 | Sumo Deadlift (barbell) | kg | reps only | none | old move, last workout 4 days ago |
| 28 | Barbell Bench Press (barbell): 60 kg × 8, 60 kg × 8 | Dumbbell Bench Press (dumbbell) | kg | reps only | none | old move, last workout 4 days ago |
| 29 | Barbell Bench Press (barbell): 60 kg × 8, 60 kg × 8 | Machine Chest Press (machine) | kg | reps only | none | old move, last workout 4 days ago |
| 30 | Air Squat (bodyweight): 20, 20 | Pistol Squat (bodyweight) | reps | none | none | old move, last workout 4 days ago |
| 31 | Barbell Bench Press (barbell): 60 kg × 8 | Plank (bodyweight) | kg, new move is timed | none | none | old move, last workout 4 days ago |
| 32 | Push-Up (bodyweight): 20, 18 | Decline Push-Up (bodyweight) | reps | none | none | old move, last workout 4 days ago |
| 33 | Barbell Bench Press (barbell): 61.23 kg × 8 | Incline Barbell Press (barbell) | kg now (old sets logged in lb) | weight and reps | 42.5 kg × 8 | old move, last workout 4 days ago |
| 34 | Barbell Squat (barbell): 100 kg × 1 | Pause Squat (barbell) | kg, a heavy single | weight and reps | 70 kg × 1 | old move, last workout 4 days ago |
| 35 | Pull-Up (bodyweight): 20 kg × 6, 20 kg × 5 | Neutral-Grip Pull-Up (bodyweight) | both logged weighted (+20 kg belt) | weight and reps | none | old move, last workout 4 days ago |
| 36 | Dumbbell Curl (dumbbell): 2.5 kg × 15 | Hammer Curl (dumbbell) | kg, very light | weight and reps | 2.5 kg × 15 | old move, last workout 4 days ago |

## Numbers-coach review (G3, 30 Nov 2026)

A fresh `numbers-coach` helper read the first table (32 rows) only and marked 10 rows; no member-safety (SERIOUS) find.

Fixed in the rule (the table above is the fixed output; each is a test):
- Row 5: a 15 kg technique bar was raised to the 20 kg bar. Now it keeps 15 kg.
- Rows 15 and 36: a 2.5 kg dumbbell gave a blank box. Now the same weight (nothing lighter to load).
- Row 20: a set logged in another Counting was dropped. Now it is converted (45 kg as a pair = 22.5 kg each).
- Rows 24 and 35: an assisted or belt-weighted pull-up showed reps only. Now the line shows the weight too (still no hints).
- Rows 30 and 32: a bodyweight move outside a close group showed its reps as if a goal. Now no line.
- Rows 3 and 13: the line label read "kg" for lb members. Now "weight and reps".

Written down, kept as is (safe side):
- Row 8: front squat 80 to back squat gives 55 kg; a coach might start higher, but 70% is a safe first set.
- Rows 14 and 16: dumbbells round down to the rack (10 to 5 kg, 12.5 to 7.5 kg); lighter is safe.
- Row 21: a different Counting on the new card gives reps only, never a converted kg hint.
- Row 18: no hints in an easy week, by design (the easy week sets its own lighter numbers).
- Rows 33-36 were added for histories the coach said were missing (lb sets on a kg phone, a heavy single, a belt, a very light dumbbell).
