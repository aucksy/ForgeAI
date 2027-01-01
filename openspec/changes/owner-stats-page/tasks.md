# Tasks (Full lane). Order: 3.2, then 1, 2, 3, 4, then 5 on his yes. Each test is seen red before its code.

## 1. supabase
- [ ] 1.1 `supabase/migrations/0241_public_stats_page.sql` as in design.md "Database step 0241": the table, its keep_rules row, `_public_stats_json`, `_public_stats_make(uuid)`, `public_stats_page()`, revokes and grants, the undo lines and the line "NOT APPLIED. Needs the owner's yes." at the top. No account id in the file. Serves: all scenarios of "No other person can be seen" and "Private things never leave the database". Proof: 1.2.
- [ ] 1.2 `supabase/tests/0241_public_stats_page.sql` (pattern of 0234: ends in an error, "RESULT PASS (n checks)"): two accounts with the same kind of data, the row points to one. Parts: exact kilos of a hand-counted example (warm-up, each factor, a set with its own counting, the account's list, an own exercise, pull-ups = 0, a run = 0, a set below 0); the fixed list of keys; no private text in the answer; the other account's numbers never in it; anon and authenticated cannot read the row or call the helper; no row = off; login deleted = the row is gone; workouts deleted and login kept = off and `data` empty; a kept answer younger than 6 hours is given, an older one is made new; a broken text, a text in the place of a number, an unknown counting, a deleted workout; 600 workouts with 12,000 sets as anon with `statement_timeout` 3 seconds; `member_items` rows unchanged. `busy` needs two sessions: it is proven in 2.2 with a made-up answer. Also the line in `supabase/tests/security.sql` (design.md), and a check there that anon and authenticated cannot call `_public_stats_make` and `_public_stats_json`. Proof: the CI step that runs `scripts/ci/db_checks.sh`.
- [ ] 1.3 `apps/mobile/test/cloud/publicStatsCatalog.test.ts`: reads the fixed list out of the newest migration that holds `_public_stats_make` and compares it with `CATALOG` (type and loadMode). Proof: red with one key taken out, then green.

## 2. deploy/panel
- [ ] 2.1 `deploy/panel/hosts.js`: kind `person` and the 301 of `/aucksy`, only on mettleup.fit, above `SITE_KEEPS`. Proof: new cases in `deploy/panel/hosts.test.mjs`, red before; all present cases unchanged.
- [ ] 2.2 `deploy/panel/ownerStats.js` as in design.md "Website server" and "The page", words exactly as there. Proof: `deploy/panel/ownerStats.test.mjs`: the page; the .json; 30 other names, among them an email, a phone number, an account id, `aucksy2`, `..`, `%00`, `/@%E0%A4%A` and a path below: all 404 with the same text and zero database calls; `/%40aucksy`; every row of the table "Case"; POST 405; silent database with and without a spare; off; busy; a wrong shape; more than 3 seconds, and the second visitor in the same minute asks nothing; 31 December, 1 January and a year without a workout; a script tag in a field never gets into the page.
- [ ] 2.3 `deploy/panel/worker.js`: the import and one line after the redirect line. Proof: a case in `ownerStats.test.mjs` through the Worker's `fetch`.

## 3. Pictures
- [ ] 3.1 `apps/dashboard/e2e/owner-stats-page.spec.mjs`: the real page with the real public numbers, at 360 x 800, at his phone (412 wide, text 1.3) and at 1280 x 800; "not here"; "did not open"; no sideways scroll; the button's address. Proof: pictures of the cloud run, read one by one.
- [ ] 3.2 BEFORE everything else: the page code of 2.2 and the pictures of 3.1 on the branch `try/owner-stats-page`, with the numbers he agreed to show. The days and kinds of the 5 previous workouts and the reps of the best lifts are examples there, because the repository is public; the live page shows the real ones. He sees the pictures at 360, at his phone and on a computer. His yes to the look goes in the Gate. Only then 1, 2 and 4.

## 4. Papers and landing
- [ ] 4.1 `docs/system-map/features.json`: one new row for the page, and hosts.js in F-server-100. `docs/OWNER-INBOX.md` row F689. Proof: `scripts/ci/test_system_map.py`.
- [ ] 4.2 Tell the chats MAIN and Websites that `deploy/panel/hosts.js` and `deploy/panel/worker.js` change. Then push to `land/owner-stats-page`. Proof: the run id of the green GitHub Actions run, written under this task.
- [ ] 4.3 A fresh agent runs openspec-verify-change and writes `verify.md`, one row for each scenario.

## 5. Live, each step only with his yes that names it
- [ ] 5.1 Database: apply `supabase/migrations/0241_public_stats_page.sql` in the Supabase SQL editor, then find the account: the one that is not the first Google sign-in and holds 400 or more of the same workout ids (the query of 1 Jan 2027). It must be exactly one, with 535 or more workouts, and `_public_stats_make` must give 2,691,645 kg or more. Only then add the row. To point the page to another account later: the same steps, with `data` and `made_at` set to null. Proof: dated live read of `public_stats_page()`, as anon through the public address, kilos next to the count from his sets.
- [ ] 5.2 Panel deploy (the website server). Proof: dated live reads of /@aucksy, /aucksy, /@aucksy.json, /@someone, /, /privacy, /j/CODE.
- [ ] 5.3 He opens https://mettleup.fit/@aucksy, drawn by `deploy/panel/ownerStats.js`. Tell him: the app shows more kilos for "All time", because it adds his body weight for pull-ups and dips; the page does not. Then the portfolio chat gets the final address. Proof: his words, and a picture of the live page on his phone size.
- [ ] 5.4 After 5.2 is proven: one line in `scripts/watch/outage.mjs` for https://mettleup.fit/@aucksy.json (200 and a kg above 0), with its case in `watch.test.mjs`.

## Open from build
