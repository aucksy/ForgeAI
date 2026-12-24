# nightly-backup (delta: nightly-copy-in-pieces)

## ADDED Requirements

### Requirement: The copy is made in pieces, from one moment
The database SHALL write the nightly copy as text pieces of about 6 MB into a closed side table, every row from one moment, and HQ SHALL fetch and store them one after the other. Joined, the pieces SHALL be the same document as `_hq_backup_build()` (format mettleup-backup-2).

#### Scenario: the same copy as before
- WHEN the pieces are joined and compared with the old build of the same moment
- THEN every table, sign-in account and count is equal

#### Scenario: a very big gym
- WHEN one table is longer than one piece
- THEN it goes on in the next piece, and all other gyms are in the copy too

#### Scenario: 100 MB
- WHEN the copy is about 20 times as big as on 22 December 2026
- THEN the database makes it with less than 64 MB more memory and inside the 55 s of the make call, and every piece comes in under 2 seconds

#### Scenario: a payment during the copy
- WHEN a payment gets its receipt after the web copy and before the gym copy
- THEN the gym copy is later than the web copy, so the receipt is in it

#### Scenario: the pieces cannot be made
- WHEN 0188 is not live, or the database refuses or cuts the make call
- THEN HQ takes the copy the old way, the status says why, and HQ's "Needs you" says it when pieces worked before

#### Scenario: the answer of the make call is lost
- WHEN the make call gets no answer, or a gateway answers for it, but the pieces are there
- THEN HQ asks up to 3 times and takes them only when they are later than the start of the web copy (with 60 seconds of room, because the two clocks can differ)

#### Scenario: the database is almost full
- WHEN the pieces could bring the database over 450 MB
- THEN no piece is written, the status says why, and HQ warned at 60% and at 80% of that room

#### Scenario: a piece fails
- WHEN one piece cannot be fetched, or its size is not right, or a new copy began in between
- THEN it is tried again, at most 3 times in one night; after that no meta names the half copy, and the old way runs only when nothing was stored yet

#### Scenario: more than 16 pieces
- WHEN the copy is bigger than 16 pieces (or the smaller number of the big test)
- THEN the night fails with "copy too big", and HQ warned at 60% and at 80%

#### Scenario: no PIN and no sign-in code in the pieces
- WHEN the copy is made in pieces
- THEN the desk PINs and the sign-in codes are in no piece, the copy names both tables as left out, and the drill looks for the test values

#### Scenario: nobody else can read the pieces
- WHEN a member, an owner or a visitor asks for a piece
- THEN the server refuses, and at 03:40 India time at the latest the side table is empty

#### Scenario: still works: the old way
- WHEN hq_backup_snapshot() is called
- THEN it answers the whole copy as before, cut at 8 seconds

#### Scenario: still works: the restore
- WHEN CI wipes the test database and restores the joined pieces with restore.mjs, with psql or from one `do` block
- THEN every table and sign-in account is identical, a restore over live rows is refused, and a wrong count keeps nothing

#### Scenario: a big copy can come back on the small server
- WHEN a copy of 105 MB is restored
- THEN the database needs less than 128 MB of memory for it, and every row is back

#### Scenario: still works: the clean-up after the copy
- WHEN the 03:00 run fires
- THEN the clean-ups run after the copy, and the keep-for rules only after a good one

#### Scenario: still works: the backup's status page
- WHEN anyone opens /backup/status
- THEN it shows only setUp, lastRunOk, lastGoodAt and fresh

#### Scenario: still works: one copy a day
- WHEN the bucket refuses to write a stored key a second time
- THEN the night still ends with one whole copy and one meta that names it

#### Scenario: still works: the other timers
- WHEN 0188 is applied
- THEN every other timer of the database is there once, as before

## MODIFIED Requirements

### Requirement: One full copy every night (today)
At 03:00 India time the HQ Worker SHALL copy the web database, then let the database make the gym copy in pieces (`hq_backup_make`) and store them byte for byte in parts in R2 in the second Cloudflare account (KV while R2 is off), write the meta last, and write the night's result to the KV key "status". When the pieces cannot be made and nothing is stored yet, it SHALL call hq_backup_snapshot() once, as before. Every table and the sign-in accounts SHALL come from one moment of the database. Copies SHALL be kept 7 days at most.

### Requirement: The watch compares the read time with the real limit
HQ's backup watch SHALL compare the make call's time with 55 s and the number of pieces with the most pieces allowed, and for a copy made the old way the read time with 8 s (BACKUP_STMT_LIMIT_MS when set), and give its 60% and 80% lines against that.
