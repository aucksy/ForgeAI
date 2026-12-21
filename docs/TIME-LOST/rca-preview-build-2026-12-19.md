# Whole-framework root-cause review: the combined Preview app, 19 Dec 2026 (R-1103)

Build: MettleUp Preview, 1a + 1b + F438 together (build 50338295866, mettleup-preview-onboarding-1a-1b.apk).
He found 13 problems. 8 were against what we agreed. The hard target is at most 2 per test build, so core rule 21
asks for a review of the whole framework, not only of each gap. Written by the faulty-tests chat
(934d14cf-54bc-4a3a-b0ea-42336fae3446). The build chats (1b, F438, F396) add their own root causes per gap.

## The 8 gaps and their types (rows in D:/Brain/Dev-Framework/gap-register.md)

| His find | Gap type | Stage that should catch it |
|---|---|---|
| #1/#9 Workout flips to Gym after sign-in or skip; skip asks to verify | VERIFY-BY-READING (new) | verify |
| #2 New routine, add exercise: no exercises | NEIGHBOUR-NAMED-NO-CHECK (new, fixed 19 Dec) | impact map, critic |
| #3 QR opens the join page, not the app or Play | CLAIM-WITHOUT-RUN (new) + SWITCH-OFF-IN-TESTED-BUILD (repeat) | verify, the message to him |
| #4 Notification ask right after WhatsApp verify | VERIFY-BY-READING | verify |
| #5 "Ask the desk to add me" fails; no panel alert | CLAIM-WITHOUT-RUN + WAIT-NEVER-RECHECKED (repeat) | verify (other side) |
| #6 Panel shows 1200 + 500 = 1700 on steps 1-2 with no plan | NUMBER-NOT-READ (new) | screen review |
| #10/#11 Finish screen differs from the agreed board | BOARD-NOT-COMPARED (new) | screen review, verify |
| #12 A second pop-up after the gym-logo add | CONTROL-UNTESTED (repeat) | tests, verify |

Not gaps: #7 and #8 are new ideas. #13 (routines hidden below the body-part card on a big phone) is a new layout
ask unless the F438 board showed both. The F438 chat checks that.

## The one cause under all 8 ("why" until it is a process cause)

1. Why did he find them? The Preview link went to him before anyone ran the build.
2. Why did nobody run it? The Preview stage (F408, 17 Dec) gets the app to him about 15 minutes after the build,
   before the long cloud tests. Its purpose was feel problems ("the real user experience flaws"). Our own
   verification did not move with it. verify.md and the phone UAT still run later, at landing.
3. Why did that not look wrong? Each build chat sent a "what to try" list written from the plan, not from runs. A
   list from the plan reads like proof.
4. So the process cause: **between "build done" and "link to him" there is no stage that runs the plan on the
   real built app and the live system.** Each of the 8 is a scenario or neighbour that one such run shows:
   - a run through each way in (#1, #4, #9);
   - the routine editor neighbour (#2);
   - a live QR scan and a live desk ask (#3, #5);
   - a picture read for numbers (#6) and next to the board (#10, #11);
   - each control pressed (#12).

Repeats: SWITCH-OFF-IN-TESTED-BUILD, CONTROL-UNTESTED and WAIT-NEVER-RECHECKED were already in the register (16 to
18 Dec). The rule says a repeat redesigns the stage. Patching it is not enough. The redesign is below.

## Proposed fixes (one list, for his yes; each replaces or simplifies an old step)

1. **Preview proof before any link.** After each Preview build, a fresh agent (high effort) runs every plan scenario
   and every impact-map neighbour:
   - Where: on the Preview APK in the cloud emulator. iPhone scenarios run on the simulator build. Server and panel
     scenarios run against the live test gym (Crispy Curves).
   - Phone runs go through the 12a try-out lane, so a bad step never makes a faulty red.
   - It writes verify.md: one row per scenario, with a picture or a dated live read. A unit test or a code read is
     not proof for a screen or live scenario.
   - The link goes to him only when every row is PASS, or when a row is marked "known, being fixed".
   - Replaces: the later verify step. That step now runs once here. At landing it re-checks only what changed since.
   - Also replaces fix 2 from this morning (the quick check of the main journeys). The main journeys become standing
     neighbours of every app plan.
   - Cost: about 20 to 30 more minutes before the link (about 45 in all, against 15 now). The whole 2-hour run still
     comes after his look. About 100k to 150k tokens for one high-effort agent per Preview.
2. **The "what to try" list is made from PASS rows only.** This covers phone steps too. A step we tell him to do
   on his phone (a setting, a scan) runs first on the cloud emulator the same way: the same app and the same way
   in, such as a camera scan rather than a test command. If it has not run, it is sent as "untested, try it".
   This came from the F396 chat on #3: the step was never run; the likely cause is a scanner that opens its own
   browser tab; and the web "Join in the app" button never opens the Preview app.
   A script builds the Preview message from verify.md. A free
   "should work" line about a live part is refused. Replaces the hand-written list.
3. **One picture review that reads the board and the numbers.** The reviewer gets three things for each changed
   screen: the built picture, the agreed board picture next to it, and the state line (who, which step, which
   plan). It answers 3 things: what differs from the board; each number against its label and the state; and the
   feel questions. Replaces the separate fresh-eyes picture review (one reviewer, not two).
4. **A board that drops a part of today's screen needs a task.** This came from the F438 chat on #10: board 8 left
   out the grey "Kg lifted today" card, and no task said "remove it", so the build kept it. In the design step, each
   board frame is put next to a picture of today's screen. A part that is in today's picture but missing from the
   frame must have a task line "remove <part>". Removing a part members see also needs his own yes (core rule 8).
   The plan check fails without the task. This becomes part of the machine plan after 12a; until then the design
   step does it by hand. The builder also builds from the board picture, not only from the task words.
5. **Done 19 Dec (his yes "Yes, add both"):** the plan gate refuses an impact map whose named journey has no
   still-works check (NEIGHBOUR-NAMED-NO-CHECK).

Rule edits these need (waiting for his yes on the exact text):
- MettleUp rules, step 5. Old text: "a Gate 'Preview: yes' change goes to preview/<id> first". New text: "... goes to
  preview/<id> first; the link goes to him only after the Preview proof (verify.md all PASS on the Preview build)".
- Quality playbook: the verify brief moves before the link and adds "a picture or a dated live read per scenario;
  the board next to each changed screen; every number read against its label". The fresh-eyes line merges into it.

Where it is built: a new change after 12a lands. Its phone runs need 12a's try-out lane. Until it is built, each
build chat does fixes 1 to 3 by hand: it sends the scenario parts through `python scripts/ci/qa_dispatch.py`, reads
the pictures, and sends a link only when every row passes.

## Proof the new stage flags the old gaps (to do once it is built)

Re-run the Preview proof on build 50338295866 with the three plans (onboarding-signup-fixes, desk-adds-missing-member,
pick-exercises-by-body-part plus first-workout-to-routine). It must flag #1, #2, #3, #4, #5, #6, #10 and #12.

## Faulty reds 18-19 Dec, by family (added 19 Dec, testing chat)

Rows: docs/qa/test-faults.jsonl. Minutes are the main chat's count (22 rows since 18 Dec, about 826 run-minutes).

| Family (rows) | About | What stops it | Live today? |
|---|---|---|---|
| Scroll or in-view (TF-143, 144, 147, 160) | 335 min | Scroll and direction lints (catch a missing scroll in the flow itself). TF-160 (another change grew the screen) is caught only by a try-out round of the merged app, and stopped at source by the 12b shared tap step (scroll until the target is at least half visible) | Lints: yes. Try-out lane: no (12a). Shared tap step: no (12b) |
| New test not run alone (TF-146, 154, 156, 157) | 200 min | 12a try-out lane: a new or changed flow runs alone on a lab/ branch first, all faults in one run, and a lab red is not a faulty red | No (12a, on land/c12a-a5) |
| Old tests not updated when the app changed (TF-149, 153, 155) | 160 min | 12a push check reads the step list from main when main is newer (TF-153); a land-on map (screen -> markers) that flows_to_check.py reads when a landing path changes (TF-155); the push check runs the touched test files (TF-149) | Part: the push check runs quick steps by READS (e54251d90). The rest: no (12a) |
| Check not run before push (TF-141, 142, 159) | - | Push check runs quick steps by READS (live); it also runs test_test_faults.py when the fault log changes (12a) | Part |

Not yet a row: 1a's uat1a reused one phone number, so the live limiter blocked it ("This number was tried too many
times today", run 50473860743, inside TF-162). Stage fix (12b input): each flow that sends a phone code takes a
number made from the run id, never a fixed one.

Reporting: the 18 Dec owner words asked the chats that day to log centrally AND tell the testing chat. The 1b chat
logged the rows only, and the testing chat did not read the fault log, so TF-155 to TF-160 reached the plan late.
Fix (no new guard): the testing chat reads new fault-log rows itself each time it works (pull, not push), and the
daily sweep (scripts/ci/sweep_gaps.py) lists any row with no gap-register line.
