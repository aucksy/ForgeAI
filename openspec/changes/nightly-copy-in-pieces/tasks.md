# Tasks (supabase, deploy, apps/hq, scripts, .github, docs)

Commit subjects: `R-1229 F560: <what>`. Tests first; write the red line under the task. Database tests run in the cloud only (try/copy-in-pieces-db).

- [ ] 1.1 `supabase/migrations/0188_backup_in_pieces.sql`, `supabase/tests/0188_backup_in_pieces.sql`: design A and D. Proof: the "database" job, RESULT PASS; red first without the migration.
- [ ] 1.2 `scripts/backup/ci_drill.sh`: the second round trip with the pieces through the Data API. Proof: "RESULT PASS" two times in the job's log.
- [ ] 1.3 `scripts/backup/ci_moment.sh`, `scripts/backup/ci_big_copy.sh`, `.github/workflows/ci.yml` (database job): design D. Proof: "RESULT PASS" of both, with times and memory in the log; `MAX_PIECES` set from it (stays 16, because of 1.8).
- [x] 1.4 `deploy/hq/backup.js`, `deploy/hq/backup.test.mjs`: design B. Proof: `node --test deploy/hq/backup.test.mjs`, red first.
- [x] 1.5 `deploy/hq/backupWatch.js`, `deploy/hq/backupWatch.test.mjs`, `apps/hq/public/logic.js`, `apps/hq/test/logic.test.mjs`: design C. Proof: the two test files.
- [x] 1.6 `docs/BACKUP-RESTORE.md`, `docs/changes/R-1229.json`, `docs/system-map/features.json`, `docs/legal/data-flows.json` if it names the copy. `apps/dashboard/src/crm/logic/whatsNew.ts`: none, owners and members see nothing new. Proof: card check, system map test.
- [x] 1.7 A fresh code review; its finds answered in `review.md`.
- [ ] 1.8 `scripts/backup/restore.mjs`, `scripts/backup/restore.test.mjs`, `docs/BACKUP-RESTORE.md`: the restore in batches (design D). Proof: `node --test scripts/backup/restore.test.mjs`; both rounds of `ci_drill.sh`; the restore line of `ci_big_copy.sh` under 128 MB; a fresh review.

- [x] 1.9 `deploy/hq/backup.js`, `deploy/hq/backup.test.mjs`, `scripts/watch/outage.mjs`, `scripts/watch/watch.test.mjs`: design E (F566; audit rows FN-B-run-server-ci-workflows-a-01 and FN-B-run-server-hq-gate-workers-b-01). Proof: the two test files, red before.

## Live (after his yes, one step in each call; not between 21:00 and 22:30 UTC)

- [ ] 2.1 0188 in the SQL editor: compare the file, run, read back the five functions, their rights, the two tables and the timer. NO make call by hand (the record of looks, 0097, shows a read by hand to every gym owner): the first night makes the first copy, and the old way stands behind it. Proof: `docs/qa/live-db-changes.txt`.
- [ ] 2.2 HQ deploy from `deploy/hq` (`npx --offline wrangler deploy`, the way back noted first). Proof: the live version in `docs/qa/live-db-changes.txt` next to 0188, HQ opens, `/backup/status` answers.
- [ ] 2.3 The morning after: the KV entry `status` has `ok: true`, `how: "pieces"`; `/backup/status` is fresh; the side tables are empty; the CPU time of the 03:00 run in Cloudflare. Proof: `verify.md`.
- [ ] 2.4 One real restore of that copy on the test project (the monthly drill). Proof: the drill table in `docs/BACKUP-RESTORE.md`.

## Open from build

None.
