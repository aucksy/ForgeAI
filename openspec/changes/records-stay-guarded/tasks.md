# Tasks (supabase, deploy/panel, apps/dashboard, apps/hq, scripts/backup, docs)

Commit subjects: `R-1224 F552: <what>`. Tests first; write the red line under the task. Nothing heavy on the laptop.
Start only when 0175 and 0178 are on main; merge main first.

- [ ] 1.1 `supabase/tests/0179_records_stay_guarded.sql`, and the changed lines of `supabase/tests/0052_hq_backup.sql` and `0169_backup_in_time.sql`: every scenario that the database can show, and B4. Proof: red without 0179, green with it (one-time run on a try/ branch, as the proof of R-1221).
- [ ] 1.2 `supabase/migrations/0179_records_stay_guarded.sql`: design A1, A3, A4, B1, B3, B10. Proof: the same run, two times in a row, and all database tests.
- [ ] 1.3 `scripts/backup/restore.mjs`, its test, `scripts/backup/ci_drill.sh`, `docs/BACKUP-RESTORE.md`: design B5, B6, B7. Proof: the database job of CI.
- [ ] 1.4 `deploy/panel`: `signSecret` and the list test, design B2. Proof: `node --test` of each touched test file; a proof signed with the new key passes in 1.1.
- [ ] 1.5 `apps/dashboard/src/crm/logic/gymAlerts.ts`, `alertHandled.ts`, `bellGroups.ts`, `alertNeedsSameList.test.ts` and their tests: design A5. Proof: the unit tests; a picture of the bell with the line from the browser tests.
- [ ] 1.6 Words, design A6: `ForgeAccessCard.tsx`, `screens/Settings.tsx`, `lang/hinglish.ts`, `public/home/index.html`, `public/data-agreement.html`. Proof: the unit tests; a picture of the card.
- [ ] 1.7 `apps/hq/public/app.js` and its test: design A7. `whatsNew.ts`, `deploy/panel/helpArticles.js`: design A8. Proof: their tests.
- [ ] 1.8 `docs/changes/R-1224.json`, `docs/system-map`: card and rows. Proof: card check.

## Live (after his yes, one step in each call)
- [ ] 2.1 0179, then the panel deploy, then the HQ deploy. Proof: `docs/release/live-db.json` and the version page.
- [ ] 2.2 Crispy Curves (standing yes): HQ opens the records for 15 minutes with the reason "test of the alert"; the owner's bell shows the line; then close. Proof: picture.
- [ ] 2.3 The next nightly copy: HQ shows it as good; `leftOut` holds the names (keys only, no rows). Proof: the read in verify.md.
- [ ] 2.4 Step 2, only Aakash (a key): one new random key into the Worker (PHONE_SIGN_SECRET) and the row of phone_sign_key with `old_ok_until` = one hour later. Order: the database row first, then the Worker. Proof: one "Forgot PIN" on Crispy Curves works before, inside and after the hour.

## Open from build
