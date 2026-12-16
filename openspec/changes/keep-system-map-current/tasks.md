# Tasks

## 1. Gap list tool (app area: scripts)

- [x] 1.1 scripts: write `scripts/ci/system_map.py` (design decisions 5-9: app code folders; "in the map" by entry;
  links through the map's own sources, imports, router paths, server function calls, Worker entries and register();
  weighted ranking; database links through shared functions, then the rarest shared tables; gone rows with renames;
  gaps.json + GAPS.md with no date; `--check`, `--summary`, `--counts`). Proof: task 1.2's tests pass.
  Done: commit f29ee0d5b (rebased by the robot to 660f32a3b).
- [x] 1.2 scripts: write `scripts/ci/test_system_map.py`, sample files only, seconds: his case (gymFirst.ts and
  waCheckPhase.ts linked to the welcome screen's features, which rank above a root layout's), negatives (a mapped
  file, with a line number or range, is never listed; tests, build output and node_modules never listed and never
  users; not-a-feature rows never offered; aliases, reads, comments and trigger calls never link database changes;
  features.json never written), sources links, router path links, server function links, reasons per kind, the
  4-step limit, an import loop, `@/` and package imports, rarest shared table, gone rows, the 25-feature cap, same
  bytes twice, `--check`, rename from history, and a `/*` inside a comment line never hiding imports (found by the
  first real run on deploy/hq/api.js). Proof: 32 tests pass on the laptop (one small test file, 1.5 s), in the
  pre-push hook (1.9 s) and in GitHub Actions (dry run 49812923493; build check 49812923276); task 1.3 shows they
  fail when the tool is wrong.
- [x] 1.3 scripts: proof that a broken tool turns the build check red: a commit that breaks the tool (the step limit
  set to 3) on a throwaway branch (not land/), made on GitHub because the laptop pre-push check refuses a failing
  test and must not be skipped; record the red "System map gap list tests" step (run id), cancel the rest of that run
  and delete the branch. Proof: run 49813221923, job check, step red, failed test
  test_a_file_whose_users_are_unknown_too_needs_a_person ("3 steps checked" instead of 4); run cancelled; branch
  proof/system-map-red deleted; the duplicate run 49813214535 on the unbroken commit cancelled.

## 2. The build check and the job (app area: .github)

- [x] 2.1 .github: add the step "System map gap list tests" to the cheap part of `.github/workflows/ci.yml` (names
  no docs path). Proof: the build check run on the land branch shows the step green (run 49812923276).
- [x] 2.2 .github: add `.github/workflows/system-map.yml` (design decisions 1-3a and 11): schedule, manual start
  with dry, push to main or land/** when the tool, its tests, impact.mjs, the job, features.json or journeys/
  change; dry off main; concurrency system-map; newest main, re-fetch and rebuild before pushing; full history;
  self-test, impact.mjs and its `--check`, gap list, run summary, files kept as a run download; push to
  land/system-map only when a map file changed, else delete a waiting map branch; then start ci.yml there. Proof:
  the dry run on this change's land branch, run 49812923493: tests green, impact.json rebuilt and up to date, 1,799
  app code files (1,403 in the map, 333 linked, 63 need a person, 1 gone), push step skipped, nothing pushed.
- [x] 2.3 .github + scripts: test the job's push step as written (design decision 3b): three bash tests in
  `scripts/ci/test_system_map.py` run the step's own `run:` block against a local origin (something new; main moves
  during the run; nothing new deletes the waiting map branch). Proof: 35 tests OK on the laptop with
  SYSTEM_MAP_BASH_TESTS=1 (15.9 s); 32 run and 3 skipped without it (1.7 s); four breaks of the step, each caught
  by a test (no checkout of the newest main; never building again when main moved; keeping the older waiting branch;
  pushing without starting the build check); on Linux: job dry run 49846304318 "Ran 35 tests" OK, and the step "System map gap list tests" green in build check 49846304467 (land/system-map-proofs).

## 3. Docs (app area: docs)

- [x] 3.1 docs: add the gap list files and the job to "Where things are" in `docs/system-map/RUNBOOK.md`. Proof: the
  line is in the landed commit 660f32a3b.

## 4. Land, run for real, test by lane, verify

- [x] 4.1 Push to the land/ branch `land/system-map-upkeep` and read the GitHub Actions results (build check run id,
  the job's dry run id, the robot's landing run id). Proof: build check 49812923276, dry run 49812923493, rebase
  49822243819 and build check 49822416489, landing 49832552953 (main 660f32a3b).
- [x] 4.2 Real run: after 4.1 lands, the robot's follow-up start or a start by hand runs the job on main; it pushes
  land/system-map and starts the build check; the robot lands it. Proof: the run ids; main has gaps.json, GAPS.md and
  the rebuilt impact.json, and the commit changes only those three files. Proof: job run 49832751410 pushed
  c18b584d0; the robot rebased it twice (main moved) and landed it as 6afada583 (robot run 49851262506): GAPS.md and
  gaps.json only (impact.json was already current, so it is not in the commit).
- [x] 4.3 UAT for the lane (Standard). No Android or iPhone screen changes, so no phone pictures: the UAT is the real
  job on GitHub, in this order. Happy path: task 4.2. Negative: after the map branch from 4.2 has landed, start the
  job again; it pushes nothing and says the map is already current. Regression: task 4.5. Also read GAPS.md for his
  case and check its features against the code. Proof: happy path 6afada583 (task 4.2); negative run 49851691638
  ("The map is already current at 6afada583326: nothing to land."); his case read against the code in uat.md.
- [x] 4.4 A fresh agent (not the builder) runs openspec-verify-change and writes verify.md: one row per scenario with
  its exact title, built, proof (run id or test name), PASS or FAIL. Proof: verify.md (fresh worker, 16 Dec 2026,
  about 16:56-17:04 UTC): 52 of 53 PASS; the release gate row became PASS after run 49851445860 (see its last section).
- [x] 4.5 Regression for every still-works scenario (design impact map, last column): the build check green on this
  change's branch and on the map branch; the pre-push hook's output; the scope guard step green; the robot's
  summaries for the other land/ branches; the impact scan on main for a file the map knows; impact.mjs --check green
  and the map commit holding only the three script-made files; main's newest commit green after each landing; the
  admin app's unit tests (the legal data-flow test) green and findings.jsonl untouched. Proof: every "still works:"
  row in verify.md is PASS; main's build check after the map landing, run 49851445860, success.
- [x] 4.6 Run the impact scan again on the files really changed (scripts/ci/system_map.py,
  scripts/ci/test_system_map.py, .github/workflows/system-map.yml, .github/workflows/ci.yml,
  docs/system-map/RUNBOOK.md); a new neighbour goes into the impact map and the specs before the archive. Proof: no
  new neighbour (uat.md, "Regression and the second impact scan"); the guard and the impact scan joined the
  impact map with task 5.

## 5. Plans see the gap, and the archive waits for the map (added 16 Dec 2026 by the asking session)

- [x] 5.1 tools: `D:/Brain/tools/openspec/impact_scan.py` reads gaps.json (design decision 10): coverage line, two
  dates in the header, likely features and links or the reason for each changed file the map does not know; no
  gaps.json scans as before. Old file kept in the asking session's notes (impact-scan-draft). Proof:
  `D:/Brain/tools/openspec/test_impact_scan.py` 4 tests OK; the old scan fails the 2 new ones (red check); live on
  main once the map files land (task 4.3).
- [x] 5.2 hooks: `~/.claude/hooks/openspec_guard.py` map_gaps() in the archive check (design decision 12). Proof:
  `~/.claude/hooks/test_openspec_guard.py` 7 new cases (the 7th, for the first-3 cut, after the fresh check), whole
  file ALL PASS (85 cases, the asking session's new cases included).
- [x] 5.3 docs: a features.json row F-server-622 for the System map job, entry list naming
  .github/workflows/system-map.yml, and journeys/F-server-622.json (types 1, 2 and 3, like F-server-602), so this
  change passes its own archive check. Proof: the guard on this change's tasks.md (copies, uat.md): without the
  row refused for .github/workflows/system-map.yml, with it no gap; `--counts`: 1,404 in the map, 62 need a person.
  The job's first run on main after this push rebuilds gaps.json and impact.json from the new row.

## Workflow follow-up

- Archive the change once verify.md has PASS rows with proof for every scenario.
- Tell the main session what the map now covers and what still needs a person.
- Follow-up (review.md C1, owner's call, question 2): a light robot path for map-only branches.
