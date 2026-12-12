# Implementation plan: a simpler exercise card (one rule, one switch)

For a later build session. Written 12 Dec 2026 by the independent reviewer, read-only, from `origin/main` of
aucksy/ForgeAI (worktree D:/Apps/_wt_data). Read first: the review in this folder, `independent-review-card-messages.md`.
Nothing here is built, and no card is open. Line numbers below are as of origin/main on 12 Dec 2026; search by
function name, because they will move.

## Goal (plain English)

During a workout, each exercise card should show members only what helps: a grey suggestion in each set, the box with
Previous, Target and a progress bar, and a note only when something unusual happens. Today the card has about 20
note types, a pulsing "i", marks on set numbers and two hidden top-up systems. First-time trackers do not need any of
that, and Hevy and Strong show none of it. Members who want no suggestions at all get one switch to turn them off.

## The owner's five decisions (12 Dec 2026, "yes" to all five)

1. "One more rep" means one more than **the same set in the previous workout** (the current rule).
2. On a day the weight goes up, the box reads **"New weight X · Target Y"**. On a step-back day it reads **"Lighter
   weight X · Target Y"**. It no longer reads "Previous X · Target Y" with a Target that looks lower.
3. One switch, **"Suggest my next weight and reps"**, on by default. Off works like Hevy: each set shows its previous
   numbers, and the box shows only the Previous total and its bar.
4. **Drop the fading-sets rule (R-952) before it is released.**
5. **Easy weeks start off by default** for new members (new plans).

## Read before building (repo rules this plan follows)

- No Gaps framework: `C:/Users/Aakash Pahuja/.claude/skills/change-360/SKILL.md`. Each slice below gets its own card
  in `docs/changes/R-<next>.json` before its first edit, with lane, `touches`, `iphone` block, `file_boundary`,
  `screens`, `neighbour_screens` and gates G0-G7.
- **Removals rule (hard, 3 Dec 2026):** a change that removes or hides anything people see stops at G0 and asks
  him one plain sentence per removal: what goes away, who notices, why, and the other option. His five "yes"
  answers name only the R-952 drop, the step-up and step-back head, the switch and the easy-week default. **Slice 1's
  removals are NOT yet named by him.** Slice 1 opens "waiting" with the removal questions below and builds nothing
  until he answers.
- Tests first: push failing tests as `it.fails` (vitest), never plain red on main.
- Screens: a Claude Design board approved by him before the build (`claude-artifacts guide intent:"design"`, load
  `impeccable`, copy the real screens and theme, show the journey as phone screens, critique, then show him).
- Words: `member-words` skill (and `ux-copy`) for every line, with a Gemini clarity pass. Words say "Previous", never
  "Last" or "Today".
- Numbers: G3 `examples`: run the REAL engine on each history below under every setting the slice touches (Weight
  step small/standard/large; kg and lb), print one table, and have a fresh `numbers-coach` read it. Every answer it
  marks wrong becomes a test. The tables below are the expected answers. Where a rung depends on the rack (marked
  ~), the printed engine value is the truth.
- Phone UAT: the qa-device `uat` parts (`apps/mobile/qa/run-device-qa.sh`, flows `apps/mobile/qa/uat-rel-*.yaml`),
  before/after pictures at his phone size and the largest text.
- iPhone: every slice is shared TypeScript with no platform branch, so the tag is `shared`. Each slice owes the
  iPhone build run and, for screen changes, the small iPhone picture (`ios-r951-active.yaml` reaches the box).
- In the same change: the in-app help article (`deploy/panel/helpArticles.js`) and a draft line for What's new
  (`apps/mobile/src/lib/whatsNew.ts`; the entry is added at release, and he picks the top 5).
- Nothing heavy runs on the laptop. Builds, suites and device runs go to GitHub Actions. Locally, at most one small
  test file.
- "Superseded lines get obeyed": when a rule is dropped, rewrite the old line itself (design notes, comments, help).
  Never add a banner above it.

---

## Slice 0: undo R-952 before release (small, urgent)

**Why first:** R-952 (fading sets move up a weight) is on main and in no release tag. Its first commit is
19db1c7fe; the latest tag, v0.83.0, does not contain it. The next release built from main would ship it. Either
slice 0 lands before the next release cut, or the release excludes it.

- **Lane:** Standard. It goes back to the released rule on one rule family; nothing it changes has shipped.
  **Touches:** `numbers`, `words`, `workout_flow`. **iPhone:** `shared`.
- **Cards:** set `docs/changes/R-952.json` status `"skipped"` with his words and date ("drop the fading-sets rule
  before release", 12 Dec 2026). R-955's every-set words stay on main for now (better than the old line). Either close
  R-955's open G6 (life events on the box) so it can ship in that release, or leave it out of the release approval
  list. Slice 2 replaces those words; R-955 is then marked `"skipped"`, superseded by slice 2's card, with decision 2
  quoted.
- **Undo by hand, not `git revert`:** 19db1c7fe mixes R-952 with R-955. The fade parts are in 19db1c7fe, f24c017ce
  (code review fixes), 0f0eb2141 (older tests moved to the fade rule) and a1b981947 / 9637a4faf (phone flow).

### Code
`apps/mobile/src/tracker/engine/progression.ts`
- Delete `fadedAt`, `fadeFloor` and `export const FADE_GAP`.
- Delete `reachedTop` and go back to `allAt(...)` at its four call sites: body-weight `if (reachedTop(cap))` (B2cap),
  rule 2 `if (reachedTop(max))`, assisted A2zero `reachedTop(cap) ? pastTopGoals(L) : plusOne(L, cap)`, and the
  `earnedAt` helper.
- `earnedAt(top)`: keep only the every-set branch: `{ top, past: [] }`, or `{ top, past: [], reached }` when an
  extra set fell short. `earnedWords`: drop the "went past" branch, so it reads "All sets reached 12." or "Sets 1, 2
  and 3 reached 12.".
- B2cap lead: go back to `lowestReps > cap ? 'You went past the top.' : 'You hit the top.'` (drop `faded`).
- `summarise()`: `mainPlaces` and `countedN` were added by R-952's review but are also read by `earnedAt`'s
  `reached`. Keep them; they belong to R-955 now. Delete the comments that call them R-952.
- File header comment (line ~10): delete "(R-952: or sets that fade from past it, `fadedAt`)". Comment at ~l.707:
  delete "R-952, 11 Dec 2026: or the sets fade from past it".
- `MAX_EXTRA_REPS` stays for now (slice 1 deletes it with the top-up).

`apps/mobile/src/tracker/lib/kgTarget.ts`
- `whyText` case `heavier`: drop the `past.length > 0` branch ("You went past …"). `Why.heavier.earned.past` stays
  typed as `number[]` but is always empty; slice 2 simplifies it.

### Tests (all under `apps/mobile/test/tracker/`)
- `r952FadeMoveUp.test.ts`: delete every fade case. Keep the R-955 every-set word cases and rename the file
  `r955MoveUpWords.test.ts`. Add guard tests (negative): 20 × 18, 13, 11 holds 20 kg; 30 × 14, 12, 10 holds; assisted
  13, 12, 10 keeps the same help; air squat 30, 22, 19 (cap 20) gets no "went past the top" words.
- `r307PerSetGoals.test.ts`, `r350OracleReplay.test.ts`, `r791IsolationRanges.test.ts`: restore their expectations
  from before 0f0eb2141 (`git show 0f0eb2141 -- <file>` shows the exact lines it changed; reverse them). The
  owner's curl case in R-791 H1 holds 20 kg again.
- `r698Repeats.test.ts`: remove the "went past the top" fade expectation, if one is there.
- Regression: the full `test/tracker` folder runs in CI (`r660Pack` keeps its contract on every row).

### Phone UAT
Keep part `u952` as a guard and flip what it expects. In `apps/mobile/qa/uat-rel-r952-b-target.yaml` and
`sub-uat-r952-after-target.yaml`, the Dumbbell Curl 20 kg × 18, 13, 11 box shows the rows 20 kg × 18, 14, 12 and no
"went past" note. Fixtures `qa-r952.csv` / `qa-r952.forgeai.json` stay. Rename the pictures `rel-r952-hold-*.png`.
Then run u791 and u576 (regression).

### Design note
`docs/designs/R-952.md` and `R-952-examples.md`: rewrite the rule section to say the fade rule was dropped by the
owner on 12 Dec 2026, and delete the fade rule's text. Keep the R-955 words section; it becomes the base for slice 2.

### Numbers-coach table (range 8–12, Standard, 2.5 kg steps, unless noted)
| # | Previous workout | Main now (with R-952) | After slice 0 | Note after |
|---|---|---|---|---|
| 1 | Curl 20 × 18, 13, 11 | 22.5 × 12, 9, 8 | 20 × 18, 14, 12 | none |
| 2 | 20 × 12, 12, 12 | 22.5 × 9, 9, 9 | 22.5 × 9, 9, 9 | "You reached 12 reps on every set, so you move up to 22.5 kg. …" |
| 3 | 20 × 12, 12, 11 | 20 × 12, 12, 12 | same | none |
| 4 | 20 × 20, 10, 8 | 20 × 20, 11, 9 | same | none |
| 5 | 15, 12, 10 in 10–12 | 15, 12, 11 | same | none |
| 6 | 30 × 14, 12, 10 | 32.5 × 11, 9, 8 | 30 × 14, 12, 11 | none |
| 7 | 100 × 7, 5, 3 in 3–5 | 100 × 7, 5, 4 | same | none |
| 8 | Air squat 30, 22, 19 (cap 20) | 31, 23, 20 + "Sets 1 and 2 went past the top." | 30, 22, 20 | none |
| 9 | Assisted pull-up 20 kg help × 13, 12, 10 | 17.5 kg help × 8 | 20 kg help × 13, 12, 11 | none |
| 10 | 12 × 14, 12, 10, 8 (routine has 3 sets) | moves up | 12 × 14, 12, 11 | none |
| 11 | 45 lb × 15, 12, 10 (lb) | 50 lb × 12, 9, 8 | 45 lb × 15, 12, 11 | none |
| 12 | Bench 100 × 12, 12, 12 | 105 × 10, 10, 10 | same | every-set move-up note |
| 13 | 20 × 12, 12, 12, Small jump | 22.5 × 9, 9, 9 (one step minimum) | same | same note |

**Words:** no new words. **Design pictures:** none; the layout is unchanged. The u952 after-pictures serve as G5
evidence. **What's new:** none (R-952 never shipped). **Help:** none.
**Risk:** a fading lifter waits one more workout before moving up. That is by decision; row 1 shows him move up as
soon as set 3 reaches 12.
**Done means:** the fade rule is gone from the code, tests and design note; u952 shows the hold; R-952 is "skipped"
with his words; CI is green; the iPhone build run passes; the release cut either contains slice 0 or contains
neither R-952 nor slice 0.

---

## Slice 1: delete the extra maths and the "i" (large)

- **Lane:** Full. It changes numbers on several screens (live card, See exercises, Profile "Next", finish screen
  "Every target met", watch hints) and removes things people see.
  **Touches:** `screen`, `numbers`, `words`, `watch`, `workout_flow`. **iPhone:** `shared`.
- **Depends on:** slice 0 (the same lines in `computeAt`).

### G0: removal questions to send him first, one sentence each (the card stays "waiting" until his yes names each one)
1. "The 'i' on the exercise box and the small marks on set numbers go away; every note that stays is shown in the
   box itself. Members who tap the 'i' will notice. Nothing would be left behind it. The other option: keep the 'i'
   for notes about some sets only."
2. "The extra 1–2 reps the app adds so the target total beats your previous go away; each set aims one more than
   before. Members doing fewer sets than last time will notice: their Previous will count only the sets on the card.
   The other option: keep the top-up."
3. "After a short set, the sets left no longer add 1–2 reps to catch up, and the note 'Sets 2 and 3 aim for an extra
   rep to reach the target' goes. Members who have a weak set will notice. The other option: keep the catch-up."
4. "A set that fell short no longer aims again for the goal it missed; it aims one more than it did (aimed 10, did 8,
   next time 9, not 10). The note 'Set 2 fell short in the previous workout…' goes."
5. "A set done after a long rest gets one more rep like any other set, and the note 'came after a long rest, so it is
   not raised' goes."
6. "One workout far under a new rep range no longer steps the weight back at once; the step back waits for a second
   workout under the range, as it already does on every other lift."
7. "The note 'Set 3 reached the top of its range, so it moves up to 40 kg' goes; the row still shows 40 kg."
8. "The note 'You changed how this weight is counted, so there is no previous total to beat' goes; the box simply
   does not show that day."
9. (Not visible today; tell him, no answer needed) "The unused 'Stuck at a weight' offer and its hidden setting are
   deleted from the code."

### Code: engine (`apps/mobile/src/tracker/engine/progression.ts`)
- **R-576 top-up:** delete `export function beatGoals` and the `beat` helper in `computeAt`, and use the plain goals
  at each call site.
  - B1 body-weight: `b = beat(0, plain, cap, …)` becomes `plain`.
  - R2 body-weight added weight: `beat(next, min…)` becomes every set at `min`.
  - R3 safety: `beat(down, min…)` becomes every set at `min`, words `× ${min}`.
  - Rule 1: `beat(same, again ?? plus, …)` becomes `plus`.
  - Also delete the `extraReps` field (type `ProgressionTarget`), `marked`'s `extra`, `MAX_EXTRA_REPS` (and its
    re-export in kgTarget.ts), and `lastAll`.
- **R-300 retry:** delete `missedGoals`, `again`, `plainWords`, `againGoals`. `goalWords`: delete the `'again'`
  kind and the `plain` option.
- **F73 long rest:** delete `heldAt`, `heldRest`, `heldGoalsOf`, `normalRestReps`, `longRestNote` and the
  `heldGoals` field. `plusOne` and `pastTopGoals` add 1 to every set. `allAt` counts every set as logged. Keep
  `ProgSet.longRest` and the rest columns (the data stays; `db/progressionHistory.ts` may keep setting it), but
  nothing reads it. Remove the "longrest" phone part from the gate list only if it asserts the goal hold (check
  `run-device-qa.sh` `part_longrest`). If it only checks that rests are saved, keep it.
- **R-660(B) "range changed" step back:** delete the block that starts `if (logType === 'weight_reps' && !isBodyweight
  && !assisted && w > 0 && !L.ramp && best(L) < min - 2 …)` together with `wasInRange` and `cutShort`. R3 below it
  stays, with the `fresh`/`bigStep` guard.
- **R3 words:** reason "Under ${min} reps two workouts running at ${prevKgText(w)}. One step lighter: …". `dropNote`
  becomes the box note: "Under ${min} reps two workouts running, so a slightly lighter weight." (final words via
  member-words). Note: `under` counts 2 or more; the words say "two workouts running" only when `under === 2`, else
  "${under} workouts running".
- **Rule 2 note data:** keep `earned` for the box note, now always the every-set case.
- **Stuck offer:** delete `StepBackOffer`, `StuckChoice`, `isStuckChoice`, `applyStepBack`, `withoutStepBack`, and
  the `stepBack` field. Callers: `services/coachTargets.ts` (~l.124, 152, 319), `store/targetStore.ts` (~l.273
  `answerStepBack`), `store/trackerPrefsStore.ts` (`stuckChoice`, `stepBackByExercise`): stop reading them. Leave
  the keys in `backup/backupFormat.ts` (~l.125–132) for one release so old backups still restore cleanly, with a
  comment saying they are ignored. Delete `lib/stepBack.ts` and `STUCK_CHOICES` / `STUCK_HELP` / `STUCK_WHY` in
  `services/targetChoices.ts`. `qa/uat-rel-3-goals.yaml` mentions stepBack: update it.

### Code: box and card (`lib/kgTarget.ts`, `components/ExerciseLogCard.tsx`, `components/SetRow.tsx`, `store/activeWorkoutStore.ts`)
- **Previous counts the sets on the card:** add `previousOnCard(previousSets, workingRowCount)` in kgTarget.ts (the
  first N working sets of the previous workout, drops out). `planOf` uses it for `last`. The card passes its working
  row count; ExerciseKgRow, todayGoal and targetsMet pass `targetSets`. `setDiffWords` keeps "+1 set" but no longer
  says "N sets fewer" (Previous now has the same count).
- `planWhy`: delete the `liftUp`, `held`, `again`, `extra`, `notAbove` reasons. Keep `break`, `stepBack`, `said` and
  `heavier`.
- `Why` type: delete `liftUp | held | again | extra | notAbove | counting | catchUp | cannotReach`. `whyText`: delete
  those cases.
- `targetWhy`: `countingChanged` returns `[]`.
- Delete `liveWhy`, `whySets`, `whyIcon`, `whyKey`, `seenAfterOpen`, `keysIn` and `infoLook` from kgTarget.ts.
  `WhyIcon.tsx` STAYS: `EasyWeekNote`, `InfoHeading` and `MuscleTipNote` use it. Check `infoLook` callers first; if
  WhyIcon imports it, move `infoLook` into WhyIcon.tsx.
- `boxWhy` becomes `boxNotes(why, finished) => finished ? [] : why.map(text)`. There are no marks and no `showI`.
- `kgLiveLine`: delete the unreachable "Next set: … (a little less is fine)" branch only if `git grep kgLiveLine`
  shows the card is its only caller. Do the same for `repLiveLine`'s "Next sets". The below-target finish line
  becomes "Done: 1,640 of 1,800 kg. Fine for one workout." (member-words).
- **R-304 live catch-up:** in `beatRows` (activeWorkoutStore.ts ~l.1593) delete `open`, `extra`, `short`, `cap`,
  `top` and `plannedUp`'s cap use. Keep `target`, `done`, `dropped`, `counted`, `notStepped`. `BeatRows.extra` and
  `.short` go. `fillForSet` (~l.1533): delete the `add` top-up (it returns `baseFillForSet`).
  `TargetFill.beat`: keep it as the "this move has a box" flag.
- ExerciseLogCard.tsx: delete `ask` / `showStepBack` / `stepBackAsk` and the step-back block (~l.907–950),
  `seenWhy`, `openWhy`, `iconState`, `markedSets`, and the `WhyIcon` in the box row (~l.845). The box `Pressable`
  becomes a `View` (no `onPress`, no "Tap for why." in the spoken label). The version **Switch** button (~l.881)
  shows whenever `canSwitch`, directly under the version note.
  `SetRow`: remove the `whyMark` and `onOpenWhy` props and the mark (~l.108–112, 160–161, 538–542).
- **Step-up note words (interim, until slice 2):** `whyText` `heavier` with `earned` becomes "You hit ${top} on
  every set, so the weight goes up to ${weight}. Fewer reps at a heavier weight is normal." If `reached` names some
  sets: "Sets 1, 2 and 3 reached ${top}, so …". Without `earned` (an unearned heavier rung, e.g. a lb rack): "This
  weight is heavier, so fewer reps is normal."
- **Easy-week reason:** `EASY_REASON` (plans/easyWeek.ts) becomes "Easy week: half the sets, same weights. Stop with
  3 reps left." Its records sentence moves to the Easy weeks settings caption, which already says it.
- **A2zero words:** "You did … reps with no help. Aim for one more rep on each set, or try X." becomes "No help
  needed. Add a rep, or try ${harder.name}."
- Old comments that describe deleted rules: rewrite or delete them (R-576 rule 3, R-304, R-300, F73, R-660(B) in the
  file headers of progression.ts, kgTarget.ts and activeWorkoutStore.ts).

### Other screens that read the same code (G0 siblings; each checked in the slice)
- `components/ExerciseKgRow.tsx` (See exercises / Start screen): shows `kgToBeatLine` and the first `whyText`. It
  follows automatically; picture it.
- `lib/todayGoal.ts` (Profile "Next" total) and `services/targetsMet.ts` ("Every target met." on the finish screen):
  the totals move with Previous-on-card. Test both.
- Watch: `services/workoutPresence.ts` sends the rows' grey hints. With no catch-up, the watch hint stays the plain
  one. Test: what the phone sends after a short set (item_kinds contract).
- `services/coachTargets.ts` (target service; the AI coach is off for members): the reason sentences get shorter
  automatically.

### Behaviour before → after (range 8–12, Standard, 2.5 kg steps unless noted). The numbers-coach table (17 histories)
| # | Previous (and today's situation) | Now (after slice 0) | After slice 1 | Note after |
|---|---|---|---|---|
| 1 | Bench 60 × 10, 9, 8 | 60 × 11, 10, 9 · Prev 1,620 · Target 1,800 | same | none |
| 2 | 40 × 13, 12, 10 | 40 × 13, 12, 11 | same | none |
| 3 | Aimed 11, 10, 9, did 40 × 11, 8, 8 | 40 × 12, 10, 9 + "Set 2 fell short …" behind "i" | 40 × 12, 9, 9 | none |
| 4 | 50 × 10, 10, 10; set 3 after a 6-min rest (2:00 planned) | 50 × 11, 11, 10 + long-rest note | 50 × 11, 11, 11 | none |
| 5 | 40 × 10, 10, 10; card has 2 sets | 40 × 13, 13 (above the range) + "2 sets planned, 3 in the previous workout…" | 40 × 11, 11 · Prev 800 · Target 880 | none |
| 6 | 40 × 10, 10; card has 3 sets | 40 × 11, 11, 10 · Prev 800 · Target 1,280 · "+1 set" | same | none |
| 7 | 50 × 10, 10 + back-off 40 × 12 | 50 × 11, 11, 50 × 8 + "Set 3 reached the top…" behind "i", row mark | same numbers | none |
| 8 | Plan 60 × 11, 10, 9; set 1 done 60 × 9 (mid-workout) | open rows topped up by 1–2 reps + "Sets 2 and 3 aim for … extra" | open rows 60 × 9, 9 (the existing cap: never more than the reps just done at that weight); bar 540 of 1,800 | none |
| 9 | Same day, all three sets done 9, 9, 8 | "The sets left can't reach the target…" then "Done: 1,560 of 1,800 kg · 240 kg less, fine for this workout" | "Done: 1,560 of 1,800 kg. Fine for one workout." | none |
| 10 | Range 12–20, first workout at 50 × 8, 8, 8 | ~45 × 12, 12, 12 + "Your range is 12-20, so a step back to 45 kg." | 50 × 9, 9, 9 | none (a second workout under 12 steps back) |
| 11 | 40 × 7, 6, 6 after 40 × 7, 7, 6 | ~36 × 8, 8, 8 + "Reps fell under 8 in 2 workouts in a row, so a step back to 36 kg." | ~36 × 8, 8, 8 | "Under 8 reps two workouts running, so a slightly lighter weight." |
| 12 | Counting changed (pair total → each) | no box + "You changed how this weight is counted…" | no box | none |
| 13 | Push-ups 22, 18, 15 (cap 25) | 23, 19, 16 · Prev 55 reps · Target 58 reps | same | none |
| 14 | Push-ups 22, 18, 15; card has 2 sets | 25, 21 + "not above previous" | 23, 19 · Prev 40 reps · Target 42 reps | none |
| 15 | 80 × 10, 9, 8, then 8 weeks off | ~72.5 × 8, 8, 8, no box, break note | same | "Back after 8 weeks, so a lighter start." |
| 16 | Push-ups 26, 25, 25 (cap 25, harder version linked) | 27, 26, 26 + tip; Switch button behind "i" | same numbers; Switch button under the tip | "You hit the top. Add a rep, or try Decline Push-up." |
| 17 | Curl 20 × 12, 12, 12 | 22.5 × 9, 9, 9 + "You reached 12 reps on every set, so you move up to 22.5 kg. Fewer reps at this weight lower the target total." | same numbers | "You hit 12 on every set, so the weight goes up to 22.5 kg. Fewer reps at a heavier weight is normal." |

Run every row under Small / Standard / Large and in kg / lb (the "~" rungs come from the engine).

### Tests
**Rewrite or delete** (found with `git grep` for the deleted names; confirm before editing):
- Engine: `r350SimpleRule`, `r350OracleReplay` (extra, notAbove, stepBack), `r454RepFloor`, `r143LighterSetMovesUp`,
  `engine/auditC3Engine`, `r660StepUp` (extra, R-660(B) "Your range is" cases), `r307PerSetGoals` and `r515GoalWords`
  (fell short, long rest), `f73LongRest` (rewrite: a long rest changes nothing about the goals), `r366RepsLastTime`
  (beatGoals, notAbove), `progression.test` (stepBack).
- Box: `lib/kgTarget.test` (beatGoals, "Next set"), `r576TargetBox` (most cases), `r660Box` (catchUp, notAbove),
  `r707TopFive` (boxWhy, "i", marks), `r673Words`, `r60RepsToBeat` (notAbove), `r498GreenLine` (whyIcon),
  `r516LiveBox`, `r499KgWords`, `r454OneGreenRule`.
- Store: `r688LiveTotal`, `r673Box`, `r638DropSet`, `r726WeakDay`.
- Counting: `packetCTargets`, `setCounting`, `r358CountingRecords`, `r358RecordReplay`, `editDraft` (the counting note).

**Add, tests first (`it.fails` until built):**
- `cardSimplify.test.ts` with the 17 rows above.
- Negative: no `extraReps`/`heldGoals`/`againGoals` on any target in the R-660 pack; no reason text contains "extra
  rep", "fell short", "long rest", "not above previous", "can't reach".
- The card renders no `target-why-*` testID and no row mark.
- `beatRows` never changes an open row after a short tick.
- Previous on the card equals the sum of the PREVIOUS column's working rows.
- Hard rule: at the same weight, no set aims under that set's previous reps (run over the whole pack).

### Words (proposed; final through member-words + Gemini)
- Step back: "Under 8 reps two workouts running, so a slightly lighter weight."
- Move up (interim): "You hit 12 on every set, so the weight goes up to 22.5 kg. Fewer reps at a heavier weight is
  normal."
- Unearned heavier rung: "This weight is heavier, so fewer reps is normal."
- Below-target finish: "Done: 1,560 of 1,800 kg. Fine for one workout."
- Easy week: "Easy week: half the sets, same weights. Stop with 3 reps left."
- No help left: "No help needed. Add a rep, or try Pull-up."
- Kept as they are: "Back after N weeks, so a lighter start.", version tips, "Previous total beaten!", "Previous
  total matched", "Target reached!", "First time · find a weight for 8–12 reps".

### Help and What's new
- `deploy/panel/helpArticles.js` `kg-to-beat-box`: delete "Tap the box to see the suggested weight and why.". Add:
  "Each set aims for one more rep than the same set in your previous workout. When every set reaches the top of your
  reps, the weight goes up and the sets aim for fewer reps. Previous counts the sets on this card." Keep the rest.
- What's new drafts (he picks):
  - "The box above each exercise is simpler: fewer notes and no "i" to tap. Each set still aims for one more rep
    than your previous."
  - "After a weak set, the sets left no longer ask for extra reps."

### Design (Claude Design board, his yes before build)
Before and after pairs on the live workout: normal day; fewer sets; step-up day (interim note); step back; 8 weeks
off; version tip with the Switch button under it (a new placement); mid-workout after a short set; finished green;
finished below target; See exercises rows. His phone size and the largest text, light and dark.

### UAT (qa-device parts)
- Update the flows that read the "i", reasons or catch-up: `uat-rel-r576-b-normal-and-step.yaml`,
  `uat-rel-r576-c-break.yaml`, `uat-rel-r454-b-incline-lateral.yaml`, `uat-rel-r454-c-dip-first.yaml`,
  `sub-uat-r454-line.yaml`, `uat-rel-r673-every-target-met.yaml`, `uat-rel-r673-f-easy-week.yaml`,
  `uat-rel-r791-b-target.yaml`, `uat-rel-r952-b-target.yaml`, `uat-rel-r951.yaml`, `uat-rel-r957.yaml`,
  `uat-rel-3-goals.yaml`, `uat-rel-15-inuse-journey.yaml`, `uat-rel-r439-b-same-set.yaml`, `uat-rel-4-workout.yaml`,
  `phase1-a.yaml`, `redesign-r.yaml`, `v0260-g.yaml`, `ios-r951-active.yaml` (all found by grep for target-why /
  reason / box words).
- New part `ucs1`: seeded history with rows 3, 5, 8 and 16. Drive a workout: a short set 1 leaves sets 2 and 3
  unchanged; the 2-set card shows Previous 800 / Target 880; the version tip has the Switch button with no "i".
  Pictures before and after.
- Life events on the box: turn the phone, background and back. Regression_30d: every control on the card.

### Risks and how to check them
- The owner's own R-576 rule ("the target always beats previous") weakens: the lift-up rows and unearned lb rungs
  can rarely plan below Previous with no note. Check: print the pack rows where Target ≤ Previous on a same-weight
  day and show them to the numbers coach. Expected: none, or only lift-up rows.
- Members on old builds keep seeing the old notes until they update. That is expected.
- Changing the Previous count shifts the "Every target met." and Profile "Next" totals. Check with the targetsMet and
  todayGoal tests.
- Old backups carry `stuckChoice`. Check: restore test (`test/cloud/restoreRepairs`).

**Done means:** his named yes on removals 1–8; all gates G0–G7 with evidence; CI green; the iPhone build run plus the
small iPhone picture of the box; u576 / u791 / u952 / ucs1 green with pictures; help and the What's new draft
updated; no deleted name left in `src` (`git grep` clean).

---

## Slice 2: the switch and the weight-change head (medium-large)

- **Lane:** Full. It adds a stored setting, touches more than one screen, and includes backup and the watch.
  **Touches:** `screen`, `numbers`, `words`, `watch`, `workout_flow`. **iPhone:** `shared`. The machine may raise
  it to `check` for Settings; follow the machine.
- **Depends on:** slice 1 (the box notes and words). Folds in and closes R-955 (decision 2).

### The switch
- Store: `trackerPrefsStore.ts`, new key `suggestNext: boolean`, default `true` (old saved blobs backfill true
  through the shallow merge; no migration needed). Add it to the backup allow-list in `backup/backupFormat.ts`
  (`'forgeai-tracker-prefs'`) and to `backupCoverage.ts`, if that lists keys.
- Gate: in `store/targetStore.ts` the targets load only when `canUseNow('weightSuggestions') && suggestNext` (in
  `loadTargets`, `preloadTargets`, `seedTargets` and `answered`). Add `suggestNext` to `targetSignature`, so turning
  the switch reloads the targets at once (mid-workout too). With no targets, the rows already hint PREVIOUS
  (`fillForSet` rule 3), and the watch, See exercises, Profile "Next" and the rest-done tick all follow from the
  empty map.
- **Previous-only box (new, off and on-without-target):** a new `previousPlan(lastSets on card)` in kgTarget.ts,
  `total = last`. The card shows TOTAL OF ALL SETS / "Previous 1,620 kg", a bar toward Previous, "600 kg done ·
  1,020 kg to match", and the same finished lines ("Previous total beaten! +80 kg", "Previous total matched",
  otherwise "Done 1,500 kg · Previous 1,620 kg"). It shows only for weight × reps and reps-only moves with a
  previous workout; holds and first times show no box.
- **Free members (decide at G0, ask him):** today they see "Suggested weight and reps: Plus". Recommended: also
  show them the Previous-only box. It reports and does not suggest, so Plus keeps its value. Without his yes, free
  members stay as they are.
- Settings: `components/WorkoutPrefsCard.tsx` gets a `ToggleRow` at the top of the card that holds "Weight step"
  and "Reps to aim for". Those two rows show only while the switch is on. Plus only: a free member sees the row
  locked with the existing Plus explain (`explainLocked('weightSuggestions', …)`), or no row (design decides).
- **Easy week with the switch off (ask at G1):** easy-week hints come from targets. Recommended: when off, no
  easy-week numbers show; the plan's set count still applies if the plan builds the rows. The builder checks how
  `toEasyTarget` creates the half sets.

### The weight-change head (decision 2; closes R-955)
- `liveBox` (kgTarget.ts ~l.792): when `p.lower === 'up'`, the head is `New weight ${weight(kg)} · Target
  ${fmt(total)}`. When `p.lower === 'down'`, it is `Lighter weight ${weight(kg)} · Target ${fmt(total)}`. Otherwise
  unchanged. `stayedPlan` (he ticked set 1 at the old weight) goes back to the normal head.
- **Make "lower" mean "weight change":** set `lower` whenever `t.change` is up or down (and no break), not only
  when the total is lower. On a step-up whose total still beats Previous, the head shows "New weight" too, for one
  head per kind of day.
- Dumbbells counted each: "New weight 12.5 kg each · Target 900 kg". This must stay on one line at the largest text
  (the R-951 shrink rule) and needs a picture.
- Step-up note (drops the weight, which the head shows now): "You hit 12 on every set, so the weight goes up. Fewer
  reps at a heavier weight is normal." The step-back note stays as in slice 1.
- See exercises (`kgToBeatLine`): already says "1,890 kg target · heavier weight"; it becomes "New weight 105 kg ·
  1,890 kg target" for the same words. The spoken label `spokenBox` changes to match.
- R-955 card: status "skipped", superseded by this card, with decision 2 quoted.
  `docs/designs/R-952.md` R-955 section: rewrite it to point here.

### Numbers-coach table (range 8–12, Standard; ~ = the engine's rung)
| # | Situation | Switch | Rows (grey) | Box head | Note |
|---|---|---|---|---|---|
| 1 | Bench 60 × 10, 9, 8 | on | 60 × 11, 10, 9 | Previous 1,620 kg · Target 1,800 kg | none |
| 2 | same | off | 60 × 10, 9, 8 | Previous 1,620 kg | none |
| 3 | Curl 20 × 12, 12, 12 | on | 22.5 × 9, 9, 9 | New weight 22.5 kg each · Target 608 kg | "You hit 12 on every set, so the weight goes up. Fewer reps at a heavier weight is normal." |
| 4 | Bench 100 × 12, 12, 12 | on | 105 × 10, 10, 10 | New weight 105 kg · Target 3,150 kg | same note |
| 5 | Row 3, he ticks set 1 at 20 kg | on | 20 × 12, 12 | Previous 720 kg · Target 720 kg | none |
| 6 | 40 × 7, 6, 6 twice | on | ~36 × 8, 8, 8 | Lighter weight ~36 kg · Target ~864 kg | "Under 8 reps two workouts running, so a slightly lighter weight." |
| 7 | 80 × 10, 9, 8, 8 weeks off | on | ~72.5 × 8, 8, 8 | no box; line "72.5 kg · aim for 8" + Lighter badge | "Back after 8 weeks, so a lighter start." |
| 8 | First time | on | blank | no box; "First time · find a weight for 8–12 reps" | none |
| 9 | First time | off | blank | nothing | none |
| 10 | Push-ups 22, 18, 15 | off | 22, 18, 15 | Previous 55 reps | none |
| 11 | Plank 30, 30, 30 s | off | 30 s each | no box | none |
| 12 | Off; finished 60 × 11, 10, 9 vs 1,620 | off | — | "Previous total beaten! +180 kg" / "Done 1,800 kg · Previous 1,620 kg" | none |
| 13 | Off; finished 1,500 vs 1,620 | off | — | "Done 1,500 kg · Previous 1,620 kg" | none |
| 14 | Turned off mid-workout after set 1 | off | open rows switch to previous numbers; ticked set unchanged | Previous 1,620 kg | none |
| 15 | Turned back on | on | open rows switch to suggestions | Previous · Target | none |
| 16 | Watch during row 2 | off | watch hint 60 × 9 (set 2's previous) | — | — |
| 17 | Free member (if he says yes to the box) | — | previous numbers | Previous 1,620 kg + the existing Plus line | none |

### Tests
- New `suggestSwitch.test.ts`: the target map is empty when off; the signature changes when the switch flips; the
  rows hint previous numbers; backup round-trips the key; old blobs default to on.
- New `weightChangeHead.test.ts`: rows 3–6 and the dumbbell "each" head.
- Update `r660Box`, `r576TargetBox`, `r951*` (head words), `r955MoveUpWords` (from slice 0), `r516LiveBox`, and the
  ExerciseKgRow line tests.
- Negative: off shows no "Target", no note and no badge; a first time with the switch off shows no box; no head reads
  "Previous X · Target Y" with Y < X on a weight-change day.

### Words (member-words + Gemini)
- Switch title: "Suggest my next weight and reps".
- Caption: "Each set aims for one more rep than your previous. The weight goes up when every set reaches the top.
  Off: you see only your previous numbers."
- Heads: "New weight 22.5 kg · Target 608 kg", "Lighter weight 36 kg · Target 864 kg".
- Previous-only box: "Previous 1,620 kg" / "600 kg done · 1,020 kg to match".
- Help, settings article (`helpArticles.js` ~l.852): add "Turn off "Suggest my next weight and reps" to see only
  your previous numbers in each set." Help, `kg-to-beat-box`: add "When the weight goes up, the box shows the new
  weight and the target." and delete "it can be lower than your previous total."
- What's new drafts: "New in Settings, Workouts: turn off suggested weight and reps to see only your previous
  numbers." and "When the weight goes up, the exercise box now shows the new weight."

### Design (board, his yes before build)
Settings → Workouts with the switch on and off (rows hidden when off); the card with the switch off (Previous-only box,
mid-workout and finished); step-up head; step-back head; dumbbell "each" head at the largest text; See exercises
rows; a free member if he says yes. Light and dark, his phone and the largest text.

### UAT
- New part `ucs2`: Settings → turn off → start the seeded workout → rows show previous numbers, box shows Previous
  only → tick sets → finished line → turn on mid-workout → rows show suggestions. Seeded curl 20 × 12, 12, 12 shows
  "New weight 22.5 kg each · Target 608 kg"; seeded step back shows "Lighter weight".
- Update u576 and u791 (head words), u951 (one-line head), `ios-r951-active.yaml` (iPhone head words).
- Life events on Settings and the card: turn the phone, background and back, app killed and reopened (the switch
  stays). Watch paired check: the next-set hint matches the phone's row with the switch off.

### Risks
- Mid-workout toggling could rewrite a ticked set. Check: test plus UAT row 14.
- The watch keeps showing old suggestions until the next presence update. Check: paired test.
- Off-mode users meet "Target" words in other places (Profile "Next", the finish screen). Check: grep their
  sources; with an empty map those screens fall back to their no-target state.
- Plus loses visible value if free members get the Previous box. That is his decision at G0.

**Done means:** the switch is stored, backed up and defaults on; off is proven on phone, watch and See exercises;
weight-change heads are shown and match the approved board in light and dark; R-955 is closed as superseded; help
and What's new drafts are done; all gates have evidence; iPhone build and pictures are done.

---

## Slice 3: easy weeks off by default for new plans (small)

- **Lane:** Standard. **Touches:** `numbers`, `words`, `screen` (the program screen's toggle starts off).
  **iPhone:** `shared`. **Depends on:** nothing. It can go any time.
- **Code:** `plans/easyWeek.ts` `EASY_WEEKS_DEFAULT = false`, and rewrite its comment ("OPEN OWNER DECISION … on")
  to "Owner, 12 Dec 2026: off by default; members turn it on per plan". Read by `app/programs/[key].tsx` (~l.32) and
  `store/planBuilderStore.ts` (~l.55). Plans already followed keep their saved setting (`plan.settings.easy`).
- **Behaviour:** a new member follows a program, and week 6 is a normal week (40 × 10, 10, 10 → 40 × 11, 11, 11).
  A member whose plan already has easy weeks on keeps them (week 6: 40 kg, half the sets, 7 reps).
- **Table (the default changes, not the rule; 6 rows):** new plan week 6 → normal +1; old plan with easy on, week 6
  → easy; new plan, member turns it on → easy at week 6; builder plan → off; restored backup with easy on → on;
  "Take an easy week now" still works when off? (check: it should switch it on for that plan, or hide it; decide at
  G1).
- **Tests:** `phase4Plans.test.ts` (default expectations); new test: new plan default off, existing plan unchanged.
- **Words:** no new words. The program screen toggle simply starts off.
- **Help:** the article on easy weeks, if one exists (grep helpArticles.js for "easy week"; none found on 12 Dec).
- **What's new draft:** "Easy weeks now start off when you follow a new plan. You can turn them on in Settings,
  Workouts."
- **Design:** no board needed (no layout change). Before and after pictures of the program screen toggle.
- **UAT:** update `uat-rel-r673-f-easy-week.yaml` (it may rely on the default being on: seed easy on explicitly).
- **Done means:** the default is off for new plans, old plans are unchanged and proven by test, u673f is green,
  the What's new draft is done.

---

## Slice 4: grey suggestions look different from typed numbers (small)

- **Lane:** Light (colour on one screen). **Touches:** `screen`. **iPhone:** `shared`. **Depends on:** slice 2
  preferred, so the board shows both suggested and previous hints.
- **Problem:** the grey suggested numbers in the set rows look like typed values.
- **Code:** `components/SetRow.tsx`, the placeholder colour of the KG and REPS boxes. Use a lighter token than typed
  ink; optionally use the same lighter token for previous hints when the switch is off. Use theme tokens only (light
  and dark).
- **Numbers table:** n/a. No number changes; the before and after pictures prove the numbers are identical.
- **Design:** board with a row typed, a row hinted, a ticked row and a drop row, in light and dark, at the largest
  text, with contrast checked (hint text still at least 4.5:1, or decide with him).
- **Tests:** none for logic. The look test (`qa-look` / screen facts) checks hint and typed colours differ.
- **UAT:** pictures from u576 before and after.
- **What's new draft:** "Suggested numbers in each set are now lighter, so you can tell them from what you typed."
- **Done means:** the board is approved, the pictures match it in light and dark, and contrast passes.

---

## Order, size, dependencies

| Order | Slice | Size | Depends on | Must happen before |
|---|---|---|---|---|
| 0 | Undo R-952 | small | none | the next release cut |
| 1 | Delete the extra maths and the "i" | large | slice 0; his removal answers | slice 2 |
| 2 | Switch + weight-change head (closes R-955) | medium-large | slice 1; design board | slice 4 (preferred) |
| 3 | Easy weeks off by default | small | none | any time |
| 4 | Grey hint restyle | small | slice 2 preferred; design board | none |

Slices 1 and 2 can share one design board and one picture round (change-360 batch rule) but keep separate cards and
G3–G7.

## Backlog row

- **Feature name:** Simpler exercise card: one rule, one switch
- **Details:** Cut the exercise card's notes, "i" and hidden top-ups down to one rule, the Previous/Target box and
  five rare notes, and add one switch to turn suggestions off.
- **How it will work:** Each set aims for one more rep than the same set in the previous workout. When every set
  reaches the top of the reps, the weight goes up and the box reads "New weight X · Target Y". The fading-sets rule
  is dropped before release, and easy weeks start off for new plans. In Settings, "Suggest my next weight and reps"
  (on by default) can be turned off to see only previous numbers, like Hevy.


## Update 12 Dec 2026 (his answers to G0)
- Yes to removals 1-3 and 5-9.
- Removal 4 changes: R-300 goes, but the base of "one more rep" becomes **that set's best at this weight in the last 3 workouts** (D1b in docs/EXERCISE-CARD-DECISIONS.md, his yes 12 Dec 2026: "Yes, best of 3"). Previous column still shows last time.
- Open: totals under the columns instead of the box (O1); design board first.
- Every decision and its reason: docs/EXERCISE-CARD-DECISIONS.md.

- Bounce-back line decided (D17, his "Yes", 12 Dec 2026): one line in the box when a target is 2+ reps above last time.

- Totals: keep the box at the top (D18, 12 Dec 2026); the bottom-row idea is dropped.
- NEW slice 5 (small, design board first): the exercise being done now gets a thin accent border (about 1-1.5 dp) on the normal card background; remove the accentSoft tint and the 2 dp border + padding jump (ExerciseLogCard.tsx, the isCurrent style block, R-951). Check it next to a superset card (its 3 dp accent left edge must still read as "superset", not "doing now"), in light and dark, and on the watch if it mirrors the state. D19.

- NEW slice 6 (bug, small; do with slice 5): the doing-now highlight does not move to an exercise added at the bottom when the member ticks its set (his workout, 12 Dec 2026: Barbell Incline Press added below, highlight stayed on Dumbbell Incline Press). The code (services/liveCard.ts currentExerciseKey -> liveFrom -> lastTick by doneAt, restDone.ts restTarget) reads as if it should move, so FIRST reproduce it in a test with his exact steps (plan workout, add an exercise at the bottom, tick its set 1) and find which input is wrong (doneAt missing on that tick path? added exercise's sets marked warm-up? the screen not re-rendering?). Rule D20. The notification and the watch use the same rule (liveFrom + restTarget): fix it there too. Walk docs/USER-ACTIONS.md for every way in (G0 user_paths).
- NEW slice 7 (medium, design board first): a shorter exercise card (D21). Seen on his screenshot: the header takes 3 lines (picture, name, muscle chip), then "Previous: date" + the Rest button, then the 3-line totals box, then column titles; each set row is about 2 lines tall because the Previous cell wraps ("20 x 15 @ 9.5"), plus "i" marks (going in slice 1) and an RPE column with a dash. Ideas to try on the board: muscle chip into the "..." sheet or one line under the name; Previous date + Rest on the name line; the box as one line plus its bar; Previous without the "@ RPE" (or RPE only after a tap); RPE column only when the member uses RPE; rows at 48 dp. Compare 2-3 versions by height at 360 dp with 4 sets, largest text too. Do with slice 5 (thin border) on one board.
