# The member gets the real receipt on WhatsApp, by one private link (F484)

## Owner summary

**What you found** (23 Dec 2026): "it is really just text that is being sent over the WhatsApp. You have to realize that this is
being done on a Windows desktop, and it may be Mac for other people. So the WhatsApp that is being used is the WhatsApp either on
the web or on the desktop app."

**My view:** you are right. The two-card receipt never left the panel. A WhatsApp link can carry only words, so the words now carry one
private link, and the link opens the same two-card receipt in the member's browser. The desk taps the same button as today.

**What changes**
- Member: a short message with one link. No app and no sign-in. When money is due, the page has a UPI button on a phone, and a QR code on
  a computer. The UPI ID can be copied on both.
- Desk and owner: the same button on Windows, Mac, Android and iPhone. A small line under it says what the member gets.
- If the link cannot be made (no internet, or the database step is not live yet), the message is today's words. Nothing breaks.

**The message, now:**
> Hi Sita, we received your ₹1,000 on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042.
> Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027.
> ₹700 is still due on this plan. You can pay it by UPI when you open the receipt.
> Open your full receipt here: https://app.mettleup.fit/r#…
> Anyone with this link can see your receipt, so keep it private. It works until 18 Mar 2027.
> Thank you!
> – Iron Temple

**Safety:** the link holds a secret of 48 random characters. It opens only this one receipt. It ends after 90 days, or at once when the receipt or the
member's record is deleted, or the member's mobile number is changed. The desk cannot stop only one forwarded link. A cancelled receipt shows "Cancelled". A desk person who left can still open the links that they sent from their own WhatsApp, until day 90, the same as their old text messages.

| Who | What they see | What they can do |
| --- | --- | --- |
| Member, on any phone or computer | The two-card receipt from the link, and a pay part when money is due | Read, pay by UPI, print, save as PDF |
| Owner, desk | The same button, and one line that says what the member gets | Send, print, as before |
| Trainer | No receipts, as before | Nothing |
| A stranger with a wrong or ended link | "This receipt link does not work" and what to do next | Ask the gym |

| Action | What arrives, on which device | How fast |
| --- | --- | --- |
| Desk sends the receipt from any computer or phone | One WhatsApp message with a link, on the member's phone | 5 seconds after the desk presses Send in WhatsApp |
| Member opens the link | The two-card receipt in their browser | Under 3 seconds |
| Member pays by UPI from the page | Money in the gym's UPI account. The panel is NOT told: the member shows the payment, and the desk adds it | The receipt shows it 2 seconds after it is opened again |

**What looks different from the receipt you approved:** the two cards are the same part of the code. New around them: the pay part, a "Print or save as
PDF" button, one small line about the link, and the short messages for a link that does not work. A cancelled receipt leaves out the desk's reason. You see real
pictures of these before they go live.

One question for you: some lines leave the WhatsApp message, because the receipt page shows them (who took the money, discount, plan total, "pay the rest by", the UPI link). Is that right? My pick: yes. Answered: "All A" (Aakash, 24 Dec 2026, 20:09 IST, the 8 PM report): the short message with the link. The live step of 0177 gets its own yes.

## Mentor view

- Right problem: yes. Most members never stand at the desk's screen, and most gyms do not print. WhatsApp is how the receipt really
  reaches them, so the new design was worth little without this.
- Simpler way: a picture pasted by the desk (B) needs no server, but it adds a step on every sale, works differently on each device, and
  cannot take a payment or show a later cancel. An automatic send from MettleUp's own number costs money for each message. A link costs ₹0.
- Do not build: a PDF file, "the member opened it" ticks, a list of links, a setting for the days, an "I have paid" button (a plain UPI "I have paid" is not
  proof: your decision of 21 Dec, R-1113), a Hindi receipt.
- Cost and risk: a public page with a member's name, mobile number and money. That is why this is a Full lane change with a threat list.
- My recommendation: build it as planned here.

## Root cause

**What he saw:** "Send on WhatsApp" opens a chat with typed text. The two-card receipt he picked never reaches the member.

**First stage that could have caught it: stage 2, the plan** (the tables "Who sees what" and "Other side"). Stage 1 asked whether the look was the right
problem; it has no question about how the receipt travels. The plan has that question, and answered it wrongly:
- receipt-payment-first, proposal: "Member | The new receipt, on paper, as a PDF or on the desk's screen | Read it, keep it" and "Other side: none new. The
  member reads the paper; nobody else must act." Its "Out of scope" starts with "The WhatsApp message (F455)".
- receipt-payment-first, design: "Desk prints the receipt | Member | The paper or the PDF | By hand | At once".
- receipt-shows-plan, design: "Desk sends the receipt | Member | WhatsApp chat | WhatsApp | When the desk taps Send". True, but it does not say that only
  typed words arrive.
- The old tests let it pass because they checked the plan's words: `e2e/f455-receipt.spec.mjs` reads the typed text out of the WhatsApp link and is happy with it;
  `e2e/f470-receipt.spec.mjs` looks only at the page inside the panel. Neither opens anything as the member.
- The critic read both plans for amounts and cases (review.md); no line of its brief asks what the member holds in their hand.
- Stage 10, the report to him: it said "the receipt is live" and did not say that WhatsApp stays text.

**Why it missed:** no rule. The table asks who must know, which screen, how told and how fast. It does not ask WHAT arrives, on WHICH device, or from which
devices it is sent. So a true but empty answer ("WhatsApp chat") passed. Two changes (F455 the message, F470 the page) each named the other as out of scope, and nobody
owned the gap between them.

**Type:** OTHER-SIDE-NOT-ASKED (gap register, 23 Dec 2026). Same table, third time in 5 days: OTHER-SIDE-NOT-LIVE (19 Dec) and OTHER-SIDE-TIMING-PER-STATE
(21 Dec). So the table itself changes; a reminder is not enough.

**Fix to the stage, for the whole type (needs his yes, one line; it replaces the old "Other side" line in openspec/config.yaml, so nothing grows; the guard that already
reads this table looks for the new column):**
> "An 'Other side' table: one row per action and state: who must know | what arrives, on which device | sent from which devices | how told | how fast (a number of
> seconds, never 'at once' or 'as today'). If the thing we design does not arrive there, the owner summary says so in its first lines. At least 2 rows, or 'none: <reason>'."

**Proof on the old case (replay, 23 Dec 2026):** the new line's two tests (a column "what arrives", and a number of seconds in every "how fast" cell) were run on the two old
plans and on this one. Result:
> receipt-payment-first: REFUSED: no column "what arrives, on which device"; "Desk prints the receipt": how fast says "At once"
> receipt-shows-plan: REFUSED: no column "what arrives, on which device"; "Desk sends the receipt": how fast says "When the desk taps Send"
> receipt-link-on-whatsapp: PASS (8 rows)

This was a small script with the two tests, run on the three design files; the guard itself changes only after his yes. With the new column, the F470 plan would have had to write "typed words only" beside
"Member", and the owner summary would have said it first.

**Same type elsewhere:** the design's table "Every place that sends or shows a receipt" lists each one. The member card ("Send on WhatsApp" in the member's card) also cannot carry its
picture, but that screen tells the desk so and gives the steps; it is not this gap.

## Agreed-behaviour lock

| His words or decision | Where | Kept as |
| --- | --- | --- |
| "it is really just text that is being sent over the WhatsApp" ... "Windows desktop, and it may be Mac for other people" | F484, 23 Dec 2026 | The link works the same from WhatsApp Web, the Windows and Mac apps, Android and iPhone |
| "The member gets the two-card receipt itself ... The pay link must work for the member too." | F484 row | The page and its pay part |
| Pick A: "one private link that opens the receipt, no extra step for the desk" | START-HERE.md part 7 ("take the pick"), with his yes of 23 Dec 17:23 | One link, one tap |
| "I like the first one, the 2 cards thingy" | F470, 22 Dec 2026 | The same component draws the page |
| The receipt message answers "when does my plan end?" | F455, 22 Dec 2026 | The plan line stays in the message |
| Who took the money is named (UAT U-A1); GST only with a GSTIN (R-836, R-55); discount shown, its reason never (R-893); staff box and "Went to" never leave the desk (R-978, R-995) | Earlier changes | All stay true on the page |
| A plain UPI "I have paid" is not proof (R-1113, 21 Dec 2026, "Yes, desk only") | wrangler notes | No such button; the desk adds the payment |
| No member record of a real gym is read by us | MettleUp rules | Live proof only on the test gym Crispy Curves |

## What Changes

- Database, one step (0177): one small table with scrambled link codes, and two functions: make a link (desk), open a link (the page).
- Panel Worker: the page `/r` and the call `/api/receipt`.
- Panel: "Send on WhatsApp" on the receipt and on the "Saved" step makes the link first, with today's words as the way back.
- A new public page that draws the approved receipt, the pay part and the messages.
- Privacy notice (English and Hindi), help article, "What's new", system map.

## Out of scope

Receipts for what a gym pays MettleUp (they are printed, never sent), shop orders (they have no receipt), real card payments (F79), an automatic send, the member app, the
link host join.mettleup.fit, tracker rows F480 to F483.

## Removals (part of pick A; listed so that he can object)

These lines leave the WhatsApp message and are on the page that the link opens. Today's long message stays as the way back when there is no link.

| Line in the message now | New place |
| --- | --- |
| "Received by Ramesh" | Details on the receipt |
| Free days, one line each | Membership card; the message keeps "It now ends on {day}" |
| Discount, joining fee, plan total | Details on the receipt |
| "You have paid for this plan in full", "was paid above the plan total" | Payment card |
| "Pay the rest by {day}" | Payment card |
| The upi:// link and "Pay ₹N on UPI to {ID}" | The pay part of the page; for other plans the UPI ID stays in the message |

## Capabilities

- receipt-link (new): the private link and the page it opens.
- receipt-message: the WhatsApp message of a receipt.

## Impact

supabase: migration 0177, its test, security.sql. deploy/panel: receiptLink.js (new), worker.js, helpArticles.js. apps/dashboard: receipt.html and src/receipt (new page), the message, the two
senders, the logo part, sw.js, vite.config.ts, hinglish.ts, whatsNew.ts. docs/legal: the privacy notice. docs/system-map. No D1 change (0022 stays free). No app release.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: his test
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Critic review: goldfish-critic, 23 Dec 2026, 17 findings (2 serious for privacy, 8 that block the build): all answered in review.md. The privacy and promises critic (goldfish-promises), 23 Dec 2026: 12 findings, all answered in review.md
- Preview: no: it changes the admin panel and a web page, not the Android app
- No new design: the receipt is the approved two-card receipt with the same part of the code. New around it, not yet approved: the pay-by-UPI part, Print or save as PDF, and the dead-link messages. He sees real pictures of them from lab/ first; nothing goes to land/ before his yes. (Text decided by the main manager, 23 Dec 2026, 18:31 IST; this is not his approval of the new parts)
- Pictures seen and his words: "4A" = build the receipt link as in the last picture (24 Dec 2026, 09:19 IST, through the main manager)
- Removed message lines: his words, date, time: not yet (line of the Admin lane in READY-FOR-MY-YES.md). Code of task 3.4 is written only on lab/ for the pictures; nothing goes to land/ before his words stand here
- Needs his own yes later: the live database step 0177; the panel deploy; the new "Other side" line in openspec/config.yaml
