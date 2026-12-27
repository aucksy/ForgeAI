# Verify: plans-are-paperwork (card R-1076)

Fresh verifier (not the builder), 17 Dec 2026, on origin/main ba0977bfa (holds the landed commit f2468b09e).
Every proof below was re-checked by the verifier: the run logs were opened with `gh run view <id> --log`, the tests
were run locally (`python -m unittest test_ci_scope`: Ran 37 tests OK; `python -m unittest
test_phone_gate.PlansArePaperwork`: Ran 5 tests OK; `python -m unittest test_phone_gate`: Ran 78 tests OK), and the
guard was run from the repo root (`python scripts/ci/ci_scope.py --guard`: "52 named paths read, 0 not covered",
"0 top-level folders in neither list (R-1076)", exit 0). The live negative proofs of tasks 3.1 and 3.2 were run again
on ba0977bfa with a scratch index (nothing pushed): see rows R4-1, R4-5, R4-6 and R2-15.

## Summary

| Dimension    | Status |
|--------------|--------|
| Completeness | 16/17 tasks ticked (4.2 is this file); 4 of 4 requirements built |
| Correctness  | 4/4 requirements implemented; 32/32 scenarios proven (2 on tests while their live window is open) |
| Coherence    | design.md D1 to D14 followed (checked in the diff of f2468b09e) |

## Scenarios

| # | Scenario (exact title) | Built | Proof | Result |
|---|---|---|---|---|
| R1-1 | A plan push today makes waiting branches build again (his reported case, 17 Dec 2026) | yes (the "before" state it replaces) | docs/TIME-LOST/other-time-lost.md row with runs 49896572869, 49896562455, 49896550234 (49896572869 is a workflow_dispatch on land/phones-before-landing, 16 Dec 20:25 UTC); fail-before: test_ci_scope "FAILED (failures=5, errors=11)", PlansArePaperwork "FAILED (failures=4)" (card G3) | PASS: the old behaviour is logged and the new tests failed on it |
| R2-1 | A plan-only push to main is a light check | yes | ci.yml run 50078171431 (push B 64be90a41): "level=light: only paperwork; its code was checked by run 50057001007 (fae8b31ac3c1)"; jobs check, database, razorpay-test-mode skipped; tests test_a_plan_push_is_paper, test_a_plan_push_after_a_robot_landing_borrows_the_robots_check, Decide.test_notes_push_inherits_the_last_full_run | PASS: light, names the run it inherits, no heavy job ran (its inherit job was later cancelled by a newer push to main) |
| R2-2 | still works: the first plan push after a fast-forward landing | yes | land.yml run 50053364427: "land/c7a-paperwork: LANDED main 7ae8db8c7765 -> f2468b09ef52"; ci.yml run 50057001007 (push A fae8b31ac): "level=full: only paperwork, but since the last full run 50038254916 (7ae8db8c7765) code changed"; the next plan push borrowed it (50078171431) | PASS: full check as expected; the reason text differs from the spec's quote because main had an older full run, same behaviour |
| R2-3 | A pull-request run is never borrowed | yes | test_a_pull_request_run_is_never_borrowed; test_a_plan_push_after_a_robot_landing_borrows_the_robots_check asserts run 210 (pull_request) is never read; ci_scope.decide skips events other than push and workflow_dispatch | PASS |
| R2-4 | A plan push no longer re-tests waiting branches | yes | PaperDriftLands.test_the_robot_waits_for_main_instead_of_testing_again (decide("pass", ..., paper_drift, main_green) = "rebase_land"); test_a_plan_push_is_paper; land.yml run 50082163118: no "main moved on (code)" line for any branch with paperwork-only drift | PASS on tests and code; no live "LANDED ... main had moved only by paperwork" line yet (no green branch met a passed main tip) |
| R2-5 | A plan push while main's tip check is still running | yes | land.yml run 50082163118: "land/release-gate-per-test: wait (CI pass on 56741ad33856) phones: none needed", its drift since base fae8b31ac is docs/ and openspec/ only, no rebase, no CI started; land.yml run 50077942934 event workflow_run on main created 14:37:52Z, 2 s after ci.yml 50057001007 passed (14:37:50Z); tests test_a_running_check_is_waited_for, test_the_robot_waits_for_main_instead_of_testing_again | PASS |
| R2-6 | Two branches wait at one plan push | yes | test_a_second_branch_never_lands_untested_on_a_main_this_run_moved (after_move("rebase_land", m1, m2) = "rebase"); sweep() keeps start_main | PASS: live window open (until 24 Dec; did not happen by 17 Dec 15:20 UTC) |
| R2-7 | A fix-me list save with no build check of its own | yes | test_a_fix_list_save_with_no_check_is_green_when_the_commit_below_passed; land.main_check / fix_list_parent / walk_past | PASS: live window open (no fix-me save on main since the landing; watch until 18 Dec 12:49 UTC) |
| R2-8 | still works: a store-claims save is tested again | yes | test_only_the_fix_list_is_looked_past (walk_past(["docs/release/store-truth.json"]) is False); WALK_PAST holds only docs/qa/fix-me.json | PASS |
| R2-9 | still works: a red main is tested again | yes | test_a_red_check_is_not_green; hold_for_main("rebase", "no") = "rebase" | PASS |
| R2-10 | still works: a code commit below a paperwork tip | yes | test_any_other_commit_with_no_check_is_not_green | PASS |
| R2-11 | Red phones still show while main's check runs | yes | test_the_robot_waits_for_main_instead_of_testing_again (hold_for_main("phones_red", "wait") = "phones_red"); hold_for_main runs after gate_phones in land.state | PASS |
| R2-12 | A file moved from code into the notes is code | yes | test_a_plan_with_code_is_full (renamed apps/mobile/src/x.ts -> openspec/x.ts is full); land.state and fix_list_parent use `git diff --no-renames`; verifier's scratch repo: a move apps/mobile/src/x.ts -> docs/x.ts lists both names, and is_paper("apps/mobile/src/x.ts") is False | PASS |
| R2-13 | A plan with code is still code | yes | test_a_plan_with_code_is_full (tasks.md + scripts/ci/ci_scope.py = full); land.state needs all(ci_scope.is_paper(p)) for paper drift | PASS |
| R2-14 | A look-alike folder is code | yes | test_a_look_alike_folder_is_not_a_plan (openspecs/a.md, apps/openspec/a.ts, apps/mobile/src/openspec.ts = full) | PASS |
| R2-15 | A plan's .openspec.yaml goes straight to main | yes | verifier rerun of task 3.2 on ba0977bfa: direct-check with openspec/changes/plans-are-paperwork/.probe.yaml "exit 0"; with apps/mobile/src/zz-probe.ts "LANDING LOCK ..." "exit 2"; prepush_fast.paper_only([".openspec.yaml", "proposal.md" under openspec/changes/x]) = True | PASS |
| R2-16 | still works: docs, cards and top-level notes | yes | Classify.test_notes_and_cards_are_paper (docs/CLAUDE-NOTES.md, docs/changes/R-887.json, PROGRESS.md = paper) | PASS |
| R2-17 | still works: docs that code reads stay code | yes | Classify.test_docs_read_by_code_are_full (docs/legal/privacy.body.html); ci_scope.kind("docs/system-map/findings.jsonl") = "full" (READ_BY_CODE) | PASS |
| R2-18 | still works: the change key | yes | land.change_key leaves out ci_scope.is_paper paths, *.md, docs/ and openspec/ (unchanged by this change); test_land change-key tests (a docs push keeps the key) | PASS: no plan-specific key test, but the openspec/ filter is explicit in the code |
| R3-1 | A plan saved after the last phone run | yes | test_a_plan_after_the_tested_commit_needs_no_new_run (only_paperwork True for tasks.md added + config.yaml modified, with and without build_check) | PASS |
| R3-2 | A plan with app code still needs the runs | yes | same test: adding apps/mobile/src/lib/whatsNew.ts gives only_paperwork False | PASS |
| R3-3 | The planning rules file needs no whole run | yes | test_a_plan_asks_for_no_phone_run_at_release (release_scope.classify("openspec/config.yaml") = skip) | PASS |
| R3-4 | A plan about the watch asks for no whole run | yes | test_every_paperwork_folder_is_paperwork_in_every_list (openspec/specs/wear/spec.md = skip; apps/mobile/android/wear/src/x.kt = whole); classify returns "not shipped (notes or plans)" before the whole-run list | PASS |
| R3-5 | A plan push never cancels a running whole phone run | yes | qa_dispatch.cancel_refusal uses phone_gate.only_paperwork, which now counts openspec/ as paperwork (test_a_plan_after_the_tested_commit_needs_no_new_run); refusal text "REFUSED (R-927) ... only paperwork or phone-test files changed since" unchanged in qa_dispatch.py | PASS: through the shared only_paperwork path; no qa_dispatch test with a plan file |
| R3-6 | still works: what ships is never paperwork | yes | test_phone_gate test_what_ships_is_never_paperwork (AndroidManifest.xml, release-apk.yml); full test_phone_gate Ran 78 OK | PASS |
| R4-1 | A test that starts to read a plan is caught | yes | verifier rerun of task 3.1 on ba0977bfa: "::error::openspec/config.yaml is read by ['apps/dashboard/test/zz-plan-reader.test.ts'] but a push changing only it would skip the heavy checks...", "exit 1"; test_a_plan_read_by_code_and_not_listed_fails_the_guard | PASS |
| R4-2 | A walk over the plan folder is caught | yes | test_a_code_line_that_reads_a_plan_is_a_read (walk(join(ROOT, 'openspec')) gives "openspec/") | PASS |
| R4-3 | A comment that names a plan is not a read | yes | test_a_comment_that_names_a_plan_is_not_a_read (// see openspec/changes/plans-are-paperwork gives nothing) | PASS |
| R4-4 | A note at the end of a code line is not a read | yes | test_a_comment_that_names_a_plan_is_not_a_read (timeout-minutes note, trailing //, {/* */} give nothing; "cat openspec/config.yaml # print the rules" still a read) | PASS |
| R4-5 | A line that only cites a plan in a title | yes | verifier rerun of task 3.1: "::error::R-1076: a line above names a plan (openspec/). If it only cites the plan (a test title, a message), cite its card number (R-...) instead." | PASS |
| R4-6 | A new top-level folder must be sorted | yes | verifier rerun of task 3.1: "::error::newfolder/ is a top-level folder in neither PAPER_DIRS nor CODE_DIRS ...", "exit 1"; test_every_top_level_folder_is_sorted | PASS |
| R4-7 | still works: the guard on today's main | yes | guard on ba0977bfa: "52 named paths read, 0 not covered", "0 top-level folders in neither list (R-1076)", exit 0; CI run 50042666698 step "Build-check scope guard (R-887)" shows the same two lines | PASS |

## Notes (not failures)

- The build used branch `land/c7a-paperwork`, not `land/plans-are-paperwork` (tasks.md "Open from build"); same robot path.
- Light runs on main are often cancelled by the next push to main (50078171431, 50081756210). With the tip's run
  cancelled and the tip not a fix-me save, main_check says "no" and a waiting branch is tested again, as before this
  change. Not a regression; it limits the saving on busy days.
- Not from this change: land.yml runs 50077942934 and 50082163118 log HTTP 422 "Unexpected inputs provided: [key]"
  for land/r953-gallery and land/r1007-bell (their old qa-device.yml lacks the R-1067 input).

PASS 32, PARTIAL 0, FAIL 0
