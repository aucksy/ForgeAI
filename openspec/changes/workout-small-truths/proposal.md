# workout-small-truths: the note stays whole, and two quick taps do one thing (R-1141, audit families B-43 and B-27)

## Mentor view

- First: a fault that members can meet today. After one "Repeat workout" or "Edit workout" from a workout's menu on Profile, three choices of that menu are dead until the app restarts. The review of this plan found it. It is small to repair and lands alone, before the rest.
- The two audit problems are right, but both are small. A member who writes "Push 1" as the first line of a note does not see it again. A member who taps fast can get two copies of a routine or two share lists.
- Most buttons are safe already: about 70 places have a guard. So no new "busy button" for the whole app, as the audit proposed. Only the 11 places that have no guard get one.
- What we do not build: a test for each button. Six real double taps on phones and three small unit tests are enough.
- Cost: no money, no server or database change, no new screen.
- My recommendation: build it: the Profile menu first, then the note, then the taps.

## Owner summary

**Your words (23 Dec 2026):** your yes to "every fix for the audit list".

**My view:** right fix, small risk, no choice for you.

| # | Today | After |
|---|---|---|
| 0 | On Profile you open a workout's menu and tap "Repeat workout" or "Edit workout". After that, Repeat, Edit and "Save as routine" in this menu do nothing until you close the app fully | They work each time |
| 1 | You name a workout "Push 1" and start its note with "Push 1". That line is not on the workout's page, and not in "Share as text" | Your note shows whole. Workouts from Hevy or Strong still do not repeat the name |
| 2 | Two quick taps on "Recommend MettleUp to my gym", "Invite a friend" or a share button can open the phone's share list twice | One share list |
| 3 | Two quick taps on "Duplicate routine", or on the folder in "Save as routine", can make two routines | One routine |
| 4 | Two quick taps on "Pay" for a renewal can open the payment twice | One time; the button says "Opening…" while it asks, and "Take back my request" waits until the answer is there |
| 5 | Two quick taps on "Import a routine file" can show an error | One file list |

| Who | Sees | Can do |
|---|---|---|
| Member | the whole note; one share list, one copy, one payment | tap again after 1 second |
| Owner, staff, trainer, HQ | no change | as now |

| Action | Who must know | Their screen | How told | How fast |
|---|---|---|---|---|
| The member pays for a renewal | the desk | the payment, one time | as now | as now |
| The member shares a workout as text | the person who gets it | the whole note | the message | at once |

**Questions for you:** none.

## What changes

Member app, Android and iPhone. Goes away for users: nothing. No change: watches, admin app, HQ, servers, database.

Out of scope: the audit family D-32 (its own card, R-1143); the server side of a double renewal payment (the payment server's own lane); the double tap tests that the audit asked for on buttons that have a guard today; the watch pop-up's "Update on watch"; the shop's empty bag texts.

## Root cause

- Found by our audit of 21 Nov 2026, not by the owner. No member report.
- The Profile menu. Found by the review of this plan, 24 Dec 2026; no member report. Stage that missed it: the redesign that moved the workout page's actions to Profile "unchanged". The page goes away after Repeat, a tab does not, and no test used the menu two times. Type: REUSED-WHERE-ITS-REASON-IS-GONE. Task 0.3 is the phone test that was missing.
- B-43. Stage that missed it: the test of the rule. The rule was written for imports, but its function never got the information "is this an import?", and the test held the wrong answer as right. Type: RULE-WIDER-THAN-ITS-REASON.
- B-27. Stage that missed it: the plan of each button. "Action polish" asks for a busy state, and nobody asked "what does a second tap do before the screen changes?". Type: SECOND-TAP-NOT-PLANNED.
- Repair of the stage: one line for the "Action polish" rule: "for each button that saves, shares, pays or opens another app: what does a second tap in the same second do?". It waits for the owner's yes in the weekly review.
- Proof: with this question the plans of "Recommend" (R-263) and "Duplicate" (RP-08) have no answer, so the stage flags both.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | An imported workout does not repeat its name in the note | HI-04, src/tracker/lib/workoutText.ts | still works: an imported note |
| L2 | A copy stays in its folder, but a copy from the followed plan goes to "My routines" | RP-08 | Duplicate makes one copy |
| L3 | Basic keeps up to 4 routines of the member's own | R-721 | still works: the limit of 4 routines |
| L4 | A renewal request is sent first, then paid | R-950 | still works: send and pay |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (the audit families B-43 and B-27)
- Critic review: done 24 Dec 2026, review.md; all 10 points answered there
- Preview: no: behaviour with the same layout and no new words
- No new design: no new screen, card or page; every button keeps its place and look
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
