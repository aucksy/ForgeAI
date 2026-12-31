# Proposal: buying MettleUp Plus is safe (card R-870, family R-633, tracker F56)

## Owner summary

**What you asked (29 Dec 2026, 15:30).** "Yes, can you get that Google Payments started? And what were the pricing we
decided? Monthly, yearly, and for life?" Prices: 99 rupees a month, 599 a year, 2,499 once for life (your words, 31 Dec 2026; before that 149 and 999).

**My view, in 3 lines.**
1. Right order. Buying is built since November, but a second check found 5 faults. We repair them before anybody can pay.
2. Each fault is about one thing: a person paid, and the app does not know it, or gives it to the wrong account.
3. Buying stays off. No button changes with this work. On 31 Dec 2026 you gave new prices; they came in with task 5.7.

**What changes for each role.** Nobody sees anything until you say "payments live". From that day:
- Member who paid, with a slow Google Play: Plus stays open. Today Plus would close.
- Member who paid on another phone, while our server is away: the page says "We could not check… Try again". Today it shows the 3
  prices, and the member can pay two times.
- Member with a payment that waits: "I already paid" says that it waits. Today the 3 prices come back.
- Member who deletes the account with a running Google plan: the question says that Google goes on. Today only iPhone says it.
- Second MettleUp account on the same Google account: the page says to whom Plus belongs and offers "Write to us". Today the
  page says "We are checking your payment" for ever.
- Member who pays: Plus goes to the account that paid, always. Today the first account that asks can get it.
- Member who starts a change of plan and does not pay for it: the old paid plan stays. Today it closes on other phones.
- Gym owner, staff, trainer and HQ: nothing changes.

**Who sees what** (full table in design.md).

| Who | Sees on the Plan page, with buying on |
| --- | --- |
| Paid, Google Play is slow | "You have MettleUp Plus", every feature open |
| Signed in to another MettleUp account on the same Google account | The line below and "Write to us", no buy buttons |
| We could not check | "We could not check if you already have MettleUp Plus…" and "Try again", no buy buttons |
| A payment waits | "Your payment is still waiting at Google Play…", no buy buttons |
| Never paid | The 3 prices, as built |

**Other side** (full table in design.md).

| Action | Who must know | How |
| --- | --- | --- |
| A member pays | Our server | Google tells it, and the app tells it, within seconds |
| Google gives the money back | The member's app | At the next check: when the app opens, or within one hour in use |
| "Write to us" | The MettleUp team | The present Help and feedback page |

**Words.** New on Android: "This Google account's MettleUp Plus belongs to another MettleUp account. Sign in to that account, or
write to us from Settings > Help." It is your approved iPhone line with "Google account" in it. New button: "Write to us".
New on both phones: "We could not check if you already have MettleUp Plus. Try again before you buy, so you do not pay two times." with
"Try again". New on both phones, when the payment waits on another phone: "A payment for MettleUp Plus is still waiting. Plus opens when
it goes through." New in the delete question for a plan from Google: "Deleting your account does not stop your Google Play subscription. Cancel it in
Google Play, or Google keeps charging you." These words wait on your list for "payments live".

**NOT in this plan: a link "Manage your plan in Google Play".** Google's guide says an app that sells a subscription should have
it. A member whose gym starts to give Plus also needs a line that says to cancel the paid plan. Both are new on the page, so
they need your yes. I put them in the list for "payments live".
**NOT in this plan: 4 faults in the pay links of gyms.** They are in the gym panel (R-702, Admin).

**Time and money.** 0 rupees. One database file and one server part go live later, each with your own yes.

**Questions:** none. Two accounts on one Google account: one purchase is for one MettleUp account. Google's rule says the same.

## Mentor view

- Right problem: yes. A person who paid and is locked out asks Google for the money back and writes a bad review.
- Do most need it? Every buyer passes these checks many times a day. Slow Google Play is usual on weak internet.
- Simpler way? For 4 of 5 faults the repair is small. For "who paid" we give Google a random code for the account at the
  purchase. This is Google's own way, and Google sends the code back to our server.
- What not to build: a button that moves Plus to another account. With it, one purchase could go round a family. The team can
  move it by hand after a talk.
- Risk: a new code goes to Google. It is random and has no name, number or mail in it. The privacy text must say it (handoff).

Recommendation: build all 5 now, with buying off.

## Why

R-633 built buying with a server check. Its second review (3 Dec 2026) found 4 faults and 2 weak places. They are on card
R-870. Nobody can meet them today, because buying is off.

## What Changes

- "Google Play did not answer" is no longer read as "bought nothing".
- A save that failed on our server is no longer read as "bought nothing".
- The purchase carries a random code of the account. Our server ties the purchase to that account.
- The server tells the app when a purchase belongs to another account. The app shows it.
- An unpaid change of plan leaves the old plan alone.
- Google's notices prove who sent them with a signed token. The secret in the address goes away.
- A limit for how often the server asks Google.

## Capabilities

### New Capabilities
- `plus-buying`: how the app and our server know who has MettleUp Plus from a purchase.

### Modified Capabilities
- none (openspec/specs had nothing about buying; how it works today is written in the new spec).

## Root cause

1. **A slow store reads as "bought nothing".** Stage: design of R-633. The design had "server away" and "store away" as two
   cases, each alone. Nobody wrote the case "store away and server there". Why: the user states were a list, not a table of
   the two sources against each other. Type: TWO-SOURCES-NOT-CROSSED. Repair of the stage: design.md of this change has the
   table of store answer against server answer, and each box has a test.
2. **The page waits for ever.** Stage: critic of R-633. The code was changed in review (one purchase, one account), and the words
   for the refused account were not. Type: RULE-CHANGED-WORDS-NOT. Repair: the "other side" table names the refused account.
3. **First to ask gets it.** Stage: design. "Google's account tag" was put in the list "not here". Type: KNOWN-GAP-PARKED.
4. **Unpaid change closes the old plan.** Stage: tests. The database test had only the paid change. Type: ONLY-THE-GOOD-WAY-TESTED.
5. **Secret in the address, no limit.** Stage: design. Type: OPEN-DOOR-NOT-LISTED.

6. **More ways to pay two times, and iPhone** (found by the critic of this plan, 29 Dec 2026). Stage: design of R-633. The page had
   "no answer" and "waiting" only for its first check, not for each button. Type: STATE-NOT-ON-EACH-BUTTON. Repair: design D4 has one table
   of all page states and who sets them, and each row has a test.

No gap reached a member or Aakash: buying was never on.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | Prices 99, 599, 2,499 (CHANGED from 149, 999, 2,499) | Aakash, 31 Dec 2026, 10:14 IST: "Price A: 99/599/1,999"; for life 2,499, the price on the poster for the first 200 (10:18 IST); before that R-242, 31 Oct 2026 | still works: prices |
| L2 | One purchase = one MettleUp account; the second gets a clear message and a way out | Order of 29 Dec 2026, google-payments START | A purchase of another account |
| L3 | A server that is away never closes Plus of a paying member | R-633 A4 | Store answer and server answer together |
| L4 | A refund closes Plus at the next check | R-633 A9 | still works: a refund |
| L5 | Plus works on any phone of the account | R-633 A13 | still works: another phone |
| L6 | A waiting payment hides the buy buttons | R-633 A10 | still works: a waiting payment |
| L7 | Deleting the account deletes its purchase rows | R-633 A14 | The account code goes with the account |
| L8 | Android and iPhone never read each other's switch | R-899; START step 2 | Each phone reads its own switch |
| L9 | Buying stays off until his "payments live" | START step 9 | Buying stays off |
| L10 | A record of an account stays when the sign-in is not known | R-1132, F462 | still works: sign-in not known |
| L12 | CHANGED: "when the check runs out the buttons show" (R-633 A5, R-899) | Now: a signed-in member sees no buy button without an answer | The page never sells while it does not know |
| L11 | The iPhone line about another account | Board of R-899 | A purchase of another account |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3, f53e6344-7efc-43bd-8093-a9f1de8f4dfd (the new Mobile Apps chat took it over, swap of the chats, 30 Dec 2026)
- Source: card R-870 (second review of R-633, 3 Dec 2026)
- Critic review: done 29 Dec 2026, 21:03 IST, 21 finds; promise check 21:22 IST, 15 finds; all answered in review.md
- Preview: no: buying is off, so no member sees or does anything new
- No new design: one line of text stands where "Your payment is still waiting" stands, with one button of the present kind; it shows only with buying on
- Away: 29 Dec 2026
- Owner yes: "Yes, can you get that Google Payments started? And what were the pricing we decided? Monthly, yearly, and for life?" (29 Dec 2026, 15:30 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
