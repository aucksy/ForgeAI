# Verify: panel-hears-the-ring (R-1256)

Fresh verifier (did not build it), 25 Dec 2026, 19:45 to 20:15 IST. Commit c29d09e51, GitHub run 51793409350 (second try, green). The big totals of this run: panel unit tests 4285 of 4285, server tests 775 of 775, HQ tests 535 of 535, browser tests green in all three journeys jobs, database checks "RESULT PASS".

"Page test" = a small throw-away test of tonight on the laptop, in %TEMP%/verify2200. It draws the REAL page code of c29d09e51 on a pretend page with a pretend server. It is not a browser: it proves words, buttons and counts, not the look.

"Ring test" = r1189-desk-side.spec.mjs "R-1256 computer, owner: an alert comes in, and the open page shows the new request at once", a real push in a real browser, job "journeys (3 of 3)", green. Unit tests: visiblePoll.test 15, alertTaps.test 19, webPush.test 47, all green.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | a person asks to join while the desk looks at Today | PASS | Ring test: the records are read within 5 seconds of the ring, the bell counts 2, no clock moved. Picture r1189-computer-owner-r1256-new-at-once: Ravi Kumar stands on Today, bell 2. In that test another page was open at the ring; page test today.vt.tsx has the join card of Today open: the new row stands there 30 ms after the ring, with one read, and not before it |
| 2 | ten alerts in one moment | PASS | visiblePoll.test "R-1256: an alert came in: it looks at once, once for ten alerts together ...": two looks. It was tested for the shared look, not for the look of the records (store.tsx has its own copy of the rule) |
| 3 | an alert during a slow look | PASS | visiblePoll.test "R-1256: an alert during a slow look: one more look after it" |
| 4 | a trainer has Questions for trainers open | PASS | Page test page.vt.tsx, a trainer: a new alert of the kind "trainer question" makes the bell read the count; when the count moves, the open page reads its list, the new question stands there, and "Half typed" stays in the box. Three links, each one run; the whole chain was not run in one browser |
| 5 | the tab is hidden | PASS | visiblePoll.test "R-1256: an alert with the tab hidden asks nothing; back in view it looks at once ..." |
| 6 | a form is half typed | PASS | Ring test: the number typed in "Add member" is still there after the ring |
| 7 | a test alert | PASS | webPush.test: for a test alert the open page gets only "mettleup-test-shown", never the word "something is new"; test-alert-uat.spec "R-578 Send a test alert, every answer": four times green |
| 8 | an old page and a new service worker | PASS | deskSideParts.test "R-1189 part: its push keeps the page Money, and a tap opens Money: closed, open, and from an old page": an old page gets the new word, and the alert works as before. alertTaps.test: a page ignores a kind of message that it does not know. The old page is a pretend one |
| 9 | still works: alerts are off on this device | PASS | Page test pace.vt.tsx, no ring: the records are read after 15 and after 30 seconds, and not between. visiblePoll.test "asks at once, then once a minute while the tab is in view". The 2 minutes: the same shared look with another number |
| 10 | still works: a tap on an alert | PASS | r1189-desk-side.spec "... the open page opens the request with no load; a half-typed form asks first" |
| 11 | still works: the demo gym and the join pages | PASS | webPush.test "R-1256: a push tells each open page of the admin app ...": the demo gym and the join page get no message |

The finds of review.md: all are answered in the code of c29d09e51. The news line of tasks.md 3.1 is in ADMIN_NEWS of 25 Dec, word for word.

LIVE LATER (tasks.md 3.2, not a scenario): after the deploy, in the test gym, one ask to join with the panel open; the row comes with the ring.

Counts: 11 PASS, 0 NOT PROVEN, 0 FAIL, 0 LIVE LATER.

## Live

27 Dec 2026, about 01:07 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): The live file sw.js sends the word "mettleup-news" and the live panel file listens to it. The news line is live. Not seen live: a real ring with the panel open.
