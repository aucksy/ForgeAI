# Tasks (apps/dashboard, supabase)

- [x] 1.1 `apps/dashboard/src/crm/logic/phoneLinks.ts`: `linkOtherName` and the words; `apps/dashboard/src/crm/ui/PhoneLinksCard.tsx`: the line.
- [x] 1.2 `apps/dashboard/test/crm/phoneLinks.test.ts`, block R-1259, and `apps/dashboard/e2e/poster-checkin-visit.spec.mjs`, last test, with the picture `poster-checkin-r1259-another-name.png` (360 wide).
- [x] 1.3 A fresh critic; `review.md`.
- [x] 1.5 `supabase/migrations/0204_poster_alert_names.sql` and `supabase/tests/0204_poster_alert_names.sql` (red without the file on other, second, archived and rights); `apps/dashboard/src/crm/logic/alertInbox.ts` reads a line with two names, with its test.
- [x] 1.4 GitHub Actions green; the picture is read. (Done: run 51978057883 on d76034db1, all jobs green. The picture was read on 26 Dec 2026 from the run 51879995802: docs/changes/R-1259.json, G5.)
- [ ] 2.0 One ADMIN_NEWS line in the commit of the panel deploy: "Numbers to confirm on Today now says when the name in the app is not the name of the member." (26 Dec 2026: not done. The panel went live at 22:21 IST and ADMIN_NEWS in d76034db1 has no such line.)
- [x] 2.05 Live, after the owner's yes that names 0204 and after the panel deploy: run the file, then the test ("RESULT PASS"). (Done, in the other order: 0204 live 26 Dec 2026, 21:43 IST, the panel at 22:21 IST. Its test ran in the cloud only, RESULT PASS in run 51978057883; on live the file was read back right.)
- [ ] 2.1 After the panel deploy (his yes): `verify.md` by a fresh agent, one row for each scenario. Then the change is archived. (26 Dec 2026: `verify.md` is written, 8 of 8 PASS. Still open: the archive.)
