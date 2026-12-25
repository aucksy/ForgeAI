# Design: safe-exercise-steps (R-1146, F613)

## How the steps reach a member, by reading
- Source: `docs/exercise-library/part_A.json` to `part_E.json`, field `steps`.
- `apps/mobile/scripts/build-exercise-catalog.py docs/exercise-library` (run from `apps/mobile` with `../../docs/exercise-library`) writes `apps/mobile/src/tracker/catalog/catalogData.ts`. It refuses more than 4 steps and more than 110 characters.
- Two places read `catalogEntry(key).steps` live: the exercise page (`src/app/exercise/[id].tsx`) and the "how to" sheet (`src/tracker/components/ExerciseDemoSheet.tsx`). Nothing is stored on the phone, so an update shows the new steps at once and no saved data changes.

## D1. The texts
`steps.json` in this folder is the only list: for each key the old steps, the new steps, the kind (P1, P2, P3) and the source. The builder copies `new` into the parts and runs the script. No other field of an exercise changes. Sources S1 to S14 stand in `sources.md`; "coach judgement" is an AI reading, no certified person has read the texts.

## D2. The rules (test and SPEC.md)
1. A Smith machine exercise hooks the bar back. With the bar over or on the body it sets the safety stops before the bar is unhooked. Four exercises hold the bar in hanging arms (deadlift, row, shrug, upright row): they need only the hook.
2. A step that opens a safety lock has a later step that closes it.
3. A barbell on the back, on the front of the shoulders or pressed from the upper chest comes from a rack or has safety bars, and goes back. The overhead squat is not in this rule: its text says how to drop the bar.
4. A barbell press over the chest or the neck names safety bars or a spotter in step 1. An arm exercise over the face or the head starts light, and names a spotter for a heavy bar.
5. In a split squat with a bar and on a single-leg press, the bar is hooked or racked, or the plate is locked, before the member changes legs. (In a lunge or a step-up the member stands on both feet between two reps, so the bar may stay on the back.)
6. An assisted machine and a band say how to get off. A step-up lowers the other foot first.
7. A machine that moves by itself (treadmill, elliptical, stair climber) stops before the member steps off.
8. With a weight on a belt the member ends with the feet on a box or a step, and holds no dumbbell between the feet.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow |
|---|---|---|---|
| catalogData.ts, `steps` | exercise page, "how to" sheet in a workout | still works: exercise page, the four steps show with their numbers; still works: "how to" sheet in a workout, the same four steps show under the moving demo | test/tracker/r1146SafeSteps.test.ts, test/tracker/phase2Catalog.test.ts, flow uat-rel-pics-own.yaml (pictures 07, 07b, 07c) |
| catalogData.ts, all other fields | search, suggestions, body map, import, saved workouts | still works: search; still works: suggestions; still works: body map; still works: import; still works: saved workouts: each of them reads fields that are the same as before | test/tracker/phase2Catalog.test.ts, exerciseSearchEveryday.test.ts, partExercises.test.ts, phase4Import.test.ts; apply script: only `steps` changed in 402 exercises |

## Who sees what

| Who | What they see |
|---|---|
| Each member, with or without a gym, Android and iPhone | The safer steps on 97 exercises after the app update |
| Member with an older app version | The old steps until the update |
| Member with an own photo or video on an exercise | The same photo, and the new steps where the steps show today |
| Gym owner, desk, trainer, HQ | No change |

## Other side

| Action | Who must know | How and how fast |
|---|---|---|
| New steps in the app | Members | One line in What's new with the release |
| New steps in the app | Gym owner, desk, trainer, HQ | none: they do not see the steps and have nothing to do |
