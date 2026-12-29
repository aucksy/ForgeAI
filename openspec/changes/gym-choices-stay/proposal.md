# Gym settings after set-up

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair the join problems and the faults of the audit list. This is card R-1278.

| Moment | Before | After |
|---|---|---|
| Somebody joins a gym on the first pages, and then the set-up ends | The gym settings are at their starting values | The trainers, machines and messages switches are as the join page saved them |
| The next person sets up the same phone | Starting values | Only what that person chose; with no gym, the starting values |
| A member of a gym loads the demo | The gym settings are at their starting values | They stay, because the phone stays in the gym |
| Somebody erases the phone | Starting values | The same as today |

**My view:** build it. What a member picks on the join page must be what Settings shows.

**Cost:** 3 app files and one new small one, tests, and one check on a cloud phone. No database, no money, no new screen, no new words, nothing removed.

## Mentor view
- **Right problem?** Yes. The clean-up at the end of the set-up is older than joining a gym on the first pages.
- **Simpler way:** save the choices again after the set-up. That needs a repair at each of the six places that end a set-up, and the next new place forgets it. One rule in the clean-up is smaller.
- **Keep everything?** No. The name on the leaderboard and the workouts for gym mates are on no join page. They go off at the end of the set-up, and the gym is told.
- **Risk:** choices of the person before stay on the phone. So the settings stay only while the phone is in a gym, and each join writes all of its switches.

## Root cause
| Fault | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|
| Gym settings at their starting values after set-up | The end of the set-up and the demo load use the clean-up of an erase. The gym settings came into that list later (R-86, R-133, F109, F137) | Tests: the store's test has a stand-in for the clean-up, and no phone test opens the gym settings after a join on the first pages | SAVED-THEN-RESET-IN-THE-SAME-JOURNEY |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | Each switch on the join page is the member's own choice | Owner, 5 Dec 2026, R-917 | C1, C2 |
| L2 | An erase starts every setting again | R-632 | still works: an erase |
| L3 | The name on the leaderboard and the workouts for gym mates start off in a new gym | R-133, R-164 | C4 |
| L4 | Nothing of the demo goes to the gym | R-133, R-164, F109, F137 | still works: the demo stays on the phone |
| L5 | Workout reminders and Health Connect start off after a set-up | v0.27.0 | still works: the phone's own settings |

## Who and what
- **Roles:** member; the gym's trainers see the result. **Surfaces:** the Android and iPhone app, the same code. The watches have no such switch.
- **Removed or hidden:** nothing.

## Gate
- Lane: Full (member data)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: new work (found while the last point of card R-1277 was read, 28 Dec 2026; same family as audit D-32)
- Critic review: done 28 Dec 2026 08:06 by the main manager (the code of the released and the coming app version read, five points): each has its answer in review.md
- Preview: no: no page changes, only what a switch says
- No new design: no page, word or colour changes; the switches keep the member's own choice
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
