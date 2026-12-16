# Critic review: keep-system-map-current

Reviewer: goldfish-critic (fresh, read-only), 16 Dec 2026, on the first plan. Result: no money, member data, privacy
or security risk; 3 A findings (would make the job wrong), 14 B findings, 1 C. Every A and B is answered below and
fixed in the plan before any code. Builder's answers are in **Fix**.

## A: fix before build

**A1. A rebased map branch can land map files that are already out of date (proven: land.py rebase_land).** While
land/system-map waits for its build check (40-60 minutes), a plan's paperwork push of features.json or journeys
reaches main; the robot rebases the map branch over it and lands at once, so impact.json and gaps.json no longer
match features.json.
**Fix:** the job also runs on every push to main that changes features.json, journeys/ or the tool (and land.py's
follow-up step starts it after landing such a branch, because the job reacts to pushes on main and has a manual
start). A main run checks out the newest main, and just before pushing it fetches main again and rebuilds if main
moved. The newest run replaces the waiting branch. The impact scan lets features.json win over gaps.json. The
release-gate scenario now covers the rebase-and-land path (the robot starts the build check on main).

**A2. "In the map" ignores what the map says outside `entry`, and the two existing rules disagree (proven).**
impact.mjs skips not-a-feature rows; the impact scan keeps every row. 699 rows name files only as `file#...` sources
(for example apps/hq/public/logic.js for F-hq-101 and F-hq-104), so the tool would list them as unknown and link
them to the wrong feature.
**Fix:** "in the map" = named in the `entry` of any row (the impact scan's rule; line numbers and ranges stripped).
A file named only in a row's `file#` sources is listed as "linked" through the map's own sources, with those
features, before any import link. not-a-feature rows are never offered as link targets; a file named only by them
counts as in the map and is passed through when following imports.

**A3. Database links would connect almost every migration to everything (rule as written).**
**Fix:** a name counts only when a create table or create view of the same database defines it, and functions only
by definition, change or drop (a trigger's `execute function` is a call). Shared functions are used first; among
shared tables only the rarest (touched by the fewest mapped database changes) are used, so hub tables like gyms and
members do not flood the list. Quotes and `public.` are stripped. The design now says this.

## B: small fixes

1. Decision 1's reason was partly wrong (the release gate accepts a docs-only commit on a green ancestor). **Fix:**
   the real reason is land.py's main_green rule: a paperwork commit with no build check makes every waiting land
   branch take a full rerun. Decision kept, reason corrected.
2. Trigger and inputs not pinned. **Fix:** pinned in the spec and design: schedule, manual start (input dry), push to
   main or land/** only when the tool, features.json or journeys/ change. An empty dry (scheduled run, robot start)
   means not dry. A run off main is always dry.
3. No concurrency group. **Fix:** group system-map, no cancelling.
4. An old map branch can be left behind when nothing changed. **Fix:** a run with nothing new deletes a waiting
   land/system-map.
5. The job's own build-check start counts as a robot retry. **Fix:** noted in the design (one retry left on cancel).
6. A weekly map change costs one or two full build checks, including the Razorpay test API job; a red flaky run
   makes the robot say "stuck" for days. **Fix:** noted under Risks; the next run replaces the branch; a robot path
   for paperwork-only branches is listed as a follow-up (C1).
7. Missing neighbours: the laptop pre-push hook runs every quick ci.yml step, and the scope guard scans ci.yml for
   docs paths. **Fix:** both added to the impact map; the new step names no docs path and its tests use their own
   sample files only (seconds).
8. "Nothing uses it" is the wrong reason for router screens, Worker entries, HQ pages and sw.js, server functions,
   workflows and Kotlin. **Fix:** new links: router screens (apps/mobile/src/app) through the route paths other files
   use (router.push('/x'), href); server functions through functions.invoke('name') and /functions/v1/name; Worker
   entry files through wrangler "main"; service workers through register('/sw.js'). Clear reasons for the rest
   (router layout file, build plugin named in app.json, robot, Kotlin).
9. Missing folders. **Fix:** apps/mobile/plugins, apps/mobile/index.js, deploy/*/wrangler.jsonc and .github/actions
   count as app code; e2e-live is skipped; GAPS.md says its counts use a wider folder set than COVERAGE.md.
10. Weak import links. **Fix:** comments are stripped before reading imports; `@/assets/` resolves to assets; a file
    that imports many files (a root layout) counts less: features are ranked by the sum of 1 / (number of files each
    importer imports). His case names the expected features in the test.
11. Rename detection needs history. **Fix:** full history checkout (fetch-depth 0); ties sort by feature id.
12. The scan header date stays 21 Nov. **Fix:** the header shows both dates: when the map rows last changed and when
    the gap list was rebuilt.
13. supabase/functions are server functions. **Fix:** area renamed "Server functions (Supabase)".
14. Tasks without proof. **Fix:** a task pushes a deliberately broken tool to a throwaway branch and records the red
    step (then deletes the branch); task 4.3 states its order (the "already current" run happens after the first map
    branch landed).

## C: later

1. A robot path that lands paperwork-only branches without a full build check (a separate change to land.py, his
   call). Listed in the report as a follow-up.
