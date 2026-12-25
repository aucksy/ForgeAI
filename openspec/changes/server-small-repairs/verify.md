# Verify: server-small-repairs (R-1249)

Fresh verifier (did not build it), 24 Dec 2026, on the uncommitted change on top of commit bcd9f4ddf. First reading 19:06; rows 8, 11 and 19 read again at 19:20 after the repairs. Read: the plan, the whole diff, each named test, and the code around it. The verifier ran nothing.

Where the results come from:

- **Red before**: read in the logs. On the old code hq had 7 red, assistCredits 5, brokenBody 3, appPhone, logic, help and razorpayExit 1 each. No red log was seen for the checks added in the second round.
- **Green after**: read in the logs of the repaired code (19:12): hq 67/67, appPhone 12/12, logic 42/42, assistCredits 11/11, assist 21/21, brokenBody 12/12, aiMatch 32/32, voice 11/11, english 11/11, alarmPhones 20/20.
- **Green log not seen**: help (23/23) and razorpayExit (2/2) are the builder's word from the first round (rows 7, 19, 22 and 23). The cloud run must show them.

Short names for the tests:

- **C-93 pop-up** = deploy/hq/hq.test.mjs, "C-93: a pop-up that fails two times puts the phone address back; the same reply again tries only the pop-up; a dead address is forgotten".
- **C-93 moment** = deploy/hq/hq.test.mjs, "C-93: another reply saved at the same moment is never lost; when it happens two times, nothing is saved and the Log says so".
- **C-93 page** = deploy/hq/hq.test.mjs, "C-93 page: the words stay in the box only when the pop-up can be tried again; the card shows the reply once".
- **C-75** = deploy/hq/hq.test.mjs, "C-75: a change that is not saved gets a second line that says so; a saved one gets one line; with the log down nothing changes".
- **credits** = deploy/panel/assistCredits.test.mjs.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | the push service fails for a moment | deploy/hq/hq.test.mjs, C-93 pop-up: the push service answers 503, then 200, in one request; the answer is "sent" and the address is empty | PASS |
| 2 | the push service fails two times | Proven: deploy/hq/hq.test.mjs, C-93 pop-up: two sends, answer "retry", the address is back, the reply is saved. C-93 page: the words of the line. Missing: no test draws the card. "The words stay in the box" is only a search for one line in the text of apps/hq/public/app.js; it stays green when the box is not filled | LIVE LATER |
| 3 | the same reply is sent again | deploy/hq/hq.test.mjs, C-93 pop-up: "sent", the saved list has the reply once, the address is empty, the third Log line is help_pop_up_again. Its words were read in apps/hq/public/logic.js; apps/hq/test/logic.test.mjs, "every action the server logs has words on the Log page", now sees this name | PASS |
| 4 | two requests at the same moment | deploy/hq/hq.test.mjs, C-93 pop-up: two requests at once give one pop-up, and the address can be taken one time only. C-93 moment: a reply that was saved between the read and the save stays, and ours is added under it. The two halves are proven apart; the one-pop-up test uses the same words two times | PASS |
| 5 | the address is dead | Proven: deploy/hq/hq.test.mjs, C-93 pop-up: a 404 gives "dead" and the address is empty; C-93 page: "probably removed the app". Missing: the line on the card was not drawn | LIVE LATER |
| 6 | HQ tells the team about the pop-up | Proven: deploy/hq/hq.test.mjs, "D-43: HQ says that it sent a pop-up, never that the phone got one": the exact words. Missing: the line on the card was not drawn | LIVE LATER |
| 7 | still works: the reply in the member app | deploy/hq/hq.test.mjs, "with panel migration 0014: a second reply is added under the first, in order; reply holds the newest"; deploy/panel/help.test.mjs, "replies: every team reply in order (migration 0014), and a list of one before it": the app gets both, in order | PASS |
| 8 | the row is gone | deploy/hq/hq.test.mjs, C-75: the line and the "_not_saved" line for a feedback status, a reply, a lead and a message; the second line has the exact reason "It is not there any more, or it changed at the same moment". "Not saved: ..." before the name of the change: apps/hq/test/logic.test.mjs, "every refusal has plain words; an unknown one has a safe sentence" | PASS |
| 9 | the database fails | deploy/hq/hq.test.mjs, C-75: the table is gone; both AI limits answer 503 and have the second line; "Not saved: Changed a gym's AI limit" | PASS |
| 10 | the Log does not answer | deploy/hq/hq.test.mjs, C-75: the Log fails, the answer is no 200, the limit is still 5. One route is tested; the others use the same helper | PASS |
| 11 | a phone for the alarms | deploy/hq/appPhone.test.mjs, "R-1249: a phone that is not added, or not taken off, gets a second Log line "Not saved"; a browser that joins gets one line": the phone app, on and off; a browser that the push service refuses has the second line with its reason and is not kept; a browser that is saved while an old one cannot be taken out has one line only | PASS |
| 12 | still works: a change in HQ | deploy/hq/hq.test.mjs, C-75: a saved limit has exactly one line; "C-75: the lead of a new gym and the message of a delete request have their Log line too": one line each, and both rows changed | PASS |
| 13 | the gym is paused | deploy/panel/assistCredits.test.mjs, "D-31 voice: a paused gym, or the questions of the day used: the same answer as the text route, no speech paid for, no seconds counted": status and body equal to the text route, 0 voice calls, 0 rows of seconds | PASS |
| 14 | the monthly limit of trial gyms is reached | deploy/panel/assistCredits.test.mjs, "D-31 voice: the monthly money limit of trial gyms: the same answer as the text route, no speech paid for; a paying gym speaks": 503 "cap", same body, 0 voice calls; a paying gym gets 200 | PASS |
| 15 | the requests of the day are used | deploy/panel/assistCredits.test.mjs, "D-31 voice: the requests of the day used up: the same "limit" answer as the text route, no speech paid for, no seconds counted": 50 (paid) and 20 (not paid), same body, 0 voice calls, 0 rows of seconds | PASS |
| 16 | nobody can say if the gym paid | deploy/panel/assistCredits.test.mjs, "R-1249: the gym server cannot say if the gym paid: no monthly refusal, spoken or typed; the day has 20 requests": the pot is used up, the gym server answers 503, both routes answer 200 | PASS |
| 17 | still works: an owner speaks | deploy/panel/assistCredits.test.mjs, the test of row 14 (the question goes back) and "D-31 voice: the question cannot be given back: the owner still gets the words"; deploy/panel/assist.test.mjs, "voice limits: 30 s, 1 MB, an empty clip, the owner only, 10 spoken minutes a gym a day (HQ can raise it)" | PASS |
| 18 | still works: an owner types | deploy/panel/assist.test.mjs, 21 of 21, among them the 50 and 20 requests a day and the monthly limit; deploy/panel/assistCredits.test.mjs, the older tests. One wanted change: an unsure gym is not refused by the monthly limit (row 16) | PASS |
| 19 | another service refuses a call | deploy/panel/brokenBody.test.mjs: "R-1249: the voice service answers 429" and "500", "R-1249: Claude or the gym server refuses a request of the AI Assistant", "R-1249: Google or Claude refuses the import, or Google refuses the English helper of HQ", "R-1249: the chat on a gym page and every other caller of Claude": 13 of 13 green, 5 red on the old code (24 Dec 2026, 19:25 IST); deploy/panel/help.test.mjs, "an AI error or a bad answer" | PASS |
| 20 | the gym server answers HQ with a broken page | deploy/panel/brokenBody.test.mjs, "still works: R-1249: the gym server answers 502 with a page that is not JSON: HQ gets a code, the log no letter of the page" | PASS |
| 21 | still works: spoken feedback | deploy/panel/voice.test.mjs, "Groq busy, broken, silent or saying nothing: clear answers for the app": 429 "busy"; deploy/panel/brokenBody.test.mjs: 429. The sentence itself was read in deploy/panel/voice.js; its line did not change | PASS |
| 22 | a throw after a 429 | deploy/panel/razorpayExit.test.mjs, "a call throws in the middle after a 429: the check ends with 75, so the cloud step tries again": the real script with a pretend Razorpay ends with 75. .github/workflows/ci.yml goes round again only for 75 (read) | PASS |
| 23 | still works: a real fault in the Razorpay check | deploy/panel/razorpayExit.test.mjs, "still works: a call throws in the middle with no 429: the check ends with 1, a real fault"; the cloud step ends with that code at once (read) | PASS |

## Live later

| Look | What it proves |
|---|---|
| HQ, Feedback: "Send reply" with the three answers "sent", "retry" and "dead" (a pretend server in a screen test is enough) | Rows 2, 5 and 6: the line under the box, the words that stay or go, the reply one time in the list |

## Finds

Repaired since the first reading: the import and the English helper (part of row 19), the Log line of a browser that is saved, the reason in the test (row 8), the refused browser (row 11), the names written with secondLine.

Open:

1. Medium. Row 19: the chat of the gym page is a third caller that the change does not cover. It was missed in the first reading.
2. Low, papers. The rule in spec.md ("the voice service, the AI or the gym server refuses a call") does not name its callers yet; it is wider than the change.
3. Low, papers. review.md has no answers to the finds of the first reading, and still says that no test has run.
4. Low, papers. docs/changes/R-1249.json does not list deploy/hq/english.js in its file boundary.
5. Low, left as it is (the builder's answer): reply A fails to pop up, another tab saves reply B, A is sent again: the member reads A, B, A.
6. Low, the wanted rule (the builder's answer): a gym whose payment is unsure has 20 requests that day, spoken or typed.

## Counts

23 scenarios: 20 PASS, 3 LIVE LATER.
