# Verify: names-for-verified (R-1427)

Live: 30 December 2026, 20:03 IST, by the Websites chat; read back right, and no server fault after it. The table is about the test file `supabase/tests/0225_names_for_verified.sql`. It was green in a private run on 28 December 2026. The number of the public whole run comes here with the landing.

| Scenario | Check in the test file |
|---|---|
| a verified member | part 1 |
| on the gym's list | part 2 |
| joined, not verified, with workouts | part 3 |
| joined, not verified, no workouts | part 4 |
| verifies later | part 5 |
| still works: the own challenge number | part 3 |
| still works: share and stop sharing | part 5 |
| still works: refused after leaving | part 6 (gym mates) and `supabase/tests/0037_leaderboard.sql` part 12 (leaderboard). The page of one gym mate has no check of its own for a person who left |

Not proven on a phone: no phone test opens the leaderboard as a person who is not verified.

Before the landing (31 Dec 2026): two whole runs were red because of the pretend gym server of the browser tests, not because of this change (52810081702 and 52822100047, TF-622). After the repair: the small run 52828636986, 224 of 224 browser tests in 32 files; the quick check 52832571569; the whole big check 52833889389 on commit 49eaf5b4e, all green: all browser tests, unit tests, database tests, watch tests. The same commit then landed. Desk and phone together: 52810678930 (before the repair of the tests), green.
