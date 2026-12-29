# Tasks (member app only)

- [x] 1. The reported case fails first: `apps/mobile/test/db/targetSettingsReal.test.ts`, "a new member: 20 kg on a cable...". Proof: 22.5 instead of 25 on 29 Dec, 13:09
- [x] 2. `plateMachineStepKg` in `apps/mobile/src/tracker/services/plateMath.ts`; `plateStepKg` in `apps/mobile/src/tracker/engine/weightLadder.ts` and `apps/mobile/src/tracker/engine/progression.ts`. Proof: `apps/mobile/test/tracker/r1414PlatesForMachines.test.ts`, "the next weight"
- [x] 3. `apps/mobile/src/tracker/lib/memberStep.ts` and its callers: EntryBar, ExerciseLogCard, activeWorkoutStore, liveCard, workoutPresence, setEntry. Proof: the same test file, "the + and − buttons, the warm-up sets and the watch"
- [x] 4. Words in `apps/mobile/src/tracker/services/targetChoices.ts`, `apps/mobile/src/tracker/components/MachineStepCard.tsx`, `apps/mobile/src/tracker/components/PlateSetupCard.tsx`. Proof: the same test file, "the page Plates and bars"
- [ ] 5. Phone flow `apps/mobile/qa/uat-rel-r1414-plates.yaml` with `sub-uat-r1414-plate.yaml`, part u1414 in `apps/mobile/qa/run-device-qa.sh`. Proof: run id in `docs/changes/R-1414.json`
- [x] 6. The 10 points of the reader (review.md). Proof: `apps/mobile/test/tracker/r1414PlatesForMachines.test.ts`, `apps/mobile/test/tracker/notifAudit.test.ts` and `apps/mobile/test/db/targetSettingsReal.test.ts`, green on 29 Dec, 13:29
- [ ] 7. Whole code check on the branch, then the whole Android rounds of the version. Proof: run ids in `docs/changes/R-1414.json`

## Open from build

None.
