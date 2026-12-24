# Design: f463-backup-in-time

## Evidence (read only, 21 Dec 2026)

- `https://hq.mettleup.fit/backup/status` and the HQ KV key `status` (wrangler kv key get, 21 Dec ~13:54 UTC):
  `{"ok":false,"at":"2026-12-20T21:30:13.816Z","error":"gym server answered 500","failed":["gym"],
  "lastGoodAt":"2026-12-17T21:30:14.511Z","lastGoodDay":"2026-12-18","bytes":15189324,"readMs":10456,"store":"r2",
  "web":{"ok":true,...}}`. The web database copy works every night; only the gym copy fails.
- R2 bucket mettleup-backups (second account, read-only list + each night's meta):
  | copy day (IST) | taken (UTC) | bytes | readMs |
  |---|---|---|---|
  | 2026-12-16 | 15 Dec 21:30 | 11,927,091 | 7,662 |
  | 2026-12-17 | 16 Dec 21:30 | 12,690,359 | 8,402 |
  | 2026-12-18 | 17 Dec 21:30 | 15,189,324 | 10,456 |
  No copy since. The store's lifecycle rule deletes a copy after 6 days: the 18 Dec copy goes from about 23 Dec
  21:30 UTC (03:00 IST 24 Dec).
- Row counts (the "counts" block at the head of each copy; counts only, no rows read): 121 tables in every copy, no new
  table; rows 29,184 -> 31,105 -> 37,614. Biggest growth: shop_products 6,380 -> 8,524, gyms 1,108 -> 1,452,
  gym_alerts, gym_access_log, gym_members. No migration since 15 Dec added, renamed or dropped a column of a table the
  copy reads; 0167 (live 19 Dec 02:15 UTC) and 0168 came after the first failed night (18 Dec 21:30 UTC).
- Limit: the HQ key is service_role. Through the Supabase Data API it runs with the 8 s statement_timeout of the login
  role `authenticator` (Supabase docs "Timeouts"; measured: service_role, 10 s sleep -> 500 57014 after 8,056 ms). A
  statement time-out is code 57014, which the Data API answers as HTTP 500, the exact answer HQ logs.
- Not yet read: the database's own log line for the failed nights (Supabase dashboard, the owner's personal Chrome
  window, which was not connected to the browser tool on 21 Dec). The new log words make the next answer say it.

Status of the cause: VERY LIKELY, not yet proven. Every cause that a schema change would bring is ruled out (counts
and migration history), and the read time was already past 8 s including the download. Other server errors that also
answer 500 (out of memory 53200, size 54000, internal XX000) are not ruled out until the database log is read (task
5.0, before the live yes). The fix still helps in those cases (one pass uses far less memory and time).

## Decisions

- D1 Own limit (REPLACED 22 Dec 2026 by 0170: 8 s on this call; the 55 s run of 21 Dec ended in an out-of-memory restart,
  tasks.md section 6): `alter function public.hq_backup_snapshot() set statement_timeout = '55s'`. PostgREST 12.2+ hoists
  the CALLED function's statement_timeout into the request's transaction (docs "Hoisted function settings"; default
  db-hoisted-tx-settings includes statement_timeout). Supabase's "Timeouts" page caps API calls at 60 s, so 55 s. A
  nested function's setting is not hoisted, so it is set on the door, not on `_hq_backup_build`. Followed by
  `notify pgrst, 'reload schema'`. Proven in CI by scripts/backup/ci_timeout_check.sh (service_role at 2 s there: a
  plain 3 s call answers 500 57014, the same call with its own limit answers 200, and the real backup call held 3 s
  by a lock answers a whole copy). Live: task 5.0 reads the PostgREST version (12.2 or later) before the yes.
- D2 One pass: `_hq_backup_build()` keeps table names and row arrays in two arrays (array_append, which plpgsql grows in
  place) and builds `tables`, `counts` and `b64` with one `jsonb_object_agg` each. Same keys, same values; jsonb sorts
  object keys, so order never mattered. STABLE kept (one moment). Grants kept. The old way cost about (tables) x (copy
  size): each `||` unpacks and rewrites the whole copy built so far. CI times both on a 5 MB table and asserts at least
  3 times faster (supabase/tests/0169 check 5).
- D3 Error words: `dbWhy(text)` keeps the Data API answer's `code` and `message` only (at most 160 characters, one
  line); never `details` or `hint` (they can hold row values). The answer is read whole (up to 64 KB); cut-off JSON
  gives only the two named fields; a gateway page gives its title, else its words without style or script, at most 80
  characters. The error becomes `gym server answered <status> (<code>: <message>)`; logged and stored in the KV status
  as before. /backup/status still shows no error text (public page). In rare errors a Postgres message can name a
  value: the log and the status are private.
- D4 Watch (REPLACED by task 5.7: `DEFAULT_STMT_MS` is 8000 again, matching 0170; live on HQ since 23 Dec 2026):
  `DEFAULT_STMT_MS` 8000 -> 55000, so HQ's 60% and 80% lines compare with the real limit. The HQ deploy goes
  out only after 0169 is live (before it, 55 s would hide a real 8 s limit).
- D5 Proof run: tonight's regular 03:00 IST run after 0169 is live. No manual run: the bucket lock keeps the first
  copy of an India day, so a hand run after 18:30 UTC would make the night run fail. The HQ deploy is not needed for
  the copy to work; it brings the log words and the watch limit.
- D7 Keep-for clean-up: `alter function public.hq_keep_rules_run(timestamptz) set statement_timeout = '55s'`, body
  unchanged. Its inner `set_config('statement_timeout', '120s', true)` never applied (the time-out is armed when the
  call starts) and a time-out is not caught by `when others`, so a slow night fails the whole call. It runs only after
  a good backup and has 4 nights of backlog.
- D6 Industry practice: a long batch job gets its own per-function timeout instead of raising the role-wide one
  (Supabase docs, "Timeouts: function-level"; PostgREST "Hoisted function settings").

## Impact map

| touched part | also used by | still-works scenario | test or flow that proves it |
|---|---|---|---|
| `_hq_backup_build()` (0169) | `hq_backup_snapshot()`, scripts/backup/ci_drill.sh, scripts/backup/restore.mjs (reads the copy) | still works: copy, wipe, restore round trip | CI database job "Backup restore drill"; supabase/tests/0169 check 2a (same copy as 0135) |
| `hq_backup_snapshot()` setting (0169) | HQ nightly cron (deploy/hq/backup.js) | still works: one call, one audit row, service_role only | supabase/tests/0135, 0052, 0026 (hq access), 0169 checks 1, 4 |
| deploy/hq/backup.js error words | KV status, HQ "Needs you" (backupWatch.js), /backup/status, scripts/watch/outage.mjs | still works: /backup/status shows only setUp, lastRunOk, lastGoodAt, fresh | deploy/hq/backup.test.mjs ('/backup/status: public ...', 'failures: never throw ...') |
| deploy/hq/backupWatch.js time limit | HQ "Needs you" backup line (apps/hq), apps/dashboard/e2e/hq-backup-uat.spec.mjs | still works: room and answer-size lines unchanged; time line at 60/80% of 8 s | deploy/hq/backupWatch.test.mjs table; hq-backup-uat spec (stubbed lines) |
| The nightly clean-up after the backup | worker.js `nightly` (keep-for rules run only after a good backup) | still works: clean-up order unchanged; keep-for rules run again once the backup is good | backup.test.mjs 'the Cron Trigger at 03:00 runs the backup first, then the clean-up' |
| `hq_keep_rules_run()` setting (0169) | worker.js nightly (deploy/hq), supabase/tests of 0136 and 0167 | still works: same rules, same audit row, now 55 s | supabase/tests/0136*, 0167* (CI), 0169 check 1c; live log line "[hq-cron] keep-for clean-up done" (task 5.3) |
| ci.yml database job | every push's database job | still works: the restore drill runs after the new check; the check removes all it adds | scripts/backup/ci_timeout_check.sh cleanup trap; the drill's RESULT PASS in the same run |

## Who sees what

| Role | Sees | Can do |
|---|---|---|
| Owner on HQ | The backup line on "Needs you" (night failed -> none); /backup/status green | Nothing new |
| Members, gym owners, staff, trainers | Nothing | Nothing new |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| A night's copy fails | The owner (and Claude) | HQ "Needs you": "night failed"; HQ log: the database's reason | HQ line; outage watch opens a GitHub issue | HQ line at once; issue within the watch's next run |
| A night's copy works after the fix | The owner | /backup/status lastRunOk true; HQ line gone | none needed | at once |

## Source of truth and refresh

The copy: the gym database at 03:00 IST. The night's result: HQ KV key `status`, read by /backup/status and HQ's
"Needs you" on each page load. Android and iPhone: not involved.

## D8 (task 6.2, 22 Dec 2026): remove the robot-test gyms

Asked 22 Dec 2026 08:16 IST: "show me your plan to remove the robot-test gyms today. We need one good backup before
the 18 Dec copy is deleted (after about 03:00 IST on 24 Dec)." Full lane (member data). Needs his yes naming 0172.

**His yes:** "done - and yes to 0171" (22 Dec 2026, about 10:16 IST; "done" = he clicked Run on 0170). The tool was
called 0171 in the plan he read; another chat's file took that number the same morning, so it is 0172 here. Same tool.

**Which gyms he wants kept:** "Only keep CripyCurves and [the real gym]" (22 Dec 2026): 3A9DE2 and the real gym. He let
Claude click Run for these deletes: "I give you permission to click it yourself" (22 Dec 2026).

**Result (22-23 Dec 2026):** the robot gyms were removed; both his gyms are untouched. The 03:00 IST copy on 23 Dec worked
(4,628,770 bytes, read in 4,056 ms of 8,000) and restored in full on staging (tasks 5.3, 5.4). By then robots had made
about 160 new test gyms: 179 gyms in the copy, 181 live. Growth stops only with 6.3 (F467).
Left behind on purpose: 180 blank D1 pay_gyms rows. pay_link_holds rows were not counted. The D8 fallback was not needed.
The 18 Dec copy is not kept longer; it deletes itself about 03:00 IST on 24 Dec.

**Changed while building (22 Dec, each one safer or simpler):**
- hq_grants and hq_delete_requests rows stay: 0027/0028 keep them on purpose after a gym goes.
- Rule 1 is stricter: one of the 12 exact names the robots use, not any name starting "QA ".
- Rule 5 is stricter: a gym in any group stays (live: no "QA" gym is in a group).
- The listed gyms are locked and every rule checked once more before the delete ('CHANGED' undoes the Run).

**Live facts (read-only counts, 22 Dec 2026 ~03:15 UTC; no member rows read):**
- 3,050 gyms. 3,028 are named "QA ..." (the first made 3 Dec 2026; 18 more by 08:45 IST today, about 440 a day).
  22 are not (Crispy Curves 3A9DE2, the Iron Temple Fitness demo and store-picture gyms, "Test by Prateek", ...).
- Every "QA ..." gym: never paid (0 MettleUp payments, no paid_until); staff only the six robot numbers 98765 00001,
  00011, 00021, 00044, 00586, 00587; 4,404 members, all robot (477 on +91 98765 0xxxx, 3,927 with no phone);
  5,990 access-log rows (gym_access_log has no foreign key to gyms, so a gym delete leaves them behind).
- 0 are marked as test gyms, so the night job (hq_purge_qa_gyms, 0120: marked gyms only) deletes 0 a night. Cause
  (for 6.3, not fixed here): the test key is set nowhere (no GitHub secret QA_GYM_KEY; qa_gym_key has 0 rows live),
  and ios.yml makes gyms through gym_create_online without marking them at all.
- Every table pointing at gyms deletes with the gym (cascade), except profiles and trial_phones (set to empty). The
  terms-acceptance and alert triggers already let a gym delete through (0033 line 56).

**Which gyms go (every condition must hold, checked again inside the delete; critic review 22 Dec folded in):**
1. name is one of the 12 robot names (list in 0172); no paid_until; no row in mettleup_payments, gym_checkouts or gym_payment_ledger; not is_demo; not owner_test_gym; join code not
   the real gym and not 3A9DE2; made on or after 3 Dec 2026 and more than 1 hour before the Run started.
2. Phones compared as digits only: `right(regexp_replace(phone, '\D', '', 'g'), 10)`. Robot staff numbers: 9876500001,
   9876500011, 9876500021, 9876500044, 9876500586, 9876500587. Every staff phone is one of them. Every member phone is
   empty or starts 987650 (last 10 digits).
3. No real account tied to it: no gym_member_signins row for the gym; no profiles row with this gym_id.
4. Short-lived (robot gyms live minutes; this also covers the 1,445 "QA" gyms with no staff, made by the database
   tests): no gym_members.last_seen, no crm_records.updated_at and no gym_access_log.at later than the gym's created_at
   plus 1 day.
5. Not a branch: group_id is null.
A "QA Fitness" a real owner makes fails 2 (real phone) or 4 (used after day 1) and stays.

**How (0172_remove_robot_gyms.sql, one-off, re-runnable):**
`public.hq_remove_robot_gyms(p_limit int default 100, p_dry boolean default true) returns jsonb`, security definer,
`set search_path = public`, execute for service_role only (he runs it as postgres in the SQL editor). p_limit must be
1 to 500, else raise 'LIMIT'. Steps inside, one transaction:
- `perform set_config('forgeai.hq', 'on', true)` (belt and braces for the not-suspended triggers).
- Take a fixed list: the matching gym ids, oldest first, at most p_limit.
- Dry: return `{matched: <all matching now>, kept: <gyms not matching>, deleted: 0, accessLogDeleted: 0}`.
- Real: snapshot the ids of the gyms NOT on the list made before the Run started; delete gym_access_log rows
  of the listed gyms; delete the listed gyms (the cascade takes their rows); raise 'MISMATCH'
  (everything rolls back) unless rows deleted = list length and the snapshot ids all still exist; one hq_audit row
  (actor 'f463-robot-gyms', action 'remove_robot_gyms', detail {deleted, firstCode, lastCode}, no names); return
  `{matched, kept, deleted, accessLogDeleted, firstCode, lastCode}`.
- A later migration drops the function once 6.3 makes the night job do this job (number set by 6.3).
The time limit is set by each Run script, not the function (the function's own setting only counts through the Data
API): every Run starts `set statement_timeout = '50s'; set lock_timeout = '3s';`.

**Left outside the database (read before the first real Run, decided per table):** D1 forgeai-web rows keyed by gym
(pay_connections, pay_requests, pay_gyms, pay_switches, pay_link_holds): read-only counts for the listed gyms; expected
0 (robots never connect payments); if not 0, stop and re-plan. Storage files (brand logos, gym page photos): left,
noted for 6.3.

**Order today:**
1. Plan + critic (done) -> his yes naming 0172 -> land/f463-robot-gyms with supabase/tests/0172 (CI database job).
2. Read-only, before any real Run: (a) per-table row counts of the 22 kept gyms (the "after" check compares them);
   (b) foreign keys onto gyms, gym_members and gym_staff with no index (each costs a scan per deleted row); (c) the
   D1 counts above.
3. His Run on 0172 -> dry count (expect about 3,030).
4. His Runs: 100, then 250, then 500 (500 only if the 250 Run took under 15 s), repeated until dry says 0; memory and
   swap looked at in the dashboard between Runs. About 8 Runs.
5. His Run of `vacuum (analyze)` on gyms, gym_members, gym_staff, crm_records, gym_access_log, shop_products,
   member_push_tokens, gym_alerts, so tonight's copy skips dead rows.
6. Counts after: the same 22 gyms with the same per-table counts as 2(a). All before 18:30 UTC today.

**The good backup:** HQ has no "copy now" button, and none is needed. Tonight's 03:00 IST run (8 s limit after 0170)
reads a database with about 95% fewer gym rows than tonight's would have had, so it fits. 23 Dec morning: check
/backup/status, then the restore drill of that copy into staging (task 5.4) the same day: a proven good copy a full
day before snap/2026-12-18 expires. Tonight's copy needs 0170 live first (otherwise the 55 s limit stays and the
server could run out of memory again). If the 23 Dec night still fails: list snap/2026-12-23/ in R2; only if it is
empty (the lock refuses rewriting a part already written), one extra daytime run on 23 Dec before 18:30 UTC through a
temporary second cron time on HQ: two HQ deploys (add, then remove), each with his yes. No copy of the 18 Dec copy is
kept longer (the privacy page promises copies go within 7 days).

**Fresh review, 22 Dec (no serious find):** payment-start and check-in-phone rules added; live read 04:54 UTC: 3,043 match, 22 kept; 0 checkouts, payments, join requests or odd check-in phones in the listed gyms; their CRM phones all start 98765 0 or 90000 0. The access log keeps 7 days, so it cannot prove an older gym quiet; the other rules carry that.

**What is lost:** only robot data. The 18 Dec copy holds only the gyms made before it (until 24 Dec); gyms made after it cannot come back. The list of gym ids, codes, names and dates is saved outside the database before the first real Run (a record, not a restore).

| Neighbour | Still works | Proof |
|---|---|---|
| Crispy Curves, the real gym, Iron Temple, every non-"QA" gym | untouched | 0172 test cases; counts after step 4 |
| A real gym named "QA ..." (real owner phone) | stays | 0172 test case "QA Fitness" |
| A "QA" gym with a MettleUp payment, a demo gym, an owner test gym | stay | 0172 test cases |
| A robot gym made in the last hour, or during the Run | stays; the Run does not fail | 0172 test cases |
| A "QA" gym with a real signed-in member, or used after its first day | stays | 0172 test cases |
| A "QA" branch in a group with a real gym | stays | 0172 test case |
| A suspended robot gym | deleted cleanly | 0172 test case |
| The night job hq_purge_qa_gyms, HQ gym list | unchanged; HQ shows 22 gyms | 0120 test still passes |
| Member app of a robot member | robot phones only; no real person | member phone check |
