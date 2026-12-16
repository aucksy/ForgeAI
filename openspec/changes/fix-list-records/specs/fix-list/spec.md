# fix-list (delta: fix-list-records)

## Purpose

The fix list of flaky tests reads every finished phone run's results, names each test by its flow file, and never
reads "could not read" as "nothing was flaky".

## ADDED Requirements

### Requirement: Downloads keep the GitHub key on GitHub

qa_label.py SHALL send the GitHub key only to the host the request was made for. When GitHub redirects a download to
another host (its file store), the redirected request SHALL carry no Authorization header.

#### Scenario: an artifact download is redirected to the file store
- **WHEN** qa_label downloads a run's qa-labels artifact and GitHub redirects to blob.core.windows.net
- **THEN** the redirected request has no Authorization header and the labels are read

#### Scenario: a redirect on GitHub itself (still works)
- **WHEN** a request is redirected to another api.github.com address
- **THEN** the key is still sent

### Requirement: A strict read never returns nothing

labels_of_run SHALL return None only when a run has no qa-labels artifact or it expired. A cut download SHALL count as
a read error. With strict=True a read error SHALL be tried 3 times and then raise an error naming the run. A run with
more than one qa-labels artifact SHALL be read from the newest. fix_me.py SHALL read labels strictly, and the fix-me
job SHALL end red when a read failed, after it saved what it could read.

#### Scenario: the labels of the run cannot be read
- **WHEN** fix-me.yml records a run whose qa-labels download fails 3 times
- **THEN** the job ends red with "::error::could not read the qa-labels of run N", and docs/qa/fix-me.json is not
  changed

#### Scenario: an older red run on the same commit cannot be read
- **WHEN** fix-me.yml records a green run and the labels of an older red run on its commit cannot be read
- **THEN** the green run's own results are saved and pushed, and the job ends red with "::error::could not read the
  qa-labels of older red run N"

#### Scenario: a cut download
- **WHEN** a qa-labels download ends early (IncompleteRead)
- **THEN** it is a read error: the 7-day summary skips that run, and a strict read tries again and then names it

#### Scenario: a run with no labels (still works)
- **WHEN** fix-me.yml records a run that was cancelled before its report job
- **THEN** it prints "run N has no qa-labels" and the job stays green

### Requirement: Each test is named by its own flow file

fix_me.py SHALL name a flaky or red test by the flow file its text names: a "<name>.yaml" in the text, else the
runner's "<name>: ..." form, else the qa-labels row's flow field, when apps/mobile/qa/<name>.yaml exists. An
information-only check (where "info-...") SHALL never be a red flow, a flake or a protected red. A job-level row SHALL
name no flow. The runner SHALL write a flaky part's "first" only from the WHY lines of that part's own first try.

#### Scenario: a second-try pass from the runner
- **WHEN** a run's labels hold flaky part u1023 with "uat-rel-r1023-c-offline: UNKNOWN: ..."
- **THEN** the fix list keeps uat-rel-r1023-c-offline.yaml under protected_reds (area login)

#### Scenario: an information-only check is red
- **WHEN** a run's labels hold a row with where "info-w3l1f" (flow real-workout-w3-line)
- **THEN** that row is no red flow, no flake and no protected red

#### Scenario: a part fails on a shell check and passes on its second try
- **WHEN** part X writes no WHY line on its first try and an earlier part wrote one
- **THEN** the flaky row of X has an empty "first", so the list keeps "part X" (protected), never the earlier flow

### Requirement: A red run's flows are known only when every red row names one

fix_me.red_rows_flows SHALL return None when a red row (not the cloud machine, not information-only) names no flow
file. A red nightly with such a row, or with no readable labels, SHALL give no green night to any listed flow.

#### Scenario: a red run with a crash row (still works)
- **WHEN** a red run's labels hold a named flow and a crash row with no flow
- **THEN** run_red_flows returns None and the release check blocks naming the run, as before this change

#### Scenario: a red nightly with an unnamed red row
- **WHEN** fix-me.yml records a red nightly whose red row names no flow, and a listed flow's part ran that night
- **THEN** that flow's green nights do not change, and the job says "red rows that name no flow (no green nights from
  this run)"

### Requirement: One red counts once, and never the cloud machine

A protected red-then-green SHALL be kept once per red run, however many green runs on its commit read that red run.
The red rows of an earlier attempt SHALL leave out every job qa_label labels CLOUD MACHINE.

#### Scenario: two green runs read the same red run
- **WHEN** green runs 21 and 22 on a commit both read red run 20, red on protected flow F
- **THEN** protected_reds holds one row for F, and the release is not blocked by it

#### Scenario: a re-run after a cloud fault
- **WHEN** attempt 1 of a run had a job labelled CLOUD MACHINE and attempt 2 is green
- **THEN** the flows of that job are not counted as flaky

### Requirement: The fix-me job records every run and says what it read

For every run, fix_me.py record SHALL print "labels of run N: x red row(s), y second-try pass(es)", or that the run
has no qa-labels. fix-me.yml SHALL have no concurrency group, so no waiting record is cancelled; a push that lost a
race SHALL read main again and record again. ci.yml SHALL run test_qa_label.py on every push.

#### Scenario: a real run with a second-try pass
- **WHEN** fix_me.py record reads run 49051917125
- **THEN** it prints "labels of run 49051917125: 4 red row(s), 1 second-try pass(es)" and keeps
  uat-rel-r439-b-same-set.yaml

#### Scenario: three phone runs finish within a minute
- **WHEN** three qa-device runs end close together
- **THEN** three fix-me jobs run, and docs/qa/fix-me.json on main holds what each of the three runs showed

### Requirement: The missed runs are back-filled once

`fix_me.py backfill --since 2026-12-13` SHALL record every finished (green or red) qa-device run since that day, oldest
first, and SHALL name each run it could not read. Recording a run twice SHALL change nothing.

#### Scenario: the back-fill after landing
- **WHEN** the back-fill runs once on main after this change lands
- **THEN** docs/qa/fix-me.json holds the flaky and protected rows of 13 to 17 Dec, and the 3 nights it held before
  are not counted again
