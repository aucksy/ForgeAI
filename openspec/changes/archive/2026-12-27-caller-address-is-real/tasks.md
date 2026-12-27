# Tasks (supabase, deploy/panel, deploy/hq)

Commit subjects: `R-1221 F550: <what>`. Each test is red on the old code first; write the red line under the task.

## 1. Database (supabase)
- [x] 1.1 `supabase/tests/0178_caller_address_and_idle_sign_ins.sql`: one check for each scenario that the database answers, in the form of `supabase/tests/0173_gym_day_limits.sql`; addresses are set with `set_config('request.headers', ...)` as in 0048's test. Proof: red without 0178 (CI database job).
  Red without 0178 (`BUSY` from gym_create_online), then green with it: run 51346241644 (try/caller-address-db, 23 Dec 2026).
- [x] 1.2 `supabase/migrations/0178_caller_address_and_idle_sign_ins.sql`: design A2, B1 to B4, C1, with a header: what, why, and the undo of the design as SQL. Whole new bodies copied from the versions named in the design. Grants as before; `_session_live` for nobody. Proof: the CI database job is green, 0178 runs twice.
  run 51346241644 (try/caller-address-db, 23 Dec 2026): 0178 twice in a row, then all 137 database tests green.
- [x] 1.3 After the code review: `supabase/migrations/0178_caller_address_and_idle_sign_ins.sql` (`hq_set_plan` drops a planned change; only monthly and yearly gyms move; the undo drops `used_at`) and checks 17a and 17b in `supabase/tests/0178_caller_address_and_idle_sign_ins.sql`. Proof: the CI database job; NOT RUN yet with these lines. RED on the version before the review: run 51350262060, "new row for relation gyms violates check constraint gyms_plan_billing_check" (the odd gym). GREEN: the database job of the landing build.

## 2. Our server (deploy/panel)
- [x] 2.1 `deploy/panel/proxy.test.mjs`: signed header for rpc calls, a typed-in header is replaced or dropped, no secret, no address, body and other headers unchanged, not on other paths. Proof: red first.
  Red on the old code (23 Dec 2026): `x-mu-caller was null, 1 !== 4`; typed-in header `'192.0.2.66'`, wanted `'203.0.113.5'`; WebSocket cookie `'x=1' !== null`.
- [x] 2.2 `deploy/panel/proxy.js`, `deploy/panel/worker.js`: design A1. Proof: `node --test deploy/panel/proxy.test.mjs`: 13 pass, 0 fail.

## 3. HQ (deploy/hq)
- [x] 3.1 `deploy/hq/billing.test.mjs`: buying off = plan changes still run; NOT_READY; an error does not stop the reminders. The two old assertions of the test "nightly billing" (lines 298 and 300) change: buying off asks only `hq_plan_changes_due`; each call gets an answer by its name. Proof: red first.
  Red on the old code (23 Dec 2026): buying off, wanted `moved: 2`, got no such field; buying on, `downgraded: 1`, wanted `3`; an error, `0 !== 1` log lines.
- [x] 3.2 `deploy/hq/billing.js`: design C2. Proof: `node --test deploy/hq/billing.test.mjs`: 29 pass, 0 fail.

## 4. Papers
- [x] 4.1 `docs/changes/R-1221.json`, `docs/system-map` rows F-server-102, F-server-432, F-server-226 and the sign-in rows. Proof: card check and system map test.
- [x] 4.3 `docs/WHATSAPP-SETUP.md`: the line about the two secrets (design). Proof: git diff.
- [x] 4.2 `apps/dashboard/src/crm/logic/whatsNew.ts`: none: owners see no new thing until the panel's words for "idle" are live; that change writes the news. Proof: this line.

## 5. Live (after his yes, one step in each call)
- [x] 5.1 (23 Dec 2026, 20:52 IST: all 9 live functions the same as the files, spaces ignored) Before: read the live bodies of the 9 changed functions and compare them with the files that the design names (`supabase/migrations/` 0010, 0011, 0022, 0028, 0030, 0048, 0122; schema only). A difference stops the step. Proof: a dated line for each function, same or different.
- [x] 5.2 (23 Dec 2026, 21:09 IST: 0178 ran once; 12 of 12 functions read back as in the file; 19 sign-ins open, 19 of them live; 21:12 IST self-test "RESULT PASS (83 checks)") Count the live sign-ins before (`ended_at is null`), run `supabase/migrations/0178_caller_address_and_idle_sign_ins.sql` once, count again with `public._session_live(x)`: the same number. Then `supabase/tests/0178_caller_address_and_idle_sign_ins.sql` in the SQL editor (it always ends in an error, so it changes nothing). Proof: "RESULT PASS".
- [x] 5.3 Panel deploy (`deploy/panel/worker.js`), HQ deploy (`deploy/hq/worker.js`). Proof: version read.
- [x] 5.4 Two callers: one wrong sign-in for a robot number from this laptop and one from a GitHub machine, both through our server (`deploy/panel/proxy.js`): 2 different addresses in `gym_signin_fails` (count only). Two robot gyms, one from each place: 2 different addresses in `gym_creator_ips`. A typed-in x-mu-caller and a typed-in cf-connecting-ip (through our server and straight) change nothing. Proof: the dated counts.
- [x] 5.5 (27 Dec 2026, 03:00:13 IST: "[billing-cron] plan changes 0") The next morning: HQ nightly log has the line of the plan changes (`deploy/hq/billing.js`, "[billing-cron] plan changes"). Proof: the dated log line.

## Open from build

- Task 1.2 asks for the proof "0178 runs twice", but the CI database job runs each migration once. My pick: no change in CI; the file is written to run twice (add column if not exists, create or replace), and step 5.2 runs it two times in a row on the live server. Answer: proved in run 51346241644, twice in a row; step 5.2 needs one run.
- Task 1.1 asks for red without 0178, and CI only runs with 0178. My pick: one try-out run on a lab/ branch with the test and without the migration, before land/. Answer: proved in the same run, red without 0178.
- Design C2 does not say what the job answers when the plan changes fail and online buying is off. My pick (built): `{ skipped: 'not set up', moved: 0 }` and one error line in the HQ log. Answer: yes, as built.
