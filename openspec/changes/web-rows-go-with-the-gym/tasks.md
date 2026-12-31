# Tasks

## 1. Server (deploy/hq)
- [x] 1.1 `deploy/hq/web.js`: `GYM_ROWS`, `deleteGymRows` and `gymsWithRows`. Proof: `deploy/hq/hq.test.mjs`, "R-1254: each table of the web database with a gym in it has a rule", "R-1254: the web database is part of deleting a gym", "R-1254: a table that is not there yet does not stop the others", and the test of the website form marked "won".
- [x] 1.2 `deploy/hq/api.js`: the web part inside `POST /api/delete-requests/delete-gym`; the new `POST /api/delete-requests/web-rows`; `webLeft` in `GET /api/delete-requests`. Proof: the same file, "R-1254: a refused delete touches no web row" (with the database that is not ready), "R-1254: a lost answer is not a refusal: HQ looks again and goes on, or says that it is not sure", "R-1254: the web part fails, HQ knows it, and the second try finishes it", "R-1254: the web part is refused for a gym that lives, an open request and an old sign-in".
- [x] 1.3 `deploy/panel/pay.js`, `markPaid`: the mark of a payment only while its request is there. Proof: `deploy/panel/removeTestMember.test.mjs`, "R-1254: a payment that is reported while its request goes leaves no row; a live request is paid as before"; `deploy/panel/pay.test.mjs` and `deploy/panel/payAngles.test.mjs` stay green.

- [x] 1.4 (27 Dec, after the fresh reader's find) `deploy/hq/web.js`, `keepMarks` in `setLeadStatus`, and `deploy/hq/api.js`, `POST /api/gym/create`: each form that gets a gym gets the mark, at any status, and the mark stays when the note is written again. Proof: `deploy/hq/hq.test.mjs`, "R-1254: a gym made from a form is found by its form at any status, also after the note is written again" (red with the old files).
- [x] 1.5 (27 Dec) The 7 tests that the fresh reader missed: a made-up table without a rule, a delete with an empty web database, the list that cannot be read, the exact words of two answers and of the credit note, the gym's name and the day of the credit pack in `0201`, and the old sign-in on the screen (`apps/dashboard/e2e/hq-delete-uat.spec.mjs`).

## 2. HQ page (apps/hq)
- [x] 2.1 `apps/hq/public/logic.js`: `deletedWords` and the words of three Log lines and two errors. Proof: `deploy/hq/hq.test.mjs`, "R-1254: HQ says what is done, what is kept and what is not finished".
- [x] 2.2 `apps/hq/public/app.js`: the card "Not finished" with the button "Finish the delete"; "No names, please." at the credit note. Proof: a picture of the page in the check after the build.

## 3. Database (supabase)
- [x] 3.1 `supabase/migrations/0201_deleted_gym_payments_stay.sql`. Proof: `supabase/tests/0201_deleted_gym_payments_stay.sql` (red without the file: the table is not there); `supabase/tests/0136_keep_rules.sql` (red when the new table has no rule), `0027_hq_actions.sql`, `0060_pay_mettleup.sql` and `0063_gym_checkout.sql` stay green.

## 4. Records
- [x] 4.1 `docs/legal/data-flows.json`: rows `member-pays-gym-online`, `mettleup-billing` and `ai-assistant-claude`. Proof: `apps/dashboard/test/legal/dataFlows.test.ts`.
- [x] 4.2 `docs/system-map/features.json`: rows F-hq-126 and F-server-216; `docs/changes/R-1254.json`.

No news entry for gym owners: nothing changes on their screens.

## 5. Proof and going live
- [x] 5.1 Run `node --test deploy/hq/hq.test.mjs` with the old `web.js`, `api.js` and `logic.js` (the new tests are red), then with the new ones (all green). 25 Dec, 00:25: with the old files the 8 tests of R-1254 are red, with the new files all 8 are green.
- [x] 5.2 A fresh critic reads this folder and the code. The answers go into `review.md`.
- [x] 5.3 Push to a land/ branch and read the GitHub Actions result. (The private run of 25 Dec, 00:08, is green: 0201 25 of 25, all database tests, the backup drill, the HQ server and the data list. The push to a land/ branch comes after 0201 is live.) Landed; run 51992107200 on 1858c43ed: all test jobs green, no server test skipped.
- [x] 5.4 With the owner's yes naming the file: apply 0201 live, before the HQ Worker goes live. Live since 25 Dec 2026, 22:11 IST (docs/qa/live-db-changes.txt).
- [ ] 5.5 After the deploy: a live read of "Delete requests" in HQ with the date and time. Then delete one of our own test gyms and read that the card "Not finished" does not appear.
- [x] 5.6 A fresh agent runs openspec-verify-change and writes `verify.md`, one row per scenario.

## 6. Before a switch goes on (not part of this build; design, part 6)
- [ ] 6.1 Before `PAY_LIVE`, `PAY_OAUTH_RAZORPAY` or `PAY_OAUTH_CASHFREE` goes on: the gym delete closes the open links at the payment company and signs out there. In the same change: a server test for the two marks of a payment request that have none today ("I have paid" and the short hold of a link), so a late mark cannot bring back a row of a deleted gym.
- [ ] 6.2 Before `BILLING` goes on: the gym delete handles the checkouts that are still open.
- [ ] 6.3 Before `GYM_PAGES` goes on: the gym delete removes the photos of the gym's web page.

## Open from build

None.
