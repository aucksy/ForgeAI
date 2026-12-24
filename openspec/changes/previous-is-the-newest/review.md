# Review: F350, Previous shows your newest number (goldfish-critic, 24 Dec 2026, 21:25 IST)

Verdict: not ready. 4 A, 5 B, 4 C. Decisions of the lane manager stand under "Answer".

**Main decision (answers A3, B5, and the size of the change).** The owner wrote the wanted result in the tracker row F350: "if this routine's own record is old (for example over 8 weeks), PREVIOUS, the next-set numbers and the target use your latest time anywhere, and the line says where they came from." And his rule of 5 Dec 2026 (R-698 H2) keeps this routine's own 60 kg of 6 days ago for an added exercise. So the plan does NOT get a second rule for added exercises. One rule for all: the routine's own number for 8 weeks, then the newest one. That is the rule of R-951, built and switched off. The case "added, own number 5 weeks old, newer one elsewhere" stays the routine's number on purpose, because "Same routine" asks for it; "Any workout" is the way to the newest number.

| # | Finding | Answer |
|---|---|---|
| A1 | The weight box is empty for a machine or cable exercise that fell back (activeWorkoutStore.ts 2055 to 2057, 2105); the notification and the watch goal too | Fix as the critic writes: the Target's own weight fills the box; only a fallen-back card with no Target keeps the question. In D4, task 2.2, the spec |
| A2 | f350PreviousReal.test.ts 248 compares a field that does not exist (`weightKg`): a false green | Reopen 1.1: use `rowTargetFill(t)`, the box equals `targetWeightKg` and is above 0. Take "measured" and "6 of 8" back until it ran again |
| A3 | The rule for added exercises reverses R-698 H2 | The extra rule goes out of the plan (main decision). r698LooseReal.test.ts 140 stays as it is and is named as "still works" |
| A4 | uat-rel-r951.yaml 88 to 91 wants the old setting words | Into task 3.1 with the new words |
| B1 | The note has three rules | One rule: the note comes from the same workout as PREVIOUS; easy weeks and warm-ups only are skipped as there. No number = no note. D5, D7 and the spec say the same. Narrowed on 24 Dec 2026: no note goes away for members outside this fault. |
| B2 | A workout that is open during the update shows two workouts | Cards with no ticked set read PREVIOUS again when the workout is opened again; a card with a ticked set keeps its numbers, Target included. One test each |
| B3 | r951ActiveWorkout.test.ts 83 to 86 wants the old line | Named in task 1.2 with the exact new line |
| B4 | No phone flow adds an exercise | u951 adds a machine that is not in the routine and reads the line, the weight box and the notification |
| B5 | One machine, two ways | A machine never done in this routine keeps the question, as today. One done here long ago takes the newest weight; the line under PREVIOUS says where it is from. In the owner summary as a decision |
| C1 | Edited old workout uses the routine of now | A state in the design, with a test |
| C2 | "Only two cases turn red" | Reworded; the extra cases go with the extra rule |
| C3 | Members without suggested weights | A state in the design: PREVIOUS still shows, the box stays as with that setting today |
| C4 | Hevy's behaviour for an added exercise is not known | One line in "Open from build": the owner's recordings are looked at in the build; not known = said so |
