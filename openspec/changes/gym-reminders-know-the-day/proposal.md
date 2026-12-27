# gym-reminders-know-the-day: no "We haven't seen you" on a day the gym is closed, in a pause, or just after a renewal (R-1344, F492; audit D-13)

## Owner summary

**Your words (23 Dec 2026, 17:23 IST):** "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)

**My view:** right to repair, small, and not urgent. The two reminders are off at first; only a gym that switched them on is hit. Build it after 0.88.0.

| # | Today | After |
|---|---|---|
| 1 | The gym is closed on Sunday. On Sunday at 9:30 the member reads "Check in and train today." or "We haven't seen you for 14 days." | It comes on the next open morning |
| 2 | The gym said yes to a pause of 30 days. After 14 days she reads "We haven't seen you for 14 days." | Nothing in the pause. The count starts again after it |
| 3 | He comes back after 5 months and buys a new plan. The next morning: "We haven't seen you for 150 days." | The count starts on the first day of the new plan. A renewal with no gap changes nothing |

| Who | Sees | Can do |
|---|---|---|
| Member of a gym that switched on one of the two reminders | no such reminder on a wrong day | as before |
| Member of any other gym | nothing new | as before |
| Gym owner, staff, HQ | nothing new | the same switches |

**Questions for you:** none.

## Mentor view

- Right problem: yes. A wrong "we miss you" tells a member that the gym does not know them.
- Simpler way: take the two reminders away. No: gyms that use them want them, and a removal needs your own yes.
- Not in this plan: a pause that the desk makes with no request from the member. The phone is not told about it today; the Admin chat has it in the desk part of D-13.
- Cost: no money, no server change, no new words. One more question to the server in 60 minutes, only at a gym that switched one of the two reminders on.

## What changes

Member app, Android. The iPhone has no reminders from the gym yet (R-1098 brings alerts by push), so the same code runs there and sets nothing.

Goes away for users: nothing.

Out of scope: birthday, plan ends, fee due and welcome. They are true on a closed day too.

Real or not: all three real, proven by reading `planGymReminders`. No member reported one.

## Root cause

The plan of R-86 (23 Oct 2026) listed the reminders one by one. Opening hours (R-124) and pauses (F150) came later, and no plan of theirs asked which reminders depend on them. Stage: impact map. Type: LATER-FACT-NOT-TOLD-TO-OLD-RULE. Repair for the type: the test holds one table with each reminder and the facts it must respect; a new reminder with no row in that table is red.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | At 9:30 am, at most one a day | R-86 | still works |
| L2 | A one-off moves to the next free morning within a week | R-86 | A closed day moves the reminder |
| L3 | A reminder is set only for a morning that a fresh read can vouch for | R-763 | still works |
| L4 | "We haven't seen you" one time for each absence | R-86, R-1144 | still works |
| L5 | Both reminders are off until the owner switches them on | R-86 | still works |

## Gate

- Lane: Full (notifications)
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find
- Critic review: goldfish-critic, 27 Dec 2026, 12 findings (2 serious, 5 must, 4 should, 1 small): all 12 are in the plan now, see review.md
- Preview: no: no screen and no words change
- No new design: no screen changes
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
