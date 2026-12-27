# Verify: help-saves-every-message (F553, R-1225)

Fresh verifier, 24 Dec 2026, 05:20 IST, on commit 298ce97c1. Each named test was opened and read. Nothing of this plan is live yet.

Short names for the proof:

- **CI** = run 51460357725, job "panel", on commit b65e07d1b. No file of this plan changed after it. Each test named here has its "ok" line in that log.
- **fb** = deploy/panel/feedback.test.mjs, **help** = help.test.mjs, **once** = helpOnce.test.mjs, **paid** = helpCredits.test.mjs (same folder). They use a real SQLite with every migration, and a stand-in for the AI and the gym server.
- **hq** = deploy/hq/hq.test.mjs.
- **J31b** = apps/dashboard/e2e/gymdata.spec.mjs, in the browser, green.

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | A busy gym Wi-Fi | fb "a busy gym Wi-Fi": 21 installs on one address, 21 rows saved. The answer: help "many made-up install ids": the 60th install on one address still gets the AI, the next ones are saved and get the help pages | PASS |
| 2 | A busy day | fb "a busy day": at 800, an address sends 3, its 4th is stopped, a new address goes | PASS |
| 3 | The day is full | fb "the day is full": the 1,001st gets 429 with the full sentence (too many, try again tomorrow, the email address) | PASS |
| 4 | One address sends too many | fb "one address sends too many": the 101st gets the words, the database counts no change, the log has no text and no address, another address goes | PASS |
| 5 | Delete our gym | help "delete our gym on a full day": saved, 0 AI calls, 0 questions taken. fb: also with a full address. HQ lists it: hq "D1: ... delete requests in feedback" (same source and screen). The owner sees "Request sent.": J31b (the server is a stand-in there) | PASS |
| 6 | The sixth question of a stranger | help "the sixth question": 5 AI calls, the sixth is saved with the answer of the help pages | PASS |
| 7 | Many made-up install ids | help "many made-up install ids": 59 free answers are put in, the 60th gets the AI, then a new id, no id and a bad id get the help pages, 1 AI call in all | PASS |
| 8 | 300 AI answers in a day | help "300 AI answers in a day": the next stranger gets pages; a member whose gym pays gets the AI, and the free count stays 300 | PASS |
| 9 | A false gym key | help "a false gym key": BAD_KEY and an error 500, both count as a stranger; the sixth gets pages | PASS |
| 10 | The count cannot be read | help "the count of AI answers cannot be read": 201, one row, pages, 0 AI calls | PASS |
| 11 | Still works: the retry | once "the same once id twice" (one row, one AI call, first answer); help and fb: the same at 100 messages, with no new write | PASS |
| 12 | Still works: answers the gym pays | paid "a member question with credits" (one take, then the AI), "the admin help box" (owner and staff key), "the AI fails on a counted question" (given back). In "the admin help box" the gym has no credits, so a paid owner answer was not tried; the code is one line for both (help.js `creditsFor`, read) | PASS |
| 13 | Still works: team replies | help "replies: only the install that asked" and "every team reply in order"; hq "a reply is saved, marked done, and pops up once" | PASS |
| 14 | Still works: crash reports | fb "crash reports use up no message": 1,000 crash rows from the same address, the message goes; crash.test "crash rows never use up the feedback limits" | PASS |
| 15 | Still works: HQ lists | hq "Feedback shows the AI answer, the tap and Needs reply" (196, 209 to 213 in the log) and the delete requests | PASS |

15 PASS, 0 NOT PROVEN, 0 LIVE LATER.

## Finds

1. No fault found.
2. After the deploy, task 2.2 is still open (not a scenario): 6 short questions from one install with no key, the sixth gets help pages, then close the 6 rows in HQ.
3. Note: the count of the day is kept for 60 seconds in each Worker, so on a full day some messages more than 1,000 can be saved. This is the design (A7).

## Live

27 Dec 2026, about 01:07 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): The server code is live since 24 Dec 2026. Not tried live: the six test questions, because writes on the live panel are closed; the server tests run the real tables.
