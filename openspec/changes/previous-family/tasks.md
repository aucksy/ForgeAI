# Tasks: previous-family

## 0. Batch 1 on fresh main (23 Dec 2026; branch build/previous-words)

Sections 1 to 3 below are the record of the old branch (hold/previous-family, never on main). A tick there means "done
on the old branch". Only the tasks in this section describe what this branch holds. Exact words: design.md "Batch 1".

- [x] 0.1 (proof: test 0.4) member app words taken from the old branch: apps/mobile/src/app/calendar.tsx, apps/mobile/src/app/routines/[id].tsx, apps/mobile/src/ai/localCoach.ts, apps/mobile/src/ai/system.ts, apps/mobile/src/app/(tabs)/coach.tsx, apps/mobile/src/db/seed/chat.ts, apps/mobile/src/tracker/components/RoutineImportSteps.tsx, apps/mobile/src/tracker/components/WorkoutRoutines.tsx, apps/mobile/src/tracker/engine/progressTop.ts, apps/mobile/src/tracker/engine/progression.ts, apps/mobile/src/tracker/services/coachNote.ts, apps/mobile/src/tracker/services/shareText.ts: design A1-A3, A5-A12, M1, M3-M5.
- [x] 0.2 (proof: test 0.4) lines the old branch missed or held: apps/mobile/src/components/analytics/MuscleSheet.tsx, apps/mobile/src/components/chat/SuggestedPrompts.tsx, apps/mobile/src/components/chat/payload.ts, apps/mobile/src/tracker/components/GymWodCard.tsx, apps/mobile/src/tracker/engine/readiness.ts, apps/mobile/src/app/ready.tsx: design N1-N6.
- [x] 0.3 (proof: text read, SHORT and promotional text counted) branding/mettleup/store/captions.json, branding/mettleup/store/listing-draft.txt, docs/ios/APP-STORE-LISTING.md, apps/mobile/qa/tools/compose_app_store_shots.py, deploy/panel/helpArticles.js: design S1, S2, S4, N7-N9.
- [x] 0.3b (proof: test 0.4) fresh review fixes of 23 Dec 2026, design N1 and N10-N14: apps/mobile/src/tracker/engine/bodyMap.ts trainedText, MuscleSheet.tsx, BodyMapSection.tsx, GymWodCard.tsx, apps/mobile/src/shop/checkIn.ts, apps/mobile/src/app/exercise/[id].tsx, apps/mobile/src/ai/orchestrator.ts, deploy/panel/helpArticles.js, the 2 store texts; previousNotLast.test.ts now reads every source file.
- [ ] 0.4 (proof: ci test job) unit tests in the same commit: apps/mobile/test/tracker/previousNotLast.test.ts, coachNote.test.ts, phase5ProgressTop.test.ts, shareText.test.ts, f304SteadyLine.test.ts, v0281.test.ts, engine/readiness.test.ts and apps/mobile/test/db/finishFirstWorkoutReal.test.ts.
- [ ] 0.5 (proof: Android phone run) flows that read a changed word: apps/mobile/qa/phase3-d.yaml, uat-rel-f59-ready.yaml, uat-rel-r728-b-ready.yaml, uat-k4.yaml.
- [ ] 0.6 (proof: Android part u878, crash scan read) the 2 F443 flows: apps/mobile/qa/uat-f443-profile-photo.yaml and apps/mobile/qa/uat-f443-feedback-voice.yaml, run first by apps/mobile/qa/uat-rel-r878-c-photos.yaml.
- [ ] 0.7 (proof: picture review) the calendar rest-days tile, the muscle sheet and the Ready page title read from the phone pictures.

Area: apps/mobile/src and apps/mobile/test, apps/dashboard (src and public), deploy/panel/helpArticles.js,
branding/mettleup/store, docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md. Docs: docs/changes/R-1112.json. No change to
scripts/ci, .github/workflows, apps/mobile/qa or .maestro (testing chat hold). Base: on top of R-1111
(land/previous-not-last); rebase onto main when it lands. Exact words: design.md.

## 1. Words

- [x] 1.1 (proof: test 2.1) apps/mobile/src/app/calendar.tsx, apps/mobile/src/app/routines/[id].tsx, apps/mobile/src/onboarding/introSlides.ts, apps/mobile/src/ai/localCoach.ts, apps/mobile/src/tracker/components/RoutineImportSteps.tsx, apps/mobile/src/tracker/components/WorkoutRoutines.tsx, apps/mobile/src/app/(tabs)/coach.tsx: design A1-A4, A6-A8, M2, M3.
- [x] 1.2 (proof: test 2.2) apps/mobile/src/tracker/engine/progressTop.ts, apps/mobile/src/tracker/engine/progression.ts, apps/mobile/src/tracker/services/coachNote.ts, apps/mobile/src/tracker/services/shareText.ts: design A9-A12; coachNote.ts cloudSystem and apps/mobile/src/ai/system.ts: M4, M5, with one line in docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md.
- [x] 1.3 (proof: test 2.3) apps/mobile/src/engine/overload.ts (69, 93, 120, 160, 170), apps/mobile/src/engine/insights.ts (40, 41, 49, 50), apps/mobile/src/engine/recovery.ts (69, 72, 81, 84, 85, 87) and apps/mobile/src/db/seed/chat.ts (240, 265, 282): design E1-E15, A5, M1. Only the words inside those strings change (git diff of src/engine shows 15 changed lines).
- [x] 1.4 (proof: test 2.4) apps/dashboard/src/crm/shop/MemberPoster.tsx, apps/dashboard/src/crm/brand/PhonePreview.tsx, deploy/panel/helpArticles.js, apps/dashboard/public/privacy.html: design D1, D2, D4, D5.
- [x] 1.5 (proof: picture 3.3) apps/dashboard/public/member-site/index.html English: 14 "...from your previous workout, so you know what to lift next."; 17 "MettleUp: beat your previous workout"; 18 "...Every set shows what you lifted in your previous workout."; 269 "Beat your <span class=\"hot\">previous workout.</span>"; 270 "<strong>Every set shows your weight and reps from your previous workout</strong>, so you know what to lift next."; 285 alt "...each set showing the previous workout's weight and reps..."; 297 "Each set shows your weight and reps from your previous workout."; 319 "The weight, the reps and the previous workout's numbers."; 352 "When you finish, see this workout's total kg next to your previous one."; 356 alt "Workout complete: 5,568 kg lifted, 876 kg more than the previous workout."; and the Hindi data-hi on 270, 352, 356 (design). apps/dashboard/public/home/index.html: design D6.
- [x] 1.6 (proof: picture 3.2) branding/mettleup/store/captions.json shots 1 and 3 and listing-draft.txt (design S1, S2, S4); re-make out/shot-01.png, out/shot-03.png and out/panorama-01-02-2160.png with `python branding/mettleup/store/compose.py`.

## 2. Tests (vitest in GitHub Actions; same commit)

- [x] 2.1 (proof: ci test job) apps/mobile/test/onboarding/welcomeIntro.test.ts:90-93 (title, body, "TARGET"), welcomeUat.test.ts:74-77, r917GymFirst.test.ts:158 (test name).
- [x] 2.2 (proof: ci test job) apps/mobile/test/tracker/phase5ProgressTop.test.ts:144,149 ("· previous: 2 Aug", "· previous: 10 Mar 2025"); coachNote.test.ts:58,66-68,73 and f304SteadyLine.test.ts:153 ("your previous push workout"); shareText.test.ts:346 ("in the newest one"); apps/mobile/test/db/finishFirstWorkoutReal.test.ts:57 regex adds `previous push|previous workout` (critic A4).
- [x] 2.3 (proof: ci test job; the scan rules run in a Python copy on the edited tree, 20 Dec 2026: no hit, 3 and 2 long-break lines) apps/mobile/test/engine/overload.test.ts unchanged and green; phase2Screens.test.ts:82 sample takes the new E6 words (76 "up 20%" unchanged). apps/mobile/test/tracker/previousNotLast.test.ts gains (a) a scan of string literals (with `${...}` taken out first) in calendar.tsx, routines/[id].tsx, introSlides.ts, RoutineImportSteps.tsx, WorkoutRoutines.tsx, progressTop.ts, progression.ts, coachNote.ts, shareText.ts, seed/chat.ts and the 3 engine files for `\blast (time|workouts?|session|on|done)\b` and `\b(your|from your|· )last \$\{` (raw literal), never matching "in the last ${n} days"; (b) in the 3 engine files no `\b(today|sessions?|volume)\b` in a string, except "of protein to go today"; (c) the new long-break words are in progression.ts (critic C2); (d) a negative sample the scans flag.
- [ ] 2.4 (proof: ci panel job) apps/dashboard tests and typecheck green.

## 3. Ship

- [ ] 3.1 (proof: ci green, robot LANDED line) a land/previous-family commit "R-1112 ..." with docs/changes/R-1112.json, after R-1111 is on main.
- [x] 3.2 (proof: picture review) the re-made store pictures 1 and 3 read: new words, no cut letters, the panorama joins; shots 2 and 4-8 came out pixel-identical. The phone screen inside shot 3 is the old 9 Nov capture ("Kg lifted today", "Last time: 4,692 kg"): owed with the next store pictures run.
- [x] 3.3 (proof: picture review) a picture of the website hero at 360 wide (local static server, 20 Dec 2026): "Beat your / previous / workout." on 3 lines, nothing cut.
- [ ] 3.4 (proof: picture review) Calendar rest-days tile and the coach card from the next phone round on main ("since previous workout" not shrunk below its neighbour); if no flow shows it, owed with the hold list.

## Open from build

No open question.
