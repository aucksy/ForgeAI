# Verify: online-money-told-right (R-1381)

A fresh checker read the asserts of each test on 27 Dec 2026. The checker ran no test.

Runs: whole run 52085870232 on 6dc562121 (27 Dec 2026): types, unit, server, database, crawl and all browser tests green but one new check that asked for one button where the page has two (TF-503, a fault of the test); repaired in e166a8c40 and green alone in the small try-out 52089510136. The panel code is the same in both

PASS = an assert covers the THEN lines. PARTLY = one THEN line has no assert. NOT PROVEN = no assert.

## Each scenario of the spec and its proof

| Scenario | Proof | State |
| --- | --- | --- |
| two taps in one moment | deploy/panel/payToldRight.test.mjs: "the desk taps "Collect online" two times at once ...", "a member taps "Pay now" for a renewal two times at once ...", "a join request sent two times at once ..." | PASS |
| the desk closes it while the link is made | payToldRight "2. the desk closes the order while its link is made ..." | PASS |
| the link could not be made | payToldRight "12. the link failed: the next tap tries again at once" | PASS |
| still works: another amount | deploy/panel/payAngles.test.mjs W-56 (the old one is cancelled here and at the company, a new one is made) | PASS |
| the owner changes it | payToldRight "the owner changes the UPI ID: every open payment of this gym shows the new one; paid ones and other gyms stay" | PASS |
| the owner removes it | The same test, last step | PASS |
| a change in the same moment | payToldRight "7. the owner changes the UPI ID in the very moment a member asks ..." | PASS |
| staff | The UPI ID test (a staff key changes nothing); payAngles W-57 | PASS |
| all of it is paid | apps/dashboard/e2e/online-money-told.spec.mjs "R-1381 ...: "Paid online" on an order, cancel a paid order, and give the money back" (order 7: "Paid online", no "Pay online") | PASS |
| a part is paid | The same browser test (order 11: the paid part and the rest); payToldRight "5. a part is paid: the app and the desk ask for the rest only ..." | PASS |
| this desk does not know the payment yet | apps/dashboard/test/crm/onlineMoneyTold.test.ts "a payment that this desk did not know comes back one time, then it is known" and "says what to take now"; payToldRight "1. an order paid 20 minutes ago ..." (no second link); apps/dashboard/e2e/online-money-told.spec.mjs "R-1381 phone: a payment that this desk did not know ...": "Collected (paid)" says it and hands nothing over, the second tap does; a part-paid order; the link button makes no second link (test added after the check, 27 Dec) | PASS |
| the payment comes in at the moment of the tap | onlineMoneyTold.test.ts "the check of the whole panel brings the same payment while the server answers: the desk is still told" (the order is handed over or cancelled only when nothing is new: the browser test, orders 9 and 11) | PASS |
| the panel does not know yet if online payments are on | onlineMoneyTold.test.ts "not known yet if online payments are on: the server is asked; no answer to that does not stop the desk" | PASS |
| too much is paid | The browser test (order 10: how much is too much, and that it must go back); onlineMoneyTold "paid online after the hand-over: ..." | PASS |
| a gym with no online payments | apps/dashboard/e2e/desk-money-parts.spec.mjs "R-1186 part: ...: the owner in Renew with no UPI ID, the UPI QR in Renew, and a Shop order by QR and by link" (UPI QR, no link button); onlineMoneyTold "nothing paid online, or another order is: nothing" | PASS |
| the owner cancels a paid order | The browser test (order 7, exact words in the box) | PASS |
| the member pays while the desk cancels | The browser test (order 9: the first tap only says it, the second one cancels) | PASS |
| the member cancels a paid order in the app | The browser test (order 8, cancelled by the member: the line on Today and on Shop) | PASS |
| the member cancels an order that is not paid | payToldRight "4. the member cancelled the order in the app: its open link is closed when the desk reads the list"; the browser test (the panel sends the cancelled orders) | PASS |
| the link could not be closed | The browser test (order 9: exact words, the order stays "ordered") | PASS |
| an old payment | payToldRight "9. a payment 200 days old is still said while its order is on the desk's list" | PASS |
| the money is given back | The browser test (order 8 leaves the list; "is given back" under Cancelled) | PASS |
| staff open such an order | The browser test (the desk reads "Tell the owner", no button); payToldRight "3 and 10. "Mark as given back" is one call ..." (OWNER_ONLY) | PASS |
| no internet | the same test: "This was not saved.", the button stays, the next tap marks it (test added after the check, 27 Dec) | PASS |
| many paid orders | payToldRight "60 paid shop orders never push a paid fee off the list that makes receipts" | PASS |
| an online payment (cancel its receipt) | onlineMoneyTold "names the company, or says to send it back"; the browser test, last step | PASS |
| still works: cash | onlineMoneyTold "says nothing for cash and for UPI at the desk"; apps/dashboard/e2e/money.spec.mjs J4 | PASS |

## Still works

| Row | Proof | State |
| --- | --- | --- |
| Collect payment, Renew in the app, another amount | pay.test.mjs; payToldRight "a member taps "Pay now" for a renewal two times at once ..."; payAngles W-56 | PASS |
| The join page and a changed plan price | joinPay.test.mjs "a company link for the gym server price; ..."; payAngles W-17, W-18 | PASS |
| Shop orders keep one link for three taps | deploy/panel/payShopOnce.test.mjs "three taps at once, then a fourth later: still one request and one link" | PASS |
| Every payment route stays under the limit | payBudget.test.mjs R4-8 (40/40); payToldRight "12. a tap that waits for another tap's link ..." | PASS |
| Receipts by themselves and Today's list | apps/dashboard/e2e/r950-renewpay-uat.spec.mjs "R-950 ...: paid online, then Approve -> plan and its receipt; paid after Approve -> receipt by itself" | PASS |
| The other lines of "Needs you" and their number | needsYou.test.ts "one count, one line per kind that has something, each opening its place"; today-rows-end.spec.mjs | PASS |
| A fee, a join and a UPI request are recorded as before | pay.test.mjs "a request makes a Razorpay link ..." (a fee) and "a member pays a shop order: ..." ("Paid" on a UPI request); payAngles W-28 (a join: one claim, one receipt number), W-56 (cash) | PASS |
| A change of branch, notes without internet | feeAsks.test.ts "a change of branch during a reading: ..." and "a good answer: only the ready item is sent, ..." | PASS |
| Orders with no online payment and the UPI QR | desk-money-parts.spec.mjs (UPI QR, link); member-told-right.spec.mjs "still works: a shop order, ..." (handed over) | PASS |
| Cash receipts are cancelled as before | money.spec.mjs J4 | PASS |

## Live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
Online payments are off, so the new words do not show live. They are proven only in the cloud.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
