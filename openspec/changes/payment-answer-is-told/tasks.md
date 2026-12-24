# Tasks (supabase, apps/dashboard, deploy/hq, deploy/panel)

- [x] 1.1 `supabase/migrations/0192_payment_answer_told.sql`, `supabase/tests/0192_payment_answer_told.sql`, `supabase/tests/0075_gym_alerts.sql` (its list of agreed speeds): design A.
- [x] 1.2 Proof of 1.1 in the cloud (the "database" job of `.github/workflows/ci.yml`): RESULT PASS. (cloud run 51485305965, 24 Dec 2026)
- [x] 1.3 `apps/dashboard/src/crm/logic/gymAlerts.ts`, `apps/dashboard/src/crm/logic/alertHandled.ts`, `apps/dashboard/src/crm/logic/bellGroups.ts`, `apps/dashboard/src/crm/logic/alertInbox.ts`, `apps/dashboard/src/crm/ui/screens/PayMettleUp.tsx`, `apps/dashboard/test/crm/alertNeedsSameList.test.ts`, `apps/dashboard/test/crm/bellGroups.test.ts`, `apps/dashboard/test/crm/gymAlerts.test.ts`, `apps/dashboard/test/crm/alertInbox.test.ts`: design B1 to B3 and B5. The proof runs in the cloud.
- [x] 1.4 `deploy/hq/panelPush.js`, `deploy/hq/panelPush.test.mjs`: design C. Proof: `node --test deploy/hq/panelPush.test.mjs`, 13 of 13.
- [x] 1.5 `apps/dashboard/src/crm/logic/whatsNew.ts`, `deploy/panel/helpArticles.js`: design B4. Proof: `node scripts/ci/help_coverage.mjs`.
- [x] 1.11 `apps/dashboard/src/crm/assistant/execute.ts`, `apps/dashboard/src/crm/assistant/ui/useConversation.ts`, `apps/dashboard/src/crm/lang/hinglish.ts`, `apps/dashboard/test/crm/assistant/planExecute.test.ts`: design E. The proof runs in the cloud.
- [x] 1.6 `apps/dashboard/e2e/pay-mettleup-uat.spec.mjs`, `apps/dashboard/e2e/support.mjs`: both lines at 360 wide, "See why", the number after it, the desk sees nothing. Proof: the browser test in the cloud, pictures r1235-* read. (cloud run 51485305965, 24 Dec 2026)
- [x] 1.7 `docs/changes/R-1235.json`, `docs/system-map/features.json`.
- [x] 1.9 `apps/dashboard/src/crm/assistant/execute.ts`, `apps/dashboard/src/crm/lang/hinglish.ts`, `apps/dashboard/test/crm/assistant/planExecute.test.ts`, `apps/dashboard/e2e/assistant-uat.spec.mjs`: design D. The proof runs in the cloud.
- [x] 1.8 A fresh review of the plan and the code; its finds answered in `review.md`.
- [x] 1.10 Repairs of the first landing run (51438653287, job "panel", 7 reds, all of them in the tests and the words of the batch): `deploy/hq/outageAlarm.test.mjs`, `deploy/hq/pushWait.test.mjs`, `deploy/hq/readLogAlert.test.mjs`, `deploy/hq/whatsappAlarm.test.mjs`, `docs/legal/data-flows.json`, `deploy/panel/helpArticles.js`, `apps/dashboard/src/crm/logic/whatsNew.ts`. Proof: `node --test` of each file.
- [x] 1.11 Repairs of the third landing run (51452773880): `apps/dashboard/e2e/pay-mettleup-uat.spec.mjs` (the desk's line stands in the list before the desk signs in), and an app fault that the test J70 found in the new floating "Invite poster" button: `apps/dashboard/src/crm/ui/cornerHooks.ts` waits 350 ms after a text box before the button comes back, so it no longer takes the tap. Proof: `apps/dashboard/e2e/timings.spec.mjs` (J70), red 2 of 2 before.

## Live (after his yes, one step in each call)

- [ ] 2.1 0192 in the SQL editor, after 0191. First count: refused payments with no later payment of that gym (they get no line; tell those owners by hand). Read back: the trigger, the two kinds. Proof: `docs/qa/live-db-changes.txt`.
- [ ] 2.2 The panel deploy with the news line of `apps/dashboard/src/crm/logic/whatsNew.ts` moved to the live list, then the HQ deploy of `deploy/hq/panelPush.js` (title of the pop-up; the page of `apps/hq` does not change). Before 2.1 both are harmless. Proof: a picture of the help article live, and the deploy numbers in `docs/qa/live-db-changes.txt`.

## Open from build

None.
