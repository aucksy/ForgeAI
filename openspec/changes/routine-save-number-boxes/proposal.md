# routine-save-number-boxes: a new routine has a Save button, and number boxes show what is saved (F420, F472, audit C-50)

## Owner summary

**Your words (F420, your test, 17 Dec 2026):** "When you make a new routine, the main button saves it to your routines. You can still start it after it is saved."

**My view:** do it now. Three small faults on the screens that a member uses each day. The code for the first one is ready since 21 Dec.

| # | Today | After |
|---|---|---|
| 1 F420 | A new routine shows only "Start routine". People think it is lost | "Save routine" is the main button. "Start routine" is under it |
| 2 F472 | iPhone: a typed number sits at the top of the KG and REPS boxes and of the treadmill boxes | It sits in the middle |
| 3 C-50 | A treadmill box shows 45 but saves nothing | The box does not take a number above its top (speed and incline 40, level 100) |
| 4 C-50 | Body fat of 150 % is saved | The app asks for a number from 1 to 75 |

| Who | Sees | Can do |
|---|---|---|
| Member with a new routine | "Save routine", then "Start routine" | save, or start at once |
| Member with an old routine | no change | start |
| iPhone member in a workout | the number in the middle | as now |

**Questions for you:** none.

## Mentor view

- Right problem: yes for 1 (you met it). 2 is looks only. 3 and 4 make a box tell the truth.
- Simpler way for 2: we keep the same box and move the text. We do not change the kind of box, so typing, the select-all tap and the page scroll stay as they are.
- Not built: a limit on other body measures. A member knows their own body.

## What changes

Member app, Android and iPhone: the routine editor, the set boxes (iPhone look), the treadmill boxes, the body fat box.

Goes away for users: nothing.

Out of scope: F465 words (join-one-journey), F471 (join-one-journey, group C), the note line that repeats a workout's name (B-43).

## Root cause

F420, his test 17 Dec 2026. Stage: user states and action polish of the RP-15 plan. Why: no rule; an auto-save has no control, so nobody asked "how does she know that it is kept?". Type INVISIBLE-SAVE, row of 21 Dec 2026 in the gap register, fixed there. This change also closes a hole that the first patch had: a failed note was forgotten when a later save worked.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | "When you make a new routine, the main button saves it to your routines. You can still start it after it is saved. Checked on Android and iPhone." | tracker F420 | New routine shows Save routine first |
| L2 | "On iPhone, the number a member types sits in the middle of the KG and REPS boxes, the same as the grey suggested number. Android does not change." | tracker F472 | iPhone number in the middle |
| L3 | "Words, colours, spacing, or one more button in a style we already have are not major. You decide those." | his message, 23 Dec 2026 | no preview round |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: his test (F420), my find (F472, C-50)
- Critic review: done 23 Dec 2026 by a fresh goldfish-critic: 7 findings, all answered in review.md
- Preview: no: one more button in a style we have, spacing; his words of 23 Dec 2026 leave these to me
- No new design: one button in the present block, text position
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
