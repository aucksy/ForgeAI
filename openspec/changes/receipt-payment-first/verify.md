# Verify: the receipt is two cards (F470)

Checked by a fresh agent, 22 Dec 2026, on a03c6c482 plus the GSTIN line

Cloud run 51095434562: every job green. The browser tests run in its 3 "journeys" parts, with no receipt test skipped.

| Scenario | Built (file and function) | Proof (test name or picture, and the number or words seen) | Result |
|---|---|---|---|
| a receipt that is not here | `Receipt.tsx` ReceiptScreen (EmptyState) | f470-receipt.spec "a receipt opened from Money, and one that is not here": "Receipt not found", "Back to Money", no paper (CI run 51102178066, green) | PASS |
| saved while the internet dropped | `Receipt.tsx` ReceiptScreen (unconfirmed) | offline3.spec J34d: "Not confirmed yet: the internet dropped while this was saved." visible, "Print" disabled | PASS |
| a part payment with a discount and a joining fee | `ReceiptPaper.tsx` PaymentCard, MembershipCard; `receiptDoc.ts` planMoney, receiptFacts | f470-receipt.spec "every kind of receipt" and f470-part-phone.png: ₹2,000, "₹3,000 paid of ₹4,500", "₹1,500 due by Sat, 31 Oct 2026", 17 Oct 2026 to 16 Jan 2027, "₹4,500 − ₹500 discount + ₹500 joining fee = ₹4,500" | PASS |
| paid in full | `receiptDoc.ts` planMoney | f470Receipt.test: "paid in full, and a later copy says its day and the total": "Paid in full", "Paid in full as on 5 Nov 2026"; f470-full-phone.png | PASS |
| two desks took too much | `receiptDoc.ts` planMoney, receiptFacts | f470-receipt.spec and f470-over-phone.png: "₹500 was paid above the plan total", "Please ask the front desk about it.", "Paid on other receipts ₹1,000"; never "Paid in full" | PASS |
| the last of several payments | `receiptDoc.ts` planMoney, receiptFacts | f470Receipt.test: "paid in full, and a later copy...": ₹500 here and ₹1,000 on the other: "Paid in full as on 5 Nov 2026" (a later-day copy), "Plan total ₹1,500", "Paid on other receipts ₹1,000". No picture | PASS |
| a due with no pay-by day | `receiptDoc.ts` planMoney | f470Receipt.test: "a due with no pay-by day, and one opened on a later day": "at the front desk". No picture | PASS |
| a receipt opened on a later day | `receiptDoc.ts` planMoney | f470Receipt.test: "a due with no pay-by day, and one opened on a later day": "This is the amount still due on 5 Nov 2026." No picture | PASS |
| a PT pack | `ReceiptPaper.tsx` MembershipCard | f470-receipt.spec and f470-pt-phone.png: "Personal training", "PT 12 sessions", "12 sessions, Trainer: Rohit Meena", 17 Oct 2026 to 16 Dec 2026 | PASS |
| a cancelled receipt | `ReceiptPaper.tsx` PaymentCard, TaxBox, End | f470-receipt.spec and f470-void-phone.png, f470-gstvoid-phone.png: banner, reason, "Payment cancelled", ₹12,000 struck through, "GST on this cancelled invoice"; none of the forbidden words | PASS |
| a cancelled plan | `receiptDoc.ts` planMoney, receiptFacts; `ReceiptPaper.tsx` MembershipCard | f470-receipt.spec and f470-stopped-phone.png: no due, "This plan was cancelled.", "Not paid (plan cancelled) ₹1,000" | PASS |
| a payment with no plan | `ReceiptPaper.tsx` MembershipCard; `receiptDoc.ts` planMoney | f470-receipt.spec and f470-noplan-phone.png: ₹700, one card, no plan and no due | PASS |
| an imported plan | `receiptDoc.ts` buildReceiptDoc; `ReceiptPaper.tsx` MembershipCard | f470Receipt.test: "an imported plan has no name of its own: none is made up": name is null. The heading "Membership" and the dates are fixed parts of the card, seen on every plan picture; no picture of a nameless plan | PASS |
| an imported payment | `receiptDoc.ts` discountOf, methodInSentence; `MemberDetail.tsx` | f455ReceiptPlan.test "an imported plan never shows a discount nobody gave"; f470-receipt.spec "imported": no discount and no "another method" on the paper, no discount on the member's page (CI run 51102178066, green) | PASS |
| an address on several lines | `receiptDoc.ts` gymLine | f470Receipt.test: "an address typed on several lines keeps its breaks as commas": "Shakti Gym, Shop 4, MG Road, Jaipur" | PASS |
| the owner's own price | `receiptDoc.ts` receiptFacts | f470Receipt.test: "the owner's own price is never called the plan's price": "₹4,000 + ₹500 joining fee = ₹4,500"; r893-uat.spec: "₹1,800 − ₹300 discount", no "Plan price" | PASS |
| free days added after the sale | `receiptDoc.ts` termAsSold, extensionWords | f470Receipt.test: "free days added after the sale, and the note": Ends 16 Jan 2027, "Extended free by 3 days (gift) to 19 Jan 2027"; f470-gst-phone.png shows the lines | PASS |
| the discount reason | `receiptDoc.ts` receiptFacts | f470-receipt.spec "part" and "part-first": no "Friend or family" on the paper; f470Receipt.test: "the discount reason is nowhere..."; r893-uat.spec | PASS |
| the logo | `GymLogo.tsx` GymLogo; `Receipt.tsx` printPaper | Logo, no logo and broken logo as before; f470-receipt.spec "Print waits for a slow logo, and never longer than 1.5 seconds" (CI run 51102178066, green) | PASS |
| a very long gym, member and plan name on a small phone | `index.css` .rcpt | f470-receipt.spec "very long names and no logo" at 360 px: no sideways scroll, every label on one line; f470-long-phone.png: values wrap | PASS |
| the payment's note | `receiptDoc.ts` receiptFacts | f470-receipt.spec "gst" and "renewal"; f470-renewal-phone.png: "Note", "Renewed in the app, paid by UPI, checked at the desk" | PASS |
| black and white print | `index.css` .rcpt | f470-receipt.spec part-grey and void-grey; f470-part-grey-phone.png and f470-void-grey-phone.png: same words, borders and lines | PASS |
| the way of paying is changed after a number is typed | `CollectPaymentSheet.tsx`; `SellMembershipSheet.tsx` setMethod | f470-receipt.spec "Collect payment..."; r978-uat.spec "by hand and from a request...": card 4411, then UPI: the box is empty (CI run 51102178066, green) | PASS |
| a renewal paid by UPI in the app | `receiptDoc.ts` referenceOnReceipt | f470Receipt.test: "rule 1..."; f470-renewal-phone.png: "by UPI", no "Payment reference"; f470-part-phone.png: "Payment reference UPI 4411 2093" | PASS |
| a card payment with the last 4 digits | `receiptDoc.ts` referenceOnReceipt | f470Receipt.test: "rule 2..."; f470-full-phone.png: "Card ending 4411" | PASS |
| Collect payment in cash | `CollectPaymentSheet.tsx`; `oneForm.ts` referenceToSave, referenceLabel | f470-receipt.spec "Collect payment...": no box, saved as cash with no number after "4411 2093" was typed; f470-collect-cash-phone.png; r995Steps.test: the labels; f470Receipt.test: "rule 3..." for all ways | PASS |
| still works: Collect payment saves the money | `CollectPaymentSheet.tsx` | money.spec J3 (member's page, "Fully paid"); collections.spec J15 (from Dues); f470-receipt.spec "Collect payment...": card, 4411, then "₹900 paid of ₹1,500" | PASS |
| the pages after the deploy | the deployed panel | Not deployed yet | OPEN: live read after the deploy |
| still works: a receipt opened from Money, the member's page or the "Saved" step | `Money.tsx`, `MemberDetail.tsx`, `JoinedNote.tsx` | receipt.spec J12a (member's page); f455-receipt.spec ("Saved" step); f470-receipt.spec "a receipt opened from Money..." (CI run 51102178066, green) | PASS |
| still works: the WhatsApp receipt | `whatsapp.ts` receiptMessage; `Receipt.tsx` waHref | f455ReceiptPlan.test "says the same dates, discount, balance and pay-by day as the printed receipt"; f455-receipt.spec part payment: ₹1,000 due, 24 Oct 2026 in both | PASS |
| still works: the staff box and "Went to" never print | `Receipt.tsx` ReceiptScreen (staff box, no-print) | r893-uat.spec (reason); r978-phone-3-receipt-went-to.png; f470-receipt.spec "gst": the plan note is in the staff box, not on the paper, and hidden in print (CI run 51102178066, green) | PASS |
| still works: Print gives one page | `index.css` print rules | f470-receipt.spec counts exactly 1 page on every A4 file; read again on the 16 files: 1 page each, no "Print" button text | PASS |
| still works: a tax invoice | `ReceiptPaper.tsx` TaxBox, End | f470-receipt.spec "gst" and f470-gst-phone.png: ₹1,904.76 + ₹47.62 + ₹47.62 = ₹2,000.00, Rajasthan (08), Reverse charge No, signature line; gst.spec J16; "part" has no tax words. The GSTIN whole-line change came after this run and has not run yet | PASS |
| still works: the logo in the header and in Branding | `GymLogo.tsx` GymLogo; `AppShell.tsx` | r495-uat.spec R495-b (header logo new, removed, and on the desk phone); r573-uat.spec R573-1 (save in Branding) | PASS |
| still works: the other two printed papers | `index.css` | growth.spec: the business report opens with the gym name and "Average a month" and is drawn in print mode; the change removes no line from index.css (read in the diff) | PASS |
| still works: the help pages | `helpArticles.js` money-and-receipts | The new sentence is in the article (read in the file); helpArticles.test checks only its form | OPEN: live read after the deploy |

Added by the build chat after the check: the rows with "CI run 51102178066" got a new test for the open point.
