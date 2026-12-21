# Verify: tf121-kept-card (TF-121, R-1121)

Fresh verify agent, 21 Dec 2026, on main 21ec0be36 (worktree wt-tf121, clean). Judged from the code on main, the
tests and the GitHub Actions records, not from the plan's own notes. Nothing was run on this laptop.

Code on main: the app fix 208068f51 is on main; fault rows 40858671f (TF-121 fixed), 31d337b00 (TF-202) and
8e23e32d5 (TF-203) are on main. The TF-121 files (membershipShown.ts, membership.ts, MembershipCard.tsx,
gymReminders.ts, PlanEndsCard.tsx, tf121KeptCard.test.ts, gymReminders.test.ts) are byte-identical at main, at the
landed fix and at every run commit below (fdd3119b2, 3d263e0c4, 2c2a105a3); the only difference in src/shop is a
later, unrelated joinTerms.ts change.

Runs read (all completed):
- Land CI 50800641651, attempt 2, success, branch land/tf121-kept-card at 2c2a105a3: unit job "Test Files 628 passed
  | 1 skipped (629)", "Tests 8311 passed | 19 skipped (8330)"; tf121KeptCard.test.ts (10 tests), gymReminders.test.ts
  (9), planEnds.test.ts (7), d24Freshness.test.ts (18), r917FoundShowsPlan.test.ts (10), r966MembershipRecheck.test.ts
  (8), r1014Declined.test.ts (23), membership.test.ts (18) all ticked; "check" job success.
- Branch CI 50656663116 success (3d263e0c4).
- Before-fix proof CI 50663353711 on proof/tf121-before (bb1368684 = old code + only the new test file): unit job
  tf121KeptCard.test.ts had 7 of its 10 tests red (whole suite: 7 red, 8304 passed). The declined case went red at
  line 93 (`expect(card).not.toBeNull()`, the kept copy was the stale NO_PHONE) and the waiting/no-plan case at line
  101, so the test catches the bug itself, not only a missing file. The 3 cases that stayed green are the negatives.
- Android part U1014, all success, "PART U1014 PASSED on its first try" in each job log: default phone 50655105244
  and 50669112587, owner-size phone 50655106948 and 50669136200. The app line is in the device logcat (artifact
  qa-out-partial, part-uatr1014o/.../logs/device-logcat.txt), not the job log: 50669112587 "12-20 20:26:40.759
  I/ReactNativeJS( 5351): [gym] membership offline: kept line shown (kept declined)"; 50669136200 "12-21
  02:10:46.570 I/ReactNativeJS( 6167): [gym] membership offline: kept line shown (kept declined)". Pictures read:
  rel-r1014-4-offline-kept.png on both phones shows "QA Test Gym could not accept your request" with "No internet.
  As of 20:24 today." (default) and "No internet. As of 02:09 today." (owner size); rel-r1014-3-declined.png
  (online, default) shows the same card with no "No internet" line.
- iPhone trial 50655110326 (only=ios-r1014) success: "ok ios-r1014-declined (big)" and "ok ios-r1014-declined
  (small)". Its flow does not go offline (its own header says the offline kept copy is proven on Android, same shared
  code), so it proves the declined, waiting and no-plan cards on iPhone, not the offline line.

## Scenarios (6)

| # | Scenario | Built | Proof | Result |
|---|----------|-------|-------|--------|
| 1 | QA declined, the reminders' read lands last, then offline | yes | `tf121KeptCard.test.ts` "QA declined, server NO_PHONE: the phone keeps the declined card, so offline it shows with \"No internet. As of\"" (syncGymReminders runs after the QA answer is set, i.e. the reminders' save is the last one; red on old code in CI 50663353711, green in land CI 50800641651); phone part U1014 offline stage green first try on both phones (50669112587, 50669136200, plus 50655105244, 50655106948) with logcat "[gym] membership offline: kept line shown (kept declined)" and picture rel-r1014-4-offline-kept.png showing "No internet. As of 20:24 today." | PASS |
| 2 | QA waiting and no plan are kept the same way | yes | `tf121KeptCard.test.ts` "QA waiting and no plan are kept the same way (the same cause, the same fix)" (kept titles "Waiting for QA Test Gym to confirm" and "No plan yet"; red on old code in CI 50663353711, green in land CI 50800641651); `membershipShownFrom` "a made-up answer wins over the server" | PASS |
| 3 | online shows no "No internet" line | yes | `tf121KeptCard.test.ts` "NEGATIVE (online): a fresh answer is drawn with keptAt null, and the line needs a kept copy" (land CI 50800641651); flow apps/mobile/qa/uat-r1014-declined.yaml online declined stage `assertNotVisible: "^No internet\\..*"`, green in U1014 runs 50669112587 and 50669136200; picture rel-r1014-3-declined.png (online declined card, no kept line) | PASS |
| 4 | store build keeps the server's answer | yes | `tf121KeptCard.test.ts` "NEGATIVE: no made-up answer (a store build): the server answer is kept unchanged" (plan Monthly, ends 2027-01-15 kept as sent; a real NO_PHONE stays NO_PHONE) and "NEGATIVE: nothing set (a store build): the server answer comes back as it is" (returns the same object); green in land CI 50800641651 and before the fix in 50663353711 (no change for store builds) | PASS |
| 5 | still works: gym reminders and the plan-ends card | yes | land CI 50800641651 whole unit suite green: `gymReminders.test.ts` (9 tests, now with the expo-constants, apiClaimPhone and apiFindGyms stand-ins), `d24Freshness.test.ts` (18), `planEnds.test.ts` (7); PlanEndsCard.tsx keeps `r.data` when there is no link or another member's (code on main); `tf121KeptCard.test.ts` "NEGATIVE: offline (no answer) keeps what the phone had" | PASS |
| 6 | accepted limits (QA builds only) | yes | as before, by code on main: the made-up answer lives in a module variable (`let qa` in membershipQa.ts) and the found stand-in in `qaFoundDone`/`qaFind` (findGymApi.ts), neither saved, so a fresh start has none; `membershipToRow` (membership.ts) writes no `qaStandIn`, so a kept stand-in plan has no "Test build" line offline; 208068f51 does not touch membershipQa.ts or membershipKept.ts; `r1014Declined.test.ts` "membershipKept writes the shared shape" and "declined, waiting, no plan, off; the card says it is a test answer" green in land CI 50800641651 | PASS |

**Result: 6 PASS of 6.**

## Other checks

- Tasks: all 10 ticked. 3.1 matches land CI 50800641651 (attempt 2 success; attempt 1 red on a busy cloud port, fault
  row TF-203 on main in 8e23e32d5). 3.2: four first-try U1014 passes read (two a phone); 3.3: TF-121 row on main has
  verdict APP_BUG, cause app-bug, fix 208068f51d96, lock "n/a: app bug".
- Design followed: one pure rule `membershipShownFrom` (QA answer first, else found(pass(server))), wrapper
  `membershipShown`; the card, the reminders' read (dynamic import in try/catch with a `[ForgeErr]` line and a second
  member-key check after the wait) and the plan-ends card (link read at save time) all keep it. The early QA branch
  in the card still keeps the made-up answer directly, which is the same value the rule returns.
- Observation (not a defect, QA builds only, review B4 accepted it): a background or fresh-start reminders' read now
  keeps the pass stand-in when the build's `qaStandIns` lists passMember, because that switch is build config, not
  memory. Spec scenario 6 speaks of the made-up answer only, so it still holds; store builds have no `qaStandIns`.
- Proof note: the device line is in the logcat artifact, not in `gh run view --log`; the brief's grep on the job log
  alone finds 0 lines.
