# Review of fewer-calls-from-a-desk (R-1264)

Fresh critic, 25 Dec 2026. Code read at 3b841ea36 (paths under apps/dashboard/src/crm unless named). Nothing live was read, and no build was run. The new code of design D1 was taken out of the plan and run in a small local test with a fake network: all cases passed. Its types and the real gym-server client are NOT tested (tasks 1.2 (o) and CI do that).

**Verdict:** the idea is right and safe for money. The first text of the plan had one fault that could put a desk on "offline" while our own address works (find 1), and three that would stop or fail the build or the limit day (finds 3, 4, 5). All are repaired in the plan. Ready to build after tasks 0.2b, 0.4 and 0.5.

## Finds, by harm

| No | Harm | Find and proof | Old text of the plan | Now in the plan |
| --- | --- | --- | --- | --- |
| 1 | **Serious (only if built so).** Desk stands on "offline" on a half-blocked network | Every panel call gives up after 15 s (shop/api.ts, `TIMEOUT_MS`, in `call`). The plan stopped its 4-second clock at the first sign of an answer. If the rest never comes, the 15 s run out, our address is never asked, `isNetworkFailure` sees "timed out" (data/savedCopy.ts:97), and data/cloud.ts:1022 sets "offline". Again at each look, because nothing is remembered | D1 step 2: "the timer is cleared when the answer's headers are there" | The whole answer is read inside 8 s (`DIRECT_WHOLE_MS`); then our address. Test 1.2 (h), scenario "a half-blocked network" |
| 2 | **High.** A payment waits behind a test of a blocked way, 6 times an hour | Records and saves stand in one queue (data/cloud.ts:600-605). `crm_pull` was the most frequent look, so it did most of the tests | D1: "one look in 10 minutes comes up to 4 seconds later"; "What the desk loses: nothing" | `crm_pull` goes direct only when another look has proven the way; one look at a time tries again; after 10 minutes, then once an hour |
| 3 | **High.** A panel opened on a limit day is EMPTY when there was a deploy since it was last opened | public/sw.js:102-115: `file()` gives back what the network says. A script that is gone comes as the normal page with status 200 (R-1202), /assets/ is not stopped by the limit, and the kept right script is not used | D3b changed only `page()`; owner summary: "opens it as usual" | D3c: `file()` gives the kept /assets/ file when the answer is a page or not ok. Test 1.4, a scenario |
| 4 | **High for the build.** The builder stops at once | Task 0.3 says "a look that is not in section 2: stop". Ten are not there: shop/ShopScreen.tsx:428, shop/MessagesSection.tsx:171, shop/OffersSection.tsx:106, shop/AppMembers.tsx:47, auth/NewPinWaiting.tsx:100 (every 5 s = 720 an hour), ui/QuestionParts.tsx:93, move/MoveBanner.tsx:88, pay/CollectOnline.tsx:120, pay/paidOnlineJob.tsx, ui/screens/Feedback.tsx:193 | One table, Today only | A second table with a decision for each, and the list of timers that ask no server. `staff_new_pin_state`, `owner_products`, `owner_messages` are new in `LOOKS` (all three only read: 0193:477, 0002:219, 0025:737) |
| 5 | **High for the build.** Tests go red that the plan did not name | deploy/panel/hosts.test.mjs:218 holds the old `run_worker_first` word for word. e2e/webpage-uat.spec.mjs:187, 204 and e2e/pagechat-uat.spec.mjs:97, 257 switch a feature and only bring the page to the front; with "ask once an hour" nothing is asked | Not in the plan | Tasks 1.5 and 1.7 with the exact change |
| 6 | Medium. Both memories can point at the wrong way | Our address fails one time on a blocked network: `directUntil` sends everything to the blocked address for 10 minutes (today's fault too, serverAddress.ts:52-60) | D1 step 3: "do not use the direct one a second time: throw the error of step 2" | While the direct way is known not to work, `directUntil` is not set and not used; a good answer of ours clears it. Tests 1.2 (l), (m) |
| 7 | Medium. Wrong picture given to the owner | "On a limit day the first save fails" is not true for payments, check-ins and member changes: `pushOnce` sends the same push id again after 1.5 s, and that goes direct (data/cloud.ts:1205-1224). It is true for answers to members, orders, offers, and for the opening | Mentor view; owner summary row 3 | Corrected; also said: AI Assistant and online payments do not work that day |
| 8 | Medium. The table of gyms counts only one of two limits | The looks at the gym server stay the same in number. Its free plan has its own limits: outgoing data, 1 GB of log lines a month (above it: a mail and a "grace period", no bill on the free plan; log reading is 100 times the log size, not enforced yet) | "Gyms that fit into the free plan: 4, 14, 50" | The row says "of Cloudflare". New D6; task 0.5 (c) reads the usage page |
| 9 | Medium. The sum is not proven by the measurement | 3,154 requests in 72 minutes with 2 real gyms = 2,630 an hour = 63,000 if every hour were so. The model gives about 46,400 for 2 full gyms, for a whole day. Which part is panels: NOT KNOWN | "about 9 desks fill the day" stood alone | The number stands in the mentor view. Task 0.5 (b) counts by path, with a stop rule: panel looks under a third of the day = do not build |
| 10 | Medium. Looks may double | A call to another address needs the browser's permission first. If the gym server gives no time for it, each look is two calls | 0.4 read the headers, not the time | 0.4: `access-control-max-age` 600 or more, for both panel addresses; else stop |
| 11 | Low. A page of a filter was taken as an answer | "An answer with any status: give it back" | as quoted | Not JSON = our address is asked. Test 1.2 (i) |
| 12 | Low. A refused save could go out after the screen gave up | The screen gives up after 15 s, the way behind it does not stop | D3a had no limit | Only within 5 s of the start. Test 1.3 (e) |
| 13 | Low. The browser test could reach the live site or not start | `--host-resolver-rules` needs a certificate for our name; the offline helper goes round the test's rules | Task 5.3 | The test answers every address itself, with the offline helper switched off |

## The nine questions

1. **Older data or a wrong order:** no. Both ways end at one database. Records and their saves stand in one queue. NewPinAsks (`turn`), ShopProvider, ShopScreen and MessagesSection (`gate`) and NeedsYou (`step`) drop an answer whose look started before a save. App members and Offers have no such guard today; not made worse.
2. **Blocked or slow network:** finds 1, 2, 6. After the repair: the looks at the opening lose up to 4 s (8 s when half an answer comes), then one look after 10 minutes, then one an hour. A save waits at most one time, when the block begins.
3. **A payment two times or lost:** no. `crm_push` locks the gym's row, looks for the push id and gives the old version back (0024_workout_plans.sql:63-67, 160-163). The three tries, the kept push and the waiting list all use the same id. Saves without an id go again only after a 429 without our mark, which Cloudflare gives before our code runs (Cloudflare's page on static files names 429 for these paths; the status of error 1027 on our own site is NOT PROVEN). If another status comes, nothing is sent again there, so the fault is a failed save and never a double one.
4. **What our server adds:** the signed caller address (only sign-in and the first whole load read it; both stay), headers that matter only for an opened page, the push to phones after 4 saves (stay; on a limit day the message leaves with HQ's timer). Paused gyms, roles, ended sign-ins and the support window are decided in the database. The gym server already got the caller's address on each call, so nothing new goes to it; the privacy notice stays true.
5. **CORS and the page's security rule:** the rule names the gym server's address for all our hosts (public/_headers:6). The demo gym is stopped before the network (shop/api.ts `call`, crm/demo/lockdown.ts). CORS itself is NOT PROVEN: task 0.4.
6. **What moves to Supabase:** find 8 and 10.
7. **Old tab, offline helper, way back:** an old tab keeps the old code and works. An open new tab keeps the direct way after an undo until it is loaded new; its second way still works. Find 3.
8. **Tests by address:** find 5. The other tests catch `**/rest/v1/rpc/...` on any address. webPush.test.ts:590 and :607 stay green (the test alert is not changed).
9. **Clear enough, and a smaller step:** find 4; D1 now holds the code to copy. Smaller step looked at: only the 15-second and 30-second looks give 7 gyms in place of 14, and the danger is the same, because it is in one function and not in the list. Not taken.

## What I changed

- design.md: section 1 (3 rows, the measurement), section 2 (second table), D1 (new, with code), D2b (one line), D3 (payment step by step, new part c), D4 (test, join address), D6 (new), impact map (3 rows), risks, section 6 (new).
- tasks.md: 0.2, 0.3, 0.4, 0.5, 1.1 to 1.7, 2.1, 2.2, 3.3, 5.3, 6.1, 6.3 (c), 6.4.
- spec.md: 12 new scenarios (no older data, half-blocked, save on a blocked network, stays blocked, short fault, page of a filter, lost answer of a payment, answer to a member, no way works, updated since, parts that need our server, old tab), 4 corrected.
- proposal.md: mentor view, owner summary rows 3 and the gyms row, "Who sees what", lock R-55, Gate "Critic review". "Owner yes" is still PENDING.

## Still open, not for the builder

- 0.4 and 0.5 (main chat). Without them nobody may write code.
- My own new text (D1 code) had no second reader. The code review of task 6.1 must read it as new code.
- If the timer of HQ runs over the daily limit, and which status our site gives at the limit: NOT PROVEN; both are written so in the plan.

## Code review, 25 Dec 2026 (a fresh reader of e43345ae1)

| No | Find | Answer |
| --- | --- | --- |
| 1 | P1. The direct way failed two times and rests for an hour; then the free requests of the day end: the desk is stuck for up to 60 minutes | A 429 without our mark opens the direct way at once and for the next requests. Tests 1.3 (f), (f2), and "the limit comes while the direct way rests" |
| 2 | P2. A network lets small answers through and holds the records: a save waits again every 10 minutes | After one failure the records use our address for an hour (`recordsUntil`). Test 1.2 (j3) |
| 3 | P2. An unknown payment state stopped the look for paid renewals | It goes on while join payments are live (`asksRenewsAgain`). Test in renewLooks.test.ts |
| 4 | The receipts job asked every 5 minutes in every gym | Again and again only with a payment company, also a disconnected one (`hasPayCompany`); the first look stays |
| 5 | "Joined online" asked every 2 minutes in every gym with a join waiting | Only while join payments are live or a payment is open; else until one answer came. Its 2 minutes stay |
| 6 | A failed /dl/ page would show the kept panel | `/dl/` is in `SKIP` of sw.js. Test in swKeeps.test.ts |
| 7 | The plan did not say how long a switched-off feature stays | Up to 75 minutes on an open panel; a reload shows it at once. Spec and design say it |
| 8 | The count test held seconds typed by hand | It reads timers, seconds and questions from the code (test/crm/timersOf.ts), and found three questions that no table had |
