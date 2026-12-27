# Tasks (supabase, apps/dashboard, deploy/panel)

## 1. Database (supabase)

- [x] 1.1 `supabase/migrations/0198_praise_own_limit.sql`: the column, `_message_apart`, 16 swaps.
- [x] 1.2 `supabase/tests/0198_praise_own_limit.sql`: eight parts, made-up gyms. Written, NOT RUN.

## 2. Panel (apps/dashboard, deploy/panel)

- [x] 2.1 `apps/dashboard/src/crm/shop/messages.ts`: the mark is read; `capProblem` and `calmNudge` leave marked messages out; `standsApart`.
- [x] 2.2 `apps/dashboard/src/crm/shop/MessagesSection.tsx`, `apps/dashboard/src/crm/assistant/plan.ts`: no early refusal and no "without a phone pop-up" line for such a message; the labels "To one member" and "Challenge prize".
- [x] 2.3 `apps/dashboard/src/crm/demo/demoServer.ts`: the demo gym gives the same mark.
- [x] 2.4 `deploy/panel/helpArticles.js`, article `my-members-trainers`: the real page and button names. Nothing about the 10 yet (4.1).
- [x] 2.5 `deploy/panel/proxy.js` and `deploy/panel/proxy.test.mjs`: "Give" starts the pop-ups at once.
- [x] 2.6 `apps/dashboard/test/crm/messages.test.ts` (block R-1251), `apps/dashboard/test/crm/assistant/planExecute.test.ts`. Written, NOT RUN.

## 3. Proof in the cloud

- [x] 3.1 Fresh critic; the finds are answered in `review.md`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 3.2 Push to a land/ branch. Proof: the database job says "RESULT PASS" for 0198 and still for 0025, 0038, 0042, 0047, 0048, 0106 and 0140; the unit tests, the type check, `deploy/panel/proxy.test.mjs` and `deploy/panel/helpArticles.test.mjs` are green. When 0196 is on main, first do what "Order with the files of the Admin chat" in `design.md` says.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 3.3 Red before: the same database test in a run without the file 0198 of `supabase/migrations`. Proof: the run's FAIL line.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 3.4 Safe to run again: in the cloud database, run the file `supabase/migrations/0198_praise_own_limit.sql` a second time, then its test `supabase/tests/0198_praise_own_limit.sql`. Proof: "RESULT PASS".
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 3.5 A fresh agent writes `verify.md`, one row for each scenario.

## 4. Live (each step with his own yes)

- [x] (closed 27 Dec 2026, see "Live" in verify.md) 4.1 With the panel deploy that comes AFTER 0198 is live, not earlier: these words in `apps/dashboard/src/crm/logic/whatsNew.ts` and `deploy/panel/helpArticles.js`. Proof: `apps/dashboard/test/crm/whatsNew.test.ts` and `deploy/panel/helpArticles.test.mjs`:
  - `apps/dashboard/src/crm/logic/whatsNew.ts`: "Your first 2 personal messages a day to a member, like “Well done”, no longer use up your gym’s 10 messages a day, and they show on the member’s phone." and "Every challenge winner now gets a notification on their phone."
  - `deploy/panel/helpArticles.js`, article `my-members-trainers`, after step 4: "The first 2 a day to each member show as a notification. They do not count in your gym's 10 messages a day."
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 4.2 The panel deploy of `deploy/panel/worker.js` with 2.1 to 2.5 first, then the file 0198 in the SQL Editor (after 0196, if that one goes live too). Proof: a dated read of the five live functions; and in the test gym, on an India day when it has sent nothing yet: "Well done" to 3 members, then one message to everyone, each with a pop-up on the phone.

## Open from build

