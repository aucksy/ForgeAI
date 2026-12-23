# Tasks: the receipt is two cards (F470)

## 1. Admin panel (apps/dashboard)

- [x] 1.1 Test first, apps/dashboard `test/crm/f470Receipt.test.ts` (fails on main): `plan`, `planMoney()`, `receiptFacts()`, `referenceOnReceipt()`, `referenceToSave()`, one case per scenario, a negative case per rule; proof: the file passes.
- [x] 1.2 apps/dashboard `src/crm/logic/receiptDoc.ts`: design D1, D3, D4, D6; proof: 1.1 passes.
- [x] 1.3 apps/dashboard `src/crm/ui/ReceiptPaper.tsx` (new) and the `.rcpt*` classes in `src/index.css`: design D2 to D10; proof: 2.1.
- [x] 1.4 apps/dashboard `src/crm/ui/screens/Receipt.tsx`: draws `<ReceiptPaper doc={doc} />`; Print waits for the logo; proof: 2.1.
- [x] 1.5 apps/dashboard `src/crm/brand/GymLogo.tsx`: design D9; proof: 2.1 sees `receipt-logo`.
- [x] 1.6 apps/dashboard `src/crm/logic/oneForm.ts` `referenceToSave()` and `src/crm/ui/forms/CollectPaymentSheet.tsx`: design D12; proof: 1.1 and 2.1.
- [x] 1.7 Tests that read the old paper, apps/dashboard, same commit: `test/crm/receiptDoc.test.ts`, `r893.test.ts`, `r978OneForm.test.ts`, `f455ReceiptPlan.test.ts`, `receiptContrast.test.ts`; e2e `receipt`, `gst`, `money`, `r893-uat`, `f455-receipt`.
- [x] 1.8 apps/dashboard `src/crm/logic/whatsNew.ts`: an `ADMIN_NEWS_PENDING` entry id 'pending-receipt-page' with 2 lines (member-words + Gemini); proof: `whatsNew.test.ts`.
- [x] 1.9 deploy/panel `deploy/panel/helpArticles.js`, article 'money-and-receipts': one sentence for paper and WhatsApp (the article has a 120-word limit); proof: `helpArticles.test.mjs`.
- [x] 1.10 docs/system-map: the row F-panel-319 names the new file and what the paper shows; proof: grep.

## 2. Tests and UAT (Full lane)

- [x] 2.1 apps/dashboard `e2e/f470-receipt.spec.mjs` in the real panel (online test gym with a logo; made-up people): part paid, paid in full with a card's 4 digits, a renewal paid in the app, PT pack, cancelled, cancelled plan, two desks took too much, no plan, very long names with no logo, a logo that fails to load, a tax invoice with a long note and two extensions, a cancelled tax invoice; phone 360 wide as PNG and A4 as PDF with exactly 1 page, two also in grey; "Collect payment" in cash and by card.
- [x] 2.2 Check: the GitHub Actions result (dashboard tests, typecheck, e2e), with run ids. Run 51095434562 on a03c6c482 (22 Dec 2026): all jobs green. The first run, 51092317959, was red on 5 old checks that read the old paper and 1 fault in the new spec's own data; no app fault.
- [x] 2.3 Check: every picture read, each number against its label; fresh-eyes review (fresh-eyes-screens helper); fix every real finding.
- [x] 2.4 Check: a fresh agent runs openspec-verify-change and writes verify.md, one row per scenario with its exact title, built, proof, PASS.
- [x] 2.5 Check: live read after the deploy on the test gym Crispy Curves (scenario "the pages after the deploy"; the list is in live-checks.md): the URL, the date and time, and what the paper says.

## Open from build
