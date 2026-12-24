# Design: one kept "My membership" answer (TF-121)

## Decision

`membershipShownFrom(server, { qa, passStandIn, found, memberName, today })` in src/shop/membership.ts (PURE):
a made-up QA answer wins; else `withQaFoundStandIn(withQaPassStandIn(server, passStandIn), found, memberName, today)`
(the card's existing order). `membershipShown(server, link)` in src/shop/membershipShown.ts fills the inputs from the
app (qaMembershipAnswer, expo-constants extra, qaFoundStandIn, todayISO).

Writers:
- MembershipCard.tsx: `const answer = membershipShown(r.data, link)` replaces the inline stand-in calls. The early QA
  branch (made-up answer with a signal) stays as it is.
- gymReminders.syncGymReminders: on `plan.ok`, loads membershipShown with a dynamic import (keeps expo-constants and
  findGymApi out of every module that imports gymReminders) and keeps `membershipShown(plan.data, link)`.
- PlanEndsCard.tsx: shows and keeps `membershipShown(r.data, link)` when the gym link is there.

Not changed: the card's offline rules (staleAfterVerify, R-966 G5 re-check), the come-back limit of one read a
minute, the phone flow uat-r1014-declined.yaml and its part (hold on test-tool folders; none needed).

## Impact map

| Touched part | Also used by | Still works (proof) |
|---|---|---|
| kept copy forgeai-membership (keepMembership) | gym reminders on the phone (plan ends soon, ended), Workout tab plan-ends card, bring-a-friend card, check-in screen, MettleUp Plus from a gym plan (planSync) | still works: gym reminders: test/shop/gymReminders.test.ts and test/shop/d24Freshness.test.ts; plan-ends card: test/shop/planEnds.test.ts; bring-a-friend, check-in, plus plan: store builds keep the same server answer as before (membershipShownFrom returns it unchanged, tf121KeptCard.test.ts) |
| syncGymReminders (gymReminders.ts) | join a gym, check-in, gym refresh on the Gym tab, background refresh | still works: join, check-in, refresh and background reads call the same function; test/shop/gymReminders.test.ts and test/shop/d24Freshness.test.ts |
| MembershipCard.tsx answer | Gym tab card states declined, waiting, no plan, plan, ended, pass, found stand-in; offline kept line | still works: declined, waiting and no plan states (tf121KeptCard.test.ts, r1014Declined.test.ts); plan, ended and pass states: membership.test.ts; found stand-in: r917FoundShowsPlan.test.ts; offline kept line: r966MembershipRecheck.test.ts; phone part u1014 (uat-r1014-declined.yaml) on both phones |
| PlanEndsCard.tsx answer | Workout tab notice line | still works: Workout tab notice: test/shop/planEnds.test.ts |

## Who sees what

| Who | Before | After |
|---|---|---|
| Member, store build, online | the gym's answer | the same |
| Member, store build, offline | the kept gym answer with "No internet. As of ..." | the same |
| QA build, made-up declined, offline | sometimes the online card with no "No internet" line | always the kept declined card with "No internet. As of ..." |
| QA build, found or pass stand-in, offline | sometimes the server's raw answer was kept | the stand-in plan that was on screen is kept |

## Other side

| Side | What changes |
|---|---|
| Gym panel (owner, staff, trainer) | nothing: no server call is added or changed |
| HQ | nothing |
