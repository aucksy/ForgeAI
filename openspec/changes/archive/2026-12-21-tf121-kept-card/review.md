# goldfish-critic review, 20 Dec 2026 (extra high effort)

1 A, 4 B, 5 C. Every one answered below.

| # | Sev | Finding | Answer |
|---|---|---|---|
| 1 | A | gymReminders.test.ts's gymApi stand-in lacks apiFindGyms/apiClaimPhone; findGymApi reads them at load, so the dynamic import throws and the test file goes red | Fixed: task 2.2 adds both stand-ins and the expo-constants stand-in; the new test has them too |
| 2 | B | a throw in the import stops every gym reminder; a Leave during the wait could put the plan back | Fixed: task 1.4 falls back to the server answer on a throw (one ForgeErr line) and checks the link again after the wait |
| 3 | B | root cause is inferred; one green run proves nothing for a flake | Fixed: task 1.3 adds one app log line on the card's offline path (no member data: which branch ran, and the kept answer's kind); task 3.2 needs U1014 green on the first try on both phones in the landing run plus 2 more runs (3 first-try passes a phone) |
| 4 | B | QA builds: the join's reminders read now keeps the "found" stand-in plan, so plan facts are set at the join, not at the first Gym tab visit | Accepted: the card already keeps the same stand-in on the first Gym tab visit, which every found flow reaches; the kept copy is a shared part, so the landing robot's phone set runs and the nightly whole set covers the rest |
| 5 | B | PlanEndsCard task too vague (no link there) | Fixed: task 1.5 reads `useGymShop.getState().link` at save time; no link or another member: the server answer, as before; no new effect dependency |
| 6 | C | membershipShownFrom already added | Task 1.1 ticked |
| 7 | C | the before-fix test must not fail only on a missing file; reset QA state | Fixed: the syncGymReminders cases import only files that exist before the fix; each test resets mship and find |
| 8 | C | the online negative case cannot render the card | Fixed: stated as a source check plus the pure words check |
| 9 | C | kept copy drops the test-build mark; made-up answers are in memory only | Accepted, written into the spec |
| 10 | C | review.md missing; system map not updated | This file; the archive step writes the three-writers rule into openspec/specs |
