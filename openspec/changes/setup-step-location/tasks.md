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
- [ ] 3.4 Live after Aakash's yes, and not before app 0.89.0 is public (docs/release/store-truth.json); its news line stands in the list of 31 December (30 Dec; another day = the id changes): supabase/migrations/0235_setup_step_location.sql and the panel. Proof: the line in docs/qa/live-db-changes.txt.

## Open from build
