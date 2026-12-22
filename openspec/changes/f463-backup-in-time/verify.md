# Verify: f463-backup-in-time (F463, R-1122)

Fresh verify agent, 23 Dec 2026, on 1707997e8 (branch land/f463-restore-guide: main 6fea6aa5b plus the restore guide
commit, not on main yet when this was written). Judged from the code, the tests, the GitHub Actions logs and one live
read, not from the plan's own notes. Nothing live was touched: no Supabase, R2, KV or Worker. Rows that rest only on a
recorded live read say "recorded".

**Result: 12 PASS, 4 FAIL, 1 NOT PROVEN (17 scenarios). The backup itself works. The spec does not describe what is
live: 0170 put the copy call back to 8 s, and the spec still says 55 s. Do not archive until problems 1 to 3 are fixed.**

Runs and reads used:
- CI 51154209856 (3804baa4e, 22 Dec 2026, all jobs success; holds 0169, 0170, 0172 and 0173). Database job: 0052 PASS (129 checks),
  0135 PASS (13), 0136 PASS (161), 0169 PASS (16; build 0135 545 ms, 0169 107 ms), 0170 PASS (4), 0172 PASS (15); time
  check "the backup call ran 3.025019s, past the 2 s limit, and answered a whole copy"; "RESTORE OK: 123 tables, 170
  rows, 1 sign-in accounts"; "every table and sign-in account came back identical (125 checked)".
- CI 50977031116 (1a61a739e, the 0172 landing) and 50827286969 (2b0bd7373, the 0169 landing): success, same checks.
- Run here: `node --test deploy/hq/backup.test.mjs` 15 of 15, `backupWatch.test.mjs` 21 of 21.
- Live read of https://hq.mettleup.fit/backup/status, 23 Dec 2026 (IST):
  {"setUp":true,"lastRunOk":true,"lastGoodAt":"2026-12-22T21:30:14.134Z","fresh":true}.
- Issue #1: closed 2026-12-22T22:01:43Z by github-actions ("Everything answers again").
- HQ code: deploy/hq is the same at the live tag deploy-hq-20261221T153553Z and here.

## Scenarios (17)

| # | Scenario | Verdict | Evidence |
|---|----------|---------|----------|
| 1 | still works: copy, wipe, restore round trip | PASS | ci_drill.sh in CI 51154209856: RESTORE OK, 125 checked identical; a second restore over live rows is refused |
| 2 | still works: one call, one audit row, service_role only | PASS | One insert in 0135's hq_backup_snapshot(); tests 0052 (5a) and 0169 (4c, 4d) check the row and that anon and authenticated are refused on the call and the build |
| 3 | still works: /backup/status shows only fresh or not | PASS | backupStatus() builds its answer from exactly four fields, never the error; backup.test.mjs checks the four keys; live read above. Recorded live read after a failed night (21 Dec 15:37 UTC, task 5.2) shows the same four. No test covers a failed night (problem 7) |
| 4 | still works: the clean-up runs after the backup, keep-for rules only after a good one | PASS | worker.js scheduled(): runBackup, then nightly(backupOk). backup.test.mjs "the Cron Trigger at 03:00..." checks the order; hq.test.mjs checks "skipped: backup failed" with no call made |
| 5 | the owner's case: a copy that takes longer than 8 seconds | **FAIL** | True only of 0169. 0170 sets `statement_timeout = '8s'` on hq_backup_snapshot() (test 0170 check 1; recorded live catalog read 22 Dec 04:47:33 UTC). A copy over 8 s is now stopped on purpose. CI still proves the mechanism: a function's own limit wins over the role's |
| 6 | negative: a call without its own limit is still stopped | PASS | ci_timeout_check.sh, CI 50977031116: "HTTP 500 after 2.012823s", code 57014 |
| 7 | negative: no limit on the build itself | PASS | Tests 0169 (1d) and 0170 (4); recorded live catalog read 22 Dec 04:47:33 UTC |
| 8 | same copy as before | PASS | Test 0169 (2a value, 2b text) against 0135's body in one transaction |
| 9 | negative: no copy-so-far rewrite in the loop | PASS | Test 0169 (3a, 3b); read in 0169: lists in the loop, one jsonb_object_agg at the end |
| 10 | faster at size | PASS | Test 0169 (5): 545 ms before, 107 ms after (limit: a third) |
| 11 | the owner's case: a time-out | PASS | backup.test.mjs "F463: a refused copy says the database reason...": exact text in the log, the result and the KV status |
| 12 | negative: row values never kept | PASS | Same test (long details, name and number) and "F463: dbWhy..." (cut-off and broken answers) |
| 13 | the 18 Dec copy is inside the new limit | **FAIL** | The code does show no line at 10.5 s, but because it divides by 55 s (backupWatch.js DEFAULT_STMT_MS = 55000; BACKUP_STMT_LIMIT_MS is not set in wrangler.jsonc). The real limit is 8 s, so 10.5 s is over it. The requirement "compares with the real limit" is false |
| 14 | a copy nearing the limit | **FAIL** | The 48 s test passes, but no copy can reach 48 s: it is stopped at 8 s. A 7.5 s read shows as 14% and gives no line |
| 15 | still works: keep-for clean-up after the first good night | **NOT PROVEN** | The HQ log line was not read. The effect is recorded: hq_audit has a keep-rules row after the 22 Dec 21:30 UTC backup, no errors (task 5.3). That row is the call's last write, so the call finished |
| 16 | live: the next night is good | **FAIL** | As worded: the first run after 0169 (21 Dec 21:30 UTC) failed with 520 and the live server restarted (task 5.3). The run after 0170 and 0172 (22 Dec 21:30 UTC) was good: live read above |
| 17 | live: a real restore brings every table back | PASS | Recorded, 22 Dec 21:43-21:59 UTC (task 5.4, drill table): copy 2026-12-23, 123 of 123 tables, 9,522 rows, 13 accounts identical; web 20 of 20 tables; staging wiped. The "RESTORE OK" line is not quoted. A real sign-in was not tried |

## Restore guide, new step 4 (docs/BACKUP-RESTORE.md)

- The SQL is right. It stops if there is any gym or any sign-in account, so it cannot empty a live server in use. It
  pauses triggers (hq_audit and db_direct_reads refuse a truncate otherwise), and truncates all public tables in one
  statement, so foreign keys do not block it. CI's drill wipes the same way.
- Numbering 1 to 7 is right, and both "step 4" references (drill table, "Restoring for real") point to the right step.
- Not safe as written: problem 4. Smaller gaps: problems 5 and 6.

## Problems

1. **Spec says 55 s, live is 8 s (scenarios 5, 16; also 15).** Archiving would put a false rule in the main specs.
2. **The watch cannot warn before the copy fails (scenarios 13, 14).** This matters soon, see 3.
3. **Suspected: the backup can start failing again within days.** Robots still make gyms and none is marked, so the
   nightly purge deletes none (6.3). On 22 Dec the copy grew from 3.2 MB (about 20 gyms, 06:10 UTC) to 4.6 MB (181
   gyms, 21:30 UTC), about 2.2 MB a day. If the whole read time counts, 8 s is reached at about 9 MB, as early as the
   03:00 IST run of 25 Dec; if only the build counts, in about a week. Worked out from recorded numbers, not measured.
4. **"Restoring for real" says "Same steps", and step 7 now says to wipe every table and every account.** Followed to
   the letter after a real loss, it wipes the server just restored.
5. **Gym steps 1 and 2 look for the copy in KV.** Copies have been in R2 since the second account went on; KV holds only
   the status. The R2 command is only in the web database part.
6. **The "No psql" way puts the whole copy in two plain tables on staging.** It does not say to close them to the Data
   API (row level security on, no grants), so members' details could be readable with staging's public key until the wipe.
7. **Small.** No test for /backup/status after a failed night. Stale 55 s words: BACKUP-RESTORE.md "Time limit",
   backup.js header, backupWatch.js header, wrangler.jsonc comment. backup.js's header also says the night deletes old
   R2 days itself; the Worker never deletes (its own test says so).
