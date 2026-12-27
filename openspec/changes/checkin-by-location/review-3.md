# Third fresh read, 25 Dec 2026 (goldfish-critic): NOT READY, 19 finds; answered by Admin the same evening
| # | P | Find | Answer |
|---|---|---|---|
| 1 | P1 | Challenges that count visits (0091) are not live; the step would break the owner's challenge page | True. All challenge parts leave this change; the rule for later stands in D2 |
| 2 | P1 | The dates of the workouts reach the server before the visit, and the day is lost for the offer | True. After "ok, new" the dates go once more (D9), scenario "the dates arrive before the visit", rows in 3.4 |
| 3 | P1 | The number beside "Give" is thrown away by the parser; files not named | True. Task 2.12 names workoutOffer.ts and OffersSection.tsx, with parser rows |
| 4 | P2 | App killed between save and send | True. Look back at app start and before `near_try` is written over (D6) |
| 5 | P2 | A look that still runs at the save | True. Ends after 12 seconds or when the app leaves the front; row in D8 |
| 6 | P2 | QR first, then a line that vanishes | True. A QR scan on this phone marks the day as done |
| 7 | P2 | A late BAD_KEY can remove the new gym | True. `gymLetGo` with the sent key, `beginGymJob` |
| 8, 9, 17 | P2, P2, P3 | Challenge winners, number, "Give all" | Left this change with find 1; written in D2 for the change that brings 0091 live |
| 10 | P2 | Two sentences about automatic free days are not true any more | True. New sentences in "Words", task 2.12 |
| 11 | P2 | Kept values contradict each other | True. One table of seven keys; three waiting visits |
| 12 | P2 | Lines for TOO_MANY, late "plan ended", an earlier day | True. Rows in D8 |
| 13 | P3 | {n} of {total} not defined | total = `counted`; test with 12 of a goal of 10 |
| 14 | P3 | Proposal and design differ on the offer card | Sentence deleted |
| 15, 16 | P3 | "desk 5, app 7" goes stale; start at 11:55 pm | Known limits in D4 and D9 |
| 18 | P3 | Which start time | `before.startedAt` |
| 19 | P3 | Old line numbers | Corrected, with function names |
The critic also found: nothing else gives free days by itself, and no way to give the same days twice.
Not checked by it: the live database, `crm_push` for the desk that changes a visit (the builder reads it first, task 2.6), expo-location, store rules.
