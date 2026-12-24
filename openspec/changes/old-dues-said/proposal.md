# Money owed on an old plan is said in every way to renew (change id: old-dues-said, card R-1203, row F384)

## Mentor view

- **Right problem: yes.** A renewal is the best moment to ask for old money. One card tells the desk "nothing to collect" while the member still owes, so the desk does not ask.
- **It is small now.** The renew form shows the old money since R-1186. Two other ways to renew say nothing: a request from the app, and the AI Assistant.
- **What not to build now:** a tick "Also take the old money" that saves both payments in one go. It is a new way to take money and needs its own plan. Ask gyms first.
- **My recommendation:** build these three gaps as one small change.

## Owner summary

**What he asked (row F384):** when the desk renews a member, money still owed on the old plan is not mentioned, so the desk can forget to ask. His example line: "Still owes Rs 1,000 on Starter".

**Example:** Meena owes ₹1,000 on Starter. She renews in the app and pays ₹1,500 online. After Approve the card says "Paid online, so there is nothing to collect." The money is not lost, it stays in Dues, but the desk is told not to ask.

| Where | Today | After |
| --- | --- | --- |
| Request from the app, waiting and approved | No word about old money | "They still owe ₹1,000 on Starter." With more plans: "They still owe ₹1,800 on 2 other plans." |
| The same, renewal paid online | "Paid online, so there is nothing to collect." | "Paid online. This plan is paid in full." |
| The same, UPI payment saved | "This payment is saved, so there is nothing to collect." | "This payment is saved. This plan is paid in full." |
| The same, UPI payment on a paid plan | "This plan is already paid in full, so there is nothing to collect. If this UPI payment is extra, give it back." | "This plan is already paid in full. If this UPI payment is extra, do not give it back yet: look at what they still owe below." |
| The same, UPI payment of more than the plan costs | "... save ₹1,500 on their member page and give the extra back." | "... save ₹1,500 on their member page. Do not give the ₹500 back yet: look at what they still owe below." |
| "Paid online, receipt not made", more paid than the plan costs | "Only ₹1,500 is due on this plan, so ₹500 is extra: give it back to them." | "Only ₹1,500 is due on this plan, so ₹500 is extra. They also owe money on another plan, so do not give it back yet." |
| The same, plan paid at the desk | "This plan is fully paid, so there is nothing to collect." | "This plan is fully paid." |
| AI Assistant, card "renew" | No word about old money | One more row: "Still due on their other plans ₹1,000 (not part of this payment)" |
| Renew form, one old plan | "Still due on their other plans ₹1,000" | "Still due on Starter ₹1,000" |

The six sentences change only when old money is owed. In all other cases they stay letter for letter.

**When the old plan has the same name as the new one**, its first day is added: "They still owe ₹1,000 on Monthly (from 1 Dec 2026)." Without the day, "This plan is paid in full" and "They still owe on Monthly" would stand side by side and look like a mistake.

**Cost.** Rs 0. No database step, no app release, no new screen, nothing removed. One panel deploy, on his yes.

**Questions.** None.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | All three places | As today |
| Front desk and trainers | The request card and the renew form (they renew and take money there today) | As today; the AI Assistant is for owners only |
| Member | Nothing new | As today |
| HQ | Nothing new | - |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A member with old dues asks to renew | The desk | The line in the request, on Today | With the request |
| The old money is paid | Every desk | The line goes | With the next read of the records, as all money on Today |

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| Money of a plan that has not started is "Booked", never "due" | R-852 Q2, 2 Dec 2026; R-1186 | Booked plans are not in the new lines |
| A cancelled plan is not chased | membership rules | Counts 0 |
| "Nothing to collect" only when the money covers the plan | R-950 B4 | Stays, and now also asks about the other plans |
| Front desk cannot see gym totals | R-852 | The lines are about one member only |

## Root cause

- **What he saw:** the way to renew did not say what is still owed.
- **Stage that missed it:** impact map. R-1186 repaired the renew form and did not list the other ways to do the same job (request from the app, assistant). The plan of R-950 asked "does the money cover this plan?" and not "does this member owe on another plan?".
- **Type:** SAME-JOB-TWO-WAYS, a repeat.
- **Repair of the stage:** all three ways read one function, `oldDuesOf`, and a test holds that its sum is the "due now" sum of the panel.
- The row in the gap register: written on 24 Dec 2026 (SAME-JOB-TWO-WAYS, a repeat).

## Not in it

- Taking both amounts in one go (its own Full plan).
- "Give the money back and tap Done" for a request that was taken back or declined: that money has no plan of its own. See tasks.md, Open from build.
- A payment that the payment company gave back to the member: the row still reads "Paid online". It was so before this change and needs its own tracker row.

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: his test
- No new design: one line of text in a card that exists, one row in a card that exists, and changed words
- His yes by name: none. Row F384 says "Needs a design and your yes" (12 Dec 2026); the lane manager started this as a clear fault that is live. The panel deploy needs his yes.
- Critic review: not done yet
- Preview: no: it changes the admin panel, not the Android app
