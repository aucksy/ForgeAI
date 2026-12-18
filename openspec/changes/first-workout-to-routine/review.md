# Critic review: goldfish-critic (fresh agent, extra high effort, 17 Dec 2026, ~23:00)

Plan reviewed: f867d5d4b. Verdict: "ready after fixes"; findings 1-4 are plan-text changes. Code read only.
Each item: the find, then the fix decided by the planning chat (owner away; decisions listed for his review).

1. BLOCKER (data, proven): a packed row `[routineRef, dateISO]` starts with text; an old app's "Add to what's here"
   keeps such rows as rest times and the exercise lookup makes "Exercise from your copy" junk exercises. Task 1.4
   also missed the real readers/writers. FIX: rows start with a number: `[1, [20261214, routineId], ...]`; task 1.4
   names `src/cloud/pack.ts`, `src/cloud/copyLocal.ts` (local read + the 'p' apply branch) and
   `src/backup/backupRestore.ts` ("Add to what's here" plan), each with an 'rfrom' branch modelled on 'empty'; a test
   that an old-style plan drops every 'rfrom' row.
2. BLOCKER (proven): `offersFirstRoutine` checks `routineId == null`, but empty starts save `''`, so the summary offer
   never shows today (AUDIT-REPORT.md:2449). FIX: treat `''` and `null` as "no routine"; test with `routineId: ''`;
   mentor view corrected (the offer was never seen, not "few use it").
3. BLOCKER (proven): own vs all routines mixed (`routineCount()` counts gym and demo plans); "in place of No routines
   yet" has no place when folders exist; demo rule missing. FIX: `countOwnRoutines()` everywhere; the not-saved card
   sits directly under "New routine" and "Find a plan", whatever folders exist; not in the demo.
4. BLOCKER (proven reset, suspected stray tap): working out the choice after the sheet opens resets the sheet and swaps
   the button under the thumb. FIX: work out the choice and the name on Finish tap, before the sheet opens (wait up to
   300 ms, else today's sheet); the default name stays fixed while the sheet is open.
5. Should fix (proven): a Repeat or a named quick workout would lose its name (LW-10, A5). FIX: the body-part name is
   used only when the workout has no name yet; otherwise its own name is the default for the workout and the routine.
6. Should fix (proven): open-workout cards and the R-436 memory carry no muscles. FIX: a read
   `getTrackerExercisesByIds(ids)` in 2.2, 3.4 and 4.2; `routineNameFor` takes `{ muscles: { primary } }[]`.
7. Should fix (suspected): pruning missing routine ids can wipe the map during a restore. FIX: prune only ids of
   routines that were started; missing ids are hidden, never deleted.
8. Should fix (suspected): footer buttons at his large display size. FIX: short label "Save and finish" for narrow
   windows (buttonLabel), and UAT pictures of the sheet narrow and at large display size.
9. Should fix (his say): the F186 guide would in practice never show. FIX: question 1 now asks plainly to retire the
   guide card (my pick: retire it; its code stays; flow u725 changes in the plan, not mid-build).
10. Proof gaps: limit race needs a unit test (create throws the limit error); restore needs a UAT step; app killed
    between Finish and the summary: the save request is kept in storage (meta key, taken once on the next summary or
    tab open); 6.1(f) names how to empty the app (erase-and-start-over flow). FIXED in tasks.
11. Flows: `finish-save` moves to "Just finish"; the new summary card can push "Done" down. FIX: task 5.1 also greps
    `finish-save` and summary taps on 0-routine apps and adds scrolls.
12. Nits on design claims: the workout menu's "Save as routine" does not write the saved-from date (stays so; noted);
    "no second way to make a routine" reworded; no flow taps "Save as routine" on the summary (risk line fixed).
13. The "do it again" scenario quoted the banned "last": FIX with part A question 3 (new line "We added the
    exercises you did on Monday.").
14. Dates: the card and the line both use the workout's start day; dates older than this year show the year.
15. The routine uses ticked rows only, and working sets leave drop sets out, as `routineRows` does.
16. A Repeat carrying a deleted routine's id: "from a routine" means the id points at an existing routine.
