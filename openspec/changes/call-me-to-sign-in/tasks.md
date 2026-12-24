# Tasks

## 1. Server of the panel (deploy/panel)
- [x] 1.1 `deploy/panel/callMe.js` + route in `worker.js`; `feedback.js` leaves this screen out of its counts. Proof: `callMe.test.mjs`, `feedback.test.mjs`

## 2. Sign-in page (apps/dashboard)
- [x] 2.1 `src/crm/auth/CallMe.tsx`, `src/crm/auth/callAsk.ts` (checks, words, send); in `OtherWaysIn`; words in `signin.ts`; Hinglish. Proof: `callAsk.test.ts`, `signin.test.ts`, `hinglish.test.ts`
- [ ] 2.2 Browser scenarios and pictures. Proof: `e2e/r1194-call-me-uat.spec.mjs`, `r448-uat.spec.mjs`

## 3. HQ (deploy/hq, apps/hq) and the feedback scripts (scripts)
- [x] 3.1 `web.js`, `api.js`, `needsMail.js`, `logic.js`, `app.js`; `scripts/feedback.py`, `scripts/feedback_inbox.py`. Proof: `hq.test.mjs`, `needsMail.test.mjs`, `logic.test.mjs`

## 4. Words
- [x] 4.1 Help article "Forgot your PIN", news line, `docs/legal/data-flows.json`. (Privacy page: with its next dated version.) Proof: `helpArticles.test.mjs`, `whatsNew.test.ts`

## 5. Proof
- [x] 5.1 Critic. Proof: review.md
- [ ] 5.2 Cloud run on lab/call-me; read the pictures
- [ ] 5.3 land/ push; the yes line with pictures
- [ ] 5.4 In the change of the new-PIN page: put `<CallMe startPhone={ten} />` of `src/crm/auth/CallMe.tsx` in place of the email step, after this is on main. Proof: that change's own browser test and picture
- [ ] 5.5 After the deploy: one made-up request, seen in HQ; verify.md

## Open from build
