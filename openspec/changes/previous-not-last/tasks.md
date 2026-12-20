# Tasks: previous-not-last

Area: apps/mobile (apps/mobile/src words, apps/mobile/test unit tests). Docs: docs/changes/R-1111.json. No change to
scripts/ci, .github/workflows, apps/mobile/qa or .maestro (testing chat hold).

## 1. Words (apps/mobile/src)

- [x] 1.1 (proof: test 2.1, test 2.2) apps/mobile/src/tracker/lib/exercisesView.ts and apps/mobile/src/tracker/engine/progressTop.ts: words 9 and 6 of design.md, and their doc comments; docs/system-map/features.json F-phone-1110 name says "Previous: date".
- [x] 1.2 (proof: test 2.3) apps/mobile/src/tracker/engine/progression.ts fromOtherRoutine: words 7 and 8.
- [x] 1.3 (proof: test 2.4) apps/mobile/src/app/ready.tsx, apps/mobile/src/app/stats.tsx, apps/mobile/src/components/chat/cards/WorkoutPlanCard.tsx: words 1, 3, 4, 5. Not MuscleSheet.tsx (design.md line 2). The changed Statistics row gets a hidden test name (testID `stats-main-exercise-<id>`; LinkRow in apps/mobile/src/components/stats/parts.tsx gains an optional testID), because the pre-push tap lint (R-874 part 7) asks for one on a changed row.

## 2. Tests (vitest in GitHub Actions)

- [x] 2.1 (proof: ci test job) apps/mobile/test/tracker/redesignR5.test.ts: "Previous: 12 Oct" / "Previous: 2 Mar 2025", and the test name.
- [x] 2.2 (proof: ci test job) apps/mobile/test/tracker/phase5ProgressTop.test.ts: "Previous: 77.6 kg · 2 Aug" / "Previous: 171.1 lb · 2 Aug 2025".
- [x] 2.3 (proof: ci test job) apps/mobile/test/tracker/r660OtherRoutine.test.ts and apps/mobile/test/db/historyScopeReal.test.ts: "Done before in Pull A:", "Done before in another workout", "Done before in Gym 2.", and the test names.
- [x] 2.4 (proof: ci test job) apps/mobile/test/tracker/previousNotLast.test.ts (new): the 3 screen files hold the new words and no `Last:` or `Last trained` in a string (kept words such as "Last 7 days" are not scanned for); negative: the same scan flags a sample `Last: 12 Oct` line.
- [x] 2.5 (proof: a laptop run of the testing chat's check) scripts/ci/last_word_check.py, fetched from commit e9a1d8095 (not on this branch), lists no hit on this branch.

## 3. Ship

- [ ] 3.1 (proof: ci green, robot LANDED line) a land/previous-not-last commit "R-1111 ..." with docs/changes/R-1111.json; ci.yml green; the robot lands it.
- [ ] 3.2 (proof: picture review) a picture of Statistics "Main exercises" or Profile > Exercises with "Previous: <date>" from the next phone round on main (Android; iPhone runs the same shared code, noted).
