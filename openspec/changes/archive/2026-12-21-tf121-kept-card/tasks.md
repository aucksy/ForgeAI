# Tasks (app area: apps/mobile)

## 1. Code

- [x] 1.1 apps/mobile/src/shop/membership.ts: add `membershipShownFrom` (design.md, exact order: QA answer, else found(pass(server))); proof: test/shop/tf121KeptCard.test.ts
- [x] 1.2 apps/mobile/src/shop/membershipShown.ts: new wrapper `membershipShown(server, link)` (qaMembershipAnswer, Constants.expoConfig.extra, qaFoundStandIn, todayISO); proof: test/shop/tf121KeptCard.test.ts
- [x] 1.3 apps/mobile/src/shop/MembershipCard.tsx: the `r.ok` branch keeps and shows `membershipShown(r.data, link)`; the offline branches log one line `[gym] membership offline: <kept line shown | left as it is | nothing>` with the kept answer's kind only (no member data); proof: test/shop/tf121KeptCard.test.ts source check and r917FoundShowsPlan.test.ts
- [x] 1.4 apps/mobile/src/shop/gymReminders.ts: `syncGymReminders` keeps `membershipShown(plan.data, link)` (dynamic import of ./membershipShown inside try/catch: on a throw one `[ForgeErr] gym reminders: the shown answer` line and the server answer is kept; after the wait, stop when `useGymShop.getState().link?.memberKey` is no longer `link.memberKey`); proof: test/shop/tf121KeptCard.test.ts
- [x] 1.5 apps/mobile/src/shop/PlanEndsCard.tsx: shows and keeps `membershipShown(r.data, link)` with `link = useGymShop.getState().link` read at save time; no link or another memberId: `r.data` as before; no new effect dependency; proof: test/shop/tf121KeptCard.test.ts source check

## 2. Tests

- [x] 2.1 apps/mobile/test/shop/tf121KeptCard.test.ts: QA declined + server NO_PHONE through syncGymReminders keeps declined (fails before the fix); waiting and noplan too; negative: no QA answer keeps the server answer; online card has no "No internet" line; proof: CI test run
- [x] 2.2 apps/mobile/test/shop/gymReminders.test.ts: add `vi.mock('expo-constants', ...)` and `apiClaimPhone`, `apiFindGyms` stand-ins to the gymApi mock; proof: CI test run

## 3. Land and check

- [x] 3.1 land/tf121-kept-card branch through the landing robot: CI tests and type check green; proof: run id 50800641651 (attempt 2; attempt 1 red on a cloud busy port, TF-203); landed 21 Dec 2026, app fix 208068f51, fault rows 40858671f and 31d337b00
- [x] 3.2 phone part u1014 (uat-r1014-declined.yaml) green on the first try on the default and the owner-size phone, in the landing run and 2 more runs (3 first-try passes a phone); proof: run ids, the new log line, rel-r1014-4-offline-kept.png
- [x] 3.3 docs/qa/test-faults.jsonl TF-121: verdict stays APP_BUG, cause and fix filled with the commit; proof: review of the row

## Open from build
