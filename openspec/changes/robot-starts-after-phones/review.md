# Review: robot-starts-after-phones (R-1077)

Goldfish-critic, extra high effort, 17 Dec 2026 (agent af65aac0bccb27190). It read the plan, the workflows and scripts
on main 21702262f, change 3's ci.yml and the merged land.yml. Every find is answered; the fixes are in the plan files
and the three scripts of design.md Appendix B, tried again (main: before "FAILED (failures=2, errors=2)", after 24 OK;
on top of 7a; on change 3's ci.yml).

## A: must fix

| Find | Answer | Where |
|---|---|---|
| A1. fix-me goes red when the cloud re-run starts try 2 first: its wait accepts only "completed" and a phone re-run lasts longer than 15 minutes. Also for a person's run. | Fixed. tell sends the try number (`attempt`); the event path uses `workflow_run.run_attempt`. `wait --attempt N` stops at once with go=false and exit 0 when a newer try is going ("its own end tells again"). Same for land.yml and the cloud re-run. Tests test_a_newer_try_already_going_is_left_to_its_own_end and the Wiring ATTEMPT checks. | run_end.wait; design D5; spec "The cloud re-run got there first" |
| A2. Nothing stops 7b landing before 7a, and then every fix-me save re-tests every waiting branch. | Fixed. Task 0.1 also needs `def hold_for_main` in main's land.py, else stop. | tasks 0.1; proposal recommendation |

## B: should fix

| Find | Answer |
|---|---|
| B1. tell-robot can still turn a run red (only the step had continue-on-error; retries can pass 5 minutes); land.py, phone_gate.py, red-flows and qa_label read the overall result. | Job-level `continue-on-error: true`, limit 10 minutes, and a 90-second budget inside tell. Wiring asserts the job setting. D2's "gates read jobs by name" claim corrected. |
| B2. API budget: new callers; wait polls on 403/404. | wait stops at once on a 4xx; start never repeats a 4xx. Design Risks gives a busy-hour estimate (about 310 calls in an hour with 16 told runs, against about 1,000; most are the fix-me reads R-1050 already planned). |
| B3. No workflow_call exists; the release starts ci.yml on the tag with the workflow key, so that run is told. | Scenario replaced: "The release's check of a tag" (told, "nothing to start", never red). Plan test for v1.2.3. Context table and D2 corrected. |
| B4. Risky paths had only mocked proof. | Live proofs added: a person's re-run (task 3.1b) and a cancelled robot run (3.1c). A red robot run is proven live when one happens in 7 days, else by tests (3.2); making a flow fail on purpose was rejected (it would put a red test on purpose into the robot's path). |
| B5. The cloud re-run's try 2 of a person's run may get no event. | tell-robot also runs when `github.triggering_actor` is the bot. Safe if GitHub sends the event too: fix_me.record keeps a run once, qa_label refuses a second re-run. Test in test_tell_never_raises_and_says_what_it_did; scenario "The cloud re-run re-runs a person's run". |

## C: minor

| Find | Answer |
|---|---|
| C1. Cancelled runs are told and start fix-me for nothing. | plan gets `cancelled` (RUN_CANCELLED): no fix-me for a cancelled run with no failed job; land.yml still hears of it. Scenario "A cancelled run gets no fix list"; live proof 3.1c. The newer run of a cancel group may wait the seconds tell-robot takes: accepted. |
| C2. The 422 fallback gains nothing and hides a wiring fault. | Dropped. A 4xx is one try, then the warning with the by-hand command. |
| C3. A red check of main wakes nothing. | Every robot check of main wakes land.yml (green or red). |
| C4. An iPhone timer run could be told twice after a robot-landed edit of ios.yml. | `github.event_name != 'schedule'` in the condition. Scenario "A timer run is not told". |
| C5. The system-map task did not match the design, and its search text was not in the file. | Task 4.3 gives the exact compact text to find and replace (found once in features.json); only the two workflows (gaps.json tracks no scripts/ci file). |
| C6. The proof comment stays on main outside the card's file list; the "no loop" claim was too strong. | The card's file_boundary names `apps/mobile/qa/p1-plates.yaml`; the comment says what the part's end does. The proposal now says tell starts no test run, and land.yml's own starts stay bounded by land.py's retry limits. |
