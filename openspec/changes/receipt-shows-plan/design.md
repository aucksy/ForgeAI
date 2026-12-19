# Design: receipt shows the plan (F455)

## How it works today (code facts, 19 Dec 2026)

- `receiptMessage(p, memberName, gym, stillDueP)` in apps/dashboard/src/crm/logic/whatsapp.ts makes the message.
- Callers: `journeyDone()` in src/crm/logic/memberJourney.ts (the "Saved" note, JoinedNote.tsx) has
  `sold.membership`; the Receipt screen (src/crm/ui/screens/Receipt.tsx, `waHref`) finds the membership from
  `payment.membershipId`.
- The printed receipt (`buildReceiptDoc()` in src/crm/logic/receiptDoc.ts) already prints the dates as sold
  (`termAsSold()`), each extension (`extensionWords()`) and the joining fee.

## Decisions

- D1 `receiptMessage()` gets a 5th optional parameter `membership?: Membership | null`. Absent or null: today's text.
- D2 The plan line: `Your plan: ${planName}, ${formatDay(sold.startsOn)} to ${formatDay(sold.endsOn)}.` where
  `sold = termAsSold(membership)`; then one line per `sold.extensions` with `extensionWords()`.
- D3 The total line: `total = priceP + joiningFeeP`. With a fee: `Plan total: ${formatINR(total)} (${formatINR(priceP)}
  plan + ${formatINR(joiningFeeP)} joining fee).` Without: `Plan total: ${formatINR(priceP)}.`
- D4 Order: first line (today), plan line, extension lines, total line, still-due lines (today), sign line (today).
- D5 No discount line; no Hindi copy (none today).

## Words (member-words rules)

"Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027." / "Plan total: ₹1,700 (₹1,200 plan + ₹500 joining fee)." /
"Plan total: ₹1,200." Short, digits, the plan's own name, no inside words.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| whatsapp.ts receiptMessage | Receipt screen, "Saved" note | still works: a full payment; still works: a part payment | test/crm/whatsapp.test.ts, uatMoney.test.ts, launchFixes.test.ts |
| memberJourney.ts journeyDone | JoinedNote.tsx after add or sale | still works: the "Saved" note | test/crm/r978OneForm.test.ts |
| Receipt.tsx waHref | Collections → receipt | still works: the printed receipt | test/crm/receiptDoc tests (unchanged) |
| helpArticles.js receipts article | help pages | the article names the plan line | grep |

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

The membership in the panel's snapshot (the same one the printed receipt reads). No refresh change.

## Android and iPhone

Not an app change. The message reads the same on every phone.
