# Design: the receipt is two cards (F470)

## How it works today (code facts, 22 Dec 2026, main 7c6c47bac plus F455)

- `src/crm/ui/screens/Receipt.tsx` draws the white paper (`.print-sheet`) from `buildReceiptDoc()`
  (`src/crm/logic/receiptDoc.ts`), then a staff-only box and the buttons, both `no-print`.
- `buildReceiptDoc()` is used only by Receipt.tsx and tests. `discountWords()`, `payByLineOf()`, `termAsSold()` and
  `extensionWords()` of the same file are also used by the WhatsApp message (whatsapp.ts, F455): they do not change.
- A receipt is refused when it is larger than what its plan still owes (receiptRules.ts `overDueProblem`), but two desks that
  worked offline can still take too much (migration 0041; outbox.ts tells the desk "has now paid ₹N too much"). So paid can pass
  the total, and `unpaidForMembership()` then stops at 0.
- The gym's logo is loaded by `useGymLogoBrand()` in GymLogo.tsx each time a `<GymLogo>` mounts, and drawn in AppShell.tsx and
  BrandingScreen.tsx. A gym kept only in this browser has none.
- `.print-sheet` in index.css hides the rest of the page when printing; MettleUpReceipt.tsx and BusinessGrowth.tsx use it too.
- The pictures he picked from: lab branch lab/f470-receipt-looks, run 50980193160, look "d".
- The payment reference is optional for every way of paying. renewPay.ts `saidReceipt()` saves the word "UPI" as the reference of a
  renewal paid in the app. SellMembershipSheet.tsx has no box for cash and saves null; CollectPaymentSheet.tsx shows it always.

## Decisions

All words are exact. `{day}` is `formatDay()`, `{money}` is `formatINR()`.

- D1 Data. `ReceiptDoc` loses `particulars`, `particularLines` and `termTotalP` and gains `note` (trimmed), `methodWords` and
  `plan: ReceiptPlan | null` (null with no membership): `kind` 'plan' | 'pt'; `name` (null when empty or `IMPORTED_PLAN_NAME`);
  `from`, `to` (`formatDay` of `termAsSold`); `extensions` (`extensionWords`); `sessions` and `trainer` (PT only); `cancelled`;
  `priceP` = the membership's priceP + `discountP`; `discountP` = `discountOf(m)`: max(0, listPriceP − priceP), and 0 on an imported term (its
  list price is only the first price the sheet had for that plan name, not a price the gym gave a discount on); `joiningFeeP`; `totalP` = the membership's priceP +
  joiningFeeP; `otherPaidP` = the member's other payments on it that are not voided; `overpaidP` = max(0, all its payments that are
  not voided − totalP). `reference` becomes `{ label, value } | null` (D4).
- D2 Top: the cancelled banner first ("Cancelled: this receipt does not count", "Reason: {reason}", border 3 px, `role="alert"`); the
  logo (48 px) and the gym's name (h2); under it "Receipt {number} for {member}", or "Tax invoice {number} for {member}".
- D3 Payment card, green (`goodPaper` with a `goodLine` border). Title "Payment received" with a tick; the amount, 46 px; "{date}, by
  {method}" (cash "cash", upi "UPI", card "card", bank "bank transfer", an unknown value as it is; "other", which every imported payment has, says
  nothing: the date alone). Then
  `planMoney(doc)` (pure): null on a cancelled receipt, a cancelled plan or no plan; else `kind`, `paidP`, `totalP`, `dueP`, `title`, `lines`:
  - due: a bar (`paidP` / `totalP`, rounded down), under it "**{paidP}** paid of {totalP}" and "**{dueP} due** by {pay-by day}", or "at the
    front desk" with no pay-by day; opened on a later day also "This is the amount still due on {day}.";
  - paid: "Paid in full", and on a later day "Paid in full as on {day}";
  - over: "{overpaidP} was paid above the plan total" ("PT pack total") and "Please ask the front desk about it."; on a later day also
    "as on {day}".
  On a cancelled receipt the card is white with a red border, its title is "Payment cancelled" with no tick, and the amount is struck
  through.
- D4 `referenceOnReceipt(method, reference)` (pure): null when empty or only "UPI" in any case (rule 1); "Card ending" for exactly 4
  digits on a card payment (rule 2); else "Payment reference".
- D5 Membership card, white. Title "Membership" ("Personal training" for a PT pack); the plan's name, 24 px, left out when it has none;
  for a PT pack "{n} sessions, Trainer: {name}" ("1 session"); "Starts" and "Ends" with their dates and a dashed line between; after free days "Now ends {day}" (16 px) and
  each free extension on its line; "This plan was cancelled." ("This PT pack was cancelled."). No card with no plan: the payment card takes the whole width.
- D6 Details, a label over its value, 2 in a line on a phone and 4 on paper. `receiptFacts(doc)` (pure), in this order, each only when
  known: "Plan total" ("PT pack total"), with a discount or a joining fee as one sum on the whole line, or alone when this receipt is
  not the whole total and the payment card does not name it; "Paid on other receipts" (not on a cancelled receipt); "Not paid (plan cancelled)"; "Received by"; the reference (the whole line
  over 18 characters); "Member’s mobile"; "Note"; "Amount in words". The price has no name of its own, so the owner's own price is never
  "Plan price" (R-893).
- D7 Tax box, only for a gym with a GSTIN at the sale: title "GST included in the {money} received · SAC {code}"; "Taxable value",
  "CGST @ n%", "SGST @ n%", "Total received", with paise; "GSTIN" (the whole line), "Place of supply", "Reverse charge"; the tax note. On a cancelled
  invoice the title is "GST on this cancelled invoice", with no "Total received" and no note.
- D8 End: "{gym}, {address}" (`gymLine`: an address typed on several lines is joined with commas); "Phone: {phone}"; "Computer-generated receipt. Valid without a signature." ("Computer-generated tax
  invoice."); "Made with MettleUp". A tax invoice also has 28 px of room to sign over "For {gym}" and "Authorised signatory". A cancelled
  one never says "Valid without a signature" and has no signatory.
- D9 Logo: `<GymLogo>` gains `testId`, `borderColor` and `load` (default true); the paper passes `size={48}`, `testId="receipt-logo"`,
  `load={false}`: it reads the logo the header already loaded and never calls the server. Print waits for the picture, at most 1.5
  seconds. No logo, or one that fails to load: the name alone.
- D10 Look: Manrope, tabular figures, the `PAPER` colours of ReceiptPaper.tsx, the same hex values in the `.rcpt*` classes of
  src/index.css. `.rcpt` is the container; from 560 px of paper width the two cards stand side by side. Printed padding 0; a card
  never splits over two pages. Meaning is in words and lines, never only in a colour.
- D11 Files: the paper is `ReceiptPaper({ doc })` in src/crm/ui/ReceiptPaper.tsx. Receipt.tsx keeps the page header, the not-confirmed
  line, the staff box and the buttons, unchanged. The paper is English, as today; the page around it stays in the panel's language.
- D12 "Collect payment": the box shows only when `referenceLabel(method)` is not null, with that label (Hinglish through `t()`), and
  `referenceToSave(method, typed)` (pure, oneForm.ts) gives null for cash, also when a number was typed before (rule 3).

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| receiptDoc.ts buildReceiptDoc | the Receipt screen | still works: a receipt opened from Money, the member's page or the "Saved" step | test/crm/receiptDoc.test.ts, r893.test.ts, r893.payBy.test.ts, r978OneForm.test.ts; e2e/receipt.spec.mjs, collections.spec.mjs, money.spec.mjs |
| receiptDoc.ts shared words | the WhatsApp receipt | still works: the WhatsApp receipt | test/crm/f455ReceiptPlan.test.ts, whatsapp.test.ts; e2e/f455-receipt.spec.mjs |
| Receipt.tsx paper | the staff box; Print | still works: the staff box and "Went to" never print; still works: Print gives one page | test/crm/r978OneForm.test.ts; e2e/r978-uat.spec.mjs, r893-uat.spec.mjs; e2e/f470-receipt.spec.mjs |
| Receipt.tsx tax lines | a tax invoice | still works: a tax invoice | test/crm/receiptDoc.test.ts; e2e/gst.spec.mjs |
| CollectPaymentSheet.tsx reference box | collecting a due from Dues or the member's page | still works: Collect payment saves the money | test/crm/f470Receipt.test.ts; e2e/f470-receipt.spec.mjs, dues.spec.mjs, collections.spec.mjs, money.spec.mjs |
| oneForm.ts referenceLabel | Add member, Renew | none: only read | test/crm/r995Steps.test.ts |
| GymLogo.tsx | the panel's header and side menu; Branding | still works: the logo in the header and in Branding | e2e/r495-uat.spec.mjs; test/crm/headerLogo.test.ts |
| index.css (new classes, print) | the other two printed papers (the business report, the MettleUp receipt) | still works: the other two printed papers | e2e/growth.spec.mjs; the new classes start with .rcpt and change no old class |
| helpArticles.js 'money-and-receipts' | the help pages | still works: the help pages | deploy/panel/helpArticles.test.mjs |
| whatsNew.ts ADMIN_NEWS_PENDING | "What's new" after the deploy | none: a new entry | test/crm/whatsNew.test.ts |

## Who sees what

| Role | Sees | Can do |
| --- | --- | --- |
| Member | The new paper | Read, keep |
| Owner, staff | The new paper, the staff box, the buttons | Print, send on WhatsApp |
| Trainer | No receipts, as today | Nothing |

## Other side

| Action | Who must know | Their screen | How told | How fast |
| --- | --- | --- | --- | --- |
| Desk prints the receipt | Member | The paper or the PDF | By hand | At once |
| Member reads it | Nobody | none | none | none |

## Sources of truth and refresh

The payment, the plan, the member and the gym in the panel's snapshot; the logo from the header's logo store. No refresh change:
a save in Branding or a new payment redraws the paper at once, as the screen does today.

## Android and iPhone

Not an app change. The panel page reads the same in Chrome and Safari.
