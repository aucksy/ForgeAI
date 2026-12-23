# Tasks (supabase, deploy/panel, apps/dashboard, apps/hq, scripts/backup, docs)

Commit subjects: `R-1224 F552: <what>`. Tests first; write the red line under the task. Nothing heavy on the laptop.
Start only when 0175 and 0178 are on main; merge main first.

- [x] 1.1 `supabase/tests/0179_records_stay_guarded.sql`, and the changed lines of `supabase/tests/0052_hq_backup.sql` and `0169_backup_in_time.sql`: every scenario that the database can show, and B2. Proof: red without 0179, green with it (one-time run on a try/ branch, as the proof of R-1221).
  - Red: not run yet (no database on the laptop). By reading, without 0179 the new test fails checks 1, 3, 5, 6 and 8 to 12, 0052 fails "2:not left out", 0169 fails 2f.
  - Green: not run yet (the main chat starts the cloud run, after 0175 and 0178 are joined in).
- [x] 1.2 `supabase/migrations/0179_records_stay_guarded.sql`: design A1 to A4, B1, B8. Proof: the same run, two times in a row, and all database tests.
  - Red and green: not run yet, the same run as 1.1. Each body was taken by script from its newest file (0098, 0028, 0175, 0169) and read again.
- [ ] 1.3 `scripts/backup/restore.mjs`, its test, `scripts/backup/ci_drill.sh`, `docs/BACKUP-RESTORE.md`: design B3, B4, B5. Proof: the database job of CI.
- [ ] 1.4 `apps/dashboard/src/crm/logic/gymAlerts.ts`, `alertInbox.ts`, `alertHandled.ts`, `bellGroups.ts`, `alertNeedsSameList.test.ts` and their tests: design A2, A5. Proof: the unit tests; a picture of the bell with the line from the browser tests.
- [ ] 1.5 Words, design A6: `ForgeAccessCard.tsx`, `screens/Settings.tsx`, `lang/hinglish.ts`, `public/home/index.html`, `public/data-agreement.html`. Proof: the unit tests; a picture of the card.
- [ ] 1.6 `apps/hq/public/app.js` and its test: design A7. `whatsNew.ts`, `deploy/panel/helpArticles.js`: design A8. Proof: their tests.
- [ ] 1.7 `docs/changes/R-1224.json`, `docs/system-map`: card and rows. Proof: card check.

## Live (after his yes, one step in each call)
- [ ] 2.1 0179, then the panel deploy, then the HQ deploy. Proof: `docs/release/live-db.json` and the version page.
- [ ] 2.2 Crispy Curves (standing yes): HQ opens the records for 15 minutes with the reason "test of the alert"; the owner's bell shows the line; then close. Proof: picture.
- [ ] 2.3 The next nightly copy: HQ shows it as good; `leftOut` holds the names (keys only, no rows). Proof: the read in verify.md.

## Open from build

1. After a reload, History would show the opened alert as "Removed · Not done yet", and Today would show it again for a day. Reason: the server puts it
   there through removed_at (A2), and the panel reads that as "taken off the list, but still a job". My pick, for task 1.4: in alertInbox.ts, a line of
   kind support_open in History counts as done. Its tag is then "Opened" right after the tap and "Removed" after a reload, and Today does not show it.
2. The gym's name in the alert is cut at 80 letters. A line may hold 220 letters, and a line that is too long would stop the opening (A3).
3. If the job for urgent alerts does not run in the minutes before the gym's daily summary, the summary takes the line, with the summary's title. Not changed:
   the design names only hq_panel_push_instant.
4. The Settings screen of task 1.5 is `apps/dashboard/src/crm/ui/screens/Settings.tsx` (line 394), not `screens/Settings.tsx`.
