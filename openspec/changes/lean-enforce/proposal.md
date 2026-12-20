# Proposal: the lean test framework, enforced by machines (F406 lean review, picks Y1 to Y6)

Tracker rows: F406

## Owner summary

**What he asked (20 Dec 2026, his words):** "I'm concerned that you might have made things very, very complicated.
Our whole framework is supposed to be lean ... optimize it to make it as lean as possible to achieve the same
result. And I also have a feeling that we might have left a lot of gaps." After the lean review he said: "Alright, go
with all 6, but please, we have to ensure that the framework is properly enforced."

**Mentor view (3 lines):**
- Right problem: most lost hours came from tests that were not updated or not tried, and from same-day framework
  edits by many chats. A new check per gap made the framework heavy.
- Better way: fewer checks, each one run by a machine. Every new check here replaces an old one.
- Do not build more now: after this change lands, framework changes stop for 7 days, then land once a week.

**What changes for each role:** members, gym owners, staff, trainers and HQ see nothing new. No app screen, word or
message changes. The owner sees these changes in how work reaches him:

| What | Before | After |
|---|---|---|
| A phone-tool branch after a rebase | A clean whole phone try-out stops counting after each main change, so a new 2.5-hour round, and the robot can loop | It still counts when main changed only files the branch did not change |
| A plan that changes a screen | The plan may forget the phone tests that read that screen | The plan must hold a list of those phone tests, made by a script |
| A fix to one test step | Other tests with the same weak step stay broken | A check finds every other test with the same step and refuses until each is fixed or explained |
| A test app link for him | The link can come before the tests of the changed screens pass | No link until those tests pass on the same code |
| Change cards | Each change has a card and a plan: the same proof is written twice | Cards stop. The plan and its check record carry the release safety |
| Gap list | 61 gap names, a new name for each gap | 6 families. A gap must use one of the 6 |
| Lost-time page | Copied by hand from the fault log | Made by a script from the fault log every time |
| Framework edits | Any chat lands one any day | Frozen 7 days, then one weekly batch. A fix for a proven faulty test still lands at once |
| Code tests on a try-out branch | A separate try-out round | The change's own build check is their try-out |
| A newer push during a long phone round | The robot stops the round and starts again (about 37 hours lost in one week) | A round older than 30 minutes finishes. The robot adds a short run of only the newly touched tests |
| The same tests twice before landing | The try-out round, then the robot runs them again | The robot uses the clean try-out result on the same code |

**Who sees what:**

| Who | What they see | What they can do |
|---|---|---|
| Members, owners, staff, trainers, HQ | Nothing changes in the apps or messages | Nothing new |
| The owner | Fewer red runs, fewer test app links that fail, one framework change a week | Approve the weekly batch as today |
| A Claude chat | Clear refusals that name the fix | Fix the plan, the test or the row, then push again |

**Other side:**

| Action | Who must know | What they see | How they are told | How fast |
|---|---|---|---|---|
| A chat pushes a test app branch with untried changed screens | The chat | The build stops before the app build, with the list of tests to try first | The run summary | Seconds after the build starts |
| A chat tries to land a framework change in the freeze | The chat | "Frozen until <date>" with the one exception | The robot log and the push check | At the push (seconds) and at the robot run (up to 30 minutes) |

**Design:** no new screen. Only robot, check and run-summary words change. The before and after words are in the
design (section "Words chats read").

**Questions:** none. He approved all 6 picks. The plan chat decided every detail inside them (decisions 0 to 14 in
the design). A fresh critic found 12 problems in the first plan; all are fixed (review.md).

## Mentor view

- **Is this the right problem?** Yes. The week of 14 to 20 December had 3,368 cloud runs. 44 faulty reds cost about
  76 clock hours. The top causes were tests that expected old words or old screens, new tests that never ran alone,
  and phone steps that looked off screen. 28 of 52 whole phone rounds on land branches came from framework edits.
- **Do most users need it?** The owner does: every faulty red delays a release. Members gain fewer bugs that reach a
  release.
- **Is there a simpler or better way?** Yes, and this change takes it. Keep the checks that catch real faults early
  (the try-out gate, the old-words guard, the landing robot). Remove the checks that only predict a failure from
  changed lines. Remove the second paperwork system (cards). Make each remaining rule a machine refusal.
- **What should we not build?** No new kind of test. No new dashboard. Not the next linked changes 12b, 12c and 12d
  (they wait for the weekly batch after the freeze; his pick Y6 A).
- **What does it cost?** One build of 29 tasks in the cloud. About 3 machine hours of runs. Risk: the release
  check moves from cards to plans. A mistake there could let an unproven change ship. The plan proves it with the
  real release range before the change lands.
- **My recommendation:** build it as one change, at once, after the try-out gate lands. Then freeze.

## Agreed-behaviour lock

Each line becomes a requirement in specs/test-trust/spec.md.

1. "Alright, go with all 6, but please, we have to ensure that the framework is properly enforced." (20 Dec 2026
   05:39 UTC, testing chat). Each pick is enforced by a machine check, not by a note.
2. Y1 A (20 Dec 2026, his yes to the lean review): framework fixes land in ONE weekly batch; a proven faulty red's own
   fix still lands at once. (The global rule line was already changed by the testing chat.)
3. Y2 A: the change's own branch build check is the try-out of its unit, worker, panel and journey tests; its red
   counts apart, like a lab/ red.
4. Y3 A: retire the card files, the card check and the wrong-test part of the red-main hook; the plan's verify record
   and Gate lines carry the release protections: every app commit names a change, a release refuses unverified
   changes, and a switched-off feature still needs its switch-off proof.
5. Y4 A: the gap register has 6 families (old test not updated; new test untried; flow off screen or timing; checker
   wrong; cloud; paperwork); a repeat redesigns the stage.
6. Y5 A: the time-lost page is made from the fault log.
7. Y6 A: 7 days with no new framework change after this change lands, except proven faulty-red fixes.
8. The next small change after the try-out gate (testing chat notes, 19 and 20 Dec 2026): (a) the plan lists every
   flow that reads a changed screen, word or control, made by a script, and the same commit updates them; (b) a fix
   that changes one step sweeps every flow for the same step pattern, generic for any shut row or hidden control,
   with exceptions; (c) test app and combined-branch pushes need every affected phone part green on that commit or
   "none: <reason>"; this replaces the changed-lines-only fail of the flows check.
9. Lean review order of work (approved with the 6 picks): fault rows only through the fault-log tool's `add` command;
   the pre-flight after landing removed; the warn-only "Phone flows to check" step removed; the robot reuses a clean
   try-out run on the same code; a push does not cancel a whole round older than 30 minutes.
10. Hard rule log-every-improvement-chance (18 Dec 2026) and global rule 9: every hook, rule or playbook edit here
    is listed below for his yes; his yes of 20 Dec 2026 covers the ones each pick needs.
11. The first part (testing chat, proven 20 Dec 2026): a clean whole Android try-out is keyed on the branch's own
    changed files (its diff from the merge base) and stays valid across a rebase that brings in only files the branch
    did not change, so the robot's own rebase cannot loop; the try-out refusal from a full ref names lab/<name>, not
    lab/heads/land/<name>.

## Roles and surfaces

- Roles: none of member, owner, staff, trainer or HQ sees a change. The readers are the owner (run summaries, the
  gap list, the lost-time page), Claude chats, the landing robot, the release check and the nightly runs.
- Surfaces: GitHub Actions (build check, try-out lane, test app build, robot, release workflows), the laptop push
  check, the Claude hooks (plan guard, lost-time hook, red-main hook), the brain gap list, the fault log.

## Changes to how Claude works (global rule 9: covered by his yes of 20 Dec 2026)

- Plan guard hook: needs the "Rows:" line and the flow list in plans; counts a gap row only with a family name.
- Lost-time hook: a try-out row is settled; a gap row counts only with a family name; the hand-copy check goes.
- Red-main hook: the wrong-test part (the "Test changed because" card line) goes; the red-main part stays.
- Rule note "no-fix-without-the-no-gaps-framework" is retired with the retire tool.
- Plan rules file (openspec/config.yaml): two rule lines (the Rows line, the flow list).

## Out of scope

- 12b, 12c and 12d of the try-out work (after the freeze, through the weekly batch).
- Any app, panel, HQ, Worker or database change.
- Fixing the 104 body-part step hits on the F438 branch: the F438 chat clears them when it rebases (the check says
  where).
- The iPhone night run that has been red 6 of 6 nights (lean review serious find): its own fix, not this change.

## What goes away (his yes covers each: picks Y3 and the lean review order of work)

Nothing a member, owner, staff, trainer or HQ user sees. For the owner and chats: the change cards and their check;
the warn-only "Phone flows to check" summary; the pre-flight run after a landing; the changed-lines part of the
flows check; the wrong-test card line in the red-main hook; the hand-copied lost-time page; the try-out round for
code tests.

## Root cause

This change carries the stage fixes for gaps that already have rows in the gap register (FIX-ONE-STEP-PER-RUN,
PREVIEW-GATE-ONLY-AT-LANDING, NEW-TEST-NOT-RUN-ALONE, TEST-NOT-UPDATED-WITH-CODE). Those rows name the stage and why it
missed: one fixed step was never compared with the same step in other flows, and the test app link had no gate of its
own. The fixed stages are the step sweep and the test app gate. Re-running them on the F438 branch before commit
2d41f2ca9 refuses: the gate names parts C, E, F, I, LINK1 and LINK2, and the sweep names the unguarded body-part steps.

## Split

One change, 29 tasks, at the testing chat's request (20 Dec 2026). It needs one landing, no release. The first part
fixes the try-out gate itself, so it lands after the gate (12a); 12a still needs one clean whole round on both phones
to land.

## Gate

- Lane: Standard (CI, test tools and the release check; no money, member data, login, workout logging, notifications, watch sync or app upgrade; the release's whole phone rounds on both phones stay the final proof)
- Chat: ee940691-bcbc-4244-840b-0fc0d25a3c92 (plan chat, a side session of the testing chat 934d14cf-54bc-4a3a-b0ea-42336fae3446, app id local_16e560bc-e242-44c5-9d10-6a7e38271da7); the build chat writes its own id here
- Source: new work (his lean review ask, 20 Dec 2026)
- Rows: F406
- Critic review: goldfish-critic, 20 Dec 2026, 12 finds (8 serious, 4 significant), all fixed in the plan (review.md)
- Preview: no: nothing a member sees or does in the Android app changes
- No new design: no new screen, card, pop-up or page; only robot, check and run-summary words change (listed in the design)
- Owner yes: "Alright, go with all 6, but please, we have to ensure that the framework is properly enforced." (20 Dec 2026 05:39 UTC, testing chat 934d14cf-54bc-4a3a-b0ea-42336fae3446)
- Owner yes, part c (the preview/ phone-test gate, tasks 4.4 and 4.5): "Talk to Faulty Tests chat ..if it has not done it already then do it" (20 Dec 2026, relayed by the R-1103 chat local_3a80703d)
- Test-framework decisions are the testing chat's (his words, 20 Dec 2026, relayed by local_3a80703d: "I will not take that decision. All the decisions for test framework is being taken by that faulty test app. So give it to that chat."). Decision B (task 4.5b) taken under it.
- Build starts: only after the try-out gate (change new-flow-preflight, 12a) is on main; part c (tasks 4.4 and 4.5) is built early on a branch off land/r1099-12a-gate and lands right after 12a
