# Verify: the WhatsApp receipt names the plan (F455)

Checked by a fresh agent, 22 Dec 2026, on a03c6c482 plus the GSTIN line

Cloud run 51095434562: every job green. The browser tests run in its 3 "journeys" parts, with no receipt test skipped.

| Scenario | Built (file and function) | Proof (test name or picture, and the number or words seen) | Result |
|---|---|---|---|
| still works: a full payment | `whatsapp.ts` receiptMessage | whatsapp.test.ts "a receipt message carries amount, method and receipt number": ₹999, (UPI), Receipt no., "Thank you!"; uatMoney.test.ts: "Received by Ramesh."; f455ReceiptPlan.test.ts: the whole line together with ₹1,700 | PASS |
| still works: a pay-link receipt | `Receipt.tsx` waHref | f455ReceiptPlan.test.ts "a payment made on a pay link has the same lines, and no made-up person" (CI run 51102178066, green) | PASS |
| a new member's first payment (owner's case F455) | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same title: all three lines, exact | PASS |
| no joining fee | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same title: "Plan total: ₹1,200." | PASS |
| a part payment on the plan | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: "a part payment on the plan, with the pay-by day": "₹700 is still due on this plan.", no "Other dues"; f455-part-payment.txt: ₹1,000 of ₹2,000 | PASS |
| the last of several payments | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: "the last of two payments says the plan is paid in full...": ₹1,000 then ₹200 | PASS |
| two desks took too much | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same test: "₹500 was paid above the plan total. Please ask the front desk about it.", never paid in full | PASS |
| a plan or receipt cancelled while the note is still on the page | `memberJourney.ts` saleNow, journeyDone; `JoinedNote.tsx` | f455ReceiptPlan.test.ts: "the note after a sale follows a cancel made later on the same page": "This plan was cancelled.", no money asked; a cancelled receipt gives no message and no receipt to open. Logic test only, no picture | PASS |
| a part payment with older dues | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same title: ₹700, "Other dues: ₹800.", "Pay ₹1,500 on UPI", am=1500.00 | PASS |
| a part payment at a gym with no UPI ID | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same title: ₹700 due, no upi:// link | PASS |
| a resent receipt of a paid plan | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same title: paid in full, "Other dues: ₹800." | PASS |
| a discount | `whatsapp.ts` receiptMessage, `receiptDoc.ts` discountWords | f455ReceiptPlan.test.ts: "a discount, and the owner's own higher price": "Plan price ₹1,500, discount ₹300." before the total | PASS |
| a free extension | `whatsapp.ts` receiptMessage, `receiptDoc.ts` extensionWords | f455ReceiptPlan.test.ts: same case: dates as sold, then "Extended free by 7 days (gift) to 25 Jan 2027." | PASS |
| a PT pack | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same title: "Your PT pack: PT 12 sessions, 19 Dec 2026 to 18 Feb 2027.", no "Your plan" | PASS |
| a cancelled plan | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same case: "This plan was cancelled.", no total and no plan due | PASS |
| an imported plan | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same case: "Your plan: 19 Dec 2026 to 18 Jan 2027." | PASS |
| a debt with no plan | `whatsapp.ts` receiptMessage | f455ReceiptPlan.test.ts: same title: "₹500 is still due.", no plan lines | PASS |
| a voided payment | `Receipt.tsx` waHref | f455-receipt.spec.mjs part (b): after "Cancel receipt", no "Send on WhatsApp" | PASS |
| still works: the printed receipt | `ReceiptPaper.tsx` | f455-receipt.spec.mjs: dates, "₹1,000 paid of ₹2,000", "₹1,000 due by Sat, 24 Oct 2026"; receiptDoc.test.ts | PASS |
| still works: the "Saved" step | `JoinedNote.tsx` | f455-receipt.spec.mjs second test: both texts equal; f455-saved-step.txt and f455-saved-step-receipt.txt are the same words | PASS |
| still works: Approve on an online payment | `JoinedNote.tsx`, `memberJourney.ts` journeyDone | joinpay-uat.spec.mjs: "Your plan: Monthly, 20 Oct 2026 to 19 Nov 2026." and "Receipt no. 2026-27/" after Approve | PASS |
| still works: the help pages | `helpArticles.js` money-and-receipts | The sentence names all four facts (read in the file); it is in the deployed code b16d7ed26; helpArticles.test.mjs checks its form | PASS (deployed code; no question was sent to the help assistant) |

Added by the build chat after the check: the rows with "CI run 51102178066" got a new test for the open point.
