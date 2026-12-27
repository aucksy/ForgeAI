# Tasks: a request that the desk already did by hand

Read proposal.md, design.md and specs/plan-requests/spec.md first. "D4" is a decision in design.md. Every user-read word is in its table "Words": copy it letter by letter.
Nothing heavy on the laptop: tests and builds run in GitHub Actions. Made-up people only. Three builders: part 1, part 2, part 3 with 4.

## 1. Database (supabase)

- [x] 1.1 Test first: supabase/tests/0182_request_done_by_hand.sql, in the style of supabase/tests/0044_plan_requests.sql (it always ends in "RESULT PASS (n checks)"). One check for each scenario of the first requirement, through `crm_push` with an owner key. Also: exactly 1 row in `member_push_notes`; the alert is handled; the JSON of `member_plan_requests` names the sold plan; two plans in one save (the later one wins); 1,000 plans in one save; an import row with an open request; a failing close: inside the test transaction `alter table public.gym_plan_requests rename column plan_name to plan_name_x`, then a sale: saved; a pause request stays open; `decided_by` for a staff sale and for a `soldBy` that is not an id; a suspended gym and a request of 90 days ago in the clean-up (put D3 in a function `_plan_requests_clean_up()` that the migration calls once, so the test can call it). Proof: red in CI before 1.2 (`gh workflow run ci.yml` on a lab/ branch). Done: main 6d5ab1c87, CI 51482600999 green, 24 Dec 2026.
- [x] 1.2 supabase/migrations/0182_request_done_by_hand.sql: D0 to D3; header with "NOT APPLIED LIVE until the owner says yes", the undo of the design, and the one count query to run before and after (a number only); revokes for each new function; `notify pgrst`. Proof: 1.1, 0044, 0054, 0098, 0147 tests and supabase/tests/security.sql pass in CI. Done: main 6d5ab1c87, CI 51482600999 green, 24 Dec 2026.

## 2. Panel logic and store (apps/dashboard)

- [x] 2.1 Test first: apps/dashboard/test/crm/requestDoneByHand.test.ts. Through LocalCrmData as in planRequests.test.ts line 152: ask, sell by hand, then `sellMembership(planRenewal(...).input)` = one plan and no due. That case is red on today's code. Cases for D0 (each line, a missing value, a plan sold 3 days before the request, one sold 10 minutes "before" it by a slow clock), `newerPlanFor`, `sellAnyway`, `forRequest` never saved, `extendMembership` stamp, `handPauseFor` (stamp, a renewal after it, a reminder after it, no stamp), `markPauseByHand` (days do not change, mark present, cancelled plan refused), `renewDoneNote` part paid, `renewAsFee` with an approved request (nothing collected: one receipt; cash taken: MORE_THAN_DUE), `soldSinceJoin` with a text date and with a bad one, `partsToRead` with `gone`, the note of D10. Proof: red, then green in CI. Done: main 6d5ab1c87, CI 51482600999 green, 24 Dec 2026.
- [x] 2.2 src/crm/logic/planRequests.ts: `answersRequest`, `newerPlanFor`, `handPauseFor`, the words, `forRequest` in `planRenewal`'s input. src/crm/logic/renewPay.ts, src/crm/pay/PaidOnline.tsx, src/crm/pay/paidOnlineJob.tsx: D7. src/crm/logic/joinPay.ts: `soldSinceJoin`. src/crm/logic/needsPoll.ts: D6. Proof: 2.1; test/crm/renewPay.test.ts, joinPay.test.ts and the needsPoll test. Done: main 6d5ab1c87, CI 51482600999 green, 24 Dec 2026.
- [x] 2.3 src/crm/types.ts (`extraDaysAt`, `extraDays`), src/crm/data/adapter.ts (`forRequest`, `sellAnyway`, `AlreadyRenewedError`, `markPauseByHand`), src/crm/data/local.ts, src/crm/data/cloud.ts, src/crm/data/outbox.ts, src/crm/store.tsx: D4, D5, D10. Proof: 2.1; a cloud case in the style of the existing "stale" test of cloud.ts: another desk's sale comes first, then the error. Done: main 6d5ab1c87, CI 51482600999 green, 24 Dec 2026.

## 3. Panel screens (apps/dashboard)

- [x] 3.1 src/crm/ui/PlanRequestsCard.tsx: the question state for one row, both kinds, D4 and D5 for Approve and Decline; the staff lines; focus goes to the first button of the question; `data-testid` "plan-request-ask", "plan-request-close", "plan-request-again". Proof: 3.4.
- [x] 3.2 src/crm/ui/NeedsYou.tsx: D6. src/crm/ui/JoinedOnlineCard.tsx and `MakeMemberFlow` in src/crm/ui/screens/Enquiries.tsx: D8. Proof: 3.4 and e2e/joinpay-uat.spec.mjs.
- [x] 3.3 src/crm/demo/demoServer.ts: D9. Proof: the demo server's test in apps/dashboard/test/crm.
- [x] 3.4 Browser test: apps/dashboard/e2e/request-done-by-hand.spec.mjs, phone 390x844 and computer 1280x900, light and dark: renew by hand on the member's page, back to Today, the request is gone (pretend server with 0182) and then the question (pretend server without it); Yes; No; Decline with its question; an old list that another desk answered; the pause; staff (3 states); the joined-online question at Approve and at Make member. Count the calls: no `crm_push` with a second plan after Yes. Pictures of each question. Proof: CI and the pictures. Done: main 6d5ab1c87, CI 51482600999 green, 24 Dec 2026.

## 4. Words and records

- [x] 4.1 src/crm/logic/whatsNew.ts ADMIN_NEWS and deploy/panel/helpArticles.js (article of line 24): the words of the design. Proof: test/crm/whatsNew.test.ts; deploy/panel/helpArticles.test.mjs.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 4.2 docs/system-map: the rows F-panel-508, F-panel-1112, F-panel-123 and F-server-423 say how it works now. Audit finding FN-B-alerts-panel-logic-2-b-02 closed with the commit in docs/system-map/FIX-QUEUE.md (row R-828's group). Proof: the diff.

## 5. Check and go live

- [x] 5.1 Fresh code review and fresh-eyes review of the pictures; land/ branch; CI green; the pictures read. Done: main 6d5ab1c87, CI 51482600999 green, 24 Dec 2026.
- [x] 5.3 Read whether typing a number on the member's page closes a waiting check-in number (supabase/migrations 0048, 0068; src/crm/ui/PhoneLinksCard.tsx) and write the answer in the design's table "Which other screens do the same job". Proof: the line in the table with file and line.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 5.2 One line in READY-FOR-MY-YES.md for 0182 and the panel deploy. After his yes, between 10:00 and 19:00 India time: count, apply, count, read back; then the live proof on Crispy Curves with a made-up test member.

## Open from build

- 3.4 is written (apps/dashboard/e2e/request-done-by-hand.spec.mjs) and never run yet (nor are the two cases of the code review: a day pass, and a refused "Yes"): its first run is a try-out round in CI, then read the pictures and tick it. Answer: its first run was CI 51401274490, all three journeys jobs green; pictures r1182-*.png (24 Dec 2026).
- 3.2, D8: the Make member question sits in RequestSheet (ui/forms/MemberSheet.tsx), which MakeMemberFlow and the Enquiries page both open, not in Enquiries.tsx; `beforeSave` of the one member form now gets the linked member and the sale. Answer: right, keep it so (Admin, 24 Dec 2026).
- 3.1: "No, sell one more plan", "No, add ... more days" and "No, decline it" also read everything again first (the plan says it only for the first tap), so a request that another desk answered while the question was open is never sold twice. Answer: right, keep it so (Admin, 24 Dec 2026).
- 3.3: the sample gym's renewal request is never later than 10 minutes before the page opened (it was always 6:50 am), so a sale by hand closes it at any hour. Answer: right, keep it so (Admin, 24 Dec 2026).
- "Two desks at the same second" is proven in test/crm/requestDoneByHand.test.ts, not in the browser test. Answer: right, keep it so (Admin, 24 Dec 2026).
- 4.1: proof 23 Dec 2026: whatsNew.test.ts 25 of 25, helpArticles.test.mjs and deploy/hq/english.test.mjs green on the laptop. The news waits in ADMIN_NEWS_PENDING as `pending-request-done-by-hand` (two lines, one for each change) and moves to ADMIN_NEWS at the panel deploy after 0182. The article holds at most 120 words, so its older sentences are shorter now. Answer: right, keep it so (Admin, 24 Dec 2026).
- 4.2 is open for one part. Done: the four rows of docs/system-map/features.json. The audit finding is now named in docs/changes/R-1182.json ("findings"): FIX-QUEUE.md is written by scripts/audit/fix_queue.py from the cards and says "never edit by hand", and that script closes a finding only when the card is done. The finding is in the queue's family D-10 (12 findings, the other 11 stay open), not in R-828's group. Left: run the script when R-1182 is done. Answer: right, keep it so (Admin, 24 Dec 2026).
- 5.3: the answer is in the design's table; no change to the build. Read from the code, not run. Answer: right, keep it so (Admin, 24 Dec 2026).
