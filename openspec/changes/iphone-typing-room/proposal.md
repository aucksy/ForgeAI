# iphone-typing-room: on the iPhone the box you type in always shows above the keyboard (R-1156)

## Owner summary

On the iPhone, some pages did not move when the keyboard opened. The clearest case: Gym tab, "Join a different gym", "Type
a gym code". The code box took the cursor and the keyboard lay on top of it, so the member typed without seeing the code.

After this change:
- When the keyboard opens, the page moves up just enough to show the box you type in.
- You can scroll the rest of the page above the keyboard too, for example to a Save or Send button.
- When the keyboard closes, the page goes back to its normal length.
- If a card appears above the box while you type, the page keeps the box in sight.

It works on every page that uses the shared page part, and on 4 more pages with their own scrolling. Android does not change.
No word, colour or button changes.

| Who | Sees |
|---|---|
| Member on an iPhone | the box stays above the keyboard |
| Member on Android | no change |
| Desk, owner, trainer, HQ | no change |

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| A member types on a page | nobody | none | nothing new is sent | as now |
| A member sends a code or a message | the gym, as today | as today | as today | as today |

Questions: none.

## Mentor view

This is the right problem: a member who cannot see the box leaves at the join step. A repair of the join card alone would leave
the same fault on the other pages, so the shared page part gets it once. I use the iPhone's own way in React Native and
not a new keyboard package. Not built: a new look for search pages, whose box stands at the top and is never covered.
My recommendation: build it, and look at the pictures of the code box and the feedback page before a release.

## Root cause

The code box on the Gym tab: iPhone run 51640519688, picture ios-r1131g-8. The shared page part had room for the keyboard
on Android only (KeyboardRoom); each iPhone page had to bring its own, and most did not.
Stage that missed it: the iPhone picture review. It looked at pages, not at a box with the keyboard open. The phone test even
typed the code a second time when the first try failed, and stayed green (same run: the first try worked for the
box in the open and failed for the covered box). Type: PLAN-STATE-MISSING, the state "keyboard open".
Fix for the whole type: a test that lists every page with a box and refuses one with no iPhone keyboard room, and the phone test
types one time only. Proposal for the picture review: each box gets one picture with the keyboard open on the iPhone.
Proof on the old code: the new unit test is red before the repair (tasks.md 2.1).

## Agreed-behaviour lock

- The brief of 25 Dec 2026: the box you type in always shows above the keyboard on the iPhone; Android stays as it is.
- F438 (20 Dec 2026): a card that opens scrolls the page just enough to show it. This stays.
- R-934 (6 Dec 2026): the end of each page is clear of the phone's bottom bar. This stays.

## Out of scope

Pages that already have their own keyboard room, pop-up sheets, and search lists (list in design.md D5). Nothing is removed or hidden.
Roles: member only. Surfaces: the member app on the iPhone.

## Gate

- Lane: Standard
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (iPhone picture, run 51640519688)
- Critic review: the builder's own critic points, 25 Dec 2026, 8 points answered in review.md; the fresh-eyes review of the batch reads the code
- Preview: no: the change is on the iPhone only, and the preview build is Android
- No new design: the same pages with the same layout and words
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
