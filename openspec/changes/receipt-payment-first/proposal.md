# The receipt shows the payment first (F470)

## STOPPED: the owner rejects design A (and B and C)

His words (22 Dec 2026, after 10:40 IST, main release chat): "Dude, no one showed me the reciept design. Who picked the design A? And honestly, do not like either of the design. It's still a fucking long list of items to read. It has to be more intuitive, clear separation between the payment and the membership, and important bit easier to read first and then the details."

- There is no yes for any design. The earlier "A: Payment first" (22 Dec 2026, 10:13 IST) was one tap on an answer button. The
  pictures were in an older message, and he says he never saw them. It does not count as his yes.
- Do not build or land design A. The main release chat makes new designs and shows them to him. This plan is written again
  after his own answer: the order, the look and the word count of the paper are open.
- What he wants: payment and membership clearly apart, the important part first and easy to read, then the details, and not a
  long list.
- Still good to reuse: the cases the page must cover (specs), the overpaid find (review.md), and what the code does today
  (design.md).

## Owner summary (old, for design A)

**What you asked** (22 Dec 2026): "In fact, the receipt design was quite simple. I think we can improve that. So you can
have someone design a new one, maybe show me a few options. Of course, it doesn't have to be creative because it's like
business work, but the information should be organized in a way that it's easy to find for the user, and maybe a little
bit of branding."

**What you picked:** nothing yet (see STOPPED above).

**My view (old, for design A):** A member opens a receipt to ask two things: "Did my money arrive?" and "Do I still owe
anything?" A answers both at the top. It costs one screen of work and no new data.

**What changes:**
- Member: the receipt (on screen, printed or saved as PDF) starts with the gym's logo and name, then the amount paid, then
  a box with what is still due and by when, or "Paid in full". The plan, its dates and how the total is made come next.
- Owner and staff: the same buttons and the same staff-only box as today. Only the paper looks new.

| Who | What they see | What they can do |
| --- | --- | --- |
| Member | The new receipt, on paper, as a PDF or on the desk's screen | Read it, keep it |
| Owner, staff | The new receipt; the staff-only box and the buttons as today | Print, send on WhatsApp, as today |
| Trainer | Nothing (trainers do not open receipts) | Nothing |

Other side: none new. The member reads the paper; nobody else must act.

The pictures' small faults are fixed in the build: more space above "Paid in full", labels stay on one line, and a cancelled
receipt no longer says "Valid without a signature".

Questions: none.

## Mentor view

- Right problem: yes. Today the amount paid is near the bottom, the due amount and the plan dates are small grey lines, a
  fully paid receipt says "Balance ₹0" and never "Paid in full", and there is no logo.
- Simpler way: keep the same screen, the same data and the same rules; change only the order and the weight.
- Do not build: colours per gym, a stamp, a QR code, a Hindi copy, or a setting to pick a layout. Official receipts with a
  stamp stay their own idea (F313).
- Risk: this paper leaves the building, so a sum that does not add up is worse than an old look. The sum has its own unit
  tests, and tax invoices keep every GST line.
- My recommendation: none until the new designs are shown to him.

## Agreed-behaviour lock

- The order and look of the paper: OPEN. Design A is rejected (22 Dec 2026, after 10:40 IST, main release chat).
- Receipts carry no GST for a gym with no GSTIN (R-836); a gym with a GSTIN gets every GST line of today (R-55): kept.
- The receipt numbers and receiptRules.ts: not touched.
- Who took the money is named when known (UAT U-A1, 17 Oct 2026): kept.
- The dates as sold, then each free extension on its own line (22 Oct 2026): kept.
- The discount shows, its reason never does; the owner's own price is never called the plan's price (R-893): kept.
- "Pay the rest by" and its day (R-893 G5): kept, now in the box at the top.
- The staff box and "Went to" never print (R-978, R-995 item 7): kept.
- The balance is true on the day the paper is made, so it carries that day (receiptDoc.ts): kept.
- Every ink on the paper reads at 4.5:1 or better: kept.

## What Changes

- The paper of the Receipt screen moves to its own file and follows design D1 to D10.
- buildReceiptDoc() gives the plan's facts one by one (`plan`), in place of ready-made sentences.
- The gym's logo, already loaded for the header, also shows on the paper.

## Out of scope

The WhatsApp message (F455), the receipt for what a gym pays MettleUp, the member app, Hindi.

## Removals (his yes needed first)

None. Every fact of today's paper stays: the table below shows where each one sits now.

| Today | New place |
| --- | --- |
| Gym name, address, phone, GSTIN, place of supply, reverse charge | Top, beside the logo |
| "Payment receipt" / "Tax invoice", number, date | The line under the gym |
| "Received with thanks from", member name, mobile | "Received from {name}" under the amount; mobile in the small line at the end |
| Plan name, dates, free extensions | "Plan details" |
| Joining fee, price before discount, discount | "How the total is made" |
| The payment's note | "Note: ..." in the small lines at the end |
| "Total received" and the amount in words | The big amount at the top (a tax invoice keeps the label "Total received"), the words under it |
| "Payment received" (a payment with no plan) | The one row under "Payment" |
| Tax lines | A box under the sum |
| Paid by, reference, received by | The line under the member's name; the reference in the small line at the end |
| Balance with its day, pay-by line | The due box, and "Still due on {day}" at the end of the sum |
| "Valid without a signature", "For {gym}", "Authorised signatory" | The end of the paper; not on a cancelled receipt (his yes to the fault list, 22 Dec 2026) |

## Capabilities

- receipt-page (new): what one receipt's paper shows.

## Impact

apps/dashboard: src/crm/logic/receiptDoc.ts, src/crm/ui/ReceiptPaper.tsx (new), src/crm/ui/screens/Receipt.tsx,
src/crm/brand/GymLogo.tsx, src/index.css, src/crm/logic/whatsNew.ts, the tests that read the paper, a new e2e.
deploy/panel/helpArticles.js ('money-and-receipts'). No server, no database, no app release.

## Gate

- Lane: Full (money: a paper that states amounts)
- Chat: 4df7ca77-4438-4cba-a84b-6c5e41673782 (local_5f7887cf, 22 Dec 2026)
- Owner yes: NONE. Taken back, 22 Dec 2026, after 10:40 IST, main release chat: "Dude, no one showed me the reciept design. Who picked the design A? And honestly, do not like either of the design. It's still a fucking long list of items to read. It has to be more intuitive, clear separation between the payment and the membership, and important bit easier to read first and then the details."
- Source: new work (his idea of 22 Dec 2026, tracker F470)
- Critic review: review.md (goldfish-critic, 22 Dec 2026): 1 SERIOUS, 5 A, 4 B, 5 C; all fixed in the plan
- Wording owner: mine; open again with the new design
- Preview: no: it changes only the admin panel, not the Android app
- Design board: https://claude.ai/artifact/2cbbtHA8TxDmgBcqbmP8hz (slug 0d117e98-4b8f-47c9-ad5e-31529d491e35; real pictures of lab run 50970220724; REJECTED)
