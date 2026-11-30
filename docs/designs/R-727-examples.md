# R-727 example table (gate G3)

What a card shows when it is new to a routine, today and after card R-727, under every "Previous values" setting.
The test `apps/mobile/test/db/r727PreviousFallback.test.ts` runs every row below on a real database (the demo
library, real workouts logged through the app's own save) and prints the table to the cloud test log.

Settings unless a row says otherwise: kg, easy weeks on their normal rule, "Always use all workouts for body-weight
moves" on. Routines: folder "Gym A" with Push A and Push B, folder "Gym B" with Push C. The member starts Push B
(or adds a card to it). "Compared with" is the past workout PREVIOUS, the row hints and the line under the name
read. "x" means "times": 20 x 16 is one set of 16 at 20 kg. PREVIOUS is the grey column; the "row hint" is the grey
number in an empty box that a tick saves.

| # | History (newest first) | Setting | Compared with today | Today | After R-727 |
|---|---|---|---|---|---|
| 1 | Bench never done anywhere | Same routine | none | blank PREVIOUS, no line, no hint | unchanged |
| 2 | Bench 20 x 16, 20 x 14 in Push A (24 Nov) | Same routine | none (line only) | PREVIOUS blank; line "Previous: 24 Nov · Push A" (info only); rows empty | compared with Push A 24 Nov: PREVIOUS 20 kg x 16, 20 kg x 14; rows hint 20 / 16 and 20 / 14; same line |
| 2a | as 2, card added mid-workout (+ Add exercise) | Same routine | none | as 2 today | as 2 after |
| 2b | as 2, Any workout | Any workout | Push A 24 Nov | PREVIOUS 20 x 16, 20 x 14 | unchanged |
| 2c | as 2, a workout left open from before "Same folder" was retired | Same folder (old draft) | none | as 2 today | as 2 after |
| 3 | Bench 20 x 16 in Push A (24 Nov), then 25 x 10 in Push B (27 Nov) | Same routine | Push B 27 Nov | 25 x 10 | unchanged: its own routine wins from the second time |
| 4 | Bench 100 x 8 in Push A, member uses lb | Same routine | none | blank | PREVIOUS shows the Push A set in lb as Push A itself would (100 kg = 220.5 lb); the row hints 220 lb (the rack at or below, R-660 F) |
| 5 | Dumbbell Bench 20 kg each x 12 in Push A | Same routine | none | blank | PREVIOUS 20 kg (each) x 12, row hint 20 / 12, the same counting Push A shows |
| 6 | Bench 60 x 10 in Push A, that workout later deleted | Same routine | none | blank (no line) | unchanged: a deleted workout is never read |
| 7a | Bench 50 x 6 in an easy week of Push A, nothing else | Same routine | none | blank, no line | unchanged (blank, no line) |
| 7 | Bench 50 x 6 in an easy week (27 Nov), 60 x 10 before it (24 Nov), both Push A | Same routine | none | line from 24 Nov | compared with 24 Nov: PREVIOUS 60 x 10, never the easy week |
| 8 | Bench 60 x 10 in Push A (24 Nov); editing Push B of 20 Nov (before it) | Same routine | none | blank | unchanged: a past workout reads only workouts before it |
| 8a | Bench 60 x 10 in Push A (18 Nov); editing Push B of 20 Nov | Same routine | none | blank; line "Previous: 18 Nov · Push A" | PREVIOUS 60 x 10 from 18 Nov |
| 9 | Leg Press (machine) 120 x 10, 10, 9 in Push A | Same routine | none for PREVIOUS; the Target already read Push A | Target "Pick a weight · 10, 10, 9"; PREVIOUS blank; KG empty | Target unchanged; PREVIOUS 120 x 10, 10, 9; KG box empty and no grey row hint (machines differ); the rep aims stay on the Target line |
| 9a | Cable Fly (cable) 15 x 12 in Push A | Same routine | as 9 | as 9 | as 9: PREVIOUS shown, weight not hinted |
| 9b | Leg Press 120 x 10 only in Push C (other folder) | Same routine | none | as 9 | as 9 |
| 9c | as 9, the member types 120 in set 1 | Same routine | none | set 2 hints nothing | set 2 hints 120 x 10 (the weight typed above, as on every card); a tick with the weight blank is refused, never saved as 0 kg |
| 10 | Bench in Push A as a top set 100 x 5 (card 1) and back-offs 90 x 8, 8 (card 2); Push B has both cards | Same routine | none | blank on both cards | each card reads its own card of Push A: 100 x 5 and 90 x 8, 8 |
| 11 | Bench in Push A with warm-ups 40 x 10, 60 x 5, then 80 x 8; Push B plans no warm-ups | Same routine | none | blank | PREVIOUS 80 x 8; no warm-up rows added (Push B's own rows stay as saved) |
| 12 | Push-ups (body weight) 20, 18 in Push A | Same routine | Push A (body-weight moves read every workout) | 20, 18 | unchanged |
| 14 | Bench 80 x 8, 8 in Push A (2 sets); Push B plans 4 sets | Same routine | none | blank | PREVIOUS 80 x 8 on sets 1-2, sets 3-4 blank PREVIOUS and hinted from the row above, as a routine's own last time of 2 sets does today |
| 15 | Bench 60 x 10 in Push B (10 Nov), then 80 x 8 in Push A (24 Nov) | Same routine | Push B 10 Nov | 60 x 10 | unchanged: "Same routine" means this routine's own last time once it exists |
| 13 | Bench 60 x 10 in Push C (other folder, Gym B) | Same routine | none | line "Previous: 24 Nov · Push C" | PREVIOUS 60 x 10 from Push C (the latest time anywhere, as the plan says) |

Rules the test checks on every row:
1. The line under the name always names the workout PREVIOUS came from (never a different one).
2. No numbers from an easy week, a deleted workout, or a workout after the one being edited.
3. Under "Any workout" nothing changes.
4. A machine or cable card whose Target says "Pick a weight" never hints a weight from another routine.

## numbers-coach (30 Nov 2026): 18 rows read, 2 marked wrong, 3 missing histories

- Rows 9 and 9a (machine and cable in the same folder: "prefill 120 kg, same gym"). Kept as designed and written
  down (B): R-660 D's Target already says "Pick a weight" for a machine or cable from any other routine, and the
  card must agree with its own Target line; a hinted 120 kg under "Pick a weight" is the mixed message the critic
  found (A1). A tick with the weight blank is refused, never saved with reps alone (row 9c, tested). Whether the
  same folder counts as the same machines is a Target rule (R-660 D) for a later card, listed for the owner.
- Missing 1 (a machine only in another folder): row 9b, same answer, tested.
- Missing 2 (only an easy week on record): row 7a, blank as today. A "Previous: 27 Nov · Push A (easy week)" line
  is a C item (the info line has always skipped easy weeks).
- Missing 3 (fewer sets last time than planned): row 14, tested.
- Extra (own routine older and lighter): row 15, tested.
