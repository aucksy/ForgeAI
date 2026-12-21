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

- D1 Own limit: `alter function public.hq_backup_snapshot() set statement_timeout = '55s'`. PostgREST 12.2+ hoists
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
- D4 Watch: `DEFAULT_STMT_MS` 8000 -> 55000, so HQ's 60% and 80% lines compare with the real limit. The HQ deploy goes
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
| deploy/hq/backupWatch.js time limit | HQ "Needs you" backup line (apps/hq), apps/dashboard/e2e/hq-backup-uat.spec.mjs | still works: room and answer-size lines unchanged; time line at 60/80% of 120 s | deploy/hq/backupWatch.test.mjs table; hq-backup-uat spec (stubbed lines) |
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
