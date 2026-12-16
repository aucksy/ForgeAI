# Proposal: keep the system map current without anyone remembering

## Owner summary

**What was asked** (main session's brief, 16 Dec 2026): "Make the MettleUp system map stay current without anyone
remembering to rebuild it", because the owner wants every connected journey found before a build.
Added by the same session on 16 Dec 2026 (about 16:40 UTC): "Yes: the impact_scan.py change is covered. Apply it."
and "the owner wants the map update ENFORCED, not just written": an archive is refused while a file the change names
in tasks.md is still in the gap list.

**Mentor view:** right problem. A script can list the code the map is missing and guess its features; it cannot name
features or write journeys. So the robot keeps the script parts fresh and makes the rest visible for a person.

**What changes for each role:** members, gym owners, staff, trainers and HQ: nothing. Planning sessions: a fresh
connection index every week and a gap list (docs/system-map/GAPS.md). The owner: a "System map" job on GitHub that
also runs by hand.

| Role or user state | What they see | What they can do |
|---|---|---|
| Members, gym owners, staff, trainers, HQ (every user state) | Nothing changes in any app, panel, page or message | Nothing new |
| Planning session (Claude making an OpenSpec plan) | GAPS.md: every app code file the map does not know, with its script links or why it needs a person; the impact scan shows the map's coverage and, for each changed file the map does not know, its likely features or why it needs a person | Confirm the links and add the files to the map; an archive waits until the map knows every file tasks.md names |
| Owner | GAPS.md on GitHub (counts per app area); the System map run in the Actions tab | Start the job by hand (Run workflow, dry or not) |

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The Monday run finds a change | Planning sessions | The new map files on main | The commit on main; no message | About 40-60 minutes (build check, then the robot) |
| Someone starts the job by hand | Whoever started it | Counts and the files that need a person in the run summary | The Actions page | About 120 seconds |
| A plan edits the map rows on main | Planning sessions | The rebuilt map files on main | The commit on main; no message | About 40-60 minutes |
| The map branch's build check is red | The owner, at his next robot summary | The robot keeps the branch and says why | Robot summary | At its next sweep, at most 1,800 seconds |
| A plan tries to archive while tasks.md names a file the gap list still lists | The planning session | The guard's refusal: "add these files to the system map first:" and the first 3 files | The refused archive command in the chat | At once (under 1 second) |

**Design:** none needed. No screen and no word users read changes.

**Questions (each with my recommended answer):**
1. Answered by the asking session (16 Dec 2026): "Yes: the impact_scan.py change is covered. Apply it." Done. The
   OpenSpec rules line naming GAPS.md was not asked for, and the guard now enforces the map instead, so it is left
   out.
2. Should map-only branches get a light build check instead of the full one (about 40 minutes of free machine time
   each week)? My pick: not now; it costs no money and runs once a week.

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
- Each plan can see the gap: GAPS.md and gaps.json sit in docs/system-map, the folder every plan reads before
  planning. The impact scan (D:/Brain/tools/openspec/impact_scan.py) prints the map's coverage and, for each changed
  file the map does not know, its likely features and links, or why it needs a person. Its header gives two dates:
  when the map rows last changed and when the gap list was rebuilt. Without a gap list it scans as before.
- The map update is enforced: the OpenSpec guard (~/.claude/hooks/openspec_guard.py) refuses `openspec archive` (and
  a hand move into changes/archive) while a file the change names in tasks.md is still in gaps.json and no
  features.json entry names it yet. It says "add these files to the system map first:" with the first 3. No gap list:
  no check. design.md is not read, because it also names examples and neighbours the change never touches.
- This change adds its own job to the map (a feature row for the System map job, with its journeys), so it passes
  its own check.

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
- Decisions the same session added on 16 Dec 2026 (about 16:40 UTC): the impact scan shows the gap ("Yes: the
  impact_scan.py change is covered. Apply it."; test it on a file the map knows and one it does not); the archive is
  refused while a file named in the change's tasks is still in gaps.json, with the words "add these files to the
  system map first: <first 3>", and no gap list means no check ("the owner wants the map update ENFORCED, not just
  written"). It asked for tasks.md or design.md; I read tasks.md only (reason in design decision 12).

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
- Changing the OpenSpec rules (openspec/config.yaml) or the project rules: not asked for.
- Adding the other 395 files of the gap list to the map: each plan adds the files it touches, and the guard makes
  sure of it.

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
  docs/system-map (made by the job, never by hand); the impact scan's tests (D:/Brain/tools/openspec/
  test_impact_scan.py); a features.json row and journeys for the System map job.
- Changed: the build check gains one step of seconds (the gap list's tests); impact.json is rebuilt by the job; one
  line in the map's runbook; the impact scan reads gaps.json; the OpenSpec guard's archive check and its tests.
- Unchanged: the landing robot, the audit scripts, every other features.json row and journey, every app.

## Gate

- Lane: Standard
- Source: new work
- Chat: 09ae953c-44ad-4112-99ca-15206f734e88
- Asked by: the asking session's brief (16 Dec 2026, chat local_153621e5-bc1c-4403-a324-863b23bb5158). It wrote
  that he chose this work when he started the card; his own words are not in this chat
- Critic review: goldfish-critic, 16 Dec 2026, 3 A and 14 B findings, all fixed in the plan (review.md); 1 C is a
  follow-up
- No new design: no screen changes; a weekly robot job, a script and a planning tool only
