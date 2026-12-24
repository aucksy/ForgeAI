## ADDED Requirements

### Requirement: Owner-login reads are kept in a record (today)
The server SHALL hand every owner-login read or change of gym data found in Supabase's log to the record, starting where the last good pull stopped, and SHALL report a record that fails for an hour.

#### Scenario: still works: a pulled read reaches the record
- **WHEN** a pull runs and the log holds an owner-login read of a gym table
- **THEN** the record receives one item for that statement and its cursor moves forward

#### Scenario: still works: catch-up and gap
- **WHEN** an answer is full (1,000 lines) or the cursor is older than the log
- **THEN** the next pull goes on from the last line, and a lost stretch is written as a gap

#### Scenario: still works: a failing record is still reported
- **WHEN** pulls are refused or the log cannot be reached for an hour
- **THEN** HQ shows it and the watch emails the owner, as today

#### Scenario: still works: the every-minute run notes a failed pull
- **WHEN** a due pull fails inside the every-minute run
- **THEN** the failure is noted once and the other jobs of that run go on

### Requirement: The log is read at most once every 30 minutes while all is well
The server SHALL NOT query Supabase's log while the record is less than 30 minutes behind, and SHALL retry every 10 minutes after a pull that failed.

#### Scenario: A fresh record is left alone
- **WHEN** the cursor is 23 minutes old at a due minute
- **THEN** no log query is made, no item is added, the record is told it was checked (which checks the switch), and the health stays good

#### Scenario: A record 30 minutes behind is read
- **WHEN** the cursor is 30 minutes old or more, or there is no cursor
- **THEN** the log is queried once from the cursor

#### Scenario: A failed pull is retried in 10 minutes
- **WHEN** a pull failed, so the cursor did not move
- **THEN** the next due minute queries the log again

#### Scenario: A full answer catches up
- **WHEN** the last pull stopped at its 1,000th line
- **THEN** the next due minute queries the log again

User states (new, returning, signed out, verified, paused, offline, second phone and the rest) do not apply: no person acts and no screen changes.
