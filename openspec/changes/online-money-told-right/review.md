# Review: online-money-told-right (R-1381)

A fresh reader read the plan and the code on 27 Dec 2026, 11:44. Its answer: NOT GO, 12 points. Each one is answered here. "Red" = the test fails on the code of b2b21734d.

| # | The point | Answer | Proof |
| --- | --- | --- | --- |
| 1 | Money. A payment that this desk does not know for up to 5 minutes: it takes the money again, cancels with no word, or makes a second link | Repaired. The server gives all real payments of the order with "settle" and "request"; a payment not known here stops the tap one time | payToldRight "1." (2 tests, red); onlineMoneyTold "before the desk"; e2e order 9 |
| 2 | Money, rare. A link that is being made opens a closed request again | Repaired. The link is written only when the request did not change; else it is cancelled at the company | payToldRight "2." (red) |
| 3 | "Money given back" says done when it was not saved | Repaired. One call, safe to do again | payToldRight "3 and 10." (red) |
| 4 | Cancel goes on when the link could not be closed; a member's own cancel closes nothing | Repaired. No answer = not cancelled, and the page says it. The list call closes open links of cancelled orders | payToldRight "4." (2, red); e2e "not cancelled" |
| 5 | A part is paid, and the app asks for all of it | Repaired. What is paid comes off, in the app and at the desk. A test payment and money given back count for nothing | payToldRight "5." (2, red) |
| 6 | Paid two times looks fine | Repaired. "paid ₹900 too much online", also for a payment after the hand-over | onlineMoneyTold "paid two times", "after the hand-over"; e2e order 10 |
| 7 | The old UPI ID can be written or stay | Repaired: read in the same database step, and each look puts left-over ones right. The reader's guess (a second owner device with old records sends the old ID): that device reads its records again in seconds and then tells the new ID at once, so the server is right again in seconds. Left as it is | payToldRight "7." (red) |
| 8 | The panel says "told" before the answer | Repaired | onlineMoneyTold "did not take it" |
| 9 | "Must go back" goes after 45 days | Repaired for every order on the desk's list | payToldRight "9." (red) |
| 10 | A staff key can mark a refund | Repaired. The server says no | payToldRight "3 and 10." (red) |
| 11 | The owner learns of it only on Shop | A line in "Needs you" on Today. The member's app says nothing about a refund yet: on the list "before online payments", for Mobile | onlineMoneyTold "the line on Today"; e2e picture 0 |
| 12 | Tests that were missing | Added: a failed link then a new tap, a tap that waits (within 40 database questions), a close while a link is made, a part paid, a failed cancel. The wait is 4 looks, not 8, so there is room for the old links to be closed at the company | payToldRight "12." (2) |

## Second read: the finished code (27 Dec 2026, 14:16)

A fresh code reader read the finished code of this change and of R-1380. It ran nothing. R-1380: no find. Here: one serious find, one middle one and three small ones. All are repaired in one commit.

| Find | Answer | Proof |
| --- | --- | --- |
| Serious. The desk taps "Collected (paid)", and in the same second the check of the whole panel brings the online payment. The page thought that the desk knew it, so it handed over with no word and the cash was taken a second time. The same for Cancel | Repaired. What the desk knew is read at the tap, before the server is asked | onlineMoneyTold "the check of the whole panel brings the same payment while the server answers" |
| The first read of "are online payments on" failed or still runs: the order was closed without asking, and its link stayed open | Repaired. The server is asked too. No answer to that: the desk goes on, so a gym that never had online payments is not stopped; the next check closes the link | onlineMoneyTold "not known yet if online payments are on" |
| Small. "Too much online" on an order that is handed over went away after 45 days | Repaired. The desk also asks about its handed-over orders, as many as there is room for (170 orders in all) | onlineMoneyTold "in a message that is never too big"; payToldRight "9." |
| Small. A made-up call with a staff key could mark an open payment of a shop order as paid and given back | Repaired. The server says no for every payment of a shop order | payToldRight "3 and 10."; pay.test "a member pays a shop order" |
| Small, old. A PhonePe link that ran out could come back after the order was closed | Repaired. It is closed with the order | payToldRight "the desk closes an order whose link ran out" |
