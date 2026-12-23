# Design

Code read: main 4a24c6cb9. One database file: `supabase/migrations/0178_caller_address_and_idle_sign_ins.sql`, safe to run twice.

## A. The true address

**A1. Our server signs it.** `deploy/panel/proxy.js`:
- `handleProxy(request, url, env, fetchImpl = fetch)`; `worker.js:118` passes `env`. The tests that call it with a fetch as third value change with it.
- `DROP` gets `x-mu-caller`, so a header that a caller types in never goes on.
- The WebSocket branch (line 43) goes on with `forwardHeaders` too; today it sends all headers, also cookies.
- For each path under `/sb/rest/` with a `CF-Connecting-IP` and `env.PHONE_CODE_SECRET`: set
  `x-mu-caller: v1|<ip>|<unix seconds>|<sig>`, sig = `hmacHex(secret, 'caller|' + ip + '|' + seconds)` (`hmacHex`, phoneCode.js:87).
- No secret, no address or an error while signing: no header, one `console.warn` line without the address. The request always goes on.
- The secret is the one that migration 0061 already shares with the gym server (`phone_code_settings`). No new key.

**A2. The gym server reads it.** `public._caller_ip()` (0011:35, the only version), same name, same answer type:
1. Header `x-mu-caller` with 4 parts, `v1`, seconds of 10 digits at most 300 s from now (both ways), and `_phone_sig_ok('caller|'||ip||'|'||s, sig)`: that ip.
2. Else `cf-connecting-ip` (set by Supabase's own Cloudflare; a caller cannot type it).
3. Else `''`. The old third choice `x-forwarded-for` goes away: a caller can type it.
4. The ip is made one form by a new function `public._ip_form(p text) returns text` (immutable, fixed search_path, for nobody): trimmed, read as `inet`;
   IPv4 = `host(ip)` (never `::text`, which adds `/32`); an IPv4 inside IPv6 (`::ffff:0:0/96`) = that IPv4; other IPv6 = its first 64 bits,
   `network(set_masklen(ip, 64))::text`, because one phone changes the other half itself. A text that is not an address = null.
A signed address that is null, no 0061 row, or any other fault goes to choice 2. `''` comes only when choice 2 is not an address either. Never an
error: a sign-in must not fail because of this. (`''` switches off the 5-gyms limit, 0061:163, as today.)

**A3. Who uses it, no change in them:** `staff_sign_in` (0048:282), `gym_create_online` (0061:140), the triggers of the HQ
sign-in log (0028:93-127), `crm_pull` (0028:150), the terms record (0033:87).

**A4. Order.** Both orders are safe. Database first: no header comes, choice 2, as today. Server first: the header is not read, as today.
Old rows in `gym_signin_fails` and `gym_creator_ips` hold the shared address; they stop to count after 15 minutes and 1 hour.

## B. A sign-in ends after 30 days with no use

**B1.** `gym_sessions.used_at timestamptz not null default now()`. Every sign-in of today starts at the go-live. New ones get it from the default.
**B2.** New function `public._session_live(x public.gym_sessions) returns boolean`: `x.ended_at is null and x.used_at > now() - interval '30 days'`.
It is `stable` with a fixed search_path (security.sql:203). `_staff` (0010:109), `_owner_gym` (0010:121) and the `devices` count in `owner_people`
(0122:103) use it in place of `x.ended_at is null`. The bodies stay the same otherwise. A dead one answers `BAD_KEY`, as every ended key.
`_new_session` (0010:149) keeps 10 devices for each person: its order becomes `public._session_live(gym_sessions) desc, used_at desc, created_at desc`, so
an unused sign-in goes first and never the desk in daily use.
**B3. Use is marked by the server.** `crm_pull` (0028:142; every open panel asks it, all roles) and `staff_me` (0048:443): after the key is accepted,
`update gym_sessions set used_at = now(), last_seen_at = now() where key_hash = _hash_key(p_key) and ended_at is null and used_at < now() - interval '1 hour'`. At most one write an hour.
`last_seen_at` moves too, because "Forgot PIN" refuses a person not seen for 90 days (0123:86). Today only `staff_me` writes it and the panel calls
that almost never, so a person who works each day is "not seen". HQ's "live devices" (0026:166, 217) becomes true by the same write.
`staff_me` keeps its own 5-minute write of `last_seen_at`.
**B4.** `staff_key_status` (0022): new answer `idle`, after `removed` and `signed_out`, before `live`. The panel of today reads an unknown word as `unknown`.
**B5.** Old owner keys (`gym_owner_keys`) have no sign-in time and do not change.
**B6.** Web alerts do not change: `_web_push_live` (0076:64) stays as it is, so a browser gets alerts until somebody signs it out. Reason: HQ deletes the
alert row of a sign-in that is not live (0076:170), and an owner who only reads alerts would lose complaints and join requests with no word.
A tap on the alert opens the sign-in page.

## C. The planned plan change does not wait for online buying

**C1.** New function `public.hq_plan_changes_due(p_now timestamptz default now()) returns jsonb`: the first part of `hq_billing_daily` (0063:527), same
guard, same `forgeai.hq` setting: `{"moved": n}`. Only `service_role` may call it.
One condition is new: only a gym with `billing in ('monthly', 'yearly')` moves. `gyms_plan_billing_check` refuses a plan with billing null, and that
one refusal would roll the call back for all gyms, every night.
**C3.** `hq_set_plan` (0030:147) also deletes the gym's row in `gym_plan_changes`: HQ's own later choice replaces a switch planned earlier
(0063:284 has the same rule for a payment).
**C2.** `runBillingDaily` (deploy/hq/billing.js:416) calls it first, always. NOT_READY (0178 not live) = go on as today. Then, only with
online buying on, `hq_billing_daily` for the reminders, unchanged: its own delete finds nothing left. Answer when buying is off:
`{ skipped: 'not set up', moved: n }`; when it is on: `downgraded` = moved + what `hq_billing_daily` says, so the log stays true; an error in C1 is logged and does not stop the reminders.

## Undo (in the header of 0178, as SQL)

1. `update gym_sessions set ended_at = now() where ended_at is null and used_at < now() - interval '30 days'` (else a lost phone's sign-in comes back).
2. The old bodies of the 9 changed functions, from the files that the design names.
3. `drop function _session_live, _ip_form, hq_plan_changes_due`.
4. `alter table public.gym_sessions drop column if exists used_at`: if it stayed, a second 0178 later would read old dates and sign daily users out at once.

## When the two secrets are not the same

Then no signature is right and all gyms share one address again, with no error. So `docs/WHATSAPP-SETUP.md` gets one line: both secrets change
together, and after a change run this count: how many different addresses the last 20 rows of `gym_access_log` hold. One = wrong.

## Who sees what

none: no screen changes in this change.

## Other side

none: no action of one side needs an answer of the other; the panel's new words for `idle` are in the Admin Panel chat's change.

## Impact map

| What it touches | Today | After | Still works check |
|---|---|---|---|
| Sign in with PIN or code | works | works | still works: sign in with the PIN |
| 5 wrong tries lock a PIN | locks | locks | still works: the PIN lock |
| Create a gym from the website | works, 5 an hour for all | works, 5 an hour for each address | still works: create a gym |
| Panel open all day at a desk | stays signed in | stays signed in | still works: a desk that works every day |
| Calls straight to the gym server when our address fails | true address | true address | still works: a call without our server |
| Member app through our server | works | works, one more header | still works: the member app's calls |
| HQ sign-in log and terms record | shared address | true network | still works: the sign-in log gets its line |
| Phone alerts after a panel call (`pushAfter`) | sent | sent | still works: the pop-up after a message |
| Web alerts of a signed-in browser | sent | sent | still works: web alerts for a live sign-in |
| Nightly job of HQ: backup, clean-up, reminders, usage | runs in order | the same order | still works: the nightly reminders |
| HQ sets a gym's plan by hand | a change planned earlier undoes it later | HQ's choice stays | still works: HQ sets a plan |
| "Forgot PIN" after 90 quiet days | refuses also a person who worked each day | refuses only a person who did not use it | still works: Forgot PIN for a person who works each day |
| The 10 devices of one person | the oldest sign-in ends | an unused one ends first | still works: ten devices |
| Nightly backup | copies all columns | the new column too | still works: the restore drill |
