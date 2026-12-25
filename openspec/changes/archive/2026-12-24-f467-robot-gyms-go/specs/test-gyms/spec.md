# test-gyms (delta: f467-robot-gyms-go)

## Purpose

Gyms that our own test robots make on the live server never reach the owner's lists, never pile up, and are never confused
with a real gym.

User states: members, owners and staff are not involved (no app, panel or website behaviour changes), so signed in or out,
paused, offline and second-phone states do not apply. The states that matter are the gym's: age, owner, payment, people.

## ADDED Requirements

### Requirement: What counts as a robot gym (today)

A gym SHALL count as a robot gym only when every rule in the scenario "the full rule list" holds. A gym that breaks one rule
SHALL count as a real gym.

#### Scenario: the full rule list
- **WHEN** a gym has one of the 12 exact robot names and a join code other than those of the real gym and of our test gym (3A9DE2)
- **AND** it has no plan, no end date and no payment, checkout or ledger row; it is not a demo or owner test gym; it is in no group;
  it was made on or after 3 Dec 2026
- **AND** it has a staff row or a test owner key, and every staff phone, also a waiting one, is one of the 6 robot numbers
- **AND** every other phone in it (app members, desk register, enquiries, waiting numbers, join tickets, self joins, number links,
  web page asks) is empty or starts 987650 or 900000
- **AND** no app account is tied to it and nothing in it was touched later than a day after it was made
- **THEN** it counts as a robot gym

#### Scenario: still works: a plain call of the robot-gym tool keeps its 1 hour age and every neighbour gym
- **WHEN** hq_remove_robot_gyms is called without an age, next to 21 gyms that each break one rule
- **THEN** it counts by default, deletes only when asked, takes only robot gyms over 1 hour old, and all 21 stay

#### Scenario: negative: a robot-named gym with one real thing in it stays
- **WHEN** a gym with a robot name has a lifetime plan (no end date), or a real phone in the desk's member list, an enquiry, a
  waiting number, a join ticket, a self join, a number link or a web page ask, or has no staff row and no test owner key
- **THEN** it is not a robot gym: it is never deleted and HQ shows it

#### Scenario: negative: a real gym called QA Fitness
- **WHEN** a gym is called "QA Fitness", or has a robot name but a real owner's phone
- **THEN** it is never deleted and HQ shows it as a real gym

### Requirement: Marked test gyms go at night (today)

The nightly clean-up SHALL delete gyms carrying the test mark that are over a day old, at most 100 a night, never the real gym and
never one with a payment to MettleUp.

#### Scenario: still works: the nightly clean-up deletes only marked gyms
- **WHEN** hq_purge_qa_gyms runs with marked and unmarked gyms three days old
- **THEN** only the marked, unpaid ones go

### Requirement: Robot gyms delete themselves once 7 hours old

The database SHALL run hq_remove_robot_gyms(300, false, 7 hours) at 03:20, 09:20, 15:20 and 21:20 UTC. A run SHALL be all or
nothing and SHALL write one audit row, with the join code of every deleted gym, only when it deleted something.

#### Scenario: the owner's case: an old robot gym goes
- **WHEN** the job's own command runs with a robot gym made 7 hours and 1 minute ago
- **THEN** that gym and its rows are gone, and one audit row holds its join code and the reason "Deleted 1 fake gym made by our
  test robots"

#### Scenario: negative: a robot gym a test may still be using stays
- **WHEN** the job's own command runs with a robot gym made 6 hours and 59 minutes ago
- **THEN** that gym stays

#### Scenario: nothing to delete
- **WHEN** the job runs and no robot gym is old enough
- **THEN** it answers deleted 0 and writes no audit row

#### Scenario: negative: an age under 1 hour is refused
- **WHEN** the tool is called with an age of 59 minutes or no age (null)
- **THEN** it stops with AGE and deletes nothing

#### Scenario: only the server may call it
- **WHEN** anon or authenticated calls the tool or the rule list
- **THEN** both are refused; service_role may call the tool; each function exists in one version only

#### Scenario: still works: the two older timed jobs keep their times
- **WHEN** the new job is added, also when the file is run twice
- **THEN** mettleup-copy-trash-purge and mettleup-fee-due-alerts are unchanged and there is one mettleup-robot-gyms job

#### Scenario: live: the clean-up runs by itself
- **WHEN** the first two timed runs after the live change have run
- **THEN** cron.job_run_details shows both succeeded, no gym named "QA ..." over 14 hours old is left whatever the rules say (each
  one found is explained), and 3A9DE2 and the real gym are still there (a dated live read)

#### Scenario: still works: the nightly copy after a clean-up is good
- **WHEN** the first 21:30 UTC copy after the live change has run
- **THEN** https://hq.mettleup.fit/backup/status shows lastRunOk true (a dated live read)

### Requirement: HQ hides robot gyms at once

hq_gyms SHALL answer isTest true for a gym that carries the test mark, or that counts as a robot gym and is under 14 hours old.
The rule list SHALL be read once per call.

#### Scenario: the owner's case: robot gyms leave the list and the count
- **WHEN** HQ loads while a robot gym made a minute ago exists
- **THEN** its row has isTest true, so the list and "new gyms to check" leave it out, and "Show test and demo gyms" shows it

#### Scenario: a stopped clean-up shows itself
- **WHEN** a robot gym is 14 hours and 1 minute old and still there
- **THEN** its row has isTest false, so HQ's list and "new gyms to check" show it

#### Scenario: a gym that turns real shows again
- **WHEN** a gym with a robot name has a payment to MettleUp or a real owner's phone
- **THEN** its row has isTest false

#### Scenario: still works: HQ's list and counts for real, demo and marked gyms
- **WHEN** HQ loads with a real gym, a demo gym and a marked gym
- **THEN** the real one shows, the other two are hidden, and every other field of each row is as before

#### Scenario: live: HQ shows no robot gym
- **WHEN** the live gym list is read after the change
- **THEN** no row with isTest false has a name starting "QA " (a dated live read of counts)

### Requirement: A test cannot make a gym the server does not know

The quick code check SHALL fail when a test script or workflow makes a gym under a name or owner number that
the newest robot-gym rules do not hold.

#### Scenario: a new gym name in a workflow is caught
- **WHEN** a workflow makes a gym called "QA Brand New Gym"
- **THEN** the check fails and names the file, the line and the name

#### Scenario: a new owner or trainer number is caught
- **WHEN** a gym maker, OWNER_PHONE or TRAINERS holds 9876599999
- **THEN** the check fails and names the file, the line and the number

#### Scenario: negative: a test run refuses an unknown gym name
- **WHEN** new-gym or make is called with "QA Second Branch"
- **THEN** it says the name is not a robot gym name, returns 1 and never calls the server

#### Scenario: still works: the store pictures show Iron Temple Fitness and that gym is cleaned up later
- **WHEN** run-store-shots.sh has taken the picture of its "Iron Temple Fitness" gym
- **THEN** it gives the gym the name "QA Test Gym" with its own key, so the clean-up takes it

#### Scenario: every known maker is looked at
- **WHEN** the check runs on the repo
- **THEN** it finds the 8 iPhone makers and those in qa_gyms.py, xj_server.py, run-device-qa.sh and run-store-shots.sh

#### Scenario: negative: nothing goes by a name alone
- **WHEN** the check reads HQ's logic.js, hq_purge_qa_gyms and qa_gyms.py
- **THEN** none of them holds a gym-name pattern

#### Scenario: still works: the quick step runs on every push and names what it reads
- **WHEN** scripts/ci/test_step_reads.py checks ci.yml
- **THEN** the renamed step lists every path it opens

#### Scenario: still works: test runs make and list their gyms as before
- **WHEN** the CI journeys of the landing run make their gyms
- **THEN** each gym is made and written to the run's list, with words that say when it goes
