# Design: keep the system map current

## Context

See proposal.md (Why). The map in docs/system-map was made by the November audit (docs/system-map/RUNBOOK.md):

| Part | Made by | Can a script rebuild it from the code? |
|---|---|---|
| features.json: feature names, roles, switch, status, and `entry` (the files each feature uses) | A2/A3 helpers, merged by `_tools/merge.mjs` | No: naming a feature and choosing its files is judgement |
| journeys/<feature>.json: steps, what the user sees, data read and written | A5 helpers; Tier 2 rows by `_tools/expand.mjs` from helper-judged journey types | No: a journey is judgement |
| entities.json, readers.json, promises.json, findings | A4/A7 helpers, audit lenses | No |
| impact.json: readers_of, features_by_file, shared_code, journey counts | `_tools/impact.mjs` (step A6) from features.json + journeys/ | Yes: a pure function of the map, deterministic, has `--check` |
| _sources/* (test index, catch list, promise candidates, sizes) and COVERAGE.md | `_tools/sources.mjs`, `test-index.mjs`, `silent.mjs`, `promises.mjs`, `coverage.mjs` | Yes, but they feed the audit, not plans (non-goal) |
| Which app code files the map does not know, and likely features for them | Nothing today | Yes: new, this change |

Measured on main 37293ee7b (planning estimate, read-only): 1,772 app code files in the audit's folders; 1,299 named
by a map row (73%); 473 not named. Of those 473, following "who imports it" reaches a mapped file for about 320; about
50 of the 68 unmapped database changes share a table with a mapped one; the rest (Kotlin files, 18 workflows, about
54 files nothing imports) need a person. One map row names a file that is gone. The December sign-up files
`apps/mobile/src/onboarding/gymFirst.ts` (1 step from mapped screens, 12 features) and `waCheckPhase.ts` (2 steps, 3
features) are among the 473.

Consumers: `D:/Brain/tools/openspec/impact_scan.py` (every plan; reads features.json entries, impact.json
`features_by_file` and `journeys`, and the git date of impact.json), the goldfish-critic brief (features.json,
impact.json, journeys/), `_tools/coverage.mjs` (impact.json), `apps/dashboard/test/legal/dataFlows.test.ts`
(findings.jsonl only).

Constraints: nothing on the owner's laptop (Node only in CI); code lands through land/ branches (docs/LANDING.md);
the repo is public, so Actions minutes cost nothing; a push made with the job's own token starts no workflow, and a
run started by hand always gets the full build check (scripts/ci/ci_scope.py: any event but a push is full).

## Goals / Non-Goals

**Goals:**
- Rebuild impact.json and the new gap list every Monday and on demand, with no person involved.
- Make the gap visible to every plan, with likely features where a script can find them.
- Land map updates through the robot so main's newest commit always has a green build check.

**Non-Goals:**
- Writing features, entries or journeys automatically (by script or AI).
- Rebuilding _sources/* or COVERAGE.md (audit inputs that would churn weekly).
- Kotlin, Swift or Java import links.
- Blocking pushes when the gap list is out of date (the weekly job keeps it current; a per-push gate would force
  every code change to rebuild the map).

## Decisions

1. **Land through land/system-map, not straight to main.** Map files are paperwork, which LANDING.md lets go straight
   to main. But a push made with the job's token starts no build check, so main's newest commit would have no green
   run, and land.py lands other branches straight over a paperwork move only when main's newest commit is green
   (decide(): paper_drift and main_green); every waiting land branch would take a full rerun instead. Through land/,
   the robot fast-forwards main to the exact commit whose build check passed (or, when it rebased over paperwork,
   starts the build check on main itself). Cost: one full build check per weekly change (about 40 minutes of free
   machine time; a run started by hand is always full). Alternative rejected: direct push plus a dispatched check on
   main (same cost, and main is without a verdict meanwhile).
2. **The job starts the build check itself** (`gh workflow run ci.yml --ref land/system-map`, the same call land.py
   makes after a rebase). If that call fails, the robot's own rule ("no CI run 10 minutes after the push") starts it.
   land.py counts a started-by-hand run as a retry, so a cancelled map run gets one more try, then counts as red.
3. **One fixed branch, force-pushed from the newest main.** A newer run replaces a branch that has not landed (held
   by an owed test-fault lock, red for an unrelated reason, or waiting). A run with nothing new deletes a waiting map
   branch, so an old one can never land later over newer files. There is never a pile of map branches.
3a. **When it runs** (pinned): schedule; manual start with input dry; push to main or land/** that changes the tool,
   its tests, impact.mjs, the job file, features.json or journeys/. A push to main from the robot starts nothing, but
   land.py's follow-up step starts every workflow that reacts to pushes on main and has a manual start, so the job
   also runs after the robot lands a map edit (critic A1). The map branch itself changes only impact.json, gaps.json
   and GAPS.md, which start nothing, so there is no loop. Off main every run is dry; an empty dry (schedule, robot
   start) is a real run. Concurrency group system-map, never cancelled while running (GitHub keeps one waiting run
   per group, so a third start replaces the waiting one; that loses nothing, because every run builds from the
   newest main). A main run checks out the newest main, and just before pushing fetches main again; if main moved,
   it rebuilds from the new main (up to 3 times).
4. **Gap list tool in Python (scripts/ci/system_map.py), standard library only.** It sits with the other CI robot
   scripts, its tests run in the build check's cheap part on every push (one new step), and Python tests can be run
   on the laptop one file at a time when needed. impact.mjs stays as it is (proven, Node, run in CI). Alternative
   rejected: a new .mjs in docs/system-map/_tools (docs/** is paperwork to the build check, so its tests would need a
   new entry in ci_scope's READ_BY_CODE list).
5. **What counts as app code.** The audit's folders (sources.mjs: apps/mobile/src, apps/mobile/modules,
   apps/mobile/android/app/src/main, apps/mobile/android/wear/src/main, apps/dashboard/src, apps/dashboard/public,
   apps/hq/public, deploy/panel, deploy/hq, deploy/gate, supabase/migrations, deploy/panel/migrations,
   .github/workflows) plus what it missed: packages/ (shared theme used by 107 files), supabase/functions/ (server
   functions), apps/mobile/plugins/ (build plugins; one decides what Android backs up), apps/mobile/index.js,
   deploy/*/wrangler.jsonc (Worker settings: crons and routes; two are already map entries) and .github/actions/.
   File kinds: ts, tsx, js, jsx, mjs, cjs, kt, java, swift, sql, html, css; yml/yaml under .github; wrangler.json(c)
   and .toml under deploy. Never: tests (test, tests, __tests__, __mocks__, androidTest, e2e, e2e-live folders;
   .test., .spec., *Test.kt, .check.mjs), node_modules, build, dist, vendor, .gradle. Only files git tracks. The
   folder set is wider than COVERAGE.md's, and GAPS.md says so.
6. **"In the map" = named in the `entry` list of any features.json row**, line number or range stripped: the impact
   scan's rule, so a file the scan shows as mapped is never in the gap list. Two more uses of the map's own words
   (critic A2): a file named only in a row's `file#` sources is "linked" through those rows before any guess; rows
   marked not-a-feature are never offered as features, and a file named only by them counts as in the map but is
   passed through when following who uses it.
7. **Links through who uses it, nearest first, at most 4 steps.** Uses: imports (`from '...'`, `import '...'`,
   `import('...')`, `require('...')`, `export ... from '...'`, read after removing comments; comments and strings
   are read in the order they appear, so a `/*` inside a `//` comment or a string starts no comment: the first real
   run found `(/api/*)` in a comment line hiding deploy/hq/api.js's imports); HTML `src`/`href`;
   `register('/sw.js')`; router paths (a screen under apps/mobile/src/app is used by any file whose text names its
   path, groups and `index` removed, `[id]` parts matching anything, for example router.push('/member/' + id));
   server functions (`functions.invoke('name')` or `/functions/v1/name` uses supabase/functions/name); Worker entry
   files (wrangler "main"). Resolved: relative paths; `@/` (apps/mobile/src, `@/assets/` to assets); workspace
   packages by package.json name (`@forgeai/theme`); `/x` from an app to its public folder; extensions .ts .tsx .js
   .jsx .mjs .cjs, `index.*`, and `.js` written for a `.ts` file. Test files never count as users. The first step that
   reaches mapped files gives the features. Ranking: each user adds 1 / (the number of files it uses) to each of its
   features, so a root layout that imports everything counts little and a screen's own features rank first (critic
   B10); ties sort by id; at most 25 listed, with the total.
8. **Database changes link through shared functions first, then the rarest shared tables**, in the same database
   (Supabase and the website's D1 kept apart). A function counts when a change defines, changes, drops or comments on
   it; a trigger's `execute function` is a call and does not count. A table or view counts only when some change of
   that database creates it, and only when a change creates, alters, drops, writes (insert into, update, delete from),
   references, indexes, grants or sets a policy on it; plain reads, aliases and comments never count (critic A3).
   Among shared tables only those touched by the fewest mapped changes are used, so hub tables (gyms, members) do
   not link a change to everything. Quotes and `public.` are stripped. Helpers that live only while a change runs
   (`pg_temp.` functions, temp tables) never count.
9. **No date in the output.** The same commit gives the same bytes; the git history of GAPS.md says when it changed.
   A date would make a commit every week and hide how old the judged map really is.
10. **Plans see the gap through the impact scan** (D:/Brain/tools/openspec/impact_scan.py, outside the repo): it
    reads gaps.json when present; old copies without it scan as before. features.json always wins: a file it names
    shows its rows even if an older gap list still lists it. The header shows the coverage line and two dates: when
    features.json or journeys last changed, and when gaps.json last changed (critic B12). This edit waits for the
    owner's yes (global rule 9: tool changes).
11. **Schedule: Sunday 22:30 UTC (Monday 04:00 India time)**, so Monday plans start from a fresh map, away from the
    land robot's :07/:37 sweeps.

## Who sees what

| Role or user state | What they see | What they can do |
|---|---|---|
| Members, gym owners, staff, trainers, HQ (every user state) | Nothing changes in any app, panel, page or message | Nothing new |
| Planning session (Claude making an OpenSpec plan) | The impact scan's coverage line, and for a changed file the map does not know its script links or "needs a person" | Confirm the links and add the file to its features in the map |
| Owner | GAPS.md on GitHub (counts per app area); the System map run in the Actions tab | Start the job by hand (Run workflow, dry or not) |

## Other side

| Action | What the other side shows | When | How they are told |
|---|---|---|---|
| The Monday run finds a change | The landing robot's run lands land/system-map on main | After its build check passes, about 40-60 minutes | The robot's run summary; the commit on main; no message to anyone |
| Someone starts the job by hand | The run summary shows the counts and the files that need a person | About 2 minutes | The Actions page; the files are a download of the run |
| A plan edits features.json or journeys on main (direct, or landed by the robot) | The job rebuilds and replaces the waiting map branch | Within minutes of the push or the landing | Its run summary; no message to anyone |
| The map branch's build check is red | The robot keeps the branch and says why in its summary | At its next sweep (every 30 minutes) | Robot summary; the next Monday run replaces the branch |

## Source of truth and refresh

- Code: main. The map: features.json and journeys/ (judged). impact.json, gaps.json, GAPS.md: made from those two by
  scripts, never by hand.
- Refresh: every Monday 04:00 India time, by hand any time, after any change to features.json or journeys/ on main,
  and a dry run on any land/ push that changes the tool or the map rows.
  Plans read the files from their own worktree of origin/main; the impact scan also searches the live code.

## Android and iPhone

No difference: nothing on the phones changes.

## Impact map

Made with `python D:/Brain/tools/openspec/impact_scan.py <repo> .github/workflows/ci.yml docs/system-map/_tools/impact.mjs scripts/ci/land.py`
plus a read of every consumer of the map files.

| Place | What this change does to it | Still-works scenario |
|---|---|---|
| Build check on every push (ci.yml; map feature F-server-602, 9 journeys) | One new step of seconds: the gap list tests | still works: build check on every push |
| Laptop pre-push hook (scripts/githooks/pre-push runs every quick ci.yml step, scripts/ci/prepush_fast.py) | Runs the new step before each push from the laptop: seconds, no network, temp files only | still works: laptop pre-push check |
| Scope guard (scripts/ci/ci_scope.py --guard scans ci.yml for docs paths) | The new step names no docs path, so map files stay paperwork | still works: scope sorting of pushes |
| Landing robot (land.yml, scripts/ci/land.py) | Lands land/system-map like any land/ branch; robot code unchanged | still works: other land branches land |
| Impact scan for every plan (impact_scan.py) | Reads the rebuilt impact.json in the same format; reads gaps.json when present | still works: impact scan for files the map knows |
| Audit tools (coverage.mjs reads impact.json; merge.mjs writes features.json and journeys) | impact.json made by the same unchanged script; features.json and journeys never written by the job | still works: audit tools read the same format |
| Release gate (scripts/ci/phone_gate.py reads ci.yml's result on the release commit) | Main only moves to the map commit whose build check passed | still works: release gate on main |
| Legal data-flow test (apps/dashboard/test/legal/dataFlows.test.ts reads findings.jsonl) | The job never writes findings.jsonl | still works: legal data-flow test |

## Risks / Trade-offs

- [A link by import is a guess: a screen that imports a helper may not be the feature the helper serves] → GAPS.md
  and the impact scan say "linked by script, confirm", never "in the map"; links never enter features.json.
- [A weekly full build check on the map branch, sometimes two (the robot starts one on main after a rebase-and-land);
  it includes the Razorpay test API job, which has hit "too many requests" before] → free on a public repo; no run
  when nothing changed; a robot path for paperwork-only branches is a follow-up (review.md C1).
- [A flaky heavy step leaves the map branch red; the robot then reports it as stuck after 24 hours] → the next run
  (Monday, or the next map edit) replaces the branch from the newest main.
- [The robot holds all branches while a test-fault lock is overdue] → the map branch waits like any other; the next
  run replaces it from the newest main.
- [A race: the robot rebases land/system-map while a new run force-pushes it] → the robot re-reads branch heads on
  every sweep; the newest commit wins and gets its own build check.
- [Shared code links to many features] → top 25 by rank (each user adds 1 / the files it uses), with the total, so a
  planner sees it is wide.
- [Regex import parsing misses an unusual import] → the file shows as "needs a person" (never hidden); the live code
  search in the impact scan still runs.

## Migration Plan

1. Land the tool, its tests, the build check step and the job through land/system-map-upkeep (a dry run of the job
   runs on that branch).
2. After it lands, start the job by hand on main: it writes the first gaps.json and GAPS.md and rebuilds impact.json,
   and the robot lands them.
3. Rollback: delete the workflow file (the map files are paperwork and can stay or be deleted).
