# Design: one rule for what a build shows and keeps for "My membership"

## Context (from the live code, origin/main fae8b31ac)

Three places save the phone's offline copy of "My membership" (membershipKept.ts keepMembership, one key per phone,
`forgeai-membership`, the newest save wins):

| Writer | When it runs | What it saves today |
|---|---|---|
| Gym tab card (MembershipCard.tsx, focus, pull, come-back) | Every Gym tab visit | Test build with a made-up answer: the made-up answer (lines 96-101). Server answer ok: the answer through the pass and found stand-ins (lines 103-114). |
| Gym reminders read (gymReminders.ts syncGymReminders, line 175) | Every Gym tab visit too: ShopScreen refreshGymNow -> gymActions checkGymNow -> syncGymRemindersQuietly; also app start, QR check-in, offer card, the switch, the background job when the copy is 6 h old | The raw server answer (`plan.data`), with no made-up answer and no stand-ins |
| Workout tab "Your plan ends" card (PlanEndsCard.tsx line 59) | Workout tab focus, only when the kept plan ends within a week or the copy is older than 48 h | The raw server answer |

**The race (test builds only):** on the U1014 phone run the server says NO_PHONE ("Verify your membership") for the
test member (apps/mobile/qa/uat-rel-r917-found.yaml lines 48 and 58) while the made-up answer is "declined". On a
Gym tab visit the card saves "declined" and the reminders read saves NO_PHONE at about the same moment. If NO_PHONE
lands last, then offline: the card reads the kept copy, `staleAfterVerify` throws a kept NO_PHONE away (R-917), the
read fails with no signal, and because this is a re-check (`recheck && offline`, lines 119-121) the card leaves the
online declined card up with no "No internet. As of ..." line. The flow waits 90 s for that line and fails.

**Store builds:** no made-up answer, no stand-ins, so all three save the same server answer. Members never hit it.

## Decisions

- **D1. One pure rule.** membership.ts gets `membershipThisBuildShows(server, lens)`: the made-up answer when set,
  else `withQaFoundStandIn(withQaPassStandIn(server, lens.passStandIn), lens.found, lens.memberName, lens.today)`,
  else the server answer itself. With store-build inputs it returns the very same object (identity), proven by a
  test. It lives next to the two stand-in rules it chains. PURE, no imports beyond what membership.ts has.
- **D2. One gatherer.** A new file apps/mobile/src/shop/membershipThisBuild.ts exports
  `membershipForThisBuild(server, link)`: it reads the made-up answer (membershipQa.ts qaMembershipAnswer), the pass
  stand-in flag (D3), the made-up "found" gym (findGymApi.ts qaFoundStandIn), the member's name and today (lib/date
  todayISO), and calls D1. It never imports expo-constants: the unit tests cannot load that native module (see
  test/lib/reportCaught.test.ts and test/onboarding/r917EraseForgetsGym.test.ts notes), and 13 test files load
  gymReminders. findGymApi already loads under the unit tests (r917FoundShowsPlan, r1055, r972, r974 load it).
- **D3. The pass stand-in flag is set once at start.** membershipQa.ts gets `setQaPassStandInBuild(on)` and
  `qaPassStandInBuild()`. planSync.ts startPlanSync (run once from the root layout before any screen draws) sets it
  from `hasQaPassStandIn(Constants.expoConfig?.extra)`, next to the two QA flags it already sets the same way
  (memberPlanStore isQaPlanBuild, the existing pattern for keeping expo-constants out of tested files). The catch
  sets it false. Store builds never carry 'passMember', so it stays false there.
- **D4. Every writer saves the rule's answer.** gymReminders.ts line 175 saves
  `membershipForThisBuild(plan.data, link)`. MembershipCard.tsx's `r.ok` branch saves and shows
  `membershipForThisBuild(r.data, link)` (replacing its inline stand-in chain; same result). PlanEndsCard.tsx's
  `r.ok` branch reads the gym link after the read; when the link is gone or belongs to another member (left or
  switched gym during the read) it shows and saves nothing, else it shows and saves `membershipForThisBuild(r.data,
  link)`. In store builds that is the gym's answer; the only difference is that narrow left-during-the-read moment,
  where the old member's copy is no longer written (nothing reads it after a leave).
- **D5. The card's made-up branch stays as it is.** MembershipCard.tsx lines 96-101 (made-up answer while online,
  including when the server has no 0023 or gives a non-network error) do not change. For `r.ok` that branch still
  runs first and keeps the same answer D1 would give, so nothing the card shows changes.
- **D6. No change to reading, offline display or words.** membershipKept.ts, staleAfterVerify, keptLine and every
  word stay as they are. Offline reads never save.
- **D7. Order of saves is not changed.** No lock, no "newest wins" stamp. With every writer saving the same answer
  the order no longer matters in test builds. In store builds it never mattered (same answer).
- **D8. Platforms.** Android and iPhone run the same TypeScript; no native code. The iPhone's reminders read saves
  the copy too (only the scheduling is Android-only), and the iPhone trials ios-r1014 and ios-r917 run the made-up
  answers, so both run as proof. Wear OS and Apple Watch do not read the copy. The background job (Android only) calls the same sync, so it saves through the same rule; in a fresh
  background start the in-memory test answers are empty, so it saves the server answer (accepted, out of scope).

## Source of truth and refresh

- Source of truth: the gym's server answer (member_membership, 0023 and later) for store builds; in test builds the
  made-up answer (mettleup://qa-plan?mship=...) and the stand-ins win, as the card already does on screen.
- The kept copy is written by the three writers above, read by the card (offline), the reminders, the Workout tab
  card, check-in (declined words), Bring a friend and MettleUp Plus (noteMembership inside keepMembership).
- Refresh: Gym tab focus, pull to refresh, come-back to the front (at most once a minute), app start, the 15-minute
  background job when the copy is old. Unchanged.

## Impact map

The impact scan (D:/Brain/tools/openspec/impact_scan.py, 17 Dec 2026) on MembershipCard.tsx, gymReminders.ts,
membershipQa.ts, membershipKept.ts, membership.ts, PlanEndsCard.tsx, planSync.ts and the words "No internet. As of".
The scan's "used by" list for membership.ts includes gym panel files: those import the panel's own file of the same
name, not this one, so the panel is not touched.

| Touched part | Also used by (screen, journey, other app, server) | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| Kept membership copy (all writers) | Gym tab "My membership" offline (J-F-phone-313-04) | still works: the store-build offline card | membership.test.ts, r966MembershipRecheck.test.ts, new u1014OfflineLine.test.ts (store-build identity), qa part u1014 |
| gymReminders.ts sync | Gym reminders set from the kept plan (F-phone-408, F-phone-335) | still works: gym reminders follow the plan | gymReminders.test.ts, d24Freshness.test.ts, trainerSince.test.ts, trainerJoinDay.test.ts |
| gymReminders.ts imports (new import chain) | Erase, leave the gym, background job, trainer sharing load this file | still works: every test that loads the reminders | gymRemindersErase, eraseCoverage, erasePhoneCleanUp, r917EraseForgetsGym, noticeAlertsRun, r1055, r917CheckSurvivesKill, r972, r974 tests in the CI run |
| PlanEndsCard.tsx | Workout tab "Your plan ends" card (F-phone-316) | still works: the Workout tab plan-ends card | planEnds.test.ts, d24Freshness.test.ts |
| MembershipCard.tsx r.ok branch | Gym tab card online: plan, pass, found stand-in, declined, waiting, no plan (F-phone-313, R-917, R-1014) | still works: the Gym tab card online | r917FoundShowsPlan.test.ts, r1014Declined.test.ts, membership.test.ts, qa parts u1014 and u917 |
| keepMembership -> noteMembership | MettleUp Plus follows a plan or pass on the gym's list (F-phone-1701) | still works: MettleUp Plus follows the kept plan | r721Keep.test.ts, r1063PlusWords.test.ts |
| Kept copy readers | Check-in declined words (F-phone-308), Bring a friend (F-phone-327), Ask a trainer access (F-phone-321) | still works: check-in, Bring a friend and Ask a trainer read the kept copy | r1014Declined.test.ts, r505AskPlan.test.ts, askReplyAlerts.test.ts |
| planSync.ts start (one more flag) | App start (F-phone-100), MettleUp Plus test switch | still works: app start sets the test flags | r1058FreeMonthAtSignIn.test.ts, r721Keep.test.ts, d24Freshness.test.ts |
| membershipQa.ts (not in the map) | qa-plan links, check-in, plan request panel | still works: the made-up answers in test builds | r1014Declined.test.ts, u1014OfflineLine.test.ts (only the test link sets one), qa part u1014, iPhone trial ios-r1014 |
| keepMembership -> noteMembership in test builds | Phone parts that set the made-up "found" and carry on in the same session (u1023 join, the night parts, check-in f1v): MettleUp Plus now sees the stand-in plan from the reminders save too, as it already did from the card save | still works: MettleUp Plus follows the kept plan | qa part u1023 (tasks 4.5 and 4.8) |
| PlanEndsCard and the pass stand-in on the phone | Gym UAT uat8 (plan ends card) and uat14 (pass stand-in after make-pass), part ugym | still works: the Workout tab plan-ends card | qa part ugym (tasks 4.5, 4.6 and 4.8) |

Files the map does not know: membershipQa.ts (scan: NOT IN THE MAP) and the new membershipThisBuild.ts. Task 5.1 adds
both to F-phone-313's entry list in docs/system-map/features.json.

## Who sees what

| Role or state | What they see | What they can do |
|---|---|---|
| Member, store build, online | The plan card from the gym's answer, as today | As today |
| Member, store build, offline | The kept plan card with "No internet. As of <time> today.", as today | As today |
| Member, test build, made-up "declined", online | "<gym> could not accept your request" and the test note, as today | "Call the front desk", as today |
| Member, test build, made-up "declined", offline | The same declined card with "No internet. As of <time> today." every time (was a coin flip) | "Call the front desk" |
| Member, test build, after the made-up "found" verify | The stand-in plan, online and offline (offline was a coin flip) | As today |
| Member, test build with the pass stand-in | The pass card, online and offline (offline could show the raw stand-in plan) | As today |
| Member, test build, a kept stand-in shown offline | The stand-in plan or pass without its "Test build: a stand-in ..." line (the kept copy does not carry that mark; today's behaviour, test builds only, not changed here) | As today |
| Gym owner, staff, trainer, HQ | Nothing changes | Nothing changes |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Member opens the Gym tab (any build) | Nobody new; the gym panel is not told about this read | Panel unchanged | No message | Not applicable |
| Member's phone saves the offline copy | Only the same phone (Workout tab card, reminders, check-in) | The same answer the Gym tab showed | Read from the phone, no message | At the next screen focus, under 1 s |
| Desk sells or renews a plan (panel) | The member | Gym tab card and reminders follow the new answer, as today | App to the front, pull, next Gym tab visit | As today (come-back read at most once a minute) |

## User states

| State | Applies? | Scenario |
|---|---|---|
| Verified with a plan (store build) | Yes | store builds unchanged; still works: store-build offline card |
| Unverified (NO_PHONE) | Yes | negative: no made-up answer keeps NO_PHONE |
| Request pending (waiting) | Yes, test build made-up "waiting" | made-up answers are kept as shown |
| Declined | Yes, test build made-up "declined" | his reported case |
| Plan expired, paused | Same path as a plan; no change | covered by the store-build identity test |
| Pass member | Yes, pass stand-in | pass stand-in kept as the pass |
| Offline | Yes | offline read saves nothing; offline card line |
| Slow network | Timeout is treated like offline in every writer | same as offline |
| No gym | Reminders cancel; nothing saved | still works: gym reminders follow the plan |
| App killed mid-step | The kept copy is whole or absent (one write) | no new state |
| Signed out, new, second phone | Not applicable: the copy is per phone and per gym link; nothing here depends on sign-in |
| Returning (test answers in memory gone after a restart) | The server answer is saved, as today | out of scope note |

## Risks and watch items

- **Store-build watch item (out of scope):** the reminders read and the card read start together; in store builds
  an older server answer can land after a newer one by a second or two. Same server, same moment, so they are almost
  always equal; the next read corrects it. Listed for a later look; not built here.
- **Import chain:** gymReminders now loads findGymApi and memberPlanStore at import. Both already load under the
  unit tests; the CI run of the whole unit suite is the proof (task 4.4).
- **Start-up flag:** if the root layout's start code did not run (an Android background start with no screen), the
  pass flag is false: the server answer is saved, as today.

## Tests

- New apps/mobile/test/shop/u1014OfflineLine.test.ts (gymReminders.test.ts style: in-memory AsyncStorage, mocked
  gymApi): his case (made-up "declined" + server NO_PHONE -> kept "declined"), the race order, the found and pass
  stand-ins, and negatives (no made-up answer, not a test build, offline, store-build identity).
- Fail-first: the two his-case tests run red on the unchanged code before the fix (task 4.1).
- Phone: part u1014, 3 runs on the owner profile and 3 on the default profile (each with different extra parts, so
  the dispatch script lets them start together), passes its offline stage on the first try every time; one pass
  alone would also happen by chance about half the time. Regression parts u917, ugym and u1023 ride in those runs.
  iPhone trials ios-r1014 and ios-r917.
