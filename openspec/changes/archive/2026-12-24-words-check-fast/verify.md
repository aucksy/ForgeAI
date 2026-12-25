# Verify: words-check-fast

Checked by a fresh agent that did not build it, 24 Dec 2026, on main cc42d495e. Scripts only: no app screen, no picture.

## Where the proof comes from

- **Cloud:** CI run 51494304472, green, job `check` 159139368958. Its commit 3ec51fde9 differs from main cc42d495e in one
  file only, docs/qa/fix-me.json, so the scripts are the same. The log gives a count for each test file, not test names; the
  count is equal to the number of tests in the file on main: test_stale_flow_words 19, test_selector_check 31 (none skipped), test_step_reads 12,
  test_prepush_fast 72, test_tryout_results 13, test_tryout_results_rounds 14, all OK. `selector_check.py --all`: 548 flows, 0 missing, 1784 variant notes.
- **Scratch test:** one small file outside the repo, run once on the laptop by the checker, 5 tests OK in 83 s. It covers what the cloud log cannot show.
- **Step comparison:** the checker's own script, ci.yml at d289d159d^ (before) against cc42d495e (after).
- **tasks.md:** the numbers of the builder. The checker read them and did not measure them again.

## Every scenario

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | the same answer on three old commits | selector_check.py `main` 461, `_docs` 110; stale_flow_words.py `present` 364 | tasks.md 1.3 (builder's numbers, not measured again): same text and exit code on red 3d698da24 (exit 1, 3 missing) and green dc19f4292, a14222a25, b59d0e05f (exit 0). tasks.md 1.4: 0 different flows on the four trees. Looked up by the checker: CI run 50285620577 is at 3d698da24 and is red in this step | PASS |
| 2 | the fast reader cannot read a flow | selector_check.py `_docs` 110 | test_a_fast_reader_that_fails_hands_over_to_the_slow_one, test_the_slow_reader_says_what_is_wrong (same error text); cloud run 51494304472, 31 OK | PASS |
| 3 | a Python without the fast reader | selector_check.py `_docs` 110 | test_both_readers_find_the_same_ids (the C reader is taken away with a stand-in, more than 5 ids, same list); cloud run 51494304472, 31 OK | PASS |
| 4 | a phrase that only looks like it is there | stale_flow_words.py `present` 364 | test_four_words_in_the_wrong_order_are_refused; cloud run 51494304472, 19 OK | PASS |
| 5 | still works: three words that stand apart | stale_flow_words.py `present` 364 | test_three_words_that_stand_apart_still_pass; cloud run 51494304472, 19 OK | PASS |
| 6 | a phrase that many flows look for | stale_flow_words.py `present` 364 (`lru_cache`) | test_a_second_look_comes_from_the_memory (1 hit, 1 miss); cloud run 51494304472, 19 OK | PASS |
| 7 | a flow that only the slow reader refuses | selector_check.py `check` 259 (`fast_first` off for `.maestro/`); flow_scroll_lint.py `flow_findings`, `main` | test_a_flow_only_the_slow_reader_refuses_is_refused_by_the_scroll_lint and test_a_broken_iphone_flow_still_stops_here; cloud run 51494304472, 31 OK. Scratch test: the fast reader takes the tab text, the slow one refuses it, and the scroll lint's `main` prints "does not parse" and exits 1 | PASS |
| 8 | one read for the ids and the notes | selector_check.py `main` 493 and 496 | test_all_on_the_build_branch_exits_0 (a spy sees one `_read` call in a full `--all`); cloud run 51494304472, 31 OK | PASS |
| 9 | still works: a missing word is refused | selector_check.py `check` 259, `run` 445 | test_a_missing_word_inside_a_when_block_is_refused, test_an_iphone_flow_with_a_missing_word_is_refused; cloud run 51494304472, 31 OK. Scratch test: flow, line 3 and the word are named, exit 1, on an Android and an iPhone flow; a word that is there exits 0 | PASS |
| 10 | still works: a missing test id is refused | selector_check.py `check` 259, `run` 445 | test_template_start_is_a_prefix, test_nested_id_is_read, test_line_1093_and_no_other; cloud run 51494304472, 31 OK. Scratch test: a missing id and a missing exercise name are named with flow and line, exit 1, on an Android and an iPhone flow | PASS |
| 11 | still works: the notes of a word with two forms | selector_check.py `variants_of` 389, `notes` 407 | test_note_line (other form, condition, file and line), test_up_next_has_two_variants; cloud run 51494304472, 31 OK, and 1784 notes printed by `--all`. Same order: the printed text of row 1 is the same, and `--variants` on dc19f4292 too (tasks.md 1.3) | PASS |
| 12 | still works: the flows that use a word | selector_check.py `uses` 288 | test_uses_prints_only_the_flow_that_looks_for_it; cloud run 51494304472, 31 OK. `--uses "Up next"` same on dc19f4292 (tasks.md 1.3) | PASS |
| 13 | still works: every self-test still runs in the check job | ci.yml 213 and 230 | Step comparison: 27 lines before, 8 + 20 after; none lost, none twice in the whole job; the one new line is test_tryout_results_rounds (split off test_tryout_results, 13 + 14 = 27 tests); READS and `if:` equal to the old step in both; no other step changed. test_same_reads_same_if_and_no_line_twice; cloud run 51494304472, 12 OK. All 28 lines ran in the cloud job | PASS |
| 14 | a tools self-test that does not finish | prepush_fast.py `MUST_RUN` 76, `on_timeout` 363, `run_steps` 583 | test_the_tests_versus_code_check_is_a_must_run_quick_step (the new step has 600 s), test_a_slow_must_run_step_stops_the_push; cloud run 51494304472, 72 OK. Scratch test: a step with this name that passes its limit (set to 1 s) gives one problem and is not skipped, so the push stops | PASS |
| 15 | still works: self-tests are left out when no script changed | prepush_fast.py `script_for` 164, `self_tests_line` 386 | test_self_tests_are_dropped_when_no_script_changed; cloud run 51494304472, 72 OK. Scratch test: both step names print the line; in the real ci.yml 0 self-test lines run when no script changed, 7 and 20 when one did | PASS |
| 16 | a step uses more than half of its time | prepush_fast.py `near_limit` 371, `run_steps` 583 | test_a_step_that_comes_near_its_limit_says_so (301 of 600 s: name, seconds, limit), test_a_step_near_its_limit_prints_one_line_and_changes_no_answer (through `run_steps`); cloud run 51494304472, 72 OK | PASS |
| 17 | a step with time to spare | prepush_fast.py `near_limit` 371 | test_a_step_that_comes_near_its_limit_says_so (299 s: no line); cloud run 51494304472, 72 OK | PASS |

All 17 rows are PASS.

## Open, not a scenario

- tasks.md 4.1 has no tick: the laptop time of the tools step is not proven under the 300 s pass mark of design D3. The only push time written down is
  364 s, from before the second repair (words step: 88 s). The later 32 s and 45 s are of the two test files alone, not of the step.
