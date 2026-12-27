# Review: membership-first-and-clear-records

## First read, 27 Dec 2026, a fresh critic (goldfish-critic): 12 finds, SAVE no before the repairs

No money, privacy, crash or data-loss find.

| # | Find | Answer |
|---|---|---|
| 1 | After one "Browse the shop" the kept request opens the Shop again at each new mount (dark mode, another gym) | Repaired: D1, tasks 1.1 and 1.2, scenario "The phone changes to dark while My gym is open", "still works: joining a gym" |
| 2 | "Browse the shop" goes back to a product page when the bag was opened from it | Repaired: D4 `dismissTo`, tasks 1.4 and 4.5, a new scenario |
| 3 | "from 32 lifts" can be read as sets, and a run is no lift | Repaired: "exercises" everywhere in this change; L4 stays |
| 4 | The What's new line is not true for a gym with no Shop | Repaired: "If your gym sells things, ...", with a button |
| 5 | The help article goes live before the app | Repaired: "From app version ..." and "next to your photo on the Profile tab" |
| 6 | The owner summary did not say that "My orders" is one tap further | Repaired: Mentor view and What changes. The row stays on the Shop part: an order message opens "My orders" at once |
| 7 | The style check stood after the build and could not run | Done before the build by a fresh reader (finds 3, 4 and 5) |
| 8 | The comparison of the two numbers had no steps | Repaired: exact lines in task 4.6 |
| 9 | A long value can squeeze a label at 360 dp | Repaired: D7, 45 % at most, and the picture check of 4.6 |
| 10 | The arrow next to "Records" had no layout | Repaired: D8 |
| 11 | Android's own Back closes the app | Repaired: the scenario says "the back arrow at the top" |
| 12 | Four comments name the old order | Repaired: D11, task 1.2 |

A second read comes with the code review (task 5.3).

## Fresh review of the code (27 Dec 2026, commit 394783e9e)
No serious find. Ready for the phone tests after repair 3.
1. The help article changed more sentences than D9 said, and lost "The arrows step to another month". Repaired: the sentence is back (120 words), and D9 says that the other sentences are shorter.
2. A run with "Best pace" and "Longest distance" lost its time ("5 km in 25:00"). Repaired in `recordPartText`, with a test.
3. The second look at the share sheet proved only "See-through", not "Story". Repaired: `phase3-d.yaml` now asks that "Story" is the chosen one. The case of the year picture in `f146Share.test.ts` is a guard (green on the old code too); the task says so now.
Scenarios with a small test but no phone test: dark at night while "My gym" is open, the list of products comes while she reads, the Shop is turned off, Back from a linked shop page, another gym after a shop, the plan end card after the Shop, "Got it" for good, 0 records and 1 record, a double tap, removed by the gym, an old "Hide" answer. The person who writes verify.md grades each of them.
