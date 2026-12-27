# training-session-is-told (R-1267)

## Owner summary

When the desk books or cancels a personal-training session, only the desk knows it. The member hears nothing. After this change the panel shows a small sheet with a ready message for the member, in the message language chosen on this device. One tap opens the desk's own WhatsApp with the words typed. "Done" closes the sheet and sends nothing. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner, front desk or trainer, after "Book" | "Session booked", the booking in one line, the message, its language | change the words, send on WhatsApp, or "Done" |
| The same, after "Cancel booking" before the session starts | "Session cancelled" with its own message | the same |
| The same, on a booking made before | a new button "Message on WhatsApp" next to "Open member" | send the message again |
| The same, when the answer of the first "Book" was lost and the boxes were changed | "Your first try was saved" with the session that is really booked | cancel it and book again |
| The same, when another desk cancelled the session meanwhile | "Session cancelled", never "booked" | send that message |
| The same, when the member has no full mobile number | the short note at the bottom, as today | nothing new |
| Owner, cancels a session that is over | the short note, as today | nothing new |
| Member | a WhatsApp message from the gym's own number, only when the desk sends it | answer the gym |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| Session booked | the member | trainer, day, from and to | WhatsApp, sent by the desk | when the desk taps |
| Session cancelled | the member | the same, and "Message us to pick another time" | WhatsApp, sent by the desk | when the desk taps |
| Either | the trainer | the booking on the Trainers page | as today | as today |

## Mentor view

Right problem: yes. A member who is not told of a cancel comes to the gym for nothing. A pop-up in the member app by itself needs a database change and an app part; this gives most of the gain with no server change. If the sheet is closed without a tap, the member's page still has WhatsApp with free words. Later, if gyms use bookings a lot: the app shows the member's own sessions. Not to build now.

## Agreed-behaviour lock

- The rules of a booking (busy, no classes left, outside hours, 31 days) do not change.
- A booking does not use up a class.
- Nothing is sent by itself.

## Root cause

- Stage that missed it: the "Other side" table did not exist when the trainer pages were built.
- Type: one side acts, the other side is not told.

## Impact map

| Neighbour | Still works |
|---|---|
| Ready messages on a member's page | same green button, no change |
| Language of messages | the one choice that is remembered on this device; this sheet reads and saves the same one |
| Trainer page (one trainer) | the same two sheets, the same message |
| Demo gym | books with the pretend server; the message is shown, as other messages in the demo |

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit row C-10, panel-screens-2-a-03
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Live yes: "YES" (Aakash, Websites chat, 25 Dec 2026, 18:10 IST) to the question "May the next gym panel go live?", with the changes listed in it. Taken as pick A: Saturday 26 Dec 2026, after 22:00, only if the last whole run is green.
Critic review: openspec/changes/training-session-is-told/review.md
Design: existing parts only (the sheet, the language choice, the message box and the green button of "WhatsApp this member"); pictures of the real build r1267-*
Preview: no: no change in the Android app
