# Proposal: keep the system map current without anyone remembering

## Why

Every plan now starts from the system map: it says which features and user journeys each code file serves, so a
plan can find every connected journey before a build. The map was built once, by the November audit (last rebuilt
21 Nov 2026). Code written since then is missing. For example, the December sign-up files are not in it, so a plan
that changes them sees no connected journeys from the map and depends on a code search alone. Today the map knows
about 1,300 of about 1,770 app code files (73%). Nobody rebuilds it, because rebuilding needs someone to remember.

## What Changes

- A new robot job in GitHub Actions, "System map", runs every Monday at 04:00 India time, whenever someone starts it
  by hand, and right after anyone changes the map's features or journeys on main (so a plan's own map edit never
  leaves the map out of step). It rebuilds the parts of the map that a script can make from the code:
  - the connection index (which journeys touch which data and which shared code), made from the map's own features
    and journeys by the existing audit script;
  - a new gap list: every app code file the map does not know, and for each one the features a script can link it
    to. First come the map's own notes (a feature that lists the file only as a source). Then code is linked through
    the files that use it: imports, links, screen paths and calls to server functions. A database change is linked
    through a function or a rare table it shares with an older database change the map already knows. A file with no
    link is marked "needs a person", with the reason. Map rows that point at a file that no longer exists are listed
    too.
- When anything changed, the job pushes the new files to the branch land/system-map and starts the build check
  there. The landing robot puts it on main once the build check passes, like any other change. It opens no pull
  request. When nothing changed, it pushes nothing and says so.
- The gap list is written twice: a page for people (GAPS.md) and a file for tools (gaps.json). Neither has a date in
  it, so a week with no code change makes no new commit.
- The gap list's own tests run in the build check on every push.
- The job never writes the parts that need judgement: feature names, which files a feature uses, and journeys.
- Each plan sees the gap: the impact scan that every plan runs reads gaps.json. For a changed file the map does not
  know, it prints the features the script linked, or "needs a person", and its header says how much of the code the
  map knows. (This edits a tool outside the repo, so it waits for the owner's yes; see the Gate.)

## Mentor view

Right problem, and a script cannot solve all of it. A script can tell which files the map is missing and guess the
features from the files that use them, which covers about two thirds of the gap. It cannot name a new feature or
write a journey; those still need a person, and the gap list makes that work visible instead of silent. What not to
build: an AI job that writes features and journeys on its own every week. It would cost money every run, its rows
would be unchecked guesses mixed into a map that plans trust, and nobody would review them. A daily run is not needed
either: code changes land in batches, the impact scan already searches the live code, and the job can be started by
hand before a big plan. My recommendation: build the weekly job and the gap list now, and let each plan add the
files it touches to the map (the quality playbook already asks for that), so the "needs a person" list shrinks with
normal work.

## Agreed-behaviour lock

- No decision from the owner was typed in this chat. The task came from the main session on 16 Dec 2026: the owner
  wants every connected journey found before a build, and the map must stay current without anyone remembering to
  rebuild it.
- Decisions taken by the main session's brief (16 Dec 2026), each a requirement in the specs: weekly and on demand;
  opens no pull request and pushes to a land/ branch so the robot lands it; a check lists every app code file the map
  does not know, so each plan sees the gap; nothing runs on the owner's laptop and Node runs only in CI; no owner
  design is needed because no screen changes.

## Roles and surfaces

- Members, gym owners, staff, trainers and HQ: nothing changes for them. No app, panel, HQ, website, message or
  database change.
- Who it serves: the planning sessions (the impact scan, the critic review and the plans read the map) and the owner,
  who reads plan quality.
- Surfaces touched: GitHub Actions (a new job and one new step in the build check), the landing robot (it lands the
  job's branch, unchanged), the map files in the repo, and the impact scan tool on the owner's laptop.

## Out of scope

- Writing features, entry files or journeys by script or by AI.
- Rebuilding the audit's other script lists (test index, catch list, promise list, coverage report). They serve the
  audit, not plans, and would change every week.
- Links for Kotlin watch and Android files (no import path to follow); they are listed as "needs a person".
- Changing the OpenSpec rules or the project rules.

## Removals

Nothing users see goes away or gets hidden.

## Capabilities

### New Capabilities
- `system-map-upkeep`: the weekly and on-demand rebuild of the script-made parts of the system map, the gap list of
  code the map does not know, and how plans see that gap.

### Modified Capabilities
- none

## Impact

- New: the System map job in GitHub Actions; the gap list tool and its tests in scripts/ci; gaps.json and GAPS.md in
  docs/system-map (made by the job, never by hand).
- Changed: the build check gains one step of seconds (the gap list's tests); impact.json is rebuilt by the job; one
  line in the map's runbook; the impact scan tool reads gaps.json (after the owner's yes).
- Unchanged: the landing robot, the audit scripts, features.json and journeys/, every app.

## Gate

- Lane: Standard
- Source: new work
- Chat: 09ae953c-44ad-4112-99ca-15206f734e88
- Critic review: goldfish-critic, 16 Dec 2026, 3 A and 14 B findings, all fixed in the plan (review.md); 1 C is a
  follow-up
- No new design: no screen changes; a weekly robot job, a script and a planning tool only
