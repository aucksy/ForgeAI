# The web database is part of deleting a gym (R-1254)

## Owner summary

When MettleUp's team deletes a gym in HQ, the gym's rows in our small web database go in the same step. The gym's payments to MettleUp stay, because our privacy notice says that we keep them as long as tax law requires.

What people see:
- MettleUp's team in HQ: the same button and the same steps. When the web part does not finish, HQ says so and shows a card with the button "Finish the delete". After a gym that paid us, HQ also says how many of its payment records are kept for tax. Without the new database file HQ deletes nothing and says so.
- Gym owners, desk staff, trainers and members: no change on any screen.

My view:
- Good idea: the data agreement promises the whole delete within 30 days, and a promise like this needs a machine, not a person who remembers it.
- The smallest way: one more step in the delete that exists, and one kept table. No new page, no timer.
- Cost: no money. One database file (0201) waits for your yes by name.

| Who | Sees |
|---|---|
| MettleUp's team in HQ | the same delete; a card "Not finished" only when the web part did not finish |
| The owner of the deleted gym | no change: the team tells him when all parts are done |
| Other gyms and members | no change |

| One side | The other side |
|---|---|
| HQ deletes a gym | the team tells the owner, as today, but only after the web part is done |
| The web part does not finish | HQ says it at once, writes it in the Log, and shows the card each time "Delete requests" opens |

## Mentor view
Worth it: yes. Each deleted gym needs it, and the tax promise needs it most for a gym that paid us.

The right fix: yes. The delete of the main database already proves that nothing is left. The web database gets the same rule, and a test makes each new table choose its rule.

Not built, and why:
- a nightly job that looks for rows without a gym: the card in "Delete requests" finds them from the truth in the database;
- a page for the kept payments: the tax adviser asks at most once a year, and one query answers it;
- closing a "Connect" sign-in at the payment company: that way of connecting is switched off, so no gym has one. Design, part 4.

Recommendation: build it.

## Agreed behaviour
- Data agreement, point 9: every member, payment, check-in and shop order of the gym goes within 30 days; the deletion request stays 2 years.
- Privacy notice, section 6: payments to MettleUp stay as long as tax law requires; feedback stays 1 year; the demo form stays 12 months; one-time save codes stay 2 days at most.
- Data-flow list: the one-time save codes are "deleted with the gym".

## Out of scope
Three parts that sleep behind switches which are off (design, part 6), the delete of one member, the robots' own test gyms, and the words of the privacy notice and the data agreement (they already say this).

Nothing that users see goes away.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (tracker card R-1254, audit list)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list" (23 Dec 2026, 17:23 IST)
Live database step: NOT covered by that yes. supabase/migrations/0201_deleted_gym_payments_stay.sql waits for his yes naming this file
Critic review: openspec/changes/web-rows-go-with-the-gym/review.md (fresh critic, 24 Dec 2026)
No new design: one card and one sentence in HQ, made of parts that the page has already
Preview: no: no change in the Android app
