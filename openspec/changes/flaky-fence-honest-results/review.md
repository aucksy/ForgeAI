# Critic review: flaky-fence-honest-results (goldfish-critic, 16 Dec 2026)

Result: 9 A, 6 B, 2 C. Every A and B is answered below; the plan was cut down so that nothing it adds can hide a real
bug or lock chats out. Decisions marked "Done in the plan" are in proposal.md, design.md, the spec and tasks.md.

## A findings and decisions

- **A1 iPhone second try could hide an intermittent app bug (TF-116, gym link lost at start, big iPhone); the iPhone
  release check never reads the fix list.** Decision: protected iPhone flows (no area, or a protected area or pattern:
  verify, sell, rest alert, Plus purchase) get NO second try; only other iPhone flows get one, and every pass on a
  second try is shown in the run summary as FLAKY. The fix list with limits for iPhone comes with change 4, where the
  release check reads it. Done in the plan.
- **A2 `overdue()` already exists in test_faults.py (used by land.py:231).** Decision: the new function is
  `overdue_unknowns()`; `overdue()` is untouched. Done in the plan.
- **A3 `fix_me.py record` is Android-only (qa-labels artifact, earlier reds on the same commit); new line formats would
  be filed as "part None" and count as protected.** Decision: this change does not touch fix_me.py, fix-me.yml or
  docs/qa/fix-me.json. Panel and iPhone second-try passes are reported in the run summary and as warnings. One fix
  list for every kind moves to change 4 (release check per test). Done in the plan.
- **A4 fix-me.yml concurrency and a main-only filter would drop Android records.** Decision: fix-me.yml is not
  touched (see A3). Done in the plan.
- **A5 panel money tests would get a retry.** Decision: the protected panel specs keep 0 retries: the specs ci.yml
  lines 523-526 name for sell, collect, cancel receipt, renew, import and erase run with `retries: 0` through a
  Playwright project of their own; all other specs get 1 retry in CI. Done in the plan.
- **A6 an iPhone reinstall breaks flows that need the flow before them (ios-r866-verify after new-person,
  r878-camera-b after the camera permission); `simctl uninstall booted` is unsafe with two simulators.** Decision: an
  iPhone do-not-retry list (`IOS_NO_RETRY` in ios.yml: ios-r866-verify, r878-camera-b and every protected flow); the
  reinstall uses the device id the wrapper already reads (line 702). Done in the plan.
- **A7 the verdict reads only "FAILED TWICE", so a skipped install or a time-out still shows "Every flow passed".**
  Decision: the verdict reads step outcomes (as the trial step does, lines 2095-2136): any flow step whose outcome is
  failure, and any skipped flow step after a failed setup step, turns the job red. Done in the plan.
- **A8 the journeys re-run cannot be built (no journey functions; J2-J4 depend on J1; sign-out runs before line 333;
  `status` holds other failures).** Decision: live journeys are out of this change. Their red hours are small (9 of 57
  hours); a safe re-run needs its own design. Done in the plan.
- **A9 the pre-push lock could lock chats out (fix-list entries never age out; two writers; no exemptions; stale
  copy).** Decision: the lock covers only fault-log rows with verdict UNKNOWN (a chat can always settle one by writing
  a verdict), reads `docs/qa/test-faults.jsonl` from origin/main after a fetch, and gives the same exemptions as
  land.py:232 (red-main fixes, release branches). Done in the plan.

## B findings and decisions

- 48 hours from a date-only field: "overdue" = dated 2 or more days before today (UTC). Done.
- ci.yml names each test file (lines 311-315): the two new test files are added to that list. Done.
- Task 1.4 needs two steps (run, then upload): the summary step only writes the summary and warnings; no upload
  is needed now (no ledger). Done.
- Test Lab: TEST-LAB-SETUP.md gains the TEST_LAB_READY step; job permissions keep `contents: read` beside
  `actions: write`; after `gh run cancel` the step waits and exits 1 so it can never end green; an empty result code
  is a failure, not "not tested". Done.
- 15 UNKNOWN rows on main, not 12 (TF-115 to TF-117 are dated 16 Dec): all are before 17 Dec, so none is overdue. Done.
- Task 2.4 "stop" against "stays red": a twice-failed flow with an app bug stays red and is written under "Open from
  build" for the planning chat to add a tracker row; the build goes on. Done.
- Picture collectors walk into try1/: the second-try evidence goes to `$RUNNER_TEMP/try1/`, outside the picture
  folders. Done.

## C findings (later)

- A real launch bug doubles an iPhone group's Mac time against the 330-minute limit: watch it in change 3.
- Journey re-runs leave test gyms on the live server: part of a later journeys design.
