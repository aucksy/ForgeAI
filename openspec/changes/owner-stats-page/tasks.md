# Tasks (Full lane). Order: 1, 2, 3, 4, then 5 on his yes. Each test is seen red before its code.

## 1. supabase
- [ ] 1.1 `supabase/migrations/0241_public_stats_page.sql` as in design.md "Database step 0241": `_public_stats_make(uuid)`, `public_stats_page()`, revokes and grants, the undo lines and the line "NOT APPLIED. Needs the owner's yes." at the top. No account id in the file. Serves: all scenarios of "No other person can be seen" and "Private things never leave the database". Proof: 1.2.
- [ ] 1.2 `supabase/tests/0241_public_stats_page.sql` (pattern of 0234: ends in an error, "RESULT PASS (n checks)"): two accounts with the same kind of data, the row points to one. Parts: exact kilos of a hand-counted example (warm-up, each factor, a set with its own counting, the account's list, an own exercise, pull-ups = 0, a run = 0, a set below 0); the fixed list of keys; no private text in the answer; the other account's numbers never in it; anon and authenticated cannot read the row or call the helper; no row = null; deleted account = null with a kept answer; a kept answer younger than 6 hours is given, an older one is made new; `app_limits()` as before; `member_items` rows unchanged. Proof: the CI step that runs `scripts/ci/db_checks.sh`.
- [ ] 1.3 `apps/mobile/test/cloud/publicStatsCatalog.test.ts`: reads the fixed list out of the newest migration that holds `_public_stats_make` and compares it with `CATALOG` (type and loadMode). Proof: red with one key taken out, then green.

## 2. deploy/panel
- [ ] 2.1 `deploy/panel/hosts.js`: kind `person` and the 301 of `/aucksy`, only on mettleup.fit, above `SITE_KEEPS`. Proof: new cases in `deploy/panel/hosts.test.mjs`, red before; all present cases unchanged.
- [ ] 2.2 `deploy/panel/ownerStats.js` as in design.md "Website server" and "The page", words exactly as there. Proof: `deploy/panel/ownerStats.test.mjs`: the page; the .json; 30 other names, among them an email, a phone number, an account id, `aucksy2`, `..`, `%00` and a path below: all 404 with the same text and zero database calls; POST 405; silent database with and without a spare; null; a wrong shape; a script tag in a field never gets into the page.
- [ ] 2.3 `deploy/panel/worker.js`: the import and one line after the redirect line. Proof: a case in `ownerStats.test.mjs` through the Worker's `fetch`.

## 3. Pictures
- [ ] 3.1 `apps/dashboard/e2e/owner-stats-page.spec.mjs`: the real page with the real public numbers, at 360 x 800, at his phone (412 wide, text 1.3) and at 1280 x 800; "not here"; "did not open"; no sideways scroll; the button's address. Proof: pictures of the cloud run, read one by one.

## 4. Papers and landing
- [ ] 4.1 `docs/system-map/features.json`: one new row for the page, and hosts.js in F-server-100. `docs/OWNER-INBOX.md` row F689. Proof: `scripts/ci/test_system_map.py`.
- [ ] 4.2 Tell the chats MAIN and Websites before the push. Push to `land/owner-stats-page`, read the GitHub Actions result.
- [ ] 4.3 A fresh agent runs openspec-verify-change and writes `verify.md`, one row for each scenario.

## 5. Live, each step only with his yes that names it
- [ ] 5.1 Database: apply 0241 in the Supabase SQL editor, then add the row for the account that his phone uses now. Proof: dated live read of `public_stats_page()`, kilos next to the count from his sets.
- [ ] 5.2 Panel deploy (the website server). Proof: dated live reads of /@aucksy, /aucksy, /@aucksy.json, /@someone, /, /privacy, /j/CODE.
- [ ] 5.3 He looks at the page next to the app on his phone. Then the portfolio chat gets the final address.

## Open from build
