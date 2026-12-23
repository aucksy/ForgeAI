# Tasks (written for a medium-effort builder)

## 0. Before the build
- [x] 0.1 His answer on the must-pass list is in the Gate (23 Dec 2026, 08:08 IST).

## 1. End lines and the list (scripts, apps/mobile/qa)
- [x] 1.1 run-device-qa.sh: oldpart_begin / oldpart_end around each old part and uatc (D2); the SCAN lines (D5).
- [ ] 1.2 Journey XJ8 (D11) in run-journeys and apps/dashboard/e2e-live, first in a try-out round.
- [ ] 1.3 must_pass.json and test_must_pass.py (D1).
- [ ] 1.4 Try-out on lab/: a, b, link, w, m, uf, ue, ub, ubk, ud, uh, uatc, inv, invf, longrest on both phones. Each prints one
      end line; one part is broken on purpose, and only that part is red.

## 2. The verdict (scripts/ci)
- [ ] 2.1 Fail-first tests from real rounds: 51010032162 (only u1014 asked), 50950348325 (red then green: asks for a row,
      not a run), a piece with no scan line, a database find, journeys red, a touched watch part not run.
- [ ] 2.2 phone_gate.py D2 to D6 and D10 for Android; then the same functions in ios_gate.
- [ ] 2.3 test_faults.py: `serious` on APP_BUG rows, `fix: "open:R-<n>"`.
- [ ] 2.4 nightly.py: the 3 extra iPhone runs (D7).
- [ ] 2.7 scripts/ci/not_working.py and its test (D13); the fields member_sees, phone, reach in test_faults.py; the F472 row;
      the last step of the nightly run; the `Go with known problems:` line in phone_gate.py (tests: missing, present, and
      present with a must-pass red, which still blocks).
- [ ] 2.10 Release items (D16): a function in card_ready.py gives the cards, their own flows and their bug rows; tests: a
      red own flow blocks, a red shared part does not, a reverted card is no item, an open bug row that names it blocks.
- [ ] 2.8 Trial ios-update (D14) and the kept simulator app; proof: it is red when the workout is deleted before the update.
- [ ] 2.9 The gate reads ci.yml's database job (D15); a test with that job red, and one with it skipped.
- [ ] 2.5 Remove the code of D9 and its tests.
- [ ] 2.6 Replay each row of the design's bug table, and run old and new check on the last 6 release commits side by
      side (verify.md). A real app bug outside the last table row that the new check lets through = stop and report.

## 3. The release run (.github)
- [ ] 3.1 ci.yml runs the watch unit tests, test_release_checks and test_update_proof; green on main once.
- [ ] 3.2 release-apk.yml: D8. A test reads the workflow: publish needs phone-gate and build.
- [ ] 3.3 update_proof.py: D12, with a test where the workout is missing and one where the app is not running.

## 4. Proof
- [ ] 4.1 A practice release check on a night commit: the time from start to verdict, written in verify.md. More than 90
      minutes for the whole release = stop and report.
- [ ] 4.2 The release playbook and docs/LANDING.md get the new rule; the old text goes out in the same push.
