# Design

1. **One pure rule**, `plateMachineStepKg(gym, name)` in `apps/mobile/src/tracker/services/plateMath.ts`. `gym` is what
   `gymPlatesFor` already gives: null while the member changed nothing on the page.
   - no plate under 5 kg (10 lb) is on: 5 kg;
   - a name with the word "Smith": the smallest plate x 2, because a Smith machine is a bar;
   - a plate under 1.1 kg counts for bars only;
   - else null: the plates say nothing.
2. **Next weight**: `engine/progression.ts` hands it to `buildLadder` as `plateStepKg`. In `engine/weightLadder.ts` it is read
   only when the member picked nothing (`stackStepKg` is empty), only in kg, and only when it is bigger than the grid of the
   logged weights, or when there is no such grid (18 kg one time). A stack whose own weights show the same jump two times, 5 kg
   or more (12, 19, 26 kg), keeps its own weights. From there it works as the pick "5 kg" of F194.
3. **Buttons, warm-up sets, watch**: `lib/memberStep.ts` gets the plates as a third value; never less than the step that the
   exercise has of its own. A barbell: never less than its smallest plate x 2. Callers: EntryBar, ExerciseLogCard, activeWorkoutStore (stepSetValue), liveCard through
   workoutPresence, which now also listens to the plates.
4. **Words**: `machineStepLine` says "Most machines and cables go up 5 kg at a time, because your smaller plates are off. Tap to
   change it." on Automatic. The line over the plates names bars, machines and cables; in pounds (R-1145) and with a pick only bars.
5. The open workout asks again by itself: the plates are already part of the question (`gymKey` in `querySignature`). With its
   page closed, `store/targetStore.ts` listens to the plates, so the watch and the live card follow.

## Known limits (told, not repaired here)

- A leg press or a hack squat with plates on both sides goes up 5 kg; the member picks 10 kg on "Machine and cable steps".
- A Smith machine counts its weight as the page counts it; a bar that is not a multiple of the plates shows the next full step.
- A light cable goes from 5 to 10 kg with the small plates off. The way out stands in the line: tap it and pick 2.5 kg.

## States

| State | Next after 20 kg at the top of the reps |
|---|---|
| Nothing changed on the page | 22.5 (as before) |
| 1.25 off | 22.5; Smith machine 25 |
| 1.25 and 2.5 off | 25; Smith machine 30 |
| All plates off | 22.5 (the page says "No plates are on") |
| Pick 2.5 kg, small plates off | 22.5 |
| Another bar only | 22.5 |
| New member with no workout yet | no weight is made up |

## Impact map

| Place | Change |
|---|---|
| apps/mobile/src/tracker/services/coachTargets.ts | none: it already hands the plates and the pick on |
| apps/mobile/src/tracker/store/targetStore.ts | listens to the plates when the workout is minimised |
| apps/mobile/src/app/session/active.tsx | none |
| apps/mobile/src/ai/tools.ts | none: it reads the same targets |
