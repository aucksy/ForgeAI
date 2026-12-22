# Tasks: the receipt shows the payment first (F470)

STOPPED (22 Dec 2026): the owner rejected design A. The ticked work was built on a branch and never landed. Do not land it.
The tasks are written again after he says yes to a new design.

## 1. Admin panel (apps/dashboard)

- [x] 1.1 Test first, apps/dashboard `test/crm/f470Receipt.test.ts` (fails before): `buildReceiptDoc().plan`, `methodWords` (all 5 methods and an unknown one), `receiptSum()` and `dueBox()` for each scenario of "The paper shows the payment first (F470)" that states a sum or a plan fact (part payment, paid in full, paid in full opened later, no pay-by day, opened on a later day, two desks took too much, PT pack, cancelled receipt, cancelled plan with and without money unpaid, no plan, imported plan, own price with and without a discount, free days, note); in every case with a plan the rows add up by the rule in design D3.
- [x] 1.2 apps/dashboard `src/crm/logic/receiptDoc.ts`: design D1, D2, D3; proof: 1.1 passes.
- [x] 1.3 apps/dashboard `src/crm/ui/ReceiptPaper.tsx` (new) and the `.rcpt*` classes in `src/index.css`: design D4 to D11, D13, D14; proof: `e2e/f470-receipt.spec.mjs` (2.1).
- [x] 1.4 apps/dashboard `src/crm/ui/screens/Receipt.tsx`: draw `<ReceiptPaper doc={doc} />` in place of the old paper; delete the old paper's parts from this file; proof: 2.1.
- [x] 1.5 apps/dashboard `src/crm/brand/GymLogo.tsx`: design D12, and the wait before Print in Receipt.tsx; proof: 2.1 sees `receipt-logo`; `e2e/r495-uat.spec.mjs` runs again.
- [x] 1.6 Tests that read the old paper, apps/dashboard, same commit: `test/crm/receiptDoc.test.ts`, `r893.test.ts`, `r978OneForm.test.ts`, `f455ReceiptPlan.test.ts`, `receiptContrast.test.ts` (reads the inks of ReceiptPaper.tsx, and every colour of a `.rcpt` rule in index.css must be one of them or white); in r978OneForm.test.ts the "never prints" case reads the whole of ReceiptPaper.tsx and first asserts that it holds "print-sheet", so it can never pass on empty text; `e2e/receipt.spec.mjs`, `gst.spec.mjs`, `money.spec.mjs`, `r893-uat.spec.mjs`, `f455-receipt.spec.mjs`: the same facts in their new words and places; `collections.spec.mjs` stays as it is and passes; proof: they pass.
- [x] 1.7 apps/dashboard `src/crm/logic/whatsNew.ts`: an `ADMIN_NEWS_PENDING` entry id 'pending-receipt-page', line "Payment receipts have a new layout. The amount paid and the amount still due are at the top. The plan, its dates and how the total is made come next. Your gym’s logo shows too, if you added one in Branding."; its id in `test/crm/whatsNew.test.ts`; proof: that test.
- [x] 1.8 deploy/panel `deploy/panel/helpArticles.js`, article 'money-and-receipts': before "The WhatsApp receipt also names" add "The receipt shows the amount paid and any amount still due at the top, then the plan, its dates and how the total is made. "; proof: grep, `helpArticles.test.mjs`.
- [x] 1.9 docs/system-map: the row F-panel-319 names the new file and what the paper shows first; proof: grep.

## 2. Tests and UAT (Full lane)

- [x] 2.1 apps/dashboard `e2e/f470-receipt.spec.mjs` in the real panel (online test gym with a logo; rows made up): part payment, paid in full, PT pack, cancelled, cancelled plan, two desks took too much, no plan, very long names with no logo, a logo that fails to load, a tax invoice with a long note and two extensions, a cancelled tax invoice; phone 360 wide as PNG and A4 as PDF with exactly 1 page, and the A4 part payment and cancelled ones also in grey; asserts the words and the order of each scenario, no sideways scroll, every label one line high, 16 px or more above the paid box, and that "Valid without a signature" is not on the cancelled paper.
- [ ] 2.2 Check: push to a land/ branch and read the GitHub Actions result (dashboard tests, typecheck, e2e).
- [ ] 2.3 Check: fresh-eyes review of the pictures (fresh-eyes-screens helper); fix every real finding.
- [ ] 2.4 Check: a fresh agent runs openspec-verify-change and writes verify.md, one row per scenario with its exact title, built, proof, PASS.
- [ ] 2.5 Check: live read after the deploy on the test gym Crispy Curves (scenario "the pages after the deploy"): the URL, the date and time, and what the paper says.

## Open from build
