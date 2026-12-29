# Reviews

## Critic of the plan and the code (goldfish-critic, 28 Dec 2026, about 22:56 IST): 13 finds (6 must, 6 should, 1 nice), all answered

| # | Find | Answer |
|---|---|---|
| 1 | Imports with a routine's name and typed-in workouts would earn the gift | Fixed: D2 (only the start time decides), tasks 1.3 and 1.8, scenarios "imported workouts do not count" and "typed-in past workouts do not count". The import label (old task 2.6) is gone. Checked: the watch cannot start or finish a workout; every live start is made on the phone with milliseconds (design.md, Context) |
| 2 | The first ask can send too few workouts, and nothing asks again | Fixed: D3, D10 ("Ask again at once", brought-back workouts), task 2.2, scenario "a new phone" |
| 3 | "All 200 places ... are taken" had no state and no scenario | Fixed: D11 (`lifePromise`), D16 (`seen=1`), tasks 1.2, 1.3, 1.4, 1.7, 1.8, 1.10, 6.2, two scenarios, both tables, owner summary |
| 4 | Delete and sign in again gave a second gift and a second place | Fixed: D19 (`lifeFrom`), task 2.6, scenario "delete and sign in again" |
| 5 | Gift members were not asked any more to verify their gym membership | Fixed: D15, task 2.3, scenario "still works: verify after a join", impact map. The card "Link your membership" stays hidden for them (MAIN) |
| 6 | The celebration could open on the welcome screen or with other pop-ups | Fixed: D13, task 2.4, scenarios "a late answer meets another pop-up" and "still works: the other pop-ups" |
| 7 | "Your free month has ended" still came just before the gift | Fixed: D13, task 2.5, scenario "no free-month pop-up just before the gift" |
| 8 | One bad workout could block the gift for ever | Fixed: D6 (oldest 10, no repeated start), task 1.3, scenario "one bad workout does not block the gift" |
| 9 | A changed or recycled number passed the gift on | Fixed: `_plus_life_codes` reads only numbers in use, task 3.2, scenario "a changed or recycled number" |
| 10 | A late answer could land after a sign-out or an account switch | Fixed: D7b, task 2.2, scenario "a late answer after a sign-out" |
| 11 | The HQ switch failed with no actor | Fixed: `_hq_guard()` and `_hq_actor()` in both HQ functions, tasks 3.2 and 4.1 |
| 12 | D10 had no row for a gift that was not shown yet | Fixed: D10, task 2.2 |
| 13 | Two phones with 2 workouts each; What's new mark; trigger body | Limit written in Risks; What's new does not name the offer (D20, old task 5.4 is gone); task 3.1 reads the newer files before landing |
