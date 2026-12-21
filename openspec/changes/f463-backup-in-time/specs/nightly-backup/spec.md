# nightly-backup (delta: f463-backup-in-time)

## Purpose

Every night one full, consistent copy of all gym data is kept for 7 days, outside the main account, and a failed
night says so and why.

## ADDED Requirements

### Requirement: One full copy every night (today)

At 03:00 India time the HQ Worker SHALL call hq_backup_snapshot() once with the HQ key, store the answer byte for byte
in parts in R2 in the second Cloudflare account (KV while R2 is off), write the meta last, copy the web database the
same night, and write the night's result to the KV key "status". Every table and the sign-in accounts SHALL come from
one moment of the database (0135). Copies SHALL be kept 7 days at most.

#### Scenario: still works: copy, wipe, restore round trip
- **WHEN** CI copies the test database with hq_backup_snapshot(), wipes it and restores the copy
- **THEN** every table has the same rows as before (scripts/backup/ci_drill.sh ends with RESTORE OK)

#### Scenario: still works: one call, one audit row, service_role only
- **WHEN** the backup call runs
- **THEN** it writes one hq_audit row (actor nightly-backup) and neither anon nor authenticated can call it or its build

#### Scenario: still works: /backup/status shows only fresh or not
- **WHEN** anyone opens /backup/status
- **THEN** it shows only setUp, lastRunOk, lastGoodAt and fresh, never an error text, size or gym data

#### Scenario: still works: the clean-up runs after the backup, keep-for rules only after a good one
- **WHEN** the 03:00 Cron Trigger fires
- **THEN** the backup runs first, then the clean-ups; the keep-for rules are skipped only on a night whose backup failed

### Requirement: The backup call and the keep-for clean-up have their own 55-second time limit

hq_backup_snapshot() and hq_keep_rules_run() SHALL carry statement_timeout 55s as their own function setting, so the
Data API applies 55 s to those calls in place of the HQ key's 8 s. The build inside the backup call carries none.
Every other HQ call keeps 8 s.

#### Scenario: the owner's case: a copy that takes longer than 8 seconds
- **WHEN** the backup call takes longer than the HQ key's limit (CI: 3 s against a 2 s role limit; live: the 18 Dec copy took 10.5 s against 8 s)
- **THEN** the Data API lets it finish and answers the whole copy (HTTP 200, ends in "}")

#### Scenario: negative: a call without its own limit is still stopped
- **WHEN** a function without its own statement_timeout runs past the role's limit through the Data API
- **THEN** it is stopped with HTTP 500, code 57014 (the live failure, reproduced in CI)

#### Scenario: negative: no limit on the build itself
- **WHEN** 0169 is applied
- **THEN** _hq_backup_build() has no statement_timeout setting (a nested setting is never applied)

### Requirement: The copy is built in one pass

_hq_backup_build() SHALL join the tables into the copy once, not rewrite the copy for each table, and the copy SHALL be
the same, value for value, as 0135's build (format mettleup-backup-2, counts, b64, authUsers, authIdentities, tables).

#### Scenario: same copy as before
- **WHEN** the new build and 0135's build run on the same database in the same transaction
- **THEN** both answers are equal as values and as text (takenAt is the same moment)

#### Scenario: negative: no copy-so-far rewrite in the loop
- **WHEN** the build's body is read
- **THEN** no variable is set to itself `|| jsonb_build_object(...)`, and it uses jsonb_object_agg

#### Scenario: faster at size
- **WHEN** a 5 MB table sorts first and both builds are timed in CI
- **THEN** the new build takes at most a third of 0135's time

### Requirement: A failed night says why

When the database refuses the backup call, the HQ log line and the KV status error SHALL carry the database's own code
and message ("gym server answered 500 (57014: canceling statement due to statement timeout)"), at most 160 characters,
and never the answer's details or hint.

#### Scenario: the owner's case: a time-out
- **WHEN** the Data API answers 500 with code 57014
- **THEN** the log and the status say "gym server answered 500 (57014: canceling statement due to statement timeout)"

#### Scenario: negative: row values never kept
- **WHEN** the refusal's details hold a member's name and number, even when the details are long or the answer is cut off
- **THEN** neither the log nor the status contains them

### Requirement: The watch compares the read time with the real limit

HQ's backup watch SHALL compare the night's read time with 55 s (BACKUP_STMT_LIMIT_MS when set) and give its 60% and
80% lines against that. The HQ update that brings this SHALL go live only after 0169 is live.

#### Scenario: the 18 Dec copy is inside the new limit
- **WHEN** the read time is 10.5 s
- **THEN** no time line shows (19%)

#### Scenario: a copy nearing the limit
- **WHEN** the read time is 48 s
- **THEN** HQ shows the 80% time line

### Requirement: The keep-for clean-up runs again after a good backup

After a good backup the HQ night SHALL run hq_keep_rules_run() as before, now inside its own 55 s limit.

#### Scenario: still works: keep-for clean-up after the first good night
- **WHEN** the first night after 0169 has a good backup
- **THEN** the HQ log shows "[hq-cron] keep-for clean-up done" (or names a failed rule), not a time-out

### Requirement: The fix is proven on the live database and by a real restore

After 0169 is live, the next nightly run SHALL show lastRunOk true on /backup/status (a dated live read), and one real
restore drill SHALL restore that copy into staging with every table count matching (docs/BACKUP-RESTORE.md drill table).

#### Scenario: live: the next night is good
- **WHEN** the first 03:00 IST run after 0169 is live has run
- **THEN** https://hq.mettleup.fit/backup/status shows lastRunOk true and a lastGoodAt from that run

#### Scenario: live: a real restore brings every table back
- **WHEN** Claude restores that night's copy into the staging project
- **THEN** the restore ends "RESTORE OK" with the copy's table and row counts, and staging is wiped after
