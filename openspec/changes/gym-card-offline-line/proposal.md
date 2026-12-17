# Proposal: the offline Gym card line shows every time in test builds (phone test U1014)

## Owner summary

**What you asked (17 Dec 2026, evening):** "If this bug about no internet is going to hold the release for testing
framework, then yes, fix it. I'm telling you, I need the testing framework out, whatever it takes."

**My view in 3 lines:**
- Right fix. The phone test is not wrong: the app saves two different answers in test builds and the last one wins.
- Members never see it. Store builds save the same answer in both places, so nothing changes for them.
- One small shared rule fixes it for the test step that blocks the release and two more test steps like it.

**What you will see:** the phone test U1014 passes its "no internet" step on the first try, 3 times on your phone
settings and 3 times on the default phone (one pass alone could be luck), and the iPhone's two matching tests pass.
Then the release block on U1014 goes away. Nothing on any screen changes.

**What changes for each role:**
- Member (store build): nothing. Same screens, same words, same saved plan.
- Member (test build on the cloud phone): the Gym tab's offline card now always says "No internet. As of <time>
  today." under the same test answer it showed online.
- Gym owner, staff, trainer, HQ: nothing. The gym panel and HQ are not touched.

**Before and after (test builds only, the cloud phone, internet off):**

| | Before | After |
|---|---|---|
| Gym tab, "My membership" | About half the runs: the declined card with no "No internet" line, so the test fails | Every run: the declined card with "No internet. As of 7:42 pm today." |
| Workout tab and reminders | Could follow the server's raw answer instead of the test answer | Follow the same answer the Gym tab shows |

**Questions:** none. Your yes above covers it; the plan only touches test-build behaviour.

## Mentor view

- **Right problem?** Yes. U1014's offline step failed on about half of the cloud runs (fault rows TF-084, TF-085,
  TF-088, TF-095, TF-096, TF-121), and the release check now blocks on it. Earlier fixes changed the test's waits;
  the real cause is in the app: two parts of the app save the phone's offline copy of the membership, and in test
  builds they save different answers. Whichever save finishes last wins, so the test is a coin flip.
- **Do members need it?** No member sees the bug: in store builds both parts save the same server answer. The fix
  matters because a release cannot pass its phone check while U1014 is a coin flip, and he wants the test
  framework out.
- **Simpler or better way?** The smallest fix is one shared rule ("what this build shows for a server answer") that
  every save uses. I rejected drawing the "No internet" line from what is on screen instead of the saved copy: it
  changes what members see offline and needs a new design. I also rejected only making the test wait longer: the
  coin flip stays.
- **Fix the whole family:** a third part saves the same copy, the Workout tab's "Your plan ends" card. It has the
  same coin flip in test builds after the made-up "found" verify. It uses the same rule in this change. The same
  rule also closes the R-917 "found" stand-in and the F123 pass stand-in, which flip the same way.
- **What not to build:** no new words, no screen change, no change to how a store build reads, keeps or shows the
  plan. No change to the test flow's steps.
- **Cost and risk:** about 40 lines of app code, one new test file, 6 Android phone runs and 2 iPhone trials (cloud
  time only, no money). Risk is low: in store builds the
  rule hands back the server's answer untouched (a test proves it is the very same answer).
- **Recommendation:** build it now, Standard lane, ahead of the release.

## Agreed-behaviour lock

| What he agreed | His words | Date, where | Spec requirement |
|---|---|---|---|
| Fix the no-internet bug if it holds the release | "If this bug about no internet is going to hold the release for testing framework, then yes, fix it." | 17 Dec 2026 evening IST, main chat | Test builds keep what they show |
| The test framework release comes first | "I need the testing framework out, whatever it takes." | 17 Dec 2026 evening IST, main chat | Phone proof scenarios |
| The offline card shows the kept answer with "No internet. As of ..." (R-1014 lock ON-C, offline stage) | R-1014 card, 12 Dec 2026: "the kept declined card with 'No internet. As of ...'" | docs/designs/R-1014.md and the U1014 flow | Kept answer shows offline (today) |
| A test build's made-up answer is kept like a real one so the offline test sees the real kept path | R-1014 build note, 12 Dec 2026 | MembershipCard comment R-1014 | Test builds keep what they show |
| A "Verify your membership" answer from before never shows again offline (R-917) | R-917, Dec 2026 | membership.ts staleAfterVerify | Kept answer shows offline (today) |
| Store and GitHub release builds never carry the made-up answers or stand-ins | R-1014, F123, R-917 notes | membershipQa.ts, membership.ts | Store builds unchanged |

## Root cause

**What he saw:** the release check blocked on the protected phone flow U1014 ("red then green" several times in 7
days), after six red runs that were filed as test faults (TF-084, TF-085, TF-088, TF-095, TF-096, TF-121).

**Stage that should have caught it:** tests, at the red-test labelling step (each red run gets a label: real bug or
faulty test). The first reds had a real test cause (the come-back re-read waits a minute, fixed by R-1043), so the
later reds were filed the same way without tracing the app.

**Why it missed (asking why until it is a process cause):** the label looked at timing in the flow's log, not at the
code that writes the state the failing step reads. Why? No rule asks the labeller to list every writer of that state
before a second "faulty test" label on the same step. Why does that matter here? The difference exists only in test
builds (a made-up answer against the server's own), so a store-build reading of the code shows one consistent
answer. Cause type: tool blind and no rule.

**Gap type:** FLAKE-IS-TEST-BUILD-RACE (new): a flaky protected phone step is labelled a test fault while the app has
two writers of the same saved state that disagree only in test builds. The register holds FLAKY-TEST-NO-SPLIT for
flaky reds in general; this is a narrower type and the first of its kind.

**Fix to that stage (proposed, needs his yes as a change to how I work):** before a second "faulty test" label on
the same flow step, the labeller runs the impact scan on the state the step reads (here: the kept membership) and
lists every writer; two or more writers with different inputs = label it a possible app race and trace it first.

**How re-running the fixed stage flags it:** the impact scan on the kept-membership file lists its users: the Gym tab
card, the reminders and the Workout tab card all save it, one of them from the raw server answer. That is two
writers with different inputs, so the second label on TF-088's step would have been "possible app race".

The gap's row is in D:/Brain/Dev-Framework/gap-register.md, naming this change.

## Roles and surfaces

- Member app, Android and iPhone (shared code): the Gym tab's "My membership" card, the gym reminders' read, the
  Workout tab's "Your plan ends" card, app start (one flag read from the build's settings). Test builds only change.
- Wear OS and Apple Watch: not touched (they never read the membership copy).
- Gym panel, HQ, the database, messages, website, join links: not touched. No server call is added or removed.

## Out of scope

- Drawing the "No internet" line from what is on screen instead of the saved copy (changes what members see).
- A store-build watch item: an older reminders save landing after a newer card save. Both save the same server
  answer in store builds; the newer one is at most seconds newer, and the next read corrects it. Rare and
  self-correcting; it stays as it is and is listed in design.md for a later look.
- The background job's read when the app was started by Android with no screen: the test answers live only in
  memory, so that read keeps the server answer (today's behaviour; it only runs when the copy is 6 hours old).
- Relabelling the old fault rows; the stage fix above needs his yes first.
- Any change to the U1014 flow's steps or waits.

## Removals

None. Nothing users see goes away or is hidden.

## Capabilities

### New Capabilities

- `gym-membership-card`: the Gym tab's "My membership" card and its offline copy on the phone: what is kept, who
  keeps it, and what shows with no internet (baseline written from today's code, plus this change).

### Modified Capabilities

None (no spec exists yet for this area; the baseline is written as new).

## Impact

- Code (apps/mobile): membership.ts (one pure rule), membershipQa.ts (one start-up flag), a new
  membershipThisBuild.ts (gathers the test inputs), MembershipCard.tsx, gymReminders.ts, PlanEndsCard.tsx,
  planSync.ts (sets the flag at start).
- Tests: a new unit test file in the gymReminders style; the existing gym, membership and plan tests run again.
- Phone tests: part u1014 three times on each of the owner and default phones (with regression parts u917, ugym and
  u1023 in those runs), iPhone trials ios-r1014 and ios-r917; then the release block on uat-r1014-declined is
  cleared.
- docs/system-map (two files added to the My membership feature), docs/qa/fix-me.json, docs/OWNER-INBOX.md.
- No What's new, help article or panel news: nothing a member, owner or visitor sees changes.

## Gate

- Lane: Standard
- Source: my find (the cloud phone test U1014 and an earlier helper's code trace, 17 Dec 2026)
- Chat: 934d14cf-54bc-4a3a-b0ea-42336fae3446 (build chat, took the change over 17 Dec 2026; planned by local_153621e5-bc1c-4403-a324-863b23bb5158, the plan helper; his yes is in the main chat that sent this plan)
- Preview: no: test builds only; a store-build member sees nothing different, so there is nothing for him to try
- Critic review: goldfish-critic, 17 Dec 2026: no serious find; 3 A, 4 B and 3 C, every one answered in the plan (review.md)
- Owner yes: "If this bug about no internet is going to hold the release for testing framework, then yes, fix it. I'm telling you, I need the testing framework out, whatever it takes." (17 Dec 2026, evening IST, main chat)
- No new design: no screen, word or layout changes; only which answer test builds keep on the phone
