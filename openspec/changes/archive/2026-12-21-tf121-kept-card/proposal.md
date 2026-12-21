# TF-121: the kept "My membership" copy is always the one the card shows

## Owner summary

On the Gym tab, the "My membership" card keeps its last answer on the phone, so with no internet it still shows the
plan with a small line: "No internet. As of 10:42 today." On some phone test runs this line never came for the
"declined" card. The cause is in the app: two other parts of the app save their own copy of the membership over the
card's copy. In the test build the card shows a made-up test answer, while those other parts saved the gym server's
own answer. Offline, the card found a copy that did not match the screen, so it left the online card up with no
"No internet" line. Whichever save came last won, so the test failed on some runs only (8 runs since 12 Dec).

The fix: all three savers keep the same answer, the one the card shows. Members on store builds see no change: they
have no made-up answer and no stand-in, so the server's answer is kept as before. Nothing new on screen.

## Why

Fault row TF-121 (docs/qa/test-faults.jsonl): the phone test part U1014 (offline stage) turned red in 8 runs since
12 Dec 2026, latest main f1e1148c7 run 50617061527. Each red costs a part re-run (about 8 minutes) or a red main, on
the way to the onboarding and new workout test builds.

## Root cause

Three code paths write the kept copy (AsyncStorage key forgeai-membership, membershipKept.keepMembership):

1. The card itself (MembershipCard.tsx): keeps what it shows. In QA builds that is the made-up answer
   (mettleup://qa-plan?mship=declined|waiting|noplan) or a stand-in plan (pass member, made-up "found" verify).
2. The gym reminders' read (gymReminders.syncGymReminders): runs on every Gym tab visit, because the tab's refresh
   calls refreshGymNow -> checkGymNow -> syncGymRemindersQuietly. It keeps the raw server answer.
3. The Workout tab's plan-ends card (PlanEndsCard.tsx): keeps the raw server answer.

In the phone test the declined stage opens the QA link, which returns to the Gym tab: the card's read and the gym
reminders' read run at the same time. The QA member's server answer is NO_PHONE (the made-up verify never reaches the
server). When the reminders' save lands last, the phone keeps NO_PHONE. Offline, the card's come-back read drops a
kept NO_PHONE as stale after a verify (staleAfterVerify, R-917), and a re-check with no signal leaves the screen as it
is (R-966 G5). So the online declined card stays, with its test note and no "No internet. As of ..." line. Logs of the
red run and of a green run are the same (the QA path returns before any log line), which is why it looked random.

Gap type: two writers of one kept copy with different rules (the stand-ins were added to the card only, R-917 and
F123, and the made-up answers in R-1014). Stage that missed it: the R-1014 plan, which named the card as the only
writer of the kept answer.

## Mentor view

Right problem: yes. The test is correct and the app is wrong; making the test wait longer (the 65 s sleep tried on
13 Dec) did not help and never could. Better way than special-casing QA in the reminders: one shared rule, "the phone
keeps what the card shows", used by every writer, so a future stand-in or made-up answer cannot split them again.
Do not build anything visible: no new words, no new screen. Real members are not affected today, because without
stand-ins both reads give the same server answer.

## What changes

- New pure rule membershipShownFrom (src/shop/membership.ts) and its wrapper membershipShown
  (src/shop/membershipShown.ts): the answer the card shows for a server answer.
- MembershipCard.tsx, gymReminders.ts and PlanEndsCard.tsx keep that answer.
- Tests: test/shop/tf121KeptCard.test.ts (fails before, passes after; negative online case); gymReminders.test.ts
  gets an expo-constants stand-in.

## Gate

- Lane: Standard (one card's kept copy; no money, login, workout logging or member data change)
- Chat: 84290cb2-667c-43d7-998e-1d494d31d649
- Source: my find (testing chat, fault row TF-121; runs 49940420957, 50617061527)
- Critic review: goldfish-critic, 20 Dec 2026, review.md
- Preview: no: nothing a member sees changes
- No new design: no screen, word or layout changes; only which copy the phone keeps
