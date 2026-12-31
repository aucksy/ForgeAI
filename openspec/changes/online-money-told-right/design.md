# Design: online-money-told-right

**D1. One payment for two taps** (F600). `openOnce` keeps a new open request with one SQL statement, only when none is open for the same gym, kind, thing and amount. `linkOnce` gives the making of the company link to one tap (the hold table of R-702); the other tap waits up to 4 seconds for that link (4 looks). Used by the desk's request, the renewal and the join. If the link fails, the hold ends at once, so the next tap can try. When the wait ends with no link: with a UPI ID the UPI way shows; with none, "could not be made, try again". A link is written only while the request is as it was: did the desk close it in that moment, then the new link is cancelled at the company and the request stays closed.

**D2. The UPI ID of now.** The owner's panel tells the server its UPI ID. When it differs from the last one told, the panel asks at once (not after a minute). The server writes only a change, and moves every open payment of this gym to the new ID and name. Paid ones stay. A company link does not hold the UPI ID, so it stays open. A new request reads the ID in the same database step that writes it, and each look of the owner's panel also puts right an open request that was left with an old ID. The panel counts an ID as told only when the server said yes; else it tries again after a minute.

**D3. Paid shop orders.** The list of paid payments without a receipt no longer holds shop orders: an order makes no receipt, so 50 of them filled the list. The shop list goes back 45 days (it was 3), at most 200, with the company's name, the time and "given back". The panel also sends the orders of its own list (up to 60 open and 110 cancelled); their payments come at any age, so "must go back" does not go by itself. An open link of a cancelled order (the member cancelled it in the app) is asked once and closed there. The panel keeps it for one gym key (pay/shopPaid.ts), and a late answer never takes a payment away. It is read with the check that runs each 5 minutes, and at once when Shop opens.

**D4. The order's card.** All paid: the pill "Paid online", no "Pay online" box, and "Order 7 collected. It was paid online." A part paid: "₹300 is paid online. Take the other ₹600." and the box asks for the rest; the member's app asks for the rest too. More than the total, or paid after the hand-over: "paid ₹900 too much online. This money must go back." The list can be 5 minutes old, so the server decides: "Collected (paid)", "Cancel order" and "Make a payment link" each get all the real payments of that order. One that this desk did not know stops the tap one time and says what to take.

**D5. Cancel.** The tap first closes the open link, so nobody pays for a cancelled order. Did the member pay, and this desk did not know it? Then nothing is cancelled: the page says it, and a second tap cancels. No answer from the server: nothing is cancelled, because the link can still be open. A cancelled order with money: "This money must go back", where, and for the owner "Mark as given back". This only marks it, in one call that only the owner can make; the refund is made at the company. On Shop a line and the list "Money back" stay until each one is marked, and "Needs you" on Today has a line. A member can cancel their own order in the app after they paid: the same line shows.

**D6. Words on two pages.** "Cancel this receipt?" says that online money does not come back with the receipt. "Paid online, receipt not made" says "They may have paid twice" when it is more than what is due. A link that was cancelled has "Make a payment link" again.

**D7. News and help.** None now: online payments are off, and nothing that is switched off goes in. They come with the switch (R-1113).

**Old and new together.** An old panel with the new server: as today; it does not read the new fields. A new panel with an old server: "Paid online" shows for 3 days, and there is no "Mark as given back" button. They are one program, so this is only the minute of a deploy.

**Not in this change.** (1) The member's app says nothing about money that comes back: a line for Mobile, before online payments go on. (2) Cash taken with no answer from the server goes on, as today (R-550: a dead line never stops the desk). If the link is paid later, "too much online" says it. (3) An order that is no longer on the desk's list (more than 300 newer ones) shows no line.

**Undo.** The panel version of the day before. No table changes.

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | "Paid online", "This money must go back", "too much online", "Mark as given back" | Hand over, cancel, mark the money as given back |
| Front desk | The same lines, and "Tell the owner" | Hand over, cancel |
| Trainer | Nothing: no Shop | Nothing |
| Member in the app | One payment and one link; the gym's UPI ID of now | Pay once |
| A person on the join page | The same | Pay once |
| A gym with no online payments | Nothing new | As today |

## Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A member pays a shop order online | The desk | "Paid online" on the card | At once when Shop opens, else at most 5 minutes |
| A paid order is cancelled | The owner | A line in "Needs you" on Today, on Shop and on the card | At once on that desk; other devices in at most 5 minutes |
| The owner marks the money as given back | The desk | The line goes; "is given back" on the card | At their next check |
| The owner changes the UPI ID | Members with an open payment | The new ID in the app and on the join page | When they open it again |

## Impact map

| Touched part | Also used by | Still works: scenario and proof |
| --- | --- | --- |
| pay.js createRequest, renewStart | "Collect payment", Renew in the app, another amount | "Collect payment", Renew in the app and another amount for the same due: pay.test.mjs, renewPay.test.mjs, payAngles.test.mjs |
| joinPay.js attachJoinPay | the join page, a changed plan price | the join page and a changed plan price close the old link first: joinPay.test.mjs, payAngles W-17 and W-18 |
| holdLink | shop orders | shop orders keep one link for three taps: payShopOnce.test.mjs |
| the limit of database questions | every payment route | every payment route stays under the limit: payBudget.test.mjs |
| paidOnlineJob.tsx | receipts by themselves, Today's list | receipts by themselves and Today's list: r775PaidOnlineJob.test.ts, r950-renewpay-uat.spec.mjs |
| NeedsYou.tsx | the other lines of "Needs you" | the other lines of "Needs you" and their number stay: needsYou.test.ts, today-rows-end.spec.mjs |
| pay.js recorded | receipts of a fee, Approve of a join, "Paid" on a UPI request | a fee, a join and a UPI request are recorded as before: pay.test.mjs, payAngles W-56, joinPay.test.mjs |
| useDeskPay.ts load | a change of branch, notes without internet | a change of branch and notes without internet: feeAsks.test.ts |
| ShopScreen.tsx | orders with no online payment, the UPI QR | orders with no online payment and the UPI QR: desk-money-parts.spec.mjs, member-told-right.spec.mjs |
| VoidPaymentSheet.tsx | cash receipts | cash receipts are cancelled as before: money.spec.mjs J4 |
