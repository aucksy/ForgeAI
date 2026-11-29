# R-660 example table (gate G3)

What a member's Target says today and what it will say after card R-660, for every history in the round-2 table
(`docs/system-map/PILOT-P2-TABLE-ROUND2.md`, histories 1-14, every set row and setting written out there) plus the
edge kinds the round-2 table did not have. The test `apps/mobile/test/tracker/r660Pack.test.ts` runs every row
below under every setting (kg / lb, small / standard / large jumps, easy week off / on) and prints the full table to
the cloud test log.

Settings unless a row says otherwise: today is Sunday 29 Nov 2026 (India time), 3 working sets, standard Weight
jumps (a step up is about 5 % of the weight, small 2.5 %, large 10 %, rounded up to the next weight the move can
load: barbell 2.5 kg, dumbbell pair 2 kg, machine and cable 2.5 kg unless "5 kg stack" is set; a step back is 10 %,
small 5 %, as today), kg, easy week off, "Same routine" (last time came
from this routine). "Compared with" is the past workout the Target reads. "x" means "times": 100 x 8, 8, 8 is
three sets of 8 at 100 kg. A "box" is the kilos (or reps) to beat on the card; "Previous" is last time's total.

| # | History (newest first) | Range | Compared with | Today | After R-660 |
|---|---|---|---|---|---|
| 1 | First time ever on bench | 6-10 | none | "First time, find a weight for 6-10 reps", no box | unchanged |
| 2 | My Cable Y-Raise (custom move) 15 x 12, 12, 12 | 10-12 | 27 Nov, Push A | 17.5 x 11, 10, 10; box today 543 kg over Previous 540 kg | 17.5 x 10, 10, 10 (the range bottom after a step of 25 % or less); box 525 kg with "Heavier weight, so the target total is lower than your previous total." |
| 3 | Push-ups 30, 28, 26 | 20-30 | 27 Nov | 31, 29, 27; the card says "20-31" | 30, 29, 27; the card says "20-30" |
| 3b | Push-ups 22, 20, 18 | 20-30 | 27 Nov | 23, 21, 19 | unchanged |
| 4 | Lateral Raise 8 kg each x 15, 15, 15 | 12-15 | 27 Nov | 10 x 13, 12, 12; box 370 over 360 | 10 x 12, 12, 12 (+25 %, so the range bottom). lb: 17.6 lb goes to 20 lb x 12, 12, 12 (today 25 lb, +42 %); easy week 15 lb (today 20 lb, heavier than last time) |
| 4b | Dumbbell Curl 12 x 15, 14, 14 | 12-15 | 27 Nov | kg 12 x aim for 15; lb 25 lb x 16 ("Add 1 rep" past the top) | kg 12 x 15, 15, 15; lb 25 lb x 15, 15, 15 with "25 lb is the nearest dumbbell to your previous 26.5 lb." |
| 4c | Leg Extension 50 x 14, 13, 13 | 12-15 | 27 Nov | 50 x 15, 14, 14 | unchanged |
| 5 | Incline Dumbbell Press: new in Push B, done 4 times in Push A | 8-12 | Push A | "First time, find a weight" | the Target worked out from the Push A workouts (the same answer Push A would get), "New in this routine. Last time in Push A:"; no box. A machine says "Machines differ, so pick the weight." |
| 6 | Squat: light day 90 x 12, 11, 10 (26 Nov), heavy day 120 x 6, 5, 5 (22 Nov) | 5-8 | light day (newest) | 120 x 7, 6, 6 in the heavy routine; box from the other day | 92.5 x 8, 8, 8 from the newest workout; box 2,220 kg under Previous 2,970 kg with the "heavier weight" line. With only the heavy day: 120 x 7, 6, 6 |
| 7 | Bench 80 x 10, 9, 8, then 8 weeks off | 6-10 | 4 Oct | 72.5 x aim for 6; box 1,305 kg under Previous 2,160 kg | 72.5 x 8, 7, 6 ("8 weeks since your last..."), no box; easy week 72.5 x 5, 4, 3 |
| 8 | Pushdown 40 x 12, 11, 10, then drops 25 x 12, 15 x 12 | 10-12 | 27 Nov | 40 x 12, 12, 11, drops 25 x 12, 15 x 12; rows numbered 1, 2, 3, 4 with drops counted | numbers unchanged; drops take no number (1, D, 2); a working row turned into a drop says "Set 2 is now a drop set, so the target adds up only 2 sets."; the top-up never passes 12 |
| 9 | Deadlift: warm-ups 60 x 8, 100 x 5, 140 x 3, then 180 x 5, 5, 4; routine plans 2 warm-ups | 3-6 | 27 Nov | 2 warm-up rows (140 x 3 lost); 180 x 6, 6, 5 | 3 warm-up rows; 180 x 6, 6, 5; easy week 180 x 2, 2, 1 (each set its own minus 3; owner pushback 4 keeps it) |
| 9b | The same deadlift opened from Pull B (no warm-up rows) | 3-6 | Pull A | "First time, find a weight" | 180 x 6, 6, 5 with "New in this routine. Last time in Pull A:"; no box |
| 10 | Bench 100 x 8, 8, 8 | 5-8 | 27 Nov | 105 x 8, 8, 7 "at RPE 7"; box 2,415 kg over 2,400 kg, red until 2 extra reps | 105 x 6, 6, 6; box "1,890 kg target, heavier weight", green at 1,890 kg, no minus; small jumps 102.5 x 7, 7, 7; large 110 x 5, 5, 5; no RPE sentence |
| 10b | Bench 100 x 8, 8, 8 | 3-6 | 27 Nov | not in the round-2 table (a step up past the top today) | 105 x 6, 6, 6 and "Your range is 3-6" |
| 10c | Bench 100 x 8, 8, 8 | 12-20 | 27 Nov | not in the round-2 table (today: no step back after one workout under the range) | one step back: 90 x 12, 12, 12 (90 kg is the 12-rep weight of 100 x 8), "Your range is 12-20, so a lighter weight"; small jumps 95 x 10, 10, 10 with "Add reps at this weight until you reach 12" (the weight moves by the Weight jumps setting, owner rule R-350) |
| 11 | Push-ups 18, 15, 13 at RPE 10, the same twice | 15-25 | 27 Nov | 19, 16, 14 and "RPE 7" | unchanged here; the "hold after all-out twice" rule is the owner's call (design section 6, M) |
| 12 | Bench 100 x 9, 8, 8 after an easy week (90 x 6, 6 twice) | 6-10 | 27 Nov | 100 x 10, 9, 9 | unchanged |
| 13 | Bench 90 x 6, 6, 5 three workouts running | 8-12 | 26 Nov | 80 x aim for 8, "under 8 reps twice" | 80 x 8, 8, 8 with "3 workouts"; small jumps 85; lb 198.4 lb named in the words; easy week 80 x 5, 5, 5 (not 80 x 3 from the 90 kg sets) |
| 14 | Assisted pull-up, 30 kg help, 12, 12, 12 | 8-12 | 27 Nov | "Assist 25 kg, aim for 8", no box | unchanged (an assisted box is the owner's call, design section 6, N) |

Edge kinds (not in the round-2 table):

| # | History | Range | After R-660 |
|---|---|---|---|
| E-one | Bench 60 x 10, 10, 9, one workout | 8-12 | add a rep: 60 x 11, 11, 10; box "Previous total: 1,740 kg", never "Previous set volume" |
| E-many | Six workouts climbing 65 to 70 kg | 8-12 | the newest workout decides: 70 x 12, 11, 11; no goal above 12 |
| E-ping | 10 x 9, 10, 11 (25 Nov) after 8 x 15 (21 Nov) | 8-12 | 10 kg kept, never a step down because of the older lighter workout |
| E-same | 220 lb logged (99.79 kg) after 100 kg | 8-12 | the same weight (within 2 %), no step up or down |
| E-ist | Bench 80 x 10, 9, 8 on 18 Oct, 00:30 India time | 6-10 | exactly 6 weeks: the comeback; one day later (19 Oct) is not |
| E-one-rep | 100 x 3, 3, 1 in 1-3, then a step up | 1-3 | a heavier weight; no goal under 1 (the 1-rep set stays 1) |
| E-lb-hint | PREVIOUS 100 kg / 60 kg / 8 kg dumbbell, lb on | - | hints 220 lb / 130 lb / 15 lb (on the rack, at or below), never 220.5 / 132.3 / 17.6 |
| E-record | A record pop-up after 90 x 6 | - | "(before: 90 kg x 6)", the reps kept |
| C-cable5 | Cable Lateral Raise 5 x 15, 15, 15, 5 kg stack | 12-15 | 10 kg is double (+100 %): 10 x 8, 8, 8 with "Add reps at this weight until you reach 12" (a step over 25 % keeps the formula) |
| C-backoff | Bench top set 100 x 5, back-offs 90 x 8, 8 | 5-8 | each row hints its own weight; the contract rules hold (printed in the pack log) |
| C-failed | Bench 105 x 5, 4, 4 after 100 x 8, 8, 8 | 5-8 | stays at 105 (inside 3 workouts of the step up, no ping-pong); no goal above 8 |

Contract rules the pack test checks on every row and every setting:
1. No goal above the range top (a body-weight move: the larger of its own cap and the top), except a set already
   above the top, which keeps its own count.
2. A heavier weight (more than 2 % up) means fewer reps on every set that had more than 1. Assisted moves are skipped,
   because there the weight is help.
3. An easy week is never heavier than last time and never asks for more reps than the normal week.
4. A step up of 25 % or less aims at least the range bottom on every set that reached it last time.

## Coach check (G3, 29 Nov 2026)

A fresh strength-coach reviewer read the first version of this table and marked 5 of 28 answers wrong. What changed:
- Rows 2 and 4 (wrong: a goal under the range after the step): after a step of 25 % or less, every set aims at
  least the range bottom (17.5 x 10; 10 x 12; lb 20 lb x 12). A bigger step keeps the formula and the "Add reps ...
  until you reach" line (5 kg stack: 20 x 6 after 15 x 12; 10 x 8 after 5 x 15). Tests: r660StepUp, r660Units, r660Pack rule 4.
- Row 10c (wrong: 90 x 10 under a 12-20 range): going lighter, the goals use the Epley estimate alone, so
  90 x 12, 12, 12. Small jumps still move the weight by the setting (R-350): 95 x 10 with "Add reps ... until you reach".
- Row 6 (wrong: the light day sets the heavy day's weight): the owner's call, R-138 (design section 6, C1).
- Row 9 (wrong: easy-week deadlift 180 x 2, 2, 1): kept by owner pushback 4 ("stop with 3 or more reps left");
  listed for him with the coach's 160 x 4, 4, 3.
- Header, row 5, E-many, E-one-rep (inconsistent or blank): the header now says jumps are a share of the weight;
  row 5 says the Target is worked out from Push A, as in row 9b; E-many and E-one-rep now show numbers.
- Kept, with the reason: row 7 comeback 8, 7, 6 (rule J, each set its own reps minus 2); row 11 RPE (owner's
  call, M); row 13 "198.4 lb" names the member's own logged weight as PREVIOUS shows it, not a hint; E-lb-hint
  15 lb (the app's lb dumbbell rack is in 5 lb steps, so there is no 17.5); a machine from another routine (row 5)
  still asks to pick the weight, because a different routine is often a different gym or machine.
- Added: the coach's three missing histories (C-cable5, C-backoff, C-failed).
