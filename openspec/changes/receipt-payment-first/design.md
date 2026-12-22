# Design: the receipt shows the payment first (F470)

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
- REJECTED by the owner (22 Dec 2026), see proposal.md. The old pictures: lab branch lab/f470-receipt-looks, run 50970220724, option "a".

## Decisions

All words are exact. `{day}` is `formatDay()`, `{money}` is `formatINR()`.

- D1 Data. `ReceiptDoc` loses `particulars`, `particularLines` and `termTotalP` and gains `note: string | null` (the payment's
  note, trimmed) and `plan: ReceiptPlan | null` (null with no membership):
  `kind` 'plan' | 'pt' (`isPtMembership`); `name` (trimmed planName; empty or `IMPORTED_PLAN_NAME` gives "Membership", or
  "PT pack" for a PT pack); `from`, `to` (`formatDay` of `termAsSold`); `extensions` (`extensionWords`); `sessions` (`ptTotal`, PT only);
  `trainer` (PT only, trimmed); `cancelled`; `priceP` = max(listPriceP, priceP); `priceLabel`; `discountP` = max(0, listPriceP - priceP);
  `joiningFeeP`; `totalP` = priceP of the membership + joiningFeeP; `otherPaidP` = the sum of the member's payments on this
  membership that are not voided and are not this payment; `overpaidP` = max(0, all payments on it that are not voided − totalP).
  It also gains `methodWords`, the method inside a sentence (D6); `method` stays the label.
- D2 `priceLabel`: with `ownPrice` "Price before discount" when there is a discount, else "Price"; otherwise "Plan price", or
  "PT pack price" for a PT pack.
- D3 `receiptSum(doc)` (pure, in receiptDoc.ts) gives the rows of the sum, in this order, each `{ key, label, amountP, sign?, tone? }`:
  1. only when there is a discount or a joining fee: `priceLabel`; "Discount" with sign "−"; "Joining fee (one time)" with sign "+";
  2. "Plan total" / "PT pack total" (tone sum);
  3. "Paid on this receipt" (not on a cancelled receipt);
  4. "Paid on other receipts" (only when more than 0);
  5. the end row (tone last): "Still due on {balanceAsOn day}" with `balanceP`; on a cancelled plan "Not paid (plan cancelled)" with
     `balanceP`, and no end row when that is 0. When `overpaidP` is more than 0 the end row is "Paid above the plan total"
     ("Paid above the PT pack total") with `overpaidP`.
  With no membership it gives one row (tone last): "Payment received" with the amount, and the section's title is "Payment".
  The rule the tests hold, on a receipt that counts: total − this − other = the end row (minus `overpaidP` when overpaid; 0 when
  a cancelled plan has no end row). On a cancelled receipt: total − other = the end row.
- D4 Order of the paper: cancelled banner; gym; number line; payment; due box; "Plan details" beside "How the total is made" (one
  under the other on a phone); tax box; small lines; end of the paper.
- D5 Gym: the logo tile (56 px high), the name (h2), the address, "Phone: {phone}", then "GSTIN: {gstin}" and "Place of supply:
  {place} · Reverse charge: No" as today. Number line: "{Payment receipt|Tax invoice} **{number}**" left, the date right.
- D6 Payment: the amount, 34 px (44 px on paper); "Received from {name}"; "Paid on {date} by {method}." and, when known, " Received by
  {staff name}."; the amount in words. Method inside the sentence: cash "by cash", upi "by UPI", card "by card", bank "by bank
  transfer", other "by another method", any unknown value as it is. This sentence is one element. On a tax invoice the label
  "Total received" sits above the amount. On a cancelled receipt: no such label; the amount and its words are struck through; the
  lines say "Was received from {name}" and "It was entered as paid on {date} by {method}." with " Received by {staff name}.".
- D7 Due box, 16 px under the payment. `dueBox(doc)` (pure, in receiptDoc.ts) gives `{ kind: 'due' | 'paid' | 'over', title, lines }`
  or null: null on a cancelled receipt, a cancelled plan or a payment with no plan. "this plan" is "this PT pack" for a PT pack.
  - overpaid: "**{overpaidP} was paid above the plan total**" ("PT pack total"), then "Please ask the front desk about it.";
  - still due: "**{money} is still due on this plan**", then "{payByLine}." or, with no pay-by day, "Please pay it at the front desk."; when
    `balanceAsOn` is not `paidOn`, also "This is the amount still due on {balanceAsOn day}.";
  - nothing due: "Paid in full. Nothing is due on this plan."; when `balanceAsOn` is not `paidOn`: "Paid in full as on
    {balanceAsOn day}. Nothing is due on this plan."
- D8 "Plan details" ("PT pack details"): "Plan name" ("PT pack name"), "Sessions", "Trainer", "Starts on", "Ends on"; then each
  extension on its own line; then "This plan was cancelled." ("This PT pack was cancelled."). A label never breaks into two lines;
  its value wraps.
- D9 Tax box, only for a gym with a GSTIN at the sale: title "GST included in the {money} received" and " · SAC {code}"; "Taxable
  value", "CGST @ n%", "SGST @ n%" with paise; under the box the tax note as today. The title names the amount because the sum
  above ends in the plan's total, not in this payment. On a cancelled invoice the title is "GST on this cancelled invoice" and
  the tax note is not shown.
- D10 Small lines, each on its own line and only when known: "Member’s mobile: {phone}", "Payment reference: {reference}", "Note:
  {note}". End of the paper: left "Computer-generated receipt. Valid without a signature." ("Computer-generated tax invoice." for
  a tax invoice), right "For {gym}" (a tax invoice: 28 px of room to sign above it, and "Authorised signatory" under it); under
  both "Made with MettleUp". On a cancelled receipt: "Computer-generated receipt." or "Computer-generated tax invoice.", no "For
  {gym}" and no signatory; "Made with MettleUp" stays.
- D11 Cancelled banner, first on the paper: "Cancelled: this receipt does not count" and "Reason: {reason}"; border 3 px and words,
  so black and white says the same; `role="alert"`, `print-exact`.
- D12 Logo: `<GymLogo>` gains `testId?: string` (default "header-logo") and `borderColor?: string` (default the theme's border); the
  paper passes `size={56}`, `testId="receipt-logo"`, `borderColor="#D8DBE2"`, and `load={false}` (new, default true): it reads the
  logo the header already loaded and never calls the server. Print waits for the logo picture, at most 1.5 seconds, and prints at
  once when it is ready or there is none. The paper is `print-exact`, so the tile behind a white logo prints. No
  logo, or a logo that fails to load: the name alone.
- D13 Look: Manrope, tabular figures, inks #101014 and #4A4F5C on white, rules #D8DBE2, cancelled #C0392B. All styles are classes
  `.rcpt*` in src/index.css (no style tag). `.rcpt` (the paper) is the container (`container-type: inline-size`); the rules inside
  the query change only its children (`.rcpt-in`, `.rcpt-cols`, `.rcpt-big`). Two columns from 560 px of paper width; a browser with no
  container queries shows one column. Printed padding 0 (the page margin is 14 mm); a section never splits over two pages.
- D14 Files: the paper is `ReceiptPaper({ doc })` in src/crm/ui/ReceiptPaper.tsx, with the `PAPER` inks (`ink`, `inkSoft`, `rule`,
  `void`) exported there and used by index.css as the same hex values. Receipt.tsx keeps the page header, the not-confirmed line,
  the staff box and the buttons, unchanged.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| receiptDoc.ts buildReceiptDoc | the Receipt screen | still works: a receipt opened from Money, the member's page or the "Saved" step | test/crm/receiptDoc.test.ts, r893.test.ts, r893.payBy.test.ts, r978OneForm.test.ts; e2e/receipt.spec.mjs, collections.spec.mjs, money.spec.mjs |
| receiptDoc.ts shared words | the WhatsApp receipt | still works: the WhatsApp receipt | test/crm/f455ReceiptPlan.test.ts, whatsapp.test.ts; e2e/f455-receipt.spec.mjs |
| Receipt.tsx paper | the staff box; Print | still works: the staff box and "Went to" never print; still works: Print gives one page | test/crm/r978OneForm.test.ts; e2e/r978-uat.spec.mjs, r893-uat.spec.mjs; e2e/f470-receipt.spec.mjs |
| Receipt.tsx tax lines | a tax invoice | still works: a tax invoice | test/crm/receiptDoc.test.ts; e2e/gst.spec.mjs |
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
