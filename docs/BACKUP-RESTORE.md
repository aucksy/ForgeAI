# Nightly backup and restore drill

Written 3 Nov 2026 (launch audit: ops #1, owner #1). **LIVE since 4 Nov 2026** (owner yes; 0052 applied live, HQ version d158fba5 deployed; first copy the night of 4-5 Nov). Switching it on needed the owner's yes
(it changes the live gym server and deploys HQ).

## What it does
Every night at 03:00 India time, HQ's existing Cron Trigger takes one copy of all gym data and keeps it for 7 days (the privacy page and gym agreement promise backups expire within 7 days).

| Part | What | Cost |
|---|---|---|
| The read | With the HQ key HQ already holds: `hq_backup_make()` (0188) writes the copy into a closed side table in pieces of about 6 MB, all from one moment, then HQ fetches piece after piece. Every public table, and the sign-in accounts **without** password hashes or tokens. When the pieces cannot be made: one call to `hq_backup_snapshot()` (0052), as before 0188. | Free, no new secret |
| The store | Cloudflare KV, binding `BACKUP`, keys `snap/<India day>/part/<n>` + `snap/<day>/meta`. Stored byte for byte. Every key expires after 7 days, so KV deletes old copies by itself. | Free plan: 1 GB, 1,000 writes a day. A copy uses a handful of writes. |
| The alarm | `https://hq.mettleup.fit/backup/status` says only fresh / not fresh. The watch workflow reads it and opens a GitHub issue ("Outage: Nightly backup") when last night failed or the newest copy is over 30 hours old. | Free |
| The proof | CI's database job runs `scripts/backup/ci_drill.sh` on every push: copy, wipe everything, restore, and every table must match row for row (the two left-out tables must be empty). It also proves the phone member's same account, "Forgot PIN" and an old copy after a restore. | Free |

Code: `deploy/hq/backup.js` (+ `backup.test.mjs`), `supabase/migrations/0052_hq_backup.sql` (+ `supabase/tests/0052_hq_backup.sql`),
`0135_backup_one_moment.sql`, `0169_backup_in_time.sql` (each with its test in `supabase/tests`; 0169 also
`scripts/backup/ci_timeout_check.sh`),
`scripts/backup/restore.mjs`, `scripts/backup/ci_drill.sh`.

**Not in the copy:** files in Supabase Storage (gym logos, member photos taken at the desk, workout report files).
Logos can be uploaded again; desk photos and report files would be lost if the whole project were lost. Copying
them needs a second step (Storage list + download per file), which the free plan's 50 calls per run cannot do in one
night for a big gym. Left out on purpose for now; revisit when Supabase Pro (which keeps its own daily backups) is decided.

**Also not in the copy (0179, R-1224):** staff PINs (`gym_staff_pins`) and sign-in codes (`gym_signin_codes`). The copy
holds no PIN and no sign-in code. The key that proves a phone number is still in it, until its own change. The copy
names both tables under `leftOut`. Sign-ins (`gym_sessions`) stay in it, because
"Forgot PIN" needs to know when a person last signed in; the restore ends every open one. The secret in
`phone_code_settings` stays in it too, because it finds each phone member's account. What to do after a restore: "After
every restore" below. A copy from before 0179 still has both tables and is restored as before.

**Limits (R-844, 9 Dec 2026):** the copy is written to the store part by part as it arrives (20 MB at a time), so
the Worker's memory never holds the whole copy. What is left: the database builds the copy as ONE value (Postgres
refuses one over 255 MB; we treat 200 MB as the ceiling), the store's room for 7 nights (KV 1 GB; R2 10 GB free), and
the backup call's statement time limit. `deploy/hq/backupWatch.js` compares last night's size and read time with all
three and puts ONE line on HQ's "Needs you" at 60% and at 80% of the tightest, long before a night fails.

**Time limit (F463, 0169, 21 Dec 2026):** the HQ key's calls get 8 seconds from the Supabase Data API. The copy's read
time (database plus download) grew to 10.5 s on 17 Dec, and every night from 18 Dec failed ("gym server answered 500",
very likely a statement time-out). 0169 gives `hq_backup_snapshot()` and the keep-for clean-up `hq_keep_rules_run()`
their own limit of 55 s (the Data API applies a called function's own statement_timeout; Supabase caps API calls at
60 s; every other HQ call keeps 8 s; `scripts/backup/ci_timeout_check.sh` proves it in CI). It also builds the copy in
one pass (before, each of the 121 tables rewrote the whole copy built so far). A
refused call logs the database's own code and message (never its details), e.g. "gym server answered 500 (57014:
canceling statement due to statement timeout)". In rare errors a Postgres message can name a value; the log and the KV
status are private (never on /backup/status).
**Since 22 Dec 2026 (0170) the copy call is cut at 8 s again:** with 55 s, the 22 Dec run went on until the small server
restarted (very likely out of memory). The clean-up keeps its 55 s. The watch compares the read time with 8 s.
Never run a copy by hand after 18:30 UTC on a day the 03:00 IST run follows: the bucket lock keeps that India day's
first copy, so the night run could not write its parts.

**In pieces (R-1229, 0188; built 24 Dec 2026, live after the owner's yes):** the 8 s above are enough for about 9 MB, that is
70 to 150 more members with a photo. With 0188 the database holds one piece in memory, not the whole copy, and has 55 s; HQ
takes at most 16 pieces (`MAX_PIECES` in `deploy/hq/backup.js`), about 96 MB, if the 55 s and the 450 MB below allow it. Joined, the pieces are the same document as
before, so everything below stays the same. HQ's "Needs you" warns at 60% and 80% of each of the three, and when a
good night had to use the old way. The side table (`hq_stage`, no key but the server's own reads it) is emptied by HQ after
the copy and by a database timer at 03:40 India time. The database refuses to make pieces that could bring it over 450 MB of
its free 500 MB ("NO_ROOM"). The restore SQL puts the rows back in batches of about 1 MB in one transaction: as one value, a
copy of 105 MB needed 1,114 MB of the database's memory (cloud test, 24 Dec 2026). Proof in CI: `scripts/backup/ci_drill.sh` (both ways), `ci_moment.sh`, `ci_big_copy.sh` (100 MB).

**One moment (0135):** every table and the sign-in accounts are read from one moment of the database, so a payment
and its receipt are both in a copy or both out. Bytea columns (member desk photos, key fingerprints) are packed as
base64, about a third smaller than before; the restore turns them back.

**The web database (R-844):** the panel's Cloudflare D1 database `forgeai-web` (online payments, payment links, sealed
payment-company keys, leads, help questions, AI limits) is copied the same night into `web/<day>.json`, beside the gym
copy. Before 9 Dec 2026 it was in no copy at all. Since R-1224 it leaves out the sign-in codes, which live 10
minutes (`phone_codes`, `phone_code_asks`), and the "Verify with WhatsApp" tries, kept 2 days (`phone_inbound`). It names
the three tables under `leftOut`. An older copy that holds them is restored as before.

## Switching it on (owner's yes; about 10 minutes, all free)
1. **Make the store.** From `deploy/hq` (never `apps/dashboard`): `npx wrangler kv namespace create forgeai-backups`.
   It prints an `id`. Give it to Claude (not a secret), or paste it into `deploy/hq/wrangler.jsonc` in place of the
   commented `kv_namespaces` line: `"kv_namespaces": [{ "binding": "BACKUP", "id": "<the id>" }],`
2. **Add the read to the gym server.** Supabase -> SQL Editor -> paste `supabase/migrations/0052_hq_backup.sql` -> Run.
   It only adds one function; nothing existing changes.
3. **Deploy HQ.** From `deploy/hq`: `npx wrangler deploy`. Note: this also deploys any other HQ change waiting on `main`.
4. The next morning: `https://hq.mettleup.fit/backup/status` shows `"fresh":true,"lastRunOk":true`.

## Second account (R-844; owner's pick 1B, 2 Dec 2026)
The copies move out of the account they protect, into R2 in a second free Cloudflare account
("Simpleapps108@gmail.com's Account", made 2 Dec 2026). Free: 10 GB stored, 1 million writes a month. Until all four
values below are set, HQ keeps writing to KV exactly as before.
1. **Owner only:** in the second account, R2 Object Storage -> "Add R2 subscription to my account" ($0; it accepts
   Cloudflare's terms, so it is his click).
2. Claude: create bucket `mettleup-backups` (location: Asia-Pacific). Add a bucket lock rule "keep 6 days" (no change and
   no delete for 6 days, even with a valid key) and a lifecycle rule "delete objects after 6 days". The Worker never
   deletes (G2, 9 Dec 2026): a takeover of the main account cannot wipe the copies, and the lifecycle rule keeps the
   privacy notice's 7 days (it removes expired objects within about a day). HQ warns ("keeping-long") when a day older
   than 8 nights is still stored. A rerun on the same night is refused by the lock: that night already has a copy.
   Note: Cloudflare may ask for a payment card to switch R2 on, even on the free plan; use above 10 GB would be billed.
3. Claude: R2 -> Manage API tokens -> Create token: "Object Read & Write", ONLY bucket `mettleup-backups`, no expiry
   date beyond a year. Save its Access Key ID and Secret as HQ secrets from `deploy/hq`:
   `npx wrangler secret put BACKUP_R2_KEY_ID` and `npx wrangler secret put BACKUP_R2_SECRET`.
4. Claude: set vars `BACKUP_R2_ACCOUNT` (the second account's id) and `BACKUP_R2_BUCKET` in `deploy/hq/wrangler.jsonc`,
   apply `supabase/migrations/0135_backup_one_moment.sql` (owner's yes: live database), deploy HQ (owner's yes).
5. The next morning: `/backup/status` is fresh, and the KV `status` says `"store":"r2"`. KV copies expire within 7 days.

## Restore drill (owner's pick 2B: Claude runs it monthly on staging, then wipes it)
HQ's "Needs you" says "The monthly restore check is N days late" once the last drill is over 35 days old, and "has
never been restored for real" until the first one. After each drill: add a row to the table below AND set the date
HQ reads: from `deploy/hq`,
`npx wrangler kv key put --binding BACKUP --remote drill/last '{"at":"<ISO time>","ok":true}'` (`"ok":false` if it failed).

| Date | Copy day | Tables | Rows | Sign-in accounts | Web tables / rows | Gym totals match | Result | Minutes |
|---|---|---|---|---|---|---|---|---|
| 23 Dec 2026 (21:43-21:59 UTC 22 Dec) | 2026-12-23 | 123 | 9,522 | 13 | 20 tables, 1,020 rows (+ 9 d1_migrations rows, never restored) | Yes: the real gym and 3A9DE2 match live, except 11 rows the 21:30:22 UTC clean-up deleted after the copy (6 access log, 4 desk reveals, 1 once key) | PASS: every row of every table identical, gym and web. Found: the steps below stopped at the setup rows (step 4 added) | 16 |

### Web database part of the drill
1. With R2 on: `node scripts/backup/restore.mjs --r2 <day> <private folder>` (the four BACKUP_R2_* values in the
   environment) downloads the parts and `web.json`. With KV: `npx wrangler kv key get --binding BACKUP --remote "web/<day>.json" > web.json`.
2. `node scripts/backup/restore.mjs --web web.json -o web.sql` prints each table's rows: write them down.
3. Make a throwaway D1 database (`npx wrangler d1 create mu-drill-<day>`), apply `deploy/panel/migrations` to it, then
   `npx wrangler d1 execute mu-drill-<day> --remote --file web.sql`. Compare the counts (the tables that step 2 names as
   "Not in this copy" stay empty, and that is right), then delete the database
   (`npx wrangler d1 delete mu-drill-<day>`) and the files.

## Gym database part of the drill (staging)
Uses the staging project "mettleup-staging" (made 29 Oct 2026, launch plan A2). It must have **every migration
applied (0052 too) and no gym data**: if it has test rows, restore into a fresh free project instead, or the restore
stops at the first table that has rows (on purpose).

1. **Pick a copy.** With R2 on (since Dec 2026): `node scripts/backup/restore.mjs --r2 <day> <private folder>` downloads
   every part, then go to step 3. With KV, from `deploy/hq`: `npx wrangler kv key list --binding BACKUP --remote --prefix snap/` and pick the
   newest day that has a `meta` key. Read it: `npx wrangler kv key get --binding BACKUP --remote "snap/<day>/meta"`
   (it says how many `parts`).
2. **Download it.** For each part n = 0, 1, ...:
   `npx wrangler kv key get --binding BACKUP --remote "snap/<day>/part/<n>" > part-<n>.json`
   Keep these files private: they hold members' names and phone numbers. Delete them after the drill.
3. **Make the restore file.** From the repo root: `node scripts/backup/restore.mjs part-0.json [part-1.json ...] -o restore.sql`.
   It prints the tables and row counts in the copy. Write them down.
4. **Empty the setup rows** (drill of 23 Dec 2026: without this the restore stops with "public.app_config already has
   rows", because the migrations themselves add rows to app_config, keep_rules, plan_features, db_read_log_state and
   phone_gym_check_settings; the copy brings all of them back). Only on staging or a brand-new project, never live:
   `do $$ declare l text; begin if (select count(*) from public.gyms) <> 0 or (select count(*) from auth.users) <> 0 then
   raise exception 'not empty'; end if; set local session_replication_role = replica; select string_agg(format('public.%I',
   relname), ', ') into l from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p');
   execute 'truncate table ' || l; end $$;`
   **No psql or database password?** (23 Dec 2026, his personal Chrome; since R-1229 the rows stand inside the restore SQL, so
   one table is enough): make one text table on staging, load the restore SQL without its two lines `begin;` and `commit;` as
   base64 CSV rows with Table Editor -> Insert -> Import data from CSV, check the md5, then `execute` it in one `do` block in
   the SQL editor (CI proves the `do` block part: `ci_drill.sh`, second round). Before loading, turn on row level security on the
   table and revoke all on it from anon and authenticated. Drop it in the wipe. This way holds the whole file in the
   database's memory: for a copy over 20 MB use psql.
5. **Restore into STAGING, never live.** Supabase (staging) -> Connect -> copy the "Session pooler" connection string, then
   `psql "<staging connection string>" -v ON_ERROR_STOP=1 -f restore.sql`.
   It ends with `RESTORE OK: <n> tables, <rows> rows, <accounts> sign-in accounts`. A line `RESTORE: not in this copy` names
   tables that are newer than the copy: if step 4 emptied one, run the `insert` lines of its migration again. If any table already has rows,
   or any count differs, it stops and keeps nothing. If staff PINs or sign-in codes are there, it stops before it writes
   and prints the command that empties them; run that command only on staging or a new project, never live.
   Then read "After every restore" below; the tool of step 3 prints the same steps.
6. **Check the gym's totals** on staging against what the live admin app showed that morning: number of members,
   this month's money collected, today's check-ins, open dues. Write the result and the date in PROGRESS.md.
7. **Drill only, never on a real restore:** wipe staging (every public table, auth.identities, auth.users) and delete `part-*.json` and `restore.sql`.

## After every restore (a copy with `leftOut`, since 0179)
1. **Nobody has a PIN and nobody is signed in.** Each person taps "Forgot PIN" and proves the number with WhatsApp to
   make a new PIN. This does not work for a person who has not signed in for 90 days: the owner makes a new sign-in code
   for that person (Staff & sign-in); for an owner, HQ makes it ("Owner lost their sign-in"). A very old owner key (`gym_owner_keys`) still opens its gym.
2. **Never change the secret in `phone_code_settings`.** It came back with the copy, and it finds each phone member's
   account: with another secret every phone member gets a new, empty account. The Worker's `PHONE_CODE_SECRET` must be
   the same value.
3. **Pop-ups for owners stop** until each owner signs in and switches alerts on again (the push job removes browsers
   whose sign-in has ended). On a real restore, tell the owners.

## Restoring for real (the live project is lost or corrupted)
Steps 1 to 6 (step 4, the setup rows, too), into a NEW Supabase project with every migration applied. **Never do step 7's
wipe here:** only delete the downloaded files. (Never restore over the damaged one: the restore refuses
a non-empty database on purpose). Then point the apps at the new project (app config, Worker `SUPABASE_URL` vars and
keys), and follow "After every restore" above. Email-and-password accounts need "Forgot password"; Google sign-ins work as before. Everything after the copy's
time is lost: at most one day.


## Rules for the monthly restore check (G2, 9 Dec 2026)

- Machine only. The drill prints counts per table and pass or fail, never a row. No person reads member data.
- Before loading: switch off every sender on staging (`select cron.unschedule(jobid) from cron.job;`, no push, email or
  WhatsApp keys on staging). After the check: wipe staging and delete the downloaded files in the same run, success or
  failure.
- Staging is mettleup-staging in Mumbai. Never restore into a project outside Mumbai.
- After a full restore: re-run the panel's "paid, not recorded" retry and compare paid web payment requests against the
  gym's receipts by receipt number before reopening.
- Payment-company keys in the web copy are sealed. The unseal key lives only as a Worker secret in the main account and
  cannot be read back: a follow-up card makes a safe second copy of it (until then a full loss of the main account means
  every gym reconnects its payment company).
