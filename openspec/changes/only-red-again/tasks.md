# Tasks
## 1. Part A, landing robot (R-1293)
- [x] 1.1 only_red.py, land.py, flows_to_check.py --part-flows; test_only_red.py; wired in ci.yml and land.yml
- [x] 1.2 Replay on land/help-videos (runs 51764129910, 51764132048 and the iPhone runs of d5edab5e5; head fab5306f7)
- [x] 1.3 MAIN confirmed the rebase point in design.md
- [x] 1.4 Cards docs/changes/R-1293.json and R-1294.json; one line in docs/LANDING.md; the system-map row
- [ ] 1.5 preview_parts_check.py: accept a green owner part of an older commit with only_red's rules (now: same commit)
- [ ] 1.6 Finish the family table: qa-autostart.yml, ci.yml, quick check, nightly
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
