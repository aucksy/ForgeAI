# Verify: server-small-repairs (R-1249)

Fresh verifier (did not build it), 25 Dec 2026, 19:45 to 20:15 IST. Commit c29d09e51, GitHub run 51793409350 (second try, green). The big totals of this run: panel unit tests 4285 of 4285, server tests 775 of 775, HQ tests 535 of 535, browser tests green in all three journeys jobs, database checks "RESULT PASS".

"Page test" = a small throw-away test of tonight on the laptop, in %TEMP%/verify2200. It draws the REAL page code of c29d09e51 on a pretend page with a pretend server. It is not a browser: it proves words, buttons and counts, not the look.

All tests named below are green in the job "panel" of this run. The words of the old rows were checked against the tests of c29d09e51.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | the push service fails for a moment | PASS | hq.test "C-93: a pop-up that fails two times ...": 503 then 200 in one request gives "sent", address empty |
| 2 | the push service fails two times | PASS | hq.test "C-93: a pop-up that fails two times ...": two sends, "retry", address back, reply saved. Page test hq-page.mjs (the real app.js of HQ): "Your reply is saved, but the pop-up did not go out. Press “Send reply” to try the pop-up again."; the words are still in the box |
| 3 | the same reply is sent again | PASS | hq.test, same test: "sent", reply once, address empty, Log action help_pop_up_again. Page test hq-page.mjs (the real app.js of HQ): the box is empty, one reply on the card. small.mjs: the Log words of that action are "Only the pop-up was tried again" |
| 4 | two requests at the same moment | PASS | "C-93: a pop-up ...": two at once give one pop-up; "C-93: another reply saved at the same moment is never lost ...": both replies kept |
| 5 | the address is dead | PASS | hq.test, same test: 404 gives "dead", address empty. Page test hq-page.mjs (the real app.js of HQ): "Your reply is saved. No pop-up went out: they probably removed the app from that phone." |
| 6 | HQ tells the team about the pop-up | PASS | hq.test "D-43: ...". Page test hq-page.mjs (the real app.js of HQ): the card says "Sent. We sent a pop-up to their phone." |
| 7 | still works: the reply in the member app | PASS | hq.test "with panel migration 0014: a second reply is added under the first ..."; help.test "replies: every team reply in order ...": the app gets both, in order |
| 8 | the row is gone | PASS | hq.test "C-75: a change that is not saved ...": both lines and the reason in words; logic.test: "Not saved: " stands before the name of the change |
| 9 | the database fails | PASS | hq.test "C-75: a change that is not saved ...": 503 and the second line, for both AI limits. Page test hq-page.mjs (the real app.js of HQ): "Save the limit" with a 503 shows "Something went wrong. Try again, or tell Claude.", and never "Saved" |
| 10 | the Log does not answer | PASS | "C-75": Log down, no 200, the limit is still 5 |
| 11 | a phone for the alarms | PASS | appPhone.test "R-1249: a phone that is not added, or not taken off ...": on, off and a refused browser |
| 12 | still works: a change in HQ | PASS | "C-75": one line for a saved limit; "C-75: the lead of a new gym ...": one line each |
| 13 | the gym is paused | PASS | assistCredits.test "D-31 voice: a paused gym ...": same status and body as typed, 0 voice calls, 0 seconds |
| 14 | the monthly limit of trial gyms is reached | PASS | "D-31 voice: the monthly money limit ...": "cap", same body as typed, 0 voice calls |
| 15 | the requests of the day are used | PASS | "D-31 voice: the requests of the day used up ...": 50 and 20, same body, 0 voice calls, 0 seconds |
| 16 | nobody can say if the gym paid | PASS | "R-1249: the gym server cannot say if the gym paid ...": spoken 200, typed 200 |
| 17 | still works: an owner speaks | PASS | "D-31 voice: the monthly money limit ..." (a paying gym: 200, the question goes back) and "... cannot be given back: the owner still gets the words" |
| 18 | still works: an owner types | PASS | assist.test and the older tests of assistCredits.test, all green, with the same words as before |
| 19 | another service refuses a call | PASS | brokenBody.test, five tests R-1249 (voice 429 and 500, assistant, import and English helper, gym page chat); a scan holds each file that calls Claude |
| 20 | the gym server answers HQ with a broken page | PASS | brokenBody.test "still works: R-1249: the gym server answers 502 ...": code UNKNOWN, no letter of the page |
| 21 | still works: spoken feedback | PASS | voice.test "Groq busy, broken, silent ...": 429 "busy". A copy of that test (voicecopy.test.mjs) prints the sentence of the server: "Too many people are speaking right now. Wait a minute and try again." The app shows the sentence of the server for a 429 (feedbackVoice.ts line 65, read only) |
| 22 | a throw after a 429 | PASS | razorpayExit.test "a call throws in the middle after a 429: the check ends with 75 ..." (ok 625) |
| 23 | still works: a real fault in the Razorpay check | PASS | razorpayExit.test "still works: a call throws in the middle with no 429: the check ends with 1 ..." (ok 626) |

The finds of review.md: all are answered in the code of c29d09e51, except one that the review itself leaves open: the same reply again, after another reply was saved in between, is saved two times (needs two open tabs and a failed pop-up; nothing is lost).

Counts: 23 PASS, 0 NOT PROVEN, 0 FAIL, 0 LIVE LATER.
