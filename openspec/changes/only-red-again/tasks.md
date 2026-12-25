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
- [x] 1.6 Finish the family table (26 Dec 2026). Each place that can start tests again:
      | Place | What it starts again | Verdict |
      |---|---|---|
      | land.py, preview_parts_check.py | only the red and the touched parts | done (1.1, 1.5) |
      | qa-cloud-retry.yml (`scripts/ci/qa_label.py` cloud_retry) | the whole group of a red part, over 2 hours | repaired in 1.10 |
      | qa-autostart.yml | after a landing the parts of the changed flows, up to 12; a new version: both rounds | nobody waits for it |
      | nightly.yml | both rounds on main, never the same commit two times | wanted: it finds old wrong tests |
      | ci.yml and the quick check | every code check, 3 to 25 minutes, no phone | short; `gh run rerun --failed` runs the red job only |
      | phone_gate.py (release) | the unproven and the touched parts since the newest whole round on main | a landing round does not count there: see 1.11 |
- [x] 1.10 `scripts/ci/only_red.py` small_try and judge, `scripts/ci/qa_label.py` cloud_retry: the second try of a red landing
      run is a small run of its red parts with the same landing key; its greens keep their pass; no third try. Case: run
      51804350916, one red part (u728), its group of 2 hours 34 minutes started again by itself. Since 18 Dec 2026 a second
      try on land/ turned 6 rounds green and left 6 red, so it stays. Proof: test_only_red.py, test_qa_label.py
- [ ] 1.11 (MAIN decides) phone_gate.lane_runs: may the whole round of a landing count as the base round of a release,
      when its commit is an ancestor? Today each release needs one more whole round on main after the last app landing
- [ ] 1.7 Fresh-eyes review done (review.md, 13 finds). Repairs and tests are written, NOT RUN: run test_only_red.py,
      test_land.py, test_flows_gate.py one at a time, mend, commit part A. Then land; read the first real repair in the robot's summary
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
