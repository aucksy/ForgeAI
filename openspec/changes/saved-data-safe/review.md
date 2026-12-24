# Critic review

A fresh goldfish-critic (extra high effort), 23 Dec 2026, by reading. 15 findings, all answered in the plan.

| # | Grade | Finding | Answer |
|---|---|---|---|
| 1.1 | A | the helper queues a job inside a queue job: every save of the app would wait for ever | YES. The helper has no queue inside; test "no freeze" (D4, 3.1) |
| 1.2 | A | D3 would stop rest times, units and folders from going to the account | YES. Workouts only; negative tests (D3, 2.2) |
| 1.3 | A | "Start over" does not warn about a too-long workout | YES (D2, 2.1) |
| 1.4 | A | a failed read of the running workout = "no workout"; the next one writes over it. On main today | YES. New D7, task 3.3 |
| 1.5 | B | the same fault in hevyImport, prRebuild, workoutDelete, routineMerge | YES, all (D5, 3.2); photoBackup stays, with its reason |
| 1.6 | B | an app that stays open is not asked again | YES. One timer, at most 5 (D1) |
| 1.7 | B | sign-out and account switch do not ask at once | YES. followOwnedAfterAccountChange (D1) |
| 1.8 | B | nothing starts a bring-back after an update | YES, one time for each new set detail, not at each update, so the server gets less load (D3) |
| 1.9 | B | the summary promises too much for old apps | YES, words corrected |
| 1.10 | B | the save of a past workout is not wrapped | YES (D4) |
| 1.11 | C | the new keys are not in the backup list | YES (D2) |
| 1.12 | C | the source check leaves decisions | YES. Exact patterns and folders (6.1) |
| 1.13 | C | "its own end date" is not the whole truth | YES (D1, spec) |
| 1.14 | C | the coach's delete throws | YES (D4) |
| 1.15 | C | a static import of the database | YES, loaded inside the limit (D1) |

Found right by the critic: the cause of F462 and both places that clear the record; `initDb` joins the open; payments are off on both phones; 0141 changes the table check and the function limit; an old server answers TOO_BIG and the rest goes.
