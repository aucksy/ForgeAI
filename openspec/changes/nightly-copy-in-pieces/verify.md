# Verify: nightly-copy-in-pieces (F560, R-1229)

Fresh verifier (did not build it), 24 Dec 2026, 05:00 to 05:11 India time, on commit 298ce97c1. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51460357725, commit b65e07d1b. Since then only a comment (invite.ts), one news line tag (whatsNew.ts) and notes changed; nothing in deploy/hq, apps/hq, supabase or scripts. Red in it: one test in "panel" (R-1013, words of a comment) and one in "check" (the phone tag of a news line). Nothing else is red. The tag test is green here now; the words of the comment were read against the test (it cannot run here, a package is missing).
- **night** = deploy/hq/backup.test.mjs. **watch** = deploy/hq/backupWatch.test.mjs. **words** = apps/hq/test/logic.test.mjs.
- **db** = supabase/tests/0188_backup_in_pieces.sql: RESULT PASS, 42 checks, 27 pieces.
- **drill** = scripts/backup/ci_drill.sh. **moment** = ci_moment.sh. **big** = ci_big_copy.sh. All RESULT PASS in the "database" job.
- **own run** = a small test file of the verifier, run here on 24 Dec 2026 against the real code with made-up servers. It is not in the repo.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | The same copy as before | db check 1 (the whole document compared with the old build, key by key); moment: rows written during the make are not in the copy | PASS |
| 2 | A very big gym | db check 2 (one table lies in 2 or more pieces, a long row stays whole, an empty table is there) and check 1 | PASS |
| 3 | 100 MB | big: 112 MB, 19 pieces, made in 1.23 s, 41 MB more memory, slowest piece 0.02 s. On the test computer; the live time is read after the first night | PASS |
| 4 | A payment during the copy | own run: the web copy comes before the make call. The repo's test checks this order only for the old way (find 2) | PASS |
| 5 | The pieces cannot be made | night "without 0188", "the database refuses (time limit, no room)"; watch "the old way after pieces worked: a line" and "before 0188 is live: no line"; words: the sentence | PASS |
| 6 | The answer of the make call is lost | night "the answer of the make call is lost" (3 kinds of lost answer, asked 3 times, pieces of the night before not taken). But the code takes pieces that are up to 60 seconds OLDER than the end of the web copy (deploy/hq/backup.js:258). Own run: pieces 30 seconds too early were taken | NOT PROVEN (the spec says "only when later") |
| 7 | The database is almost full | db check 6 (NO_ROOM); night: the status says why; watch: 62% and 82% of the room give the two warnings | PASS |
| 8 | A piece fails | night "a bad piece is tried again", "a piece that never comes", "a new copy began", "the last question" | PASS |
| 9 | More than 16 pieces | night "too many pieces"; watch: 9 of 16 no line, 10 of 16 = 60%, 13 of 16 = 80% | PASS |
| 10 | No PIN and no sign-in code | drill, both rounds: both tables under "leftOut", test values not in the copy as text, base64 or hex | PASS |
| 11 | Nobody else can read the pieces | db checks 5d to 5f (the grant and the guard both refuse), 7 (clear empties; the timer is there once at 22:10 UTC = 03:40) | PASS |
| 12 | Still works: the old way | drill round "whole"; db check 5c (8 s limit) | PASS |
| 13 | Still works: the restore | drill: 125 lists identical in both rounds, psql and one do block, live rows refused, a wrong count keeps nothing | PASS |
| 14 | A big copy can come back | big: 44 MB of memory (limit 128), 201,682 rows, the photos and small rows compared | PASS |
| 15 | Still works: the clean-up after the copy | night "the Cron Trigger at 03:00" (order); hq.test "the Cron Trigger: Cloudflare clean-up first" (no keep-for run after a bad copy) | PASS |
| 16 | Still works: the status page | night "/backup/status" (exactly the four fields, also after a bad night) | PASS |
| 17 | Still works: one copy a day | night: the made-up store refuses a second write of a key, in every R-1229 test | PASS |
| 18 | Still works: the other timers | supabase/tests/0174 check 7 (three older timers, each once, with its time) and db check 7b, both after 0188 | PASS |

## Live later

| Look | What it proves |
|---|---|
| DONE, PASS (27 Dec 2026: the nightly HQ log at 03:00:13 IST has "[backup] stored ... how pieces, pieces 1, bytes 4102740, makeMs 2677, readMs 3413"; `/backup/status` answers lastRunOk true, fresh true, how "pieces"; at 03:40 IST the side tables have 0 rows (hq_stage.pieces, hq_stage.run) and the timer of 03:40 succeeded; Cloudflare shows about 33 ms of CPU time and 10 s in all for the 03:00 run. That is more than the 10 ms the free plan names; the run was not stopped (0 errors in 24 hours), but Cloudflare does not promise this. If it stops one night, the watch sends its mail and the old copy stays). Task 2.3, the morning after: status has ok true, how "pieces"; the side tables are empty; Cloudflare's CPU time of the 03:00 run | The real night. The CPU time above 15.2 MB is not proven by any test |
| Task 2.4: one real restore on the test project | The real copy comes back |

## Finds

1. Low. Row 6: the spec promises "only when they are later than the web copy"; the code gives 60 seconds of room for two clocks. No harm seen: only a second make call in that minute could do it. Smallest fix: write the 60 seconds into the scenario.
2. Low. deploy/hq/backup.test.mjs:388: the test "the web copy is read in ONE batch, and before the gym copy" uses the old way only. If somebody moves the make call before the web copy, no test goes red. Smallest fix: the same test with the pieces.

## Counts

18 scenarios: 17 PASS, 1 NOT PROVEN (6), 0 LIVE LATER.
