# Design: landing-train (F406 change 11, R-1091)

## Serious find (design step, 18 Dec 2026)

The re-run robot reads each red job's log with `label_log` (scripts/ci/qa_label.py). Its pattern for the piece's own
label lines is `\[label\] (APP BUG|WRONG TEST|CLOUD MACHINE|UNKNOWN) (\S+): (.*)`. The crash scan's rows have the
flow name "crash scan" (two words; also "crash report"), so the line "[label] APP BUG crash scan: CAUGHT ERROR
(UATPICS): ..." never matches (checked with python on 18 Dec 2026: no match). Such a job falls through to UNKNOWN.
Today this is harmless, because only an all-CLOUD red re-runs. Under decision G, an UNKNOWN red on a land/ branch
re-runs: a real app bug found only by the crash scan (F408's "database call rejected" line) would re-run by itself.
That breaks G's own guard ("an app-bug red never re-runs"). Fix in this change (part G2 below): the flow name becomes
`(.+?)` and a test feeds the real F408 line. Without this fix G must not ship.

Second serious find (goldfish-critic, 18 Dec 2026, review.md finding 1): G said "nothing is hidden", but the fix-me
list never records journeys runs and records iPhone runs only for in-job retries, read by a 2-hour sweep whose timer
fires about 4% of the time. Journeys hit the live server, so a real fault only journeys catch could re-run green and
land with no trace. Answer: G covers Android phone runs (qa-device.yml) only; iPhone (ios.yml) and journeys
(qa-journeys.yml) keep today's rule (only cloud-machine reds re-run). Part H starts the fix-me sweep at the end of
each iPhone run.

## Context

Measured and read on 18 Dec 2026 (planning helpers 1 to 6; run data from gh, times UTC):
- F408 took 17 h 07 m from push to main. The time went to fallback reds, reds waiting for a person, a sleeping robot
  (1 h 31 m) and a cancel with no name (about 1 h 13 m). Proposal "Why" has the run ids.
- The app line (apps/mobile/src/cloud/address.ts, routedFetch's `fail`): `[ForgeErr] our server address ${p} failed
  (${why}); ${next} for 10 minutes`. why: "no answer", "no answer in 10 s" or "answer <n> without the gym server's
  stamp". next: the other address or "Supabase's own". logcat shows it as a ReactNativeJS warning with the message in
  single quotes, so the apostrophe can read `Supabase\'s own`.
- The scan (apps/mobile/qa/qa_report.py `scan`) runs once per test piece, at the end of run-device-qa.sh (and in
  qa_failfast), after every part's part-*.xml and timeline.txt are written. So a part's pass or fail is known inside
  the scan.
- Main moved during planning: change 10 (machine-wait) landed as 42f602a53; land/flaky-fence landed, and its fallback
  row TF-124 is TF-136 on main (CLOUD, run 50012002281). TF-121 (APP_BUG, run 49940420957) is on main. Main's highest
  fault id is TF-137; so is every land/ branch's (read 18 Dec 2026). The new row's id is computed when the task runs.
- Line numbers below are from main at 42f602a53. Each place is named by its quoted text; find it by that text.

## Decisions

### C. The exact allow rule (apps/mobile/qa/qa_report.py)

Industry practice: filter a known, harmless error by its exact message, never by its tag, and keep counting it
(Sentry inbound filters: https://docs.sentry.io/concepts/data-management/filtering/). A known non-failing check is
reported apart and never fails the run (pytest xfail: https://docs.pytest.org/en/stable/how-to/skipping.html).

- New module constants next to JS_SWALLOWED:
  - `OUR_SB = r"https://(?:app\.mettleup\.fit|forgeai\.aakashpahuja\.in)/sb"`
  - `SERVER_FALLBACK = re.compile(r"ReactNativeJS.*'\[ForgeErr\] our server address " + OUR_SB + r" failed \(no answer(?: in 10 s)?\); (?:" + OUR_SB + r"|Supabase\\?'s own) for 10 minutes'")`
  - `FALLBACK_EVENTS_MAX = 2`, `FALLBACK_GAP_S = 5`.
- `result_of` moves out of `summary` to module level as `part_result(out, part, results=None, timeline=None)`, same
  body (P2's halves, "PART X FAILED", "[qa] X ... FAILED"). `summary` calls it. A part counts as passed only when it
  returns exactly "passed"; "no result file" is not passed.
- In `scan`'s line loop, a new branch right after the EXPECTED branch and before the crash checks: when the log is a
  part log, the line is erring, `SERVER_FALLBACK.search(l)` holds on that line itself, and the part passed: keep
  `(part, time, line)` in `fallbacks`, add the line's key to `fallback_keys`, write nothing to findings, `continue`.
  Every allowed line must itself match the fallback pattern (critic 2 finding 8): there is no "allowed heads" set and
  no head clause, so a different [ForgeErr] line with the same millisecond, process id and tag is never let through.
  Negative test: a part log holding a fallback line and, at the same millisecond, pid and tag, a different [ForgeErr]
  error: the fallback line is allowed, the other stays "CAUGHT ERROR (<part>): <line>". In a failed part the line
  falls through and stays "CAUGHT ERROR (<part>): <line>" (the labeller then shows it as an INFO row, see C.4).
- A line's key is (time, process id, text): time = its first 18 characters (`MM-DD HH:MM:SS.fff`), process id = the
  first whole number after the time (logcat's default threadtime format `MM-DD HH:MM:SS.fff  PID  TID L tag: msg`,
  used by both the part logs and the final logcat), text = the line after ENTRY_HEAD, `.strip()`. A line with no
  readable time or process id has no key.
- The EXPECTED branch also adds each excused line's key to `excused_keys`.
- Part logs are read before the final logcat (the final one is appended last, as now). For the final logcat, a line
  that is erring and is not a crash, native crash or ANR line: when its key is in `fallback_keys`, it becomes the
  warning "EXCUSED IN ITS PART (final logcat): <line>", is not a finding, and is kept in `fallbacks` as an event line
  (critic finding 5: the same time, process and text is the same moment, so it never adds an event a part already
  counted, and no line is excused by its text alone); when its key is in `excused_keys`, the same warning, no event.
  A line with no key, or with a key no part holds, stays a finding as now ("CAUGHT ERROR (final logcat): <line>"): a
  fallback outside every part's own log is never excused.
- Canceled fetches (critic 2 finding 4): an allowed line whose text contains `Fetch request has been canceled` is
  allowed and listed in scan.txt but never counts toward the outage limit (all 8 real lines seen so far end that
  way). Only the other allowed lines make events. Tests: the 8 real lines give 0 counted events and pass; 3
  non-canceled events more than 5 s apart give "SERVER OR NETWORK DOWN?".
- Events: over the distinct keys in `fallbacks` (part lines and final-logcat lines) whose line is not a canceled
  fetch. Time parsed as year 2000; when
  the piece holds both "12-" and "01-" times, January lines get year 2001. Sort; a line more than 5 s after the
  previous allowed line starts a new event. More than 2 events: one finding
  `SERVER OR NETWORK DOWN? (<part of the 3rd event>): <n> server fallback events in this test piece (at most 2
  allowed): <first line of the 3rd event>`.
- scan.txt order: the scanned line, the findings or clean line, then every allowed line in full (never cut at 20):
  `[qa]   SERVER FALLBACK (<part>): <line>` and `[qa]   EXCUSED IN ITS PART (final logcat): <line>` under the header
  `[qa] Server fallbacks: <n> (the app moved to its next address)`, or the single line `[qa] Server fallbacks: 0`;
  then the JS warnings as now. n counts SERVER FALLBACK lines only. The header line then adds
  `; <c> canceled fetches (not counted); <e> counted events (at most 2)`. The header lines start with one space after
  "[qa]", so the labeller's 3-space finding reader never reads them; they sit after the findings header, and the
  labeller reads findings only under "CRASH / ANR / JS-ERROR SCAN".
- The docstring of `expected_errors` and line 6 of apps/mobile/test/lib/qaExpectedErrors.test.ts change "the same line
  in the final logcat still fails" to "the same line in the final logcat still fails, unless a part's own log excused
  the same moment (same time, process id and text)". That test's own case has no part log, so it still passes.
- Part names (critic finding 10): `part_of(path, out)` returns the same name `parts()` gives: the first folder of the
  path relative to `out`, without its "part-" start, upper-cased (part-br-welcome/... gives "BR-WELCOME", as
  part-br-welcome.xml does in `parts()`). Today's `part-([a-z0-9]+)` gives "BR", so `part_result` would read the
  wrong part. Test: a fallback line in a part log under part-br-welcome, with a passed part-br-welcome.xml and a
  failed part-br.xml: the line is allowed.
- C is safe on its own and does not lean on the outage alarm (critic finding 5). That alarm's timer fires rarely (6
  of 180 due on 17-18 Dec); fixing it (F442) is in his backlog by his words "Put the outage alarm to backlog. We'll
  think about it." This change does not build it.
- iPhone runs: unchanged (the simulator check reads only crashes).
- Review fix 2 (part 10, 18 Dec 2026): only a canceled line that says "(no answer)" is skipped from the count; a
  "(no answer in 10 s)" line (the app's own timeout) always counts, canceled or not.

### C.4 to C.6. The labeller (scripts/ci/qa_label.py)

- INFO: in `label_dir`'s flow loop, a failed flow whose path's first folder starts with `info-` goes to `res["info"]`
  (a list of rows) and to `labelled`, never to `rows`. `markdown` adds one line per INFO row:
  `**INFO** (information only, never fails the run): <flow>: <why>`. `label_dir` returns `info` too.
- Fallback line in a failed part (critic 2 finding 3): a scan row whose why is "CAUGHT ERROR (<part>): <line>" where
  `<line>` matches qa_label's copy of the SERVER_FALLBACK pattern is its own row kind: it goes to `res["info"]` with
  why `INFO: server fallback line in a failed part (not the cause): <line>`, never to `rows`. It is never WRONG
  TEST, never a time-lost row and never a reason to re-run; the part's own failed flow row still decides the label.
  Final-log copy (check 3 finding 1): in the scan, a final-log line whose time, process id and text match a failed
  part's fallback finding is written "CAUGHT ERROR (final logcat, copy of <part>): <line>" and becomes the same INFO
  row. A final-log fallback line that matches no failed part's finding stays "CAUGHT ERROR (final logcat)" and APP
  BUG. Task 2.2 tests both.
- SCAN_FIND gains `SERVER OR NETWORK DOWN\?`. Such a row is UNKNOWN (not APP BUG), and its why ends with
  `; check app.mettleup.fit, then re-run: gh run rerun <id> --failed` (`<id>` stays literal: the
  piece does not know its run id; the robot's red line names it). SCAN_FIND's trailing `\b` becomes `(?!\w)`
  (build answer, 18 Dec 2026): `\b` never matches after the "?" of "DOWN?" when a space follows; every existing
  alternative ends in a word character, so for them `(?!\w)` behaves exactly like `\b`.
- Known faulty lines (critic finding 6): a new function `known_faulty(rows, log_rows)` called at the end of
  `label_dir` and of `label_job`, before sorting. It touches only rows whose why starts with "CAUGHT ERROR"; a CRASH,
  NATIVE CRASH, ANR or any other row is never relabelled, and rows from failed parts are skipped (critic 2 finding 3:
  a fallback line there is an INFO row, above). `log_rows` = MAIN's fault log, never the branch's (a branch
  could add a line that hides its own bug): `main_fault_rows()` runs `git fetch --quiet --no-tags --depth=1 origin
  main` (in a full clone, where `git rev-parse --is-shallow-repository` says false, without `--depth=1`, so the clone
  never turns shallow), then `git show FETCH_HEAD:docs/qa/test-faults.jsonl` (critic 2 finding 7: no refspec, so
  no ref update can be refused; works in a sparse or shallow checkout; read once, cached). Any failure, or a broken file, = no rows: nothing is relabelled and
  the summary gains `Known faulty lines: main's fault log could not be read; no row was relabelled.` For each CAUGHT
  ERROR row, the first fault row in file order whose verdict is WRONG_TEST or CHECKER, that has a "line" field with no
  `line_problems`, and whose `re.search(line, row["why"])` matches, turns the row into label WRONG TEST, why `known
  faulty test: <id>: <old why>`. A pattern with problems is skipped here (the fault-log check reports it).
- `line_problems(line)` in scripts/ci/test_faults.py, shared by the fault-log check and `known_faulty` (qa_label
  imports it). A "line" pattern is refused when: it does not compile ("line must be a valid Python pattern"); it does
  not start with `CAUGHT ERROR` ("line must start with CAUGHT ERROR: only caught-error rows can be relabelled"); it
  holds fewer than 20 plain characters once `.*?`, `.+?`, `.*`, `.+`, `\S+`, `\S*`, `\w+` and `[^)]*` are removed
  ("line is too broad: at least 20 plain characters"); or it matches any line of
  scripts/ci/fixtures/real_app_errors.txt ("line also matches a real app error: <that line>"). That file keeps at
  least 6 real rows in the labeller's why form: a CRASH (FATAL EXCEPTION), a NATIVE CRASH (Fatal signal 11), an ANR,
  a JS TypeError CAUGHT ERROR, F408's "database call rejected" CAUGHT ERROR line, and a CAUGHT ERROR whose server
  address is not ours (`our server address https://example.invalid/sb failed (no answer)`). The TF-138 line passes
  all four checks (test); `.*`, `CAUGHT ERROR .*` and a pattern matching the F408 line are refused (tests).
- Review fix 1 (part 10, 18 Dec 2026): `known_faulty` runs only in `label_dir`, no longer in `label_job`; a job log
  is read by the labels its run printed (a second APP BUG line in the same job is never hidden).

### F. The fault row (docs/qa/test-faults.jsonl, scripts/ci/test_faults.py)

- CAUSES gains `"test-flags-designed-app-line": "a phone-test scan rule failed a line the app writes by design (the
  server fallback); lock: the exact allow line and its test"`, added to TEST_CAUSES.
- `row_problems`: a row with a "line" field gets every message of `line_problems(line)` (C.4 to C.6).
- The row: id = `next_number(taken_rows())` (TF-138 if nothing else lands first), date 2026-12-17, workflow
  qa-device.yml, runs [49940420957, 50012002281, 50036724269, 50036727912, 50056730557], verdict WRONG_TEST, cause
  test-flags-designed-app-line, line `CAUGHT ERROR \([^)]*\): .*'\[ForgeErr\] our server address https://(app\.mettleup\.fit|forgeai\.aakashpahuja\.in)/sb failed \(no answer`,
  fix = C's code commit, lock = C's test commit, run_minutes from `test_faults.py minutes`. It shares run
  50012002281 with TF-136 and 49940420957 with TF-121; `same_fault` treats a shared run as one fault only for a
  number clash, and TF-138 is a number nobody holds, so `check` stays clean.
- One time-lost row in docs/TIME-LOST/time-lost-to-faulty-tests.md, same commit.

### G. Re-run once by itself on land/ branches (qa_label.py, qa-cloud-retry.yml, land.py)

Industry practice: re-run a failed job by itself only for chosen failure kinds, a set number of times (GitLab
`retry:when`: https://docs.gitlab.com/ci/yaml/#retry); a test that fails then passes on the same commit is flagged
flaky, never hidden (Trunk pass-on-retry: https://docs.trunk.io/flaky-tests/detection).

- Scope (critic finding 1, serious): G covers Android phone runs only, qa-device.yml on a land/ branch. iPhone
  (ios.yml) and journeys (qa-journeys.yml) keep today's rule everywhere: only an all-CLOUD MACHINE red re-runs. The
  fix-me list records every Android red-then-green (fix-me.yml's workflow_run and tell-robot), but no journeys run
  and only in-job iPhone retries, so a re-run there could hide a real fault. Two journeys runs at once (critic
  finding 3) is covered by the same answer.
- G1. `should_rerun(labels, attempt, conclusion, newer, branch="", workflow="", unread=False)`: attempt 1, conclusion
  "failure", not newer, not unread, and then: when `branch` starts "land/" and `workflow` is "qa-device.yml", no
  label is APP BUG (an empty list counts); otherwise labels not empty and all CLOUD MACHINE (as now). `cloud_retry`
  passes `run.get("head_branch", "")`, the file name of `run.get("path", "")` and `unread`.
- G1a. Unreadable log (critic finding 4): `job_log` returns None (not "") when the log cannot be read. `cloud_retry`
  sets `unread` when any red job's log is None, and that job's row is UNKNOWN with why `log could not be read: no
  automatic re-run`. An unread log never re-runs, on any branch (today an empty log reads UNKNOWN, which re-runs on no
  branch, so other branches see no change).
- G1b. Newer run (critic finding 2): GitHub keeps one waiting run per concurrency group, so re-running an old run can
  cancel the newer push's waiting run; the robot counts that as a cancel with no name, and the 2nd makes PHONES RED
  with no fault. On a land/ branch, `newer` is true when another run of the same workflow on the same branch was
  created after this run and either (a) its "[land <key>]" change key differs from this run's, or (b) its title with
  the "[land <key>]" tail removed equals this run's (same profile, same parts). Today's same-title rule misses (a),
  because robot titles carry the key. The other profile's run of the same key (default against owner) is not newer:
  both must stay free to re-run. Other branches keep the same-title rule. A list that cannot be read counts as newer
  (as now).
- G1c. Canary: a canary red that is not all CLOUD MACHINE cancels its whole run (qa-device.yml "A red canary stops the
  round"), so the run's conclusion is "cancelled" and G never fires; a person re-runs it (`gh run rerun <id>
  --failed`). A cloud-only canary red already lets the round run on and is re-run by today's rule.
- G2. `label_log`: the label-line pattern becomes `\[label\] (APP BUG|WRONG TEST|CLOUD MACHINE|UNKNOWN) (.+?): (.*)`
  (the serious find). The `[qa] WHY` pattern stays.
- G3. `cloud_retry` reasons, in this order: "log could not be read: no automatic re-run"; "an APP BUG row: a crash
  that passes once is still a bug"; "not the first attempt"; "a newer run started (a later run of the same kind, or
  one for a newer change key)"; "the run was not 'failure' (cancelled? a red canary stops its round: re-run it by
  hand)"; "not this repository's own dispatch, schedule or push"; outside G's scope: "a red job is not the cloud
  machine (only Android phone runs on land/ branches re-run other reds)" or "no red job". The started line on land/
  reads "**Re-run
  started** (land/ branch: no red job is an app bug). Only the failed and cancelled jobs run again; green jobs and
  the build are kept. Attempt 1 stays red in the record; a part that turns green is listed as flaky."
- G4. qa-cloud-retry.yml header comment: the land/ rule for Android phone runs only; the rule for iPhone, journeys
  and other branches; "an app bug never re-runs"; "an unread log never re-runs"; "every Android red-then-green goes
  on the fix-me list". No trigger, condition or permission changes.
- G5. land.py `phone_line`: an item whose result is "wait" with run_attempt 2 or more shows `<id>: re-running its red
  jobs by itself (attempt <n>) (run <run id>)` when the run's `triggering_actor.login` is `github-actions[bot]`, else
  `<id>: re-running its red jobs (attempt <n>, started by <login>) (run <run id>)` (critic flag 3, changed).
- G6 (impact scan, tasks step): qa-cloud-retry.yml checks out only scripts/ci (sparse). `known_faulty` reads main's
  fault log with `git show` (C.4 to C.6), which works in that sparse checkout, so the checkout needs no change and the
  re-run robot reads the same known faulty lines as the run's own labeller. Labels for G do not change from this
  (WRONG TEST and APP BUG crash-scan rows are read from the piece's own "[label]" lines); only the summary's words
  match the run's.
- Timing: the red run's end starts qa-cloud-retry (workflow_run, or the tell-robot job for robot-started runs); its
  wait step allows 300 s; the job is limited to 15 minutes. So the re-run starts within 900 s of the red.
- Change 10's limit: phone_gate.RERUN_RUNS (now 6) packs the release gate's partial re-runs into new runs. G uses
  GitHub's re-run of the same run's failed jobs. G does not count against that limit and the limit does not touch G.
  Change 10's driver-death retry happens inside a run, before any red.

### D. The robot wakes itself (land.py, land.yml, new land-rearm.yml)

Industry practice: a controller re-queues itself after a set time while work waits, instead of trusting an outside
timer (Kubernetes controller-runtime, `Result.RequeueAfter`:
https://pkg.go.dev/sigs.k8s.io/controller-runtime/pkg/reconcile#Result). GitHub says scheduled runs can be delayed or
dropped under load (https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows#schedule);
here they fired about 4% of the time.

- `sweep` keeps a list `waits` of (branch, why) built from each branch's final action `a`:
  - "wait" -> why "CI or main's check is going"; "kick" or "retry" -> "ci.yml started";
  - "rebase" or "rebase_land" -> "rebased, CI started", unless `do_rebase` hit a conflict (it sets `st["conflict"] =
    True` in its CONFLICT branch) or deleted the branch;
  - "phones_wait" -> "phone tests going or due" when any item's result is wait, missing or retry, or the plan was
    put off (`ph["later"]`); only items cancelled with a name -> nothing;
  - "land" whose push failed ("main moved while landing") -> "main moved while landing";
  - a branch whose state could not be read (`sweep`'s "could not read its state" line) -> "its state could not be
    read" (found while applying the review: such a branch is not in `states`, so it would never re-arm);
  - review fix 4 (part 10, 18 Dec 2026): a sweep whose only waits are such branches counts toward the same 6-in-a-row
    stop (a `::warning::` annotation the next runs read back; land.yml gains `checks: read`);
  - red, phones_red, held, paused -> nothing (a person moves them; G's re-run end wakes the robot by itself; the pause
    file's removal wakes it through land-rearm.yml's push trigger, below).
- One exact place records each branch's wait (critic finding 11): in `sweep`'s action loop, the line right after `a, b
  = after_move(st["action"], start_main, main_sha), st["branch"]` opens `try:`, the rest of the loop body (the
  phone-start block, the `if dry or a in ("wait", "paused", "held", "phones_wait"):` branch with its `continue`, and
  the existing `try/except LandError`) moves inside it, and its `finally:` runs `if not dry: note_wait(waits, b, a,
  st)`. A `finally` runs after `continue`, after a normal end and while a LandError rises, so every branch the loop
  reached is recorded, and the LandError path records before it raises. `note_wait` is pure (the bullet list above;
  unit tests per action).
- `write_rearm(waits)` writes `$RUNNER_TEMP/land-rearm.json`: `{"wanted": bool, "why": "<branch>: <why>; ...",
  "sleep_minutes": 28}`. It is called in one place only: after the action loop, right before the last
  `write_summary`. A dry sweep writes nothing. A robot error (critic 2 finding 1: a LandError, or any other error)
  writes NO wait file: the `except LandError` block calls `write_summary` and raises as now, never `write_rearm`.
  Writing the file there would hold only the branches reached before the error, so the younger branches would never
  re-arm and a "nothing waits" file would put the robot to sleep. A run that ended in error is a sweep that did not
  finish.
- New command `land.py rearm` (no count input; critic 2 finding 6, the count is worked out from the robot's own
  previous runs, so every wake, not only the re-arm chain, sees it):
  - no file -> the sweep did not finish (the self-test failed, the sweep failed, or a robot error). `n` = 1 + the
    number of consecutive most recent earlier land.yml runs (GET `actions/workflows/land.yml/runs`, newest first,
    this run left out, runs with no step "Arm the next sweep (land-train D)" such as dry runs skipped) whose "Land
    what is green" step result is not success; the count stops at the first run whose "Land what is green" step
    result is success. When earlier runs cannot be read: print a warning, keep the count so far, and re-arm as
    below. When `n` is 6 or more (critic finding 8): no dispatch; print `::warning::The landing
    robot did not finish 6 sweeps in a row; re-arming stopped. Look at the step "Robot self-test (seconds)" or "Land
    what is green" of run <GITHUB_RUN_ID>. A push to a land/ branch or the end of a test run wakes it again.` and
    write the same line to $GITHUB_STEP_SUMMARY; exit 0. Below 6: wanted, why "the sweep did not finish (<n> in a
    row)", printed in the step log, and dispatched.
  - wanted -> dispatch land-rearm.yml on main with inputs `armed_by` = GITHUB_RUN_ID and `sleep_minutes` = 28, then
    print `Next sweep armed for <HH:MM> UTC (re-arm by run <GITHUB_RUN_ID>: <why>)` (HH:MM = now + 28 minutes, UTC);
  - not wanted -> print `No re-arm: nothing waits that the robot can move on by itself.`;
  - a refused dispatch prints `::warning::` with the answer and exits 0.
  A sweep that finishes prints no "did not finish", so it ends the streak; only 6 unfinished runs in a row stop it,
  whatever woke each one (timer, push, test-run end or re-arm). Test 6.2(e): a robot error mid-sweep writes no file,
  and `rearm` then re-arms with "did not finish (1 in a row)"; five earlier "did not finish" logs give the stop
  warning. The robot never re-arms forever on a broken self-test: before this change a missing file re-armed every
  28 minutes with no end.
- land.yml: input `rearm_run` (default ""); `run-name: ${{ inputs.rearm_run && format('Land robot (re-arm {0})',
  inputs.rearm_run) || inputs.after_run && format('Land robot (told by run {0})', inputs.after_run) || 'Land robot'
  }}`; env `REARM_RUN` on the sweep step and GH_TOKEN = github.token on the last step; a last step "Arm the next
  sweep (land-train D)" with `if: ${{ always() && inputs.dry != 'true' }}`, `continue-on-error: true`, running
  `python3 scripts/ci/land.py rearm`. Triggers, concurrency (group land, no cancel) and `timeout-minutes: 30` stay
  (test_flows_gate.py checks them).
- `parked()`: a run with REARM_RUN set counts like a timer run (it reads parked branches).
- land-rearm.yml (new): name "Land robot re-arm"; `on: workflow_dispatch` with inputs armed_by and sleep_minutes
  (default "28"), and `push` on branches [main] with paths [docs/LAND-PAUSED.md]
  (critic finding 9: deleting the pause file on main wakes the robot at once; a path filter also matches a deleted
  file). run-name "Land robot re-arm (armed by run <armed_by>)" for a dispatch, "Land robot re-arm (pause file
  changed)" for a push; concurrency group land-rearm, cancel-in-progress true (a newer arm replaces the older; a push
  start replaces a sleeping arm and dispatches at once, and that sweep re-arms); one job on ubuntu-24.04,
  timeout-minutes 40, permissions actions write and contents read; step 1, only for workflow_dispatch, sleeps the
  clamped minutes (1 to 28); step 2 runs `gh workflow run land.yml --ref main -f rearm_run=$GITHUB_RUN_ID` with
  GH_TOKEN = github.token. GitHub lets the run's own token
  start a workflow_dispatch run. The pause file's creation also starts one sweep, which reads "Landing paused" and
  changes nothing. A pause file deleted by a push made with the workflow key raises no push event (GitHub rule); the
  release flow's own runs then wake the robot, and the 15-minute timer stays as a net. land.yml's own triggers stay
  as they are (land.yml's `push` filter covers land/** only, and a paths filter there would also filter those
  pushes).
  Answer: armed_by optional, default empty = pause file removed (owner-chat decision (B), 18 Dec 2026, found at
  build task 6.5). A required armed_by broke the family guard (test_land.py
  Followups.test_every_push_on_main_workflow_is_handled: every workflow a push on main starts must be startable by
  land.py with inputs it knows), and land.py's followups would stop with an error when a landed commit changes the
  pause file. With armed_by `required: false`, `default: ""`, the guard passes unchanged and followups start
  land-rearm.yml with no inputs (a dispatch, so it sleeps the default 28 minutes before it starts the robot). Step 2
  gets env ARMED_BY = inputs.armed_by and prints, then writes to $GITHUB_STEP_SUMMARY, "pause file removed" when it
  is empty (a push, or that followup start), else "armed by run <armed_by>".
- Proof (critic finding 7): scripts/ci/sweep_gaps.py <YYYY-MM-DD> reads the land.yml runs of that UTC day (GETs
  only) and the log of each run's step "Arm the next sweep (land-train D)". A run "left work waiting" unless that log
  holds `No re-arm: nothing waits` or the stop warning `re-arming stopped`; a log that cannot be read counts as
  waiting. A run that ended in error (conclusion failure) is never skipped as "nothing waits" (critic 2 finding 1):
  it counts as waiting whatever its log says. For every run that left work waiting, the gap = the next land.yml run's start minus this run's end, whether
  or not a re-arm run started (the old proof counted only sweeps whose re-arm started, so a robot that slept because
  the arm never started would still pass). It prints each waiting period's gap, the longest, and `PASS` when the
  longest is 32 minutes or less, else `FAIL` with the run ids of the gap and the fallback line (a Cloudflare timer,
  which needs a GitHub key through the key box and his separate yes).

### H. The fix-me sweep starts at the end of each iPhone run (run_end.py, fix-me.yml)

The robot's own re-arm (D) covers land.yml only. The fix-me list's iPhone and panel sweep still waits for its 2-hour
timer, which fired about 4% of the time. H starts that sweep at the end of each iPhone run, the same two ways Android
runs already start the fix-me record:
- A run the workflow key started (robot, nightly, release round): scripts/ci/run_end.py `plan` gains, after the
  qa-device.yml line, `if workflow_file == "ios.yml" and (failed or not cancelled): out.append(("fix-me.yml",
  dict(ids, sweep="true")))`. tell-robot already runs at the end of every such iPhone run.
- A run a person started: fix-me.yml's `workflow_run` list gains "iPhone build (simulator)".
- fix-me.yml: new dispatch input `sweep` (default "false"). Job `record` runs only for a dispatch with sweep not
  "true", or a workflow_run from "Device QA (Android emulator)" that ended success or failure. Job `sweep` runs for
  the schedule (kept as a net), a dispatch with sweep "true", or a workflow_run from "iPhone build (simulator)" that
  ended success or failure. The sweep reads the iPhone and panel runs on main and on land/ branches it has
  not read yet (fix_me.py's sweep lists both); two sweeps at once
  are safe, as the file's no-concurrency note says: each reads main fresh and retries its push 5 times.
- The run that started the sweep is passed to it and waited for (critic 2 finding 2: fix_me.py's sweep lists only
  finished runs, and tell-robot dispatches while the iPhone run is still finishing, so the sweep could miss it). Job
  `sweep` gains, before its sweep step and only when a run id is known, the same step as `record`'s "Wait until the
  run has finished (R-1077)" (env RUN_ID = `github.event.workflow_run.id || inputs.run_id`, ATTEMPT likewise;
  `python3 scripts/ci/run_end.py wait "$RUN_ID" --max 900 --strict --ends success,failure --attempt "$ATTEMPT"`). The
  schedule start has no run id and skips the wait. The sweep step then runs `fix_me.py sweep` with `--run "$RUN_ID"`
  when one is known: after its normal pass (which may stop at SWEEP_MAX runs), when that run's `run_key` is not in
  docs/qa/fix-me.json's `read.iphone`, it reads it with `record_other` (same "unread" handling on an error), so the
  run that started it is never missed. run_end.plan passes `run_id` and `attempt`
  in `ids` as it does for record.
- This also closes change 6 task 3.2's wait (the iPhone list waited for the timer).
- Proof: scripts/ci/test_run_end.py gains cases (bot iPhone run red -> fix-me.yml with sweep "true"; cancelled ->
  none; person-started -> none); test_flows_gate.py or a new text test checks fix-me.yml's two job conditions, the
  sweep job's wait step and the workflow_run list. Task 8.4's live proof checks the iPhone run that started the sweep
  is RECORDED on the fix-me list (its run key is in `read.iphone` of docs/qa/fix-me.json on main), not only that a
  sweep ran.
- Robot iPhone runs on land/ branches ARE read by the sweep (it lists main and land/ branches), so their failures
  reach the fix-me list; G still does not re-run iPhone runs.

### E. One named cancel and the guard

Industry practice: every cancel of a shared pipeline run is recorded with who did it (GitHub's audit log event
`workflows.cancel_workflow_run`, organisation accounts only:
https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/audit-log-events-for-your-organization).
This personal repository has no audit log, so the record is ours.

- scripts/ci/cancel_run.py `<run id> --who <owner | chat session id> --why <reason>`: who matches `owner` or
  `^(local_)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`; why is 3 to 200 characters, holds no "@" and no run of 10 or
  more digits. It reads the run with `gh api repos/aucksy/ForgeAI/actions/runs/<id>`. A finished run: `Run <id> has
  already finished (<conclusion>); nothing to cancel.`, exit 0, no record. Otherwise it first POSTs a commit comment
  on the run's head_sha whose first line is `Robot record: cancelled run <id> attempt <n>`, then `Who: <who>`, `Why:
  <why>`, `Workflow: <path>`, `Branch: <head_branch>`; then POSTs .../runs/<id>/cancel; prints `Cancelled run <id>
  attempt <n> (<workflow> on <branch>). Recorded on commit <sha12>.` A wrong who or why prints what to give and exits
  2 with no call made.
- land.py: `cancel_record(run)` reads GET /repos/{REPO}/commits/<head_sha>/comments (memoized) and returns (who, why)
  for the first comment whose first line is exactly `Robot record: cancelled run <run id> attempt <run_attempt>`.
  `item_result(item, runs, red_ids=(), named=None)`: pass, wait and fail as now (a red or a red_id wins over a
  record); then, when the newest run is cancelled and its id is in `named`: ("cancelled", run); otherwise unnamed
  cancels as now, counting only runs not in `named` (1 = retry, 2 or more = fail "cancelled twice"). `phones_state`
  builds `named` = {run id: (who, why)} only for cancelled runs of this key with no failed job. `phones_verdict`
  treats "cancelled" as wait. `start_phones` starts only missing and retry (unchanged), so a named cancel is never
  restarted.
- Log words: `<item>: cancelled by <who>: <why>. It starts again after a new push, or re-run it: gh run rerun <id>`;
  an unnamed cancel's item adds `cancelled with no name given` to its phone_line bit.
- A run its own red canary cancelled (a failed job named "canary") is red and adds `stopped by its red canary`
  instead (decided fix, 18 Dec 2026; tasks.md 7.3 Answer).
- Guard ~/.claude/hooks/cancel_guard.py (PreToolUse on Bash|PowerShell, timeout 25 s), built ON with his yes "yes go
  with A" (18 Dec 2026). It splits the command on `;`, `&&`, `||`, `|`, a single `&` and new lines, also
  takes the text inside each `$(...)` and backticks as statements of their own, drops each statement's `#` comment,
  and parses its words (shlex). Every statement holding a cancel is checked on its own (check 3 finding 4). A statement passes as a named cancel only when its program word is
  `python`, `python3`, `py` or `python.exe` (any path) and the next word that is not an option is
  `scripts/ci/cancel_run.py` (either slash, an optional leading path) (critic 2 finding 9): a comment or an echo
  naming cancel_run.py never counts. Negative tests: `gh run cancel 1 # cancel_run.py` and `echo cancel_run.py; gh
  run cancel 1`, `python scripts/ci/cancel_run.py 1 --who a --why b & gh run cancel 123` and `echo $(gh run cancel
  123)` are all looked up as cancels. A statement with `gh run cancel <id>` or `actions/runs/<id>/(force-)?cancel` is looked up
  (`gh api repos/aucksy/ForgeAI/actions/runs/<id>`, 15 s): deny when its path ends in qa-device.yml, ios.yml or
  qa-journeys.yml and its head_branch starts with land/; allow when found otherwise, not found, or the statement names
  another repo with -R or --repo; deny when it cannot tell (no id, an id that is a shell variable, a timeout). Deny
  text: `CANCEL GUARD (landing-train, his yes 18 Dec 2026): cancel a robot phone run only with python
  scripts/ci/cancel_run.py <run id> --who <your chat session id or owner> --why "<reason>". It records who and why on
  the run's commit, so the robot and the build chats can read it.` `--selftest` uses a fake lookup.
- Review fix 3 (part 10, 18 Dec 2026): a record counts only when its comment's author login is github-actions[bot]
  or aucksy; a record from anyone else is ignored (the cancel is unnamed).

## Answers to the critic flags of Hand-over 5

1. **A fallback hint in a failed part reads "known faulty test: TF-n". Kept.** After C, a fallback line is a finding
   only in a failed part. The part's own failure keeps its own row and label, so the reader sees the real cause; the
   hint row only says the line is a known class. For G it makes no difference: WRONG TEST and UNKNOWN both allow the
   one re-run, and an APP BUG row on the part still blocks it. A real outage shows as "SERVER OR NETWORK DOWN?" once
   a 3rd event comes, which is UNKNOWN with the next step. Risk kept in "Risks".
2. **A sweep between the red and the re-run reports the red. Kept.** It is true at that moment. The robot never
   restarts a red item, the branch stays, and the re-run's end wakes the robot (tell-robot runs for runs GitHub's bot
   started, which includes a re-run started by qa-cloud-retry; workflow_run covers the rest). The next sweep shows the
   re-run line or the result.
3. **"By itself" also shown for a person's re-run. Changed.** The run's `triggering_actor` says who started the newest
   attempt; the words now follow it (G5). The spec gained the scenario "a person re-ran it".
4. **A branch waiting only on a named cancel gets no re-arm. Kept.** The cancelled run's own end wakes the robot at
   once: its tell-robot job has `if: always()`, which runs after a cancel, and a person-started run raises
   workflow_run. So the cancel is logged within minutes, not at some later wake. Re-arming would only make sweeps that
   cannot move the branch.
5. **phones-before-landing and robot-starts-after-phones also describe this behaviour. Kept, handled at archive.**
   Both are still open on main (18 Dec 2026). Whichever change archives last compares its "(today)" requirement names
   with openspec/specs/test-trust/spec.md and drops a requirement already there with the same rule; landing-train's
   archive step does this check (tasks name it).

## Batching and the rebase hold

Batching considered, rejected at 40 jobs (replay c11-replay.md, 378 runs of 17 Dec 10:01 to 18 Dec 02:13 at 40 jobs
and 5 Macs, real job lengths): median push-to-landed 53 minutes as now against 10 h 10 m in batches of up to 6;
machine-hours 308 against 200; F408 10 h 09 m against 8 h 51 m. With 15-minute re-runs: 73 minutes against 6 h 57 m.
A batch is as slow as its slowest member, and one red member sends the others back. Sources: Trunk, "Batching"
(https://docs.trunk.io/merge-queue/batching); CircleCI, parallel coding agents
(https://circleci.com/blog/parallel-coding-agents/). Revisit if queue wait returns. The rebase hold: 65 to 46 landing
code-check runs (about 13 machine-hours), but F408 lands 19 to 38 minutes later and the median goes from 53 to 89
minutes. Rejected. The decision table keeps the cell "rebase while phones wait: rebase, as now".

## Cloud wait (plan-shows-cloud-wait)

At the account's limits, 40 jobs at once and 5 Macs (GitHub Pro). Replay: jobs waited for a machine under 15 minutes
in all on 17-18 Dec; change 10's model: build check median 10.8 minutes (p90 11.3), whole phone run 53.6 (p90 73.8).

| Part | Machines held | For how long | Wait it adds at 40 jobs / 5 Macs |
|---|---|---|---|
| C scan and labeller | none new (inside the piece's own job) | seconds | none |
| G one re-run of an Android red with no app-bug row | the red pieces only: about 1 Linux machine per Android piece (about 2 h 10 m per part, replay); no Mac (iPhone is out of G) | one run's failed jobs, once | the re-run starts within 900 s instead of hours; machines stay under the limit (replay table 2: peak 40 with 5 Macs, waits under 15 minutes) |
| D re-arm job | 1 Linux machine, only while a land/ branch waits for something the robot can move | up to 28 minutes per arm; a newer arm replaces it | 1 of 40 (2.5%); none on Macs |
| D extra robot sweeps | 1 Linux machine | a sweep takes 1 to 5 minutes | at most 2 more sweeps an hour while work waits; a broken self-test stops after 6 arms (about 3 hours) |
| D pause-file wake | 1 Linux machine | under 1 minute, only when docs/LAND-PAUSED.md changes on main | none |
| H fix-me sweep after an iPhone run | 1 Linux machine | 1 to 3 minutes per finished iPhone run | 1 of 40 for minutes; none on Macs |
| E cancel command and guard | none in the cloud (one API read and two writes from the laptop) | seconds | none |
| sweep_gaps.py proof | none (laptop GETs) | once | none |

Expected effect: F408's 1 h 31 m sleep becomes at most 30 minutes; a red with no app-bug row waits under 15 minutes
for its re-run instead of hours (G's ceiling on the replay: F408 10 h 09 m to 6 h 52 m; F408 itself would still wait,
because its owner-phone red is an app-bug red). The replay's median landing does not improve (53 to 73 minutes); the
critic checks why before any landing saving is promised.

## Decision tables (G1's stage fix; one unit test per cell)

Robot (land.py), phone verdict against the robot's action:

| Phone verdict | CI pass, main inside | CI pass, main moved by code | CI going | Re-arm |
|---|---|---|---|---|
| passed | land | rebase | wait | only "rebase" or "wait" rows |
| going (attempt 1) | phones_wait | rebase, as now | wait | yes |
| missing | phones_wait, started | rebase, as now | wait | yes |
| red | phones_red | phones_red | wait | no |
| re-running (attempt 2+, bot) | phones_wait, "by itself" line | rebase, as now | wait | yes |
| re-running (attempt 2+, person) | phones_wait, "started by" line | rebase, as now | wait | yes |
| cancelled with a name | phones_wait, record logged | rebase, as now | wait | no, when it is the only wait |
| cancelled with no name, first | phones_wait, started again | rebase, as now | wait | yes |
| cancelled with no name, second | phones_red "cancelled twice" | phones_red | wait | no |
| state could not be read | (not decided) | (not decided) | (not decided) | yes |
| docs/LAND-PAUSED.md on main (any column; land/release-* excepted, as now) | paused | paused | paused | no (the pause file's removal wakes it through land-rearm.yml) |
| robot error mid-sweep (no wait file saved; counts as "did not finish") | (none) | (none) | (none) | as the two rows below |
| sweep did not finish, under 6 in a row (count from the previous land.yml runs) | (none) | (none) | (none) | yes |
| sweep did not finish, 6th in a row | (none) | (none) | (none) | no, with the stop warning |
| stale key | cancelled by the robot, item missing for the new key | rebase, as now | wait | yes |
| no phone tests | land | rebase | wait | only "rebase" or "wait" rows |

The Re-arm column is for the first two columns. Every "CI going" cell's action is "wait", and a "wait" always re-arms
("CI or main's check is going"); the end of ci.yml wakes the robot too, so the arm is only a net.

Re-run robot (qa_label.should_rerun), attempt 1, conclusion failure, no newer run, own repo, logs read, unless the
row says:

| Red labels | land/ branch, qa-device.yml | land/ branch, ios.yml or qa-journeys.yml | other branch |
|---|---|---|---|
| none | re-run | no ("no red job") | no ("no red job") |
| CLOUD only | re-run | re-run | re-run |
| WRONG TEST only | re-run | no | no |
| UNKNOWN only | re-run | no | no |
| CLOUD + WRONG TEST + UNKNOWN | re-run | no | no |
| any APP BUG | no | no | no |
| a red job's log could not be read | no | no | no |
| attempt 2 | no | no | no |
| newer run: later, same kind (same title without the key) | no | no | no |
| newer run: later, different change key | no | no | no (other branches: same-title rule only) |
| later run of the other profile, same key | re-run (not newer) | not applicable | not applicable |
| conclusion cancelled (a red canary stops its round) | no | no | no |
| fork or pull request | no | no | no |

## Impact map

The proposal's impact table stands (20 rows, each with its still-works scenario in the spec). Added in this step:

| Touched part | Also used by | Still works | Proof |
|---|---|---|---|
| qa_label.label_log label-line pattern | every job-log label: the re-run robot (cloud_retry) and the report job (report's label_job for a shard with no labels.json) | still works: one-word flow names read as before; "[qa] WHY" lines unchanged | test_qa_label.py, existing label_log tests plus the F408 line |
| qa_label.job_log returns None on a read failure (G1a) | cloud_retry only (callers checked by grep in the build) | still works: a read log labels as before | test_qa_label.py: unread log -> no re-run with the reason |
| qa_report.part_of naming (C, finding 10) | scan's "where" for every finding, the commands.json readers (qa_report.py "part_of(path, out)" callers) | still works: one-word parts (part-a) read "A" as before; part-br-welcome reads "BR-WELCOME" in every finding | qaServerFallback.test.ts or the qa_report test with part-br-welcome |
| test_faults.line_problems (finding 6) | test_faults.py check (prepush_fast, release_preflight read rows by name) | still works: rows with no "line" field have no new problem | test_test_faults.py: TF-138 line passes; `.*`, `CAUGHT ERROR .*` and an F408-matching line are refused |
| run_end.plan and fix-me.yml job conditions (H) | every tell-robot of ci.yml, qa-device.yml, qa-journeys.yml and ios.yml; fix-me's record for Android runs | still works: Android runs still start `record` (by dispatch with no sweep input, and by workflow_run); the 2-hour timer still starts `sweep` | test_run_end.py plan cases; a text test of fix-me.yml's conditions |
| land-rearm.yml push trigger on docs/LAND-PAUSED.md (finding 9) | release flow that writes and deletes the pause file | still works: landing stays paused while the file is on main; a sweep started by the file's creation changes nothing | test_land.py and the workflow text test |
| land.py phone_line words | the robot log every build chat reads | still works: pass, wait, fail and FLAKY words unchanged | test_land.py phone_line cases |
| ~/.claude/settings.json PreToolUse Bash|PowerShell list | release_tag_guard, red_main_guard, qa_dispatch_guard | still works: the three guards run as before | cancel_guard.py --selftest; one denied and one allowed live command |

Impact scan (D:/Brain/tools/openspec/impact_scan.py, run in the tasks step on 18 Dec 2026 against main 80d80194b, on
qa_report.py, qa_label.py, land.py, test_faults.py, land.yml, qa-cloud-retry.yml, test-faults.jsonl and
qaExpectedErrors.test.ts). Finds and what the plan does with each:

| Find | Still works / action | Proof |
|---|---|---|
| qa_report.py, test-faults.jsonl and qaExpectedErrors.test.ts are not in the system map | archive adds them to the landing-robot and crash-scan rows (archive note) | archive diff of docs/system-map |
| qa_report.py is called by run-device-qa.sh and uat-wp4b.sh | already a still-works scenario ("the scan's callers") | qaServerFallback.test.ts and the land/ branch's own phone runs |
| qa-cloud-retry.yml reads only scripts/ci (sparse) | G6: no checkout change; `known_faulty` reads main's fault log with git (`git fetch` then `git show FETCH_HEAD:docs/qa/test-faults.jsonl`), which works in the sparse checkout; still works: the re-run robot reads the same known faulty lines | test_qa_label.py checks the workflow text |
| the fault log is read by land.py (owed locks, lock remap), prepush_fast.py (number clash), release_preflight.py, nightly.py, changed_words_guard.py, fixed_dates_guard.py and the time-lost hook | still works: none of them rejects a row with a new "line" field (each reads fields by name; checked 18 Dec 2026) | test_land.py, test_prepush_fast.py and test_test_faults.py stay green on the branch's CI |
| test_faults.py and qa-cloud-retry.yml are named by no test (the scan matches file names) | test_test_faults.py tests test_faults.py; the new G4 text test names qa-cloud-retry.yml | the branch's CI |
| land.py and land.yml reach 192 test files through F-server-602 | those are app tests the code checks run; land.py's own rules sit in test_land.py and test_flows_gate.py | the branch's CI |

## Who sees what

User states (new, returning, signed out, unverified, verified, paused, request pending, plan expired, no gym,
offline, slow network, app killed mid-step, second phone) do not apply: only GitHub Actions and one hook on his
laptop change. Members, gym owners, staff, trainers and HQ see nothing new. The proposal's "Who sees what" and
"Other side" tables stand; the words are the ones above.

## Source of truth and refresh

- Pass or fail of a part: its part-*.xml and timeline.txt, read by the scan at the piece's end.
- Known faulty lines: docs/qa/test-faults.jsonl on MAIN (git show of origin/main), never the branch's copy; read once
  per labeller run.
- Re-arm count of unfinished sweeps: worked out at each rearm from the most recent earlier land.yml runs' "Arm the
  next sweep (land-train D)" logs (consecutive "did not finish"); no input is carried.
- Labels for G: the red job's own log, read by qa-cloud-retry at the run's end.
- Who cancelled: the commit comment on the run's head commit, written before the cancel, read at each sweep.
- Who re-ran: the run's triggering_actor, read at each sweep.
- What waits: the sweep's own decisions, written to $RUNNER_TEMP/land-rearm.json at the sweep's end.

## Android and iPhone

C (the allow rule) is Android only: the iPhone simulator check reads only crashes. G is Android only (critic finding
1): iPhone and journeys runs keep the cloud-machine-only re-run. The labeller's known faulty lines, D and E work the
same for Android, journeys and iPhone runs. H is iPhone only: Android runs already start the fix-me record.

## Archive note

At archive: drop doubles with phones-before-landing and robot-starts-after-phones (flag 5); add system-map rows for
the landing robot, the crash scan, the labeller and the fault log; fix features.json's two F-server-623 rows.

## Risks

- A fallback hint in a failed part reads as a known faulty test (flag 1). Mitigated: the part's own row keeps its
  label; a 3rd event reads SERVER OR NETWORK DOWN?.
- An outage of 1 or 2 short events during a passed part passes the piece. Accepted on C's own terms: the member's
  result was right, each allowed line is listed in scan.txt, the same moment in the final logcat is matched by time,
  process and text and counted, and a 3rd event fails the piece. Canceled fetches ("Fetch request has been
  canceled") are listed but never counted, so only real failed answers make events. C does not rely on the outage alarm (F442 is in his
  backlog).
- G re-runs a rare real bug that a test labels WRONG TEST or UNKNOWN. Mitigated: Android only, where the fix-me list
  records every red-then-green; once only; attempt 1 stays red; known faulty lines relabel only CAUGHT ERROR rows,
  come from main's fault log and refuse broad patterns; an unread log never re-runs; the release gate's whole run on
  both profiles stays the final proof.
- The re-arm job holds a machine for up to 28 minutes while work waits; a conflict branch never re-arms; a broken
  self-test stops re-arming after 6 in a row with a warning, so a person must look (the next push or run end wakes it).
- The guard looks a run up over the network (up to 15 s per plain cancel). A lookup that cannot finish denies; the
  deny names the named command, so nobody is stuck.
- Change 10 already landed; the build rebases on 42f602a53 or later. Its test_faults.py, land.py and qa_label.py edits
  are on main; anchors above are by text.
