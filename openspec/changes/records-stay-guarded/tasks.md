# Tasks (supabase, deploy/panel, apps/dashboard, apps/hq, scripts/backup, docs)

Commit subjects: `R-1224 F552: <what>`. Tests first; write the red line under the task. Nothing heavy on the laptop.
Start only when 0175 and 0178 are on main; merge main first.

- [x] 1.1 `supabase/tests/0179_records_stay_guarded.sql`, and the changed lines of `supabase/tests/0052_hq_backup.sql` and `0169_backup_in_time.sql`: every scenario that the database can show, and B2. Proof: red without 0179, green with it (one-time run on the branch try/look-is-told-db with `.github/workflows/db-proof.yml`, never on land/ or main).
  - Red: not run yet (no database on the laptop). By reading, without 0179 the new test fails checks 1, 3, 5, 6 and 8 to 12, 0052 fails "2:not left out", 0169 fails 2f.
  - Green: not run yet (the main chat starts the cloud run, after 0175 and 0178 are joined in).
- [x] 1.2 `supabase/migrations/0179_records_stay_guarded.sql`: design A1 to A4, B1, B8. Proof: the same run, two times in a row, and all database tests.
  - Red and green: not run yet, the same run as 1.1. Each body was taken by script from its newest file (0098, 0028, 0175, 0169) and read again.
- [x] 1.3 `scripts/backup/restore.mjs`, its test, `scripts/backup/ci_drill.sh`, `docs/BACKUP-RESTORE.md`: design B3, B4, B5. Proof: the database job of CI.
  - Red then green: `restore.test.mjs` without the change 5 pass, 2 fail (both new tests); with it 7 pass, 0 fail.
  - The drill (`ci_drill.sh`): not run yet, no database on the laptop; the database job of CI proves it. More than B5: a PIN left behind stops the restore, and a copy from before 0179 is restored as before.
- [x] 1.4 `apps/dashboard/src/crm/logic/gymAlerts.ts`, `alertInbox.ts`, `alertHandled.ts`, `bellGroups.ts`, `alertNeedsSameList.test.ts` and their tests: design A2, A5. Proof: the unit tests; a picture of the bell with the line from the browser tests.
  - Red on the old code: alertInbox 4, gymAlerts 3, bellGroups 2, alertNeedsSameList 1 (the test files run in plain Node on the laptop with a small stand-in for vitest).
  - Green with the change: the same 10. The real vitest run and the browser test with the pictures `r1224-01`, `r1224-02` (`e2e/r1003-uat.spec.mjs`): cloud, not run yet.
- [x] 1.5 Words, design A6: `ForgeAccessCard.tsx`, `screens/Settings.tsx`, `lang/hinglish.ts`, `public/home/index.html`, `test/crm/accessWords.test.ts`. The agreement is not changed. Proof: the unit tests; a picture of the card.
  - Red 5, then green 5 for `accessWords.test.ts` (plain Node, a small stand-in for vitest). Words: member-words with the style pass. `lang/hinglish.ts` holds none of these words. Vitest and the pictures: cloud, not run yet.
- [x] 1.6 `apps/hq/public/app.js` and its test: design A7. `whatsNew.ts`, `deploy/panel/helpArticles.js`: design A8. Proof: their tests.
  - Green: `apps/hq/test/logic.test.mjs` 31, `helpPages.test.mjs` 7. `whatsNew.test.ts` and `helpArticles.test.mjs` need the cloud. The news line waits in ADMIN_NEWS_PENDING until 0179 is live.
- [x] 1.7 `docs/changes/R-1224.json`, `docs/system-map`: card and rows. Proof: card check.
  - Card check 0 problems. Map: two support access promises are kept now (P-A7-panel-3-02, 3-04); two server rows name 0179.
- [x] 1.8 `supabase/migrations/0179_records_stay_guarded.sql` and `supabase/tests/0179_records_stay_guarded.sql`: design C1, C2, C5. Proof: the one-time database run.
  - Red: not run yet (no database on the laptop). By reading, the old 0179 fails check "1branchline"; a database without 0175 now stops 0179 with "0179 needs 0175 first".
  - Green: not run yet (the one-time cloud run, with 0175 joined in). The longest line for another branch is 211 letters; the limit is 220.
- [x] 1.9 `apps/dashboard/src/crm/auth/hqAccess.ts`, `alertInbox.ts`, `ui/NeedsYou.tsx` and their tests, `e2e/r1003-uat.spec.mjs`: design C3, C6, C7. Proof: red and green unit tests; the pictures r1224-01, r1224-02.
  - Red on the old code: hqAccess 1, alertInbox 4, gymAlerts 1 (the file has no `latestTitle` to read). Green: hqAccess 5, alertInbox 36, gymAlerts 18, 0 fail (plain Node, a small stand-in for vitest).
  - Hinglish for "Seen" and "Seen {when}" is in `lang/hinglish.ts`. The real vitest run and the browser test with the pictures `r1224-01`, `r1224-02`: cloud, not run yet.
- [x] 1.10 `deploy/hq/backup.js`, `deploy/hq/backup.test.mjs`, the web part of `scripts/backup/restore.mjs`, `docs/BACKUP-RESTORE.md`: design C4, C5. Proof: red and green tests.
  - Red on the old code: `backup.test.mjs` 15 pass, 1 fail; `restore.test.mjs` 7 pass, 1 fail (the two new tests).
  - Green: `backup.test.mjs` 16 pass, 0 fail; `restore.test.mjs` 8 pass, 0 fail.

## Live (after his yes, one step in each call)
- [ ] 2.1 0179, then the panel deploy, then the HQ deploy. Proof: `docs/release/live-db.json` and the version page.
- [ ] 2.2 Crispy Curves (standing yes): HQ opens the records for 15 minutes with the reason "test of the alert"; the owner's bell shows the line; then close. Written in `verify.md`. Proof: picture.
- [ ] 2.3 (27 Dec 2026: the copy of 03:00 is good and fresh; the `leftOut` names are not read in HQ yet) The next nightly copy: HQ shows it as good; `leftOut` holds the names (keys only, no rows). Proof: the read in verify.md.

## Open from build

1. After a reload, History would show the opened alert as "Removed, Not done yet", and Today would show it again for a day, because the server keeps it through removed_at (A2). Pick for task 1.4: in alertInbox.ts a line of kind support_open in History counts as done; its tag is "Opened", also after a reload. Answer: yes (Websites chat, 23 Dec 2026).
2. The gym's name in the alert is cut at 80 letters: a line may hold 220 letters, and a longer one would stop the opening (A3). Answer: yes.
3. If the job for urgent alerts misses the minutes before the gym's daily summary, the summary takes the line under its own title. Answer: keep it; rare, and the line itself is right.
4. The Settings screen of task 1.5 is `apps/dashboard/src/crm/ui/screens/Settings.tsx` (line 394). Answer: yes.

Every "not run yet" above ran green in cloud run 51485305965 (24 Dec 2026): the database job (0179, 41 checks), the restore drill, the unit tests and the browser test with its pictures.
