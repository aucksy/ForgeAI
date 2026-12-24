# Tasks (apps/dashboard/public, deploy/panel, apps/dashboard)

- [x] 1.1 `apps/dashboard/public/checkin.html`: design A1 to A7, English and Hinglish. Proof: `node --test deploy/panel/linkPages.test.mjs`.
- [x] 1.2 `apps/dashboard/e2e/r911-uat.spec.mjs`: iPhone with TestFlight, with the App Store, with no address; a computer; both languages. Proof: the browser test in the cloud, pictures r911-checkin-iphone-* read. (cloud run 51485305965, 24 Dec 2026)
- [x] 1.3 A fresh review; its finds answered in `review.md`.
- [x] 1.5 `apps/dashboard/src/crm/logic/whatsNew.ts`, `deploy/panel/helpArticles.js`: gym owners are told. Proof: their tests in the cloud.
- [x] 1.4 `docs/changes/R-1239.json`. Proof: `python scripts/ci/card_check.py` with 0 problems.

## Live (after his yes, with the next panel deploy)

- [ ] 2.1 Proof: the live page `https://app.mettleup.fit/c/<code of Crispy Curves>` read with an iPhone's name: the button leads to our TestFlight link.
- [ ] 2.2 A real iPhone with MettleUp from TestFlight scans a check-in poster with the Camera app: the app opens on the check-in, not this page. Proof: a picture named in `openspec/changes/checkin-poster-iphone/verify.md`. (Only a person with an iPhone can do it. It does not hold the deploy back: the page still shows the way.)

## Open from build

None.
