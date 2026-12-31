# member-choices-kept: the app does what the member chose, in each place (R-1143, audit family D-32)

## Mentor view

- The problem is real, and one part is bigger than the audit said. The audit wrote "members who set kg each". In fact 114 of our 402 library exercises count two dumbbells or two sides from the start. So the page that gym mates see has a too low kg number for almost every member who trains with dumbbells.
- The other faults are smaller. We build the ones that a member can meet in a normal week, and we write the rare ones down for later.
- What we do not build: the big "reader of all choices" that the audit proposed. Each repair uses the function that the app has today for the same number or the same choice.
- The kg number waits. The leaderboard's kg must use the same rule first (R-856, question 5 to the owner). So part C is a group of its own, and parts A and B do not wait for it.
- Trainers see more "New best" lines. We tell the gyms on the day of the app release.
- Cost: no money, no server or database change, no new screen.
- My recommendation: build part A first, then part B. Part C follows after the answer about the leaderboard.

## Owner summary

**Your words (23 Dec 2026):** your yes to "every fix for the audit list".

**My view:** good to build. Parts A and B can start now. Part C, the kg number, waits for your answer about the leaderboard's kg (question 5 on your list, R-856).

Part A, many members each week:

| # | Today | After |
|---|---|---|
| 1 | A member follows a ready 3-day plan and has no own weekly goal. The home-screen widget says "1 of 3", the Workout tab says nothing | Both say it: "This week: 1 of 3 workouts". When a plan does not say how many days a week, the Workout tab shows no goal, as today. Settings then says "From your plan: 3 a week", not "Off" |
| 2 | The AI coach knows the workouts of the week, but not the goal | The coach knows the goal and the days done, the same two numbers as on the Workout tab |
| 3 | A member taps "Start records fresh". The phone shows new records, the trainer's "New best" line does not | The trainer sees the same "Heaviest weight" records as the phone. A new member's bests show sooner, from the second workout with an exercise |

Part B, fewer members:

| # | Today | After |
|---|---|---|
| 4 | "Not now" or "I skip this on purpose" about a muscle on the Workout tab does not stop the same advice on Charts, and the other way round | One answer stops both, and "Bring back" in Settings brings back both |
| 5 | A muscle tip, a swap or Quick workout can offer an exercise that the member hid. A tip can also offer one that does not fit the equipment or the sore areas of the member's plan | They offer one that fits |
| 6 | The member chose 5 kg steps for machines. The plus and minus buttons, the warm-up sets and the watch still use 2.5 kg | They all use 5 kg, and the buttons say "+ 5" |

Part C, waits for your answer about the leaderboard:

| # | Today | After |
|---|---|---|
| 7 | A member does 3 sets of 10 with two 10 kg dumbbells. The member's phone says 600 kg. A gym mate sees 300 kg | The gym mate sees 600 kg. Body weight is still never in this number |

Trainers do not see this kg on a screen today. The phone sends it, so part C repairs it for them too, for the day when a screen shows it.

| Who | Sees | Can do |
|---|---|---|
| Member | the goal of the plan on the Workout tab; advice stops when the member says so; buttons that say the right step | the same buttons as now |
| Trainer, owner, staff | more true "New best" lines | as now |
| Gym mate | after part C: a higher kg on that member's workouts | as now |
| HQ | no change | as now |

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| The member gets the new app | trainer, gym | "New best" in My members | one line in the admin app's What's new, on the day of the app release | with the first send: after a workout, or when the app opens |
| The member taps "Not now" | nobody | none | none | at once on this phone |

**One question for you.** In Settings there is a switch "Muscle tips". It stops the tips on the Workout tab. The Charts page has a card, "Balance check", that gives nearly the same advice ("Calves: 1 set a week"), and today the switch does not touch it.
- A (my pick): the switch also hides the Balance check, and the text under the switch says so. A member who turned the tips off gets no more advice about muscles. Members who have the switch off today stop seeing this card.
- B: the switch stays only for the Workout tab. Nothing disappears, but the advice on Charts goes on.
- Without your answer we build all the rest. Only task 2.3 waits for it.
- Answer: A, the owner's own yes: "And then I'm okay with the third one, whatever that is." (27 Dec 2026, 08:53:06, chat d9120985-f3e5-4682-b7d8-0f0617e270ad; the third one = question 31, this switch, with A as the pick.) He is told again in the list of changed functions.

## What changes

Member app, Android and iPhone. The Android watch gets the right step from the phone; the watch app itself does not change. Goes away for users: only the card of the question above, and only for a member who turned the switch off. No control is removed. No change: the admin app's code (one line of news), HQ, servers, database.

Out of scope, "later" (rare, each checked in today's code, all still there):
- "Save my measurements" leaves out the readings that the gym took.
- "Ask an AI" does not say the goal, the sore areas and the exercises to leave out.
- A shared routine has the old rep range when the member chose another one in Settings.
- The first reminder days do not use the weekly goal.
- What's new says "kilos" to a member who uses pounds.
- "It opens on your watch too" shows also when the member turned this off.
- The sharing page opens only after the gym's leaderboard answered. Today this happens only offline; it must be repaired before gyms get plans without the challenge.
- The plan builder, and the swap inside it, can offer a hidden exercise. The builder has its own list "Choose exercises to leave out", so a member can leave it out there.
- When a plan does not say how many days a week, the widget counts one day for each routine, as today, and the Workout tab shows no goal. To take the widget's number away is the owner's choice.
- After "Start records fresh" the strength score in the admin app still counts the older, heavier sets, so its tag can say "Dropping" beside a new best. The news line says so. A real repair needs a new field in what the phone sends.
- The plus and minus buttons do not use the plates that the gym has.

For the Admin lane (no task here): the help article "See a member's workout progress on their page" (deploy/panel/helpArticles.js:440) says that the card shows kg lifted each week; the card shows workouts per week and a strength score.

## Root cause

- Found by our audit of 26 Nov 2026. No member report.
- Cause: a new feature reads the raw data and not the function that knows the member's choice. Stage that missed it: the impact map. It asked "who uses this file?", but not "which choices of the member change this number or this advice?". Type: CHOICE-NOT-READ.
- Repair of the stage: one line for the impact map rule: "for each number, list or advice: which settings and choices change it, and does this place read them?". It waits for the owner's yes in the weekly review.
- Proof: with this question the plans of the trainer view, the gym mates and the muscle tips have no answer for "counting", "records start" and "hidden", so the stage flags all three.
- The critic's review found the same gap in this plan: the button's text, the watch and Quick workout read the same choices and were not on the map. They are on it now.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | The kg for the trainer and the gym mates is counted without body weight | R-858, `barSetKg` | still works: a pull-up workout shares no body weight |
| L1b | Part C comes only together with, or after, the leaderboard's kg by the same rule | R-856, question 5 to the owner | task 3.1 |
| L2 | Only workouts since the member joined this gym are shared | R-551 | still works: only workouts since joining |
| L3 | Swap advice only in the Up next tip; Charts keeps its numbers and "Not now" | R-483 | still works: Charts shows the Balance check without a swap |
| L4 | "Not now" on a tip is 4 weeks, the second time for good | R-58 | still works: Settings brings back a second Not now |
| L5 | The member's own weekly goal wins over the plan | audit phase 9 | the own goal wins |
| L6 | A plan from the trainer or a ready program gets no tip | R-482 | still works: Up next shows no tip in a trainer's plan |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (the audit family D-32)
- Critic review: done 24 Dec 2026 by a fresh goldfish-critic: 12 findings, all answered in review.md
- Preview: no: no new screen and no new layout; one line that exists shows for more members, and one sentence is added in Settings
- No new design: no new screen, card or page; every control keeps its place and look
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
