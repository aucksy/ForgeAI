# Tasks: safe-exercise-steps

Read design.md first. Tests first: red, then green. Laptop: one small test file at a time; the rest runs in GitHub Actions. Never edit: src/engine/*, src/db/schema.ts, any other field of an exercise.

## 1. The red test (apps/mobile)
- [x] 1.1 New file `apps/mobile/test/tracker/r1146SafeSteps.test.ts` with the eight rules of design D2, over the whole `CATALOG`. Serves every scenario of "The steps make the weight safe". Proof: red on the old texts, and it names the bad exercises.

## 2. The texts (docs and apps/mobile)
- [x] 2.1 `docs/exercise-library/part_A.json` to `part_E.json`: for each key in `steps.json` the field `steps` becomes `new`. Then `python apps/mobile/scripts/build-exercise-catalog.py docs/exercise-library` writes `apps/mobile/src/tracker/catalog/catalogData.ts`. Proof: the script ends without a problem, test 1.1 is green, and a script shows that only `steps` changed.
- [x] 2.2 `docs/exercise-library/SPEC.md`: "each one short sentence (max ~14 words, max 110 characters)" becomes "one or two short sentences each, at most 110 characters"; the line "One safety cue at most, only where it matters." goes, and in its place stand the eight rules of design D2. Proof: read back.

## 3. Papers
- [x] 3.1 `PROGRESS.md`, waiting list: "R-1146 (F613): safer steps on 97 exercises", with the What's new line "Safer steps for 97 exercises. They now say how to set the safety stops, lock the machine and put the bar back." Proof: read back.
- [x] 3.2 `docs/system-map/features.json`, row F-phone-711: the steps follow the safety rules of SPEC.md, tested for every exercise; `wi` R-1146. Proof: the map test in CI.

## 4. Proof
- [x] 4.1 A coach read the texts (`steps.json`), and a first-time reader read them cold. Proof: review.md.
- [x] 4.2 A fresh helper reviews the change. Proof: review.md.
- [ ] 4.3 CI of `land/safe-steps` is green, the phone round that it needs is green. Proof: the run ids.
- [ ] 4.4 `apps/mobile/qa/uat-rel-pics-own.yaml` (part upic) opens Wide-Grip Bench Press, the exercise with the longest steps: "How to" page and demo sheet. Proof: pictures rel-pics-07, 07b and 07c on both phone settings, read: no cut text, step 4 can be reached.

## Open from build

- The fresh review found one new danger (a dumbbell between the feet and a step back onto a box) and four more exercises. Answer: all taken, the count is 97 and the rules are eight.
