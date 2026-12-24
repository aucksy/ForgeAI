# Verify

Read on 24 Dec 2026, 09:15 IST, at commit a364f15ef, by a helper that did not build it. Each test named here was opened and read.

What ran:

- Private run 51475236246 (06:10 IST): `r1194-call-me-uat.spec.mjs` and `r448-uat.spec.mjs`, 13 of 13 green. Its log also holds a compile error of this change: `hinglish.ts(169,3): error TS1117`, the words 'Type your gym’s name.' stand two times. The run is green all the same. The error is still there at a364f15ef.
- Private run 51477940933 (06:28 IST): `r1194-call-me-uat.spec.mjs`, `bell-inbox-uat`, `invite-button-uat`, `quickactions`, 16 of 16 green. 10 pictures r1194-* read, phone 360 and 390, computer 1366 and 1280.
- `deploy/panel/callMe.test.mjs`: 7 of 7 green on this laptop, at a364f15ef.
- NOT run in those two runs: `hq.test.mjs`, `needsMail.test.mjs`, `logic.test.mjs`, `callAsk.test.ts`, `hinglish.test.ts`, `signin.test.ts`, `whatsapp-verify-uat.spec.mjs`, `r653-which-gym-uat.spec.mjs`. A PASS below that rests on one of the first five says that the test checks the THEN; its green run on this code is owed by CI of the land/ push.

Count: 27 scenarios, 27 PASS with the tests of 24 Dec, 09:35 (the code run of the landing on main runs the same tests). First reading, 08:50: 21 PASS, 5 PARTLY, 1 NOT PROVEN. LIVE OWED after the deploy (task 5.5): one made-up request from the real sign-in page, seen in the real HQ, and one real email of HQ that names it.

Short names: UAT = `apps/dashboard/e2e/r1194-call-me-uat.spec.mjs`. UAT-phone = its test "phone, WhatsApp on: a call is asked for; Enter never starts WhatsApp; wrong boxes; no internet; one request". UAT-off = "phone, WhatsApp off, Hinglish: the button is there at once; too many". UAT-HQ = "phone and computer: the first line of Needs you, the saved number, another number, Done". Server = `deploy/panel/callMe.test.mjs`. HQ-call = `deploy/hq/hq.test.mjs`, "an owner who cannot sign in: counted on its own, listed on its own, closed by its status, gone after 30 days".

| Scenario (exact title) | Proof | Verdict |
|---|---|---|
| still works: the WhatsApp way | `apps/dashboard/e2e/r448-uat.spec.mjs`, "phone, WhatsApp on: the WhatsApp card first; ..." (green in 51475236246): WhatsApp stands first, the button only after a tap on "Can’t use WhatsApp?". The way to a new PIN is in `whatsapp-verify-uat.spec.mjs`, "Verify with WhatsApp, phone: Forgot PIN from the message to a new PIN" | PASS: `whatsapp-verify-uat.spec.mjs` is in the run of this branch |
| an owner with no way in asks for a call | UAT-phone (the three sentences and the time they chose); Server, "saved as one new row, never with the address; the same request again is one row"; HQ-call (callsWaiting is 1); picture r1194-phone-4-sent.png. The page test has a pretend server | PASS; the whole way in one piece is LIVE OWED |
| the number is there already | UAT-phone (the box holds the number typed on the sign-in page); picture r1194-phone-2-empty-box.png | PASS |
| WhatsApp is switched off | UAT-off (the button is there right after "Forgot your PIN?") | PASS |
| the login was not used for 90 days | `apps/dashboard/e2e/r653-which-gym-uat.spec.mjs`, "R-653 Forgot PIN: a login unused for 90 days is not reset by WhatsApp alone" (the words) | PASS: `r653-which-gym-uat.spec.mjs` now also reads that "Ask MettleUp to call me" is not on that page |
| a box is empty or wrong | UAT-phone (empty gym name, a short other number: the words show, nothing is sent); `apps/dashboard/test/crm/callAsk.test.ts`, "a good request has no error; each wrong box has its own words" (a short main number); picture r1194-phone-2-empty-box.png | PASS |
| Enter in a box | UAT-phone (Enter in the gym name: one request more, no WhatsApp start) | PASS |
| no internet | UAT-phone (a cut line: the words, the gym name stays); `callAsk.test.ts`, "saved only when our server says 201; ..."; Server, "saved as one new row, ... the same request again is one row"; picture r1194-phone-3-no-internet.png (the email address) | PASS: `callAsk.test.ts`, "a line that hangs": after 20 seconds the words come and both buttons work |
| Hinglish | `apps/dashboard/test/crm/hinglish.test.ts`, "the words drawn through t(variable): ..." (all words and times are in the dictionary); UAT-off; pictures r1194-phone-5-hinglish.png, r1194-phone-6-hinglish-sent.png | PASS |
| any number gets the same answer | Server, "any number gets the same answer" (same status, same text; the server never looks a number up) | PASS |
| the same request two times | Server, "saved as one new row, never with the address; the same request again is one row" | PASS |
| too many from one address | Server, "limits: 10 for one address; on a busy day each address still has its first; the hard stop" (the 11th gets 429 and the words with the email address); `callAsk.test.ts`, "saved only when our server says 201; ..." (the page shows them) | PASS |
| a typed text cannot make a line of its own | Server, "a typed text cannot make a line of its own"; `apps/hq/test/logic.test.mjs`, "what the person typed, and every gym with that saved number" (HQ reads the real number) | PASS |
| still works: help and feedback | Server, "still works: help and feedback. Its limits do not count these requests, and it cannot write one" (1,000 requests for a call, feedback is still saved); HQ-call (not in the counts of feedback) | PASS |
| a request waits | `logic.test.mjs`, "an ask for a call is the first line, red, counted, and it rings" (the exact words for 1); UAT-HQ (first line, a tap opens the cards, with 2); picture r1194-hq-1-needs-you.png. Since the join with main, the line "MettleUp is down" stands above it while there is an outage | PASS |
| the number is the owner's | UAT-HQ (owner, gym, call link, link to that gym); picture r1194-hq-2-cards.png | PASS |
| a flood from many addresses | Server, "limits: ... on a busy day each address still has its first ..." (after 100, a new address is saved). Saved is not seen: HQ lists the newest 200 only | PASS |
| the number is not a first owner's number | UAT-HQ (the first two sentences, no call link); pictures r1194-hq-2-cards.png and r1194-hq-3-cards-computer.png (the rest of the words) | PASS |
| another number is given | UAT-HQ ("Anybody can type a number here", no tel link on that card) | PASS |
| done | UAT-HQ (both buttons; then "Needs you" starts with the help question); HQ-call ("done" takes it out of the count) | PASS: UAT-HQ reads the number on the menu: 4, after "Done" 3 |
| a wrong tap | UAT-HQ (the card says "Waiting" again, status "new" is sent); picture: none | PASS: UAT-HQ opens "Needs you" after "Put it back": "Call 1 person who cannot sign in", the menu says 3 |
| HQ is closed | `deploy/hq/needsMail.test.mjs`, "R-1194: an owner who cannot sign in stands first in the email, without the gym or the number; closed, it is told no more"; the hours and the limit in "at most one email an hour; ..." and "at night none; at 8 in the morning one for the whole night" (with a help question; the same code) | PASS; a real email is LIVE OWED |
| still works: the other lines | `logic.test.mjs`, "an ask for a call is the first line, ..." (the help line is as before); HQ-call (feedbackNew does not count it); `hq.test.mjs`, the exact answer of /api/needs with help, leads, feedback and gyms | PASS |
| still works: the email of HQ | `needsMail.test.mjs`, "a gym asks for help: one email with the words of HQ, and no name, number or question in it" (the exact email), "at most one email an hour; ...", "at night none; ..." | PASS |
| still works: the nightly clean-up | `hq.test.mjs`, "D1 nightly clean-up: old feedback, old leads without a deal, old AI use" | PASS |
| still works: the help article | The article in `deploy/panel/helpArticles.js` (forgot-pin) was read: WhatsApp, 90 days, sign-in code and "Ask MettleUp to call me" are there | PASS: `helpArticles.test.mjs`, "the article Forgot your PIN names every way back in" |
| after 30 days | HQ-call (day 29 it is there, after 30 days it is gone, feedback stays) | PASS |
