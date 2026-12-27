# Today: a job that is done leaves the page

## Owner summary

He asked (row F592, 23 Dec 2026): "you can have an agent analyze all these journeys that ends with a required action by the admin user, and then we can prioritize basis which ones are most likely."
An agent read all 39 things that ask the desk to do something. These 4 gaps meet a gym each week. All other gaps stay on the list.

| No | Today | After |
| --- | --- | --- |
| 1 | "Joined online": a person who asked to join and never came stays on Today. The row has only "Make member" | The row also has "Call later" and "Decline". After "Call later" the row is away until the day you picked |
| 2 | The day to call a person back comes, and only a tile further down on Today tells you | One line under "Needs you": "2 people to call today". A tap opens Enquiries |
| 3 | "5 plans end in the next 7 days. Remind them." still says 5 after you wrote to all 5 | It says who is left: "2 more members to remind before their plan ends". Nobody left: the line goes away. Birthdays work the same way |
| 4 | "Talk to these members" starts with people you wrote to yesterday | People you wrote to in the last 3 days go to the end. The same in "Losing the habit" |

**Cost:** Rs 0. No app release and no database step. One update of the admin panel, only with your yes.

**No question for you.** Way A (all 4) is decided.

## Mentor view

- Right problem: a list that never gets shorter teaches the owner to stop reading it. Each gym meets this each week.
- Simple way: no new page and no new setting. We use the note "opened WhatsApp" that the panel keeps already.
- We know only that WhatsApp was opened, not that the message was sent. So after 3 days a person counts again.
- Not built: a sound or a phone alert for a call-back day. It needs a database step, and one line is enough to start.

My view: build all 4 together.

## Who sees what

| Who | Sees |
| --- | --- |
| Owner | All 4 |
| Front desk | 1, 2 and 4. "Messages to send" is only for the owner, as today |
| Trainer | 2 only if the role may open Enquiries (it may not today); 4 as today |
| Demo gym | 2, when it has an enquiry to call. The demo keeps no WhatsApp notes, so 3 and 4 stay as they are |
| Member, person who asked to join | Nothing new. "Decline" offers the same kind WhatsApp message as in Enquiries |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| "Call later" on a join request | The other desks of the gym | The row leaves their Today page too, and the person stands in Enquiries under "Later" | At their next look, about 15 seconds |
| The day comes | The desk | The row is back on Today, and "1 online join request to review" stands under "Needs you" | When the page sees the new day, within 1 minute |
| The person sends the request again before that day | The desk | The server sets the day to today (it does this now), so the row is back at once, with the usual alert | About 15 seconds |
| Money comes in for a request with a later day | The desk | The row is on Today with "Approve"; a payment that a company confirmed also rings, as today ("paid online"). "Needs you" does not count it: the picked day stays | At the next look at the payments, within 2 minutes |
| "Decline" | The person | The desk may send the kind WhatsApp message, as today | When the desk taps it |
| The owner opens WhatsApp for a member | The other devices of the gym | Their count goes down at the next reading of the notes | Up to 5 minutes |

## Out of scope

The other 10 gaps of F592. "Money to collect" keeps its order (the largest sum first). "Last week at your gym" stays as it is.

## What goes away

Two things leave Today when the work is done: the row of a join request with a later day, and the reminder line when nobody is left. The person stays in Enquiries, and the members stay in Messages & offers. Decided with way A.

## Root cause

- What people see: rows that nobody can finish. Stage that should have caught it: user states of the plan of each card ("how does this row end?"). Why it missed: no plan had to say how a row ends. Repair of the stage: the question "how does each row or line end, and who can end it?" is a line for the plan rules; a rule needs his yes, so it goes to the list of rule lines, not into this change.

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: new work
- Row: F592
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c). Way A for these 4 was decided by the main manager on 25 Dec 2026, 18:40 IST, under his words of that day that normal scope questions are not put to him.
- Critic review: goldfish-critic, 25 Dec 2026: 12 points, 10 repaired, 1 not taken (point 7), 1 written as a limit (point 10); see review.md
- Preview: no: it changes only the admin panel
- No new design: two existing buttons on an existing row, one more line in an existing card, other words in an existing line
