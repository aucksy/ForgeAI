# Tasks
## 1. Part A, landing robot (R-1293)
- [x] 1.1 only_red.py, land.py, flows_to_check.py --part-flows; test_only_red.py; wired in ci.yml and land.yml
- [x] 1.2 Replay on land/help-videos (runs 51764129910, 51764132048 and the iPhone runs of d5edab5e5; head fab5306f7)
- [x] 1.3 MAIN confirmed the rebase point in design.md
- [x] 1.4 Cards docs/changes/R-1293.json and R-1294.json; one line in docs/LANDING.md; the system-map row
- [x] 1.5 `scripts/ci/preview_parts_check.py`: a green owner part of an older commit counts, by only_red's rules; the
      refusal names only the parts that must run. Proof: test_preview_parts_check.py (24 tests, red first)
- [x] 1.8 `scripts/ci/only_red.py` check_only, `scripts/ci/land.py` files_naming: a check script that no phone run uses,
      or a code test, beside the repair is no change of the app. Reason: many repairs bring their lock in the same
      push. Proof: test_only_red.py, test_a_lock_or_a_code_test_beside_the_repair_is_the_same_app
- [x] 1.9 `scripts/ci/only_red.py` PLUS_FLOWS and TOOLS, `scripts/ci/flows_to_check.py` part_flows and flow_files,
      `scripts/ci/preview_parts_check.py` owner_profile: the iPhone Plus folder starts only its own part, a tool named
      like a test is a tool, a run with its own phone setting is no owner proof. Proof: test_only_red.py,
      test_preview_parts_check.py; read-only replay on land/help-videos 5aea79024: 4 of 125 Android parts and 1 iPhone
      name run again
- [ ] 1.6 Finish the family table: qa-autostart.yml, ci.yml, quick check, nightly
- [ ] 1.7 Fresh-eyes review done (review.md, 13 finds). Repairs and tests are written, NOT RUN: run test_only_red.py,
      test_land.py, test_flows_gate.py one at a time, mend, commit part A. Then land; read the first real repair in the robot's summary
- [x] 1.11 `scripts/ci/phone_gate.py` landing_runs, lane_runs, judge_ios: the whole round of a landing is a base round of the
      release check, when its commit is an ancestor of the release commit; what changed after it runs again. MAIN decided
      it in the night of 26 Dec 2026: a robot paper moved main while bafd26af6 was in its round, so the commit that lands
      is a join on top of the tested one, and the check would ask for one more whole round (about 2.5 hours) of the same
      app. Proof: test_phone_gate.py, 3 tests of Verdict and 1 of IosVerdict, red on the old code
- [x] 1.13 `scripts/ci/phone_gate.py` other_lines: finds 25 to 28 of review.md. Proof: test_phone_gate.py, 3 new tests, red
      on the old code. It lands with 1.11, before the release tag of 0.87.0
- [x] 1.14 `scripts/ci/phone_gate.py` CHECK_ITSELF, is_round_paperwork_path, paperwork_heads: this change lands on top of
      9d3bb1607, whose full round of 26 Dec 2026 ran on try/release-087; without this rule the change would drop that
      round. Proof: test_phone_gate.py, 2 tests of G5Review, the first red on the old code
- [x] 1.15 `scripts/ci/card_ready.py` PAGE_IS_OFF: R-1112 changed words in the test of "Muscles ready", a page that is
      switched off (R-372). Proof: test_release_items.py, test_the_flow_of_a_switched_off_page_is_no_lost_test
- [x] 1.16 `scripts/ci/phone_gate.py` OWN_SERVER_ONLY names u1422real and ufeedreal too (2 Jan 2027, no red run), and pack_runs
      gives each part of the small server its own run. Both parts refuse the live server, so no run could ever count: not
      for a test app, not for the release. Proof: test_phone_gate.py, 3 tests, red on the old code; one of them reads the
      runner, so a new part like these cannot be forgotten
## 2. Part B (R-1294), own commit, not started
- [x] 2.1 openspec/config.yaml, operations.apply.guidance: "Fix by family - find every other place with the same cause and
      fix it in the same change." becomes the sister-places line of the brief
- [x] 2.2 flows_to_check.gate(): the journeys question never fails a push (it is listed only); tests in test_flows_gate.py.
      Note: with "Phones-skip:" or on a release branch the robot does not run the journeys
- [x] 2.3 changed_words_guard.py (about lines 477-540 and 769, "Old tests read:"): a remark, never a refusal
- [x] 2.4 test_faults.id_problems(): also "a run id stands in two rows" (it already finds a number used twice);
      prepush_fast.id_clash calls it; one test each. Asked by MAIN on 25 Dec (red runs 51807391546, 51810159382).
      WARNING: `test_faults.py check` calls id_problems too, and run 51649544867 stands in TF-376 to TF-380 with five
      different faults. MAIN decides: are several rows for one run with different faults wrong? Else only a warning
