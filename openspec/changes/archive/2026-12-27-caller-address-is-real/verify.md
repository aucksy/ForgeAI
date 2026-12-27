# Verify: caller-address-is-real (fresh verifier, 23 Dec 2026, 21:00 IST)

Code read: origin/main a80fa6b3c; supabase, deploy, scripts/ci, apps/hq and .github/workflows are the same as in 86dae4e88.
Proof run: CI 51353130986 (86dae4e88, green).

- DB = `supabase/tests/0178_caller_address_and_idle_sign_ins.sql`, database job 158653863340: "RESULT PASS (83 checks)". The label is the check name.
- PX = `deploy/panel/proxy.test.mjs`, panel job 158653863384; run again on the laptop: 13 pass, 0 fail.
- BL = `deploy/hq/billing.test.mjs`, the same panel job; run again on the laptop: 29 pass, 0 fail.
- "after the go-live" = only the live server can show it; 0178 is not live yet. It is not a PASS.

**Scenarios (32): 29 PASS, 1 NOT PROVEN, 2 after the go-live. Impact map (14): 13 PASS, 1 NOT PROVEN.**

## Scenarios

| Scenario | Proof | Result |
|---|---|---|
| two gyms behind our server | DB 1a, 1b (one shared Cloudflare address, two signed ones); PX "two callers are two addresses" and "carries the caller's address, signed" (signature computed apart from the code) | PASS |
| the sixth new gym in one hour | DB 7sixth (BUSY from A), 7other, 7kept (made from B, B's address kept) | PASS |
| a stranger types wrong codes for an owner's number | DB 8stranger (A gets TOO_MANY_TRIES also with the right code), 8owner (B is in by code) | PASS |
| a typed-in address | PX "an x-mu-caller that a caller types in is replaced, and dropped when we cannot sign"; DB 2wrongsig, 2shape, 2nosig, 2time, 2version | PASS |
| a typed-in Cloudflare address | PX "method, path, query..." shows only that our server does not pass cf-connecting-ip on. That Cloudflare replaces a typed one, straight and through our server, no test can show (the DB test says so). Live step 5.4 | after the go-live |
| an address in an odd form | DB 4mapped, 4mappedhex, 4text | PASS |
| an old signed address | DB 3young (299 s used), 3old (302 s not used), 3future | PASS |
| one phone with many IPv6 addresses | DB 4v6a, 4v6b (the same /64), 4v6c (another network is another caller) | PASS |
| no shared secret | PX "no secret, no address or a signing fault"; DB 6nosecret | PASS |
| still works: sign in with the PIN | DB 9pin, 9open | PASS |
| still works: the PIN lock | DB 9locked (5 addresses, exactly 15 minutes), 9rightpin, 9forgot, 9open | PASS |
| still works: create a gym | DB 7other, 7trial; verified number: `supabase/tests/0061_phone_codes.sql` check 6 (27 checks PASS, same job) | PASS |
| still works: a call without our server | DB 5straight, 5v6, 5both, 5forwarded, 5none, 5badjson; `supabase/tests/0033_terms_acceptance.sql` check 1 makes a gym with only cf-connecting-ip | PASS |
| still works: the member app's calls | PX "a POST is passed on..." and "method, path, query, body and the other headers arrive as sent" | PASS |
| still works: the sign-in log gets its line | DB 8log (exactly one line, address B) | PASS |
| still works: the pop-up after a message | PX "pushAfter tells HQ only after a successful send"; `deploy/panel/worker.js:118` puts the proxy's answer into pushAfter | PASS |
| 30 days with no use | DB 11pull, 11me, 11people, 11status. Every key check goes through `_staff` or `_owner_gym`: I listed the newest body of each function that reads gym_sessions, and no other one lets a key in | PASS |
| 29 days with no use | DB 12pull, 12again, 12me, 12meagain | PASS |
| the go-live day | DB 10column, 10old show the default on a row put in after the migration, so they would stay green if the file gave the old rows a wrong date. The file has no such line (read). Proof is the count before and after, step 5.2 (18 live sign-ins on 23 Dec, 20:52 IST) | after the go-live |
| removed and signed out win | DB 14signedout, 14idle, 14removed | PASS |
| still works: a desk that works every day | DB 12again (each use gives 30 new days), 12onewrite (59 minutes: no write), 12nexthour (61 minutes: one write). The 60 days follow from these; they are not played day by day | PASS |
| still works: web alerts for a live sign-in | DB 13unused (40 days), 13signedout, on `_web_push_live`, which decides who gets one | PASS |
| still works: Forgot PIN for a person who works each day | DB 16ended, 16forgot (the "last seen" date moves only by crm_pull, so it is red without the change) | PASS |
| still works: ten devices | DB 15daily (the daily one is the oldest sign-in), 15new, 15ten, 15out | PASS |
| Starter paid while Pro still ran | DB 17moved, 17due (same paid-until), 17records; BL "online buying off: the planned plan changes still happen" | PASS |
| a lifetime gym | DB 17life | PASS |
| not due yet | DB 17later | PASS |
| HQ's later choice wins | DB 17aplanned, 17anone, 17apro (17atwo: the third gym still moves) | PASS |
| one odd gym does not stop the others | DB 17bcall, 17bodd, 17btwo | PASS |
| still works: HQ sets a plan | `supabase/tests/0030_plans_and_trials.sql` check 5 and the exact count of 6 log lines in check 7 (41 checks PASS, same job) | PASS |
| still works: the nightly reminders | DB 18remind, 18once, 18left; BL "online buying on: plan changes first, then the reminders" and "an error in the plan changes ... does not stop the reminders" | PASS |
| still works: the restore drill | `scripts/backup/ci_drill.sh` is green (125 tables identical), but gym_sessions had 0 rows in it, so it would stay green if used_at were lost. The backup copies each whole row (`_hq_backup_build`, 0169), so a loss is not expected. Wanted: one sign-in row in the drill (it is there since 24 Dec) | PASS (27 Dec 2026). Since 46d0f2c23 the drill puts in one open and one ended sign-in (`drill-open`, `drill-ended`) and compares each whole row before and after, `used_at` too; only `ended_at` may differ, because a restore ends open sign-ins. Green in CI 51992107200, job database |

## Impact map ("still works")

| Row | Proof | Result |
|---|---|---|
| Sign in with PIN or code | DB 9pin, 8owner | PASS |
| 5 wrong tries lock a PIN | DB 9locked, 9rightpin | PASS |
| Create a gym from the website | DB 7sixth, 7other | PASS |
| Panel open all day at a desk | DB 12again, 12onewrite, 12nexthour | PASS |
| Calls straight to the gym server | DB 5straight, 5v6 | PASS |
| Member app through our server | PX "method, path, query, body and the other headers arrive as sent" | PASS |
| HQ sign-in log and terms record | DB 8log; 0033 check 1 (the terms record keeps the hash of `_caller_ip()`) | PASS |
| Phone alerts after a panel call | PX "pushAfter tells HQ only after a successful send" | PASS |
| Web alerts of a signed-in browser | DB 13unused, 13signedout | PASS |
| Nightly job of HQ, same order | `deploy/hq/backup.test.mjs:191` "the Cron Trigger at 03:00 runs the backup first, then the clean-up" (exact list, hq_plan_changes_due last), panel job; the usage report after it: `deploy/hq/worker.js:283`, not changed | PASS |
| HQ sets a gym's plan by hand | DB 17aplanned, 17anone, 17apro | PASS |
| "Forgot PIN" after 90 quiet days | DB 16forgot; a person who did not use it is still refused: `supabase/tests/0123_prove_again.sql` (10 checks PASS) | PASS |
| The 10 devices of one person | DB 15daily, 15out | PASS |
| Nightly backup | as "the restore drill": no gym_sessions row in the drill then; it is there now | PASS (27 Dec 2026) |

## After the go-live

- Before it, read live 23 Dec 2026, 20:52 IST by the main chat: the 9 live functions are equal to the named files (spaces ignored), 18 live sign-ins, 0 planned plan changes, 1 row in phone_code_settings.
- Still to do: tasks 5.2 (same count, live test), 5.4 (two callers are two addresses; typed-in addresses change nothing), 5.5 (the plan change line in the nightly log). 5.4 also shows that the two secrets are the same; no test can.

## Go-live, 23 Dec 2026 (Websites chat, his Chrome, Supabase SQL editor)

| Step | Read | Result |
|---|---|---|
| 5.1 before, 20:52 IST | the 9 live functions against 0010, 0011, 0022, 0028, 0030, 0048, 0122 | same |
| 5.2 the file, 21:09 IST | sha256 e02644eab6bd61fb..., from main a80fa6b3c; 12 functions read back | same as the file |
| the go-live day | sign-ins with no end 19, live by the new rule 19 | PASS: nobody was signed out |
| rights | hq_plan_changes_due: only service_role; _session_live: not for anon or authenticated | PASS |
| self-test, 21:12 IST | supabase/tests/0178 in the live editor, always undone | RESULT PASS (83 checks) |
| 5.3 panel, 22:20:57 IST | main 4d0f0f2b6, tag deploy-panel-20261223T164926Z, Worker version 9b9ecd3f; way back 7d14adcf | live |
| 5.3 HQ, 22:25 IST | same commit, tag deploy-hq-20261223T165411Z, Worker version 9a69eba1; way back 142a7350 | live |
| 5.4, 22:26 to 22:28 IST | one wrong sign-in for each of 3 robot numbers from one laptop: through our server, through our server with a typed-in x-mu-caller and x-forwarded-for, and straight to the gym server with the same typed-in headers. Read back: 3 tries, all 3 with the same real address, 0 with the typed-in address, 0 empty. A typed-in cf-connecting-ip gets 403 from Cloudflare on both ways | PASS: the laptop has its own address on both ways, so the two secrets are the same |
| 5.4, other callers | gym_access_log in the 7 minutes after the deploy: 5 rows, 3 different addresses (counts only) | PASS |
| 5.4, not done | a sign-in from a GitHub machine and two new robot gyms (gym_creator_ips); the same function _caller_ip() fills all of them | not needed for the go-live |
| nobody signed out, 22:28 IST | live sign-ins 23 (19 before) | PASS |
| 5.5, 27 Dec 2026, 03:00:13 IST | the live log of the nightly HQ run: "[billing-cron] plan changes 0" (it looked; no plan change was due that night) | PASS |
