# Tasks (supabase, deploy/panel, deploy/hq)

Commit subjects: `R-1221 F550: <what>`. Each test is red on the old code first; write the red line under the task.

## 1. Database (supabase)
- [ ] 1.1 `supabase/tests/0178_caller_address_and_idle_sign_ins.sql`: one check for each scenario that the database decides, in the form of `supabase/tests/0173_gym_day_limits.sql`; addresses are set with `set_config('request.headers', ...)` as in 0048's test. Proof: red without 0178 (CI database job).
- [ ] 1.2 `supabase/migrations/0178_caller_address_and_idle_sign_ins.sql`: design A2, B1 to B4, C1, with a header: what, why, and the undo of the design as SQL. Whole new bodies copied from the versions named in the design. Grants as before; `_session_live` for nobody. Proof: the CI database job is green, 0178 runs twice.

## 2. Our server (deploy/panel)
- [ ] 2.1 `deploy/panel/proxy.test.mjs`: signed header for rpc calls, a typed-in header is replaced or dropped, no secret, no address, body and other headers unchanged, not on other paths. Proof: red first.
- [ ] 2.2 `deploy/panel/proxy.js`, `deploy/panel/worker.js`: design A1. Proof: `node --test deploy/panel/proxy.test.mjs`.

## 3. HQ (deploy/hq)
- [ ] 3.1 `deploy/hq/billing.test.mjs`: buying off = plan changes still run; NOT_READY; an error does not stop the reminders. The two old assertions of the test "nightly billing" (lines 298 and 300) change: buying off asks only `hq_plan_changes_due`; each call gets an answer by its name. Proof: red first.
- [ ] 3.2 `deploy/hq/billing.js`: design C2. Proof: `node --test deploy/hq/billing.test.mjs`.

## 4. Papers
- [ ] 4.1 `docs/changes/R-1221.json`, `docs/system-map` rows F-server-102, F-server-432, F-server-226 and the sign-in rows. Proof: card check and system map test.
- [ ] 4.3 `docs/WHATSAPP-SETUP.md`: the line about the two secrets (design). Proof: git diff.
- [ ] 4.2 `apps/dashboard/src/crm/logic/whatsNew.ts`: none: owners see no new thing until the panel's words for "idle" are live; that change writes the news. Proof: this line.

## 5. Live (after his yes, one step in each call)
- [ ] 5.1 Before: read the live bodies of the 8 changed functions and compare them with the files (schema only). A difference stops the step.
- [ ] 5.2 Count the live sign-ins, run 0178, count again: the same number. Then the test file in the SQL editor (it always ends in an error, so it changes nothing). Proof: "RESULT PASS".
- [ ] 5.3 Panel deploy, HQ deploy. Proof: version read.
- [ ] 5.4 Two callers: one wrong sign-in for a robot number from this laptop and one from a GitHub machine, both through our server: 2 different addresses in `gym_signin_fails` (count only). Two robot gyms, one from each place: 2 different addresses in `gym_creator_ips`. A typed-in x-mu-caller and a typed-in cf-connecting-ip (through our server and straight) change nothing.
- [ ] 5.5 The next morning: HQ nightly log has the line of the plan changes.

## Open from build
