# Proof
A fresh reader, 30 December 2026, commit f778cbc38; cloud runs 52633990833 and 52637934685. The rows that were proven only in part got tests on the same day (d2dbeb80a); they are green in run 52643166423 (4,900 unit tests, 65 browser tests).

What the two runs say. In 52633990833 every test passed, but the run itself is red: the check of the card records found no record for this card. In 52637934685, 32 of 33 browser tests passed. The red one is the first test of small-desk-repairs. It stopped at its last step, the arrow keys (card R-1397). All its steps before that passed. They are the proof of S1, S2 and a part of S4 here. Run 52643166423 does them again.

| Scenario | Proof | Result |
| --- | --- | --- |
| S1 Payments cannot be read | small-desk-repairs.spec.mjs: the server answers 500. The page shows the line and "Try again". Nothing says "not switched on yet". The same fault again keeps the button, and the next tap shows the new answer. pay.test.ts checks the words. | PASS |
| S2 payments are off | small-desk-repairs.spec.mjs: the server says "not ready". The page says "not switched on yet", and "Try again" is gone. | PASS |
| S3 a payment link fails | pay.test.ts: a server fault gives "Could not make the payment link. Try again.", and only no answer gives "No internet". pay-uat.spec.mjs: when the payment company refuses, the UPI QR button is there, and a second tap on the link button makes the link. Run 52643166423: our server answers with a fault on the real page, the desk reads the line, and never "No internet". | PASS |
| S4 the desk types the card number | members.test.ts: the number with a space, with a dash and with nothing between finds the member, and another number of 8 digits does not. small-desk-repairs.spec.mjs does it in the real search. | PASS |
| S8 Starter bought during Pro | logic.test.mjs of HQ: the whole sentence, with Pro paid until 20 November, and also with the free trial. | PASS |
| S5 the look of every minute | small-desk-repairs.spec.mjs: two looks with the sign-in ended. No sign-in page opens, the text stays, and the top of the page says it. | PASS |
| S6 a save after that | small-desk-repairs.spec.mjs: after the tap a second line shows, the button "Open the sign-in page" opens a new tab, and the text stays. Run 52643166423: the button leads to the sign-in page. | PASS |
| S7 a page is opened after that | small-desk-repairs.spec.mjs: another page is opened, and the browser asks for the sign-in page. | PASS |
| still works: payments off says "not switched on yet", and a company can be connected | pay-uat.spec.mjs, on a phone and at computer size: the line, then the keys are typed and "Connected with the key ending 3456." shows. | PASS |
| still works: a link and its receipt are made | pay-uat.spec.mjs at computer size: the link, the payment, and the saved receipt with the right sum. desk-money-parts.spec.mjs makes a link for a shop order, but no receipt. | PASS |
| still works: a name, a part of a number and an e-mail find the member | members.test.ts: each of the three. | PASS |
| still works: a gym with no GST number sees the box as before, and a plan is saved | pay-uat.spec.mjs saves a plan in a gym with no GST number. | PARTLY: no test checks that the GST line is not there |
| still works: the card shows the same number | memberCard.test.ts checks the form of the number. small-desk-repairs.spec.mjs works the number out by itself, and the search finds it. Run 52643166423: the number of one member is fixed in the test, and the card shows it. | PASS |
| still works: a page opened after the sign-in ended goes to the sign-in page; delete requests ask for a fresh sign-in | small-desk-repairs.spec.mjs for the first. hq-delete-uat.spec.mjs for the second: the words, the address of the button, the new tab, and the typed code stays. | PASS |

## Not proven
- The price box of a plan (the one row PARTLY): no test looks for "GST is inside this price. Your receipts show it.", with or without a GST number. It is one condition in the code, and the plan is saved in both cases.
- These new words have no test that reads them: "within a minute" for orders and app members, "within 15 minutes" for HQ messages, and the line about one branch on the free trial card.
- HQ itself after the deploy: one look.
