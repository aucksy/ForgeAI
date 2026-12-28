# Tasks: not-twice-in-sight
Paths under apps/dashboard/ unless named. All words stand in design.md.

## 1. The app sends this too
- [x] 1.1 src/crm/logic/appSends.ts with test/crm/appSends.test.ts: each row of the table D1, and "not known" = false.
- [x] 1.2 src/crm/shop/birthdayAuto.ts: `useAppSends`. Proof: e2e/assistant-uat.spec.mjs and the birthday cases of the assistant tests run unchanged.
- [x] 1.3 src/crm/ui/WhatsAppSheet.tsx, src/crm/ui/SendQueueSheet.tsx and src/crm/ui/screens/Today.tsx. Proof: e2e/not-twice-in-sight.spec.mjs.

## 2. Who sees it
- [x] 2.1 src/crm/ui/screens/MemberDetail.tsx, src/crm/ui/screens/WorkoutOfTheDay.tsx, src/crm/logic/askQuestions.ts, src/crm/logic/trainerView.ts. New words in the old tests test/crm/trainerView.test.ts and e2e/r534-training-progress-uat.spec.mjs. Proof: e2e/not-twice-in-sight.spec.mjs.

## 3. Errors in sight
- [x] 3.1 src/crm/ui/kit.tsx ErrorBanner. Proof: e2e/not-twice-in-sight.spec.mjs on a phone, the banner is in the view.
- [x] 3.2 src/crm/ui/forms/MemberFormSheet.tsx, CollectPaymentSheet.tsx, SellMembershipSheet.tsx, VoidPaymentSheet.tsx, src/crm/assistant/ui/AssistantHome.tsx. Proof: e2e/not-twice-in-sight.spec.mjs.

## 4. Help
- [x] 4.1 src/crm/ui/helpDraft.ts, src/crm/ui/screens/Feedback.tsx, src/crm/assistant/ui/Cards.tsx, src/crm/demo/demoMode.tsx. Proof: test/crm/helpDraft.test.ts and e2e/not-twice-in-sight.spec.mjs.

## 5. Weak internet
- [x] 5.1 public/sw.js. Proof: test/crm/swKeeps.test.ts, new cases (slow page with a full copy, with a half copy, with none; a kept script is not asked again; a page under the name of a script; fonts.css is asked).
- [x] 5.2 src/crm/ui/PlanRequestsCard.tsx. Proof: e2e/not-twice-in-sight.spec.mjs, no internet.

## 6. HQ
- [x] 6.1 apps/hq/public/app.js. Proof: apps/dashboard/e2e/not-twice-in-sight.spec.mjs, the HQ page with alerts not allowed and allowed.

- [x] 6.2 apps/hq/public/app.js, beep(): a sound that the browser held back for more than 3 seconds is dropped. apps/dashboard/e2e/r1196-contact-mail-uat.spec.mjs: its pretend sound maker can wake up and sleep, as each browser can. Proof: apps/dashboard/e2e/not-twice-in-sight.spec.mjs, "on, no tap yet", and r1196-contact-mail-uat.spec.mjs.

## 7. Landing
- [x] 7.1 src/crm/lang/hinglish.ts and src/crm/logic/whatsNew.ts (pending lines). No help line: the articles are full (47,000 letters), and the box itself says it. Proof: test/crm/hinglish.test.ts, test/crm/whatsNew.test.ts.
- [x] 7.2 docs/changes/R-1392.json and openspec/changes/not-twice-in-sight/verify.md: try-out, whole run, pictures read. Proof: the run numbers in verify.md. Done: run 52248669621, green (28 Dec 2026).

## Open from build
- The free-questions line stands above the ask box, so the words inside the box are the normal ones again (they were cut on a phone). Answer: done in AssistantHome.tsx, tested in e2e/not-twice-in-sight.spec.mjs.
