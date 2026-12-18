# Review: landing-train (F406 change 11, R-1091)

goldfish-critic, 18 Dec 2026, given the change, docs/system-map, openspec/specs and the code (main at 42f602a53 and
later). 11 findings plus one timer question. Every answer below was decided in the testing chat (F406 decisions are
the planner's); this file records each and where the plan now covers it. Line numbers are from the critic's read of
main; the plan names each place by its quoted text.

## Serious

### 1. G hid reds the fix-me list never sees (SERIOUS)

- Finding: G said "nothing is hidden", but the fix-me list never records journeys runs (fix_me.py:494 knows 3
  workflows) and records iPhone runs only for in-job retries (fix_me.py:614-662), read only by the 2-hour sweep, whose
  timer fires about 4% of the time. Journeys hit the live server: a real fault only journeys catch would read UNKNOWN,
  re-run, pass and land with no trace.
- Evidence: fix_me.py lines above; run_end.py `plan` starts fix-me.yml only for qa-device.yml (checked 18 Dec 2026).
- Answer: G is narrowed to Android phone runs (qa-device.yml) on land/ branches. iPhone (ios.yml) and journeys
  (qa-journeys.yml) keep today's rule: only cloud-machine reds re-run.
- Covered: design.md "Second serious find", G "Scope" and G1 (`workflow` argument), the re-run decision table (new
  column for ios.yml and qa-journeys.yml), "Android and iPhone", Risks; specs and tasks (the other helper's edit).

## Other findings

### 2. A re-run of an old run cancels the newer push's run

- Finding: the "newer run" check compares titles (qa_label.py:770-772), but robot titles carry the change key
  (land.py:347-362), so a newer push's run never matches. GitHub keeps one waiting run per concurrency group (Android
  per branch and profile, qa-device.yml:81; iPhone per branch and part with cancel in progress, ios.yml:44-45), so the
  re-run cancels the newer run. The robot counts that as a no-name cancel; the 2nd makes PHONES RED with no fault.
- Answer: on land/ branches, a later run on the branch, or one with a different change key, counts as newer: no
  re-run. Plan detail: a later run counts when its key differs, or when its title without the "[land <key>]" tail is
  the same (same kind). The other profile's run of the same key is NOT newer, or the default and owner runs would
  block each other's re-run (found while applying: both are qa-device.yml runs on the same branch).
- Covered: design.md G1b, G3 reason, re-run decision table rows "newer run" and "later run of the other profile";
  spec scenario and task 5.2 (the other helper's edit), with a test per row.

### 3. Two journeys runs at once (land.py:527-548)

- Answer: covered by finding 1: journeys get no G re-run.
- Covered: design.md G "Scope".

### 4. An unreadable job log becomes UNKNOWN and re-runs

- Finding: `job_log` returns "" on a read error (qa_label.py:668-672), which labels UNKNOWN (qa_label.py:460), and G
  re-runs UNKNOWN, so an app bug could re-run.
- Answer: an unreadable log means no re-run, with the line "log could not be read: no automatic re-run". A red canary
  cancels its whole run (qa-device.yml "A red canary stops the round", 349-359), so the run ends "cancelled" and G
  never fires; a person re-runs it.
- Covered: design.md G1a, G1c, G3 (first reason), re-run decision table rows "log could not be read" and "conclusion
  cancelled"; spec scenarios (other helper).

### 5. Allow rule C leaned on the outage alarm; final-log lines excused by text alone

- Finding: the outage alarm (watch.yml) fired 6 of 180 due times. Final-logcat lines were excused by text alone and
  never counted as events, so an outage seen only in the final logcat could pass.
- Answer: match final-log lines on time, process id and text, and count them as events. Remove the outage alarm as
  C's safety: F442 is in his backlog by his words ("Put the outage alarm to backlog. We'll think about it.") and this
  change must not build it. C must be safe on its own.
- Covered: design.md C (line key, `fallback_keys`, `excused_keys`, final-logcat rule, events over distinct keys, "C
  is safe on its own"), C.4 to C.6 (the SERVER OR NETWORK DOWN? why no longer names the alarm), Risks.

### 6. A known-faulty line could relabel a real crash or ANR as WRONG TEST, which re-runs

- Answer: relabel only "CAUGHT ERROR" rows; read MAIN's fault log, not the branch's; refuse patterns that are too
  broad (must not match a kept sample of real app-crash and ANR lines; a minimum length; no bare `.*`).
- Covered: design.md C.4 to C.6 (`known_faulty` touches CAUGHT ERROR rows only, `main_fault_rows()` by git show of
  origin/main, `line_problems` with the 20-plain-character floor, the CAUGHT ERROR start and the
  real_app_errors.txt sample), F (`row_problems` uses `line_problems`), G6 (no sparse-checkout change needed now:
  git show works in a sparse checkout; tasks must drop the "add docs/qa to the sparse checkout" step if it is there).

### 7. The wake-up proof could pass while the robot slept

- Finding: sweep_gaps counted only sweeps whose re-arm started, so a sweep whose arm never started was skipped.
- Answer: measure the gaps between robot starts over every period when a branch waited.
- Covered: design.md D "Proof" (every run that left work waiting, by its re-arm step's log; an unreadable log counts
  as waiting; gap = next start minus this end, whether or not an arm started).

### 8. The robot never sleeps when its self-test is red

- Finding: a red self-test writes no plan file, `rearm` reads "the sweep did not finish" and re-arms every 28 minutes
  forever (land.yml:75-78).
- Answer: stop after 6 "did not finish" re-arms in a row and post a warning naming the self-test.
- Covered: design.md D (`unfinished` input carried land.yml -> land-rearm.yml -> land.yml, `REARM_UNFINISHED`, the
  stop warning text in the log and the step summary; a finished sweep resets the count), the robot decision table
  rows "sweep did not finish", the cloud-wait table, Risks.

### 9. Paused branches were never re-armed after the pause file went

- Answer: wake the robot when docs/LAND-PAUSED.md is deleted on main.
- Choice: a `push` trigger on main with paths [docs/LAND-PAUSED.md] on the new land-rearm.yml (no sleep for a push),
  not on land.yml: land.yml's push filter is land/** and a paths filter there would also filter those pushes. Keeping
  a re-arm going for days while paused would hold a machine for nothing.
- Covered: design.md D (land-rearm.yml), robot decision table row "docs/LAND-PAUSED.md on main", cloud-wait table,
  impact map row. Known limit written down: a delete pushed with the workflow key raises no push event; run ends and
  the 15-minute timer remain.

### 10. Part names: part-br-welcome counted as BR

- Finding: `part_of` uses `part-([a-z0-9]+)` (qa_report.py:70), so part-br-welcome reads "BR", while `parts()`
  (qa_report.py:245) reads "BR-WELCOME". `part_result` would then read the wrong part's pass or fail.
- Answer: use the same naming as `parts()`; test with part-br-welcome.
- Covered: design.md C "Part names" with its test, impact map row for `part_of`.

### 11. Task 6.2 left a choice of place for recording each branch's wait

- Finding: "before its continue, and after the chain inside the try" left the builder a decision; LandError raises
  before the wait is recorded.
- Answer: one exact place, covering the LandError path.
- Covered: design.md D: the line after `a, b = after_move(...)` opens a `try:` around the rest of the action-loop body;
  its `finally:` calls `note_wait`; `write_rearm` is called right before `raise` in the LandError block and after the
  loop. Task 6.2 is rewritten to match (other helper). Added while applying: a branch whose state could not be read
  now re-arms ("its state could not be read"), which would otherwise never be recorded.

## Timer question

- Question: part D's re-arm covers land.yml only; what of the other rare timers?
- Answer: new part H: start the fix-me sweep at the end of each iPhone run, the same way Android runs already start
  the fix-me record (tell-robot for runs the workflow key started; workflow_run for runs a person started). This
  removes the iPhone list's dependence on the 2-hour timer and closes change 6 task 3.2's wait. The outage alarm is
  not in this change (his backlog, F442).
- Covered: design.md H, cloud-wait table row H, impact map row for run_end.plan and fix-me.yml, "Android and iPhone".

## Not changed by this review

- Batching, the rebase hold, E (named cancel and guard), the fault row's run list and the Hand-over 5 flag answers
  stand as written.

## Second review (18 Dec)

A second goldfish-critic read the plan at commit dda308030. All 9 findings were decided by the testing chat the
same day. The proposal is updated here; design.md, the spec and tasks.md are updated by parallel helpers.

### 1. SERIOUS: a robot error saved a wait file before failing

- Finding: on a robot error the wait file is saved before the failing branch is noted; younger branches are never
  reached; the re-arm then sees "nothing waits" and sleeps; the 6.6 proof skips "nothing waits" runs; a repeated
  error resets the count.
- Answer: on a robot error save no wait file. The run counts as "did not finish": re-arm, count, stop after 6 with
  the warning. Update test 6.2(e), the robot decision table and the 6.6 proof (a run that ended in an error is never
  skipped).
- Covered: proposal D.2 and the "Other side" row "A robot sweep ends in an error"; design D, spec and tasks 6.2/6.6
  (other helpers).

### 2. Part H sweep can miss the iPhone run that started it

- Finding: fix_me.py lists only finished runs, and the sweep job has no wait step (the record job has one).
- Answer: pass the run id to the sweep and add the same wait step; task 8.4's proof checks the run is recorded, not
  only that the sweep ran.
- Covered: proposal "Out of scope" (the fix list's sweep for iPhone runs starts with the run's id); design H and
  task 8.4 (other helpers).

### 3. TF-138 relabels failed-part rows as WRONG TEST

- Finding: the known-faulty match relabels rows from failed parts, where the fallback line is not the cause.
- Answer: known_faulty skips rows from failed parts. A fallback line in a failed part is its own row kind, "INFO:
  server fallback line in a failed part (not the cause)": never WRONG TEST, never a time-lost row, never a reason to
  re-run.
- Covered: proposal C.1(b), C.5, C.7 and the "Other side" row "A failed part also logged the fallback line"; spec,
  design C and tasks (other helpers).

### 4. The 2-event limit has no headroom

- Finding: all 8 real lines end "Fetch request has been canceled", so the limit sits at the real level.
- Answer: those lines are allowed but do not count toward the outage limit (they are listed in the count line). Test
  with all 8 real lines (0 counted events) and a negative case of 3 other events (red "SERVER OR NETWORK DOWN?").
- Covered: proposal "Risks and guards", C.1(c), "Other side" 3rd-event row; spec, design C and tasks (other helpers).

### 5. Proposal disagrees with the spec

- Finding: the proposal said any red that is not an app bug re-runs (spec: Android qa-device.yml only); it said
  "check the outage alarm" (F442 is in his backlog); design G6 said "add docs/qa" (G6 is no checkout change; it reads
  main with git).
- Answer: the automatic re-run is for Android qa-device.yml reds on land/ branches only; iPhone runs and journeys
  keep today's rule. Remove "check the outage alarm". Fix design G6.
- Covered: proposal Mentor view, Owner summary ("What changes", "Who sees what", "Other side", before and after
  words, Cost, Proven?), G heading and G.2/G.4/G.9, cloud-wait row, lock 14, Out of scope, Capabilities, impact row
  for the re-run robot, Gate; C.6 no longer names the outage alarm; the outage-alarm lines now say F442 is in his
  backlog and nothing here relies on it. Design G6: other helper.

### 6. The failure count travels only along the re-arm chain

- Finding: other wakes reset the count to 0.
- Answer: work the count out from previous robot runs: count the consecutive most recent land.yml runs whose summary
  says "did not finish"; no input needed.
- Covered: proposal D.2; design D, spec and tasks (other helpers).

### 7. The main-branch fetch can be refused or make the clone shallow

- Finding: `git fetch --depth=1 origin main:refs/remotes/origin/main` (no +) can be refused and may make a full clone
  shallow.
- Answer: `git fetch --no-tags --depth=1 origin main` into FETCH_HEAD, read with
  `git show FETCH_HEAD:docs/qa/test-faults.jsonl`; in a full clone fetch without --depth.
- Covered: design and tasks (other helpers); the proposal names no fetch command.

### 8. The head match lets a different error through

- Finding: `head in allowed` lets a different [ForgeErr] line with the same millisecond, pid and tag through.
- Answer: every allowed line must itself match the fallback pattern; drop the head clause; add a negative test with
  a same-millisecond different error.
- Covered: proposal C.2 and C.7; design C, spec and tasks (other helpers).

### 9. The cancel guard passes any text naming cancel_run.py

- Finding: any statement containing "cancel_run.py" passes the guard.
- Answer: allow only when the command's program is python or py running scripts/ci/cancel_run.py (parse the command
  words; a comment or echo never counts); negative tests "gh run cancel 1 # cancel_run.py" and
  "echo cancel_run.py; gh run cancel 1".
- Covered: proposal E.3 and the impact row for cancels; design E, spec and tasks (other helpers).

## Part 10 fresh-eyes review (18 Dec 2026)

Fixed on land/landing-train, one commit each, every fix with a test red before and green after (tasks.md 10.3
Answers):
1. SERIOUS: label_job ran known_faulty again on a job log's first APP BUG line, so a job holding a known-faulty
   CAUGHT ERROR and a real JS ERROR read WRONG TEST and was re-run. label_job now trusts the printed labels.
2. The scan skipped every canceled fallback line from the outage count; now only a "(no answer)" one is skipped.
3. A "Robot record: cancelled" comment counted from anyone; now only from github-actions[bot] or aucksy.
4. A branch whose state could never be read re-armed the robot for ever; it now counts toward the 6-in-a-row stop.
5. The laptop cancel guard missed a quoted path to gh.exe and the list form 'gh','run','cancel' (fixed outside the
   repo, in ~/.claude/hooks/cancel_guard.py).
Items 6 and 7: kept as they are on the coordinator's call (6 errs on the safe side, 7 is harmless). Their exact
wording is in the reviewer's report to the coordinator, not in this change folder.
