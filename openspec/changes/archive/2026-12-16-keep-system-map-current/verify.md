# Verify: keep-system-map-current (16 Dec 2026, fresh verifier, not the builder)

Checked against the code in the worktree (main 6afada583 plus local commits 9d5aba35b and 9fe615cf7), GitHub runs read
with `gh run view` and `--log` (every run id below re-checked on 16 Dec 2026 about 17:00 UTC), and these local runs:
`python -m unittest discover -s scripts/ci -p test_system_map.py` (32 ok, 3 bash tests skipped on Windows, 1.3 s);
`python -B D:/Brain/tools/openspec/test_impact_scan.py` (4 tests OK); `python -B test_openspec_guard.py` in
~/.claude/hooks (82 cases, "RESULT: ALL PASS", the 6 map cases among them); the impact scan (new and old) on the
real repo; land.py `followups()` and prepush_fast.py `quick_steps()` called read-only; the guard's `map_gaps()` on
this change.

Result: 53 of 53 scenarios PASS. The fresh check found 52; the release gate row became PASS when main's build check
(run 49851445860) finished green at 17:26 UTC (updated by the builder; see the last section).

| Scenario | Built | Proof | Result |
|---|---|---|---|
| A plan reads the map (today) | D:/Brain/tools/openspec/impact_scan.py | test_impact_scan.py test_a_file_the_map_knows_shows_its_features_and_journeys; live scan of WelcomeScreen.tsx shows F-phone-1600 (64 journeys) | PASS |
| Newer code is found only by the code search (today) | impact_scan.py (old copy impact_scan.before-2026-12-16.py) | old scan on gymFirst.ts: "NOT IN THE MAP: list its features by hand", only "Used by (13)" from code search; test_impact_scan.py test_without_a_gap_list_a_file_the_map_does_not_know_scans_as_before | PASS |
| A Monday run with something new lands through the robot | system-map.yml push step | run 49832751410 (robot start on main, same steps a schedule runs): "Pushed c18b584d ... to land/system-map and started the build check on it. The landing robot puts it on main once the build check passed."; build check 49832909432; landed as 6afada583 by robot run 49851262506; cron '30 22 * * 0' in system-map.yml | PASS |
| A plan's map edit on main starts a rebuild | system-map.yml `paths` (features.json, journeys/**); land.py followups() | land.py followups() asked read-only: features.json and journeys/F-phone-1600.json start system-map.yml with no inputs; robot run 49832552953 "started system-map.yml on main"; force push in system-map.yml replaces a waiting branch | PASS |
| A run with nothing new pushes nothing | system-map.yml push step | run 49851691638: "The map is already current at 6afada583326: nothing to land."; test_system_map.py test_a_run_with_nothing_new_pushes_nothing_and_deletes_a_waiting_map_branch (Linux: run 49846304318, "Ran 35 tests" OK) | PASS |
| Main moves during a run | system-map.yml push step (re-fetch loop, up to 3 tries) | test_system_map.py test_main_moves_during_a_run, run in bash on Linux in run 49846304318 | PASS |
| A dry run shows the result and pushes nothing | system-map.yml (DRY, upload-artifact, dry step); system_map.py summary_markdown | runs 49843312750 and 49843321505: "Dry run on main: nothing pushed. Map files that would change: 2"; artifact system-map-49843312750 (260,042 bytes) present | PASS |
| A run away from main never pushes | system-map.yml DRY = ref is not main | run 49812923493 (land/system-map-upkeep) and run 49846304318 (land/system-map-proofs): push step skipped, "Dry run on land/...: nothing pushed" | PASS |
| A scheduled or robot-started run is not dry | system-map.yml DRY expression; land.py passes no inputs | run 49832751410 (robot start, no dry value) pushed c18b584d0; followups() gives {} inputs for system-map.yml | PASS |
| Two starts never overlap | system-map.yml concurrency group system-map, cancel-in-progress false | runs 49843312750 (job 16:14:27-16:14:57) and 49843321505 (job 16:15:00-16:15:44), both success | PASS |
| Running it again reads the current main | system-map.yml "Start from the newest main" | run 49851691638 "Building from main at 6afada58" (main after the map landed) | PASS |
| A broken tool stops before writing anything | system-map.yml step order (tests first) | run 49833938865: "Gap list tests" red with test_a_file_whose_users_are_unknown_too_needs_a_person; rebuild, write and push steps skipped; branch proof/system-map-job-red gone (404) | PASS |
| The rebuilt connection index is current | system-map.yml runs impact.mjs then impact.mjs --check | runs 49812923493, 49832751410, 49851691638: "impact.json is up to date" | PASS |
| His case: the December sign-up files are listed with their likely features | scripts/ci/system_map.py | test_system_map.py test_his_case_the_december_signup_files_are_listed_with_their_likely_features; GAPS.md on main 6afada583: gymFirst.ts linked 1 step, 12 features, root layout features last; waCheckPhase.ts linked 2 steps via find-gym.tsx and WelcomePhone.tsx | PASS |
| A file the map knows is never listed | system_map.py | test_system_map.py test_a_file_the_map_knows_is_never_listed (line number and range) | PASS |
| A file named only in a feature's sources is linked to that feature | system_map.py | test_system_map.py test_a_file_named_only_in_a_features_sources_is_linked_to_that_feature; 89 "sources" links in gaps.json on main | PASS |
| A row marked not a feature is never offered as a link | system_map.py | test_system_map.py test_a_row_marked_not_a_feature_is_never_offered_as_a_link | PASS |
| Tests, build output and installed packages are never listed | system_map.py | test_system_map.py test_tests_build_output_and_installed_packages_are_never_listed | PASS |
| A new router screen is linked through the paths that open it | system_map.py | test_system_map.py test_a_new_router_screen_is_linked_through_the_paths_that_open_it | PASS |
| A server function is linked through the calls that use it | system_map.py | test_system_map.py test_a_server_function_is_linked_through_the_calls_that_use_it | PASS |
| A file nothing uses needs a person, with the reason for its kind | system_map.py | test_system_map.py test_a_file_nothing_uses_needs_a_person_with_the_reason_for_its_kind; live spot check: connect-gym.tsx "router screen: no app code opens its path", and no file under apps/mobile/src names /connect-gym | PASS |
| A file whose users are unknown too needs a person | system_map.py | test_system_map.py test_a_file_whose_users_are_unknown_too_needs_a_person (also caught the broken tool in run 49813221923) | PASS |
| A database change is linked through a shared function or its rarest shared table | system_map.py | test_system_map.py test_a_shared_function_links_first, test_the_rarest_shared_table_wins, test_a_view_counts_like_a_table | PASS |
| Aliases, reads, comments and trigger calls never link database changes | system_map.py | test_system_map.py test_aliases_reads_comments_and_trigger_calls_never_link_database_changes | PASS |
| A map row that points at a missing file is listed | system_map.py | test_system_map.py test_a_map_row_that_points_at_a_missing_file_is_listed, test_a_renamed_file_is_found_in_the_history | PASS |
| Shared code used everywhere shows its top features and a count | system_map.py | test_system_map.py test_shared_code_used_everywhere_shows_its_top_features_and_a_count | PASS |
| Files that use each other in a loop are handled | system_map.py | test_system_map.py test_files_that_use_each_other_in_a_loop_are_handled | PASS |
| Same code, same gap list | system_map.py (sorted, no date) | test_system_map.py test_same_code_same_gap_list; run 49851691638 rebuilt main's files byte for byte ("already current") | PASS |
| The check mode finds an out-of-date gap list | system_map.py --check | test_system_map.py test_the_check_mode_finds_an_out_of_date_gap_list_and_the_map_is_never_written; local run printed "docs/system-map/GAPS.md would change" | PASS |
| A run leaves the judged map untouched | system-map.yml MAP_FILES (git add of those three only) | git show --stat 6afada583, c18b584d0, 470107dd0: GAPS.md and gaps.json only; test_system_map.py test_the_check_mode_finds_an_out_of_date_gap_list_and_the_map_is_never_written (features.json unchanged) | PASS |
| A broken gap list tool turns the build check red | ci.yml step "System map gap list tests" | run 49813221923: step red, "AssertionError: ... (3 steps checked) != ... (4 steps checked)"; branch proof/system-map-red gone (404) | PASS |
| A plan finds a changed file in the gap list | docs/system-map/GAPS.md (made by system_map.py) | GAPS.md on main 6afada583: sections by status and app area, each file with features and how, or the reason; made by job run 49832751410 (proof id added by the builder); the markdown checked by test_his_case_the_december_signup_files_are_listed_with_their_likely_features in test_system_map.py | PASS |
| The gap list says how much the map knows | system_map.py to_markdown | GAPS.md on main: "1,799 app code files: 1,403 in the map, 333 linked, 63 need a person; 1 map entries name a file that is gone." and a table per app area (note 1); the same counts line in job run 49832751410 (proof id added by the builder); test_every_app_area_is_counted in test_system_map.py | PASS |
| The impact scan shows the likely features of a file the map does not know | impact_scan.py | test_impact_scan.py test_with_the_gap_list_a_file_the_map_does_not_know_shows_its_likely_features; live scan: gymFirst.ts "1 step away", a database change "sharing pay_requests", catalogue.ts "the map's own sources" | PASS |
| The impact scan says why a file needs a person | impact_scan.py | test_impact_scan.py test_with_the_gap_list_a_file_the_map_does_not_know_shows_its_likely_features (robot file reason); live scan of connect-gym.tsx | PASS |
| The impact scan shows how much the map knows and how old it is | impact_scan.py | test_impact_scan.py test_the_header_dates_the_map_rows_and_the_gap_list_by_their_own_commits; live header "map rows last changed 2026-12-16 ... gap list rebuilt 2026-12-16): 1403 of 1799" | PASS |
| The impact scan without a gap list scans as before | impact_scan.py | test_impact_scan.py test_without_a_gap_list_a_file_the_map_does_not_know_scans_as_before | PASS |
| An archive is refused while tasks.md names a file the gap list lists | ~/.claude/hooks/openspec_guard.py map_gaps() | test_openspec_guard.py "refuse: archive while tasks.md names files the gap list still lists" (gaps.json order z, b, a; refusal says a, b: tasks.md order) | PASS |
| A hand move into the archive is refused the same way | openspec_guard.py | test_openspec_guard.py "refuse: moving a change into archive by hand while tasks.md names a gap-list file" | PASS |
| A file added to a feature's entry list counts as known at once | openspec_guard.py (entry line numbers stripped) | test_openspec_guard.py "pass: archive once features.json names those files (before the job rebuilds gaps.json)" | PASS |
| An archive with no gap-list file in tasks.md goes ahead | openspec_guard.py (whole-path match) | test_openspec_guard.py "pass: archive when no file tasks.md names is in the gap list" (a.tsx and a deeper web/ path) | PASS |
| Files named only in design.md never block | openspec_guard.py MAP_CHECK_FILES = tasks.md | test_openspec_guard.py "pass: a gap-list file named only in design.md (an example or a neighbour) never blocks" | PASS |
| Without a gap list the check does nothing | openspec_guard.py | test_openspec_guard.py "pass: archive with no gap list (the check does nothing)" | PASS |
| This change's own job is in the map | docs/system-map/features.json row F-server-622 (entry .github/workflows/system-map.yml) and journeys/F-server-622.json, local commit 9fe615cf7 | map_gaps() on this change in the worktree returns [] (no gap); system_map.py --counts: 1,404 in the map, 62 need a person (note 2) | PASS |
| still works: build check on every push | ci.yml (one new step) | change branch: runs 49812923276 and 49822416489 success; map branch: runs 49832909432 and 49843147215 success (note 3) | PASS |
| still works: laptop pre-push check | scripts/ci/prepush_fast.py reads ci.yml | prepush_fast quick_steps() includes "System map gap list tests"; test_system_map.py local run 1.3 s, sample files and local git only, bash tests skipped on Windows | PASS |
| still works: scope sorting of pushes | scripts/ci/ci_scope.py --guard | local `ci_scope.py --guard`: "52 named paths read, 0 not covered"; step "Build-check scope guard (R-887)" success in run 49812923276 | PASS |
| still works: other land branches land | land.py unchanged | robot runs 49822243819 and 49842974837 (the second while land/system-map waited): every other branch kept as red, conflict or wait by the same rules | PASS |
| still works: impact scan for files the map knows | impact_scan.py | test_impact_scan.py test_a_file_the_map_knows_shows_its_features_and_journeys; live scan of WelcomeScreen.tsx on main 6afada583 | PASS |
| still works: audit tools read the same format | impact.mjs unchanged (last commit a2ae3b7cc, 21 Nov 2026) | runs 49832751410 and 49851691638: "impact.json is up to date"; impact.json not in any map commit | PASS |
| still works: release gate on main | robot starts ci.yml on main after a rebase-and-land | run 49851445860 (ci.yml on main 6afada583): success, 16:51-17:26 UTC (row updated by the builder after the run finished; uat.md filled) | PASS |
| still works: legal data-flow test | system-map.yml writes only MAP_FILES | findings last changed f7497c896 (27 Nov 2026), in no map commit (git show --stat 6afada583); build check runs 49843147215 and 49832909432 success | PASS |
| still works: the OpenSpec guard's other checks | openspec_guard.py | test_openspec_guard.py whole file: 82 PASS lines, "RESULT: ALL PASS" | PASS |

## Notes on the rows

1. GAPS.md gives the gone count in total only; the per-area table has no gone column. The scenario's words ("in total
   and per app area") can be read either way; one gone entry today, so nothing is hidden.
2. The F-server-622 row and its journeys sit only in local commit 9fe615cf7, not on main. The new impact scan shows
   F-server-622 with "0 journeys: none listed" because impact.json is rebuilt only after the row lands. Its journey
   text says "Job 'map'", but the job in system-map.yml is named `refresh`.
3. The bash tests of the push step (local commit 9d5aba35b, same scripts and workflows as d739b601b on
   land/system-map-proofs) passed on Linux in job run 49846304318, but that branch's build check 49846304467 was still
   running (its "System map gap list tests" step already green). Neither 9d5aba35b nor 9fe615cf7 is on main yet.

## Not covered by any scenario, and risks

- Task 4.5 (regression) is unchecked in tasks.md; task 4.4 is this file. Main's build check on the landed map commit
  (run 49851445860) must finish green, and uat.md's placeholder {MAIN_CI_RESULT} must be filled, before the archive.
- The refusal's "first 3 files" cut (openspec_guard.py, `gaps[:3]` plus a "more" note) has no test: the guard tests
  name only 2 files.
- The run summary lists the first 20 files that need a person, with a pointer to GAPS.md for all 63; the dry-run
  scenario says "the files that need a person".
- No scheduled run has fired yet (first one Sunday 20 Dec 2026, 22:30 UTC). The Monday row rests on the same steps
  run by a robot start, plus the cron line.
- Design 3a: GitHub keeps one waiting run per concurrency group, so a third start while two are queued replaces the
  waiting one. The design accepts this (every run builds from the newest main); the "neither is cancelled" scenario
  holds for two starts.
- In real data, gymFirst.ts ranks the membership card's features first (it imports only shared words). The root
  layout ranks last as the spec asks; a person still picks the right feature (uat.md says so).
- Gate: proposal.md has no "Owner yes:" line; it says the task came from the main session. The project's rules ask
  for the owner's named yes in the Gate before build.
- docs/OWNER-INBOX.md in this worktree has an uncommitted line (F407 marked "Live", written 22:27 IST by another
  session, not by this verifier) while the release-gate run and two local commits are still open.

## After the fresh check (builder, 16 Dec 2026, 17:30 UTC)

- Release gate: run 49851445860 (ci.yml on main 6afada583) ended with success at 17:26 UTC. uat.md now says so, and
  tasks 4.4 and 4.5 are ticked.
- Note 2: the journey text of J-F-server-622-01 now says "Job 'refresh'", the job's real name.
- Note 1 and the run summary note: two scenarios now say what is built. "The gap list says how much the map knows":
  the gone count is in total, and the area table gives the first four counts. "A dry run shows the result and pushes
  nothing": the run summary lists the first 20 files that need a person, and GAPS.md lists all of them.
- The first-3 cut has a test now: "refuse: the refusal names the first 3 files in tasks.md order and counts the
  rest". The whole guard file: 85 cases, "RESULT: ALL PASS" (scratchpad guard-tests.log, 22:35 IST).
- Gate: an "Asked by:" line says where the build came from. His own "Owner yes:" words are not in this chat; the
  gate passes on its "No new design:" line (no screens).
- The F407 line in docs/OWNER-INBOX.md is the tracker row of this change, written by the builder.
- Two rows had no proof id the archive guard reads ("A plan finds a changed file in the gap list" and
  "The gap list says how much the map knows"). The builder added the job run that made GAPS.md (49832751410: "1,799
  app code files: 1,403 in the map, 333 linked, 63 need a person") and the gap list tests that cover them. The
  results were not changed.
