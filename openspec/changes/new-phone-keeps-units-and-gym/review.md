# Critic review

First read: fresh goldfish-critic, 26 December 2026, 20:53, on c33ae021e. Verdict: build it after the must-fixes; D3, D4 and D5 need one more read. Answers:

| # | Find | Answer in the plan |
|---|---|---|
| 1 | SERIOUS: the correction sends an old phone's whole profile over a newer one | Right. New D3: the server's profile comes in first, in the same job, only the profile |
| 2 | SERIOUS: the unit changes under a number that she types | Right. New D4: with the app open the unit waits for the next start |
| 3 | SERIOUS: a different account does not start with its own unit and gym | Right. New D6, own requirement |
| 4 | F486 stays for each join after the setup | Right. New D5: the function that fills the name also replaces a name that came from the copy, at each change of the link |
| 5 | Joined first, signed in second | Right. D1 marks the saved name, D5 runs at the start |
| 6 | "In each start" undoes a real kg | Right. One time for each install (`unit_sent`) |
| 7 | The phone flow proves the wrong thing | Right. Task 2.5: a made-up saved item goes through the real merge |
| 8 | The order of the steps was not safe | Right. The mark is written before the merge; the start runs the rule again |
| 9 | The backup scenario was false | Right. Two scenarios, signed in and signed out |
| 10 | Two promised tests had no task | Right. Task 1.1 |
| 11 | Card and rows not in this folder | F485 and F486 are on main (24dba237f); the card R-1340 comes with the join |
| 12 | The names are not compared like for like | Taken: both through `gymNameToFill` |
| 13 | Demo data | Taken: D2 and D3 leave demo data alone |

Found by the planner after it: a full bring-back for the correction could delete workouts on this phone when another phone chose "Start fresh". So D3 brings only the profile (`profileOnly`), with its own scenario.

Second read, D1 and D3 to D6: goldfish-critic, 26 December 2026, 21:05, on 651e12819. Verdict: build it after the must-fixes; no third read of the plan. Each find was checked in the code by the planner before the change. Answers:

| # | Find | Answer in the plan |
|---|---|---|
| 1 | SERIOUS: the wait for the settings has no limit; it can stop each later copy | Right. D3: 3 seconds, the marks first, "not read" = not owed. Test: the settings never load |
| 2 | SERIOUS: an old phone puts its old gym over the newer one | Right. D5: only at the first exchange of the profile, never with `profileOnly`. Two scenarios |
| 3 | SERIOUS: a new account must start with a fresh row, too | Right. D6 resets the two fields of the row too. Own scenario |
| 4 | The waiting unit cannot run from `_layout.tsx` | Right. D4: in `start()`, before `boot()`; the workout is read from the database; the mark goes only when the setting is seen |
| 5 | An answer in the setup refuses the saved unit | Right. Only a tap in Settings sets `unit_picked` |
| 6 | A real kg can be undone one time | Right. D3: the exception before the merge. Own scenario |
| 7 | The phone flow had no place to run, and its word could open a safety check | Right. Task 2.5: the same kept object and a test build, both; two tests hold it |
| 8 | One read of the whole copy for one row; a second change of gym | Taken: `api.get('u', '', 1)`; the mark takes the name that was written |

Code review: a fresh helper that built nothing, 26 December 2026, 22:06, on 516d592ea (this change) and ab304e7ba (R-1341). By reading only. No lost workout, no stuck join, no endless wait. Each find was checked in the code; answers:

| # | Find | Answer in the code |
|---|---|---|
| A1 | The new marks are in no list of the backup guard | Right. Seven lines in `backup/backupCoverage.ts`; no loop with a variable key |
| A2 | `gymNameFill.test.ts` reads source text that is gone | Right. Cases on `gymNameWrite`, and the new line of the layout |
| B1 | A gym that was joined between a sign-out and a sign-in counts for the wrong account | Right. `gym_link_at_sign_out`; own scenario, two cases |
| B2 | A phone in kg turns to lb after many deletes | Right. The safety rule notes 'metric' for this phone; own scenario |
| B3 | A typed gym name goes after a restore | Right. `profile_met`; own scenario with a real backup file |
| C1 | Waiting lb stays after a later kg | Right. It goes; own scenario |
| C2 | A deleted account leaves `unit_sent` | Right. Cleared; own scenario |
| C3 | No tests for the backup file and "Edit profile" | Added, with real files. Found by the builder with it: a tap on lb, then an older kg file, kept kg for good; `unit_picked` now holds the unit |
| C4 | A weak test in R-1341 (she leaves the gym) | It leaves as the app does, and proves that the list was asked |
