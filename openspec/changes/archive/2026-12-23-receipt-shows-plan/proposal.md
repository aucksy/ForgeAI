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
> Hi Sita, we received your ₹1,000 on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042. Received by Ramesh.
> Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027.
> Plan total: ₹1,700 (₹1,200 for the plan + ₹500 joining fee).
> ₹700 is still due on this plan.
> Pay the rest by Sat, 26 Dec 2026.
> Thank you!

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
- The discount and the pay-by day follow the printed receipt and the approved R-893 board (row 9), so both copies
  agree. Do not build: a Hindi copy (the receipt message has none today) or an automatic send.
- Risk: a wrong date or total on a money message. Today the message's "still due" is the member's whole debt, so
  next to a plan total it would disagree with the printed receipt (critic SERIOUS 1). The message now says this
  plan's due and other dues apart. Tests cover part payments, older dues, no UPI ID, discounts, extensions, PT packs,
  cancelled and imported plans.

## Agreed-behaviour lock

- "the printed receipt stays the record" (whatsapp.ts, receiptMessage note): unchanged.
- Who took the money is named when known (UAT U-A1, 17 Oct 2026): unchanged.
- A part payment's message says what is still due, with the UPI ID and pay link (launch audit, 3 Nov 2026): unchanged.
- The printed receipt shows the dates as sold and each free extension on its own line (receiptDoc.ts): the message
  follows the same rule.
- R-893 approved board (docs/designs/R-893.md row 9): the discount and the pay-by day in this message.

## What Changes

- `receiptMessage()` gains the payment's membership and the member's payments, and adds the lines of design D2-D9:
  the plan (or PT pack, cancelled, imported), extensions, discount, plan total, this plan's due with the pay-by day,
  and other dues. "₹X is still due." now shows even with no gym UPI ID.
- The callers (the Receipt screen and the "Saved" step, which Approve on an online payment also uses) pass them.

## Out of scope

The printed receipt itself, Hindi, the member app.

## Removals (his yes needed first)

None. Nothing users see goes away.

## Capabilities

- receipt-message (new): what the WhatsApp receipt says.

## Impact

apps/dashboard: src/crm/logic/whatsapp.ts, receiptDoc.ts (one export), memberJourney.ts, ui/JoinedNote.tsx,
ui/screens/Receipt.tsx, whatsNew.ts, the tests that name receiptMessage, a new e2e. deploy/panel/helpArticles.js
('money-and-receipts'). docs/system-map/AUDIT-REPORT.md (FN-L5-panel-screens-2-03). No server, no database, no app
release.

## Gate

- Lane: Full (money: a message that states amounts)
- Chat: 4df7ca77-4438-4cba-a84b-6c5e41673782 (local_5f7887cf, build chat, 22 Dec 2026; planned in local_2181c11d)
- Owner yes: "We got to put that live too. And if there's no design or no build yet, then let's build it." (22 Dec 2026, about 09:15 IST, typed in chat eec228c8-e94a-48f6-8dff-0b7f449d46f0: the yes to build it and to put it live)
- Source: new work (an idea he asked about on 19 Dec 2026, R-1103 #8)
- Checked against main on 22 Dec 2026 (57d73b50b): the message, its two callers and the printed receipt are as the design says; no plan change
- Critic review: review.md (goldfish-critic, 19 Dec 2026): 1 SERIOUS, 2 A, 5 B, 3 C; all fixed in the plan
- Wording owner: mine (main chat, 19 Dec 2026: "I decide this; it needs no question to him")
- Preview: no: it changes only the admin panel, not the Android app
- No new design: only the words of the WhatsApp receipt change; before and after words are in the owner summary
