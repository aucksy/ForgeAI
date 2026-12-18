# Critic review: machine-wait (F406 change 10)

goldfish-critic, fresh and read-only, extra high effort, 18 Dec 2026. It read the change folder, docs/system-map,
openspec/specs, openspec/config.yaml, faster-check's spec, the code the design names, and main's newer copies of
openspec/specs/test-trust/spec.md and docs/qa/test-faults.jsonl (main moved after the plan's copy: wait-guard was
archived into test-trust by R-1073, and main's fault log now ends at TF-123).

Result: 2 A, 9 B, 4 C. Grades: A = would break a check, the robot, a push or a run, or leave a task a medium builder
cannot finish; B = would cost a red run, a weak proof, a missing scenario or neighbour, or a builder decision;
C = wording or nice to have. Testing decisions are ours (decision 39): each find has the planning helper's answer.

## Finds and answers

### 1. A: task 2.1 points the builder at a test harness that does not exist
Find: C6.3 says "the same harness as scripts/ci/test_fix_me.py lines 345 to 369 (find it with grep -n "maestro() {"
scripts/ci/test_fix_me.py)". That grep prints nothing; lines 345-369 test upart(), not maestro(). No test anywhere
runs maestro(). By the tasks header the build stops there. Proven by code.
Answer: accepted. C6.3 gets the whole bash harness written out (cut maestro() from run-device-qa.sh from
"\nmaestro() {" to the first "\n}\n"; stubs log, exact_on, free_maestro, qa_why that sets WHY_START=0; RESETS=0;
OUT and PATH set; a fake T/bin/maestro that appends to T/calls, prints T/said.txt and exits 1; one call; run with
bash). test_fix_me.py is no longer named.

### 2. A: exercise clips at 40 at once bring back the long waits
Find: C11 raises exercise-clips.yml max-parallel from 20 to 40. About 128 clip recipes at about 12 minutes each: a
full batch holds all 40 machines for 40 minutes or more, and every build check started then waits. The proposal
itself says clip batches "can now take all 40 machines". Proven (the 40); batch length suspected.
Answer: accepted (rule plan-shows-cloud-wait: a plan that would bring back long waits changes its jobs first).
max-parallel stays 20; only its comment changes, to say why (half of GitHub Pro's 40, so build checks keep the other
half). The clips scenario becomes a "still works" scenario; the design's cloud-wait section gives the batch numbers.

### 3. B: in the "wait" state both parts wait 60 seconds, then both join
Find: part X sees part Y past the start of its upload and answers "wait"; Y then reaches its own decision step,
sees X unfinished but past its upload, and also answers "wait". Neither can end while waiting, so both give up after
60 seconds and both join. This happens whenever the last two uploads overlap, not only "in the same second". Each
such check takes about 60 seconds longer and shows a failed merge step. Proven by reading part_state.
Answer: accepted. part_state breaks the tie. For another part that has not ended and has started its upload:
its step "Is this the last journeys part?" in progress: the higher part number joins (the lower answers "not");
that step completed: its join step "One set of UAT pictures (dashboard-uat-pictures)" started, or completed and not
skipped, means it joins ("not"); completed and skipped means it ends without joining (counts as ended); not listed
or queued means "wait". Four new pure tests; the spec scenario is rewritten. Planning hand-over 7 adds one rule: the
join step is read for every other part first, ended or not, so a part that joined and then ended is never joined
again.

### 4. B: the spec delta no longer fits main
Find: test-trust now exists on main. The proposal still says it is not on main and lists it as new; the "(today)"
requirement "A branch with no merge base keeps the old hold rule" repeats main's scenario "files not known keep the
old rule"; main's scenario "the robot passes the branch's own files" (git diff --name-only) becomes untrue after C14
adds --no-renames; the delta's Purpose is ignored for an existing spec. Proven.
Answer: accepted (the planning helper found the same). test-trust moves to Modified Capabilities. The no-merge-base
"(today)" requirement goes. A MODIFIED "An overdue lock holds only the branches it touches" carries main's full text
with `git diff --no-renames --name-only` and a renamed-test scenario. The phone planner's rename stays one ADDED
requirement. The delta's Purpose section goes.

### 5. B: other open specs and the system map keep the old limits
Find: faster-check's scenario "two build checks side by side fit the account" (at most 9 machines, the 20 jobs);
release-gate-per-test's "at most 3 partial runs per phone" and its scenario "three runs"; the system map's F-server-605
journey files say "up to 20 at once" (5 places). Once archived, the specs contradict 11 and 6. Proven
(openspec/changes/faster-check/specs/test-trust/spec.md:40-42, openspec/changes/release-gate-per-test/specs/
test-trust/spec.md:231,237, docs/system-map/journeys/F-server-605.json, docs/system-map/journey-types/F-server-605.json).
Answer: accepted. Those lines are edited in the same code commit (exact old and new text in C13), added to "Files",
with grep proofs in the tasks.

### 6. B: the one-try rule never applies in whole phone runs
Find: part_u731 and part_u775 are also called straight from the uat chain (run-device-qa.sh lines 2327 and 2330),
not through upart, so QA_ONE_TRY_PART is empty in a whole run and the spec sentence is false there. The line "PASSED
on its first try (it never runs twice)" prints only through upart (lines 5648 and 5663), so task 8.5's proof may never
appear. Proven by code; whether the robot runs a whole round is suspected.
Answer: accepted. Each of the two part functions declares `QA_ONE_TRY_PART=<its name>` on its own `local` line (bash
locals are seen by the functions it calls, maestro() included, and end with the function), so both paths get it.
The upart edit goes. The chain lines are never edited (qa_shards.py reads them with `^\s*part_(u\w+)\s*$`). A new
test pins that every NO_RETRY part's function names itself. Task 8.5 accepts either the upart line (a partial run) or
the uat job's success (a whole round).

### 7. B: some phone runs can go red where today they get a retry
Find: today the wrapper retries any driver death in every flow, u731 and u775 included. After C4 a death after a step,
or with no step record, is never retried in those parts. The owner summary says the test "gets one more try, even in
the two tests that never run twice", which hides the trade-off. Proven.
Answer: the design stays (decision 39): a retry after a step repeats a phone-changing step on a changed phone (the
reason for R-1069) and can give a false red or a false green; such a red is labelled a cloud fault, never an app bug.
The 17 Dec death (u775 flow b, during 'deviceInfo') came before any step, so it is retried. The owner summary and the
lock table now say this plainly.

### 8. B: the measurement leaves the build hanging
Find: task 8.8 waits up to 7 days before verify, and nothing tells the owner. Proven.
Answer: accepted. Verify and archive no longer wait. Task 8.8 runs machine_load.py once for the latest weekday
before the task; its 3 lines go to pro-gain.md; when the peak is 20 or less the file also says the planning chat
measures again on the first busy weekday. The build chat's final report carries exact words for the owner.

### 9. B: eight requirement texts are over 500 characters
Find: split "Build-check pictures and traces downloads (today)", "The last journeys part joins the pictures", "Maestro
driver deaths get one more try (today)", "A phone driver death before the first step gets its one more try", "Fault
numbers never clash across branches", "The iPhone share-picture step has room and puts the clock back", "Every limit
sized for the account's machines fits 40 jobs and 5 Macs" and "The gain on 40 machines is measured".
Answer: accepted, split as the critic proposed (the clips limit is no longer one of them).

### 10. B: the push stop applies to every branch, not only land/ and main
Find: C8's id_clash has no branch check, so a plan/ or pics/ push that changes the fault log is stopped too; D3 and the
spec say land/ or main. Proven (prepush_fast.py:175-185).
Answer: accepted. id_clash starts with unknown_hold's branch guard; a new test for a plan/ push; task 3.3 expects
"FAILED (errors=6)".

### 11. B: the code names fault numbers that are not on main
Find: comments and a test name use TF-125 and TF-127 (test_tf127_device_server_died_is_a_cloud_fault). Main ends at
TF-123; those rows live on other branches and may be renumbered. Suspected.
Answer: accepted, and proven: on origin/land/flaky-fence TF-125 is a different fault ("iOS driver not ready in time")
from the share-step timeout the design calls TF-125. Code, test names and the spec name run ids instead.

### 12. C: a part stopped by its 30-minute limit joins nothing
Find: its decision step never runs; the parts that ended earlier answered "not"; the 3 part downloads stay. The old
separate job still joined then. Suspected.
Answer: accepted as a known limit, no change: that part is red anyway and every part download stays. One line in
Risks.

### 13. C: some proof lines are slightly off
Find: task 1.3's red run also errors test_downloads_keep_their_names, so the line is "FAILED (failures=1, errors=1)",
and a "FAILED (" line names no test; task 8.4's size check can go red when main's run had a red part.
Answer: accepted. Each red-first task quotes the exact FAIL:/ERROR: lines and the "FAILED (...)" line; task 8.4
compares with the newest successful full run on main.

### 14. C: the proposal's Impact undercounts release_preflight.py
Find: C7 also changes its scan_lines call. Harmless in CI.
Answer: accepted: the Impact line names the scan_lines call too.

### 15. C: 6 re-runs per phone can still squeeze checks at release time
Find: 2 phone profiles, so up to 12 partial runs at once; with two whole phone runs (18) that leaves about 10.
Answer: accepted: the cloud-wait section states it with measured machines per partial run.

## The planner's choices the critic checked
part_state's name, `!cancelled()` on the join steps (see find 12), continue-on-error on the decision step,
machine_load.py through `gh api`, scan_lines with `taken=()`, renumber leaving references of two branch rows alone:
all fine.
