# Tasks: receipt shows the plan (F455)

## 1. Admin panel (apps/dashboard)

- [ ] 1.1 Test first in apps/dashboard `test/crm/f455ReceiptPlan.test.ts` (fails before): the 7 scenarios of "The receipt names the plan (F455)" as `receiptMessage()` cases with exact expected text, including the owner's case (₹1,700 = ₹1,200 + ₹500, Monthly, 19 Dec 2026 to 18 Jan 2027) and the negative case (no membership: no "Your plan" line).
- [ ] 1.2 apps/dashboard `src/crm/logic/whatsapp.ts`: add the optional `membership` parameter and the lines of design D1-D4, using `termAsSold()` and `extensionWords()` from `src/crm/logic/receiptDoc.ts`; proof: 1.1 passes.
- [ ] 1.3 apps/dashboard `src/crm/logic/memberJourney.ts` (`journeyDone`, pass `sold.membership`) and `src/crm/ui/screens/Receipt.tsx` (`waHref`, pass the payment's membership); proof: a case in `test/crm/r978OneForm.test.ts` that the "Saved" note message holds "Your plan:".
- [ ] 1.4 Regression: apps/dashboard `test/crm/whatsapp.test.ts`, `test/crm/uatMoney.test.ts`, `test/crm/launchFixes.test.ts` pass unchanged (still works: a full payment, a part payment).
- [ ] 1.5 deploy/panel `deploy/panel/helpArticles.js`: the receipts article adds "The WhatsApp receipt also names the plan, its dates and the plan total."; proof: grep.
- [ ] 1.6 apps/dashboard `src/crm/logic/whatsNew.ts`: an ADMIN_NEWS line "The WhatsApp receipt now names the member's plan, its dates and the plan total."; proof: grep.

## 2. Tests and UAT (Full lane)

- [ ] 2.1 apps/dashboard e2e `e2e/f455-receipt.spec.mjs`: on the demo gym, open a receipt with a plan, read the `wa.me` link text, and assert the plan line and the total line; picture of the Receipt screen.
- [ ] 2.2 Check: push to a land/ branch and read the GitHub Actions result (dashboard tests, typecheck, e2e).
- [ ] 2.3 Check: fresh-eyes review of the Receipt screen picture and the decoded message text (fresh-eyes-screens helper); fix every real finding.
- [ ] 2.4 Check: a fresh agent runs openspec-verify-change and writes verify.md, one row per scenario with its exact title, built, proof, PASS.

## Open from build
