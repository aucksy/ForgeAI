# Tasks

## 1. Server (supabase)
- [x] 1.1 supabase/migrations/0238_ranking_own_places.sql and undo-0238.sql in this folder, as in design.md (proof: 1.3).
- [x] 1.2 supabase/tests/0238_ranking_own_places.sql: every scenario of the spec; in supabase/tests/0037_leaderboard.sql only the places of equal numbers change (proof: 1.3).
- [ ] 1.3 Database run in the cloud (proof: the run id): the new test is red without the file, green with it, red after the undo, green after the file again; then every other database test green.

## 2. Landing and live
- [ ] 2.1 Push to land/ and read the result (proof: the run id). The file is on main and NOT live.
- [ ] 2.2 Live step, only with his yes that names file 0238 (proof: date, time and the places 1, 2, 3 of the test gym's list, read back, in verify.md).
- [ ] 2.3 A fresh agent writes verify.md, one row for each scenario (proof: that file). Then the archive, and docs/system-map says how places work.

## Open from build
