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

## Checked for the version that goes live (3036a9bb2), 31 Dec 2026

This change is live since 30 Dec 2026, 20:03 IST. The whole run 52862353065 on 3036a9bb2 is green, with the database test 0225 (24 of 24 checks).

| Scenario | Proof on 3036a9bb2 | Result |
| --- | --- | --- |
| a verified member; on the gym's list; joined and not verified, with and without workouts; verifies later | the parts 1 to 5 of the database test | PASS |
| still works: the own challenge number; share and stop sharing | the parts 3 and 5 | PASS |
| still works: refused after leaving | part 6 looked at one of the three answers only. Now all three: run 52868464434, 26 of 26 checks; red on purpose when the key is not changed at leaving | PASS |

Not proven on a phone: no phone test opens the leaderboard as a person who is not verified.

The version with the repaired Today page (a4673efc6, whole run 52874849665, green: 1,347 browser tests, 5,078 unit tests of the panel, the database tests) changes nothing of this. If that version goes live, this proof holds for it too.
