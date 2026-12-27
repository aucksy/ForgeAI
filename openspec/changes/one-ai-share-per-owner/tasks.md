# Tasks: one-ai-share-per-owner

- [x] 1.1 deploy/panel/aiPrivacy.test.mjs: the case R-1327 (it fails on the old code: `trialOwnerRow` does not exist, and the third gym gets an answer).
- [x] 1.2 deploy/panel/assist.js: `trialOwnerRow`, `monthlyRefusal`, `noteCall`, `deleteOldOwnerRows`; deploy/panel/worker.js: the nightly clean-up. docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md: one line.
- [x] 1.3 The privacy notice in English and Hindi (docs/legal/privacy.body.html, privacy-hi.body.html, data-flows.json, no-tick-needed.json; the page is made from them): "To stop misuse, while a gym is on a free trial we count what its AI Assistant costs for each owner, under a coded form of the owner's number. We remove it the next month." It goes in ONE change of the notice together with F221 (R-1208), so the notice does not get two new dates. Proof: apps/dashboard/test/crm/legalPages.test.ts green in the cloud run. This change does not land before it.
- [x] 2.1 A fresh reader of deploy/panel/assist.js. Proof: openspec/changes/one-ai-share-per-owner/review.md.
- [ ] 2.2 Cloud run. Proof: docs/changes/R-1327.json, G4.
- [ ] 2.3 The panel deploy with the owner's yes. Proof: docs/changes/R-1327.json, G7.
