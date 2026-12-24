# Verify

Run: CI 51482600999 on commit 6d5ab1c87 (main, 24 Dec 2026): success, 11 jobs green and 2 skipped ("inherit" and "tell-robot"). Only slice 1 is judged here. A fresh reader read each named test and picture. The result of each single test was not read in the log; the three tests in pin, offline and demo leave no picture of their own.

PASS = the named test checks the scenario. PARTLY = the part that is written there was not tried. NOT PROVEN = no test and no picture. No real alert was tapped on a real phone or computer: the browser tests start the tap inside the real service worker. That is LIVE OWED (task 3.5).

Count: 40 scenarios, 40 PASS. 24 on 24 Dec 2026 in run 51482600999; the last 16 by new tests on the same day, 08:45 IST: private runs 51494566158 (6 of 9 tests green) and 51497152960 (the other 3 tests, after a repair of the tests, and one again). 27 pictures read, phone and computer. The new test files stand on the branch proof-parts and land with R-1194. The app code is the code of main; no app code changed for them.

| Scenario (exact title) | Proof: test file and exact test name; picture | Verdict |
|---|---|---|
| The baseline stays for what is not named below | `apps/dashboard/e2e/r1124-see-request.spec.mjs`, "R-1124 computer: a clean desk request opens its own form; a paid join opens Approve; an open payment and a free trial only their row"<br>`apps/dashboard/e2e/join-answer-bell.spec.mjs`, "F478 ${size}: an old record and the same name show the row; 3 waiting show their list; the bell opens one; never a second form" | PASS |
| The admin app is closed | `apps/dashboard/test/crm/webPush.test.ts`, "no window is open: a new one at the page"<br>`apps/dashboard/e2e/r1124-see-request.spec.mjs`, "R-1124 push alert with the panel closed: opens the request once; not found, no internet and a failed read say so" | PASS |
| The open page answers | `apps/dashboard/test/crm/webPush.test.ts`, "the open page answers: that window, at the page, not loaded again"<br>`apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, owner on Members: the open page opens the request with no load; a half-typed form asks first"<br>pictures: r1189-computer-owner-alert-on-members.png | PASS |
| An old page is open | `apps/dashboard/test/crm/webPush.test.ts`, "an old page gives no answer: it loads new at the page, in front"<br>`apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: an old page that does not answer loads new, at the request"<br>pictures: r1189-phone-owner-old-page-loaded-new.png | PASS |
| Slow internet and an old page | `apps/dashboard/test/crm/webPush.test.ts`, "slow internet: after 1 second the old page is in front, and the load ends there"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "phone: an old page: ... the request opens when the load ends" (run 51497152960) | PASS |
| The page cannot be moved | `apps/dashboard/test/crm/webPush.test.ts`, "the browser does not move the old page (%s): a NEW window in front, at the page"<br>`apps/dashboard/test/crm/webPush.test.ts`, "a page of this version that sleeps, and nothing else works: it comes to the front and takes the page"<br>`apps/dashboard/test/crm/webPush.test.ts`, "an old page, and nothing else works: it comes to the front as it was, and the log says why"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "phone: an old page: ... the request opens when the load ends" (run 51497152960) | PASS: the bell of the old page still has the alert |
| Only a member page is open | `apps/dashboard/test/crm/webPush.test.ts`, "only %s is open: it stays as it is, and the admin app gets its own window" | PASS |
| The open page is busy | `apps/dashboard/test/crm/webPush.test.ts`, "a page of this version that is busy (a browser question is open, or it sleeps): never loaded new, it takes the page itself"<br>`apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, owner on Members: the open page opens the request with no load; a half-typed form asks first"<br>`apps/dashboard/test/crm/alertTaps.test.ts`, "a bad page, another message, a newer kind, or a message of 61 seconds ago: no answer, and nothing moves" | PASS |
| A reply is half typed | `apps/dashboard/test/crm/alertTaps.test.ts`, "a reply typed on the page itself: it asks; sent, empty or gone from the page, or a search box: it does not"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "phone and computer: a reply on Member questions and a form under a complaint: the panel asks first; a payment alert opens Money" (run 51497152960) | PASS |
| A form is open on another page | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, owner on Members: the open page opens the request with no load; a half-typed form asks first"<br>`apps/dashboard/test/crm/alertTaps.test.ts`, "on Members: "Cancel" keeps the page, "OK" goes"<br>pictures: r1189-computer-owner-cancel-keeps-the-form.png | PASS |
| A form is open on Today | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, front desk: a half-typed request on Today stays under a tap on another request; the shop asks"<br>`apps/dashboard/test/crm/alertTaps.test.ts`, "on Today: a request or Today itself asks nothing; a page of its own asks"<br>pictures: r1189-phone-desk-form-stays.png, r1189-phone-desk-then-the-other-row.png | PASS |
| A form is open on Today and the alert has its own page | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, front desk: a half-typed request on Today stays under a tap on another request; the shop asks"<br>`apps/dashboard/test/crm/alertTaps.test.ts`, "on Today: a request or Today itself asks nothing; a page of its own asks"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "phone and computer: a reply on Member questions and a form under a complaint: the panel asks first; a payment alert opens Money" (run 51497152960) | PASS: the complaint too |
| The question waits until the desk looks | `apps/dashboard/test/crm/alertTaps.test.ts`, "the page is hidden: it answers at once, asks only when the desk looks, and the newest alert wins"<br>`apps/dashboard/test/crm/alertTaps.test.ts`, "hidden for more than 60 seconds: no question, and nothing moves" | PASS |
| The sign-in has ended | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: signed out -> PIN -> the request opens"<br>`apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: the sign-in dies while the request opens -> sign in -> the request opens"<br>pictures: r1189-phone-owner-sign-in-died.png | PASS |
| Signed in with a one-time code | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, front desk with no PIN: one-time code -> "Set your own PIN" -> "Not now" -> the request opens"<br>`apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, front desk with a PIN: one-time code -> "Choose a new PIN?" -> "Keep my old PIN" -> the request opens"<br>`apps/dashboard/test/crm/openRequest.test.ts`, "only the question after a sign-in has the mark; the lander waits for it and does not count its taps"<br>pictures: r1189-phone-desk-set-your-own-pin.png, r1189-phone-desk-after-code.png, r1189-computer-desk-choose-a-new-pin.png<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "one-time code -> "Save my PIN", for a first PIN and for a new one -> the request opens" (run 51494566158) | PASS |
| No internet | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: no internet: the card says so; with internet again the request opens"<br>`apps/dashboard/e2e/r1124-see-request.spec.mjs`, "R-1124 push alert with the panel closed: opens the request once; not found, no internet and a failed read say so"<br>pictures: r1189-phone-owner-no-internet.png | PASS |
| The old service worker is still there | `apps/dashboard/test/crm/deskSideParts.test.ts`, "its tap acts as before ..." and "at the next opening the new worker waits for nobody ..." (laptop, 3 of 3 green) | PASS |
| Pay at the desk | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: pays at the desk -> opens at the payment, with the photo of the join page; one Next, then saved"<br>`apps/dashboard/test/crm/r995Steps.test.ts`, "pay at the desk, the plan is picked"<br>pictures: r1189-phone-owner-pays-at-desk.png, r1189-computer-owner-alert-on-members.png<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "who asked is seen at once over the payment; the plan fails once and then the photo: the form says so, and the plan is saved one time" (run 51494566158) | PASS: the phone picture r1189-part-phone-who-asked-over-the-payment.png shows the line |
| Paid online | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, front desk: "Ask the desk", test mode and paid online open at the plan; one Next, then approved"<br>`apps/dashboard/e2e/joinpay-uat.spec.mjs`, "R-528 phone: a UPI payment to check in the bank, and a failed one stays "Not paid""<br>`apps/dashboard/test/crm/r995Steps.test.ts`, "paid online: the desk sees the money before it can approve"<br>pictures: r1189-computer-desk-paid-online.png<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, ""I have paid by UPI" opens at the plan, locked ...; a plan not sold any more and an ended trial open at the plan" (run 51497152960) | PASS: it opens at the plan, locked; "no" to the bank question makes no member, no plan and no payment |
| Paid in test mode | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, front desk: "Ask the desk", test mode and paid online open at the plan; one Next, then approved"<br>`apps/dashboard/e2e/joinpay-uat.spec.mjs`, "R-542 phone: a TEST-mode payment approved -> member and plan, nothing saved as paid; a paid join nobody approved is shown"<br>pictures: r1189-computer-desk-test-mode.png | PASS |
| Ask the desk | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, front desk: "Ask the desk", test mode and paid online open at the plan; one Next, then approved"<br>`apps/dashboard/e2e/r1124-see-request.spec.mjs`, "R-1124 computer: a clean desk request opens its own form; a paid join opens Approve; an open payment and a free trial only their row"<br>pictures: r1189-computer-desk-ask-the-desk.png | PASS |
| The first step says who asked | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, front desk: "Ask the desk", test mode and paid online open at the plan; one Next, then approved"<br>`apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: no name opens at the name; a number of somebody on the list opens at the number"<br>`apps/dashboard/test/crm/r978OneForm.test.ts`, "R-1189: who asked, in the words of the plan, each with its Hinglish twin"<br>pictures: r1189-computer-desk-ask-the-desk.png, r1189-phone-owner-no-name.png | PASS |
| No name | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: no name opens at the name; a number of somebody on the list opens at the number"<br>`apps/dashboard/test/crm/r978OneForm.test.ts`, "R-1189: a person whose app sent no name opens with an empty name box, so Next asks for the name"<br>pictures: r1189-phone-owner-no-name.png | PASS |
| The plan is not sold any more | `apps/dashboard/test/crm/r995Steps.test.ts`, "no plan is picked, or the picked one is not sold any more"<br>`apps/dashboard/test/crm/openRequest.test.ts`, "a free trial that has not ended: only the row; one that ended: Make member"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, ""I have paid by UPI" opens at the plan, locked ...; a plan not sold any more and an ended trial open at the plan" (run 51497152960) | PASS |
| The number is on the list | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: no name opens at the name; a number of somebody on the list opens at the number"<br>`apps/dashboard/test/crm/r995Steps.test.ts`, "somebody on the list has the number"<br>pictures: r1189-phone-owner-number-on-list.png | PASS |
| The person's photo from the join page | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 phone, owner: pays at the desk -> opens at the payment, with the photo of the join page; one Next, then saved"<br>`apps/dashboard/e2e/r1082-desk-ask.spec.mjs`, "F452 + F453: a Become a member request for the second plan starts on it with its photo; a walk-in starts with no plan"<br>pictures: r1189-phone-owner-photo-from-join-page.png (the test photo is not a real picture, so its circle shows a broken image) | PASS |
| The plan fails once, the photo stays (F593) | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "F593 phone, owner: the plan fails once; the second press saves the plan and also the photo"<br>`apps/dashboard/test/crm/r978OneForm.test.ts`, "the plan fails after the member saved: the member stays, and the next press sells to them"<br>pictures: r1189-phone-owner-plan-failed-once.png<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "who asked is seen at once over the payment; the plan fails once and then the photo: the form says so, and the plan is saved one time" (run 51494566158) | PASS: "Neha Singh is added, but the photo was not saved." |
| Somebody who was on the list keeps their own photo | `apps/dashboard/test/crm/r978OneForm.test.ts`, ""Same person": the plan goes on the member already on the list, and no second member is made"<br>`apps/dashboard/test/crm/r978OneForm.test.ts`, "the plan fails after the member saved: the member stays, and the next press sells to them"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, ""Same person" with a join photo: the plan is saved, and no photo is sent for the member who was on the list" (run 51494566158) | PASS |
| still works: every other alert opens its own page | `apps/dashboard/test/crm/webPush.test.ts`, "%s opens its own page: closed, open, and from an old page"<br>`apps/dashboard/e2e/r1124-see-request.spec.mjs`, "R-1124 family: "Confirm number" and "Review" go to their own row and answer nothing"<br>`apps/dashboard/e2e/alerts-uat.spec.mjs`, "Latest from your members on a computer, light theme; payments and joins; the desk who trains"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs` and `apps/dashboard/test/crm/deskSideParts.test.ts`, "phone and computer: a reply on Member questions and a form under a complaint: the panel asks first; a payment alert opens Money" and "its push keeps the page Money, and a tap opens Money ..." (run 51497152960) | PASS |
| still works: the test alert | `apps/dashboard/e2e/test-alert-uat.spec.mjs`, "R-578 Send a test alert, every answer (${look.name})"<br>`apps/dashboard/test/crm/webPush.test.ts`, "shown first, then the alert id (only) to the gym server at our own address, then the open tabs" | PASS |
| still works: the PIN question | `apps/dashboard/e2e/pin.spec.mjs`, "J81 a desk person signs in with a code, is offered a PIN once, and sets it later"<br>`apps/dashboard/e2e/r448-uat.spec.mjs`, "the backup way end to end: a code from the other phone, then "Choose a new PIN?"" | PASS |
| still works: a summary opens Today | `apps/dashboard/test/crm/webPush.test.ts`, "R-1124: an alert about one request opens that request; a summary, a test, a bad id or another page stays as it was"<br>`apps/dashboard/test/crm/webPush.test.ts`, "%s opens its own page: closed, open, and from an old page" | PASS |
| still works: the panel opens with no internet | `apps/dashboard/e2e/offline.spec.mjs`, "J34 offline: the panel opens with no internet, shows the kept gym, refuses saves in plain words, recovers" | PASS |
| still works: an open panel rings one time for a new alert | `apps/dashboard/e2e/alerts-uat.spec.mjs`, "Gym alerts: not ready, the latest on Today, a new one rings once, a tap opens its page"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "a new request makes one sound and one pop-up, and the next minute makes none" (run 51494566158) | PASS: 1 sound and 1 pop-up |
| still works: a new member by hand starts at the number | `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1189 computer, owner on Members: the open page opens the request with no load; a half-typed form asks first"<br>`apps/dashboard/e2e/r978-uat.spec.mjs`, "${size}: by hand and from a request: the same steps, the same note, the same message"<br>`apps/dashboard/test/crm/r995Steps.test.ts`, "an enquiry with no verified number"<br>pictures: r1189-computer-owner-cancel-keeps-the-form.png<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, ""Add another member" and an enquiry with no verified number start at the number; "Open receipt" works after a sale, and the receipt after a renewal" (run 51497152960) | PASS |
| still works: approve, decline and trial | `apps/dashboard/e2e/joinpay-uat.spec.mjs`, "R-528 phone: "Paid online" on Today, one tap Approve -> member, plan and receipt"<br>`apps/dashboard/e2e/joinpay-uat.spec.mjs`, "R-542 phone: a TEST-mode payment approved -> member and plan, nothing saved as paid; a paid join nobody approved is shown"<br>`apps/dashboard/e2e/r978-uat.spec.mjs`, "${size}: Decline a paid join request (reason and note for the team, the kind line for them), then Reopen"<br>`apps/dashboard/e2e/jointrial-uat.spec.mjs`, "F210 phone: Today shows the trial and the last day; one that ended; the desk makes them a member" | PASS |
| still works: the Saved screen's own buttons | `apps/dashboard/e2e/r978-uat.spec.mjs`, "${size}: by hand and from a request: the same steps, the same note, the same message"<br>`apps/dashboard/e2e/f455-receipt.spec.mjs`, "F455 the "Saved" step sends the same text as the Receipt screen"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, ""Add another member" and an enquiry with no verified number start at the number; "Open receipt" works after a sale, and the receipt after a renewal" (run 51497152960) | PASS: the receipt after a renewal opens too. The words of the scenario name the screen after a renewal "Saved"; the panel shows the receipt there |
| still works: See request from the bell and from Needs you | `apps/dashboard/e2e/r1124-see-request.spec.mjs`, "R-1124 phone: "See request" opens the form of the tapped person, twice, and saves nothing; finished by another desk"<br>`apps/dashboard/e2e/r1124-see-request.spec.mjs`, "R-1124 family: "Confirm number" and "Review" go to their own row and answer nothing"<br>`apps/dashboard/e2e/join-answer-bell.spec.mjs`, "F478 ${size}: one online join, pause request, check-in number and question each open their own; then finished elsewhere" | PASS |
| still works: a request that another desk handled | `apps/dashboard/e2e/r978-uat.spec.mjs`, "R-978 life event: two desks on one request; a decline at one desk stops the other from making a member"<br>`apps/dashboard/test/crm/deskAsk.test.ts`, "someone else acted first: refused before the number changes"<br>`apps/dashboard/test/crm/deskAsk.test.ts`, "the owner-only button follows the role, saves through the store, and someone else acting shows its line"<br>`apps/dashboard/e2e/desk-side-parts.spec.mjs`, "another desk handled the "Ask the desk" request first: the card and the form say so, and nothing is saved" (run 51494566158) | PASS for what happens: nothing is saved, and the form and the card say so. The words in the form are "Another desk already approved or declined this request.", not those of the scenario; the card has the words of the scenario, but it is not drawn when no other request waits (row F602) |
| still works: the demo gym | `apps/dashboard/e2e/demo.spec.mjs`, "J-DEMO the demo link opens the made-up gym, never the signed-in one, and leaves that gym untouched"<br>`apps/dashboard/test/crm/webPush.test.ts`, "only %s is open: it stays as it is, and the admin app gets its own window"<br>`apps/dashboard/test/crm/alertTaps.test.ts`, "the page listens before React draws, never in the demo gym; the pop-up of an open panel asks too" | PASS |

## Left out: their slice is not on main

Slice 1b (11):

- A slow phone
- No fresh records
- A check-in number on a slow phone
- Several asked today
- Only older requests wait
- The next one was finished by another desk
- The number was updated
- The request was closed
- The save failed
- One pop-up on a computer
- A phone keeps its one pop-up

Slice 3, the quiet computer (1), waits for his yes:

- The quiet computer

Slice 2, database 0189, one alert (27, the whole file join-alert-once):

- The baseline stays for a number on the list
- The person asks the desk
- The person sends the "Become a member" form
- The person types a number at the check-in poster
- The form was sent before the app was installed
- The person asks after the "joined" alert
- The time in the bell
- An open panel
- The person skips
- The app is closed in the middle
- The member app that is public today
- No number yet
- The form is open
- The number comes onto the list in the wait
- The person installs again in the wait
- Two people share one number
- The alert part fails
- The person leaves before the alert
- A tap on the alert
- Help and settings
- still works: other alerts go at once
- still works: the bell's list, number and History
- still works: other alerts touch no join row
- still works: a reinstall joins the two entries
- still works: a busy hour comes together
- still works: the bell opens the person who joined
- still works: a reset takes the join alert

## Slice 1b and 0189 (fresh check, 24 Dec 2026)

A fresh reader opened each named test and read what it checks. The runs were named to the reader as green: database test 0189 (60 checks) in private run 51516689969; panel unit tests and 99 browser tests in private run 51511436313. The reader did not read the logs of these runs. 13 pictures of the browser run were opened. No alert was tapped on a real phone or computer: that is LIVE OWED (tasks 1b.7 and 4.6). The list "Left out" above is older than this part.

Count: 39 scenarios, 29 PASS, 10 PARTLY, 0 NOT PROVEN. Slice 1b: 12 scenarios, 7 PASS, 5 PARTLY. Database 0189: 27 scenarios, 22 PASS, 5 PARTLY.

"0189", "0076" and so on = the test file in `supabase/tests/` with that number; the name after it is the label of the check. "desk-side" = `apps/dashboard/e2e/r1189-desk-side.spec.mjs`. Unit tests are in `apps/dashboard/test/crm/`.

### Slice 1b

| Scenario (exact title) | Built in | Proof | Verdict |
|---|---|---|---|
| A slow phone | `RequestLander.tsx`, `JOIN_MS` | desk-side, "R-1189 1b phone, owner: answers after 5 seconds: the form opens; after 9 seconds: only the row"<br>picture: r1189-1b-phone-dark-opening-the-request.png | PASS |
| No fresh records | `RequestLander.tsx`, `JOIN_MS`, `READ_MS` | The same test: after 9 seconds the row has the ring and no form opens; picture r1189-1b-phone-dark-only-the-row.png. The card "We could not load your requests.": `r1124-see-request.spec.mjs`, "R-1124 push alert with the panel closed: ..." | PARTLY: when the row is not known, the code shows the card after 10 seconds; the spec says 8. No test checks this time |
| A check-in number on a slow phone | `RequestLander.tsx`, `FRESH_MS`, `early` | desk-side, "R-1189 1b phone, owner: a check-in number shows its row after 3 seconds, also when the answers take 9"<br>picture: r1189-1b-phone-dark-check-in-number.png | PARTLY: a pause or renew request was not tried |
| Several asked today | `nextRequest.ts`, `NextRequestButton.tsx` | `nextRequest.test.ts`, "the newest of this day is first, of both kinds, and all of this day are counted" (3 wait) and "the button: one, more, and no name"<br>desk-side, "R-1189 1b phone, owner" and "computer, front desk: "Next request" opens the newest of today; ..." (2 wait, the tap opens Asha)<br>pictures: r1189-1b-phone-dark-next-request-two.png, r1189-1b-computer-light-next-request-two.png, r1189-1b-phone-dark-next-request-one.png | PASS |
| Only older requests wait | `nextRequest.ts` | `nextRequest.test.ts`, "a request of yesterday is not offered and not counted, also when it is the only one"; the browser test above: Kiran of yesterday is not counted and stays open | PASS |
| The next one was finished by another desk | `NextRequestButton.tsx`, `RequestLander.tsx` | desk-side, the same "Next request" test<br>picture: r1189-1b-phone-dark-next-request-already-finished.png ("Open Enquiries", "Close") | PASS |
| The number was updated | `DeskAskCard.tsx` `run`, `deskAsk.ts` `askResult` | desk-side, "R-1189 1b ${size}, owner: "Change number" and "Close request" say what happened, also for the only row; a failed save keeps the row"<br>picture: r1189-1b-phone-dark-number-changed.png | PASS |
| The request was closed | the same | the same test; pictures r1189-1b-phone-dark-request-closed.png, r1189-1b-computer-light-request-closed.png<br>member's side: 0167 "22declined"; `apps/mobile/test/shop/deskAskCard.test.ts`, "the gym takes members online + a desk number: ..." | PASS |
| The save failed | `DeskAskCard.tsx` `run` | the same browser test (tried with "Close request")<br>picture: r1189-1b-phone-dark-close-failed.png | PASS |
| The save failed and the desk taps again | `data/cloud.ts` `sameAnswer`, `DeskAskCard.tsx` `run` | `offlineReview.test.ts`, "R-1189: "Close request" fails and is tapped again: ..."; the browser test above for the result line | PARTLY: for a change that waited for another request, the data part says "Check the screen before doing it again.", but the card shows "We could not save your change. Please try again." for every such error |
| One pop-up on a computer | `ui/notice.ts` `showNotice` | `notice.test.ts`, "a computer with an active worker: the worker, with the tag, the page and the pictures of a push"<br>desk-side, "R-1189 1b computer, owner: the open panel and the push show one notice, and it opens the request" | PARTLY: this browser test skips itself when the browser refuses notifications, and the log was not read. The tap is started by the test. LIVE OWED |
| A phone keeps its one pop-up | `ui/notice.ts` `showNotice` | `notice.test.ts`, "%s: the page, as before, also with an active worker" (phone, phone in computer mode, Android tablet, iPad) | PARTLY: the test proves that the panel takes its old way. That the phone then shows only the server's pop-up was not seen. LIVE OWED |

### Database 0189, one alert

| Scenario (exact title) | Built in | Proof | Verdict |
|---|---|---|---|
| The baseline stays for a number on the list | `_alert_joined_due` | 0189 "1early", "1due", "1once" | PASS |
| The person asks the desk | `_alert_request_says_it`, `_alert_request_people` | 0189 "4ask" (the real call), "10back" (the request is in the bell's list) | PASS |
| The person sends the "Become a member" form | the same | 0189 "4form-paid", "4form-notpaid", "4form-trial", "9ticket" (join 7 minutes ago, form opened 4 minutes ago), "3open". The test writes the request and its alert itself | PASS |
| The person types a number at the check-in poster | the same | 0189 "4poster"; 0076 "14poster" | PASS |
| The form was sent before the app was installed | `_alert_joined_heard` | 0189 "6hour", "6day" | PARTLY: no "joined" alert is proven. That the request still stands in the bell was not read |
| The person asks after the "joined" alert | `_alert_request_says_it` | 0189 "5first", "5ask", "5form", "5poster" | PASS |
| The time in the bell | `owner_alert_list` | `gymAlerts.test.ts`, the check "12 min ago"; 0189 "12joined" (the row keeps the time of the join) | PARTLY: the time that the list gives for a "joined" row after the wait was not read |
| An open panel | `owner_alerts`, `_alert_joined_shown` | 0189 "1early", "2early", "3open" (not in the panel's list) and "2due" (in it); the panel rings only for a row that is new in this list (`NeedsYou.tsx`, `freshAlerts`) | PASS |
| The person skips | `_alert_joined_due`, `_alert_joined_line` | 0189 "2early", "2due", "2once" | PASS |
| The app is closed in the middle | `_alert_joined_due` | the same checks: after the join the test makes no call from the app | PASS |
| The member app that is public today | the same | the same checks: the rule reads only what the server has | PASS |
| No number yet | the same | 0189 "2noNumberEarly", "2noNumber". For a person under 18 the server keeps no number (0147), so it is the same state | PASS |
| The form is open | `_alert_joined_due` | 0189 "3open", "3left", "3again", "3end" | PASS |
| The number comes onto the list in the wait | `_alert_joined_due`, `_alert_joined_words` (0175) | 0189 "2beforeAdd", "2added"; 0076 "14newwords" | PARTLY: the alert comes at the next run. The words are true only when a plan is sold too. With the list record alone, 0076 "14newwords" gets "See them in Members using the app." The test 0189 links the number by hand |
| The person installs again in the wait | `_member_join_into` | 0189 "12joined", "12push", "12second", "12account", "12accountPush" | PASS |
| Two people share one number | `_alert_request_people` | 0189 "8mother", "8child", "9one number", "9the other" | PASS |
| The alert part fails | `_alert_request_says_it` | 0189 "15broken": saved, no error, the alert's row is there | PARTLY: no round was run after the failure, so it was not seen that the alert goes |
| The person leaves before the alert | `_alert_joined_wanted`, `_alert_joined_shown` | 0189 "11left", "11after"; 0076 "14left" | PASS |
| A tap on the alert | `public/sw.js`, `AppMembers.tsx` | `webPush.test.ts`, "each of the lines (0189: a new end ...)"; `bell-history-open.spec.mjs` (the person is marked); `tapcards.spec.mjs`, "J37 ... one not on the list opens Add member" | PASS |
| Help and settings | `helpArticles.js`, `webPush.ts`, `whatsNew.ts` | `helpArticles.test.mjs`, "R-1180: "Needs you", the bell and the join alert say what opens, ..."; `webPush.test.ts`, "fresh eyes: what comes at once, ..."<br>pictures: phone-alerts-5-settings.png, phone-alerts-6-desk-settings.png | PARTLY: the help says 2 and 5 minutes. The settings and What's new say no time; the spec asks for it in all three |
| still works: other alerts go at once | `hq_panel_push_instant` | 0189 "13others", "4poster"; 0076 part with "friend_referred" | PASS |
| still works: the bell's list, number and History | `owner_alert_list` | 0098 "8acount", "8bread", "8copened", "8caction", "8dremove" | PASS |
| still works: other alerts touch no join row | the trigger's condition | 0189 "13others" | PASS |
| still works: a reinstall joins the two entries | `_member_join_into` | 0189 "12second", "12kept"; 0151 "14reuse", "14joinup", "14norow" | PASS |
| still works: a busy hour comes together | `_alert_joined_hold` (0175) | 0076 "14four", "14nine", "14busy", "14busyover" | PASS for the phones. The bell and the open panel do not wait in a busy hour |
| still works: the bell opens the person who joined | `alertInbox.ts` | `alertInbox.test.ts`, "reads the person from the line the server wrote" (old and new words) and "an app join opens Joined in the app at that person"; `bell-history-open.spec.mjs` | PASS |
| still works: a reset takes the join alert | `owner_remove_test_member` (0175) | 0132 "10a2", "10d" | PASS |
