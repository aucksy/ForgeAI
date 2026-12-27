# Tasks: nobody-is-left-out (R-1366)

## 1. Tests first
- [x] 1.1 apps/dashboard/test/crm/assistant/maskMatch.test.ts, enquiries.test.ts, challenges.test.ts: 12 members with one name, 7 notes of the server, the words of a running challenge. Proof: red with the old code (5 names; the note in the text; "by themselves").
- [x] 1.2 supabase/tests/0219_every_open_order.sql. Proof: red without 0219 (1ordered, 2ready, 3count).
- [x] 1.3 apps/dashboard/e2e/assistant-uat.spec.mjs (R-1366), whatsapp-code-uat.spec.mjs (a cut after the PIN is saved), pin.spec.mjs (a PIN set on another device). Proof: green in the cloud, pictures of the 7 names read.

## 2. Build
- [x] 2.1 apps/dashboard/src/crm/assistant/match.ts, assistant/ui/Cards.tsx (D1). Proof: 1.1, 1.3.
- [x] 2.2 supabase/migrations/0219_every_open_order.sql (D2). Proof: 1.2.
- [x] 2.3 apps/dashboard/src/crm/logic/enquiries.ts (D3), logic/challenges.ts (D6), lang/hinglish.ts. Proof: 1.1.
- [x] 2.4 apps/dashboard/src/crm/auth/ForgotPin.tsx (D4), auth/PinForms.tsx (D5). Proof: 1.3.

- [x] 2.5 The points of the fresh reader: auth/ForgotPin.tsx (D4), auth/PinForms.tsx and auth/PeopleScreen.tsx (D5), logic/enquiries.ts (D3), logic/challenges.ts (D6), assistant/answer.ts and assistant/plan.ts (D7), all in apps/dashboard/src/crm. Proof: maskMatch, enquiries, challenges and challengeConfirm tests; e2e/whatsapp-verify-uat.spec.mjs and assistant-uat.spec.mjs.

## 3. Check and land
- [x] 3.1 Card docs/changes/R-1366.json, row F638 in docs/OWNER-INBOX.md, the waiting line in apps/dashboard/src/crm/logic/whatsNew.ts. Proof: scripts/ci/card_check.py, 0 problems.
- [x] 3.2 A fresh reader of this plan and the code, openspec/changes/nobody-is-left-out/review.md. Proof: each point answered there.
- [ ] 3.3 Cloud run, pictures read, then land/ together with R-1365, openspec/changes/nobody-is-left-out/verify.md. Proof: run ids there.
- [x] 3.4 One line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md. Proof: the line.
- [ ] 3.5 After the live step: docs/qa/live-db-changes.txt holds 0219, and the order list of Crispy Curves opens. Proof: a dated line.

## Open from build
