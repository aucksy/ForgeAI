# Verify map: fixlist-per-kind (R-1075)

One row per "#### Scenario" of specs/fix-list-kinds/spec.md (40 scenarios, 40 rows). Test names: test_fix_me.py
classes PerKind, KindReaders, KindRecords; test_phone_gate.py class FixListKinds; test_deploy_gate.py class
PanelFixList.

| Scenario | Proven by |
|---|---|
| still works: the Android record after a phone-test run | test_fix_me.py (every class of change 5 runs unchanged: RealLabels and the rest); PerKind.test_rows_written_before_this_change_are_android |
| still works: the Android words at the release | PerKind.test_the_android_words_stay_the_same; FixListKinds.test_the_android_release_reads_only_the_android_part |
| rows written before this change | PerKind.test_rows_written_before_this_change_are_android; test_release_speed.py OK (task 1.3) |
| the same flow file on two platforms | PerKind.test_the_same_flow_file_on_two_platforms_counts_apart |
| an unprotected iPhone flow passes on its second try | PerKind.test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days |
| a robot trial on a land/ branch | KindRecords.test_only_main_and_land_branches_are_read; task 1.4 replay (land/ iPhone runs) |
| a protected iPhone flow passes on its second try | PerKind.test_an_iphone_flow_is_protected_by_the_same_area_map_as_android; KindRecords.test_an_iphone_run_records_its_flaky_flow_and_counts_green_groups |
| a protected iPhone flow is flaky twice in 7 days | PerKind.test_an_iphone_flow_is_protected_by_the_same_area_map_as_android (iPhone block; no Android block) |
| the build job failed | KindRecords.test_an_iphone_run_whose_build_failed_is_read_and_changes_nothing; task 1.4 replay (run 50024339001) |
| a group was cancelled before it started | KindRecords.test_a_group_cancelled_before_it_started_is_skipped |
| the verdict line and the FLAKY lines disagree | KindRecords.test_a_group_whose_verdict_and_flaky_lines_disagree_stops_the_read |
| a log cannot be read | KindRecords.test_a_log_it_cannot_read_names_the_run |
| a panel test passes on its second try on main | KindReaders.test_the_panel_reader_reads_the_real_lines, test_the_panel_reader_reads_what_playwright_flaky_prints |
| the admin journeys run in three jobs | KindRecords.test_a_build_check_in_three_parts_records_flaky_tests_and_green_days |
| still works: the one-job layout of today | KindRecords.test_the_old_one_job_layout_is_read_too; task 1.4 replay (build checks on main) |
| a light build check | KindRecords.test_a_light_build_check_is_read_and_changes_nothing; task 1.4 replay |
| the panel count does not match | KindRecords.test_a_panel_count_that_does_not_match_stops_the_read |
| a run on another branch | KindRecords.test_only_main_and_land_branches_are_read |
| a re-run of a run | KindRecords.test_only_main_and_land_branches_are_read (try 2 read as "40.2"); PerKind.test_a_new_flaky_run_clears_the_green_days (the same run read again keeps the green days) |
| five green days | PerKind.test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days |
| two green runs on one day | PerKind.test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days |
| a run that started before the last FLAKY run | PerKind.test_an_unprotected_iphone_flow_joins_the_list_and_leaves_after_five_green_days |
| flaky again | PerKind.test_a_new_flaky_run_clears_the_green_days |
| red or re-run admin journeys | KindRecords.test_red_or_rerun_admin_journeys_give_no_green_day |
| still works: Android nights | PerKind.test_phone_nights_never_touch_iphone_or_panel_rows |
| a run started by the workflow key | KindRecords.test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read; task 3.2 (scheduled sweep log) |
| a run the sweep cannot read | KindRecords.test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read (unread kept, report line) |
| two jobs push at once | KindRecords.test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed (reset to origin/main before each sweep try; no concurrency group) |
| an iPhone run from before the second-try lines | KindRecords.test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read (asks from 2026-12-17) |
| still works: landing while the sweep commits | KindRecords.test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed (ci_scope.is_paper); test_land.py test_green_main_moved_by_paper_lands_after_rebase |
| still works: change 7b's start of the record job | task 1.3 ("edited .github/workflows/fix-me.yml") and task 1.5; design.md Appendix A (both orders) |
| a flaky panel test never stops the app release | PerKind.test_a_flaky_panel_test_never_blocks_the_app_release; PanelFixList.test_only_an_old_panel_entry_stops_the_panel_deploy |
| an old iPhone entry stops TestFlight only | FixListKinds.test_testflight_reads_only_the_iphone_part, test_an_old_iphone_entry_stops_the_testflight_upload; PerKind.test_each_release_check_reads_only_its_own_kind |
| the stop says the way out | FixListKinds.test_testflight_reads_only_the_iphone_part; PanelFixList.test_only_an_old_panel_entry_stops_the_panel_deploy |
| the iPhone part shows its protected reds | PerKind.test_the_report_shows_protected_iphone_reds_and_runs_not_read |
| a new panel entry | PanelFixList.test_a_new_panel_entry_shows_but_does_not_stop_the_deploy |
| the panel deploy cannot read the list | PanelFixList.test_a_list_it_cannot_read_stops_the_deploy |
| still works: the TestFlight upload with no iPhone entry | FixListKinds.test_an_old_iphone_entry_stops_the_testflight_upload (first half), test_testflight_reads_only_the_iphone_part |
| still works: hq and gate deploys | PanelFixList.test_only_the_panel_deploy_reads_the_fix_list_from_origin_main |
| the other side: who is told | FixListKinds.test_testflight_reads_only_the_iphone_part (the "::error::iPhone: " line); PanelFixList.test_only_an_old_panel_entry_stops_the_panel_deploy; task 3.3 |
