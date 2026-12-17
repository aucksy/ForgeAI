# Verify map: fix-list-records (R-1070)

One row per "#### Scenario" of specs/fix-list/spec.md (16 scenarios, 16 rows).

| Scenario | Proven by |
|---|---|
| an artifact download is redirected to the file store | test_qa_label.py KeyStaysOnGitHub.test_the_key_never_follows_a_redirect_to_another_host, test_api_downloads_through_that_handler |
| a redirect on GitHub itself (still works) | test_qa_label.py KeyStaysOnGitHub.test_the_key_never_follows_a_redirect_to_another_host (the api.github.com redirect keeps the key) |
| the labels of the run cannot be read | test_fix_me.py RealLabels.test_a_read_that_failed_ends_the_job_red_and_names_the_run, test_the_fix_me_job_ends_red_when_a_record_fails_and_never_drops_a_run; test_qa_label.py KeyStaysOnGitHub.test_a_strict_read_never_returns_nothing |
| an older red run on the same commit cannot be read | test_fix_me.py RealLabels.test_an_older_red_run_it_cannot_read_is_named_and_the_rest_is_kept |
| a cut download | test_qa_label.py KeyStaysOnGitHub.test_a_broken_download_is_a_read_error_and_the_newest_labels_are_read |
| a run with no labels (still works) | test_fix_me.py RealLabels.test_a_run_with_no_labels_says_so_and_records_nothing; task 3.1 proof |
| a second-try pass from the runner | test_fix_me.py RealLabels.test_flow_named_reads_the_runner_and_label_forms, test_a_real_second_try_pass_is_kept |
| an information-only check is red | test_fix_me.py RealLabels.test_information_only_checks_are_never_red_flows |
| a part fails on a shell check and passes on its second try | test_fix_me.py RealLabels.test_the_runner_names_only_this_parts_first_try |
| a red run with a crash row (still works) | test_phone_gate.py test_a_red_run_with_no_readable_flow_is_unknown_not_empty; test_fix_me.py RealLabels.test_a_red_row_that_names_no_flow_keeps_the_red_flows_unknown |
| a red nightly with an unnamed red row | test_fix_me.py RealLabels.test_a_red_night_with_an_unnamed_red_row_gives_no_green_night |
| two green runs read the same red run | test_fix_me.py RealLabels.test_one_red_run_is_counted_once |
| a re-run after a cloud fault | test_fix_me.py RealLabels.test_a_cloud_broken_piece_never_counts_against_a_flow |
| a real run with a second-try pass | task 1.4 proof (replay of run 49051917125); test_fix_me.py RealLabels.test_record_keeps_what_the_labels_show_and_says_what_it_read |
| three phone runs finish within a minute | test_fix_me.py RealLabels.test_the_fix_me_job_ends_red_when_a_record_fails_and_never_drops_a_run (no concurrency group); task 3.1 proof |
| the back-fill after landing | test_fix_me.py RealLabels.test_backfill_records_every_finished_run_oldest_first; task 3.2 proof |
