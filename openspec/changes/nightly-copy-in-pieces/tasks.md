# Tasks (supabase, deploy, apps/hq, scripts, .github, docs)

Commit subjects: `R-1229 F560: <what>`. Tests first; write the red line under the task. Database tests run in the cloud only (try/copy-in-pieces-db).

- [x] 1.1 `supabase/migrations/0188_backup_in_pieces.sql`, `supabase/tests/0188_backup_in_pieces.sql`: design A and D. Proof: the "database" job, RESULT PASS; red first without the migration. Done: run 51432335626, "All database tests" green.
- [x] 1.2 `scripts/backup/ci_drill.sh`: the second round trip with the pieces through the Data API. Proof: "RESULT PASS" two times in the job's log. Done: run 51432335626, "RESULT PASS" for both rounds and for the whole drill.
- [x] 1.3 `scripts/backup/ci_moment.sh`, `scripts/backup/ci_big_copy.sh`, `.github/workflows/ci.yml` (database job): design D. Proof: "RESULT PASS" of both, with times and memory in the log; `MAX_PIECES` set from it (stays 16, because of 1.8). Done: run 51432335626: 112 MB, 19 pieces, made in 1.2 s, slowest piece 0.02 s, 45 MB in the database; the step without STABLE goes red.
- [x] 1.4 `deploy/hq/backup.js`, `deploy/hq/backup.test.mjs`: design B. Proof: `node --test deploy/hq/backup.test.mjs`, red first.
- [x] 1.5 `deploy/hq/backupWatch.js`, `deploy/hq/backupWatch.test.mjs`, `apps/hq/public/logic.js`, `apps/hq/test/logic.test.mjs`: design C. Proof: the two test files.
- [x] 1.6 `docs/BACKUP-RESTORE.md`, `docs/changes/R-1229.json`, `docs/system-map/features.json`, `docs/legal/data-flows.json` if it names the copy. `apps/dashboard/src/crm/logic/whatsNew.ts`: none, owners and members see nothing new. Proof: card check, system map test.
- [x] 1.7 A fresh code review; its finds answered in `review.md`.
- [x] 1.8 `scripts/backup/restore.mjs`, `scripts/backup/restore.test.mjs`, `docs/BACKUP-RESTORE.md`: the restore in batches (design D). Proof: `node --test scripts/backup/restore.test.mjs`; both rounds of `ci_drill.sh`; the restore line of `ci_big_copy.sh` under 128 MB; a fresh review. Done: run 51432335626: the restore needs 41 MB (135 MB before, run 51427860647, red), 201,682 rows back.

- [x] 1.9 `deploy/hq/backup.js`, `deploy/hq/backup.test.mjs`, `scripts/watch/outage.mjs`, `scripts/watch/watch.test.mjs`: design E (F566; audit rows FN-B-run-server-ci-workflows-a-01 and FN-B-run-server-hq-gate-workers-b-01). Proof: the two test files, red before.

## Live (after his yes, one step in each call; not between 21:00 and 22:30 UTC)

- [ ] 2.1 0188 in the SQL editor: compare the file, run, read back the five functions, their rights, the two tables and the timer. NO make call by hand (the record of looks, 0097, shows a read by hand to every gym owner): the first night makes the first copy, and the old way stands behind it. Proof: `docs/qa/live-db-changes.txt`.
- [ ] 2.2 HQ deploy from `deploy/hq` (`npx --offline wrangler deploy`, the way back noted first). Proof: the live version in `docs/qa/live-db-changes.txt` next to 0188, HQ opens, `/backup/status` answers.
- [x] 2.3 (27 Dec 2026: the nightly HQ log at 03:00:13 IST has "[backup] stored ... how pieces, pieces 1, bytes 4102740, makeMs 2677, readMs 3413"; `/backup/status` answers lastRunOk true, fresh true, how "pieces"; at 03:40 IST the side tables have 0 rows (hq_stage.pieces, hq_stage.run) and the timer of 03:40 succeeded; Cloudflare shows about 33 ms of CPU time and 10 s in all for the 03:00 run. That is more than the 10 ms the free plan names; the run was not stopped (0 errors in 24 hours), but Cloudflare does not promise this. If it stops one night, the watch sends its mail and the old copy stays) The morning after: the KV entry `status` has `ok: true`, `how: "pieces"`; `/backup/status` is fresh; the side tables are empty; the CPU time of the 03:00 run in Cloudflare. Proof: `verify.md`.
- [ ] 2.4 One real restore of that copy on the test project (the monthly drill). Proof: the drill table in `docs/BACKUP-RESTORE.md`.

## Open from build

None.
