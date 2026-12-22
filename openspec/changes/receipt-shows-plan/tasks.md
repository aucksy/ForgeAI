# Tasks: receipt shows the plan (F455)

## 1. Admin panel (apps/dashboard)

- [x] 1.1 Test first in apps/dashboard `test/crm/f455ReceiptPlan.test.ts` (fails before): one `receiptMessage()` case with exact expected text for each message scenario of "The receipt names the plan (F455)" (first payment, no fee, part payment, older dues, no UPI ID, resent paid plan, discount, extension, PT pack built with `ptSessions`, cancelled, imported, debt with no plan); UPI ID "sita.gym@okhdfc" where a case has one; the extension made with the same notes line format `termAsSold()` reads in its own tests.
- [x] 1.2 apps/dashboard `src/crm/logic/receiptDoc.ts`: export `payByLineOf()` unchanged; proof: existing receiptDoc tests pass.
- [x] 1.3 apps/dashboard `src/crm/logic/whatsapp.ts`: the `extra` parameter and the lines of design D1-D9, using `termAsSold()`, `extensionWords()`, `payByLineOf()` (receiptDoc.ts), `unpaidForMembership()` (membership.ts) and `isPtMembership()` (pt.ts); proof: 1.1 passes.
- [x] 1.4 apps/dashboard `src/crm/logic/memberJourney.ts` (`journeyDone`: pass `{ membership: sold.membership, memberPayments }`, with the member's payments from its caller) and `src/crm/ui/JoinedNote.tsx` (both calls pass the snapshot's payments of that member); proof: a case in `test/crm/r978OneForm.test.ts` that the "Saved" step message holds "Your plan:".
- [x] 1.5 apps/dashboard `src/crm/ui/screens/Receipt.tsx` (`waHref`: pass the payment's membership and the member's payments); proof: `e2e/f455-receipt.spec.mjs` (2.1).
- [x] 1.6 Regression: apps/dashboard `test/crm/whatsapp.test.ts`, `test/crm/uatMoney.test.ts`, `test/crm/launchFixes.test.ts` pass; where a case expects "Thank you!" inside the first line, change the expected text to the D9 order in the same commit.
- [x] 1.7 deploy/panel `deploy/panel/helpArticles.js`, article id 'money-and-receipts': after the sentence that ends with "tap \"Send on WhatsApp\" or \"Print\". " add "The receipt, printed or on WhatsApp, shows the amount paid, what is still due on the plan, the plan name, its dates and the plan total. " (one sentence with receipt-payment-first: the article has a 120-word limit); proof: grep.
- [x] 1.8 apps/dashboard `src/crm/logic/whatsNew.ts`: an `ADMIN_NEWS_PENDING` entry id 'pending-receipt-plan', line "The WhatsApp receipt now names the member's plan, its dates, the plan total and what is still due on it."; proof: grep.
- [x] 1.9 Check: `docs/system-map/AUDIT-REPORT.md` row FN-L5-panel-screens-2-03: note that the WhatsApp receipt now says this plan's due apart from other dues (F455); proof: grep.

## 2. Tests and UAT (Full lane)

- [x] 2.1 apps/dashboard e2e `e2e/f455-receipt.spec.mjs`: on the demo gym, (a) open a receipt with a plan and a part payment, decode the `wa.me` link text, and assert the plan line, the total line and "still due on this plan"; (b) a voided receipt shows no "Send on WhatsApp"; (c) the "Saved" step after an add with a plan holds "Your plan:"; pictures of the Receipt screen and the decoded text.
- [ ] 2.2 Check: push to a land/ branch and read the GitHub Actions result (dashboard tests, typecheck, e2e).
- [ ] 2.3 Check: fresh-eyes review of the Receipt screen picture and the decoded message text (fresh-eyes-screens helper); fix every real finding.
- [ ] 2.4 Check: a fresh agent runs openspec-verify-change and writes verify.md, one row per scenario with its exact title, built, proof, PASS.

## Open from build
