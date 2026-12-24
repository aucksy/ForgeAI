# Tasks: f467-robot-gyms-go

Areas: supabase (one migration, one new test, small edits to the 0172 test and header), scripts (one CI check), .github (one
step), apps/mobile/qa (name refusal, store-picture rename, words), apps/hq (one comment, one log phrase), docs. Nothing heavy on the laptop: CI runs every test.

## 1. Database (supabase)

- [x] 1.1 supabase/tests/0174_robot_gyms_go.sql, written first, in the shape of supabase/tests/0172_remove_robot_gyms.sql
  (one do block, always ends in an error, "RESULT PASS (n checks)"; header says CI only). Checks: (1) the command text of
  cron job mettleup-robot-gyms, run with `execute`, deletes a robot gym made 7 h 1 min ago with its staff and member rows,
  keeps one made 6 h 59 min ago, and adds one hq_audit row whose detail codes hold its join code and whose reason is "Deleted 1
  fake gym made by our test robots"; (2) run again it deletes 0 and adds no audit row; (3) ages of
  59 minutes and null stop with AGE; (4) `hq_remove_robot_gyms(1, true)` still counts a robot gym made 2 hours ago;
  (5) `hq_gyms` answers isTest true for a robot gym made 1 minute ago and for a marked gym, false for a robot gym made 14 h 1 min
  ago, for "QA Fitness", for
  "QA UAT Gym" with owner phone 9000174001 and for "QA UAT Gym" with a mettleup_payments row, and isDemo true for a demo
  gym; (6) the hq_gyms text holds `(select public._robot_gym_ids(` once; (7) one active mettleup-robot-gyms job with
  schedule `20 3,9,15,21 * * *`, and mettleup-copy-trash-purge still `10 * * * *`, mettleup-fee-due-alerts still
  `0 4 * * *`; (8) grants: anon and authenticated refused on both functions, service_role allowed on the tool, one version of
  each in pg_proc; (9) ten neighbours, each 2 days old, named "QA UAT Gym" with owner 9876500001 unless said, each breaking one new
  rule, none matched by `_robot_gym_ids()`: plan 'pro' with billing and paid_until null; a crm_records member with phone 9000174002;
  a crm_records enquiry with 9000174003; rows with a 90001740xx phone in member_pending_phones, join_tickets, gym_self_joins,
  gym_phone_links and gym_page_asks; no staff row and no owner key; plus one positive: a robot gym whose register member has
  phone 9000000293 is matched. Serves the clean-up and HQ scenarios. Proof: fails before 1.2 (no such job), passes after, in the CI
  database job.
- [x] 1.2 supabase/migrations/0174_robot_gyms_go.sql: header in the 0172 style (why, what, how to undo per design D8, "NOT
  APPLIED LIVE until docs/release/live-db.json says so"), `set lock_timeout = '3s';`, then design D1, D2, D3 and D4 in
  that order, revokes and grants as in 0172 for the new signatures, `notify pgrst, 'reload schema';`. Proof: 1.1 passes
  in the CI database job; every older supabase test still passes.
- [x] 1.3 supabase/tests/0172_remove_robot_gyms.sql: check 6 signatures become `(int, boolean, interval)` and `(interval)`; check 4
  detail becomes `{deleted: 2, accessLogDeleted: 2, codes: 'T172R1,T172R2'}`; before check 1 every gym of this test without a staff row
  (T172 codes, the real gym, 3A9DE2) gets a gym_owner_keys row, so each neighbour still breaks only its own rule. The header of
  supabase/migrations/0172_remove_robot_gyms.sql gets the "REPLACED BY 0174" line. Proof: RESULT PASS in the CI database job.

## 2. The code check (scripts, .github)

- [x] 2.1 scripts/ci/test_test_gym_mark.py rewritten per design D5. The scan is a function that takes (file name, text,
  names, numbers) and returns the faults, so the tests can feed it samples. A maker line holds demo_start_gym or
  gym_create_online plus `rpc(`, `rpc `, `_rpc ` or `curl`; its literals are read from that line and the next 3: p_gym_name for
  gym_create_online, p_name for demo_start_gym, p_phone for both. Tests: the repo is clean; a sample with "QA Brand New Gym"
  fails; a sample with 9876599999 fails; a TRAINERS sample with 9876599999 fails; a maker with a variable name in an unknown file fails; `new-gym` and `make` with
  "QA Second Branch" return 1 with xj.rpc replaced by a function that fails the test when called; the known makers are found
  (ios.yml 8, qa_gyms.py, xj_server.py, run-device-qa.sh, run-store-shots.sh); the store demo is renamed; no name pattern in
  HQ, hq_purge_qa_gyms or qa_gyms.py. Proof: run on the laptop before 3.1 it fails naming xj_server.py and "QA Journey Gym";
  after 3.1 it passes.
- [x] 2.2 .github/workflows/ci.yml: the step is renamed "Test gyms use names and numbers the clean-up knows"; its comment says
  what D5 checks; READS becomes "scripts/ci/test_test_gym_mark.py apps/mobile/qa/ .github/workflows/
  apps/hq/public/logic.js supabase/migrations/". The old step name in scripts/ci/test_cloud_checks_guard_main.py line 40 changes to the new one
  (openspec/changes/faster-check/design.md belongs to another change and stays). Proof:
  scripts/ci/test_step_reads.py passes in CI.

## 3. Words that are now wrong (apps/mobile/qa, apps/hq)

- [x] 3.1 apps/mobile/qa/xj_server.py: ROBOT_GYM_NAMES and the refusal in `new-gym` (design D5 rule 1); the unused default name
  becomes "QA Journey Gym A". The mark_test_gym docstring and its
  "NOT MARKED" line end with "the server's clean-up deletes it within about 13 hours (0174)". Proof: 2.1 passes.
- [x] 3.2 apps/mobile/qa/qa_gyms.py: `make` refuses a name that is not in xj.ROBOT_GYM_NAMES; the "Deleting" part of the docstring says: "The server deletes every gym with a robot
  name and robot phone numbers once it is 7 hours old, 4 times a day (0174, _robot_gym_ids). A new gym name or owner number
  goes into those rules first. A test gym that must live longer needs another name." The comment in `make` and the two
  clean-up texts say "the server deletes them once 7 hours old". Proof: 2.1 passes; the journeys job's qa-gyms-left.txt shows
  the new words.
- [x] 3.3 apps/hq/public/logic.js: the comment above testKind adds "or by the database's robot-gym rules (0174)"; ACTIONS gets
  `remove_robot_gyms: 'Deleted fake gyms made by our test robots'`. It goes live with the next HQ deploy he asks for, not with this
  change. Proof: apps/hq/test/logic.test.mjs passes in CI, with one added line for these words.
- [x] 3.4 apps/mobile/qa/run-store-shots.sh: the rename of design D10 after `run_flow store-d`, in place of the mark line; the comment
  above it says why. Proof: 2.1 passes, which also reads the script with `bash -n` in CI.
- [x] 3.5 docs/launch/GYM-DELETE.md: under the "owner's yes, every time" line: "One exception: fake gyms made by our own test robots
  are deleted by the database 4 times a day (0174), with his standing yes of 23 Dec 2026." Proof: test by reading it back on main.

## 4. Land and live

- [x] 4.1 docs/changes: a new card with the next free R number (R-1126 when still free), lane full, iphone tag none, this
  change's files as its boundary. Proof: the card check passes in CI.
- [x] 4.2 Push to land/f467-robot-gyms and read the CI run: database, check, panel and journeys jobs green. A fresh reviewer
  reads the diff for a way to delete a real gym; every real finding is fixed. No Android or iPhone UAT with pictures: no app screen, word or phone test step changes; the journeys
  job of this run proves the tests still make their gyms. Proof: run id and review in review.md.
- [x] 4.3 Ask the owner for his yes naming the live database change 0174. Then, in the Supabase SQL editor (personal Chrome,
  project hdxzqbdiokjklnypfisq in the address): read the gym count and that 3A9DE2 and the real gym exist; count the "QA ..." gyms over 1 hour old
  that the new rules refuse (0 wanted, each one explained); read that the web database holds no connected payment company for a "QA ..." gym; run
  the file, time one hq_gyms call before and after, record it in
  docs/release/live-db.json and docs/qa/live-db-changes.txt. Proof: a dated live read of the job row, the two function
  signatures, their grants, and hq_gyms holding the new text.
- [x] 4.4 Live read after the first two timed runs: status and run time from cron.job_run_details for mettleup-robot-gyms (each under
  60 s), the number of gyms named "QA ..." over 14 hours old whatever the rules say (0 wanted, each one explained), both kept
  gyms there, and the number of hq_gyms rows with isTest false and a name starting "QA " (0). Proof: dated reads quoted in verify.md.
- [x] 4.5 Live read after the next 21:30 UTC copy: /backup/status lastRunOk true, with bytes and readMs from the KV status.
  Proof: dated read quoted in verify.md.

## 5. Records and closing

- [x] 5.1 docs/system-map/features.json: a new server feature "Robot test gyms are hidden on HQ and deleted once 7 hours old"
  naming 0172, 0174 and scripts/ci/test_test_gym_mark.py; F-server-323 and F-server-208 name 0174; F-server-505's name says it deletes gyms with the test
  mark, not gyms by name. Proof: the system map test
  passes in CI.
- [x] 5.2 docs/OWNER-INBOX.md row F467: "what done looks like" says what design D3 and D4 do; status follows the live reads.
  D:/Brain/Dev-Framework/gap-register.md: the row from the proposal's Root cause. D:/Brain/Dev-Framework/misses-log.md: the
  proposed stage fix on the morning yes list. Proof: the three rows exist (test by reading them back).
- [x] 5.3 F463 is archived (openspec/changes/archive/2026-12-23-f463-backup-in-time) and its task 6.3 points here. Proof: read
  back on main 23 Dec 2026.
- [x] 5.4 A fresh agent runs openspec-verify-change and writes verify.md with one row per scenario. Proof: PASS on every row.
- [x] 5.5 Archive on the latest origin/main and push. Proof: openspec/specs/test-gyms/spec.md is on main.

## Open from build
