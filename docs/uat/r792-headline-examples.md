# R-792 finish headline: example histories (G3 table)

Made by the real app code (progression engine, the box's target fill, the "Every target met" rule and the finish
card's kg headline) in `apps/mobile/test/tracker/r792HeadlineSamePrevious.test.ts`, printed in CI run 47616302036
on commit 860f07470 (6 Dec 2026). One exercise per row.

- Setting: sets and rep range of the exercise (easy week = the deload week).
- Previous: the sets of the workout the box shows as "Previous" (kg x reps).
- Done: the sets logged today.
- Box target: the weight and per-set rep goals the box showed today.
- Headline: the big line on the finish card for this exercise.
- Compared with: what the finish card compared today against.

| Example | Setting | Previous | Done | Box target | Headline | Compared with |
|---|---|---|---|---|---|---|
| same-day repeat at the same numbers (20 x 10 after 20 x 10) | 1 sets 8-12 | 20 x 10 | 20 x 10 | 20 kg, goals 11 | Same as previous | Previous: 200 kg in the box's Previous |
| half last time's weight | 3 sets 8-12 | 40 x 10, 40 x 10, 40 x 10 | 20 x 11, 10 x 12, 5 x 12 | 40 kg, goals 11/11/11 | Lighter than previous. Every workout counts. | Previous: 1,200 kg in the box's Previous |
| beat: every set as suggested (+1 rep) | 3 sets 8-12 | 60 x 9, 60 x 9, 60 x 9 | 60 x 10, 60 x 10, 60 x 10 | 60 kg, goals 10/10/10 | +180 kg more than previous | Previous: 1,620 kg in the box's Previous |
| match: same numbers as last time | 3 sets 8-12 | 60 x 9, 60 x 9, 60 x 9 | 60 x 9, 60 x 10, 60 x 10 | 60 kg, goals 10/10/10 | +120 kg more than previous | Previous: 1,620 kg in the box's Previous |
| first-ever workout of the exercise | 3 sets 8-12 | none | 20 x 8, 20 x 8, 20 x 8 | 0 kg, goals  | Your number to beat next time. | (nothing) |
| top of the range: heavier weight, fewer reps, as suggested | 3 sets 5-8 | 100 x 8, 100 x 8, 100 x 8 | 105 x 6, 105 x 6, 105 x 6 | 105 kg, goals 6/6/6 | Every target met. | Previous: 2,400 kg in the box's Previous |
| deload / easy week, sets as suggested | 3 sets 8-12, easy week | 60 x 10, 60 x 10, 60 x 10 | 60 x 11, 60 x 11, 60 x 11 | 60 kg, goals 11/11/11 | +180 kg more than previous | Previous: 1,800 kg in the box's Previous |
| strength setting 3-5 reps, +1 rep as suggested | 5 sets 3-5 | 120 x 3, 120 x 3, 120 x 3, 120 x 3, 120 x 3 | 120 x 4, 120 x 4, 120 x 4, 120 x 4, 120 x 4 | 120 kg, goals 4/4/4/4/4 | +600 kg more than previous | Previous: 1,800 kg in the box's Previous |
| endurance setting 12-15 reps, one set short | 3 sets 12-15 | 30 x 12, 30 x 12, 30 x 12 | 30 x 12, 30 x 13, 30 x 13 | 30 kg, goals 13/13/13 | +60 kg more than previous | Previous: 1,080 kg in the box's Previous |
