# full-space-second-round (R-1324)

## Owner summary

Six small repairs after a fresh reader looked at R-1322 (the desk says that a gym's space is full). A check-in that waits for space can be taken back. New money goes at once after space is added, not after five minutes. A plan with nothing paid now cannot be sold two times. In a long list the small things no longer stand behind three big ones. A refused receipt keeps its true reason. No new screen. One new line, for Undo on a device that is out of space. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner or staff, space full | "Undo" on a waiting check-in takes it away | as before |
| Owner or staff, space just added | the next payment of that member is saved at once | as before |
| Owner or staff, space not full | no change | no change |
| Member | no change | no change |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| A waiting check-in is taken back | the member | nothing: it never reached the server | not told | - |

## Mentor view

Right, but rare: all six need a gym whose space is full. So they go with the next panel after 26 Dec 2026, not before. Not to build: own words for a "Start demo" gym in three more places. Such a gym is almost never full, and our address is a true way to get help.

## Agreed-behaviour lock

- No money is ever taken two times, and no waiting payment is ever lost.
- The things of one member always go in the order in which they were done.
- After three answers "full" the rest of the list waits: the desk is never held up.

## Root cause

- Stage that missed it: the first plan listed the good way back (Refresh) and not the way of a person who only goes on with the work.
- Type: a waiting thing without its own undo and its own next step.

## Out of scope

- The size of a gym's space.

Nothing that users see is removed.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: fresh review of R-1322, 26 Dec 2026; tracker card R-1324
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Critic review: openspec/changes/full-space-second-round/review.md
No new design: no screen changes
Preview: no: no change in the Android app
