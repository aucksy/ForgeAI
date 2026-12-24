# Verify: payment-answer-is-told (R-1235)

Fresh verifier (did not build it), 24 Dec 2026, 05:11 to 05:16 India time, on commit 298ce97c1. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51460357725, commit b65e07d1b. Since then only a comment (invite.ts), one news line tag (whatsNew.ts) and notes changed. Red in it: job "panel" (R-1013, words of a comment in invite.ts) and job "check" (the phone tag of a news line, as hq-true-numbers/verify.md says). Neither is a test of this plan.
- **db** = supabase/tests/0192_payment_answer_told.sql, PASS, 12 checks. The number after it is the check.
- **bell rules** = supabase/tests 0075 (31 checks), 0076 (70), 0098 (58), 0156 (15), 0179 (41), all PASS with 0192 in place.
- **phone screen** = apps/dashboard/e2e/pay-mettleup-uat.spec.mjs, line 213, PASS in journeys 2 of 3. Its gym server is a pretend one. Pictures r1235-01 and r1235-02 looked at.
- **T79** = the two older tests in the same file, PASS.
- **assistant** = apps/dashboard/test/crm/assistant/planExecute.test.ts, 23 tests, PASS.
- **assistant screen** = apps/dashboard/e2e/assistant-uat.spec.mjs, PASS in journeys 3 of 3.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | Confirmed | db 5: the exact line with ₹1,499, Pro and the date, as news. Title: deploy/hq/panelPush.test.mjs "R-1235" and gymAlerts.test.ts "R-1235". Sent at once: 0075's list. phone screen and picture 01: under "For your info" | PASS |
| 2 | Could not be confirmed | Proven: db 2 (a job); phone screen: "Do now", "See why" opens the page with the reason, the number stays 1 after it was seen; db 4 (sent again); 0098 check 8d and 0179 check 9 (taken away). Missing: no test has a line older than 30 days. The limit was only read in the code (0098_alerts_done_and_read.sql, owner_alert_list) | NOT PROVEN |
| 3 | Corrected already | db 8: a later payment waits, and a later payment is confirmed. No refused line in both. In full: supabase/tests/0192_payment_answer_told.sql; green in run 51501110120 | PASS |
| 4 | The page is open | Proven: the owner comes back to the page (phone screen, "visibilitychange"). Missing: "See why" tapped while Pay MettleUp is open. The test taps it from Today only, where the page opens new | NOT PROVEN |
| 5 | Sent again | db 4: open is empty, History has "done"; alertInbox.test.ts line 345: the words in History | PASS |
| 6 | The desk and the trainer | Proven: a refused payment is for owners and the desk's bell is empty (db 2 and 3). bell rules: a line for owners goes to no desk or trainer bell and to no desk pop-up (0179 checks 2 and 3, 0076 check 4). Missing: db never looks at the desk after a confirmed payment, has no trainer, and makes no pop-up. The desk part of the phone screen uses the pretend server's own rule (support.mjs line 2009), so it does not prove the real one | NOT PROVEN |
| 7 | The alert cannot be made | db 7: the payment is "rejected" all the same, and the fault "_alert 23514" is written down. In full: supabase/tests/0192_payment_answer_told.sql; green in run 51501110120 | PASS |
| 8 | Still works: the answer of HQ is saved | supabase/tests/0060_pay_mettleup.sql, checks 6 to 8 (plan, date, status, reason), PASS, 47 checks, with the new trigger in place. In full: supabase/tests/0060_pay_mettleup.sql; green in run 51501110120 | PASS |
| 9 | Still works: other alerts | bell rules; panelPush.test.mjs "R-1235" (other pages keep the old title); gymAlerts, bellGroups, alertInbox, alertNeedsSameList tests | PASS |
| 10 | Still works: Pay MettleUp page | T79: steps, prices, QR code, bank, sending, waiting, confirmed, not confirmed; the desk is kept out. In full: apps/dashboard/e2e/pay-mettleup-uat.spec.mjs; green in run 51501110120 | PASS |
| 11 | A message for later | assistant screen, line 821: "Goes out 18 Oct 2026, 8:00 am to 1 in the app.", and not "Sent to"; assistant "R-1235 D" | PASS |
| 12 | Members without the app | Proven: the words for 1 member (assistant "R-1235 D"). Missing: the words for 2 or more members, and the WhatsApp button on the card of a message for later. The button is tested only after "send now" (assistant screen, line 374) | NOT PROVEN |
| 13 | Still works: message sent now | assistant screen, line 373: "Sent to 1 in the app. 1 member without the app is ready on WhatsApp."; assistant "R-1235 D", last part. In full: apps/dashboard/e2e/assistant-uat.spec.mjs, apps/dashboard/test/crm/assistant/planExecute.test.ts; green in run 51501110120 | PASS |
| 14 | The internet drops while it saves | Proven: the next try saves and asks for no credit (assistant "the credits could not be given back"). Missing: no test reads the card's words "Your next try here will not use another credit." (useConversation.ts lines 168 and 263), or that the card keeps its task number (line 169) | NOT PROVEN |
| 15 | The answer of the payment was lost | assistant "the spend got no answer but the server took the credit": saved one time, not "already"; another task that was really done still says so. The server's code ALREADY_SPENT is real (supabase/tests/0071_ai_assistant.sql). In full: apps/dashboard/test/crm/assistant/planExecute.test.ts; green in run 51501110120 | PASS |
| 16 | Still works: AI task saved once | assistant "the same task twice (a double tap) is done once"; assistant screen: one spend, 84 to 83 credits. In full: apps/dashboard/test/crm/assistant/planExecute.test.ts, apps/dashboard/e2e/assistant-uat.spec.mjs; green in run 51501110120 | PASS |

## Live later

| Look | What it proves |
|---|---|
| Task 2.1, after 0192: read back the trigger, the two alert kinds, and the count of refused payments with no later payment | The live server makes the lines |
| After 0192 and both deploys, in a test gym: HQ refuses one payment and confirms one, with the admin app closed on a phone with alerts on | The real pop-up comes to the owner with the title "Your MettleUp plan payment" (row 1), and the desk's phone gets none (row 6) |

## Finds

No fault in the money, the plan or the answer of HQ was found. The code for each missing part was read, and it looks right; it has no test.

1. Medium. Row 6: supabase/tests/0192_payment_answer_told.sql line 52 looks at the desk only after a refusal. Add after check 5: the desk's and a trainer's bell are empty, and hq_panel_push_instant sends to the owner's browser only.
2. Medium. Row 4: pay-mettleup-uat.spec.mjs, about line 256. Add: the page is open, the answer changes, the bell's "See why" is tapped, the new answer shows. review.md row 3 says that the browser test does this; it does not.
3. Medium. Row 14: the card's promise about the credit has no test. A browser test with a failed save and a failed give-back is needed.
4. Low. Row 12: test the words for 2 members, and the button after a message for later. review.md, last line, says that each of the three lines has a test; the third (execute.ts line 250) has none.
5. Low. Row 2: add one line of 31 days ago to the database test; it must not be in the bell.
6. Low, for the product. Row 12: the card tells the owner to send the WhatsApp message himself "that day", but the card lives only in the open page (assistant/conversation.ts, "kept in memory"). After a reload the button is gone.
7. Low. tasks.md: 1.2 and 1.6 are not ticked, though their tests are green in this run and the two pictures are there; the number 1.11 is used two times.

## Counts

16 scenarios: 11 PASS, 5 NOT PROVEN, 0 LIVE LATER (two live looks are listed above).

## Second look (24 Dec 2026, 07:56 IST, a fresh verifier: docs/qa/second-look-2026-12-24.md); these rows replace the "NOT PROVEN" of the same number

| Row | Scenario | Proof | Result |
|---|---|---|---|
| 2 | could not be confirmed | 0192_payment_answer_told.sql checks 3day29 and 3day31, RESULT PASS (16 checks); the other parts: row 2 above. In full: supabase/tests/0192_payment_answer_told.sql; green in run 51501110120 | PASS |
| 4 | the page is open | pay-mettleup-uat.spec.mjs "R-1235 pictures: the answer to a payment is in the bell, and "See why" shows the reason", green; the bell is tapped while the page is open | PASS |
| 6 | the desk and the trainer | 0192 checks 3desk, 5desk and 5audience, and 0179 checks 2 and 3 (0179_*.sql), both files green; no single test runs a trainer and a payment together. In full: the two .sql files; green in run 51501110120 | PASS |
| 12 | members without the app | planExecute.test.ts (2 members, 1 member, none) and assistant-uat.spec.mjs "AI Assistant R-1235: a message for later keeps the WhatsApp button", green | PASS |
| 14 | the internet drops while it saves | assistant-uat.spec.mjs, the same test: it reads the words, counts the credits and checks the task number, green | PASS |

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- Database 0192, 12:04 IST: 0 payments to MettleUp before it, so no owner to tell by hand; the two texts match, the trigger is on.
- gym panel version faa8c9e3 (24 Dec 2026, 11:49 IST), the live files are the same as the tested build of 3358059ff; the news line is in it.
- HQ version 569e347d (24 Dec 2026, 11:59 IST), from 3358059ff

## Full test names (24 Dec 2026, Websites chat)

- "In full" in a row writes out the short name of the list at the top; the judgement of the fresh verifier is not changed. Run 51501110120 is the full green run of 3358059ff, the build that is live. In its log I found each of these test files, or for deploy/hq and scripts the titles of their tests.
