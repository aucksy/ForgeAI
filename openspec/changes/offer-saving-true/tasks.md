# Tasks: offer-saving-true (R-1399)

## 1. Tests first
- [ ] 1.1 apps/dashboard/test/crm/messageTemplates.test.ts (S1 to S5). Proof: they need a function that the old code does not have.
- [ ] 1.2 apps/dashboard/e2e/messages.spec.mjs (S1, S2 on a phone). Proof: the cloud check, and the picture.

## 2. Build
- [ ] 2.1 apps/dashboard/src/crm/logic/messageTemplates.ts `savingProblem`. Proof: 1.1.
- [ ] 2.2 apps/dashboard/src/crm/shop/MessagesSection.tsx. Proof: 1.2.

## 3. Check and land
- [ ] 3.1 A fresh reader of plan and code, openspec/changes/offer-saving-true/review.md. Proof: each point answered there.
- [ ] 3.2 Cloud check, openspec/changes/offer-saving-true/verify.md. Proof: the run id there.
- [ ] 3.3 With the landing: one line in apps/dashboard/src/crm/logic/whatsNew.ts and in READY-FOR-MY-YES.md. Proof: the lines.

## Open from build
