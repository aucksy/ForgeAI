# The desk always knows if a person paid online (change id: paid-or-not-known)

26 Dec 2026 23:10. Must be live before JOIN_PAY or PAY_LIVE goes on, with F600 and F625 (MAIN, 26 Dec 21:28).

## Mentor view
- **Right problem: yes.** A person joins on the gym's web page and pays online. The panel cannot read that payment for a moment (bad internet, a fault at our server). The desk then reads "to pay at the desk, not paid yet" and takes the money a second time.
- **Nobody is hit today:** online payments are off.
- **Order (28 Dec 2026):** this change stands alone. Slice 2 of pay-to-join-safe (his yes, 21 Dec 2026) needs a database step and a new join page; it comes on top, before people can pay when they join. CONDITION for JOIN_PAY: slice 2 is live first. Without it a plain UPI payment (straight to the UPI ID of the gym) that the person did not mark with "I have paid" still reads "Not paid yet": no computer sees that money.
- **Simplest repair:** the panel already has the right step for "Call later" and "Decline": first read the payments, then go on. "Make member" and "Add as member" get the same step, and the line stops saying "not paid" when we do not know.
- **What not to build:** a new screen, or a block that stops the desk when a person stands there. One small server answer is needed: our server must say when the payment company did not answer.

## Owner summary
| Where | Now | After |
| --- | --- | --- |
| Today, "Joined online", payments cannot be read | "₹1,500 to pay at the desk · Not paid yet" | "₹1,500 · We could not check if they paid online" |
| At a gym while online payments at joining are off (all gyms now) | As it is | No change at all |
| Today, "Make member" | Opens the form at once | Reads the payments first. Paid: the row shows "Approve". Could not read: asks, with "Check again" |
| Enquiries, a person who joined online | "Pays at the desk ₹1,500" also when nobody knows; "Add as member" opens the form at once | The same true line; the same step before the form, and before "Decline" |
| Today, "Approve", they paid more than the plan costs | "the rest stays due" (not true) | Says that the extra money is not on the receipt |
| Settings, Payments, a connected company | Nothing about money given back | "If you give money back in Razorpay, also cancel its receipt here." |

**Cost:** Rs 0. A gym panel update only (page and server part). No database step, no app release.

## Agreed-behaviour lock
- R-555: while join payments are held, the card says no word about paying online (stays: /api/switches says it; the state of /api/pay/desk is "on" for every gym and does not say it).
- R-542: an open online payment is closed before "Make member" opens the form (stays).
- F210: a free trial never asks about money (stays).
- F592: "Call later" and "Decline" on Today read the payments first (stays). "Decline" in Enquiries does not today; it does after this change.
- "I have paid" (plain UPI) keeps "Approve" with the question about the bank until slice 2 of pay-to-join-safe takes it away (his yes, 21 Dec 2026).

## Not in it
F600 (two taps, two links), F625 (fee reminders). "Add member" and the AI assistant do not know that a number has an open request that is paid: own row, R-1362.

## Gate

- Lane: Full (money)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit (family of A-09 and F600; F631, seen in the pictures of whole run 51966961749, 26 Dec 2026)
- Card number: R-1360
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- MAIN, 28 Dec 2026 00:27: build what is still open of the list "before online payments go on", all switched off; it lands after Monday's panel
- Preview: no: it changes the gym panel, not the Android app
- Critic review: 26 Dec 2026 23:13, one fresh reader, 15 finds; 28 Dec 2026 00:39, a second fresh reader on round 3, 9 finds; all answered in review.md
- No new design: one small sheet of the kind that the panel has, and lines on cards that exist
- Needs his own yes later: the panel deploy
