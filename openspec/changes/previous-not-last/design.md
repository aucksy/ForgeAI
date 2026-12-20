# Design: previous-not-last

## Words (member-words skill; Gemini style pass 20 Dec 2026, facts checked; critic fixes 20 Dec 2026)

| # | File (apps/mobile/src) | Old | New |
|---|---|---|---|
| 1 | app/ready.tsx muscleLine | `${name} is ready. Last trained ${ago}.` | `${name} is ready. Trained ${ago}.` |
| 3 | app/stats.tsx Main exercises sub | `Last: ${date}` | `Previous: ${date}` |
| 4 | components/chat/cards/WorkoutPlanCard.tsx (bodyweight) | `Last: ${reps} rep(s)` | `Previous: ${reps} rep(s)` |
| 5 | same (weighted) | `Last: ${w} × ${reps}` | `Previous: ${w} × ${reps}` |
| 6 | tracker/engine/progressTop.ts bodyWeightSub | `Last: ${w} ${unit} · ${day}` | `Previous: ${w} ${unit} · ${day}` |
| 7 | tracker/engine/progression.ts fromOtherRoutine (free weight) | `New in this routine. Last time in ${where}: ${reason}` | `New in this routine. Done before in ${where}: ${reason}` |
| 8 | same (machine) | `New in this routine. Last time in ${where}. Machines differ, ...` | `New in this routine. Done before in ${where}. Machines differ, ...` |
| 9 | tracker/lib/exercisesView.ts lastDoneText | `Last: ${date}` | `Previous: ${date}` |

Line 2 (components/analytics/MuscleSheet.tsx "· last trained ${ago}") is NOT in this change: apps/mobile/qa/phase3-d.yaml
waits for `.* in the last 7 days · last trained .*`, and apps/mobile/qa is on hold (testing chat). It is owed with that
flow line after the hold ends (critic A1).

Why these words (critic review.md):
- "Previous:" keeps the old length and the approved R-637 card pattern; "Previous workout:" and "Previous weigh-in:"
  overflowed the one-line rows at his phone settings (A2, B5).
- The coach card value is the previous workout's top set, not a best, so "Previous:", not "Previous best:" (B1).
- "Trained 3 days ago." fits plural muscle names ("Glutes is ready. Trained ..."); "You trained it" did not (B3).
- "Done before in <routine>" avoids R-637's banned "Previous in another workout" (B6); `where` is the routine name or
  "another workout", and both read well.
src/engine/* is frozen (docs/CONTRACTS.md); tracker/engine is a different folder, not frozen.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| exercisesView lastDoneText | Profile > Exercises list (only LibraryList passes the date) | still works: exercise rows keep their order and the date with the year only when not this year | test/tracker/redesignR5.test.ts |
| progressTop bodyWeightSub | Progress body weight row | still works: "Log it" with no weigh-ins, no line when the range has weigh-ins | test/tracker/phase5ProgressTop.test.ts |
| progression fromOtherRoutine | workout Target under "Same routine" | still works: free weight keeps the plan, machine asks for the weight | test/tracker/r660OtherRoutine.test.ts, test/db/historyScopeReal.test.ts |
| stats.tsx, ready.tsx, WorkoutPlanCard.tsx | Statistics, Muscles ready, coach card | still works: the rows open the same pages; nothing else on them changes | test/tracker/previousNotLast.test.ts (source read), ci typecheck |

## Who sees what

| Who | Sees |
|---|---|
| Member (Android, iPhone) | The new words in the 8 places above (the same shared code on Android and iPhone) |
| Gym owner, staff, trainer | Nothing changes |

## Other side

none: words on the member's own screens; no one else sees or is told anything.
