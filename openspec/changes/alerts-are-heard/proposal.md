# alerts-are-heard: Alerts are heard: the app says which alert the phone blocks, and Undo stays long enough (R-1290)

**Split from R-1136 on 25 Dec 2026, about 20:32 IST.** Why: R-1136 was one plan, but only a part of it is built and on main. The part that is not built now has its own card, so R-1136 says only what members really get. Nothing in this plan is proven, and nothing here is in the app.

## Owner summary

After this change, Settings tells a member when the phone blocks an alert and opens the right switch. A gym message rings on phones that take the sound away. "Undo" stays long enough to tap.

**When:** a later group, after the 2 January release is filled; the main manager picks the place.

**Questions for you:** none.

## Mentor view

Right to build: yes. A member who misses the end of a rest or a gym message cannot know why. The first part (the app shows what the gym changed) is on main and does not need this one.

## What changes

Part 2 of the old plan: see tasks.md.

Goes away for users: nothing.

## Moved scenarios

- all notifications off
- an OPPO phone took the sound
- the member chose no sound
- "None" on an OPPO, OnePlus or realme phone
- the app's own switch stops the sound
- a gym message in the same moment as the end of a rest
- the phone is on silent, on vibrate, or in Do Not Disturb
- one kind is off
- only the workout reminders are off
- back from the phone's settings
- the phone took the sound of the workout reminder
- a kind with buzz only
- the member's own switch is off
- no new question
- Settings on a phone that blocks notifications
- only the rest alert is off
- iPhone lines do not change
- a record on a silent Android phone
- a record with the ringer on
- the end of a plank on a silent phone
- the end of a plank with the ringer on
- a set removed in a workout
- the time is over
- two sets removed one after the other
- a screen reader is on
- still works: "Rest is over" rings once
- still works: a gym message during a rest
- still works: all notifications off on the Reminders page
- still works: the rest bell and the sound choice
- still works: every other Undo bar
- still works: the other lines of Settings
- still works: the ask for alerts on time

## Root cause

The faults and their causes are in openspec/changes/alerts-and-changes-in-time/proposal.md, "Root cause". The split changes no fault and no word of a scenario.

## Gate

- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Critic review: not done for this folder yet (task 0.1)
