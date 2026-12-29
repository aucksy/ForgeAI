# An erase on the phone also clears the watch

## Owner summary
**What you asked (23 Dec 2026, 17:23):** repair the faults of the audit list. This is card R-1270: our erase leaves a copy on the watch.

| Moment | Before | After |
|---|---|---|
| You erase your data on the phone, the watch is near | The phone says "Everything erased.", and the watch keeps the gym's colour, the times of your workout, its screen diary and sometimes one set | Within 5 seconds the watch forgets all of it and says "Start a workout on your phone", in orange |
| You erase while the watch is away | The same | The watch forgets it when it is near your phone again, also with MettleUp closed on it |
| You erase and start a new workout before the watch has heard of the erase | The new workout shows, the old copy stays under it | The new workout, its rest and its sets stay; only the old things go |
| You sign out, or delete only your account on the backup page | The phone keeps your workouts, and so does the watch | The same as before: signing out is not an erase |

Nothing new is asked and there are no new words. The watch does not ask again for heart rate or alerts.

**My view:** build it, after the small faults (R-1179). It happens rarely and nobody has reported it, but the phone tells you "erased", and today that is not true for the watch. It is the largest part for the smallest fault, so the tests are mostly about one thing: a late "forget" never touches a new workout.

**Who sees what** and **Other side:** the two tables stand in design.md; in short, only a member with a watch sees a change.

**Cost:** 12 tasks, about 2 watch runs, 2 code runs and 1 phone run in the cloud. No database, no money, no new words.

**What stays open:** if you remove MettleUp from the phone right after the erase, before the watch is near, the watch can keep its copy until its app is removed too.

## Mentor view
- **Right problem?** Yes: it makes our own words true ("Everything erased."). The privacy notice needs no change.
- **Simpler way:** tell the member to remove the watch app. That is one more chore for him, and he would not do it. One small item from the phone does it.
- **Also thought of:** clear the watch each time a workout closes. Then the gym's colour and "Workout saved" would go too, for everybody, each day.
- **What we do not build:** an "erase" button on the watch, a message "your watch is cleared", a wait on the phone for the watch's answer.
- **Risk:** an old "forget" that comes late must never wipe a new workout or its rest. The "forget" therefore names the last number before the erase and the install that gave it. The watch compares with that number, not with the moment of delivery, and never touches an open workout of another phone (E4, all six orders are tested; E5).

## Root cause
Found by our own audit (Nov 2026), not by a member.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| The watch keeps data after an erase | P3, rare | The list of erase steps has no step for the watch | Impact map: it asked "what does the phone keep?", not "who else holds a copy?" | COPY-NOT-NAMED-IN-ERASE |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | Signing out keeps the workouts on the phone | src/cloud/account.ts:204-206 | Signing out on the phone |
| L2 | A question is asked one time, and a member without MettleUp Plus is asked nothing | R-1171 | E8; still works: a normal workout after an erase |
| L3 | The watch follows the phone: a newer item counts, an older one never comes back | R-1161 | E4, E5 |
| L4 | A set is saved once, in its own workout | R-1160, R-1170 | E2, E4 |
| L5 | An erase step that fails is tried once more, then "Something went wrong." with "Try again"; what still stays is kept for the next start | R-680 | still works: the other erase steps |
| L6 | The erase never waits for another device | R-680, audit H1 | E1 |
| L7 | The words of the erase | `ERASE_WORDS`, src/onboarding/eraseWords.ts | not touched |

## Who and what
- **Roles:** member only. **Surfaces:** the erase on the Android phone, and the Wear OS watch app. Gym, staff, trainer and HQ see nothing: the watch's copy never went to them.
- **iPhone:** there is no Apple Watch app yet (docs/ios/PARITY.yaml, watch-app), so nothing is sent there. The erase works as before.
- **Removed or hidden:** nothing.

## Out of scope
- **Loading or removing the demo:** no clear for the watch. It is a sales step on the welcome screen.
- **The phone's own small stores of the workout card** (offline sets, card words): not looked at here; a line for the main list.
- **The small faults of the watch** (pounds, tip, "Saving…", "Not now", note): `watch-small-faults-2`, R-1179.

## Gate
- Lane: Full (a wipe of data on the watch, watch sync)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: new work (audit find FN-L4-watch-app-01)
- Critic review: goldfish-critic, 25 Dec 2026, on the plan when it was still a part of `watch-small-faults-2`: 10 finds (1 P1, 3 P2, 3 P3, 3 P4), each checked in the code and answered in review.md. Finds 1, 2, 3, 5, 6 and 9 change this plan, finds 7 and 10 the first two tasks. A second goldfish-critic read the repaired rule on 25 Dec 2026, 02:38: no serious find, 7 small ones (5 P3, 2 P4), all taken (review.md, third round)
- Preview: no: the preview build has no watch app, and the phone shows nothing new
- No new design: no screen and no word changes
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
