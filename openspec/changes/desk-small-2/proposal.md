# Small repairs at the desk, part 2 (change id: desk-small-2, card R-1207)

PRIVATE until the build. Lane: Full (payments, free days and imported plans are in it). Read in the code at commit 2a40259d4 on 25 Dec 2026. No test, no build and no live page was used. Design: design.md (lines 3, 12), design-a.md (2, 4, 5, 6, 7, 35), design-b.md (the rest, with line 38). Tasks and specs in the same three parts.

## Mentor view

- **Right problem: yes, but small.** Each item is a place where the admin panel says something untrue, loses typed words, or leaves a person with no next step. None is urgent.
- **Most worth it:** typed details that get lost (1), the payment button that is then refused (2), and days that can be given twice (12), and a QR with a wrong sum (15).
- **Not in it, on purpose:** "News read on Today" on two devices needs a change of the live database. The warning at a number change was already repaired. The line about app members does not go on one member's body measurements: it would look as if others see them.
- **Risk:** many small words in many places. In part B eight old test files must change with the words; the tasks name each one.
- **My recommendation:** build all as one change, one panel deploy.

## Owner summary

**What goes wrong today, and what changes.**

| No | Today | After |
| --- | --- | --- |
| 1 | You add somebody who was on your list before and tap "Bring them back". All that you typed is lost | It stays, and it is saved |
| 2 | The AI Assistant offers one payment for two plans, and then refuses it | One button for each plan |
| 3 | An old member comes in an Excel file with a new plan, but is not on the Members list | He is back on the list |
| 4 | The WhatsApp welcome names the last day of the wrong plan | The right day |
| 5 | The UPI note shows a guessed receipt number | The member's name and the plan |
| 6 | After a reload, alerts make no sound, and nobody knows | The sound works from the first tap; until then the panel says so |
| 7 | A receipt can go to WhatsApp before its number is sure | It waits, and says why |
| 8 | A landline is refused as an emergency number, or saved as a wrong mobile number | It is saved as typed |
| 9 | "Message MettleUp on WhatsApp", with no number | An e-mail link and a button to Help and feedback |
| 10 | "Fully paid" is said for a member with an unpaid cancelled plan | "Owes nothing now" |
| 11 | Profit has GST in it and does not say so. "Money collected" is only fees | Both are said. No sum changes |
| 12 | You gave a member free days yourself for a friend. The button still offers them again | It asks first: "Was that the thank-you?" Two desks at the same time can no longer give the days twice |
| 13 | Small words: branding of one branch, removing a receipt, help on joining, part payments and message limits, app members on the diet and workout pages | Said in one line each |
| 14 | The AI Assistant's profit leaves out the shop, so it says less than the Expenses page | The same number on both |
| 15 | A discount above the plan price shows a wrong total and a wrong QR | It says at once that the discount is too high, and shows no QR |

**One thing goes away: the ready message "Couple and family"** under Messages & offers. It promises a discount that the Sell form cannot give by itself. On 3 Dec 2026 you were asked about it (R-859, question 5), and the note of that day says: hide it. Your words were: "for the family discount though let's put that in the backlog to be built later". It was never hidden. A message that you already planned still goes out. It comes back with the family discount (F314).

**Cost:** Rs 0. No app release and no database change. One update of the admin panel, only on your yes.
**You will notice:** in the Excel file of Your growth, one column has a new name: "Fees collected (INR)".
**Question for you:** none, if you agree that "Couple and family" goes.

## Who sees what

| Who | Sees |
| --- | --- |
| Owner | All of it (2, 12 and 14 are his only) |
| Front desk | 1, 3 to 8, 10, 15, and the links of 9 on Trainers and Entry machines |
| Trainer | As the front desk, and the line about app members on the plan pages |
| Member | The right day in the welcome (4), a clear UPI note (5). Nothing new in the app |
| Demo gym | 1, 8, 10 to 12, 15 |
| HQ | Messages from Help and feedback, as today |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner writes from "Open Help and feedback" | HQ | HQ's list, as today | At once |
| The owner says "Yes, it is done" (12) | The other desk | The enquiry says so | At the next refresh, as today |
| A refused receipt is removed | The member | The owner tells them; the question says so | By hand |

## Impact list

Add and Edit member; Enquiries and "Joined online"; Excel import; AI Assistant; Collect payment, Sell, Money, member page, Receipt; Today's alerts and Monday summary; Expenses, Your growth, "Money owed"; Branding, Branches, Settings; Diet and Workout plans; Messages & offers; Pay MettleUp, Trainers, Entry machines; the bar for things that are not saved; help pages and AI help answers. The tables with a "still works" line for each stand in design.md, design-a.md and design-b.md. Not touched: the phone app, the watch, HQ, the server, the database.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| A news line on Today has an X and Undo | F588, 23 Dec 2026 | Line 8 is left out, because it would break this |
| Money of a cancelled plan is not chased | logic/membership.ts `isChased` | No sum changes |
| Only the owner gives free days | F147 | The question is his only |
| Hide "Couple and family" until the discount exists | R-859 Q5, 3 Dec 2026; F314 | D36 |

## Gate

- Lane: Full (payments, free days and imported plans are in it)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes for audit fixes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
- Owner yes for hiding the ready message "Couple and family": docs/changes/R-859.json, 3 Dec 2026 14:16Z, question 5 = A (hide), his words "for the family discount though let's put that in the backlog to be built later"; said to him again by name in the list for the morning of 25 Dec 2026
- Critic review: 25 Dec 2026, two fresh critics (lines 2 to 7, 12, 35: review-a.md; the rest: review-b.md), NOT READY at first; each point is answered in the two files and worked into the plan Line 38 was added after it and has no critic yet; the mark of line 18 needs a second look.
- Preview: no: it changes the admin panel, not the Android app
- No new design: words, one line or one question in places that exist, and two buttons in place of one on an answer card; real cloud pictures of each changed screen are in the tasks
- Needs his own yes later: the panel deploy
