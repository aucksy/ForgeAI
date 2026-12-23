# Tasks: a request that the desk already did by hand

Read proposal.md, design.md and specs/plan-requests/spec.md first. "D4" is a decision in design.md. Every user-read word is in its table "Words": copy it letter by letter.
Nothing heavy on the laptop: tests and builds run in GitHub Actions. Made-up people only. Three builders: part 1, part 2, part 3 with 4.

## 1. Database (supabase)

- [ ] 1.1 Test first: supabase/tests/0182_request_done_by_hand.sql, in the style of supabase/tests/0044_plan_requests.sql (it always ends in "RESULT PASS (n checks)"). One check for each scenario of the first requirement, through `crm_push` with an owner key. Also: the count of `member_push_notes` rows is 1, the alert is handled, a failing close (rename the target column inside the test transaction, or lock the row from the same test with a raised error) still saves the sale, a pause request stays open, `decided_by` for a staff sale. Proof: red in CI before 1.2 (ci.yml on a lab/ branch by `gh workflow run ci.yml --ref`).
- [ ] 1.2 supabase/migrations/0182_request_done_by_hand.sql: D1, D2, D3; header with "NOT APPLIED LIVE until the owner says yes" and the undo of the design; revokes for the new function; `notify pgrst`. Proof: 1.1, 0044, 0054, 0098, 0147 tests and supabase/tests/security.sql pass in CI.
- [ ] 1.3 docs/release/live-db.json: nothing until it is live. docs/LIVE steps: in the header of 0182, the one count query to run before and after (a number only). Proof: the header.

## 2. Panel logic and store (apps/dashboard)

- [ ] 2.1 Test first: apps/dashboard/test/crm/requestDoneByHand.test.ts. Through LocalCrmData as in planRequests.test.ts line 152: ask, sell by hand, then `sellMembership(planRenewal(...).input)` = one plan and no due. That case is red on today's code. Cases for `newerPlanFor` (pack, cancelled, ended, older than the request, 5 minutes, same requestId), `sellAnyway`, `handPauseFor` (last line, `app #`, updatedAt before the request), `markPauseByHand` (days do not change, mark present, cancelled plan refused), `renewDoneNote` part paid, `soldSinceJoin`. Proof: red, then green in CI.
- [ ] 2.2 src/crm/logic/planRequests.ts: `newerPlanFor`, `handPauseFor`, the words, `requestAt` in `planRenewal`'s input. src/crm/logic/renewPay.ts: `totalP` and D7. src/crm/logic/joinPay.ts: `soldSinceJoin`. Proof: 2.1; test/crm/renewPay.test.ts and joinPay.test.ts.
- [ ] 2.3 src/crm/data/adapter.ts: `requestAt?: number; sellAnyway?: boolean` on SellMembershipInput, `AlreadyRenewedError`, `markPauseByHand`. src/crm/data/local.ts and src/crm/data/cloud.ts, src/crm/store.tsx: as D4 and D5. The two new input values are never written into the saved plan. Proof: 2.1; a cloud case in the style of the existing "stale" test of cloud.ts: another desk's sale comes first, then the error.

## 3. Panel screens (apps/dashboard)

- [ ] 3.1 src/crm/ui/PlanRequestsCard.tsx: the question state for one row, both kinds, D4 and D5; staff line; focus goes to the first button of the question; `data-testid` "plan-request-ask", "plan-request-close", "plan-request-again". Proof: 3.4.
- [ ] 3.2 src/crm/ui/NeedsYou.tsx: D6. src/crm/ui/JoinedOnlineCard.tsx: D8. Proof: 3.4 and e2e/joinpay-uat.spec.mjs.
- [ ] 3.3 src/crm/demo/demoServer.ts: D9. Proof: the demo server's test in apps/dashboard/test/crm.
- [ ] 3.4 Browser test: apps/dashboard/e2e/request-done-by-hand.spec.mjs, phone 390x844 and computer 1280x900, light and dark: renew by hand on the member's page, back to Today, the request is gone (pretend server with 0182) and then the question (pretend server without it); Yes; No; the pause; staff; the joined-online question. Count the calls: no `crm_push` with a second plan after Yes. Pictures of each question. Proof: CI and the pictures.

## 4. Words and records

- [ ] 4.1 src/crm/logic/whatsNew.ts ADMIN_NEWS and deploy/panel/helpArticles.js (article of line 24): the words of the design. Proof: test/crm/whatsNew.test.ts; deploy/panel/helpArticles.test.mjs.
- [ ] 4.2 docs/system-map: the rows F-panel-508, F-panel-1112, F-panel-123 and F-server-423 say how it works now. Audit finding FN-B-alerts-panel-logic-2-b-02 closed with the commit in docs/system-map/FIX-QUEUE.md or its list. Proof: the diff.

## 5. Check and go live

- [ ] 5.1 Fresh code review and fresh-eyes review of the pictures; land/ branch; CI green; the pictures read.
- [ ] 5.2 One line in READY-FOR-MY-YES.md for 0182 and the panel deploy. After his yes: count, apply, count, read back; then the live proof on Crispy Curves with a made-up test member.

## Open from build

(nothing yet)
