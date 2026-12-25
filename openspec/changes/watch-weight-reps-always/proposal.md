# The watch always opens a set at its weight and reps

## Owner summary

**What you asked (23 Dec 2026, 22:39, row F585; first time 3 Dec 2026, row F309, card R-873):** the watch stopped to give you weight and reps. It showed the numbers of the next set and an arrow, and only the arrow opened the weight and reps.

**What we found:** the raised weight is not the cause. After the final set of an exercise the watch shows a screen "Next exercise": the name, "Previous", "Next" with the numbers, and an arrow. It shows for each new exercise, with a raised weight or not. A new exercise is also the place where you see a raised weight, so the two things look like one. There is a second fault: when you log the sets of the new exercise on the phone, this screen comes back after each rest until you tap its arrow.

| Moment | Before | After |
|---|---|---|
| The rest after the final set of Bench Press is over | "Next exercise", Incline Press, Next 25 kg × 8, an arrow. No weight and no reps to change | Incline Press, "New exercise · Set 1 of 3", the boxes 25 kg and 8, and Done |
| You log set 1 and set 2 of Incline Press on the phone | After each rest "Next exercise" with the arrow again | The boxes of the next set |
| The weight of the next exercise is raised | The same as above | The box holds the raised weight, and the crown changes it as always |

**My view:** drop the screen. All that it says stands on the rest screen (the name and the numbers of the next set) and on the set screen (name, "Set 1 of 3", Previous, both numbers).

**One thing more, found by the critic:** the screen "Not saved" also hides the boxes, and it stayed when you logged that set on the phone. Now it goes by itself then.

**Cost:** 7 small tasks on the watch, no phone change, no database, no money.

## Mentor view

- **Right problem?** Yes. It costs one tap for each exercise of each workout, with wet hands, and the member cannot change the weight there.
- **How often?** Each workout that is logged on the watch, once for each exercise after the first.
- **His cause (the raised weight):** not right. The rule that shows the screen reads only "the set was the final one" and "the name is another one". No weight is read. A test on the old code proves it with a raised, an equal and a lower weight.
- **Other way:** keep the screen and let it go by itself after 3 seconds. Not picked: he waits 3 seconds more after a rest, and the weight and reps are still not there in that time.
- **What we do not build:** weight and reps on the rest screen. A tap on its bottom line opens the set (F378).
- **Risk:** the first set of a new exercise is one tap nearer. The arrow stood where Done stands, so it took a late second tap. Now Done sleeps until the phone names the next set, and for one second more.

## Root cause

- **What went wrong:** the watch design of 3 Nov 2026 has a screen 6, "Exercise done", with a round arrow. R-368 (5 Nov) took its line "4 sets done" away. What stayed is a screen with no job: it repeats two screens and asks for a tap.
- **First stage that could see it:** the plan of 3 Nov (stage 2). It listed the screens and never asked of each screen "what can he do here that he cannot do on the next one?". The second fault was not seen because every test logs all sets on the watch; none logs a part on the phone.
- **The stage that missed it after his first report:** stage 1. He reported it on 3 Dec with a photo. The row F309 then waited for his pick between two ways "in the next round". No round came, and he met the fault for 20 days more.
- **Why:** wrong judgement. A fault that he reports needs a pick from us, not a question to him.
- **Gap type:** OWNER-REPORT-PARKED-AS-QUESTION (new) and STEP-WITH-NO-JOB (new). Row in the gap register of 23 Dec 2026.
- **What changes in the stage:** his rule of 23 Dec 2026, 17:23 ("Never stop to ask me for a decision. You and the sub-managers decide everything") now covers it: a reported fault gets our pick the same day. For the plan stage, each watch plan (also the Apple Watch plan) gets the table "Each screen has a job" in design.md, with a test that walks through all states.

## Agreed-behaviour lock

| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | The watch shows weight and reps, and Done logs what he sees | Owner's approved watch design, 3 Nov 2026 | W1, W2 |
| L2 | After the final set the rest runs with the name of the next exercise | R-355, R-368 | still works: the rest after the final set |
| L3 | "Rest over" shows for 5 seconds, then the next set | R-674 | still works: "Rest over" |
| L4 | The final set ticked on the phone in the effort question: no set of the next exercise is sent | `watch-and-phone-agree`, D4 | still works: D4. Only the screen after it changes: the set screen, not "Next exercise" |
| L5 | A number that he typed on the phone after Done, and his numbers after "Not saved" | R-689, R-1164 | still works: his numbers |
| L6 | The rest screen of F378 (time and name as picture B, heart rate and steps as picture A) | Owner, 23 Dec 2026, 19:15 IST | Not touched |

## Who and what

- **Roles:** member only. **Surfaces:** the Wear OS watch app only. The phone sends the same item as today.
- **iPhone:** there is no Apple Watch app yet. Its plan (`apple-watch-foundation`, slice 2) gets the same rule: no "exercise done" screen (task 1.6).

## Out of scope

- The rest screen, the effort question, the drop set (F248), the crown.
- Setting weight and reps while the phone is out of reach and no rest runs ("Phone not connected"), as today.

## Removed or hidden

The screen "Next exercise" with its arrow goes away. He asked for it two times: "I don't know why we have that screen in between that requires the user to tap the arrow for it to proceed to the screen where they can actually change the rep numbers." (3 Dec 2026) and the report of 23 Dec 2026 in the Gate. It stands on the morning list of 24 Dec with a picture of the set screen that comes in its place, before anything is released.

## Gate

- Lane: Full
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb (the Watch Apps chat; the app shows it as local_302b035d-4121-4984-8113-2dab74c5261a)
- Source: his test
- Critic review: goldfish-critic, 23 Dec 2026: 2 blockers, 7 fixes, 1 note, all answered in review.md
- Preview: no: the preview build has no watch app
- No new design: the set screen as it is, with the words "New exercise" in its set line
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). This fix is number 55 of the audit list (docs/system-map/FIX-QUEUE.md, card R-873).
- His order for this fix, the same evening: "Okay, there's a watch app issue that I forgot to report, so now it's gotta be fixed in Android watch I mean, and then also the iPhone watch app." (23 Dec 2026, 22:39 IST, same chat)
