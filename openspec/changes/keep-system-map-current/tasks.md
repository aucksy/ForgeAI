# Tasks

## 1. Gap list tool (app area: scripts)

- [ ] 1.1 scripts: write `scripts/ci/system_map.py` (design decisions 5-9: app code folders; "in the map" by entry;
  links through the map's own sources, imports, router paths, server function calls, Worker entries and register();
  weighted ranking; database links through shared functions, then the rarest shared tables; gone rows with renames;
  gaps.json + GAPS.md with no date; `--check`, `--summary`, `--counts`). Proof: task 1.2's tests pass.
- [ ] 1.2 scripts: write `scripts/ci/test_system_map.py`, sample files only, seconds: his case (gymFirst.ts and
  waCheckPhase.ts linked to the welcome screen's features, which rank above a root layout's), negatives (a mapped
  file, with a line number or range, is never listed; tests, build output and node_modules never listed and never
  users; not-a-feature rows never offered; aliases, reads, comments and trigger calls never link database changes;
  features.json never written), sources links, router path links, server function links, reasons per kind, the
  4-step limit, an import loop, `@/` and package imports, rarest shared table, gone rows, the 25-feature cap, same
  bytes twice, `--check`, rename from history, and a `/*` inside a comment line never hiding imports (found by the
  first real run on deploy/hq/api.js). Proof: fails before 1.1 exists (import error), passes after (run once
  on the laptop as one small test file, then in CI).
- [ ] 1.3 scripts: proof that a broken tool turns the build check red: push a copy with one deliberately wrong test
  expectation to a throwaway branch (not land/), record the red "System map gap list tests" step (run id), cancel
  the rest of that run and delete the branch.

## 2. The build check and the job (app area: .github)

- [ ] 2.1 .github: add the step "System map gap list tests" to the cheap part of `.github/workflows/ci.yml` (names
  no docs path). Proof: the build check run on the land branch shows the step green (run id).
- [ ] 2.2 .github: add `.github/workflows/system-map.yml` (design decisions 1-3a and 11): schedule, manual start
  with dry, push to main or land/** when the tool, its tests, impact.mjs, the job, features.json or journeys/
  change; dry off main; concurrency system-map; newest main, re-fetch and rebuild before pushing; full history;
  self-test, impact.mjs and its `--check`, gap list, run summary, files kept as a run download; push to
  land/system-map only when a map file changed, else delete a waiting map branch; then start ci.yml there. Proof:
  the dry run on this change's land branch (run id): tests green, impact.json rebuilt, gap counts, his case in the
  download.

## 3. Docs and the planning tool

- [ ] 3.1 docs: add the gap list files and the job to "Where things are" in `docs/system-map/RUNBOOK.md`. Proof: the
  line is in the landed commit.
- [ ] 3.2 Planning tool (outside the repo, only after the owner's yes): `D:/Brain/tools/openspec/impact_scan.py` reads
  gaps.json (coverage line and both dates in the header; features.json wins; links or the reason for a changed file
  the map does not know; no error without gaps.json). Proof: its output on main for gymFirst.ts, for a mapped file,
  and on a copy without gaps.json.

## 4. Land, run for real, test by lane, verify

- [ ] 4.1 Push to the land/ branch `land/system-map-upkeep` and read the GitHub Actions results (build check run id,
  the job's dry run id, the robot's landing run id).
- [ ] 4.2 Real run: after 4.1 lands, the robot's follow-up start or a start by hand runs the job on main; it pushes
  land/system-map and starts the build check; the robot lands it. Proof: the run ids; main has gaps.json, GAPS.md and
  the rebuilt impact.json, and the commit changes only those three files.
- [ ] 4.3 UAT for the lane (Standard). No Android or iPhone screen changes, so no phone pictures: the UAT is the real
  job on GitHub, in this order. Happy path: task 4.2. Negative: after the map branch from 4.2 has landed, start the
  job again; it pushes nothing and says the map is already current. Regression: the impact scan on main still shows
  features and journeys for a mapped file; the build check on the map branch is green. Also read GAPS.md for his
  case and check its features against the code. Proof: run ids and the saved outputs in this change folder.
- [ ] 4.4 A fresh agent (not the builder) runs openspec-verify-change and writes verify.md: one row per scenario with
  its exact title, built, proof (run id or test name), PASS or FAIL.

## Workflow follow-up

- Archive the change once verify.md has PASS rows with proof for every scenario.
- Tell the main session what the map now covers and what still needs a person.
