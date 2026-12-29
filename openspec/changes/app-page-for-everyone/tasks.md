## 1. Build
- [x] 1.1 `deploy/panel/appLink.js`: `campaignRef`, `handleGetApp`, the two switches; `/app` keeps the campaign code. `deploy/panel/worker.js`: the address /get-app.
- [x] 1.2 `apps/dashboard/public/get-app.html`: the page for everyone; new words in English and Hinglish.
- [x] 1.3 `apps/dashboard/public/member-site`: the two buttons "Get the app", and the campaign code goes with them.
- [x] 1.5 The app's picture; the card about MettleUp Plus follows HQ (`deploy/hq/plusLifeStatus.js`).
- [x] 1.6 The two help articles about check-in by location open by themselves when the owner starts the offer (`deploy/hq/newAppOut.js`, `deploy/panel/switches.js` withNewApp, `help.js`). Every other help page, What's new line and website text in this deploy was read for things that only 0.89.0 has (29 Dec 2026, 23:45): each names its version or is true for both.
- [x] 1.6 Own commit: the member website names TestFlight no more (2 notes and 1 line, iPhone only; question 79, owner's yes 29 Dec 2026, 10:32 IST).
- [x] 1.4 Tests: `appLink.test.mjs`, `linkPages.test.mjs`, `apps/dashboard/e2e/r1408-app-page.spec.mjs`.
## 2. Proof
- [ ] 2.1 The tests are red on the old code and green on the new code.
- [x] 2.2 Pictures of Android phone, iPhone and computer read, then sent to the owner. (He saw them with question 79; the page after the last word repairs: run 52560151308.)
- [ ] 2.3 Still works: r579-uat, r911-uat, gyms-site-uat.
- [ ] 2.4 Live with an HQ deploy and then a gym panel deploy (owner's yes 29 Dec 2026, 10:32 IST), planned for 30 December; the live page read on the three devices.
