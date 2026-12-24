# Review

## Plan critic (goldfish-critic, fresh, 23 Dec 2026 23:50): 15 finds, do not build as written. All answered in the plan, 24 Dec 2026 00:00

| # | Find | Answer |
|---|---|---|
| 1 | Two clocks and a lock can leave a night with no copy | Drop the timer (A5) and the wait (B1). HQ calls `hq_backup_make()` right after the web copy; `_hq_guard()`, grant to service_role, own `statement_timeout = '55s'`; returns `{takenAt, pieces, bytes, sizes[]}`. No answer: ask `hq_backup_ready` 3 times. `delete` on `run`, not `truncate`. The watch keeps `time`, against 55 s (2.1 s for 4.6 MB) |
| 2 | restore.mjs:222 always reads `snap/<day>/part/<n>`, so a fallback copy in `whole/` cannot be restored | No `whole/`, no `at_key`. All checks of B3 before the stream ends; the old way only when nothing has been stored yet |
| 3 | A 96 MB copy may not be restorable (one jsonb value) | ci_big_copy.sh also restores, peak memory measured; MAX_PIECES = the size that passes; correct the "96 MB" promise |
| 4 | Calls: up to 7 after the copy (worker.js:196-237 five, billing.js:438 one, usage.js one on Mondays); retries were counted wrong | At most 3 retries a night in total; a test counts every call of a worst Monday, clean-up included, under 50 |
| 5 | The fallback hides a broken new way | HQ "Needs you" line `old-way` when `how` is not `pieces` |
| 6 | 0026_hq_access.sql:51 wants service_role to run every hq_* function | Solved by 1 |
| 7 | A timer (role postgres) would be logged as a person who reads all gyms (0097:48-50) | Solved by 1 |
| 8 | The second copy of member data can stay all day | HQ clears at the end; plus a small pg_cron job at 22:10 UTC that only clears |
| 9 | The memory test sees memory held now, not the peak | Sample RssAnon of the backend from outside during the run |
| 10 | "One moment" has no test | Assert provolatile = 's'; block the make on a locked table, commit a row from a second session, the row must be absent |
| 11 | streamParts calls getReader(); a retry after a half-read body doubles bytes | Read each piece whole with arrayBuffer(), compare with sizes[n], then pass it on through a ReadableStream |
| 12 | Tests would really sleep | Inject `sleep`; the fakes answer by function name |
| 13 | Worker CPU above 15.2 MB is not proven | Write a "started" status first; read the CPU time after the first live night |
| 14 | Disk: pieces plus a temporary file of the same size | Refuse to start when database size + 2 times the last copy is over 450 MB |
| 15 | Decisions left open | security definer on all; `run` UNLOGGED too; domain in a re-runnable block; `notify pgrst`; no edit of logic.js for the limit name (878 and 885 fit); spec: MODIFY "One full copy every night" and the 8 s watch rule, not only ADD; keep a running byte count |

Verified right by the critic: STABLE with `for r in execute` reads on the snapshot of the calling INSERT; set_config(..., true) inside it; `return next` spills to disk; the "text/plain" domain; web first, gym second; the drill does not see hq_stage; the new HQ without 0188 takes the old way.

## Code review (fresh helper, 24 Dec 2026 00:22): NOT PASS, 11 finds, all repaired before the first cloud run

| # | Find | Answer |
|---|---|---|
| 1 | CI's plpgsql lint goes red on `r.j` (a record of a made-up query) | One text variable in the loop |
| 2 | A make call by hand in the SQL editor would show a look at all gyms to every owner (0097) | Live step 2.1 has no call by hand; the first night makes the first copy |
| 3 | A gateway's JSON answer (504) was taken as the database's final no | Final only with the database's own error code; test |
| 4 | The last question about the pieces had no second try | It uses the same 3 tries; test |
| 5 | The "100 MB" test made 80 MB | 1,500 photos, at least 101,000,000 bytes |
| 6 | Nobody watched the NO_ROOM limit | `dbBytes` in the answer and the status; new limit `disk` in backupWatch.js; tests |
| 7 | A lost answer gave 0% time | `makeMs` = until the pieces were found |
| 8 | KV takes one write a second for a key | One more try after 1.1 s; test |
| 9 | Memory readings could be only the sleep | Every 0.05 s, at least 40 |
| 10 | No `why` when 0188 is missing | The status always says why |
| 11 | "No call comes near 8 seconds" was false for the make | Spec text |

Not proven before the first live night: the CPU time of the Worker over 15.2 MB.

## Second review: the restore in batches (fresh helper, 24 Dec 2026 00:55): PASS, 1 to improve, 6 small

| # | Find | Answer |
|---|---|---|
| 1 | The size test held its photos as text; real ones are bytes, and those take another way back | The photos are `bytea` now |
| 2 | `authUsers` that is not a list was accepted as 0 accounts | readCopy refuses it; test |
| 3 | A count without its table was refused only at the very end | readCopy refuses it; test |
| 4 | No test looked at the counters after a restore | The drill compares each counter with its last row; the wipe sets them to 1 |
| 5 | The restore text as one argument has a limit of 128 kB | psql reads it from a file |
| 6 | "CI proves this way too" said too much | "the `do` block part" |
| 7 | A refused restore can leave a counter moved | Said in the header of restore.mjs |

30,000 made-up lists were cut and joined with no difference. 103 MB took 0.8 s. Not seen by the reviewer: a real database (that is the cloud proof, task 1.8).

## Third review: 0179 and 0188 joined, no PIN in a piece (fresh helper, 24 Dec 2026 01:10): PASS, 3 to improve, 4 small

| # | Find | Answer |
|---|---|---|
| 1 | psql on a Windows computer can read the restore file in another code page: broken Hindi names, right counts | The file says UTF8 itself; the drill starts psql in WIN1252 with a Hindi name |
| 2 | A table that is not in the copy was passed over without a word | The restore names it at the end, and goes on: a copy of yesterday must work after a new migration. A copy without one of the two sign-in lists is refused. Drill and test |
| 3 | 0188 did not ask for 0179 first | It stops with that name |
| 4 | The drill compared sign-in accounts by id and email only | The whole row, without the one-time secrets |
| 5 | The undo of 0179 puts PINs back in the old way of the copy | Said there |
| 6 | "Each person uses Forgot PIN" is not true after 90 days without a sign-in | The guide says who makes the new code |
| 7 | An old copy brings its PINs back | On purpose, as before 0179: the gyms work at once |
