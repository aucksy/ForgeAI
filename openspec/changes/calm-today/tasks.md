# Tasks: calm-today (R-1415)

## 1. Pictures for the owner
- [ ] 1.1 apps/dashboard/e2e/today-calm.seed.mjs, apps/dashboard/e2e/today-calm-pics.spec.mjs: a busy, a quiet, a new and a no-visits gym, 360 and 1280, dark, bright, Hinglish. Proof: the picture run before and after.

## 2. Build
- [ ] 2.1 apps/dashboard/src/crm/logic/todayCalm.ts, apps/dashboard/test/crm/todayCalm.test.ts: lines first, names, words of "Stopped coming", quiet joins. Proof: the unit test.
- [ ] 2.2 apps/dashboard/src/crm/ui/TodayNeeds.tsx, apps/dashboard/src/crm/ui/Fold.tsx, apps/dashboard/src/crm/ui/AlertsHere.tsx, apps/dashboard/src/crm/ui/screens/Today.tsx (D1 to D7, D11, D12). Proof: apps/dashboard/e2e/today-calm.spec.mjs, each scenario of the spec.
- [ ] 2.3 apps/dashboard/src/crm/logic/attendance.ts, apps/dashboard/test/crm/attendance.test.ts (D8, D9). Proof: the unit test, red on the old rule at 7 days.
- [ ] 2.4 apps/dashboard/src/crm/logic/whatsapp.ts, apps/dashboard/test/crm/whatsapp.test.ts (D10). Proof: the unit test.
- [ ] 2.5 apps/dashboard/src/crm/lang/hinglish.ts: each new word. Proof: apps/dashboard/test/crm/hinglish.test.ts.
- [ ] 2.6 deploy/panel/helpArticles.js, deploy/panel/assistCatalogue.js, apps/dashboard/src/crm/logic/whatsNew.ts: the new names and one news entry. Proof: deploy/panel/helpArticles.test.mjs, apps/dashboard/test/crm/whatsNew.test.ts.
- [ ] 2.7 Old journeys that name a moved place, apps/dashboard/e2e/launch-uat.spec.mjs and the others that a narrow search finds: they open the row first. Proof: a try-out run of these files alone, then the whole run.
- [ ] 2.8 apps/dashboard/src/crm/logic/needsYou.ts, apps/dashboard/src/crm/ui/TodayNeeds.tsx: the real jobs, the most usual first, one request by name (D2). Proof: apps/dashboard/test/crm/needsYou.test.ts and apps/dashboard/e2e/today-jobs.spec.mjs (each job from its line to the end).
- [ ] 2.9 The repairs of review.md: apps/dashboard/src/crm/logic/freshness.ts, apps/dashboard/src/crm/ui/NeedsYou.tsx, apps/dashboard/src/crm/ui/RequestLander.tsx, apps/dashboard/src/crm/logic/openRequest.ts, apps/dashboard/src/crm/ui/JoinedOnlineCard.tsx, apps/dashboard/src/crm/logic/attendance.ts. Proof: the tests named in each row of review.md.

## 3. Check and land
- [x] 3.1 A fresh critic of this plan, openspec/changes/calm-today/review.md. Proof: each point answered there.
- [ ] 3.2 A fresh reader proves each scenario, openspec/changes/calm-today/verify.md. Proof: PASS rows with a picture.
- [ ] 3.3 Whole cloud run and the desk-and-phone test, openspec/changes/calm-today/verify.md. Proof: run ids there.

## Open from build
