# The receipt is two cards: the payment and the membership (F470)

## Owner summary

**What you asked** (22 Dec 2026): "the information should be organized in a way that it's easy to find for the user, and maybe
a little bit of branding." The first 3 designs were rejected the same day: "Dude, no one showed me the reciept design. Who picked the design A? And honestly, do not like either of the design. It's still a fucking long list of items to read. It has to be more intuitive, clear separation between the payment and the membership, and important bit easier to read first and then the details."

**What you picked** (22 Dec 2026, 11:15 IST, typed in the main release chat, with the pictures of two new designs shown): "And out of the two designs, I think I like the first one, the 2 cards thingy. Just highlight the word membership also, I think. No, I think it's fine."
So: design 1, "Two cards", and the word "Membership" stays as it is in the picture.

**My view:** yes. The green card answers "Did my money arrive, and do I still owe anything?" The white card answers "What did I
buy, and until when?" Everything else is small and under them.

**What changes:**
- Member: the receipt (on screen, printed or saved as PDF) shows the gym's logo and name, then a payment card, then a membership
  card, then small details.
- Owner and staff: the same buttons and the same staff-only box as today. In "Collect payment" the payment number box is hidden
  for cash, and its label fits the way they paid.

| Who | What they see | What they can do |
| --- | --- | --- |
| Member | The new receipt, on paper, as a PDF or on the desk's screen | Read it, keep it |
| Owner, staff | The new receipt; the staff-only box and the buttons as today; a fitting box in "Collect payment" | Print, send on WhatsApp, collect, as today |
| Trainer | Nothing (trainers do not open receipts) | Nothing |

Other side: none new. The member reads the paper; nobody else must act.

**Your question: must the desk type a payment number?** No. It is optional for every way of paying, and the receipt shows the line
only when it is filled. 3 small rules (decided in the main release chat, 22 Dec 2026):
1. A renewal paid in the app is saved with only the word "UPI". The receipt does not print that as a number.
2. A card payment with 4 digits says "Card ending 4411".
3. "Collect payment" has no number box for cash and saves none, as when a plan is sold.

Questions: none.

## Mentor view

- Right problem: yes. Today the amount paid is near the bottom, the due amount and the plan dates are small grey lines, a
  fully paid receipt says "Balance ₹0" and never "Paid in full", and there is no logo.
- Simpler way: keep the same screen, the same data and the same rules; change only what the eye meets first.
- Do not build: colours per gym, a stamp, a QR code, a Hindi copy, or a setting to pick a layout. Official receipts with a
  stamp stay their own idea (F313).
- Risk: this paper leaves the building, so an amount that does not add up is worse than an old look. The amounts have their own unit
  tests, and tax invoices keep every GST line.
- My recommendation: build design 1 as shown.

## Agreed-behaviour lock

- "And out of the two designs, I think I like the first one, the 2 cards thingy. Just highlight the word membership also, I think. No, I think it's fine." (22 Dec 2026, 11:15 IST): design 1, look "d" of lab run 50980193160.
- Receipts carry no GST for a gym with no GSTIN (R-836); a gym with a GSTIN gets every GST line of today (R-55): kept.
- The receipt numbers and receiptRules.ts: not touched.
- Who took the money is named when known (UAT U-A1, 17 Oct 2026): kept.
- The dates as sold, then each free extension on its own line (22 Oct 2026): kept.
- The discount shows, its reason never does; the owner's own price is never called the plan's price (R-893): kept.
- "Pay the rest by" and its day (R-893 G5): kept, now in the payment card ("₹1,500 due by Sat, 31 Oct 2026").
- The staff box and "Went to" never print (R-978, R-995 item 7): kept.
- The balance is true on the day the paper is made, so it carries that day (receiptDoc.ts): kept.
- Every ink on the paper reads at 4.5:1 or better: kept.

## What Changes

- The paper of the Receipt screen moves to its own file and follows design D1 to D12.
- buildReceiptDoc() gives the plan's facts one by one (`plan`), in place of ready-made sentences.
- The gym's logo, already loaded for the header, also shows on the paper.
- "Collect payment": the payment number box follows the way they paid (rule 3).

## Out of scope

The WhatsApp message (F455), the receipt for what a gym pays MettleUp, the member app, Hindi.

## Removals (his yes needed first)

Nothing a valid receipt says today goes away: the table below shows where each fact sits now. Three small changes, decided in the build
(fresh review, 22 Dec 2026):
- a cancelled receipt no longer says a balance, and a cancelled tax invoice no longer says "Amount received includes GST": both would
  be false on a receipt that does not count;
- "Made with MettleUp" is new at the end of the paper, small and grey, also on tax invoices.

| Today | New place |
| --- | --- |
| Gym name | Top, beside the logo |
| Gym address, phone | The end of the paper |
| GSTIN, place of supply, reverse charge | The tax box |
| "Payment receipt" / "Tax invoice", number | "Receipt {number} for {member}" / "Tax invoice {number} for {member}", under the gym's name |
| "Received with thanks from", member name, mobile | The name in that line; the mobile in the details |
| The amount, its date, paid by | The payment card |
| Plan name, dates, free extensions | The membership card |
| Joining fee, price before discount, discount | One sum in the details: "₹4,500 − ₹500 discount + ₹500 joining fee = ₹4,500" |
| The payment's note, reference, received by, amount in words | The details |
| "Total received" | The payment card; a tax invoice also names it in the tax box |
| Tax lines | The tax box |
| Balance with its day, pay-by line | The payment card |
| "Valid without a signature" | The end of the paper; not on a cancelled receipt |
| "For {gym}", "Authorised signatory" | A tax invoice only, at the end; not on a cancelled one. A plain receipt names the gym twice already |

## Capabilities

- receipt-page (new): what one receipt's paper shows.

## Impact

apps/dashboard: src/crm/logic/receiptDoc.ts, src/crm/ui/ReceiptPaper.tsx (new), src/crm/ui/screens/Receipt.tsx,
src/crm/brand/GymLogo.tsx, src/index.css, src/crm/logic/oneForm.ts, src/crm/ui/forms/CollectPaymentSheet.tsx,
src/crm/logic/whatsNew.ts, the tests that read the paper, a new e2e.
deploy/panel/helpArticles.js ('money-and-receipts'). No server, no database, no app release.

## Gate

- Lane: Full (money: a paper that states amounts)
- Chat: 4df7ca77-4438-4cba-a84b-6c5e41673782 (local_5f7887cf, 22 Dec 2026)
- Owner yes: "And out of the two designs, I think I like the first one, the 2 cards thingy. Just highlight the word membership also, I think. No, I think it's fine." (22 Dec 2026, 11:15 IST, typed in chat eec228c8-e94a-48f6-8dff-0b7f449d46f0, after the pictures of design 1 "Two cards" and design 2 "Pass")
- Earlier: "A: Payment first" (10:13 IST) was one tap on a button and is not a yes; he rejected designs A, B and C after 10:40 IST
- Source: new work (his idea of 22 Dec 2026, tracker F470)
- Critic review: review.md (goldfish-critic, 22 Dec 2026): round 1 on the cases and the amounts (1 SERIOUS, 5 A, 4 B, 5 C, all fixed); round 2 on "Two cards"
- Wording owner: mine; the labels are the ones in the pictures he picked
- Preview: no: it changes only the admin panel, not the Android app
- Design board: https://claude.ai/artifact/Cw2QeW6s5L5oWkJo6Hpuf7 (real pictures of lab run 50980193160)
