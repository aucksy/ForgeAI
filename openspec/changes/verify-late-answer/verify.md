# Verify: verify-late-answer (R-1329)

Fresh verifier, 27 Dec 2026. I built none of this. I read each named test and found its result in the run. Not live: every page test uses a stand-in server.

- **Run** = 51992887153, 27 Dec 2026, commit 826e0a343. The code and test files of this plan are the same as in this folder (git diff: no difference; only the card R-1329.json is not in the run).
- **New page** = job 160754985701: 113 of 113 browser tests, 71 of 71 unit tests, 134 of 134 server and HQ tests. No failures and no retries.
- **Old page** = job 160754985966: the pages from before this change, the 33 new browser cases only. 30 red, 3 green.
- **server** = deploy/panel/phoneInbound.test.mjs. **HQ** = deploy/hq/hq.test.mjs. **unit** = apps/dashboard/test/crm/phoneInbound.test.ts.
- **panel** = apps/dashboard/e2e/whatsapp-verify-uat.spec.mjs. **join** = apps/dashboard/e2e/selfjoin-uat.spec.mjs. The number is the line of the test.
- "Both forms" = "Forgot your PIN?" and "Set up a new gym".

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | back after 16 minutes | server 256: the job runs at minute 16, the question at 16.5 gets a proof | PASS |
| 2 | back after 18 minutes | server 262: "verified", no proof, the box is empty; no job ran | PASS |
| 3 | a new PIN, back after 11 minutes | server 268: minute 9 gives a proof; minute 11 gives none, and the box is empty | PASS |
| 4 | the 10-minute job did not run | server 276: a start of another person at minute 18 empties the box. When that part fails, the start still answers 200 with a code | PASS |
| 5 | the clean-up stands still | HQ 973 proves the parts: a box of 61 minutes counts, 59 minutes and an empty box do not; the words are right. HQ "the Cron Trigger" proves the two nights, but for another part ("keep") | NOT PROVEN: no test runs two nights with an old box and reads the line for the codes |
| 6 | nobody comes back | server 247: at 17 minutes nothing goes, 1 ms later the number goes. phoneInboundTimer.test.mjs: the 10-minute timer runs this clean-up | PASS |
| 7 | still works: a lost answer | server "verified: the right code ...": the same answer up to the last moment of the 2 minutes, with the same end time; then none | PASS |
| 8 | still works: a stranger with the same number | server 202: the stranger's own verification waits and gets no proof; the first phone still gets its own | PASS |
| 9 | Forgot PIN, back late, message in time | panel 447: "Save new PIN" shows, "run out" never stood on the page, one question. Red on the old page. Picture r1329-pin-late-verified-phone | PASS |
| 10 | new gym, back late, message in time | panel 447, new gym: "Number verified" and "Create my gym". Red on the old page. Picture r1329-gym-late-verified-phone | PASS |
| 11 | a question on the way at the end of the code | panel 464, both forms: it leaves 2 seconds before the end, "waiting" comes after it, the next question brings the proof. Red on the old page | PASS |
| 12 | the good late answer is lost | panel 600 (page open) and 613 (after a return); join 533 (a server fault, then a lost answer, then the proof, about 5 seconds apart). All red on the old page | PASS |
| 13 | a new code after the old one ran out | panel 484, both forms: the first answer about the new code never comes, and "run out" is gone. Red on the old page (already at the missing late question). Pictures r1329-pin-new-code-computer, r1329-gym-new-code-computer | PASS |
| 14 | away for more than 2 minutes in the late time | The first part is proven: panel 630, join 516, both red on the old page. The server half of the LIMIT is proven too (server, row 7) | NOT PROVEN, the LIMIT only: no page test gets "verified" with no proof, so "the page says that the code has run out" was never seen |
| 15 | a tap on the button while the late question runs | panel 539, both forms: the next card with its button, the new code changes nothing. join 604: the green tick alone, no question about the new code. Red on the old page. Picture r1329-join-tick-alone-ok-phone | PASS |
| 16 | the same tap with no internet | panel 563, both forms: the card, its button and the reason stay; the old good answer opens the next card. join 604 "no internet". Red on the old page. Pictures r1329-pin-start-failed-computer, r1329-gym-start-failed-computer | PASS |
| 17 | a start that is not wanted any more | panel 505, both forms, phone: WhatsApp opens 0 times and the screen stays; the next wanted start opens it 1 time. Red on the old page | PASS |
| 18 | join page, a new code after "Time ran out" | join 562: the new code shows, the red line is hidden, before any answer about the new code. Red on the old page | PASS |
| 19 | back late, no message | panel 484, both forms: one question, "run out", none after a return or 10 seconds. Red on the old page. Pictures r1329-pin-ran-out-computer, r1329-gym-ran-out-computer | PASS |
| 20 | back late with no internet | panel 648: "run out" shows, and the good answer in minute 13 (also 16) opens the new PIN card. Red on the old page | NOT PROVEN, the "within 5 seconds" only: the test waits up to 20 seconds and does not measure it |
| 21 | a new code meanwhile | panel 708, Forgot PIN: the late good answer for the old code changes nothing. On the old page red at "a question after the end"; the rest guards what was right before | PASS |
| 22 | too late | panel 585: new gym 18 minutes, PIN 11 minutes after the end: "run out", 0 questions. Green on the old page too, as planned. join 633: the same at 18 minutes, red on the old page | PASS |
| 23 | a weak signal | unit "a question that hangs ...": open at 14.999 seconds, ended at 15, not "no internet". panel 697: the next question opens the next card, and "no internet" never stood there. Red on the old page | PASS |
| 24 | still works: no internet | unit: a failed fetch gives OFFLINE. panel 148: "Can’t reach the internet. We keep trying when it is back." shows, and goes when the internet is back | PASS |

PASS 21, NOT PROVEN 3 (rows 5, 14, 20; in each of them one part is missing).

## The longest time: 30 minutes

Server 335, green. The proof is given at minute 17, the last moment. The clean-up at minute 19 empties nothing; 1 ms later it empties the box. The test reads the 10 minutes of the job from wrangler.jsonc and the two times from the code: 17 + 2 + 10 = 29, not more than 30. This holds when the job runs on time. The unit test "one clock" holds the server, the panel and the join page to the same 17, 10 and 2 minutes.

## Not proven / not seen

1. Row 5: run two nights in HQ with a box of 61 minutes, then read the line in "Needs you".
2. Row 14: let the stand-in server answer "verified" with no proof, on the panel and on the join page. This is also what a person gets who sent the message early and comes back after the server's time, but before the page's time. Example: new PIN, message in minute 1, back in minute 12.
3. Row 20: measure the 5 seconds on the page's clock.
4. A late good answer for the old code, when the new code is on the card: seen on Forgot PIN only, not on "Set up a new gym" and not on the join page.
5. The server tests did not run on the old server in this run, so "red before" is not seen for rows 1 to 4 and 6.
6. Many old-page cases stop at the first missing late question. They prove that fault, not each later step.
7. No Safari and no real iPhone. The return from WhatsApp is played by page events in Chromium.
8. No test joins the real page to the real server code. The whole run on the landing commit and the live check are still to come.
9. The three join pictures with the green tick are the same picture, byte for byte. That is right: the screen must look the same.

## Words of the spec

No scenario is false. Two sentences say more than is true:

- "The server SHALL give the proof to the holder of the id until 17 minutes after the message arrived": only when no proof was given yet. After the first proof it is 2 minutes, as the LIMIT of row 14 says.
- proposal.md, "when our clean-up stands still, HQ tells us": only when an old number is in the store at the moment HQ looks, on two nights in a row. Each new start empties old numbers, so HQ can miss it (tasks.md, "Later").
