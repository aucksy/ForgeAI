# Online money is told right (change id: online-money-told-right, card R-1381)

Read in the code of 27 Dec 2026 (b2b21734d). Nothing live was read. Rows F600 and F643. It must be live before online payments go on (R-1113).

## Mentor view

- **Right problem: yes.** Online payments are off today. The day they go on, these gaps cost a gym real money: two payment links for one fee, a shop order that is paid but looks unpaid, and money for a cancelled order that nobody gives back.
- **Why now:** it is on the list "before online payments". Nobody is hit today, so it can be tested without a hurry.
- **Simpler way:** only a rule in the help. Not good: the desk cannot see what it does not know.
- **What not to build:** a refund button inside MettleUp. The company's own page does it, and we never hold money.
- **My recommendation:** build it, with no switch. It shows nothing in a gym that takes no online payments.

## Owner summary

1. Two fast taps on "Pay now", "Make a payment link" or a join request make one payment and one link. Today they can make two.
2. You change or remove your UPI ID: every open payment shows the new one at once. Today an old request keeps the old ID.
3. A shop order that is paid online says "Paid online". The desk does not ask for the money again.
4. You cancel a paid order: the page says that the money does not go back by itself. A line stays on Shop until you tap "Mark as given back".
5. You cancel the receipt of an online payment: the page says to make the refund at your payment company.
6. A person who paid too much for an order, or paid online after the desk took cash: the card and Today say that it must go back.
7. A person who paid more than is due: the line says that they may have paid twice.
8. Many paid shop orders no longer stop the receipts of fees. (Found while building: after 50 of them, no fee got its receipt.)

**Cost.** Rs 0. No database step at Supabase, no app release. One panel deploy, on your yes.

**Questions for you:** none now.

Who sees what, and the other side: design.md.

## Root cause

- **What was missed:** the plan of F79 (online payments) described one tap at a time and one order that goes well. It had no row for "two taps at once", "the setting changes while a payment is open" and "paid, then cancelled".
- **First stage that could have caught it:** the plan, in its list of states.
- **Type:** MONEY-STATE-NOT-LISTED.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-702 H2: one shop order has one open request and one link | pay.js shopRequest | Kept; fees, renewals and joins get the same |
| R-542: a test payment is never real money | pay.js, joinPay.ts | Kept |
| R-550: only the owner's panel sets the UPI ID | pay.js deskState | Kept |
| R-554: at most 50 database questions in one request | payBudget.test.mjs | Kept: the same budgets, the same tests |
| The desk's words "Collected (paid)", "Cancel order" | ShopScreen.tsx | Kept |

## Impact

deploy/panel/pay.js, deploy/panel/joinPay.js; apps/dashboard/src/crm/pay/{shopPaid,paidOnlineJob,useDeskPay,payApi,payWords,CollectOnline,PaidOnline}; apps/dashboard/src/crm/shop/ShopScreen.tsx; apps/dashboard/src/crm/ui/NeedsYou.tsx, apps/dashboard/src/crm/logic/needsYou.ts; apps/dashboard/src/crm/ui/forms/VoidPaymentSheet.tsx; apps/dashboard/src/crm/lang/hinglish.ts.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: done 27 Dec 2026, 12 points, all answered (review.md)
- No new design: small lines and one button on cards that exist
- Needs his own yes later: the panel deploy
