# Proposal: save a workout as a routine at Finish (F438 part B)

## Owner summary

**What you asked (17 Dec 2026, this chat).** A new member's first routine should come from their first workout.
You liked option C's question at Finish, with clearer buttons: "save as routine and finish, or just finish this
session". The routine is saved in a folder by itself. Coming back, the body parts are first and routines are
"secondary": "we can probably just nudge the user to pick up a routine from the existing routine section".

**My view, in 3 lines.**
1. Right moment. At Finish the member has just done the exercises, so "keep these for next time" makes sense to
   them. It costs no extra tap: "Just finish" is one tap, like "Finish workout" today.
2. The name comes from the body parts they trained ("Chest & Arms"), so the routine is easy to recognise later.
3. In the Routines section the saved routine says "You did these exercises on Monday." That links the word
   "routine" to something they did.

**What changes for each role.**
- Member finishing a workout that did not come from a routine, with a new set of exercises, and fewer than 4
  routines of their own: the Finish sheet shows the name box filled with the body parts ("Chest & Arms"), the line "Save these exercises
  as a routine to start them in one tap next time.", and two buttons: "Save as routine and finish" and "Just finish".
- After "Save as routine and finish": the summary shows "Saved as a routine" with the exercises, "Rename" and "Next
  time, find it in "My routines" on the Workout tab." The routine goes into "My routines".
- After "Just finish", for a member with no routines yet: the summary asks "Will you do these exercises again?" with
  the name and "Save as routine" / "Not now" (today's offer, new words).
- Workout tab, Routines section: a routine saved from a workout shows "You did these exercises on Monday." until it
  is started once. A member with no routines who finished a workout sees a card "Monday’s workout" with the
  exercises, "Do it again" and "Save as routine".
- Every other finish (a routine, a plan day, an edit, the same exercises as a routine they have, 4 or more own
  routines): "Finish workout" exactly as today.
- The "Make your first routine" guide card no longer shows (question 1).
- Gym owner, staff, trainer, HQ: no screen changes. Routines stay on the member's phone and backup. A trainer or gym
  mate who sees workout names may now see "Chest & Arms" where they saw "Evening workout".

**Who sees what** (full table in design.md).
| Member at Finish | Sees |
| --- | --- |
| New set of exercises, not from a routine, fewer than 4 own routines | Name box with the body-part name, "Save as routine and finish", "Just finish", "Keep going" |
| From a routine or plan day, an edit, same exercises as a routine, or 4 or more own routines | "Finish workout" and "Keep going", as today |

**Other side.** Gym staff never see routines. A finished workout reaches the gym panel's "last workout" as today.
Where a trainer or gym mates see workout names, a body-part workout shows its new name, for example "Chest & Arms"
(the privacy notice already covers workout names).

**Design board:** https://claude.ai/artifact/Sfi12ftceLsEXnVcdkF6gw (stage 2 "Finish", redrawn after the critic
review).

**Words members read (new or changed):** "Save these exercises as a routine to start them in one tap next time." · "Save as
routine and finish" (short: "Save routine and finish") · "Just finish" · "Saved as a routine" · "Rename" · "Save" · "Next time, find it in "My routines"
on the Workout tab." · "Will you do these exercises again?" · "Not now" · "You did these exercises on Monday." /
"You did these exercises on 3 Nov." · "Monday’s workout" / "Your previous workout" · "Do it again". Kept as today:
"Save as routine", "Couldn't save the routine. Your workout is saved.", "Try again", "Keep going", "Finish workout".

**Time and money.** About 2 days of build and checks for part B. Rs 0.

**Questions (each with my pick). DECIDED 18 Dec 2026: A for both.**
1. The "Make your first routine" card on the Workout tab teaches routines in 4 steps. After this change, every new
   member gets a routine from their first workout, so the card would almost never show. A (my pick): stop showing
   it; its code stays, so it can come back. B: keep it, but show it only after a first workout and only when there is
   no workout to save. A gives a new member one way to start (the body parts), not two.
2. Money: in the free month and on Plus there is no routine limit. If the Finish sheet keeps offering "Save as
   routine and finish", a member can save 8 routines in the free month, then meet the free limit of 4 on day 31
   (nothing is deleted, but they cannot add more). A (my pick): offer the save only while the member has fewer than 4
   routines of their own, for everyone; more routines stay possible from "New routine" and the workout menu. B: offer
   it to Plus and free-month members with any number of routines, and to Basic members below 4.

Decided by me (UX): ask at Finish for every new set of exercises while the member has room (not only the first
workout); "Just finish" costs the same one tap as "Finish workout" today.

## Why

Members who log a workout and leave have nothing that pulls them back to the same exercises. A routine made from
what they just did, named by its body parts, gives them a one-tap start next time and teaches what a routine is.

## What Changes

- Finish sheet: for an eligible workout (rules in specs/routine-from-workout), the name box defaults to the
  body-part name, one explanatory line, and the buttons "Save as routine and finish" and "Just finish".
- Summary: "Saved as a routine" card (exercises, "Rename", where to find it), or after "Just finish" at 0 own
  routines, "Will you do these exercises again?" (today's offer, reworded, with a name box and "Not now").
- Workout tab Routines section: the line "You did these exercises on <day>." on routines saved from a workout,
  until first started; the "<Weekday>’s workout" card for members with no routines and a remembered workout.
- The "Make your first routine" guide card is hidden before the first finished workout and while that card shows
  (question 1).
- 47 test flows that tap "Finish workout" in the sheet also accept "Just finish".

## Capabilities

### New Capabilities
- `routine-from-workout`: the save choice at Finish, the routine's name, and the summary cards.
- `workout-tab-routines`: the Routines section lines and cards that link a saved routine to the workout it came
  from.

### Modified Capabilities
- none (openspec/specs has no spec for these areas yet; baselines are written as "(today)" requirements).

## Impact

apps/mobile only (Android and iPhone share the code): the Finish sheet, the active workout's finish handler, the
summary screen, the Routines section, the first-routine guide card, one meta key in the backup, and the test flows
that finish a workout. Depends on part A (`pick-exercises-by-body-part`) for the body-part of an exercise; ships in
the same release, built after part A.

## Mentor view

- Right problem: yes. A first workout with no next step is where new members drop. Saving it as a routine at the
  moment of success is the cheapest bridge to a second workout.
- Simpler way considered: keep today's "Save as routine" button on the summary only. It exists today but never
  shows (a bug: empty workouts save an empty routine id), so no member has seen it. Fixing it alone still puts the
  choice after the decision moment. Asking in the Finish sheet puts it where the member already taps.
- Not building: no automatic saving without asking (he wants the choice), no folders picker at Finish (always "My
  routines", RP-08), no routine suggestions on top of the tab (his "secondary").
- Risk: 47 flows tap "Finish workout" in the sheet; they get "Finish workout|Just finish" so they keep finishing the
  same way and save nothing new.
- Recommendation: build after part A, one release, behind his named yes.

## Gate
Lane: Full
Chat: ca6a661a-212c-49ee-9eaa-7d38563af978 (build, 18 Dec 2026; plan chat 7b8d92ef-fd93-48f7-90dc-a3f4be129f29)
Source: new work
Critic review: done 17 Dec 2026 (review.md; promises.md in pick-exercises-by-body-part; every fix applied)
Owner yes: "Yes, go with all of the picks you have, that is A" (18 Dec 2026 08:25 IST, plan chat 7b8d92ef-fd93-48f7-90dc-a3f4be129f29)
Owner yes (finish screen, his finds R-1103 #10/#11): "every workout, and yes to the short card ...Show me designs" (19 Dec 2026 about 09:30 IST, relayed by main chat local_3a80703d). Pick A: ONE orange card on every workout (body parts done, "Your first workout" on the first, the kg once, its line, time and sets); the grey kg card goes; the saved card follows board 8. Board: https://claude.ai/artifact/H53MTK8VaJbFKM5rvsyGa6
Preview: yes: it changes the Finish sheet, the summary and the Routines section
Design board: https://claude.ai/artifact/Sfi12ftceLsEXnVcdkF6gw (slug cfdbff49-6285-4d30-ad42-dc6dcb8ec2e0, version 1797565110-3480, page "Final design (plan F438)", redrawn 17 Dec 2026 after the critic review and 18 Dec 2026 for his 3 notes)
