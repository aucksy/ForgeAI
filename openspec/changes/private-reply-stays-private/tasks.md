# Tasks (supabase)

- [x] 1.1 `supabase/migrations/0203_private_reply_words.sql`: the swap of one line.
- [x] 1.2 `supabase/tests/0203_private_reply_words.sql`: one check for each scenario; red without 1.1 on "nameless", "complaint", "complaint2", "desk", "nowords" and "newline".
- [x] 1.3 A fresh critic read the change: 9 finds, all answered in `review.md`.
- [x] 1.4 GitHub Actions: the database job is green with the new test and the tests 0069, 0087, 0096, 0098, 0139 and 0142. (Done: run 51978057883 on d76034db1, job database: 0203 and 0069, 0087, 0096, 0098, 0139, 0142 all RESULT PASS.)
- [ ] 2.1 Live, after the owner's yes that names 0203: run the file, then the test ("RESULT PASS"). `docs/release/live-db.json` names 0203 with his words. (26 Dec 2026: the file is live since 21:42 IST, read back right, in docs/qa/live-db-changes.txt. Still open: `docs/release/live-db.json` has no line for 0203.)
- [ ] 2.2 A fresh agent writes `verify.md`, one row for each scenario. Then the change is archived. (26 Dec 2026: `verify.md` is written, 6 of 6 PASS. Still open: the archive.)
