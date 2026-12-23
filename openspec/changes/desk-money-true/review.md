# Review of desk-money-true

Reviewer: goldfish-critic (fresh, read only), 23 Dec 2026. 10 findings, 7 of them block. Each was read again in the code (not run) before the plan was changed.

| # | Finding | Answer |
|---|---|---|
| 1 block | Dues calls booked money due (2,500 in the row, 1,000 in "Has dues"), and two tiles named "Booked, not started" can differ | True. D4: the row says the due part with the booked money under it; the booked filter lists every booked row; "Total due" is not drawn with that filter, so one tile has the name. "Not started yet" becomes "Not due yet" |
| 2 block | Renew shows booked money as "Still due on their other plans" | True. D7: `dueNowForMember`, and a row "Booked, not started" |
| 3 block | The WhatsApp receipt asks for booked money | True, also in F484's link message and on the Saved screen. D3: `receiptDueP` = this plan's unpaid amount plus what is due now on the others. Only the number that goes in changes |
| 4 block | "Everyone has paid" with only booked money | True. "Nothing to collect now", English and Hinglish |
| 5 block | Two tests go red and are not named | True. ownerNumbers.test.ts:182 is in 1.2, messages.spec.mjs:81 in 3.2. The search found no third one; the tests that were checked and stay are named in 3.2 |
| 6 block | The source test forbids the design | True. One helper `bookedP(view)`; the test names the six files that may read `outstandingP` |
| 7 block | D9 uses the old server rule | True. `autoWishIds` is used again: in the set = yes, not in it = no, list not read = maybe. "No" can also be a shared or unproven number, so the line now says "This cannot reach {name} in the MettleUp app" |
| 8 note | The app reminds 3 days before the pay-by day | True. Both tables and one scenario say it |
| 9 note | "Fees due" drops in "Your numbers" and the Monday summary too | True. The first line of What's new names both |
| 10 note | "Every page" is too strong | True. The words name the pages; the four places are in "Known limits" with the reason. Business growth is not a safe small fix: a member would be "renewed" now and "did not renew" once the plan starts |

Also: the owner summary says that an unpaid booked renewal, after any gap, counts as renewed (R-852, Q2 and Q3); the plan is written for the code after R-1182, R-1183 and F484, and names where lines move; the help table names the old words that go for each new one (6 letters less in all, no new quoted name).

## Second look, 23 Dec 2026

All 7 blockers answered. One new blocker: the plan needed F484, but the build branch does not hold it. Answered: tasks.md starts from notes/offline-money, and section 4a names what changes when F484 joins. With that: READY.
