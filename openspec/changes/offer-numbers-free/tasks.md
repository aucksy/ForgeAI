# Tasks: offer-numbers-free (R-1422, F662)

## 1. Tests
- [x] 1.1 supabase/tests/0234_offer_numbers_free.sql (S1, S2, S3, S3b, S3c, S7, S8, S9). Proof: each rule both ways in the cloud check.
- [x] 1.2 supabase/tests/0025_workout_offer.sql: the two refused numbers are now 1 workout and 31 days. Proof: the cloud check.
- [x] 1.3 apps/dashboard/test/crm/workoutOffer.test.ts (S1, S2, S4, S5, S6, S6b, S10) and apps/dashboard/test/crm/whatsNew.test.ts. Proof: the cloud check.
- [x] 1.4 apps/dashboard/e2e/offers.spec.mjs (S1, S3b, S4, S5, S6, S6b, S6c, S11) and the pretend server apps/dashboard/e2e/support.mjs. Proof: the cloud check and its pictures.

## 2. Build
- [x] 2.1 supabase/migrations/0234_offer_numbers_free.sql. Proof: 1.1.
- [x] 2.2 apps/dashboard/src/crm/logic/workoutOffer.ts, shop/OffersSection.tsx, lang/hinglish.ts. Proof: 1.3, 1.4.
- [x] 2.3 apps/dashboard/src/crm/logic/whatsNew.ts: one line in the news of 31 December. The help article "Reward members who train" names the boxes and no number, so it stays true. Proof: 1.3.
- [x] 2.4 Join the main code of 30 December (84236a643). It brings the landed work of other chats in .github, .maestro, apps/hq, apps/mobile, packages, scripts, supabase, tools, docs, deploy/hq and deploy/panel; this change writes nothing there except its own files above. One conflict: deploy/panel/helpArticles.js, the article about Plus: main's words are taken as they are. Proof: `git diff origin/main -- deploy/panel/helpArticles.js` shows no change in that article.

## 3. Check and land
- [x] 3.1 A fresh critic, openspec/changes/offer-numbers-free/review.md. Proof: each point answered there.
- [x] 3.2 Cloud check with the database, openspec/changes/offer-numbers-free/verify.md. Proof: the run id there.
- [ ] 3.3 docs/OWNER-INBOX.md row F662 with the landing. Proof: same push.
- [x] 3.5 The member app with these numbers, on one phone with its own small server: apps/mobile/qa/u1422-offer.yaml, apps/mobile/qa/offer_server.py, part u1422real in apps/mobile/qa/run-device-qa.sh, scripts/ci/test_offer_server.py, scripts/ci/whole-run-allowlist.json, .github/workflows/ci.yml. Offers 20 / 60 / 10 and 60 / 90 / 30: the card, the page, the join, and the count goes from 0 to 1 after a workout. Start: `python scripts/ci/qa_dispatch.py --ref <branch> --only u1422real --profile owner --own-server`, only after 0.89.0 is out. Proof: the run id and the pictures u1422-*.png in openspec/changes/offer-numbers-free/verify.md.
- [ ] 3.4 Live after Aakash's yes: supabase/migrations/0234_offer_numbers_free.sql first, then the panel. Proof: the line in docs/qa/live-db-changes.txt.

## 4. Member app, for the version after 0.89.0 (Mobile builds it, not now)
- [ ] 4.1 apps/mobile/src/shop/offer.ts: `offerFrom` and `meFrom` as in design D8, and the card for an offer that is not understood. Proof: apps/mobile/test/shop/offer.test.ts (S12; the numbers 180 / 180 / 90; a joined member keeps "Leave the offer"; S13).
- [ ] 4.2 apps/mobile/src/shop/offerWords.ts: "Ask at your front desk." and the words for one workout and one day. Proof: apps/mobile/test/shop/offer.test.ts.

## Open from build
