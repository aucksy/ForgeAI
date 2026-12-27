# Design: today-rows-end

All paths are under apps/dashboard/src/crm unless they say otherwise.

## Decisions

**D1. The line "to call today" is only a line.** `callsToday(enquiries, today)` in logic/needsYou.ts counts open enquiries whose follow-up day is today or earlier, without
- a request of the "Become a member" page that can be read (`selfJoinOf`): it has its own row and line;
- an open "Ask the desk to add me" (`openDeskAskIds`): it has its own row and line;
- a visitor of the web page chat who left no number (`noNumber`): nobody can call them.
`callLine(n)` gives a `NeedsLine` of the new kind 'call-today', or null at 0. NeedsYouCard adds it as the LAST line. It is never an item of `needsItems`: it is not in the badge, the bell, the tab title or the sound. Why: the menu shows a number on Enquiries already, and an item would ring at midnight.
It shows only when the person may open Enquiries (`canOpen(role, '/enquiries')`). A tap goes to /enquiries, which starts on "Follow up today".
The number may be smaller than the tile "Enquiries to call" on Today, the number in the menu and the chip "Follow up today" of Enquiries: they count all of them, and the kinds above stand in their own lines right above this one.

**D2. Who counts as written to.** `wroteAbout(mark, kind, now)` in logic/messageMarks.ts: the newest note of the member is less than 3 days old AND of the same kind ('ending' or 'birthday'). 'other' never counts: it is also the note of a notice to the whole gym ("Gym closed on Sunday") and of an empty chat.
The server gives only the newest note of each member (0196 desk_message_marks). So a newer note of another kind, for example "fees", counts the member again. That is the safe side.
MessageNudges (ui/screens/Today.tsx) counts all and left. left = 0: no row. left = all: the words of today. Else the new words. Once somebody is written to, a member without a full mobile number does not count: WhatsApp cannot reach them, so the line would never go away. They stay in "Talk to these members". It reads the notes through `markOf` of `useMessageMarks`; TodayScreen opens that reading already, so no new call to the server.
The list "WhatsApp one by one" still goes through everybody and shows the note under the name: that was decided in R-1199 ("skips nobody because of a line").

**D3. The order.** `writtenLast(list, idOf, written)` in logic/messageMarks.ts: the same order, with the people in `written` at the end. `useWrittenOrder()` in shop/messageMarks.ts gives that set: the members with a note of the last 3 days of ANY kind. A row must never move under the finger, so a reading changes the set only when nobody touched the page for 1 minute (a page that just opened is not touched yet). Coming back to the panel within 10 minutes (from WhatsApp) is a touch; after 10 minutes it is a new visit. So a desk computer that stays on Today for days gets the new order too, and no clock of another device is compared. Used for "Talk to these members" and "Losing the habit", before the cut to 6 rows. Not for "Money to collect": there the order is the sum.

**D4. When a join request stands on Today.** `waitsOnToday(row, today, moneyIn)` in logic/selfJoin.ts is true when
- the follow-up day is not later than today, or there is none; or
- money came in: `row.join.paid`, or the desk can approve an online payment (`canApprove(joinPayFor(...))`); or
- a free trial has not ended (the desk must see until when to let the person in).
JoinedOnlineCard keeps `all = waitingOnlineJoins(...)` for reading the payments, and also draws
- every row, when the online payments could not be read (nobody knows who paid); and
- the row that an alert asks for. RequestLander tells Today its id as soon as the request is found (`onShow`), BEFORE it looks for the drawn row. When the desk then picks a later day on that row, the id is forgotten (`sentAway`), so the row goes away.
`waitingOnlineJoins` itself does not change: openRequest.ts, nextRequest.ts and needsYou.ts use it.

**D5. The two buttons.** Under the words of a row that has "Make member" (not under "Approve": its form has Decline), and not while a free trial still runs:
- "Call later" (ghost, needs internet) opens `FollowUpSheet`, exported from ui/screens/Enquiries.tsx, with three new optional props: `note` (one more sentence), `onSaved(date)` and `onlyIfOpen` (refused when another desk answered the request meanwhile: "Another desk already approved or declined this request."). Not on a row that is paid already: such a row is always on Today.
- "Decline" (ghost, danger, needs internet) opens `DeclineFlow` with `moneyToGiveBack(join, s)` and `closeJoinPays`, the same as "Decline" in Enquiries.
Both first need to know who paid: with payments not read yet, the tap reads them; no answer: "Could not check their online payment. Check your internet and try again." and nothing opens. Paid: nothing opens, the row shows "Approve".
After "Call later" with a later day: `UndoBar` for 8 seconds: "{name} is back on Today on {date}." Undo saves the old day, or today when the old day is past or empty (`onlyIfOpen` too). A failed Undo shows the red line of the card. The card stays drawn while the bar or a sheet is open, also with no row left.
Both buttons are off while `busy`.

## Words (member-words)

| No | Where | English | Hinglish |
| --- | --- | --- | --- |
| W1 | Needs you, one | 1 person to call today | not translated: the card's other lines are English only |
| W2 | Needs you, more | {n} people to call today | as W1 |
| W3 | Messages to send | 1 more member to remind before their plan ends | Plan khatam hone se pehle 1 aur member ko yaad dilana hai |
| W4 | Messages to send | {n} more members to remind before their plan ends | Plan khatam hone se pehle {n} aur members ko yaad dilana hai |
| W5 | Messages to send | 1 more birthday wish to send today | Aaj 1 aur birthday wish bhejni hai |
| W6 | Messages to send | {n} more birthday wishes to send today | Aaj {n} aur birthday wish bhejni hain |
| W7 | Row | Call later | Baad mein call karo |
| W8 | Row, for a screen reader | Call {name} later | {name} ko baad mein call karo |
| W9 | The day box | Until that day, {name} is not on Today. The request stays in Enquiries. | Us din tak {name} Today par nahi dikhenge. Request Enquiries mein rahegi. |
| W10 | After saving | {name} is back on Today on {date}. | {name} {date} ko Today par wapas dikhenge. |

"Decline" and its screen-reader words exist (DECLINE_WORDS.button, "Decline {name}’s request").

## Impact map

| Place | Why | Still works |
| --- | --- | --- |
| Bell, push alert, "See request" (openRequest.ts, RequestLander) | They open a row of "Joined online" | A request with a later day opens from its alert: the row is drawn and its form opens |
| "Needs you", badge, bell count, tab title, sound (NeedsYou.tsx) | New line in the card | The numbers and the sound do not change |
| Enquiries (FollowUpSheet, DeclineFlow) | The sheet has 3 new optional props | "Follow-up date" and the question after a call look and work as today |
| Online payments of the join page (joinPay) | Rows can be away while a payment comes | A paid request is on Today, whatever day was picked |
| Free trial (0088) | A trial that runs must stay on Today | "Let them in until" stays; no "Call later" |
| Automatic birthday wish (R-608) | The same line counts fewer | Members with the automatic wish are not counted, as today |
| Message notes (R-1199) | Read in more places | No new call to the server; the demo gym has none |
| Help article about joining, What's new | New buttons | One sentence, one news line for the deploy of this change |

## Data

Source of truth: the enquiry record (followUpOn, status) and gym_message_marks. No new field, table or call. Refresh: the panel's look every 15 seconds, the notes every 5 minutes and at "Refresh".
