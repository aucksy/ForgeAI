# Tasks (supabase, apps/dashboard, apps/hq, scripts/backup, docs)

Commit subjects: `R-1224 F552: <what>`. Tests first; write the red line under the task. Nothing heavy on the laptop.

- [ ] 1.1 `supabase/tests/0179_support_alert_and_backup_without_keys.sql`: every scenario of the first and third requirement that the database can show. Proof: red without 0179, green with it (one-time run on a try/ branch, as db-proof.yml of R-1221).
- [ ] 1.2 `supabase/migrations/0179_support_alert_and_backup_without_keys.sql`: design A1, A2, A3, B1. Proof: the same run, two times in a row, and all database tests.
- [ ] 1.3 `scripts/backup/restore.mjs`, its test, `scripts/backup/ci_drill.sh`, `docs/BACKUP-RESTORE.md`: design B2, B3, B4. Proof: the database job of CI.
- [ ] 1.4 `apps/dashboard/src/crm/logic/gymAlerts.ts`, `alertHandled.ts`, `bellGroups.ts`, their tests, `apps/dashboard/src/crm/ui/ForgeAccessCard.tsx`, `apps/dashboard/src/crm/ui/screens/Settings.tsx`, `apps/dashboard/src/crm/lang/hinglish.ts`: design A5, A6. Proof: the unit tests; a picture of the card and of the bell with the line from the browser tests.
- [ ] 1.5 `apps/hq/public/app.js` and its test: design A7. Proof: the test.
- [ ] 1.6 `apps/dashboard/src/crm/logic/whatsNew.ts`, `deploy/panel/helpArticles.js`: design A8. Proof: whatsNew and helpArticles tests.
- [ ] 1.7 `docs/changes/R-1224.json`, `docs/system-map`: card and rows. Proof: card check.

## Live (after his yes, one step in each call)
- [ ] 2.1 Panel deploy, then 0179, then HQ deploy. Proof: files `docs/release/live-db.json` and the version page.
- [ ] 2.2 Crispy Curves (standing yes): HQ opens the records for 15 minutes with the reason "test of the alert"; the owner's bell shows the line; then close. Proof: picture.
- [ ] 2.3 The next nightly copy: HQ shows it as good; `leftOut` holds the three names (read the first bytes and the keys only, no rows). Proof: the read in verify.md.

## Open from build
