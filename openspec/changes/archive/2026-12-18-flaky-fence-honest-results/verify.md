# Verify: flaky-fence-honest-results

Fresh verifier (not the builder), 17 Dec 2026. Branch land/flaky-fence at 7a7839b4a; first code commit 92bb66212 is on
origin/main. Each row was checked against the code on the branch and against the run logs, not the build notes.

Local unit tests (one file at a time, all OK): test_test_trust.py (6), test_ios_flow_lint.py (3), test_test_faults.py
(27), test_prepush_fast.py (29), test_land.py (58).

Runs read:
- CI 49940175395 (land/flaky-fence, 7a7839b4a): success. Job check 153925990422: "453 passed (20.0m)", 16 tests in
  project `[protected]` (money, desk, import, settings specs), 438 in `[panel]`, no "retry #1" line; step "Panel tests
  that passed on the second try" printed "Panel tests that passed on the second try: 0" (the report was found, not
  "No panel report"); test_test_trust.py and test_ios_flow_lint.py ran in the unit-test step.
- CI 49861256399 (92bb66212): success (builder's run, same step).
- iPhone whole run 49861271417 (92bb66212, attempt 6 latest): gym 153843353303, join 153843354902, workout
  153843453845, plus 153843468751: "Every flow ran and passed (second tries: 0 FLAKY lines)". Launch 153843350785
  (attempt 6): red, "ios-rest-alert-denied is on the do-not-retry list (IOS_NO_RETRY): no second try", Verdict
  "- FAILED: ios-rest-alert (step rest_alert_flows), log maestro-ios-rest-alert*.log". Plus 153704094170 (attempt 2):
  red, "plus-life is on the do-not-retry list (IOS_NO_RETRY): no second try", Verdict "- FAILED: ios-r899-plus (step
  r899_plus), log maestro-r899-*.log". No job printed "failed on its first try", FLAKY or FAILED TWICE.
- iPhone trial 49925314281 (f55f519dd, contains the TF-119 fix 704564d2d): success, checks (launch) and (workout).
- Test Lab dispatch 49861281182 (92bb66212): job robo skipped.

| Scenario | Built (file and what) | Proof | Verdict |
|---|---|---|---|
| An unprotected panel test fails once and then passes | `apps/dashboard/playwright.config.mjs`: project `panel` with `retries: process.env.CI ? 1 : 0` and the CI json reporter; `scripts/ci/playwright_flaky.py` prints `::warning::FLAKY <file> > <title>` and writes FLAKY lines to the step summary; `.github/workflows/ci.yml` step "Panel tests that passed on the second try" (`if: always()`). No `failOnFlakyTests`, so a flaky pass keeps the step green | test_test_trust.py `test_one_flaky_line_for_one_flaky_test`, `test_panel_project_retries_once_in_ci_only`, `test_json_reporter`; CI 49940175395 read the real report ("...: 0"). No live flake has happened yet | PASS |
| A protected panel test fails once | `playwright.config.mjs`: project `protected` (`**/money.spec.mjs`, `**/desk.spec.mjs`, `**/import.spec.mjs`, `**/settings.spec.mjs`) with `retries: 0`; `panel` ignores the same files | test_test_trust.py `test_protected_project_never_retries`; CI 49940175395 ran 16 tests as `[protected]` | PASS |
| An unprotected iPhone flow fails once and then passes after a reinstall | `.github/workflows/ios.yml` `maestro` wrapper (lines 709-788): keeps the driver-start retry; other red exits of a flow matching no IOS_NO_RETRY pattern move log, Maestro output and new pictures to `$RUNNER_TEMP/try1/<flow>/`, `simctl uninstall`/`install` on the wrapper's device with the bundle id from app.json, run once more, print `FLAKY <flow>` (also to flaky-lines.txt) or `FAILED TWICE <flow>` | Task 6.4a (17 Dec 2026, added after this verify): iPhone trial 49966409343 job 154028212357: "ios-first-screens failed on its first try ... installing the app again and trying once more", "FAILED TWICE ios-first-screens", then ios-save-to-gallery passed on the same simulator (nothing cascaded). The pass-on-second-try path ("FLAKY", flaky-lines.txt, try1 listing, uninstall then install) proven by the local wrapper run with fake tools (tasks.md 6.4a (a)) | PASS |
| A protected iPhone flow fails once | `ios.yml` flows env `IOS_NO_RETRY` (line 406); wrapper matches name with and without `ios-` and prints "is on the do-not-retry list" | 49861271417 launch 153843350785 (ios-rest-alert-denied, no second try, job red) and plus attempt 2 153704094170 (plus-life, no second try, job red); test_ios_flow_lint.py `test_ios_yml_keeps_the_do_not_retry_list` | PASS |
| A unit test fails | No retry in `apps/mobile/vitest.config.ts` or the CI vitest call (grep "retry": none); design decision 10 keeps unit tests at one run | Config read; CI 49940175395 unit steps run once | PASS |
| A flow fails in a whole run | `ios.yml` step "Verdict (every flow)" (lines 2214-2298), `if: always()`: a flow step with outcome failure writes "- FAILED: <flow> (step <id>), log <log>" to the summary and exits 1; row `gate_qr|ios-gate-qr|maestro-gateqr.log` present; all 23 flow step ids and 10 setup ids exist | 49861271417 launch 153843350785 and plus 153704094170: jobs red and named the flow and log. ios-gate-qr itself did not fail in any run (see Gaps: the scenario text) | PASS |
| The flows never ran | Verdict step: a setup step (`maestro` = "Install Maestro", and 9 others) with outcome failure prints "Setup step(s) failed: <ids>. The flows after them did not run." and each flow of the group not success prints "- DID NOT RUN"; exits 1 | G6 trial 18 Dec 2026: iPhone trial 50236211739 (throwaway branch trial/g6-flows-never-ran, "Install Maestro" made to exit 1, only=ios-first-screens), job 154951525492 "checks (launch)": Verdict printed "Setup step(s) failed: maestro. The flows after them did not run." and "- DID NOT RUN: ios-first-screens (step first_screens, skipped), log maestro.log", exit 1, job red. Branch deleted | PASS |
| An unexplained red is 2 days old | `scripts/ci/test_faults.py` `overdue_unknowns`; `scripts/ci/prepush_fast.py` `unknown_hold` called in `check_push` after the fetch of origin/main, reading the fault log from `refs/remotes/origin/main`; exact refusal text | test_prepush_fast.py `UnexplainedRedsStopPushes.test_refused` (row dated 2026-12-17, today 2026-12-19, land/ and main); test_test_faults.py `test_two_days_ago_is_overdue_yesterday_is_not` | PASS |
| The push settles the row | `unknown_hold` returns None when `docs/qa/test-faults.jsonl` is in the pushed files | test_prepush_fast.py `test_allowed_when_the_fault_log_changes` | PASS |
| An unexplained red is 1 day old | `overdue_unknowns` counts only rows dated 2+ days before today | test_test_faults.py `test_two_days_ago_is_overdue_yesterday_is_not` (TF-102 dated 18th not overdue on 19th); test_prepush_fast.py `test_allowed_when_nothing_is_overdue` | PASS |
| An old unexplained red from before the change | `UNKNOWN_RULE_START = "2026-12-17"` | test_test_faults.py `test_before_the_rule_never_overdue` | PASS |
| Still works: a push with nothing overdue | `check_push` continues to the quick steps when `unknown_hold` is None; a broken fault log never traps the push (ValueError caught) | test_prepush_fast.py `test_allowed_when_nothing_is_overdue`, `test_allowed_for_other_branches`, `test_allowed_when_exempt`, and the 24 older cases still pass (29 OK) | PASS |
| Test Lab without its setup | `.github/workflows/test-lab.yml` job `robo` `if: (...) && vars.TEST_LAB_READY == 'true'`; "Not set up yet" step and every `HAS_KEY` removed; permissions contents read, actions write | Test Lab dispatch 49861281182: robo skipped | PASS |
| Test Lab runs but cannot test | `test-lab.yml` step "Not tested" (`if: always()` and code not 0 or 10): "Not tested: <code and meaning>" to the summary (15, 18, 19, empty, other), `gh run cancel`, `sleep 60`, `exit 1`; `docs/uat/TEST-LAB-SETUP.md` gains the TEST_LAB_READY step | G6 trials 18 Dec 2026 (TEST_LAB_READY true). (a) Gcloud code: run 50241950553 (throwaway branch trial/g6-testlab-not-tested gives gcloud a text file), job 154956409493: "Matrix ... failed during validation", summary "Not tested: 1: gcloud stopped with this code", "Request to cancel workflow ... submitted", step exit 1, run cancelled: PASS. (b) No result code: run 50236215987 on main (tag v0.0.0-g6-missing-apk), job 154937758959: "Which release" failed ("release not found"), Report "stopped (code )", but step "Not tested" was SKIPPED: no "Not tested" line, no cancel; the run ended red only because the earlier step failed. Cause: in a GitHub expression a missing step output is null, and null compared with '0' turns both to the number 0, so `steps.run.outputs.code != '0'` is false. Fixed by d86f87d50 (land/r1066-testlab-notested, CI 50243010623): the condition is now `always() && (steps.run.outcome != 'success' || (code != '0' && code != '10'))`, kept by scripts/ci/test_workflow_missing_output.py (fails on the old text). Re-run of (b): run 50246280622 on main d86f87d50, job 154970603135: "Which release" failed ("release not found"), step "Not tested" ran: "Not tested: no result code: the robot crawl did not finish (an earlier step stopped it)", "Request to cancel workflow 50246280622 submitted", exit 1, run cancelled. Codes 15, 18, 19 not run (Google decides them; same case branch as (a)) | PASS (was FAIL in run 50236215987) |
| An iPhone flow uses airplane mode | `scripts/ci/test_ios_flow_lint.py`: setAirplaneMode, toggleAirplaneMode, `- back`, `pressKey: back` (any case) in `apps/mobile/qa/ios-*.yaml` and `.maestro/ios/*.yaml`, naming file:line and step | test_ios_flow_lint.py `test_sample_bad_flow_fails`, `test_todays_ios_flows_pass` (local OK; CI 49940175395) | PASS |
| Still works: a branch whose panel tests pass the first time lands as before | `scripts/ci/land.py` not changed by this change (its later edits are R-1067); CI stays green when nothing retries | CI 49940175395 green with 453 passed and 0 second tries; test_land.py 58 OK. The robot's own landing is task 6.5 (after this verify) | PASS |
| Still works: laptop runs keep 0 retries | `panel` retries are `process.env.CI ? 1 : 0`; `apps/dashboard/e2e-live/live.config.mjs` keeps `retries: 0` | test_test_trust.py `test_panel_project_retries_once_in_ci_only`, `test_live_journeys_keep_0_retries` | PASS |
| Still works: an iPhone flow that passes the first time runs once and its job stays green | Wrapper adds nothing on a 0 exit; Verdict prints "Every flow ran and passed" and exits 0 | 49861271417 gym, join, workout, plus: "Every flow ran and passed (second tries: 0 FLAKY lines)"; trial 49925314281 green | PASS |
| Still works: the landing robot's owed-lock hold works as before | `test_faults.overdue()` unchanged (92bb66212 only adds `overdue_unknowns`); land.py not touched by this change | test_test_faults.py 27 OK; test_land.py `OwedLocks...` cases (58 OK) | PASS |
| Still works: the Android release build is not touched | `.github/workflows/release-apk.yml` not in 92bb66212 or any later branch commit; test-lab.yml skipped while TEST_LAB_READY is not true | `git log origin/main~1..HEAD -- .github/workflows/release-apk.yml`: none; Test Lab 49861281182 skipped | PASS |

Count (18 Dec 2026, after the R-1066 Test Lab fix and re-run 50246280622): 20 PASS, 0 FAIL, 0 NOT PROVEN. After the first G6 trials: 19 PASS, 1 FAIL, 0 NOT PROVEN. Before the trials: 18 PASS, 0 FAIL, 2 NOT PROVEN. Row "An unprotected iPhone flow fails once
and then passes after a reinstall" moved from NOT PROVEN to PASS by task 6.4a (run 49966409343).

## Tasks

19 of 21 ticked. Open: 6.4 (this file) and 6.5 (landing, after verify). Fault-log work of 2.5 is present: TF-119
(WRONG_TEST, run 49861271417) in `docs/qa/test-faults.jsonl` and `docs/TIME-LOST/time-lost-to-faulty-tests.md`; the
plus-life cloud red in `docs/TIME-LOST/other-time-lost.md`.

## Gaps

1. CLOSED by task 6.4a (iPhone trial 49966409343, local wrapper run). Was: NOT PROVEN, iPhone second try (wrapper): the most complex new code (file moves to try1, reinstall, re-run, FLAKY
   and FAILED TWICE lines, flaky-lines.txt read by the Verdict) has never run. Proof: one ios.yml trial on
   land/flaky-fence with a throwaway unprotected flow that fails on its first try only (for example it fails when a
   marker file is absent and writes the marker), then read FLAKY in the log, the try1 folder listing and the Verdict
   count.
2. CLOSED by iPhone trial 50236211739 (18 Dec 2026). Was: NOT PROVEN, "The flows never ran": the setup-failure branch of the Verdict has not run. Low risk (simple shell).
   Proof: a trial where a setup step is made to fail (or accept the code read and say so in the archive).
3. CLOSED by fix d86f87d50 and re-run 50246280622 (PASS, 18 Dec 2026). Was: FAIL (run 50236215987), Test Lab "Not tested" with no result code: the step is skipped (see the row).
   Fix for a follow-up change (code, via land/): make the step's condition `always() && (steps.run.outcome != 'success'
   || (steps.run.outputs.code != '0' && steps.run.outputs.code != '10'))`, then re-run trial (b) (dispatch on main with a
   tag that has no release). The gcloud-code case passed (run 50241950553). Was: NOT PROVEN, Test Lab "Not tested": cannot run until the owner sets TEST_LAB_READY (by design). Proof comes with the
   first real Test Lab run.
4. FIXED in the 6.4a commit (the WHEN line now says ios-gate-qr gets one try). Was: WARNING, spec wording: scenario "A flow fails in a whole run" says ios-gate-qr fails "on both tries", but
   ios-gate-qr matches `*gate*` in IOS_NO_RETRY and gets no second try. The code is right; fix the scenario text (for
   example "fails in the gym job") before archive.
5. WARNING, protected panel list: `owner-sell.spec.mjs` (sell with discount, above list price) and
   `collections.spec.mjs` (money totals, Excel) are money specs but sit in project `panel` and get a second try. The
   build followed the plan's list (the ci.yml journeys); whether these two belong in `protected` is a plan decision.
   A pass on their retry is still shown as FLAKY with a warning, so nothing is silent.
6. SUGGESTION: the whole of `desk.spec.mjs` is protected (J6-J8 enquiries, expenses, check-in as well as J9 import),
   wider than the plan's "import"; safe direction, noted in the config comment only for J9.
7. Note: the TF-119 fix (704564d2d) also lengthens the Android twin wait (`apps/mobile/qa/sub-inuse-close.yaml`, 2 s to
   5 s). The iPhone side is proven (trial 49925314281); no Android qa-device run on this branch shows the Android flows
   that use it. Low risk (a longer wait only).
8. WARNING, fault-log fix id: TF-119 in `docs/qa/test-faults.jsonl` (and tasks.md 6.2) names fix commit `9610b07ec`,
   which is not on land/flaky-fence (rewritten); the same change is on the branch as `704564d2d` (no difference in
   `apps/mobile/qa`). Once the branch lands, the named commit will not be on main. Point the row at the commit that
   lands. DONE 18 Dec 2026: TF-119 and TF-120 now name 9ff3b0185 (the commit that landed); they named fc2c4ebc7.

## Next step: the trial that closes G6 (added 18 Dec 2026, after landing)

Card R-1066 gate G6 stays open until the 2 NOT PROVEN rows above are proven by a run. The change landed on main
(robot run 50230720270, main 9ff3b0185; first main CI 50231443147 green), so the trial runs on its own throwaway branch
cut from main, never landed.

1. "The flows never ran": on a throwaway branch, make one setup step of one iPhone group fail on purpose (for example
   the "Install Maestro" step exits 1 at its start). Run that one group. Proof: the Verdict step prints
   "Setup step(s) failed: maestro. The flows after them did not run.", lists each flow of the group as "- DID NOT RUN",
   and exits 1. Delete the branch after.
2. Test Lab "Not tested": runs only after the owner sets TEST_LAB_READY (docs/uat/TEST-LAB-SETUP.md). Then dispatch
   test-lab.yml once with a test that cannot start (for example a missing test APK), so Test Lab ends with a code
   other than 0 or 10. Proof: the summary shows "Not tested: <code and meaning>", the run cancels, and the step exits 1.

When both runs are read, write their run ids in the rows above, change NOT PROVEN to PASS, and fill G6 on the card.

### Result of the trials (18 Dec 2026)

1. "The flows never ran": PASS, iPhone trial 50236211739. Branch trial/g6-flows-never-ran deleted.
2. Test Lab "Not tested": gcloud-code case PASS (run 50241950553, cancelled as designed; branch
   trial/g6-testlab-not-tested deleted). No-result-code case FAIL (run 50236215987): a real bug in the step's condition
   (gap 3). G6 stays open until the follow-up fix lands and trial (b) is re-run and passes (the "Not tested" line shows
   and the run cancels). No member, release or tag was touched.
3. Follow-up (18 Dec 2026): fix d86f87d50 landed (CI 50243010623 green); trial (b) re-run on main, run 50246280622:
   "Not tested: no result code ..." shown, run cancelled, step exit 1: PASS. No throwaway branch was needed (dispatch on
   main with tag v0.0.0-g6-missing-apk). All 20 rows PASS; G6 can be filled on the card (main chat).
