# Receipt shows the plan (F455)

## Owner summary

**What you asked** (19 Dec 2026, R-1103 #8): "the receipt we are sending to the user, should we add the plan details
that they have? ... You tell me if it's gonna be worth it."

**My view:** yes, it is worth it. It costs little: about 20 lines of code and the words. It answers "when does my plan
end?" before the member asks the desk. The printed receipt already shows the plan, so the WhatsApp message only has to
say the same thing.

**What changes:**
- Member: the WhatsApp receipt from the desk now names the plan, its dates and the plan total.
- Owner and staff: nothing new to do. "Send receipt on WhatsApp" sends the longer message.

**Before:**
> Hi Sita, we received your ₹1,700 on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042. Received by Ramesh. Thank you!

**After:**
> Hi Sita, we received your ₹1,700 on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042. Received by Ramesh. Thank you!
> Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027.
> Plan total: ₹1,700 (₹1,200 plan + ₹500 joining fee).

| Who | What they see | What they can do |
| --- | --- | --- |
| Member | The receipt message with the plan line and the plan total | Read it; nothing to tap |
| Owner, staff | The same text in WhatsApp before they send it | Send it, as today |
| Trainer | Nothing (trainers do not take money) | Nothing |

Other side: none new. The member reads the message in WhatsApp; nobody else must act.

Design board: none. Only the words of a message change.

Questions: none. I decided this (main chat, 19 Dec 2026: "I decide this; it needs no question to him").

## Mentor view

- Right problem: yes. A member's first question after paying is "until when?". Today they must find the printed
  receipt or ask the desk.
- Simpler way: reuse the printed receipt's own lines (receiptDoc.ts), so the message and the printed receipt never
  disagree.
- Do not build: the discount line (a discount is the gym's business; the printed receipt keeps it), a Hindi copy (the
  receipt message has no Hindi copy today), and an automatic send (the desk still taps Send).
- Risk: a wrong date or total on a money message. The test set covers part payments, no joining fee, a free
  extension and a payment with no plan.

## Agreed-behaviour lock

- "the printed receipt stays the record" (whatsapp.ts, receiptMessage note): unchanged.
- Who took the money is named when known (UAT U-A1, 17 Oct 2026): unchanged.
- A part payment's message says what is still due, with the UPI ID and pay link (launch audit, 3 Nov 2026): unchanged.
- The printed receipt shows the dates as sold and each free extension on its own line (receiptDoc.ts): the message
  follows the same rule.

## What Changes

- `receiptMessage()` gains an optional membership. When given, it adds "Your plan: {plan}, {from} to {to}." (dates as
  sold), one line per free extension (the printed receipt's words), and "Plan total: {total} ({price} plan +
  {fee} joining fee)." or "Plan total: {price}." with no joining fee.
- The 2 callers (the Receipt screen and the "Saved" note after an add or a sale) pass the payment's membership.

## Out of scope

The printed receipt, the online payment path, Hindi, the member app, the discount line.

## Removals (his yes needed first)

None. Nothing users see goes away.

## Capabilities

- receipt-message (new): what the WhatsApp receipt says.

## Impact

apps/dashboard: src/crm/logic/whatsapp.ts, src/crm/logic/memberJourney.ts, src/crm/ui/screens/Receipt.tsx, and the
tests that name receiptMessage. deploy/panel/helpArticles.js (the receipts article). No server, no database, no app
release.

## Gate

- Lane: Full (money: a message that states amounts)
- Chat: local_2181c11d (planning side session of local_3a80703d)
- Source: his test (combined Preview app, 19 Dec 2026, R-1103 #8)
- Critic review: review.md (goldfish-critic, 19 Dec 2026)
- Preview: no: it changes only the admin panel, not the Android app
- No new design: only the words of the WhatsApp receipt change; before and after words are in the owner summary
