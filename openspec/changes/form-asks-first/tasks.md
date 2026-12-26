# Tasks: form-asks-first

- [x] 1.1 test/crm/formTyped.test.ts, then src/crm/logic/formTyped.ts and src/crm/ui/closeAsk.ts (D1). Proof: each row of the table; no box of the browser.
- [x] 1.2 test/crm/gymFull.test.ts, two new cases, then the end of `pushOnce` in src/crm/data/cloud.ts: `mayLand`. Proof: no answer, a refusal, a payment.
- [x] 1.3 test/crm/launchFixes.test.ts, two new cases, then src/crm/logic/renewOffer.ts (D2).
- [x] 2.1 src/crm/ui/kit.tsx: `ask` of `Sheet`. src/crm/ui/forms/MemberFormSheet.tsx, SellMembershipSheet.tsx, CollectPaymentSheet.tsx and src/crm/ui/screens/Enquiries.tsx: `useCloseAsk` (D1). src/crm/pay/CollectOnline.tsx: `onAsked` (D3).
- [x] 2.2 src/crm/lang/hinglish.ts, src/crm/logic/whatsNew.ts and test/crm/whatsNew.test.ts: the words.
- [x] 3.1 apps/dashboard/e2e/form-asks-first.spec.mjs: the scenarios of desk-forms, on a phone of 360 px and a computer, with pictures.
- [x] 3.2 One tap on `form-close-yes` in the old browser tests that close a typed form: owner-sell, money, offline-money-said, r978-uat, request-done-by-hand, storage, desk-money-true, desk-money-parts, desk-small-2a, member-edit-own-fields, pass-visits-stay-uat, r1189-desk-side (apps/dashboard/e2e/).
- [ ] 4.1 Cloud run of apps/dashboard with these files. Proof: the run number, in docs/changes/R-1314.json.
- [ ] 4.2 Read the pictures form-asks-*.png (apps/dashboard/e2e/form-asks-first.spec.mjs) with the design skills. Proof: docs/changes/R-1314.json, G5.
- [ ] 4.3 The panel deploy with the owner's yes; then one look on the test gym. Proof: docs/changes/R-1314.json, G7.
