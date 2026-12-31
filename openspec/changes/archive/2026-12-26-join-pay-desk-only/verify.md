# Verify: join-pay-desk-only (R-1113)

Who and when: a fresh agent that built none of this, 26 Dec 2026, after 22:53 IST. Commit: d76034db1, live (HQ 21:48 IST, gym panel and websites 22:21 IST).
Run: 51978057883 on d76034db1 (tag deploy-panel-20261226T164505Z), all test jobs green: database, panel (264 files, 4,437 tests, and the Worker tests), mobile (739 files), browser journeys 1 to 3 (356, 358 and 358 tests).
PASS = the named test was green in that run and I opened it and read that it asserts the THEN. "Read, not run" is never a PASS for something that a person sees. I tried nothing on the live site or in the live database.

| Scenario (exact title) | Verdict | Proof |
|---|---|---|
| a visitor joins | PASS | `apps/dashboard/e2e/joinpay-uat.spec.mjs`, "R-528 page: online off -> pay at the desk as before; ...": the page says "You pay at the gym desk", the choice to pay online is hidden, and after the send "Pay ₹2,000 at the gym desk on your first visit".<br>`deploy/panel/joinPay.test.mjs`, "JOIN_PAY off (the owner hold): ...": the request is kept, no company link and no UPI payment is made.<br>Dated live read 21 Dec 2026, 16:26:19 UTC (docs/changes/R-1113.json): pay-info online false, "Pay at the gym desk." The switch is still "off" in d76034db1 |
| the panel reads the switches | PASS | `deploy/panel/switches.test.mjs`, "R-1113 slice 0: wrangler.jsonc keeps JOIN_PAY "off" ..." and "JOIN_PAY only "live" ...: GET /api/switches says each one alone".<br>`apps/dashboard/e2e/joinpay-uat.spec.mjs`, "R-555 phone: Today's "Joined online" ...": "Make them members when they come in and pay.", no "Approve", no switch for join payments |
| still works: join request reaches the desk | PASS | `supabase/tests/0077_self_join.sql` (69 checks) asserts the exact alert "... asked to join your gym online ...".<br>`deploy/panel/joinPay.test.mjs`, the same JOIN_PAY off test: the request is saved (201).<br>`apps/dashboard/e2e/joinpay-uat.spec.mjs`, R-555 phone: the row is on Today |
| still works: online renewal is held | PASS | `deploy/panel/renewPay.test.mjs`, "renew-info: nothing online with JOIN_PAY off, ..." (online false).<br>`apps/mobile/test/shop/renewPay.test.ts`: with online false the sheet offers nothing online (`renewSheetOnline`, `renewPayNext` gives "none") |

Count: 4 PASS, 0 FAIL, 0 NOT PROVEN.

Read in part only (the lines that carry the row): `0077_self_join.sql` and `apps/mobile/test/shop/renewPay.test.ts`.
