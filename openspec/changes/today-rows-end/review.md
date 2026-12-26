# Review: today-rows-end

Critic: goldfish-critic (a fresh reader with the plan and the code), 25 Dec 2026, 22:25 IST. It read files and ran nothing.

| No | Find | Answer |
| --- | --- | --- |
| 1 | MUST: the alert of a request with a later day says "We could not find this request": the row is drawn too late | Repaired: RequestLander gives the id (`onShow`) before it looks for the row (D4) |
| 2 | MUST: a row opened from its alert stays after "Call later" while the bar says that it is gone | Repaired: `sentAway` (D4), tested on that path |
| 3 | MUST: a notice to the whole gym removes the reminder for everybody | Repaired: only the same ready message counts (D2) |
| 4 | MUST: payments that are not read count as "not paid": a paid person can be hidden or declined with no money question | Repaired: not read: all rows show; both buttons read the payments first (D4, D5) |
| 5 | SHOULD: rows move when the notes arrive about 1 second after opening, or with a wrong clock | Repaired: no row moves after the first touch; no clocks are compared (D3) |
| 6 | SHOULD: a desk computer that stays on Today for days never gets the new order | Repaired: a reading may change the order after 1 minute without a touch (D3) |
| 7 | SHOULD: the line says 2, but "WhatsApp one by one" goes through all 3 | Not taken: R-1199 decided and tested that this list skips nobody because of a note. The note stands under the name there |
| 8 | SHOULD: the number differs from the tile "Enquiries to call", and counts chat visitors with no number | No number: repaired (D1). The difference: written in D1; the kinds that are left out stand in the lines right above |
| 9 | SHOULD: a member with no full mobile number keeps the line for ever | Repaired: not counted once somebody is written to (D2) |
| 10 | SHOULD: money came in for a later day, and "Needs you" is silent | Limit, written in the "Other side" table: the row shows, and a confirmed online payment has its own alert (0075) |
| 11 | SMALL: "Call later" on a request that another desk just answered | Repaired: `onlyIfOpen`, with the words that exist (D5) |
| 12 | MUST: tests that cannot prove their scenario | Repaired: cases for no internet, the alert path, unread payments, "says paid", the day in "Needs you", late notes, "Losing the habit", 3 days. Not in the browser: the automatic birthday wish with the new words (rules: messageMarks.test.ts; the wish itself: r608-uat) |

## Fresh code review, 25 Dec 2026, 22:47 IST (it read the code and ran nothing)

| No | Find | Answer |
| --- | --- | --- |
| 1 | SERIOUS: money that comes in while the Decline box is open can be declined with no money question | Repaired: Decline reads the payments first, shows the money as it is now, and reads once more at "Yes, decline"; tested |
| 2 | The made-up requests of the new browser test have no id, so no row shows | Repaired |
| 3 | The ended trial of the test starts after its last day | Repaired: it starts on 14 October |
| 4 | "Call later" on one person takes away the row that an alert opened for another | Repaired |
| 5 | The bar can say that the person is away while money came in and the row stays | Repaired |
| 6 | "Undo" in the test can come after 8 seconds on a slow machine | Repaired: tapped at once |
