# Verify: f463-backup-in-time (F463, R-1122), third pass

Fresh verify agent, 23 Dec 2026, on 737285e8a (origin/main). It closes the one open row of the second pass (row 5, on
66fa30674) and re-judges only the rows that 737285e8a touches: 3, 5, 6 and 7. The other 14 rows stand as the second pass
judged them. Read this time: the spec, the diff of 737285e8a, the time limit script, the HQ backup code and tests, the CI
logs and one live page. Nothing live was changed: no Supabase, R2, KV or Worker access.
"Recorded" = a live read made by the build chat and written in tasks.md or the drill table; not repeated here.

**Result: 18 PASS, 0 FAIL, 0 NOT PROVEN (18 scenarios). The backup works, the spec describes what is live, and CI now
shows a call's own time limit stopping it (row 5). Biggest open risk: robot gyms still pile up, so the copy may pass 8 s
again within days unless they are cleaned out (problem 1, tracked as F467).**

Runs and reads used:
- CI 51230644920 (9f12c61f6, 23 Dec 2026 02:42 UTC, branch land/f463-own-limit): success. Used for rows 3, 5, 6 and 7.
  9f12c61f6 is the same commit before it was moved onto the newer main: deploy/hq, apps/hq, scripts/backup, supabase,
  docs/BACKUP-RESTORE.md and ci.yml are identical in 9f12c61f6 and 737285e8a (only notes and another plan differ).
  - Database job 158243749260: the time limit check (rows 5 to 7), 0169 PASS (16; build 0135 924 ms, 0169 166 ms), 0170
    PASS (4), 0172 PASS (15), and the restore drill after it: "came back identical (125 checked)".
  - Panel job 158243749332 (HQ Worker tests): 239 pass, 0 fail.
- CI 51182675249 (f9cb6f3f5, 22 Dec 2026 22:09 UTC, branch land/f463-backup-warning): success. Used for the other rows.
  Since that commit only three of the backup files changed, all in 737285e8a: a comment in backup.js, more checks in
  backup.test.mjs and step 3b in ci_timeout_check.sh.
  - Database job 158081057413: 0052 PASS (129 checks), 0135 PASS (13), 0136 PASS (161), 0169 PASS (16; build 0135 610 ms,
    0169 107 ms), 0170 PASS (4), 0172 PASS (15).
  - Jobs panel (HQ Worker tests) and journeys (HQ backup line pictures): the test names quoted below are ok.
- Run by the second pass: `node --test deploy/hq/backupWatch.test.mjs deploy/hq/backup.test.mjs`: 36 pass, 0 fail
  (21 + 15). Not run again here.
- Live read, https://hq.mettleup.fit/backup/status, 23 Dec 2026 03:02 UTC (the same answer as at 02:39 UTC):
  `{"setUp":true,"lastRunOk":true,"lastGoodAt":"2026-12-22T21:30:14.134Z","fresh":true}`.
- Live HQ code: `git diff deploy-hq-20261223T023557Z 737285e8a -- deploy/hq apps/hq` shows only the backup.js comment and
  the test, so nothing needs a deploy. The deploy itself (version 142a7350) is recorded in task 5.7; only the tag was
  checked here.

## Scenarios (18)

| # | Scenario | Built | Proof | Verdict |
|---|----------|-------|-------|---------|
| 1 | still works: copy, wipe, restore round trip | scripts/backup/ci_drill.sh, restore.mjs | CI 51182675249: "RESTORE OK: 123 tables, 170 rows, 1 sign-in accounts"; "every table and sign-in account came back identical (125 checked)" | PASS |
| 2 | still works: one call, one audit row, service_role only | 0135 snapshot, grants kept by 0169 | CI 51182675249: tests 0052 PASS (the audit row) and 0169 PASS (4c, 4d: anon and authenticated refused on the call and the build) | PASS |
| 3 | still works: /backup/status shows only fresh or not | backup.js backupStatus() | Live read above: only the four fields. Test "/backup/status: public, only fresh or not and when...", ok in CI 51230644920, now also after a failed night (a 57014 answer): the same four fields, lastRunOk false, lastGoodAt unchanged. Recorded live read after a failed night, 21 Dec 15:37 UTC (task 5.2): the same four, no error text | PASS |
| 4 | still works: the clean-up runs after the backup, keep-for rules only after a good one | worker.js scheduled(), nightly(backupOk) | Test "the Cron Trigger at 03:00 runs the backup first, then the clean-up" (exact order of the six calls); hq.test.mjs: a failed backup gives "skipped: backup failed" and no keep-rules call | PASS |
| 5 | the owner's case: a copy that takes longer than 8 seconds | 0170 (8 s on the call), backup.js, ci_timeout_check.sh step 3b | **Stopped (57014):** CI 51230644920, under a 2 s role limit: "with its own 1 s limit, the 3 s call is stopped: HTTP 500 after 1.006902s", code 57014. The role's limit stopped the plain call only at 2.012390s, and the same 3 s body ran 3.004658s with a 55 s limit, so only the own 1 s limit can have stopped it. The Data API applies the backup call's own limit too (row 6), and that limit is 8 s (test 0170 check 1; recorded live catalog read 22 Dec 04:47:33 UTC). **Recorded as failed with that reason:** test "F463: a refused copy says the database reason...". **The last good copy stays:** tests "failures: never throw, keep the last good copy...", "/backup/status..." (lastGoodAt unchanged after a 57014 night) and "R2: the Worker never deletes...". Limits of this proof: it is put together from these parts. No test or live night has run the real copy past its own 8 s; on 21 Dec, with 55 s, the call ran 71.7 s and ended in 520 while the server ran out of memory | PASS |
| 6 | a function's own limit wins over the role's | 0169, 0170, ci_timeout_check.sh | CI 51230644920: "the backup call ran 3.037606s, past the 2 s limit, and answered a whole copy (24557 bytes)"; the script requires HTTP 200 and a final "}" | PASS |
| 7 | negative: a call without its own limit is still stopped | ci_timeout_check.sh | CI 51230644920: "without its own limit, a 3 s call is stopped: HTTP 500 after 2.012390s", code 57014 | PASS |
| 8 | negative: no limit on the build itself | 0169 | CI 51182675249: tests 0169 (1d) and 0170 (4) PASS; recorded live catalog read 21 Dec 15:24 UTC (task 5.1) | PASS |
| 9 | same copy as before | 0169 _hq_backup_build() | CI 51182675249: test 0169 (2a value, 2b text) PASS against 0135's body in one transaction | PASS |
| 10 | negative: no copy-so-far rewrite in the loop | 0169 | CI 51182675249: test 0169 (3a, 3b) PASS; recorded live: one_pass true (task 5.1) | PASS |
| 11 | faster at size | 0169 | CI 51182675249: test 0169 (5), 610 ms before, 107 ms after (limit: a third) | PASS |
| 12 | the owner's case: a time-out | backup.js dbWhy(), copyGym | Test "F463: a refused copy says the database reason (code and message), never its details": the exact text in the log, the result and the KV status | PASS |
| 13 | negative: row values never kept | backup.js dbWhy() | Same test (long details with a name and number) and "F463: dbWhy reads the Data API answer, a gateway page, or nothing" (cut-off and broken answers) | PASS |
| 14 | the 23 Dec copy is inside the limit | backupWatch.js, 8 s | Test "F463: the 23 Dec copy, 4.1 s of 8 s = 51%: no line". Run here with 4,056 and 4,100 ms: 51%, no line | PASS |
| 15 | a copy nearing the limit | backupWatch.js, 8 s | Test "read time 6.5 s of 8 s = 81%". Run here with 6,500 ms: 80% time line. The line's screen: journeys picture test "3-time-80" ok in CI | PASS |
| 16 | still works: keep-for clean-up after the first good night | worker.js nightly(), 0169 (55 s) | Recorded (task 5.3): after the 22 Dec 21:30 UTC backup, hq_audit shows the clean-up and keep-rules rows, no errors | PASS |
| 17 | live: the next night is good | 0170 and 0172 live 22 Dec | Live read above: lastRunOk true, lastGoodAt 22 Dec 21:30:14 UTC, the first run after both went live | PASS |
| 18 | live: a real restore brings every table back | restore.mjs, BACKUP-RESTORE.md | Recorded, 22 Dec 21:43-21:59 UTC (task 5.4, drill table): copy 2026-12-23, 123 of 123 tables and 9,522 rows identical, 13 accounts; web copy 20 of 20 tables; staging wiped. The words "RESTORE OK" were not written down for this run. A real sign-in was not tried | PASS |

## Remaining problems

Open:

1. **Suspected, serious: the backup may fail again within days.** Robot tests make about 440 gyms a day and none carries
   the test mark, so the nightly purge misses them. Tracked separately as F467 (openspec/changes/f467-robot-gyms-go): a
   plan in its own worktree, not on main and not started. On 23 Dec 02:33 UTC 159 of them were deleted by hand (241 gyms
   down to 82, docs/qa/live-db-changes.txt), which buys about a day. At the 22 Dec pace (3.2 MB to 4.6 MB in about 15
   hours), and if the whole read time counts, the copy passes 8 s (about 9 MB) around the 03:00 IST run of 26 Dec, unless
   the clean-up is repeated (his yes of 23 Dec covers repeats). Worked out from recorded numbers, not measured. HQ warns
   first, from 4.8 s (60%). Copies are kept 7 days, so a longer run of failed nights leaves none.
4. **Small, wording: one line left.** proposal.md line 71 still says the keep-for clean-up "gets the same time limit"; it
   has 55 s and the backup call 8 s. The rest of the second pass's list is corrected (proposal.md mentor view and parts 1
   and 3; design.md D1, D4 and the impact map's "60/80% of 8 s"), in edits not yet committed when this was written.
   (Managing chat, after this pass: line 71 corrected and committed with the rest.)

Closed since the second pass (its numbers are kept):

2. Row 5's missing CI check: step 3b of scripts/backup/ci_timeout_check.sh, green in CI 51230644920.
3. The test of /backup/status after a failed night is there and green. The backup.js header now says the Worker never
   deletes a copy and the bucket's own rule does, as docs/BACKUP-RESTORE.md and the Worker's own test say.
5. Records: task 5.8 has KV drill/last (`{"at":"2026-12-22T21:59:34Z","ok":true}`, read 23 Dec); task 5.7 is ticked and has
   the HQ deploy (08:06 IST, tag deploy-hq-20261223T023557Z, version 142a7350). Both are recorded reads, not repeated here.

## First pass, 23 Dec

The first pass (on 1707997e8, 17 scenarios) gave 12 PASS, 4 FAIL, 1 NOT PROVEN and listed seven problems:

| # | First-pass problem | Now |
|---|--------------------|-----|
| 1 | Spec said 55 s, live was 8 s | Fixed: spec rewritten for 0170 (one leftover line in proposal.md, problem 4) |
| 2 | The watch divided by 55 s, so it could not warn in time | Fixed: DEFAULT_STMT_MS is 8000 (4ff1258d8), in the live tag |
| 3 | The copy may outgrow 8 s within days | **Open**: problem 1 (F467) |
| 4 | "Restoring for real" led to the wipe step | Fixed: step 7 is "Drill only, never on a real restore"; a real restore is steps 1 to 6 |
| 5 | Gym steps looked for the copy in KV | Fixed: step 1 gives the R2 download first |
| 6 | The "No psql" way left members' details in open tables | Fixed: row level security on, anon and authenticated revoked, both tables dropped after |
| 7 | Small: missing test, old comments | Fixed: the 55 s comments (second pass), the failed-night test and the backup.js header (737285e8a) |

The second pass (on 66fa30674, 18 scenarios) gave 17 PASS, 0 FAIL, 1 NOT PROVEN (row 5).
