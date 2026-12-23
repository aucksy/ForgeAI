# Design: receipt shows the plan (F455)

## How it works today (code facts, 19 Dec 2026)

- `receiptMessage(p, memberName, gym, stillDueP)` in apps/dashboard/src/crm/logic/whatsapp.ts makes the message. The
  still-due line shows only when the gym has a UPI ID (whatsapp.ts:280-283; upiPay.ts:77 gives no pay lines without
  one).
- Callers: `journeyDone()` in src/crm/logic/memberJourney.ts (the "Saved" step, JoinedNote.tsx:77 and :143, also used
  by Approve on a request paid online, MemberFormSheet.tsx:329-330) has `sold.membership`; the Receipt screen
  (src/crm/ui/screens/Receipt.tsx `waHref`) finds the membership from `payment.membershipId`. Both pass the member's
  WHOLE debt as of today (`outstandingP`), not this plan's (open gap FN-L5-panel-screens-2-03 in
  docs/system-map/AUDIT-REPORT.md).
- The printed receipt (`buildReceiptDoc()` in src/crm/logic/receiptDoc.ts) prints the dates as sold (`termAsSold()`),
  each extension (`extensionWords()`, no full stop), the joining fee, the discount ("Plan price ₹1,500, discount
  ₹300", or "Price before discount" for the owner's own price), this plan's balance (`unpaidForMembership()`) and the
  pay-by line (`payByLineOf()`, not exported).
- A PT pack is a membership (pt.ts `isPtMembership()`); every new payment names a membership (local.ts:802). Imported
  plans are named "Imported plan" (importTerms.ts:118). A membership can be `cancelled`.
- The approved R-893 board (docs/designs/R-893.md row 9) planned the discount and the pay-by day for this message.

## Decisions

- D1 `receiptMessage()` gets a 5th optional parameter `extra?: { membership: Membership | null; memberPayments:
  readonly Payment[] }`. Absent, or membership null: today's text, except D8.
- D2 The plan line, with `sold = termAsSold(membership)` and `{from} to {to}` = `formatDay(sold.startsOn)` to
  `formatDay(sold.endsOn)`:
  - a cancelled membership: only "This plan was cancelled." (no total, no plan balance, no pay-by line);
  - a PT pack (`isPtMembership`): "Your PT pack: {planName}, {from} to {to}.";
  - planName "Imported plan" or empty: "Your plan: {from} to {to}.";
  - otherwise: "Your plan: {planName}, {from} to {to}.".
- D3 One line per `sold.extensions` with `extensionWords()`, plus a full stop when it has none.
- D4 The discount line, only when `listPriceP > priceP`: the printed receipt's words with a full stop
  ("Plan price ₹1,500, discount ₹300." or "Price before discount ₹1,500, discount ₹300.").
- D5 The total line: with a fee "Plan total: {price + fee} ({price} for the plan + {fee} joining fee)."; without
  "Plan total: {price}.".
- D6 This plan's balance `planDue = unpaidForMembership(membership, memberPayments)` (as the printed receipt). If
  planDue > 0: "{planDue} is still due on this plan." and, when there is one, the pay-by line with a full stop
  (export `payByLineOf()` from receiptDoc.ts for this).
- D7 Other dues: `other = stillDueP - planDue`. If other > 0: "Other dues: {other}.".
- D8 Any debt with no membership: "{stillDueP} is still due." now shows even with no UPI ID (today it shows only with
  one). The UPI pay lines stay as today, for the whole `stillDueP`, only with a UPI ID.
- D9 Order: first line (today's, without "Thank you!"), plan line, extension lines, discount line, total line, plan
  due + pay-by, other dues, UPI pay lines, "Thank you!", sign line.

## Words (member-words rules)

"Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027." / "Your PT pack: PT 12 sessions, 19 Dec 2026 to 18 Feb 2027." /
"This plan was cancelled." / "Plan total: ₹1,700 (₹1,200 for the plan + ₹500 joining fee)." / "Plan total: ₹1,200." /
"₹700 is still due on this plan." / "Pay the rest by Sat, 26 Dec 2026." / "Other dues: ₹800." / "Thank you!"

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| whatsapp.ts receiptMessage | Receipt screen, "Saved" step | still works: a full payment on the Receipt screen; still works: the "Saved" step | test/crm/f455ReceiptPlan.test.ts, whatsapp.test.ts, uatMoney.test.ts, launchFixes.test.ts; e2e/f455-receipt.spec.mjs (a) Receipt screen, (c) "Saved" step |
| memberJourney.ts journeyDone | JoinedNote.tsx after add or sale; Approve on a request paid online | still works: the "Saved" step (JoinedNote.tsx, after an add with a plan); still works: Approve on an online payment | test/crm/r978OneForm.test.ts; e2e/f455-receipt.spec.mjs (c); e2e/joinpay-uat.spec.mjs R-528 (Approve) |
| Receipt.tsx waHref | Collections → receipt; receipts of pay-link payments | still works: the printed receipt; still works: a pay-link receipt | e2e/f455-receipt.spec.mjs |
| receiptDoc.ts payByLineOf (exported) | printed receipt | still works: the printed receipt | existing receiptDoc tests |
| helpArticles.js 'money-and-receipts' | help pages | still works: the help pages (the money article opens and names the plan lines) | deploy/panel/helpArticles.test.mjs, helpPages.test.mjs |
| whatsNew.ts ADMIN_NEWS_PENDING | panel "What's new" after the deploy | none (new entry) | grep |
| docs/system-map | next plans | none: a note for planners; the gap FN-L5-panel-screens-2-03 is marked fixed for the message | grep |

## Who sees what

| Role | Sees | Can do |
| --- | --- | --- |
| Member | The longer receipt message | Read |
| Owner, staff | The text in WhatsApp before sending | Send |

## Other side

| Action | Who must know | Their screen | How told | How fast |
| --- | --- | --- | --- | --- |
| Desk sends the receipt | Member | WhatsApp chat | WhatsApp | When the desk taps Send |
| Member reads it | Nobody | none | none | none |

## Sources of truth and refresh

The membership and payments in the panel's snapshot (the same ones the printed receipt reads). No refresh change.

## Android and iPhone

Not an app change. The message reads the same on every phone.
