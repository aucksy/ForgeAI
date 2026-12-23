# Tasks (written for a medium-effort builder)

## 0. Before the build
- [x] 0.1 His answer on the must-pass list is in the Gate (23 Dec 2026, 08:08 IST).

## 1. End lines and the list (scripts, apps/mobile/qa)
- [x] 1.1 run-device-qa.sh: oldpart_begin / oldpart_end around each old part and uatc (D2); the SCAN lines (D5).
- [ ] 1.2 Journey XJ8 (D11) in run-journeys and apps/dashboard/e2e-live, first in a try-out round.
- [x] 1.3 must_pass.json and test_must_pass.py (D1).
- [ ] 1.4 Try-out on lab/: a, b, link, w, m, uf, ue, ub, ubk, ud, uh, uatc, inv, invf, longrest on both phones. Each prints one
      end line; one part is broken on purpose, and only that part is red.

## 2. The verdict (scripts/ci)
- [x] 2.1 Fail-first tests from real rounds: 51010032162 (only u1014 asked), 50950348325 (red then green: asks for a row,
      not a run), a piece with no scan line, a database find, journeys red, a touched watch part not run.
- [x] 2.2 phone_gate.py D2 to D6 and D10 for Android, then for the iPhone (judge_ios; ios.yml now prints one line for
      each green name and one for each crash report, so the first iPhone check needs runs made after this change).
- [x] 2.3 test_faults.py: `serious` on APP_BUG rows, `fix: "open:R-<n>"`.
- [ ] 2.4 nightly.py: the 3 extra iPhone runs (D7).
- [ ] 2.7 scripts/ci/not_working.py and its test (D13); the fields member_sees, phone, reach in test_faults.py; the F472 row;
      the last step of the nightly run; the `Go with known problems <version> [<code>]:` line in phone_gate.py (tests: missing, present, and
      present with a must-pass red, which still blocks).
- [ ] 2.10 Release items (D16): a function in card_ready.py gives the cards, their own flows and their bug rows; tests: a
      red own flow blocks, a red shared part does not, a reverted card is no item, an open bug row that names it blocks.
- [ ] 2.8 Trial ios-update (D14) and the kept simulator app; proof: it is red when the workout is deleted before the update.
- [ ] 2.9 The gate reads ci.yml's database job (D15); a test with that job red, and one with it skipped.
- [x] 2.5 Remove the code of D9 and its tests.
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

## Builder notes for 2.2 to 2.10 (decided on 23 Dec 2026 after reading the code; nothing of this is built yet)

- **Shape.** One `judge(sha)` per phone lane (default and owner) returns `blocks`, the runs to start, and `soft`: the
  reds that do not block, for not_working.py. It replaces nightly_lane, covered_by, ran_parts, upart_names,
  proved_parts, protected_*, red_attempts, run_red_flows, owner_recheck*, cover, parts_needed, unproven and the second
  wait loop in gate(). REPORT keeps its keys (`missing`, `partial`, `ci`): release_preflight reads them.
- **Read one log, one way** (round piece or partial run): green = UPART_GREEN and not UPART_RED; flaky = "FLAKY"; scan;
  OUTSIDE_LINE; NOT_FOUND. A green round is read too: its flaky lines and scan lines count.
- **No scan line, no "status outside" line, a cancelled or timed-out piece, or a piece that ran again**: every part of the
  piece is not proven and blocks, on the list or not. This also holds for an old green piece. The replay (2.6) of older
  rounds must add "[qa] SCAN CLEAN" to green pieces in the replay script only, never in phone_gate.py.
- **status outside not 0, scan clean**: every part again. **SCAN FOUND network or other**: the piece's must-pass and item
  parts are red, unless a CLOUD row names the run (then each part's own end line counts).
- **SCAN FOUND crash, anr, app_error**: clears only with a row that names the run, is not UNKNOWN, and has a `fix` commit
  that is in the release and not in the tested commit, plus a green run of every part of that piece on the release. An anr
  with a CLOUD row that says "SCAN FOUND anr" needs no fix, only that later green run.
- **A row names a part** when `runs` has the run id and `signature` or `what` has the part's name (for a name of 1 or 2
  letters: "part a"). A row for another part of the same round does not clear this one.
- **A partial run** proves each part with a green end line, also when another part made the run red. Titles with ", env "
  never count. One that passed after "Re-run failed jobs" needs a row for its must-pass and item parts.
- **Touched part off the list**: finished = the run named it, has its scan and "status outside" lines, and some
  "[qa] ... PART X" line that is not SKIPPED. Do not read the words of a red line.
- **Serious** APP_BUG row, open or with a fix that is not in the release: blocks. Row helpers are ready in test_faults.py:
  is_open, missing_words, BUG_WORDS.
- **Rows** come from origin/main after a `git fetch`; no rows at all = block ("the fault log could not be read"), or open
  bugs would be lost without a word.
- **Journeys**: the newest finished run on the lane or on a paperwork head must be green, and from the release when the
  changes reach a journey. Each red one, also when a later one is green, needs a row.
- **D6 is in release_scope.scope**: whatsNew.ts is in area "screens" today and a version-only app.json reaches flows
  through flows_to_check.report. Leave both files out of the file list there (the landing robot does not use scope()).
  Drop part "uat" from what is asked (286 flows list it, none runs only there).
- **D15**: walk first-parent ancestors for the newest ci.yml run whose `database` job was not skipped; it must be green,
  and `git diff --quiet <that commit> <release> -- supabase` must be clean. Unknown = block.
- **D13**: the tag message comes from the tag API (tag_commit). The morning list goes in nightly.py report()
  (red-flows.yml, 08:00 IST): when nightly.yml starts the runs, there is no result yet. red-flows.yml checks out one
  commit; it needs fetch-depth 0. The F472 row: `fix: "open:F472"`, `workflow: "none"`, `runs: []` (it has no card).
- **D16**: cards = card_check.release_scope(...)["code_ids"] minus dark_ok; flows = files_by_card + phone_parts_for.
  Nothing in card_check knows a revert today: a card is out when a later commit in the range says "This reverts commit
  <sha>" for each of its code commits. A flow no part runs, or an unreadable card = block.
- Users of phone_gate that must still work: fix_me, nightly, qa_dispatch, red_flows, card_ready, flows_to_check,
  land.py and test_release_speed.py (it replaces lane_runs and owner_recheck in its fake).
- **Known limit, to be named to him**: only the newest finished round is judged, so a rare crash of an earlier night that
  did not come back is seen only through its row (scan still refuses an unsorted red).
