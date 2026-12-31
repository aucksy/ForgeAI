# Tasks: setup-step-location (R-1424, F664)

## 1. Tests
- [x] 1.1 supabase/tests/0235_setup_step_location.sql (S8, S11, the mark, an unknown name, two runs) and supabase/tests/0155_setup_ticks.sql (the first look leaves the mark out). Proof: the cloud check.
- [x] 1.2 apps/dashboard/test/crm/getStarted.test.ts, setupState.test.ts, checkinSpot.test.ts, browserOnlyGymChoices.test.ts, hinglish.test.ts, whatsNew.test.ts (S1, S3, S5, S6 to S6c, S7, S10). Proof: the cloud check.
- [x] 1.3 apps/dashboard/e2e/setup-location-uat.spec.mjs (S1 to S10, S12 to S14, the last step of the list; 360 dark and computer; Hinglish) and apps/dashboard/e2e/checkin-spot.spec.mjs, r1000-setup-ticks-uat.spec.mjs, support.mjs. Proof: the cloud check and its pictures.

## 2. Build
- [x] 2.1 supabase/migrations/0235_setup_step_location.sql. Proof: 1.1.
- [x] 2.2 apps/dashboard/src/crm/logic/getStarted.ts, setupState.ts, setup/api.ts, shop/checkinSpotApi.ts, logic/spotStep.ts, ui/spotStepStore.ts, ui/GetStartedCard.tsx. Proof: 1.2, 1.3.
- [x] 2.3 apps/dashboard/src/crm/ui/CheckinSpotCard.tsx, ui/screens/LocationStep.tsx, CrmApp.tsx, logic/checkinSpot.ts, lang/hinglish.ts. Proof: 1.3.
- [x] 2.4 apps/dashboard/src/crm/logic/whatsNew.ts (the waiting line about check-in by location opens the new step; it stays waiting until the app version is public), deploy/panel/helpArticles.js (2 articles), docs/system-map/features.json. Proof: 1.2.

## 3. Check and land
- [x] 3.1 A fresh critic, openspec/changes/setup-step-location/review.md. Proof: each point answered there.
- [x] 3.2 Cloud check with the database, openspec/changes/setup-step-location/verify.md. Proof: the run id there.
- [x] 3.2b Three repairs after the pictures (MAIN, 30 Dec): the app line stands once, "Not at your gym now?" stands in the card, "Skip this step" stands on the left line: apps/dashboard/src/crm/ui/CheckinSpotCard.tsx, apps/dashboard/src/crm/ui/screens/LocationStep.tsx. Proof: apps/dashboard/e2e/setup-location-uat.spec.mjs in the next cloud run, and new pictures of the page and the saved state.
- [x] 3.2c The 2 help articles about check-in by location open with the step (LOCATION_APP_OUT is "live"): deploy/panel/wrangler.jsonc. Proof: deploy/panel/switches.test.mjs.
- [x] 3.3 docs/OWNER-INBOX.md row F664 with the landing. Proof: same push.
- [ ] 3.4 Live after Aakash's yes. The step shows only after the signal of section 4: supabase/migrations/0235_setup_step_location.sql and the panel. Proof: the line in docs/qa/live-db-changes.txt.

## 4. The step waits for the app (31 Dec 2026, Websites)
- [ ] 4.1 Tests that fail before: deploy/panel/switches.test.mjs (`newApp` in the answer, HQ asked, LOCATION_APP_OUT "off"), deploy/panel/pageChat.test.mjs (the shape), apps/dashboard/test/crm/spotStep.test.ts (S15 to S19), apps/dashboard/test/crm/gymPagesOpen.test.ts, apps/dashboard/test/crm/whatsNew.test.ts (7 lines, the line waits). Proof: red run and green run in verify.md.
- [ ] 4.2 deploy/panel/switches.js (`newApp` in switchesAnswer), deploy/panel/worker.js (withNewApp before the answer), deploy/panel/wrangler.jsonc (LOCATION_APP_OUT "off"). Proof: 4.1.
- [ ] 4.3 apps/dashboard/src/crm/gympage/pagesOpen.ts (`newApp`, `onSwitches`), apps/dashboard/src/crm/logic/spotStep.ts (`spotStepOf(answer, newApp)`), apps/dashboard/src/crm/ui/spotStepStore.ts (keeps the last answer, looks again when the switches answer). Proof: 4.1.
- [ ] 4.4 apps/dashboard/src/crm/logic/whatsNew.ts: the line to ADMIN_NEWS_PENDING as 'pending-checkin-by-location'; it goes into the first panel deploy after the tap, and the same deploy sets LOCATION_APP_OUT to "live", so HQ is not asked for ever. Proof: 4.1.
- [ ] 4.4b supabase/migrations/0231_plus_gift_two_pools.sql (a new limit leaves `changed_at`), supabase/tests/0231_plus_gift_two_pools.sql, deploy/hq/newAppOut.js (a yes is kept a day), deploy/hq/newAppOut.test.mjs, apps/dashboard/src/crm/ui/screens/LocationStep.tsx (the list is closed again). Proof: 4.1 and the database tests.
- [ ] 4.5 apps/dashboard/e2e/setup-location-uat.spec.mjs: the present tests run with `newApp: true`; one new test for S15, S16, S17. Proof: the browser run in verify.md.

## Open from build
