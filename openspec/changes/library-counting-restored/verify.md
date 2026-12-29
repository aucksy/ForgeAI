# Verify: library-counting-restored

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026, built nothing

CI = run 52273798018. "Counting" = apps/mobile/test/cloud/copyCounting.test.ts (46 of 46 green; all tests named here read; real database, stand-in for the server). "File" = apps/mobile/test/backup/backupRoundTrip.test.ts (11 of 11). No live account was used: two real phones on the live server are still open (task 5.3).

| Scenario | Grade | Proof |
|---|---|---|
| returning member on a new phone, as typed | PASS | Counting "returning member on a new phone, as typed" (totals, records, week). Phone run 52311252438, rel-r1330-01-history and -02-workout: 240 kg in the list and in the workout |
| a reinstall or "Start over" on the same phone | PARTLY | The same way back as on a new phone (test above); no test of a reinstall or of "Start over" by name |
| a real Hevy import | PASS | Counting "a real Hevy import" |
| the next workout on the new phone | PASS | Counting "the next workout on the new phone counts as typed too" |
| the counting was changed half-way | PASS | Counting "the counting was changed half-way": 400 and 240 |
| an added weight stays | PASS | Counting "an added weight stays" |
| nobody changes anything after the update | PASS | Counting "nobody changes anything after the update": only the list goes, then nothing |
| no internet at that moment | PASS | Counting "only the list cannot be read" (offline, waits in the queue, goes later) |
| two phones, two lists | PASS | Counting, same name |
| the newest real change wins | PASS | Counting, same name |
| an old setting never beats a newer one | PASS | Counting "an old setting here never beats a newer one" |
| the library itself is corrected in an app update | PASS | Counting "the library itself changes" |
| only the list cannot be read | PASS | Counting "only the list cannot be read" and the three tests of a damaged or emptied list |
| a phone without a list | PASS | Counting "a phone without a list" |
| back to the library's way | PASS | Counting "back to the library's way": 480 new, 240 old |
| a phone in use | PASS | Counting "a phone in use": 400 stays, only its own workout is sent. A new set after it is not logged in the test, but the counting is read as unchanged |
| a workout starts while the copy is read | PASS | Counting, same name |
| two bring-backs in a row | PASS | Counting, same name |
| the read is cut | PASS | Counting, same name |
| the item comes later | PASS | Counting, same name |
| an old app reads the new copy | PARTLY | Counting "the account's list is read first": the old reader gets nothing from the list. No run with an old version |
| a copy that an old app made | PASS | Counting, same name |
| a value from a newer app | PASS | Counting, same name |
| replace, and the file counts the library's way | PASS | File, same name: 400 |
| add, and this phone has old sets | PASS | File, same name: 400 and 240 |
| undo while signed in | PASS | Counting, both ways of undo, also on a third phone |
| still works: a member without a counting of their own | PASS | Counting, same name |
| still works: an own exercise with the library's name | PASS | Counting "an own exercise with the library's name"; cloudCopy.test.ts 63 of 63 green |
| still works: Start fresh, erase, another account | PARTLY | Counting "Start fresh" and "erase, then another account signs in". The 7-day bin is the server's part, not shown |
| still works: signed out, demo data, under 18 | PASS | Counting "sign-out during the read" and "under 18"; cloudCopy.test.ts "demo data is never copied, even signed in" |

## Screen finds
| Screen | What | Picture | Bad |
|---|---|---|---|
| A saved workout | The page stops above the chat button: the card "Dumbbell Curl" is cut through its line "Set, Weight" by an empty band of about 90 dp | rel-r1330-02-workout | small |
