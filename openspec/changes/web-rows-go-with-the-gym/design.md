# Design: the web database is part of deleting a gym (R-1254)

Files: `deploy/hq/web.js`, `deploy/hq/api.js`, `apps/hq/public/logic.js`, `apps/hq/public/app.js`, `deploy/panel/pay.js`, `supabase/migrations/0201_deleted_gym_payments_stay.sql`.

## 1. The rule for each table of the web database

| Table | Rule | Why |
|---|---|---|
| pay_events, pay_said, pay_link_holds | delete now, by the gym's payment requests | they hang on a request |
| pay_requests | delete now, after the three above | the gym's records: its members' payments |
| pay_connections, pay_gyms, pay_switches | delete now | settings of the gym only |
| ai_usage | delete now | counts of this gym; no page needs them after the delete |
| ai_limits, assist_limits | delete now | settings of the gym only |
| once_keys | delete now | the data-flow list says "deleted with the gym" |
| feedback | keep 1 year | the privacy notice says 1 year; a message belongs to the person who sent it, and the delete request itself is one of them |
| leads | keep 12 months; a form marked "won" becomes "lost" in the same batch | the privacy notice says 12 months unless the person becomes a customer. A "won" form has no end, and the gym is no customer any more. The form is found by the note "Gym made in HQ: <code>" that HQ writes. The 12 months count from the day the form was sent |
| help_usage, assist_usage | not a gym's row | totals of a month for all gyms |
| friend_asks, hq_messages, phone_codes, phone_code_asks, phone_inbound | not a gym's row | no gym in them; the codes and tries go in days |

The rules stand in one place, `GYM_ROWS` in `deploy/hq/web.js`. A test reads every `CREATE TABLE` of `deploy/panel/migrations`. A table with a column `gym_id`, `gym` or `request_id` and no rule turns it red.

The AI cost of the month in HQ becomes smaller by the use of the deleted gym. That is accepted: keeping a cost line without a gym needs a new table for a very small number.

Workers KV: HQ keeps counts, times and phone addresses of the alarms there, and no gym row. The nightly copy goes by itself after 7 days, as the agreement says. The gym page's copies in Cloudflare's cache end by themselves in minutes.

## 2. The order
1. HQ calls `hq_delete_gym` with a fourth value, `p_keep_payments: true`. A database without 0201 has no such function: HQ says "The database is not ready for this. Nothing was deleted." So the database itself is the guard.
2. When the function refuses, the web database is not touched. When it deletes, it answers with the gym's id.
3. The pictures go, as today.
4. The web rows go in one batch. D1 runs a batch as one transaction: all of them go, or none. A table that is not there yet is left out of the batch.

A lost answer (no answer, or a fault of the server) is not a refusal. HQ then reads the request again. When the gym is gone, HQ goes on with the web part, says that the pictures were not checked, and writes the line `delete_gym_answer_lost`. When the gym is still there or cannot be read, HQ says that it is not sure and asks to load the page again. No line says "refused".

A payment that is reported at the same moment writes its mark in `pay_events` only while its request is there (`deploy/panel/pay.js`, `markPaid`).

## 3. When the web part does not finish
The main delete cannot be undone, so the answer is still "deleted", with `webLeft: true`, and the Log gets the line `delete_gym_web_left`. HQ says that the web part is not finished.

"Delete requests" asks the web database each time which of the closed deletes still have rows. Each one is a card with "Finish the delete". The button calls `POST /api/delete-requests/web-rows` with the id of the request, never of a gym. The server deletes only when the request is a gym delete that is done and the gym is not there any more. A gym that lives can never lose a row this way. The button is safe to press two times. It needs a sign-in from the last 15 minutes, as the delete does.

The list shows the 50 newest closed requests, so the card looks at those.

Our lines in the Log carry the gym's name and code as the reason, because the gym's row is gone. A second look (after a lost answer, or for "Finish the delete") reads the list with `hq_delete_requests`, and that function writes "Looked at delete requests" each time. The line is true for the server, but no person opened the page. It is left so: a read without a line would need one more database function.

## 4. The connection at the payment company
Pasted keys belong to the gym's own account; when our sealed copy is gone, we cannot use them. "Connect Razorpay" and "Connect Cashfree" would need a sign-out at the company. Both are off (`PAY_OAUTH_RAZORPAY` and `PAY_OAUTH_CASHFREE` in `deploy/panel/wrangler.jsonc`), so no such connection exists, and HQ does not hold the partner secrets. Before one of them goes on, the gym delete must first call the company.

## 5. The payments to MettleUp stay
They live in four tables of the main database, and all four go with the gym: `gym_payment_ledger` with `gym_receipts` (plan payments), `mettleup_payments` (what the owner sent), `gym_checkouts` (online payments) and `gym_ai_credit_ledger` (credit packs). The Log of HQ names some of them, but it is kept 2 years only.

File 0201 adds the table `hq_deleted_gym_payments`, and `hq_delete_gym` copies the payments into it before the delete, in the same transaction:
- each plan payment with its receipt;
- each payment that an owner sent and HQ did not answer yet;
- each online payment that arrived and did not become a plan;
- each credit pack. Its price stands only in the note that the team wrote, so that note stays too;
- each plan that HQ set by hand (day, plan, reason, no amount), from the Log, as far back as the Log goes (2 years).

Both days stay: the day the owner said he paid (`reported_at`) and the day it counted (`paid_at`). They can be in two tax years. The way of paying (UPI, bank, online) and HQ's note of a check stay too.

HQ counts payment records in three groups: paid, not yet checked, given back. A plan set by hand is kept but not counted, because it is not a payment.

Not copied: a payment that HQ refused, free credits, credits used, and the payer's name field. A note that HQ typed is kept as it is; the box for it in HQ now says "No names, please." Only the server key of HQ reaches the table. The name starts with `hq_`, so the proof "no gym table holds a row" passes over it, as for the other records of HQ.

The table has its line in `keep_rules` (0136), of the kind "config": no machine deletes it. That kind is for tables with no personal data; a typed note is the one exception.

No clean-up is built. The first row can be too old only years from now, and the tax adviser names the time. It is a line in the data-flow list.

`hq_delete_gym` is the text of 0027 with these additions: the fourth value and its check, one variable, the copy, its count, and `gymId` and `paymentsKept` in the answer. The form with three values goes, because two forms at the same time make a call with three values ambiguous. When somebody runs 0027 again, 0201 must run again after it. A call that says "do not keep the payments" is refused.

Order of going live: 0201 first, then the HQ Worker. The Worker of before sends three values and still works on the new database. The new Worker on the old database deletes nothing.

## 6. Before a switch goes on
Each switch below is off today, so nothing is built for it now. Each line is a MUST before that switch goes on.
- `PAY_LIVE` (`deploy/panel/wrangler.jsonc`): the gym delete MUST first close the gym's open payment links at the payment company. The same is a MUST before `PAY_OAUTH_RAZORPAY` or `PAY_OAUTH_CASHFREE` goes on, with the sign-out at the company (part 4).
- `BILLING` (`deploy/hq/wrangler.jsonc`): the gym delete MUST first handle the checkouts of the gym that are still open, so that no payment arrives for a gym that is gone.
- `GYM_PAGES` (`deploy/panel/wrangler.jsonc`): the gym delete MUST also remove the photos of the gym's web page.

## 7. Known gaps
- The nightly delete of our robots' own test gyms does not run the web part. These gyms have no real person in them.
- An unfinished delete older than the 50 newest closed requests is not on the "Not finished" card. The Log has its line.
- A gym with about 10,000 payment requests may meet the daily write limit of the web database. Read the plan of the account before `PAY_LIVE` goes on.

## Impact map

| Touched part | Also used by | Still works | Proof |
|---|---|---|---|
| The delete of a gym in HQ | a refused delete | still works: a refused delete | `deploy/hq/hq.test.mjs`, "R-1254: a refused delete touches no web row"; `supabase/tests/0201_deleted_gym_payments_stay.sql`, check 1 |
| The pictures of the gym | none: they go before the web rows, with the same code | still works: the pictures of the gym | `deploy/hq/hq.test.mjs`, "delete a gym: the pictures it returns are removed from Storage with the HQ key" |
| The rows of the web database | a second gym's rows | still works: a second gym's rows | `deploy/hq/hq.test.mjs`, "R-1254: the web database is part of deleting a gym" |
| A payment that is reported | paying the gym online | still works: paying the gym online | `deploy/panel/removeTestMember.test.mjs`, "R-1254: a payment that is reported while its request goes leaves no row; a live request is paid as before"; `deploy/panel/pay.test.mjs` |
| The website form | a second gym's form | still works: a second gym's form | `deploy/hq/hq.test.mjs`, "R-1254: a website form marked "won" goes off "won" with its gym; the form of another gym stays" |
| The payment rows | deleting one member | still works: deleting one member | `deploy/panel/removeTestMember.test.mjs`, its first tests |
| The page "Delete requests" | erasing one member by request | still works: erasing one member by request | `supabase/tests/0027_hq_actions.sql`, check 10 |
| The payments to MettleUp | paying MettleUp | still works: paying MettleUp | `supabase/tests/0060_pay_mettleup.sql`, `supabase/tests/0063_gym_checkout.sql` |

## Who sees what

| Who | Sees |
|---|---|
| MettleUp's team, all parts done | "Deleted ... Now tell the gym it is done." |
| MettleUp's team, web part not done | "Not finished: ..." and the card with "Finish the delete" |
| MettleUp's team, the answer of the delete got lost | "Deleted ... Its pictures were not checked", or "Load this page again before you try once more" |
| MettleUp's team, web database does not answer | "We could not look in the web database. Load this page again." |
| Owner, desk, trainer or member of the deleted gym | the same as today: the gym is not there |
| Any other gym | no change |

## Other side

| One side | The other side |
|---|---|
| HQ deletes a gym | the owner is told by the team, by phone or email, after all parts are done |
| The web part does not finish | the team reads it at once, and again each time the page opens |

The source of truth is the web database itself. The page reads it each time it opens and after each press. Android and iPhone: no change.
