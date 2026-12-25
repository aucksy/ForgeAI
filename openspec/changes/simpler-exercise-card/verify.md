# Verify: simpler-exercise-card

The rows of the scenarios, one for each with its proof and PASS, come later from a fresh checker (task 4.6). Below stand the lists of tasks 1.4 and 1.6, read on 25 December 2026. Paths are under `apps/mobile/`.

## Task 1.4: old words of the tips and the heads

**(a) Tips.** "so you move up to", "lower the target total", "Reps fell under" and "so a step back to": 0 hits under `apps/mobile`.

**(b) Heads.** `Previous.{1,14}Target` and `target [0-9]` under `qa` and `test`: 46 hits. No check reads the old head on a weight-change day.

| Place | Text | Label |
|---|---|---|
| qa/phase9-p.yaml:95 | `element: "Previous, Target and notes come from the previous time you did the exe` | neither: the words of a setting |
| qa/sub-uat-r952-after-target.yaml:2 | `ds 20 kg: 18, 13, 12, so Previous 840 kg and Target 860 kg;` | normal day (comment) |
| qa/sub-uat-r952-after-target.yaml:15 | `t: "^(TOTAL OF ALL SETS: )?Previous.840.kg.· Target.860.kg$"` | normal day |
| qa/tools/shift_hevy_dates.py:6 | `the box the tests check ("Previous 900 kg · Target ...")` | normal day (comment) |
| qa/uat-rel-3-goals.yaml:32 | `)?\\. Total of all sets: Previous 1,440.kg · target 1,560.kg\\. 0.kg done · 1,560.kg to go\\.$"` | normal day |
| qa/uat-rel-3-goals.yaml:94 | `)?\\. Total of all sets: Previous 1,440.kg · target 1,560.kg\\. 0.kg done · 1,560.kg to go\\.$"` | normal day |
| qa/uat-rel-4-workout.yaml:40 | `"^(TOTAL OF ALL SETS: )?Previous.1,440.kg.· Target.1,560.kg$"` | normal day |
| qa/uat-rel-r454-b-incline-lateral.yaml:39 | `"^(TOTAL OF ALL SETS: )?Previous.1,720.kg.· Target.1,800.kg$"` | normal day |
| qa/uat-rel-r454-b-incline-lateral.yaml:50 | `"^(TOTAL OF ALL SETS: )?Previous.1,720.kg.· Target.1,800.kg$"` | normal day |
| qa/uat-rel-r454-c-dip-first.yaml:57 | `: "^(TOTAL OF ALL SETS: )?Previous.39.reps.· Target.40.reps$"` | normal day |
| qa/uat-rel-r576-b-normal-and-step.yaml:33 | `D: "^(TOTAL OF ALL SETS: )?Previous.360.kg.· Target.380.kg$"` | normal day |
| qa/uat-rel-r673-b-met-typed.yaml:4 | `hine 10 x 11, 10 x 12, 15 x 10 = 380 kg (its target 380 kg);` | normal day (comment) |
| qa/uat-rel-r673-b-met-typed.yaml:5 | `ise 22.5 kg x 15, 13, 12, 14 = 1,215 kg (its target 1,215 kg; dumbbells count both sides).` | weight-change day (comment): numbers alone; the check of that flow reads the new head |
| qa/uat-rel-r673-every-target-met.yaml:4 | `Machine 10 x 11, 10 x 12, 15 x 10 = 380 kg (target 380 kg against 360 kg);` | normal day (comment) |
| qa/uat-rel-r673-every-target-met.yaml:5 | `t step: 22.5 kg x 15, 13, 12, 14 = 1,215 kg (target 1,215 kg against 1,420 kg; run` | weight-change day (comment): numbers alone; the check of that flow reads the new head |
| qa/uat-rel-r673-every-target-met.yaml:29 | `D: "^(TOTAL OF ALL SETS: )?Previous.360.kg.· Target.380.kg$"` | normal day |
| qa/uat-rel-r727-previous.yaml:28 | `element: "Previous, Target and notes come from the previous time you did the exe` | neither: the words of a setting |
| qa/uat-rel-r951.yaml:3 | `F349: the live box reads "Previous 900 kg · Target 945 kg" on ONE line (it wrapped as "Previous total: .` | normal day (comment) |
| qa/uat-rel-r951.yaml:87 | `.] The first time in a routine, Previous and Target come from your newest other workout with this exercis` | neither: the words of a setting |
| qa/uat-rel-r951.yaml:175 | `D: '^(TOTAL OF ALL SETS: )?Previous.900.kg.· Target.[0-9,]+.kg$'` | normal day |
| qa/uat-rel-r952-b-target.yaml:6 | `#    20 kg, 18, 13, 12 (Previous 840 kg, Target 860 kg), with no "went past" note.` | normal day (comment) |
| qa/uat-rel-r952-b-target.yaml:13 | `L OF ALL SETS head and the one-line Previous/Target).` | normal day (comment) |
| qa/uat-rel-r952-c-after-life.yaml:3 | `Dumbbell Curl holds 20 kg (Previous 840 kg, Target 860 kg) and the Barbell Curl's move-up words. Then it` | normal day (comment) |
| test/tracker/historyScope.test.ts:97 | `_CHOICES) expect(c.line).toMatch(/^Previous, Target and notes come from the (previous\|last) time you did/` | neither: the words of a setting |
| test/tracker/historyScope.test.ts:101 | `e. The first time in a routine, Previous and Target come from your newest other workout with this exercis` | neither: the words of a setting |
| test/tracker/r1154WeightHead.test.ts:3 | `* 3,150 kg"), never "Previous 3,600 kg · Target 3,150 kg", which read as going backwards. Words only:` | weight-change day (comment): names the old head as the fault |
| test/tracker/r1154WeightHead.test.ts:65 | `leOn, c.tips]).toEqual(['Previous 1,620 kg · Target 1,800 kg', '0 kg done · 1,800 kg to go', 'head', []])` | normal day |
| test/tracker/r1154WeightHead.test.ts:66 | `toBe('Total of all sets: Previous 1,620 kg · target 1,800 kg. 0 kg done · 1,800 kg to go');` | normal day |
| test/tracker/r1154WeightHead.test.ts:71 | `, c.box.titleOn))).toBe('New weight 105 kg · target 3,150 kg. Total of all sets: 0 kg done · 3,150 kg to` | weight-change day: the new head |
| test/tracker/r1154WeightHead.test.ts:88 | `), box.titleOn]).toEqual(['Previous 720 kg · Target 720 kg', 'head']);` | normal day |
| test/tracker/r516LiveBox.test.ts:34 | `e numbers: previous 840 (every working set), target 880 (the goals shown, 18, 14, 12)', () => {` | normal day |
| test/tracker/r516LiveBox.test.ts:42 | `expect(b.head).toBe(kg("Previous 840 kg · Target 880 kg"));` | normal day |
| test/tracker/r516LiveBox.test.ts:52 | `expect(b.head).toBe(kg("Previous 840 kg · Target 880 kg"));` | normal day |
| test/tracker/r516LiveBox.test.ts:106 | `expect(b.head).toBe(kg("Previous 1,050 kg · Target 943 kg"));` | weight-change numbers, `liveBox` called without the weight: the function keeps the plain head then. The card always gives the weight |
| test/tracker/r576TargetBox.test.ts:117 | `it('the box: Previous 360 kg (warm-up out), target 380 kg, no reason, the "i" as always', () => {` | normal day |
| test/tracker/r660Box.test.ts:75 | `it('today\'s target 1,890 kg (105 x 6, 6, 6) under Previous 2,400 kg, wit` | weight-change day: the name of the test; it reads numbers, not the head |
| test/tracker/r951ActiveWorkout.test.ts:7 | `*        "Previous 980 kg · Target 1,000 kg", one line (the card shrinks it before it wo` | normal day (comment) |
| test/tracker/r951ActiveWorkout.test.ts:57 | `'Previous, Target and notes come from the previous time you did the exe` | neither: the words of a setting |
| test/tracker/r951ActiveWorkout.test.ts:62 | `describe('F349: the Previous / Target line is short enough for one line', () => {` | normal day |
| test/tracker/r951ActiveWorkout.test.ts:67 | `it('kilos: "Previous 980 kg · Target 1,000 kg"', () => {` | normal day |
| test/tracker/r951ActiveWorkout.test.ts:69 | `)]), total).head).toBe(kg('Previous 980 kg · Target 1,000 kg'));` | normal day |
| test/tracker/r951ActiveWorkout.test.ts:71 | `it('reps: "Previous 39 reps · Target 40 reps"', () => {` | normal day |
| test/tracker/r951ActiveWorkout.test.ts:73 | `]), total).head).toBe(kg('Previous 39 reps · Target 40 reps'));` | normal day |
| test/tracker/r951ActiveWorkout.test.ts:88 | `const l = liveBoxLine('Previous 980 kg · Target 1,000 kg');` | normal day |
| test/tracker/r951ActiveWorkout.test.ts:137 | `expect(spokenBox(kg('Previous 980 kg · Target 1,000 kg'), true)).toBe(kg('Total of all sets: Previo` | normal day |
| test/tracker/r951ActiveWorkout.test.ts:138 | `880 kg'), true)).toBe(kg('Total of all sets: target 880 kg'));` | normal day |

## Task 1.6: "to beat"

"to beat" under `src`, `test` and `qa`: 106 hits. No line of the exercise card or of See exercises says it any more. The words that this change took away stand as "target" now: `kgToBeatLine` and `repsToBeatLine` in `src/tracker/lib/kgTarget.ts`, their unit tests (`kgTarget`, `r366RepsLastTime`, `r454RepFloor`, `r499KgWords`, `r60RepsToBeat`, `r957TotalEverywhere`), and the checks of `qa/uat-rel-r957.yaml` and `qa/ios-r951-active.yaml` ("changed", so no hit is left).

| Place | Text | Label |
|---|---|---|
| qa/js/uat-widget.js:4 | `ssumed. 0.72.0 (R-320): the widget says what to beat, R-499 words: "Workout: Push Day A. 6 exercises. Bar` | comment |
| qa/tools/compose_app_store_shots.py:31 | `(4, "A new number", "to beat", "Every workout ends with your total.", "ios-s4-fin` | store picture title, no word of the app |
| qa/uat-k1.yaml:50 | `0.72.0 (R-320): the Today widget shows what to beat on the routine's first lifts, so it is spoken` | comment |
| qa/uat-rel-15-inuse-journey.yaml:13 | `#      and "Next ...", no kg to beat; R-457: MACHINE IN USE); a middle tap keeps it (R-45` | comment |
| qa/uat-rel-15-inuse-journey.yaml:203 | `its In use has no "Next" line; never the kg to beat.` | comment |
| qa/uat-rel-15-inuse-journey.yaml:204 | `- assertNotVisible: '.*to beat the previous total.*'` | negative check: these words must not show; stays |
| qa/uat-rel-15-inuse-journey.yaml:420 | `es for this machine's next set, never the kg to beat.` | comment |
| qa/uat-rel-15-inuse-journey.yaml:427 | `- assertNotVisible: '.*to beat the previous total.*'` | negative check: these words must not show; stays |
| qa/uat-rel-3-goals.yaml:30 | `# R-351: the kg to beat is 60 x (10 + 9 + 7) = 1,560 kg, over last time's 60` | comment |
| qa/uat-rel-3-goals.yaml:92 | `# R-351: the kg to beat is 60 x (10 + 9 + 7) = 1,560 kg, over last time's 60` | comment |
| qa/uat-rel-9-demo-first.yaml:88 | `FIND: '.*Your number to beat next time\..*'` | finish page |
| qa/uat-rel-r344-a-switch.yaml:63 | `------------------------- workout A, the one to beat` | comment |
| qa/uat-rel-r358-b-switch.yaml:64 | `line under it). Today's total is the number to beat next time.` | comment |
| qa/uat-rel-r358-b-switch.yaml:69 | `element: "Your number to beat next time.*"` | finish page |
| qa/uat-rel-r576-c-break.yaml:9 | `#     nothing to beat after a long break, so the card shows the Target lin` | comment |
| qa/uat-rel-r673-f-easy-week.yaml:152 | `s previous, so the kg card says "Your number to beat next` | comment |
| qa/uat-rel-r957.yaml:220 | `# workout here ("Your number to beat next time", run 48468119327), so the list is photogr` | comment |
| src/app/(tabs)/profile.tsx:11 | `*     (today's Up next and what to beat, following the chip: Kg lifted, Duration; none on Re` | comment |
| src/app/today.tsx:168 | `// OWNER-INBOX #9: each exercise's kg to beat; tap for each set's weight × reps.` | comment |
| src/db/repos/prRepo.ts:155 | `no record, but its sets still count as what to beat.` | comment |
| src/lib/whatsNew.ts:485 | `hone shows "In use" and how many kg you need to beat your previous total.' },` | old What's new |
| src/lib/whatsNew.ts:664 | `{ text: 'During a workout, the "kg to beat" and the PREVIOUS column now come from the same last` | old What's new |
| src/lib/whatsNew.ts:666 | `{ text: 'Match the "kg to beat" exactly and the app says "reached". It says "beaten` | old What's new |
| src/lib/whatsNew.ts:824 | `exercise shows how many kilos you still need to beat last time. It turns green when you do.' },` | old What's new |
| src/lib/whatsNew.ts:878 | `'In a routine, each exercise shows the kilos to beat, and each set shows what to aim for.' },` | old What's new |
| src/tracker/components/ExerciseKgRow.tsx:4 | `set's weight × reps. An exercise with no kg to beat (a first time, a hold, an easy week) shows` | comment |
| src/tracker/components/ExerciseKgRow.tsx:6 | `t 2026): a move with no kilos shows its REPS to beat and opens to each set's reps.` | comment |
| src/tracker/components/ExerciseKgRow.tsx:26 | `tal never says "each" (it was "1,800 kg each to beat"); "each" stays on` | comment |
| src/tracker/components/ExerciseLogCard.tsx:323 | `// OWNER-INBOX #9: the kg to beat and what the open sets need (decision 2 A: at most 2` | comment |
| src/tracker/components/ExerciseLogCard.tsx:839 | `do I need that part?"): with kilos (or reps) to beat, the box shows the` | comment |
| src/tracker/components/MachineInUse.tsx:19 | `* lines instead of the kg to beat: "Previous 60 kg × 8" (grey) and "Next 62.5 kg × 8"` | comment |
| src/tracker/components/TotalHead.tsx:4 | `is open and after the last one), the "990 kg to beat" line on See exercises, and the finish screen's list` | comment |
| src/tracker/components/progress/TodayGoalCard.tsx:2 | `oday" card: today's Up next workout and what to beat in it, in the mode the` | comment |
| src/tracker/db/exerciseManage.ts:107 | `* what a later workout has to beat (the frozen detector's "before" includes them).` | comment |
| src/tracker/db/exerciseManage.ts:111 | `* set a record nor stand as one to beat — so Home's record count, the strength score and the` | comment |
| src/tracker/db/exerciseManage.ts:154 | `no record, but its sets still count as what to beat.` | comment |
| src/tracker/db/importWrite.ts:358 | `no record, but its sets still count as what to beat.` | comment |
| src/tracker/engine/progression.ts:124 | `2026): the version tip ALSO carries numbers to beat (B2cap, Tcap, B1easy, A2zero):` | comment |
| src/tracker/engine/progression.ts:148 | `* coachTargets): no kg or reps to beat this time (kgTarget 'beatPlan').` | comment |
| src/tracker/engine/progression.ts:308 | `// R-698: an easy week has no numbers to beat and no tip.` | comment |
| src/tracker/engine/progression.ts:1154 | `most this many reps above a set's own goal, to beat last time (R-576 rule 3) or to catch up (R-304). */` | comment |
| src/tracker/engine/progression.ts:1560 | `* R-576: this move has a box (kilos or reps to beat, 'beatMode'): after a tick, the open rows add up to` | comment |
| src/tracker/engine/progression.ts:1760 | `on tip with numbers keeps its box ("102 reps to beat"); a bare tip has none.` | comment |
| src/tracker/lib/kgTarget.ts:122 | `/** The kilos to beat, else (R-60) the reps to beat; null when the exercis` | comment |
| src/tracker/lib/kgTarget.ts:353 | `ht is counted, so there is no previous total to beat.';` | kept: the tip about counting, no word of a target |
| src/tracker/lib/todayGoal.ts:38 | `s give rep goals per exercise, not one total to beat, so the line is left out); the old` | comment |
| src/tracker/lib/workoutCompare.ts:229 | `sleep) for the same work. Records and the kg to beat already compare only` | comment |
| src/tracker/phone/widgets.ts:24 | `*  - Today shows what to beat: for today's routine, the first 1-2 lifts with last` | comment |
| src/tracker/phone/widgets.ts:53 | `* to beat on its first lifts, one line each ('beatLine').` | comment |
| src/tracker/phone/widgets.ts:72 | `/** R-320: up to 2 "what to beat" lines for the routine "Start" starts. */` | comment |
| src/tracker/phone/widgets.ts:328 | `// R-320: what to beat, only while a Today widget is on the home screen (it` | comment |
| src/tracker/phone/widgets.ts:403 | `console.warn('[widgets] what to beat could not be worked out', e);` | log line, nobody reads it in the app |
| src/tracker/plans/quickWorkout.ts:8 | `rst, so the weights from last time are there to beat. Big lifts first.` | comment |
| src/tracker/services/coachNote.ts:252 | `fter the change: today's total is the number to beat next time.` | comment |
| src/tracker/services/coachTargets.ts:245 | `outine (R-660 D) it keeps its weights and kg to beat: the lift was done here, just long ago.` | comment |
| src/tracker/services/coachTargets.ts:337 | `60 D: no last time in this routine, so no kg to beat (PREVIOUS is empty too).` | comment |
| src/tracker/services/coachTargets.ts:339 | `orking sets (warm-ups and drops out), so "kg to beat" can say` | comment |
| src/tracker/services/coachTargets.ts:343 | `nts both sides), so this time there is no kg to beat.` | comment |
| src/tracker/services/coachTargets.ts:392 | `ast time's working sets (OWNER-INBOX #9, "kg to beat"); the engine's type is unchanged. */` | comment |
| src/tracker/services/coachTargets.ts:623 | `* R-138 (owner, 27 Oct 2026: the "kg to beat" read a different last time than PREVIOUS): under` | comment |
| src/tracker/services/coachTargets.ts:627 | `et 13 Oct Push 2 (19, 15, 15, 14), and a "kg to beat" equal to what` | comment |
| src/tracker/services/exerciseWorkoutStats.ts:7 | `*    kg to beat and the "Kg lifted per workout" chart use; two dumbb` | comment |
| src/tracker/services/finishSummary.ts:187 | `* workout has no best of the member's own to beat: the only earlier sets are the demo's. On the` | comment |
| src/tracker/services/kgHero.ts:13 | `*    "Your number to beat next time." — nothing made up.` | comment |
| src/tracker/services/kgHero.ts:60 | `s last time", the kind line, or "Your number to beat next time." */` | comment |
| src/tracker/services/kgHero.ts:111 | `{ ...base, tone: 'first', line: 'Your number to beat next time.', lastLine: null, shareLine: null };` | finish page |
| src/tracker/services/liveTotal.ts:7 | `* lift had a previous workout to beat. An empty workout of new lifts (every new custom exe` | comment |
| src/tracker/store/activeWorkoutStore.ts:201 | `ompares across Countings (records and the kg to beat already do not).` | comment |
| src/tracker/store/activeWorkoutStore.ts:1284 | `sy week's lighter, shorter sets are not what to beat.` | comment |
| test/db/historyScopeReal.test.ts:160 | `utine" there is no last time in this routine to beat.` | comment |
| test/db/phase4ReviewRound2Real.test.ts:10 | `*     record, but a later workout still has to beat it.` | comment |
| test/db/r138KgToBeat.test.ts:2 | `* R-138 (owner, 27 Oct 2026): the "kg to beat" line read a DIFFERENT last time than the PREVIOUS` | comment |
| test/db/r138KgToBeat.test.ts:85 | `describe('R-138: the kg to beat and PREVIOUS read the same last time', () => {` | name of a test, no word of the app |
| test/db/t76CountingFinishReal.test.ts:9 | `* comparison (the number to beat next time), and the next workout in the same Countin` | comment |
| test/db/t76CountingFinishReal.test.ts:73 | `expect(note.hero?.line).toBe('Your number to beat next time.');` | finish page |
| test/tracker/lib/kgTarget.test.ts:24 | `describe('#9 kg to beat: the plan', () => {` | name of a test, no word of the app |
| test/tracker/lib/kgTarget.test.ts:46 | `it('no kg to beat where the Target is something else', () => {` | name of a test, no word of the app |
| test/tracker/lib/kgTarget.test.ts:103 | `describe('#9 kg to beat: during the workout', () => {` | name of a test, no word of the app |
| test/tracker/phase2Types.test.ts:196 | `it('first time: no time to beat', () => {` | name of a test, no word of the app |
| test/tracker/r147KgHero.test.ts:65 | `expect(h.line).toBe('Your number to beat next time.');` | finish page |
| test/tracker/r320Widgets.test.ts:2 | `ets go with A"): the Today widget shows what to beat, and a new` | comment |
| test/tracker/r320Widgets.test.ts:25 | `describe('Today: what to beat', () => {` | name of a test, no word of the app |
| test/tracker/r320Widgets.test.ts:61 | `it('done and Resume carry no lines to beat', () => {` | name of a test, no word of the app |
| test/tracker/r350OracleReplay.test.ts:14 | `*  - the kg to beat is never under last time's total, and the finished l` | comment |
| test/tracker/r350OracleReplay.test.ts:140 | `// R-351: the kg to beat, and the live line set by set.` | comment |
| test/tracker/r350SimpleRule.test.ts:6 | `* changes the numbers. R-351: the kg to beat is never under last time's total.` | comment |
| test/tracker/r350SimpleRule.test.ts:107 | `// The kg to beat grows with the reps: 780 against 690.` | comment |
| test/tracker/r350SimpleRule.test.ts:236 | `describe('R-358: no kg to beat after a Counting change', () => {` | name of a test, no word of the app |
| test/tracker/r358CountingRecords.test.ts:58 | `een logged "one side at a time" yet: nothing to beat, nothing announced.` | comment |
| test/tracker/r366RepsLastTime.test.ts:82 | `describe('R-366: reps to beat never under last time (as R-351 for kg)', () => {` | name of a test, no word of the app |
| test/tracker/r454RepFloor.test.ts:134 | `('the set rows hint 13, 12, 11, 9 and the kg to beat is 1,800 (was 1,760)', () => {` | name of a test, no word of the app |
| test/tracker/r454RepFloor.test.ts:531 | `it('the reps to beat add up the same goals: 40, +2 on previous', () => {` | name of a test, no word of the app |
| test/tracker/r499KgWords.test.ts:3 | `doesn't make sense"): the exercise card's kg to beat and its live` | comment |
| test/tracker/r499KgWords.test.ts:48 | `describe('R-499: the kg to beat says previous, never today or last time', () => {` | name of a test, no word of the app |
| test/tracker/r576TargetBox.test.ts:135 | `-660 J: a comeback has no total box (nothing to beat after a long break); the reason still shows.` | comment |
| test/tracker/r576TargetBox.test.ts:358 | `ht is counted, so there is no previous total to beat.']);` | kept: the tip about counting, no word of a target |
| test/tracker/r60RepsToBeat.test.ts:3 | `show the total number of reps to achieve or to beat". A move with no kilos gets reps to beat.` | comment |
| test/tracker/r60RepsToBeat.test.ts:25 | `describe('R-60: reps to beat', () => {` | name of a test, no word of the app |
| test/tracker/r60RepsToBeat.test.ts:89 | `push-ups 12, 10, 9 last time: 13, 11, 10 (34 to beat, +3; R-350 +1 on each set)', async () => {` | name of a test, no word of the app |
| test/tracker/r61WorkoutScreen.test.ts:6 | `*  - the kg line knows when the kilos to beat are beaten (it turns green).` | comment |
| test/tracker/r698Repeats.test.ts:203 | `box counts the new goal (61 + 41 = 102 reps to beat) and its reason says one more rep (N10)', () => {` | name of a test, no word of the app |
| test/tracker/r792FinishVerdict.test.ts:49 | `const FIRST = 'Your number to beat next time.';` | finish page |
| test/tracker/t76CountingCompare.test.ts:3 | `→ "One side at a time"), records and the kg to beat stopped comparing` | comment |
| test/tracker/t76CountingCompare.test.ts:96 | `out to compare, the big card is "your number to beat", never "Lighter" (so no sleep line)', () => {` | finish page |
| test/tracker/t76CountingCompare.test.ts:99 | `expect(h?.line).toBe('Your number to beat next time.');` | finish page |
| test/tracker/t76UnitTotals.test.ts:32 | `describe('T76: the kg to beat after a switch to lb', () => {` | name of a test, no word of the app |
