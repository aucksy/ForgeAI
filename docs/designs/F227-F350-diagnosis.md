# F227 and F350: diagnosis (9 Dec 2026, read-only, no code changed)

## F227 "Next-set suggestion repeats last time instead of adding one (again)"

**His report (18 Nov 2026):** Air Squat, reps only. Last time 66 reps (RPE 8.5) and 45 reps (RPE 10). The app
suggested 66 and 45 again.

**Root cause (proven by code, at the time of the report).** The body-weight rule in
`apps/mobile/src/tracker/engine/progression.ts` (rule B2cap) stopped adding once every set was at or past the move's
rep top (20 for squats). It set one goal for all sets and turned the suggestion into a "try a harder version" tip.
Any tip made `targetFill` return nothing, so the set rows fell back to last time (`rawFillForSet` / `sameSetOf` in
`activeWorkoutStore.ts`). Result: 66 and 45 again. RPE 10 played no part. Diagnosed by R-614 (commit 59e6223ae).
Earlier repeat fixes (R-350, R-439, R-454, R-576) each fixed a different path and never touched this rule, which is
why it came back.

**Status: already fixed, in 0.82.0 (proven by git).** Card R-698 (design `docs/designs/R-698.md`, commits
fbc9c27b8, 386cc17d1, e8551c388 and others, all inside tag v0.82.0). Now: past the top, each set aims one more
than its own set last time (66, 45 -> 67, 46), the harder version is offered beside the numbers, and the tip no
longer wipes the numbers. Holds (+5 s per set), easier-version tips, assisted moves at 0 help, pyramids, empty
workouts and moves added mid-workout got the same fix. Tests: `apps/mobile/test/tracker/r698Repeats.test.ts`
(row 3a is Air Squat 60, 40 -> 61, 41) and `r698LooseReal.test.ts`.

0.82.0 is on Play internal testing since 7 Dec, not production yet (production waits on Google's 0.81.0 review).
**So on a production install he still sees the old behaviour.**

**Tracker is stale:** the F227 backlog row still says "Planned". It should say "Next release" (built, in 0.82.0).

**One remaining case, on purpose:** a set done after a long rest (F73) keeps its reps instead of +1
(`pastTopGoals` / `plusOne`, `heldAt`). If his 45 @ RPE 10 set came after a long rest, it would still show 45. This is
the F73 rule, not a bug; F229 (long rest raises the next set) is where to revisit it.

**Test that would have caught it:** exactly r698Repeats row 3a. Suggest adding his literal case (66 @ 8.5, 45 @ 10,
no harder linked and with Pistol Squat linked) -> rows 67, 46.

## F350 "PREVIOUS picks a 2024 workout over last week's"

**His report (8 Dec 2026, R-938):** Machine Lat Pulldown, added to another routine. PREVIOUS showed 26 Dec 2024
(3 x 105 kg). He last did it Tue 1 Dec 2026 ("Morning workout", 2 sets).

**Root cause (proven by code).** Under "Same routine" (or "Same folder"), PREVIOUS reads only workouts in that
scope. R-727 (F285, in 0.82.0) added a fallback to "last time anywhere", but **only when the scope has nothing at
all** (`activeWorkoutStore.ts` `prefetchCardFacts`: `empty = ids.filter(... hist.length === 0 ...)`). One in-scope
workout of any age, even two years old, beats a workout from last week elsewhere. Age is never checked.

A workout counts as in scope if its `routine_id` is the routine, OR it has no routine id (imports) and its title
matches the routine's name (`inHistoryScope` / `historyScopeSql` in `apps/mobile/src/tracker/db/historyScope.ts`).

**Suspected (needs his data to prove):** the 26 Dec 2024 workout is an old Hevy import whose title matches this
routine's name (or was linked to it by `adoptWorkoutsByName` after a rename). His "Morning workout" of 1 Dec is an
empty or other workout, so it is out of scope. Also unknown: whether his phone had 0.82.0 or 0.81.0; both pick 2024.

**Family (same "fallback only when empty" rule, proven by code):**
1. Live workout start, every card: `activeWorkoutStore.ts` `prefetchCardFacts` (the `empty` / `readFallback` block).
2. A card added mid-workout: same file, `fellBack` block near `if (!facts && hist.length === 0 && scope?.kind)`.
3. Editing or logging a past workout: same file, the R-727 block near `previousExcludingSession`.
4. The Target and next-set numbers: `apps/mobile/src/tracker/services/coachTargets.ts` `otherAt` (uses the other
   routine only when `!histories[i].some(counts)`), which feeds routine workouts, loose cards
   (`getTargetsForLooseCards`) and Up next / Today (`historyScopeOrAll(day.id)`).
5. Gets it for free once 1-4 are fixed: the watch and the live notification (fed from the store via `liveCard.ts`),
   the Today / routine preview rows, the card's "Previous: date · name" line.
Not affected: records, charts, exercise pages, Statistics (never scoped). Body-weight moves read every workout by
default (R-136), so they never hit this.

**Smallest fix for the whole family.** One pure helper in `historyScope.ts`, e.g.
`pickHistory(scoped, anywhere, todayISO)`: use the scoped history, unless its newest workout is older than a set
age (his row says about 8 weeks) AND a newer workout exists anywhere; then use anywhere and mark it `fellBack`
(so the "Previous: date · name" line names it, and warm-up/drop rows are not copied across, as R-727 already does).
Call it from the 3 store places and the coachTargets `otherAt` test, replacing each "is it empty" check. This
needs an "anywhere" read for every scoped card (one batched query), not only for empty ones. Files:
`apps/mobile/src/tracker/db/historyScope.ts`, `apps/mobile/src/tracker/store/activeWorkoutStore.ts`,
`apps/mobile/src/tracker/services/coachTargets.ts`. No database change. Not in the frozen folder.

**Test that would have caught it:** a history with an in-scope workout on 2024-12-26 (3 x 105 kg, title = the
routine's name, no routine id) and an out-of-scope "Morning workout" on 2026-12-01 (2 sets); today 2026-12-08;
"Same routine" on. Expect PREVIOUS, the row hints and the Target all from 1 Dec, and the source line naming
"Morning workout". Repeat under "Same folder" and "Any workout", and a guard case where the routine's own record is
recent (3 weeks) so the routine still wins. Also one parity check that the store and coachTargets pick the same
workout (R-138 promised they always agree).
