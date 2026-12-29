# F350: Previous shows your newest number when the routine's own is old

## Owner summary

**What you reported, three times (8 Dec, 21 Dec and again now):** you added Machine Lat Pulldown during a workout. It said "Previous: 17 Dec 2024", 105 kg for 11, 9 and 7 reps. You did it on 17 December 2026, and not with 105 kg.

**Why it happens:** in Settings, "Previous numbers" can be "Any workout" or "Same routine". With "Same routine", the app looks for the exercise in the same routine first. It found your Hevy workout of December 2024, because that workout has the routine's name. It never asked how old that workout is.

**What changes with "Same routine"**

| You do | Before | After |
|---|---|---|
| An exercise you have not done in this routine for 8 weeks (your report) | The routine's old workout, also when it is 2 years old | Your newest workout from anywhere. The line under the name says which one |
| An exercise you did in this routine in the last 8 weeks, also one you add during the workout | This routine's own number | The same |
| A machine you did in this routine long ago | The old weight in the box | The Target from your newest workout, in the box, the notification and the watch |
| A machine you never did in this routine | Your newest number shows, the weight box asks you | The same, because machines differ between gyms |

**What changes for everybody:** nothing. With "Any workout" the numbers and the notes stay as they are. With "Same routine" a note changes in one case only: when Previous leaves the routine's old workout, the note comes from the workout that Previous names, so a note of 2024 does not stand beside last week's numbers. No other note goes away.

**What "Same routine" still does:** it keeps heavy and light days apart. When you did the exercise in this routine 5 weeks ago with 70 kg and last week elsewhere with 80 kg, it shows 70 kg. If you always want the newest number, choose "Any workout".

**My view:** build it. A number from 2024 is worse than no number: you load 105 kg by mistake, or you stop trusting the line. The 8-week rule was built in December and switched off on 10 December, when you moved this to the backlog. This plan turns it on and closes three holes in it: the note, an empty weight box, and a workout that is open while the app is updated.

**Saturday batch: my pick is no, first in the batch after it.** It is small (5 app files), but it touches the workout itself, so it needs its own review, three phone parts and one full workout. The Saturday batch is ready and changes the same workout file. If that batch gets another round for another reason, this can go in.

**If you do not want to wait:** Settings, "Previous numbers", "Any workout" shows your newest number today, with no update.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member with "Any workout" (the default) | The same numbers and notes | As today |
| Member with "Same routine" | The routine's own number for 8 weeks, then the newest one | As today |
| Trainer, gym owner, staff, HQ | No change | As today |

### Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The member adds an exercise during a workout | The member's own watch and notification card | The same Previous and Target as the phone | Through the phone | At once |
| The member finishes the workout | The trainer who gets shared workouts | The sets that were done, as today | The next share, as today | As today |

## Root cause

**What was missed.** R-727 (30 Nov 2026) added "when this routine has no workout with the exercise, use the newest one anywhere". Its example table has the states "never done", "done only elsewhere" and "done here 20 days ago". It has no state "done here, but long ago". So an old workout counted as good as a new one.

**Stage that missed it:** user states of the plan. **Type:** PLAN-STATE-MISSING. **Why:** no rule asked for the age of a stored number when two sources can give it.

**Why he saw it again on 21 December.** The repair of 9 December (R-951) was built and tested with the pure rule. On 10 December it was switched off at his word ("the only thing that I want to go to backlog is the previous numbers issue"). It stayed off.

**Proof on the real database code (24 December 2026, 21:40 IST):** his case was rebuilt through the real import and the real "Add exercise". The newest workout is 4 days old, the old one has the same day and month in 2024.

| Run of `test/db/f350PreviousReal.test.ts` (27 cases in the first version, 30 since the note was narrowed) | Result |
|---|---|
| The app of today | 14 green, 13 red: the 8 cases of the fault, the 4 cases of the note, the reopened workout with no ticked set |
| The app of today, added in "Pull 2" | got "2024-12-20: 105x11, 105x9, 105x7", want "2026-12-20: 80x10, 80x10, 80x9" |
| The switched-off rule turned on in memory, nothing else | 20 green, 7 red: the weight box of a machine is empty (1), the note (4), the reopened workout (2) |
| The code of this plan (`code.patch`), read in place of the app's files | 27 green |
| The 30 cases on the app of today (22:03 IST) | 18 green, 12 red: the 8 cases of the fault, 3 cases of the note, the reopened workout. The 4 cases "no note goes away outside this fault" are green |
| The 30 cases on the built code (22:06 IST) | 30 green |

So the switched-off rule alone repairs his line, but not the weight box, the note and the reopened workout. An earlier version of the test said the weight box was right: it compared a field that does not exist. These runs are from the small runner on the laptop, not from vitest; no type check has run. The CI run comes with the build.

**What is not proven:** that his phone has "Same routine" on, and what his workout of 17 December 2026 is saved as. His own data was not read. His two reports still point to this cause alone: the card showed 26 Dec 2024 on 8 December and 17 Dec 2024 on 21 December. With "Any workout" the day can only go forward, never back.

**The stage is repaired like this:** a plan where a number can come from two places must have the states "none", "fresh", "old" and "old here, newer there". On the plan of R-727 this question finds the hole: none of its 15 rows is older than 20 days.

## Mentor view

**Right problem?** Yes. Between two sets a member asks one thing: "what do I load now?" A number of 2024 does not answer that, and on a machine it is dangerous.

**One rule, also for an exercise you add.** The plan had a second rule: an added exercise always shows the newest number. It is out, for two reasons. The wanted result in row F350 says "if this routine's own record is old (for example over 8 weeks)". And your rule of 5 December (R-698) keeps this routine's own 60 kg of 6 days ago for an added exercise. "Same routine" asks for this routine's number, and it gets it while that number is fresh.

**Is 8 weeks right?** Yes. A routine that is in use gives a number every 1 or 2 weeks. After 8 weeks it is an old number, not a plan.

**A machine, two ways.** A machine you never did in this routine asks for the weight, as today: it can be another machine in another gym. A machine you did here long ago takes the Target of your newest workout, because you know it here, and the line under Previous says where the numbers come from.

**The one other way:** remove "Same routine", so the newest number always shows. It takes away heavy and light days, and removing it needs your yes. I do not recommend it.

**What I would not build:** a new setting, or a question on the card.

## What the switched-off rule (R-951) repairs, and what it misses

| Case | R-951 as built | This plan |
|---|---|---|
| Own workout of 2024, newer one elsewhere (his report), also for two exercises at once, a swap, an exercise of the routine, an old workout that is edited | Repaired | Repaired |
| The weight box, the notification and the watch for a machine | Empty: "add the weight in the app" | The Target's weight |
| The note, when PREVIOUS left the routine's old workout | Still of the old workout | From the workout that PREVIOUS names |
| A workout that is open while the app is updated | PREVIOUS of 2024 beside a Target of last week | One workout for each card |

## What changes

1. The 8-week rule of R-951 goes on; its switch is deleted.
2. The Target's own weight fills the box of a machine that fell back to a newer workout.
3. When PREVIOUS left the routine's old workout, the note comes from the workout that PREVIOUS names. Every other note is found as today.
4. A workout that is opened again: a card with no ticked set reads PREVIOUS again, a card with a ticked set keeps its numbers and its Target.
5. The line under "Same routine" and one sentence of a help page say the rule.

## Words that change

| Where | Before | After |
|---|---|---|
| Settings, "Previous numbers", under "Same routine" | "Previous, Target and notes come from the previous time you did the exercise in this routine. The first time in a routine, Previous and Target come from your newest other workout with this exercise. Applies from your next workout." | "Previous, Target and notes come from the previous time you did the exercise in this routine. The first time in a routine, Previous and Target come from your newest other workout with this exercise. If you have not done it in this routine for 8 weeks but did it in another workout since then, Previous, Target and notes come from that workout. Applies from your next workout." |
| Help page "Next weight and previous numbers", one sentence | `With "Same routine", an exercise new to a routine gets its target from your other workouts.` | `With "Same routine", an exercise that is new to a routine gets its numbers from your newest other workout with it. The same happens when you have not done it in this routine for 8 weeks but did it in another workout since then.` |

## Agreed-behaviour lock

- His report, 21 Dec 2026: "I did this exercise on Dec 17, and I know I did not do 105KG. Can you check my database.. put this for fix for next release. This should not block current release. Fyi...I added this exercise during active workout session. This was reported already".
- Row F350, the wanted result: "if this routine's own record is old (for example over 8 weeks), PREVIOUS, the next-set numbers and the target use your latest time anywhere, and the line says where they came from."
- An exercise that is added to a routine's workout reads this routine's own workouts under "Same routine" (R-698 H2, 5 Dec 2026). It stays, for 8 weeks.
- "Same routine" stays the choice for separate heavy and light days (R-138, 27 Oct 2026).
- "Any workout" is the default, and "Same folder" is retired (R-61, 22 Oct 2026).
- The first time in a routine, Previous comes from the latest other workout, and a machine's weight is not filled in (R-727, R-660). It stays.
- Body-weight moves read every workout while their switch is on (R-136, 26 Oct 2026). It stays.
- An easy week is never the number to beat. It stays.
- Every note that a member sees today stays, also one of an easy week or of a workout with only warm-ups. The one exception is this fault (narrowed 24 Dec 2026; taking away more needs the owner's own yes).
- A second card of the same exercise reads the last workout that had it twice (LW-05). It stays.
- The words "Previous", "Next", "This workout"; never "Last" or "Today".

## Not in this change

| Left out | Why |
|---|---|
| An exercise that he logs under two names | Two exercises are two histories. If his workout of 17 Dec 2026 stands on another name, this plan shows the newest one of THIS name |
| An age limit for the second card of an exercise in one workout | On purpose today, and not in his report |
| Whole-routine totals ("vs previous" of a routine) | They compare a routine with itself |
| A look in his own workouts on the live server | He said yes on 21 Dec. It needs a browser, so the main chat does it; the repair does not wait for it |

**Nothing is removed.** The two choices of the setting stay.

## Roles and surfaces

Member app on Android and iPhone, the same shared code. The watch and the notification card follow the phone. One sentence of one help page changes. Panel, HQ and website: no change.

## Gate

- Lane: Full (workout logging)
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his report
- Critic review: review.md, goldfish-critic, 24 Dec 2026, 21:30 IST: 4 A, 5 B, 4 C; every answer is worked in (24 Dec 2026, 21:50 IST)
- Preview: no: the same screen and layout; only which workout the numbers come from, and one line in Settings
- No new design: no new screen, card or button; the same card shows other numbers
- Card: F350
- Owner yes: "If most of the data issues and privacy issues and security issues, the serious ones are done, let's pick up the issues that I have shared from the backlog. Let's prioritize some of them too." (24 Dec 2026, about 20:10 IST, main chat; F350 is row 1 of the order)
