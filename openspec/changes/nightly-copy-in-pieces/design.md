# Design

Facts read on 23 Dec 2026. `runBackup` (deploy/hq/backup.js) copies the web database first, then makes ONE call to `hq_backup_snapshot()` (0052, 0135,
0169, 0170: cut at 8 s) and stores the answer byte for byte in parts of 20 MB (`streamParts`). The order web first, gym second is on purpose (G2): a
payment that gets its receipt between the two is found again after a restore. Every table comes from one moment (0135). `_hq_backup_build()` is one jsonb
value in memory. pg_cron runs live (0125, 0174). The Data API is PostgREST 14.5 (its log line, 22 Dec 2026). Worker limits (free plan): 50 outside calls in one run,
10 ms of CPU, waiting is free. Restore: `scripts/backup/restore.mjs`, format `mettleup-backup-2`; the order of the keys does not matter to it.

**The idea.** The database writes the SAME JSON document as text pieces into a side table, all from one moment. HQ fetches piece after piece and stores the
bytes one after the other. Joined, they are the same document as today, so the store, the restore and the drill do not change.

## A. Database: `supabase/migrations/0188_backup_in_pieces.sql`

Every function below: `security definer`, `set search_path = public`, `create or replace`; the file ends with `notify pgrst, 'reload schema'`.

- **A1. Schema `hq_stage`** (not `public`, so no tool that walks over all public tables sees it: the copy itself, the drill, the keep-for rules, the
  security test). No rights for public, anon, authenticated, service_role. Two UNLOGGED tables (a crash empties them: right, a half copy is worth nothing):
  - `pieces (n int primary key, bytes int not null, body text not null)`, `body` with storage EXTERNAL (no time lost on packing).
  - `run (one boolean primary key default true check (one), taken_at timestamptz not null, bytes bigint not null, db_bytes bigint not null, sizes int[] not null)`.
- **A2. `_hq_backup_pieces(p_size int)` returns setof text**, plpgsql, STABLE, no rights for anybody. STABLE = every query in it sees the one moment of the statement
  that calls it, as in 0135. It walks over the rows with `for j in execute ... loop` (one text, not a record: the CI lint cannot read a record of a made-up query) (a cursor, about 50 rows in memory), collects the texts in an array with a running byte
  count, and gives a piece out (`return next`) when the count reaches `p_size`. A row is never cut. The document:
  `{"format":"mettleup-backup-2","takenAt":<now()>,"tables":{"<table>":[<row>,<row>],...},"authUsers":[...],"authIdentities":[...],"b64":{...},"counts":{...}}`.
  Rows are `to_jsonb(x)::text`; the bytea columns, `drop_cols` and the list of tables are word for word those of 0169's build. Names go through `to_json(name)::text`.
  The counts also go to `set_config('hq.backup_counts', ..., true)` for A3.
- **A3. `hq_backup_make(p_size int default 6291456)` returns jsonb** `{takenAt, bytes, dbBytes, sizes: [n, n, ...]}`, VOLATILE, `statement_timeout = '55s'` (the Data API applies it to the call, as for `hq_keep_rules_run`), `_hq_guard()` first,
  service_role only (0026_hq_access.sql wants that for every `hq_` function). In this order:
  1. A database that would grow over 450 MB (`pg_database_size` + 2 times the bytes of the copy before, from the last `hq_audit` row of `nightly-backup`): `raise exception 'NO_ROOM'`. A full free database is read-only for all gyms.
  2. `pg_advisory_xact_lock` of its own number, so two makes never mix; `truncate hq_stage.pieces`; `delete from hq_stage.run`.
  3. ONE statement: `insert into hq_stage.pieces select ordinality, octet_length(x), x from _hq_backup_pieces(p_size) with ordinality x`.
  4. The row of `run`, and the `hq_audit` row that `hq_backup_snapshot` writes today (nightly-backup, backup, tables, rows, authUsers) with `pieces` and `bytes` added.
- **A4. `hq_backup_ready()`** returns the same jsonb as A3 or `{}`. For the case that the answer of A3 got lost on the way. Service_role only, `_hq_guard()`.
- **A5. `hq_backup_piece(p_n int)`** returns `public."text/plain"` (a domain over text, made in a block that skips it when it is there): the Data API answers the raw text, not a JSON string, so HQ need not parse it (10 ms of CPU). Service_role only, `_hq_guard()`.
- **A6. `hq_backup_clear()`** returns void: empties both tables. Service_role only, `_hq_guard()`. A pg_cron job `mettleup-backup-clear`, `10 22 * * *`, calls it too, for a night on which HQ died in the middle. It reads no gym.
- `hq_backup_snapshot()` and `_hq_backup_build()` stay as they are: they are the way back.
- **Undo** (in the header): unschedule the job; drop the five functions, the domain and the schema. HQ then takes the old way by itself.

## B. HQ: `deploy/hq/backup.js`

`copyGym` first tries `copyPieces`; when that ends with `stored: 0` (nothing in the store yet), today's code (`copyWhole`) takes the copy the old way, under the same names.

- **B1.** A `status` with `{ ...prev, started: at }` is written before anything else, so a killed run leaves a trace. Then the web copy, then `hq_backup_make`. There is no timer in the database and no waiting for a clock.
  PGRST202 (0188 is not live) = the old way at once. No answer or a gateway error = ask `hq_backup_ready` up to 3 times, 20 seconds apart; it counts only when its `takenAt` is later than the end of the web copy. An answer with the database's own error code (57014, NO_ROOM) = the old way at once; a gateway's answer, also a JSON one, has no code and is asked again.
- **B2.** More than `MAX_PIECES` = fail with "copy too big: <n> pieces", nothing is stored, no old way. `MAX_PIECES` = 16, or fewer if D's big test says so.
- **B3.** Piece 1 to n, one after the other: `Accept: text/plain`, read whole (`arrayBuffer`), good when 200, content type text/plain, and its length equals `sizes[n]`. Else one more try after 5 seconds; at most 3 such tries in one night, all pieces together.
  The good bytes go through a `ReadableStream` into `streamParts` as today. After the last piece and BEFORE the stream ends: the last byte is `}` and `hq_backup_ready` still has the same `takenAt` (no answer = one of the 3 tries; another `takenAt` = stop). A failure makes the stream fail, so a copy under 20 MB has stored nothing.
- **B4.** The meta is written last, as today, with `how: 'pieces'` added; the status gets `how` ('pieces' or 'whole') and, for 'whole', `why`.
- **B5.** At the end, good or not: `hq_backup_clear()`. If it fails: a log line; A6 does it 40 minutes later.
- **B6. Calls** in the worst run: make 1 + ready 3 + 1 + pieces 16 + tries 3 + clear 1 = 25; stores 5 parts + meta + web + 2 lists = 9; the clean-ups 5, billing 1, the Monday check 1 = 41, under 50. After a failure the old way adds 1 call and no more parts than before. A test counts them.
- `sleep` is a parameter, so no test waits.

## C. HQ's watch: `deploy/hq/backupWatch.js`

- `time`: when `how` is 'pieces', `makeMs` (the time of the make call alone) against 55 s; else as today, 8 s.
- `disk`: new for 'pieces': the database before the copy (`dbBytes`) plus 2 times the copy, against the 450 MB of NO_ROOM.
- `answer`: new for 'pieces': the number of pieces against `MAX_PIECES`; else as today.
- New kind `old-way`, right after `night-late`: last night's copy is good but `how` is not 'pieces' although 0188 answered before (`status.piecesSince` is set at the first good night with pieces). Words in `apps/hq/public/logic.js`, next to the other kinds:
  "Last night's safety copy is good, but it was made the old way. The old way stops when the gyms grow. Tell Claude: backup, old way."

## E. Together with records-stay-guarded (0179, R-1224)

0179 takes the desk PINs and the sign-in codes out of the copy. 0188 was written from 0169, so live after 0179 it would have put them back. Found on 24 Dec 2026 when both were joined. Now
`_hq_backup_pieces` leaves out the same two tables and names them under `leftOut`; the test of 0188 compares it with `_hq_backup_build()`, so a difference is red. The restore in batches keeps the
two safety steps of 0179: a left-out table with rows stops it before the first write, and it ends every open sign-in. The two changes land together. Live order: 0179, 0188, panel, HQ.

## D. Tests

- `supabase/tests/0188_backup_in_pieces.sql` (ends in an error, keeps nothing): with `p_size` 2,000 the pieces joined and cast to jsonb equal `_hq_backup_build()` of the same transaction, table by table as sorted rows; more than 1 piece; a table longer than one piece is split between two rows; a row longer than
  `p_size` stays whole; quotes, Hindi, line breaks and backslashes in a name survive; empty tables are there; `sizes` equal the real lengths; `hq_stage` is not in `tables`; `_hq_backup_pieces` is `provolatile = 's'`; make, ready, piece and clear refuse without the HQ key and for anon and authenticated; NO_ROOM with a made-up last copy; clear empties; the job is there once.
- `scripts/backup/ci_drill.sh`: the round trip runs a second time with the pieces: make and fetch through CI's own Data API with `Accept: text/plain` (proves the raw answer), join, restore, same fingerprint. The round of the old way restores from one `do` block, the guide's way without psql.
- `scripts/backup/ci_moment.sh` (new): session 1 locks a table that comes late in the alphabet; session 2 starts the make and waits on it; session 3 adds a row to an early and to a late table; session 1 lets go; neither row is in the pieces.
- `scripts/backup/ci_big_copy.sh` (new): made-up photos and small rows, over 100 MB (more than 16 pieces). `RssAnon` of the backend is read from outside each 0.05 seconds during the make; its peak growth stays under 64 MB. Each piece answers under 2 seconds. Then the joined copy is restored; the peak of that backend stays under 128 MB.
- `scripts/backup/restore.mjs` (changed on 24 Dec 2026 after the first big test: 1,114 MB for a copy of 105 MB, and the live server has 0.5 GB). It cuts the rows out of the copy as they stand, never
  writes a value itself, and gives them to the database in batches of about 1 MB (4 MB needed 135 MB of memory), all in one transaction; the counts are checked at the end, as before. So `MAX_PIECES` stays 16. Plain SQL only: the guide's
  way without psql runs the file from one `do` block. Tests: `scripts/backup/restore.test.mjs` with odd numbers, quotes, brackets, slashes, Hindi and a row bigger than a batch.
- `deploy/hq/backup.test.mjs`: one test for each line of B, with fakes that answer by function name and a store that refuses to write a key twice.

## E. The backup note cannot hide a failed night (F566, 24 Dec 2026)

- `backupStatus` in `deploy/hq/backup.js` (the public `/backup/status`) never writes. When it could not read its note it wrote "just started" over it: the
  last good night was lost and a failed copy looked fine for 30 hours. Now: not readable = 503, no good night on record = not fresh.
- `runBackup` writes "started" only over a note that it could read.
- `scripts/watch/outage.mjs`: only a fresh copy is fine. A page, `setUp:false` or an error is an alarm: the backup runs since 4 Nov 2026.

## Who sees what

| Who | What |
|---|---|
| Aakash | nothing on a good night; on HQ "Needs you" the same lines as today, with the new limit name |
| Members, owners, desk | nothing |

## Other side

| Event | Who is told | How fast |
|---|---|---|
| A night fails | Aakash, HQ "Needs you" (night-failed) | the next time HQ is open; GitHub's watch, hours later |
| The pieces are 60% or 80% used | Aakash, HQ "Needs you" (full) | the next morning |

## Known limits

- 96 MB, or the size at which the make call takes 55 s, or the size at which the database would pass 450 MB: the first of the three. HQ warns at 60% and 80% of each.
- The side table holds a second copy of all data for some minutes a night (until B5, at the latest 03:40 India time), in the same database, closed to every key but the server's own.
- The CPU time of the Worker is proven up to 15.2 MB (the biggest copy until now). It is read after the first live night.

## Impact map

| What it touches | Today | After | Still works check |
|---|---|---|---|
| hq_backup_snapshot | the old way | stays, used when the pieces are not ready | still works: the old way |
| scripts/backup/restore.mjs | the restore | no change, the same document | still works: the restore |
| HQ's 03:00 run | the clean-up after the copy | starts some seconds later | still works: the clean-up after the copy |
| KV key status | the backup's status page | more fields, not shown | still works: the backup's status page |
| R2 store | one copy a day | the same names | still works: one copy a day |
| pg_cron | the other timers | one more | still works: the other timers |
