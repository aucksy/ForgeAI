# store-truth (delta: store-truth-api)

## Purpose

The store read says what Google Play gives members, says where that answer came from, keeps "members have it"
proven, and goes red only when Play's own release list cannot be read.

User states (new, returning, signed out, verified, paused, offline, second phone and the rest) do not apply: this is
a scheduled cloud check; no member, owner, staff or HQ screen changes.

## ADDED Requirements

### Requirement: What every member gets, from the page and the API (today)

When the public Play page shows one version, phone_live SHALL be the lower of that version and the newest production
release Play's API calls completed, with phone_live_source "public page and API". A staged rollout or a release
waiting for Publish SHALL never count. R-667, 29 Nov 2026.

#### Scenario: still works: a release waiting for Publish is not live
- **WHEN** the page shows 0.80.0 and the API's production holds 0.81.0 completed
- **THEN** phone_live is 0.80.0, phone_production_waiting is 0.81.0 and phone_live_source is "public page and API"

#### Scenario: still works: a staged rollout is not live
- **WHEN** the page shows 0.81.0 and production holds 0.80.0 completed and 0.81.0 at 20 %
- **THEN** phone_live is 0.80.0

### Requirement: A page with no version makes an "api only" read

When the public page shows no single version or could not be fetched, the read SHALL be "api only": phone_live SHALL
be the last committed read's phone_live (never above Play's production), phone_live_proven_at the time of the page
read that proved it, phone_production_completed Play's newest completed production release, and public_page.reason
WHY_PAGE or WHY_PAGE_FETCH. No page text SHALL be stored or printed.

#### Scenario: the real page of 17 Dec 2026
- **WHEN** the page's version slot is `"141":[[null,[]],...]`
- **THEN** page_version gives no version

#### Scenario: the page shows no version after a page read of 0.81.0
- **WHEN** the last read proved 0.81.0 on 10 Dec and Play's production holds 0.85.0 completed
- **THEN** phone_live is 0.81.0, phone_live_proven_at is 2026-12-10T03:17:00Z, phone_production_completed is 0.85.0,
  phone_production_waiting is 0.85.0 and phone_live_source is "api only"

#### Scenario: no earlier page read
- **WHEN** no committed read has a phone_live
- **THEN** phone_live stays empty, the read counts as unknown for the tracker, and phone_production_completed is set

#### Scenario: a carried version never goes above Play's production
- **WHEN** the last read proved 0.81.0 and Play's production holds 0.80.0 completed
- **THEN** phone_live is 0.80.0

#### Scenario: the page could not be fetched
- **WHEN** fetching the page fails 3 times and the API is read
- **THEN** the read is api only, public_page.reason is WHY_PAGE_FETCH, and phone_live stays the proven version

#### Scenario: api only counts only completed releases
- **WHEN** production holds 0.84.0 completed and 0.85.0 in progress at 20 %
- **THEN** phone_production_completed is 0.84.0, phone_production_waiting is 0.85.0 and phone_production_rollout is 0.2

### Requirement: The read is red only when Play's list cannot be read

store_truth.py --read SHALL exit 1 and write nothing only when the API's track list cannot be read or holds no
completed production release. An api-only read SHALL exit 0, print one line starting
"::warning title=Store read: api only::", and write the file under the usual commit rule. The run summary SHALL never
say "what every member gets" for an api-only read.

#### Scenario: no version on the page, API read
- **WHEN** store-truth.yml reads a page with no version and a readable API
- **THEN** the run is green with the warning, and docs/release/store-truth.json holds phone_live_source "api only"

#### Scenario: the API cannot be read
- **WHEN** the API read raises an error
- **THEN** the run is red with "Play's track list could not be read", and nothing is written

#### Scenario: the API holds no completed production release
- **WHEN** the track list has no completed production release for the phone
- **THEN** the run is red with WHY_NO_PROD, and nothing is written

#### Scenario: still works: a page with a version
- **WHEN** the page shows 0.80.0 and production holds 0.81.0 completed
- **THEN** the run is green with no warning and phone_live is 0.80.0 ("public page and API")

#### Scenario: page reads hours apart do not commit again
- **WHEN** two page reads 6 hours apart find the same versions
- **THEN** should_commit is false (phone_live_proven_at alone is not a change)

#### Scenario: the commit says api only
- **WHEN** store-truth.yml commits an api-only read
- **THEN** the commit subject is "R-667: store read: Play production holds phone <version> (api only; proven on
  members: <version>)"

### Requirement: Phone rows above the proven version move to Live by hand

apply_live_truth SHALL move phone rows to Live only up to phone_live. On an api-only read, a phone "Next release" row
whose tag is above phone_live and at or below phone_production_completed SHALL stay, listed in held with "move it by
hand with Details starting 'Published in vX (Play Console Publishing overview, D Mon YYYY).'". A row above Play's
production SHALL be held with "Play's production holds <version>". An automatic Live row above phone_live SHALL still
move back.

#### Scenario: rows at or below the proven version still flip
- **WHEN** the read is api only with phone_live 0.81.0 and row F1 is in v0.81.0
- **THEN** F1 becomes Live with "Released in v0.81.0."

#### Scenario: a newer phone row waits for a hand move
- **WHEN** the read is api only with phone_live 0.80.0, Play's production 0.85.0, and row F1 is in v0.81.0
- **THEN** F1 stays Next release and the held line gives the exact hand-move words

#### Scenario: a wrong Live row still moves back
- **WHEN** the read is api only with phone_live 0.80.0 and row F2 says "Released in v0.81.0."
- **THEN** F2 goes back to Next release and the back line says "api only"

#### Scenario: still works: a page read flips a row to Live
- **WHEN** the page and API agree on 0.81.0 and row F1 is in v0.81.0
- **THEN** F1 becomes Live with "Released in v0.81.0."

#### Scenario: still works: watch and admin rows are held
- **WHEN** any fresh read runs
- **THEN** watch and admin panel rows stay Next release with their hand-move lines, as before

#### Scenario: still works: old copies of the store script
- **WHEN** a checkout made before this change runs the tracker build against an api-only file
- **THEN** it moves rows only up to phone_live, a version a page read proved, so it never calls an unpublished release
  Live

### Requirement: Live claims are checked on every read

check_claims SHALL report a Live row whose "Released in vX" is above phone_live (on an api-only read the line SHALL
give the hand-move words) and a Live row whose "Published in vX" is above Play's production.

#### Scenario: a hand move above Play's production
- **WHEN** the read is api only with production 0.85.0, F8 says "Published in v0.86.0 ..." and F9 "Published in
  v0.85.0 ..."
- **THEN** check_claims gives one problem, naming F8 and 0.85.0

#### Scenario: a Released claim above the proven version
- **WHEN** the read is api only with phone_live 0.80.0 and F2 says Live, "Released in v0.81.0"
- **THEN** check_claims gives one problem naming F2, "api only" and "Published in v0.81.0"

#### Scenario: still works: the real tracker against the real read
- **WHEN** ci.yml runs `store_truth.py --check-claims` after the first api-only read is on main
- **THEN** it passes (the highest Live claim is 0.81.0, the proven version)

#### Scenario: still works: the audit fix list reads the phone version
- **WHEN** scripts/audit/fix_queue.py reads docs/release/store-truth.json
- **THEN** it reads phone_live as before: the last version proven on members
