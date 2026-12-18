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
  part log, the line is erring, `SERVER_FALLBACK.search(l)` holds (or its head is already in this log's allowed
  heads) and the part passed: add the head to the allowed heads, keep `(part, time, line)` in `fallbacks`, add the
  stripped text (the line after ENTRY_HEAD, `.strip()`) to `excused_texts`, write nothing to findings, `continue`.
  In a failed part the line falls through and stays "CAUGHT ERROR (<part>): <line>".
- The EXPECTED branch also adds each excused line's stripped text to `excused_texts`.
- Part logs are read before the final logcat (the final one is appended last, as now). For the final logcat: a line
  that is erring, is not a crash, native crash or ANR line, and whose stripped text is in `excused_texts` becomes the
  warning "EXCUSED IN ITS PART (final logcat): <line>" and is not a finding.
- Events: time = the first 18 characters of the line (`MM-DD HH:MM:SS.fff`), parsed as year 2000; when the piece
  holds both "12-" and "01-" times, January lines get year 2001. Sort; a line more than 5 s after the previous allowed
  line starts a new event; a line with no readable time is an event of its own. More than 2 events: one finding
  `SERVER OR NETWORK DOWN? (<part of the 3rd event>): <n> server fallback events in this test piece (at most 2
  allowed): <first line of the 3rd event>`.
- scan.txt order: the scanned line, the findings or clean line, then every allowed line in full (never cut at 20):
  `[qa]   SERVER FALLBACK (<part>): <line>` and `[qa]   EXCUSED IN ITS PART (final logcat): <line>` under the header
  `[qa] Server fallbacks: <n> (the app moved to its next address)`, or the single line `[qa] Server fallbacks: 0`;
  then the JS warnings as now. n counts SERVER FALLBACK lines only. The header lines start with one space after
  "[qa]", so the labeller's 3-space finding reader never reads them; they sit after the findings header, and the
  labeller reads findings only under "CRASH / ANR / JS-ERROR SCAN".
- The docstring of `expected_errors` and line 6 of apps/mobile/test/lib/qaExpectedErrors.test.ts change "the same line
  in the final logcat still fails" to "the same line in the final logcat still fails, unless the same text was excused
  in a part's own log". That test's own case has no part log, so it still passes.
- iPhone runs: unchanged (the simulator check reads only crashes).

### C.4 to C.6. The labeller (scripts/ci/qa_label.py)

- INFO: in `label_dir`'s flow loop, a failed flow whose path's first folder starts with `info-` goes to `res["info"]`
  (a list of rows) and to `labelled`, never to `rows`. `markdown` adds one line per INFO row:
  `**INFO** (information only, never fails the run): <flow>: <why>`. `label_dir` returns `info` too.
- SCAN_FIND gains `SERVER OR NETWORK DOWN\?`. Such a row is UNKNOWN (not APP BUG), and its why ends with
  `; check app.mettleup.fit and the outage alarm, then re-run: gh run rerun <id> --failed` (`<id>` stays literal: the
  piece does not know its run id; the robot's red line names it).
- Known faulty lines: a new function `known_faulty(rows, log_rows)` called at the end of `label_dir` and of
  `label_job`, before sorting. `log_rows` = the rows of ROOT/docs/qa/test-faults.jsonl (read once, cached; a missing
  or broken file = no rows). For each row, the first fault row in file order whose verdict is WRONG_TEST or CHECKER,
  that has a "line" field, and whose `re.search(line, row["why"])` matches, turns the row into label WRONG TEST, why
  `known faulty test: <id>: <old why>`. A pattern that does not compile is skipped here (the fault-log check reports
  it).

### F. The fault row (docs/qa/test-faults.jsonl, scripts/ci/test_faults.py)

- CAUSES gains `"test-flags-designed-app-line": "a phone-test scan rule failed a line the app writes by design (the
  server fallback); lock: the exact allow line and its test"`, added to TEST_CAUSES.
- `row_problems`: a row with a "line" field whose pattern does not compile gets "line must be a valid Python
  pattern".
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

- G1. `should_rerun(labels, attempt, conclusion, newer, branch="")`: attempt 1, conclusion "failure", not newer, and
  then: on a branch starting "land/", no label is APP BUG (an empty list counts); on any other branch, labels not
  empty and all CLOUD MACHINE (as now). `cloud_retry` passes `run.get("head_branch", "")`.
- G2. `label_log`: the label-line pattern becomes `\[label\] (APP BUG|WRONG TEST|CLOUD MACHINE|UNKNOWN) (.+?): (.*)`
  (the serious find). The `[qa] WHY` pattern stays.
- G3. `cloud_retry` reasons, in this order: "an APP BUG row: a crash that passes once is still a bug"; "not the
  first attempt"; "a newer run of the same kind started"; "the run was not 'failure' (cancelled?)"; "not this
  repository's own dispatch, schedule or push"; on a branch that is not land/: "a red job is not the cloud machine
  (other branches re-run only cloud-machine reds)" or "no red job". The started line on land/ reads "**Re-run
  started** (land/ branch: no red job is an app bug). Only the failed and cancelled jobs run again; green jobs and
  the build are kept. Attempt 1 stays red in the record; a part that turns green is listed as flaky."
- G4. qa-cloud-retry.yml header comment: the land/ rule, the other-branch rule, "an app bug never re-runs", "nothing
  hidden". No trigger, condition or permission changes.
- G5. land.py `phone_line`: an item whose result is "wait" with run_attempt 2 or more shows `<id>: re-running its red
  jobs by itself (attempt <n>) (run <run id>)` when the run's `triggering_actor.login` is `github-actions[bot]`, else
  `<id>: re-running its red jobs (attempt <n>, started by <login>) (run <run id>)` (critic flag 3, changed).
- G6 (impact scan, tasks step): qa-cloud-retry.yml checks out only scripts/ci (sparse). Its `label_job` would then
  read no fault log, so `known_faulty` would do nothing there and the re-run robot's table could differ from the run's
  own. The sparse checkout gains docs/qa (cone mode keeps both folders). Labels for G do not change from this (a WRONG
  TEST and an APP BUG crash-scan row are read from the piece's own "[label]" lines, already marked by the piece);
  only the summary's words match the run's.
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
  - red, phones_red, held, paused -> nothing (a person moves them; G's re-run end wakes the robot by itself).
- At the end of every sweep (also before the `raise` in the LandError path) it writes `$RUNNER_TEMP/land-rearm.json`:
  `{"wanted": bool, "why": "<branch>: <why>; ..." , "sleep_minutes": 28}`. A dry sweep writes nothing.
- New command `land.py rearm`: no file -> wanted with why "the sweep did not finish"; wanted -> dispatch
  land-rearm.yml on main with inputs `armed_by` = GITHUB_RUN_ID and `sleep_minutes` = 28, then print `Next sweep
  armed for <HH:MM> UTC (re-arm by run <GITHUB_RUN_ID>: <why>)` (HH:MM = now + 28 minutes, UTC); not wanted -> print
  `No re-arm: nothing waits that the robot can move on by itself.`; a refused dispatch prints `::warning::` with the
  answer and exits 0.
- land.yml: input `rearm_run` (default ""); `run-name: ${{ inputs.rearm_run && format('Land robot (re-arm {0})',
  inputs.rearm_run) || inputs.after_run && format('Land robot (told by run {0})', inputs.after_run) || 'Land robot'
  }}`; env `REARM_RUN` on the sweep step; a last step "Arm the next sweep (land-train D)" with `if: ${{ always() &&
  inputs.dry != 'true' }}`, `continue-on-error: true`, running `python3 scripts/ci/land.py rearm`. Triggers,
  concurrency (group land, no cancel) and `timeout-minutes: 30` stay (test_flows_gate.py checks them).
- `parked()`: a run with REARM_RUN set counts like a timer run (it reads parked branches).
- land-rearm.yml (new): name "Land robot re-arm"; `on: workflow_dispatch` with inputs armed_by and sleep_minutes
  (default "28"); run-name "Land robot re-arm (armed by run <armed_by>)"; concurrency group land-rearm,
  cancel-in-progress true (a newer arm replaces the older); one job on ubuntu-24.04, timeout-minutes 40, permissions
  actions write and contents read; step 1 sleeps the clamped minutes (1 to 28); step 2 runs `gh workflow run land.yml
  --ref main -f rearm_run=$GITHUB_RUN_ID` with GH_TOKEN = github.token. GitHub lets the run's own token start a
  workflow_dispatch run.
- Proof: scripts/ci/sweep_gaps.py <YYYY-MM-DD> reads land.yml and land-rearm.yml runs of that UTC day (GETs only);
  for each robot run whose re-arm run started within its own end + 2 minutes, the gap to the next land.yml run start;
  prints the longest gap and `PASS` at 32 minutes or less, else `FAIL` with the fallback line (a Cloudflare timer,
  which needs a GitHub key through the key box and his separate yes).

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
- Guard ~/.claude/hooks/cancel_guard.py (PreToolUse on Bash|PowerShell, timeout 25 s), built ON with his yes "yes go
  with A" (18 Dec 2026). It splits the command on `;`, `&&`, `||`, `|` and new lines; a statement that runs
  cancel_run.py passes; a statement with `gh run cancel <id>` or `actions/runs/<id>/(force-)?cancel` is looked up
  (`gh api repos/aucksy/ForgeAI/actions/runs/<id>`, 15 s): deny when its path ends in qa-device.yml, ios.yml or
  qa-journeys.yml and its head_branch starts with land/; allow when found otherwise, not found, or the statement names
  another repo with -R or --repo; deny when it cannot tell (no id, an id that is a shell variable, a timeout). Deny
  text: `CANCEL GUARD (landing-train, his yes 18 Dec 2026): cancel a robot phone run only with python
  scripts/ci/cancel_run.py <run id> --who <your chat session id or owner> --why "<reason>". It records who and why on
  the run's commit, so the robot and the build chats can read it.` `--selftest` uses a fake lookup.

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
| G one re-run of a red with no app-bug row | the red pieces only: about 1 Linux machine per Android piece (about 2 h 10 m per part, replay); iPhone pieces 1 Mac each | one run's failed jobs, once | the re-run starts within 900 s instead of hours; machines stay under the limit (replay table 2: peak 40 with 5 Macs, waits under 15 minutes) |
| D re-arm job | 1 Linux machine, only while a land/ branch waits for something the robot can move | up to 28 minutes per arm; a newer arm replaces it | 1 of 40 (2.5%); none on Macs |
| D extra robot sweeps | 1 Linux machine | a sweep takes 1 to 5 minutes | at most 2 more sweeps an hour while work waits |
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
| stale key | cancelled by the robot, item missing for the new key | rebase, as now | wait | yes |
| no phone tests | land | rebase | wait | only "rebase" or "wait" rows |

The Re-arm column is for the first two columns. Every "CI going" cell's action is "wait", and a "wait" always re-arms
("CI or main's check is going"); the end of ci.yml wakes the robot too, so the arm is only a net.

Re-run robot (qa_label.should_rerun), attempt 1, conclusion failure, no newer run, own repo, unless the row says:

| Red labels | land/ branch | other branch |
|---|---|---|
| none | re-run | no ("no red job") |
| CLOUD only | re-run | re-run |
| WRONG TEST only | re-run | no |
| UNKNOWN only | re-run | no |
| CLOUD + WRONG TEST + UNKNOWN | re-run | no |
| any APP BUG | no | no |
| attempt 2 | no | no |
| newer run | no | no |
| conclusion cancelled | no | no |
| fork or pull request | no | no |

## Impact map

The proposal's impact table stands (20 rows, each with its still-works scenario in the spec). Added in this step:

| Touched part | Also used by | Still works | Proof |
|---|---|---|---|
| qa_label.label_log label-line pattern | every job-log label: the re-run robot (cloud_retry) and the report job (report's label_job for a shard with no labels.json) | still works: one-word flow names read as before; "[qa] WHY" lines unchanged | test_qa_label.py, existing label_log tests plus the F408 line |
| land.py phone_line words | the robot log every build chat reads | still works: pass, wait, fail and FLAKY words unchanged | test_land.py phone_line cases |
| ~/.claude/settings.json PreToolUse Bash|PowerShell list | release_tag_guard, red_main_guard, qa_dispatch_guard | still works: the three guards run as before | cancel_guard.py --selftest; one denied and one allowed live command |

Impact scan (D:/Brain/tools/openspec/impact_scan.py, run in the tasks step on 18 Dec 2026 against main 80d80194b, on
qa_report.py, qa_label.py, land.py, test_faults.py, land.yml, qa-cloud-retry.yml, test-faults.jsonl and
qaExpectedErrors.test.ts). Finds and what the plan does with each:

| Find | Still works / action | Proof |
|---|---|---|
| qa_report.py, test-faults.jsonl and qaExpectedErrors.test.ts are not in the system map | archive adds them to the landing-robot and crash-scan rows (archive note) | archive diff of docs/system-map |
| qa_report.py is called by run-device-qa.sh and uat-wp4b.sh | already a still-works scenario ("the scan's callers") | qaServerFallback.test.ts and the land/ branch's own phone runs |
| qa-cloud-retry.yml reads only scripts/ci (sparse) | G6: add docs/qa; still works: the re-run robot reads the same known faulty lines | test_qa_label.py checks the workflow text |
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
- Known faulty lines: docs/qa/test-faults.jsonl in the run's own checkout.
- Labels for G: the red job's own log, read by qa-cloud-retry at the run's end.
- Who cancelled: the commit comment on the run's head commit, written before the cancel, read at each sweep.
- Who re-ran: the run's triggering_actor, read at each sweep.
- What waits: the sweep's own decisions, written to $RUNNER_TEMP/land-rearm.json at the sweep's end.

## Android and iPhone

C (the allow rule) is Android only: the iPhone simulator check reads only crashes. The labeller, G, D and E work the
same for Android phone runs, journeys and iPhone runs (G re-runs iPhone pieces on a Mac).

## Archive note

At archive: drop doubles with phones-before-landing and robot-starts-after-phones (flag 5); add system-map rows for
the landing robot, the crash scan, the labeller and the fault log; fix features.json's two F-server-623 rows.

## Risks

- A fallback hint in a failed part reads as a known faulty test (flag 1). Mitigated: the part's own row keeps its
  label; a 3rd event reads SERVER OR NETWORK DOWN?.
- An outage of 1 or 2 short events during a passed part passes the piece. Accepted: the member's result was right,
  and the outage alarm and panel timers watch the servers (their timer fires rarely: linked change F442).
- G re-runs a rare real bug that a test labels WRONG TEST or UNKNOWN. Mitigated: once only; attempt 1 stays red; the
  fix list lists it flaky; the release gate's whole run on both profiles stays the final proof.
- The re-arm job holds a machine for up to 28 minutes while work waits; a conflict branch never re-arms.
- The guard looks a run up over the network (up to 15 s per plain cancel). A lookup that cannot finish denies; the
  deny names the named command, so nobody is stuck.
- Change 10 already landed; the build rebases on 42f602a53 or later. Its test_faults.py, land.py and qa_label.py edits
  are on main; anchors above are by text.
