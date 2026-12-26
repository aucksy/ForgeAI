# Verify: ai-stop-is-told (R-1263)

Run: 51754159910 on commit 901da5850 (25 Dec 2026), all jobs green. Nothing of this change is in the newer commit 657ba952e. PASS = the named test ran green in that run, and I read what it asserts. Nothing was tried live: the live steps 3.0 to 3.2 of tasks.md are open.

Short names: **panel** = `deploy/panel/aiService.test.mjs` (14 tests), **hq** = `deploy/hq/aiAlarm.test.mjs` (25 tests), **words** = `apps/hq/test/logic.test.mjs`, **api** = `deploy/hq/hq.test.mjs`. In the tests the AI service, the mail and the phone are stand-ins; the database is a real SQLite made from our migrations.

| Scenario (exact title) | Proof: test file and exact test name | Verdict |
|---|---|---|
| the AI stops | hq, "two bad looks: one email with the time of the first failed question and what to do; then quiet"<br>hq, "5 failures in one minute are no stop; the same 5 over 10 minutes are; a sure cause needs 2 and no time"<br>hq, "the phone rings with the email" | PASS |
| one key stops and the other part still answers | hq, "one part stops and the other answers: the email names that part only; one failure of each is no stop"<br>panel, "Help and the Assistant count apart: a good answer of one does not end a stop of the other; the first and the last time are kept" | PASS |
| both parts use one key and it stops | hq, "both stop: one email names both, each with its own time; two causes are said apart"<br>panel, "one key for both: a refused key is a stop of both, a good answer of either ends it for both; other causes stay apart"<br>panel, "one key for both: a good answer of either also proves the credit and the model, for both; "busy" and "down" stay" | PASS |
| the other part stops too | hq, "told of one part, then the other stops: a second key is news; the same fault of the service is not, and HQ names both"<br>hq, "told of one part, then the other stops with another cause: a second email at once, and no third on the same day when it stops again" | PASS |
| the same fault of the service reaches the other part | hq, "told of one part, then the other stops: a second key is news; the same fault of the service is not, and HQ names both" (tried with "down") | PASS |
| the model was retired | panel, "each failure of the service is counted under its cause" (404 is "model")<br>hq, "each cause has its next step; an unknown word has no email; the alert is short" | PASS |
| no key is set | panel, "no key at all (switched off on purpose): nothing is counted" | PASS |
| a few failures | hq, "5 failures in one minute are no stop; ..." (1 key, 4 busy: no email)<br>hq, "a normal day: no row, or all at 0, or a few failures: nothing is written, no email" | PASS |
| one bad minute | hq, "5 failures in one minute are no stop; ..." (5 in 1 minute, 50 in 9 minutes: no email) | PASS |
| by night | hq, "by night "busy" and "down" are an email only, with words for the night; key, credit and model still ring" (tried at half past midnight and at 11:31 am; the edges 10 pm and 8 am are not tried here) | PASS |
| something between us and the service refuses | panel, "each failure of the service is counted under its cause" (a 403 of another type, and a 403 page, are "down") | PASS |
| one bad look only | hq, "one bad look: noted, no email; bad, good, bad is not 2 in a row; 2 runs close together are one look" | PASS |
| not a failure of the service | panel, "not a failure of the service: an answer that we cannot use, a request that it did not accept, a fault of our own"<br>panel, "an answer that we cannot use does not end a stop either"<br>panel, "no AI call (our own monthly limit is used up): nothing is counted"<br>panel, "a plan with too few exercises is neither a failure of the service nor a good answer" | PASS |
| the credit is used up | hq, "two bad looks: one email with the time ..." (the whole email, word by word)<br>panel, "each failure of the service is counted under its cause" (five forms of "no credit") | PASS |
| the cause becomes one that somebody must repair | hq, "told of "busy", then the credit ends: that email goes at once and one time only; the other way round waits" | PASS |
| it stays stopped | hq, "still stopped: a reminder after 24 hours, not before"<br>hq, "the reminder says when nobody has asked since the last email; not when a question failed after it" | PASS |
| it works again | hq, ""works again" needs 2 good looks that follow each other: a failed question or a new stop between them starts again"<br>hq, "told of one part, then the other stops: a second key is news; ..." (one email names both, "about 2 hours") | PASS |
| one part works again and the other does not | hq, "told of one part, then the other stops: a second key is news; ..." | PASS |
| nobody asks after the alarm | hq, ""works again" only after a good answer: not when the rows are gone or not readable, not while questions fail" | PASS |
| stopped again on the same day | hq, "stopped again on the same day for the same cause: the line in HQ, no second email" | PASS |
| the email does not go | hq, "KV refuses the write: no email. The send fails: the next look tries again, for each kind of email" | PASS |
| HQ shows it: the words, the number in the menu, no line without a stop | words, "the AI stopped: one red line on Needs you and in the menu number, a new one rings once; none while it works"<br>api, "needs: says that the AI stopped, from the alarm entry" | PASS |
| HQ shows it: the red line on the real page (bar on every page, and "Needs you") | hq-storage-line-uat, "R-1263 HQ: the AI service stopped" (green in run 51760180570 on 826916f77)<br>pictures hq-storage-ai-stop-needs and -system, phone and computer | PASS |
| a normal day | panel, "a normal day changes no row; the month rows stay as they were"<br>hq, "a normal day: no row, or all at 0, or a few failures: nothing is written, no email" | PASS |
| switched off | hq, "the switch: "off" looks at nothing and shows no line; anything else lets it run; no store or database: nothing" | PASS |
| a test by hand | hq, "an entry set by hand with test: true: the real words once with "TEST: ", then the entry is gone" | PASS |
| no words of a person | panel, "the question never waits for the count, and a count that fails changes nothing for the person" (no name, no number in a log line)<br>`deploy/panel/assist.test.mjs`, "Claude fails or answers nothing usable: 502, counted as failed, the key never in a log line"<br>hq, "each look writes one log line with the two counts, and nothing else" | PASS |
| still works: a question in Help | panel, "the question never waits for the count, ..."<br>`deploy/panel/help.test.mjs`, "answers a member question, saves message and answer, counts the tokens"<br>`deploy/panel/help.test.mjs`, "an AI error or a bad answer: thanks instead, counted as failed, key never logged" | PASS |
| still works: the AI Assistant | panel, "each of the three addresses of the Assistant (ask, rewrite, plan) counts a failed and a good answer"<br>`deploy/panel/assist.test.mjs`, "the owner asks: Claude gets masked words and the catalogue, the answer comes back with the number put back" and "R-488: a failed answer gives the ask back (still counted as failed for HQ); a good one keeps it"<br>`deploy/panel/assistCredits.test.mjs`, "the AI fails: the question is given back"<br>`deploy/panel/assistPlan.test.mjs`, "the owner asks for a plan: Claude must call write_plan, the plan comes back, one ask counted, no credits spent" | PASS |
| still works: the monthly limit | panel, "a normal day changes no row; the month rows stay as they were" (the month row is right beside a failure row)<br>`deploy/panel/assist.test.mjs`, "the money cap ($15, secret ASSIST_TRIAL_CAP_USD) stops only trial and unpaid gyms; a paying gym is never stopped (R-475)"<br>I also searched every reader of this table: none adds up all rows, so the times in the new rows never count as tokens | PASS |
| still works: the pop-ups of the same minute | hq, "the pop-ups of this minute go before the alarm, and leave room for it on all his devices" | PASS |
| still works: the WhatsApp alarm | `deploy/hq/whatsappAlarm.test.mjs`, all 33 tests, among them "bad, second time: one email with the last message in India time and what to do; then quiet" and "R-1238: a WhatsApp alarm rings the phone; by night "no message came" is an email only, a sure fault still rings" | PASS |
| still works: the other lines | words, "the AI stopped: ..." (a new lead is still counted beside it)<br>words, "the read log line stays as before beside the WhatsApp line; both are on top of every page" | PASS |

Count: 33 PASS, 0 FAIL, 0 NOT PROVEN.

The first reading was done by a fresh agent on run 51754159910. The builder then wrote tests for the missing rows and read their pictures (25 Dec 2026, 15:20). In run 51760180570 all browser parts are green; one other job is red on a faulty test of the mail server (TF-406), which has no part in this change.
