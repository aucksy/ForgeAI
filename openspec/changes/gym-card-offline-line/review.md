# Critic review: gym-card-offline-line

Reviewer: goldfish-critic (fresh context, extra high effort), 17 Dec 2026. It read the change folder, the named code
(MembershipCard, gymReminders, membership, membershipQa, membershipKept, findGymApi, PlanEndsCard, planSync,
memberPlanStore), the unit-test setup and every test that loads the reminders or plan sync, the phone part u1014 and
its flow, docs/qa/fix-me.json, the system-map rows and openspec/config.yaml. Read-only; nothing run.

**Serious find:** none that reaches members. Store builds still get the server's answer unchanged; the made-up
answers and stand-ins can only be set behind the test-build checks.

**Verdict:** the code fix is sound and store builds are unchanged. A1 to A3 had to be fixed before the build; B4 to
B7 were cheap and close real gaps.

## Findings and answers

| # | Grade | Finding | Answer in the plan |
|---|---|---|---|
| 1 | A | Task 4.3's grep for "expo-constants" would always match the plan's own comments, so the builder would stop | Fixed: 4.3 now greps only real imports (`from 'expo-constants'` or `require('expo-constants')`) |
| 2 | A | Two first-try passes cannot prove a fault that failed about half the time is gone (25% chance unfixed), yet 5.2 lifted the release block on them | Fixed: 3 runs per profile, 6 in all (about 1.6% chance unfixed); every offline stage must pass first try before 5.2; spec scenario says "all 6 runs". Each run names different extra parts so the dispatch script (which refuses twin runs) lets them start together |
| 3 | A | Task 3.1 wrongly said the iPhone has no cloud flow for the made-up answers: ios.yml runs trials ios-r1014 and ios-r917, and the iPhone's reminders read saves the copy too | Fixed: tasks 4.9 and 4.10 run both trials (ios-r1014 alone, as the workflow demands); 3.1 and design D8 corrected; new spec scenario "U1014 on iPhone" |
| 4 | B | The Workout tab card change and the pass stand-in are never run on a phone: only part ugym (uat8, uat14) covers them | Fixed: ugym rides in one owner and one default run; task 4.8 reads uat8 and uat14 and their pictures |
| 5 | B | The reminders save now hands the "found" stand-in to MettleUp Plus (keepMembership -> noteMembership); parts like u1023 that carry on after a made-up "found" were not checked | Fixed: impact-map row added; u1023 rides in the third owner run; task 4.8 reads it |
| 6 | B | The spec promised the "newest" answer; the design keeps the last one saved (no lock) | Fixed: the requirement now says "the last answer saved on the phone, per member" |
| 7 | B | The "not a test build" test cannot fail (setQaMembership with false always clears) | Kept, and a source test added: the only caller of setQaMembership in the app is the test link handler, inside its test-build check; new spec scenario "Only a test build can set a made-up answer" |
| 8 | C | Offline, kept stand-in cards lose their "Test build" note (the kept copy drops the mark) | Noted in "Who sees what" as today's behaviour, test builds only; no code change |
| 9 | C | PlanEndsCard read the gym link after the await; a leave or switch in between would build the answer from the other link | Fixed: it returns when the link is gone or belongs to another member (design D4 notes the only store-build difference: the old member's copy is not written in that moment) |
| 10 | C | The map's MembershipCard line (31) is stale | Fixed: task 5.1 writes 61 after confirming each line number with git grep |

## Checked and fine (critic)

- No unit test that loads the real gym reminders mocks findGymApi, membershipQa, memberPlanStore or lib/date with a
  partial factory; r1058FreeMonthAtSignIn mocks memberPlanStore but loads plan sync, not the reminders, and its other
  mocks do not touch the new imports.
- No import cycle.
- The task 1.1 tests do fail on today's code (the reminders save overwrites with NO_PHONE).
- Every exact-replace string in tasks 2.4, 2.5 and 2.6 matches the current lines.
- startPlanSync runs when the root layout loads; CI runs on `red/` branches.
- No source-reading test depends on MembershipCard's old stand-in chain.

## Also found while fixing (planning chat)

- The phone-run guard (R-927) refuses any phone run not started through scripts/ci/qa_dispatch.py: tasks 4.5 and
  4.6 use it.
