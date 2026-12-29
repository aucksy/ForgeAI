# Verify: import-file-reader

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:45, built nothing

Runs: A = 52311252438 (Android round). U = 52273798018 (unit tests: jobs mobile and panel, green).

| Scenario | Grade | Proof |
|---|---|---|
| A member imports a spreadsheet | PASS | A part u952 chose the real qa-r952.xlsx: rel-r952-hold-01-fading-curl-box (20 kg x 18, 13, 11 = 840 kg) and rel-r952-02-topped-curl-box (30 kg x 12, 12, 12 = 1,080 kg), the numbers of the .csv; U tracker/importFileReader ".xlsx and .xls" gives equal workouts, with dates. Android only: no iPhone run read a .xlsx |
| Somebody adds an old version again | PASS | U tracker/importFileReader "is the same in the app and the panel" and "stands one time in the lock file, at 0.20.2 or newer" |
| still works: import of a .csv | PARTLY | Hevy: U tracker/importFileReader reads the .csv, and part u951 of A (green) asks for "2 workouts imported" from a .csv. No picture of a .csv import opened, and Strong not checked beyond U tracker/auditC4Import "Strong import keeps every set's note" |
| still works: a file that cannot be read | PARTLY | U tracker/importFileReader "a wrong file says why". The page with that line, and "nothing is saved": no picture or test |
| still works: the gym panel's import and export | PARTLY | Import: U crm/sheets (21 tests, .xlsx and .xls) and crm/importFixtures (40 tests, also the gym's own download imported again); same version: importFileReader. Live panel: not mine |

## Screen finds

| Screen | What | Picture | Bad: high/middle/small |
|---|---|---|---|
| none | | | |
