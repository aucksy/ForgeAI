# new-phone-keeps-units-and-gym: a new phone shows her pounds and her right gym (R-1340; F485, F486)

## Owner summary

**Your words (23 Dec 2026, 17:23 IST):** "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)

**My view:** do it first in the next version. No workout is lost and no weight is wrong. But a member who uses pounds reads all weights in kg on the first day with a new phone. That looks like lost data. The wrong gym's name is smaller: she meets it only at the next sign-in on a new phone.

| # | Today | After |
|---|---|---|
| 1 | She used gym A. She gets a new phone, signs in and joins gym B. Her account keeps the name "gym A". At the next sign-in on a new phone, "Welcome back" sends her to gym A | Her account keeps "gym B", and "Welcome back" names gym B |
| 2 | She used pounds. She gets a new phone and signs in. All weights show in kg | All weights show in pounds |
| 3 | A member who uses pounds now: the kept copy says kg | The app corrects the kept copy by itself, one time, the next time she opens it. Newer changes from her other phone stay |
| 4 | A new account on a phone in use: the unit is not always its own | Each account starts with its own unit and gym |

| Who | Sees | Can do |
|---|---|---|
| Returning member, new phone | her own unit; at the next return, the gym that she joined on this phone | change the unit, as now: Settings, "Units" |
| New member | no change | as now |
| Gym desk | no change | as now |

One group must pick pounds again, one time: a member who moved to a new phone before her old phone got this version. Her copy never said pounds.

**Questions for you:** none. No text changes. No new screen.

## Where the gym name shows (found in the build, 26 Dec 2026)

The page "Your profile" has no gym name any more (Release A took the box away). The name in the profile is what her account knows of her gym. She reads it on "Welcome back" after a sign-in on a new phone. Where this plan says "Profile says" or "Profile names", it means this kept name. A name that she typed is from a version that still had the box.

## Mentor view

- Right problem: yes. A person with a new phone looks at two things first: "are my workouts here?" and "is this me?".
- Simpler way: a question "kg or pounds?" after the sign-in. Not good: the app can know it, so it must not ask.
- Not built: the weekly goal and the other workout settings (rest time, sounds) also stay behind on the old phone. They are not in the copy at all. That is a larger change in the copy itself and gets its own row.
- Cost: no money. No server change. Risk: it writes to the profile, so Full lane.

## What changes

Member app, Android and iPhone, shared code. No database, panel, HQ, watch or website change.

Goes away for users: nothing.

Out of scope: other settings that are not in the copy; the format of the copy; the backup file.

## Root cause

What: the copy has a place for the unit since its first day, but no code ever wrote the member's choice there, and no code read it back. The gym's name: the setup wrote the new name, and the next step put the whole old profile over it. Stage that should have caught it: the plan (user states: "returning member who joins another gym", "member who uses pounds"), then the tests: all test members used kg and came back to the same gym. Type: STATE-NOT-IN-THE-PLAN. Repair for the type: the test members of the copy now include one with pounds and one with another gym, in each way to sign in.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | The kept profile wins over new setup answers of a returning member | R-1299 | still works |
| L2 | A gym name that she typed is not replaced by the link's name | R-1081 | A typed gym name stays |
| L3 | Weights are stored in kg; the unit changes only what shows | Units page | still works |
| L4 | "Erase all data" sets the unit back to kg | erase | still works |
| L5 | A phone that is in use never changes by itself because of an app update | R-1132 | An app update changes no unit and no gym name |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: join-faults-left-in-Y.md point 8b (F485) and L3 of the third hunt of 25 Dec 2026 (F486); order of the main manager, 26 Dec 2026, 15:28 and 15:38
- Critic review: fresh goldfish-critic, 26 Dec 2026 20:53: 3 serious finds, 11 must-fixes, 2 small ones; D3 to D6 are new after it. Second read, 26 Dec 2026 21:05: 3 serious finds, 7 must-fixes, 2 small ones, all answered in the plan; no third read needed (review.md)
- Preview: yes: a returning member sees another unit and another gym name than before
- No new design: nothing new is drawn
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
