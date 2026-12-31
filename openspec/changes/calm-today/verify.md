# Verify: calm-today (R-1415)

By: a fresh verifier (helper) who did not build this. 29 Dec 2026, 23:56 IST. Commit: 9de4b6134, branch calm-today.
Method: read the spec, the code, the tests and the logs of the finished cloud runs, and looked at the pictures. No live gym and no browser was used.

**Result: 32 PASS, 7 NOT PROVEN, 2 FAIL (41 scenarios).**

## Evidence
| Name | What |
| --- | --- |
| Run D | 52563353501, commit b98673206: the whole browser test, 1,240 green and 30 red in the log |
| Run C | 52573515222, commit a528b54f3: the files with red tests again (18 files), 199 green and 2 red |
| Run B | 52577528833, commit 40da425da: today-rows-end and the pictures, 13 green |
| Run A | 52583312847, commit ce6b0387c (apps/dashboard and deploy/panel are the same as in 9de4b6134): unit tests, and 26 browser tests: calm, pics, quickactions, gym-quick-buttons |
| calm / jobs / rows | e2e/today-calm.spec.mjs / today-jobs.spec.mjs / today-rows-end.spec.mjs |
| pic | after3/uat__calm-*.png |

What is not covered: after run C four files of the panel changed (TodayNeeds, QuickActions, audience, hinglish), and some tests. Only the 26 tests of run A ran on the last code. "jobs" ran green in run C, "rows" in runs B and C, the other old files in runs C or D. The whole run at landing must prove them again.

## Scenarios

| # | Scenario | Proof | Result |
| --- | --- | --- | --- |
| 1 | A busy day | calm "a busy day": 3 lines, "Show more", the hidden job by name, "Stopped coming" above the bottom bar; pic busy-phone-dark-top shows 2 names | PASS |
| 2 | A new person stands first | calm "a busy day": the exact order of 9 lines, the number last; needsYou.test | PASS |
| 3 | One request starts with the name, its button does the next step | jobs 1: both forms open, name filled in, plan and price in the line; jobs 2: same name gives "Review" and no form | PASS |
| 4 | The job is done | jobs 1, 5, 6 and 7: the line is gone after the work | PASS |
| 5 | The person has a plan already | jobs 4: the row shows and no form opens; done-another-way.spec has "Close the request"; openRequest.test | PASS |
| 6 | A join request for a later day | calm "later day": the line, "Nobody is waiting", opens Enquiries with the person | PASS |
| 7 | A form is open when an alert is tapped | jobs 3: the typed name stays; after closing, the line of the alert opens (red in D, green in C) | PASS |
| 8 | A pause at the front desk | calm "the front desk": one pause, the words "Only the owner can approve a pause." and "Open" | PASS |
| 9 | A quiet day | calm "a quiet day"; pic quiet-phone-dark-whole shows both sentences | PASS |
| 10 | A request opens in place | calm "a busy day": opens under the line and closes; pic busy-opened shows "Close" | PASS |
| 11 | The last request is answered | jobs 5: the line goes and the row says "Renewed by"; rows 1: "Undo" works | PASS |
| 12 | A member came in with an ended plan | calm "one member came in with an ended plan": name, "Plan ended 14 Oct", "Open" goes to the member | PASS |
| 13 | No internet | calm "a quiet day": the offline words show, "nobody waits" is gone | PASS |
| 14 | No answer from the server | calm "a quiet day": looking, then "Try again", which works | PASS |
| 15 | One list is not answered | calm "a quiet day": plan requests, poster numbers, member questions, member messages and shop orders fail one by one; each time no green tick, and "Try again" brings it back | PASS |
| 16 | A member with a habit | calm "a busy day": the words of Meera; the message has the days and no plan date; pic busy-message shows no fee | PASS |
| 17 | A member who comes once a week | attendance.test: gap 7 waits 18 days | PASS |
| 18 | A gym where few members check in | calm "an empty list ... too few check-ins": the sentence; attendance.test has the rule | PASS |
| 19 | A member who comes two times a week | attendance.test: 7 days is ok, the limit is 10 | PASS |
| 20 | The first days of a register | attendance.test: nobody at 5 days, judged from day 14; calm "check-ins since 6 days": the sentence | PASS |
| 21 | A freeze or closed days | desk-lists-and-amounts "ill with a freeze"; quietDays.test; todayCalm.test (40 days since a visit, 8 days away) | PASS |
| 22 | Somebody wrote already | calm "somebody wrote to a member": the next one takes the place, the number stays; messageMarks.test has the 3 days | PASS |
| 23 | A gym that writes down no visits | calm "no visits"; pic no-visits-phone-dark-whole | PASS |
| 24 | A line is read alone | calm "a busy day": the words in the line and under "Show more"; pic: "3 members came in with an ended plan or fees due" beside "10 came in" | PASS |
| 25 | Nobody stopped | calm "a quiet day" (no words about the row) and "a plan that ends soon" (words and row) | PASS |
| 26 | The money of today | calm "a busy day": the closed row has the money, all 11 tiles open; pic "₹4,500 collected · 10 came in" | PASS |
| 27 | The front desk | calm "the front desk": no rupee sign in any closed row or in "Today in numbers"; no collection tile, no "Fees due" | PASS |
| 28 | A row stays as it was left | calm "a busy day" (stays open) and "the front desk" (the open rows of the owner stay closed for the desk in the same browser) | PASS |
| 29 | A brand-new gym | calm "a new gym": the first step, the code, no "Shop today"; pic new-phone-dark-whole. A new gym with an order sees the shop: alerts-uat | PASS |
| 30 | Still works: a payment that is not saved | offline-money-said: "came in today", "fees due today" and both rows have the note. "Plan ends today" is not read; it uses the same code | PASS |
| 31 | Still works: a line that MettleUp sent | r1003-uat and pay-mettleup-uat: the new row name | PASS |
| 32 | Still works: an alert that opens one request | r1124-see-request: form, ring, row on the screen; todayCalm.test: an open line shows from behind "Show more". The two are proven apart | PASS |
| 33 | Still works: the number on the menu and the tab title | needsYou.test; calm: "(5)"; rows 4: people to call add nothing | PASS |
| 34 | Still works: the X, Undo and "seen" of the news | calm "news stays new": two visits with the row closed keep "1 new"; opened, then the next visit has nothing new | PASS |
| 35 | Still works: Visits, Your numbers, AI Assistant | calm: 4 names on the Visits list; ownerNumbers.test: the same list; the assistant calls the same rule | PASS |
| 36 | Still works: every other page | Run D, whole panel; kit.tsx changes a card only inside `PlainCard` | PASS |
| 37 | Still works: the owner's own choice and "Try again" | gym-quick-buttons, phone and computer, run A | PASS |
| 38 | Still works: the two corner buttons | invite-button-uat; inviteFab.test; pic busy-computer-dark | PASS |
| 39 | The number on the menu | calm: tab title "(5)" with 3 came in and 7 stopped coming; the menu uses the same count (pic without the poster number: 4) | PASS |
| 40 | The panel in Hinglish | calm "Hinglish": the blocked alerts line and the shop card; needsYou.test, pic hinglish-whole | PASS |
| 41 | Still works: the message sheet and the queue | whatsapp.test; the sheet and the queue call the same `buildMessage` | PASS |

## After the repairs (30 Dec 2026, 00:35)

The fresh reader read 9de4b6134: 32 PASS, 7 not proven, 2 faults. The builder repaired them in 9a74471cc and 3cab9913f and wrote the new proofs above. Cloud run 52591451232 is green on 3cab9913f: 4,914 unit tests; browser files today-calm, today-calm-pics, quickactions, gym-quick-buttons, alerts-uat, disconnect-shop and today-handled (40 tests). Run 52588546297 before it was red: one real gap (a new gym with a shop order lost its shop card) and two faults of the tests (TF-593).

- Finds 1, 2, 3 and 5: repaired, each with a test.
- Find 4 (2 people to call, 4 enquiries to call): a later card. The old page had the same two numbers.
- Find 6 (the line stays after a message): stays so. The member still has no plan or still owes; only the money or the plan takes the line away.
- Find 7 (one column of buttons at 320 points): stays so. Two buttons of 140 points would cut the names.
- Find 8: design.md and task 2.6 are right now.
- The whole browser test and the desk-and-phone test run at the landing (task 3.3).

## Finds

**1. Serious. "Nobody is waiting for you" can be false when messages, questions or shop orders are not answered.** ui/NeedsYou.tsx, `readParts`: a failed read of plan requests or check-in numbers is remembered (`unread`), but a failed read of member messages or member questions only writes a log line, and shop orders keep their own error (ShopProvider.tsx `refreshOrders`). `markFresh` then says that all is read. A gym opens Today, the messages do not load, a complaint waits, and the page shows a green tick with "Nobody is waiting for you". The older page never said this sentence, so the harm is new. Found in the code, not seen in a run. Repair: count these three lists too, and test each one as calm does for plan requests.

**2. Medium. A brand-new gym sees three zeros** (scenario 29). screens/Today.tsx `Folds`, the "code" row draws `ShopTodayCard` when the gym has no records. The older page had them too.

**3. Medium. English in the Hinglish card** (scenario 40). ui/AlertsHere.tsx `AlertsRow` prints `PUSH_WORDS.blocked`, `.off`, `.on`, `.turnOn` and `NEEDS_WORDS.alertsBlocked` without `t()`. The strip "nobody gets alerts" does the same for its small line and button. "Shop today" (ShopTodayCard.tsx) is English too, in a closed row.

**4. Medium. Two numbers fight.** "2 people to call today" in "Needs you", and "4 Enquiries to call" in "Today in numbers" and on the menu, on the same day (pic busy-opened). The tile also counts the join request and the "add me" request. The older page had this too.

**5. Low. "Nobody stopped coming." can be too strong.** In the first 14 days of a register, members who never checked in are left out (attendance.ts `atRiskList`, `justBegan`). If at least half of the members come, the empty list still says "Nobody stopped coming.", with no word that it is too early for the others.

**6. Low. "Came in" does not go away after the desk wrote to the member.** The lines "came in" and "fees due today" have no check for a sent message, but "plan ends today" has one. The line stays until the plan or the fee is paid, or the day is over.

**7. Low. On a phone 320 wide the 4 quick buttons stand one under the other** (QuickActions.tsx: two of 150 and the gap need 308, the page has 288). "Stopped coming" is then far below the first screen. Worked out from the code, no picture. The older page had the same rule. today-fit-uat looks at 320 only for the AI card.

**8. Papers.** design.md D11 says two columns from 1180; the code uses 820 of the page's own box. Task 2.6 (help and news) is still open.

## What moved, and how to reach it from Today

| Old place on Today | Now | Taps |
| --- | --- | --- |
| AI Assistant card (owner) | Row "AI Assistant". On a computer also the corner button and the menu | 1 to open the row |
| QR poster corner button (phone) | Row "Gym code & QR poster", then "Invite & QR poster" | 2, was 1 |
| Gym code | The closed row shows the code | 0 |
| "Your numbers" | Row "Your numbers" | 1, was a scroll |
| Shop today | Inside "Today in numbers". The closed row does not name the shop. The quick button "Shop orders" opens the shop | 1 |
| Enquiries to call | Line "people to call today" (behind "Show more" on a busy day), the tile, and the menu | 1 or 2 |
| Birthdays | Owner: a line. Front desk: only the tile in "Today in numbers" | 1 or 2 |
| Install card | Last row of "Your gym" | 1 |

Nothing of the older page is lost. No line or button that opens a wrong page was found. The desk still sees what one person owes, and the price of a plan that somebody asks for, as before; no sum of the gym was found for the desk in the code.

Before the landing (31 Dec 2026): two whole runs were red because of the pretend gym server of the browser tests, not because of this change (52810081702 and 52822100047, TF-622). After the repair: the small run 52828636986, 224 of 224 browser tests in 32 files; the quick check 52832571569; the whole big check 52833889389 on commit 49eaf5b4e, all green: all browser tests, unit tests, database tests, watch tests. The same commit then landed. Desk and phone together: 52810678930 (before the repair of the tests), green.

After the landing (31 Dec 2026): a second whole run of the landed page was red (52848042030, TF-625). A real fault of this change: the front desk opens the alert of a join request, signs in with a one-time code, and the PIN question ends before the records are read again. The form then opened in a closed card: nobody saw it, and the page did not scroll. A tap on "Review" showed it (tried on the old page, phone and computer, run 52855362421). Repaired in 00107e4cc. The plan had the state "a form is open when an alert is tapped" (scenario 7), but not the order "the form closes first, the records come after it"; the old test had an answer at once, so 5 of 6 whole runs were green.

| Scenario | Proof | Result |
| --- | --- | --- |
| The PIN question is closed before the records are read | desk-side-parts "TF-625", 8 tests: phone and computer, PIN saved and closed. The old page: all 4 request tests red. The repaired page: 24 of 24 green, each test 3 times (run 52857242036). 12 pictures read | PASS |
| An alert about money, a message, a question, "stopped coming" or the news | the same 8 tests: nothing opens over Today, and the page scrolls | PASS |
| Still works: the pages beside it | desk-side-parts, r1124-see-request, r1189-desk-side, today-jobs, desk-request-parts, each 2 times, green (runs 52854447413 and 52855362421) | PASS |

Quick check of the repair with the setup step (commit cdd399728): 52858367604, green. Four of the new tests were wrong at first (52854894650, TF-627): they waited for a second read that only a request has.

## Every scenario again for the evening of 31 Dec 2026 (47 scenarios)

A fresh reader who did not build this went through every scenario on 3036a9bb2 (whole run 52862353065, green: 1,333 browser tests, 5,074 unit tests of the panel, the database tests). They looked at the tests, the logs and 67 pictures. Result then: 32 PASS, 9 with one part that no test proved, 1 not kept. They also found three faults of order (A, B, C below). All were repaired or tested on the same morning in a4673efc6. This table is for that commit: the whole run 52874849665 (1,347 browser tests, 5,078 unit tests of the panel), green, and the try-out 52872124978, where the new tests ran 3 times each and the tests of A, B and C were red on the page of 3036a9bb2. The step about the answer in words was not reached there: that test stops at its first step on the old page.

The same fresh reader then judged the new tests and pictures on a4673efc6: 14 scenarios, 10 PASS, and in 4 a few words had no proof ("Call later", "Make member" with no internet, "for this gym only", "or form"). Each of the 4 got its test or picture in the try-outs 52880139748 (15 of 15 green, each test 3 times) and 52881252550, on the page of a4673efc6. These last proofs were read by the builder, not by the fresh reader. The better tests land with the next batch of the panel.

Short names: calm = today-calm, rest = today-calm-rest, jobs = today-jobs, parts = desk-side-parts, rows = today-rows-end, told = member-told-right, money = offline-money-said (all .spec.mjs in apps/dashboard/e2e). A row with "new" has a test since this morning.

| Scenario | Proof | Result |
| --- | --- | --- |
| A busy day; a new person first; the number is 5; a line read alone; opens in place; money of today; Visits and Your numbers | calm "a busy day"; the pictures calm-busy | PASS |
| One request, the next step; an alert tapped while a form is open; the person has a plan now | jobs; r1189-desk-side with the real service worker; done-another-way | PASS |
| The person has a plan that starts later | rest (new): the row with "Close the request", no form | PASS |
| The job is done | jobs (plan request, number); rest (new): join, "add me", message, question, shop order, all with no reload | PASS |
| A quiet day; a join request for a later day; no internet; no answer; one list not answered; nobody stopped; no visits written down; a pause at the desk; the front desk; a brand-new gym | calm. "No answer" is a server that refuses; a server that stays silent was not tried | PASS |
| A form that opens late; a late form and another form; two alerts one after the other; an answer in words that comes late | parts (new), phone and computer: "Make member", "Decline"; "Call later" and the question "Did Neha pay online?" in 52880139748 | PASS |
| The records of the gym are not answered (C) | calm (new) | PASS |
| The PIN question is closed early; the last request is answered; the menu and the tab title; the X, Undo and "seen" | parts "TF-625"; r1189-desk-side; bell-a-uat; bell-inbox-uat; calm | PASS |
| Came in with an ended plan; only fees due | calm; rest (new) for the fees | PASS |
| A habit; once a week; two times a week; few check in; first days of a register; freeze or closed days | calm; attendance.test; quietDays.test; desk-lists-and-amounts | PASS |
| Somebody wrote already | calm (the note is on the server); rest (new): tap "Message", open WhatsApp, the member leaves the 3 places | PASS |
| A row stays as it was left, for this person and this gym | calm; rest (new) for the second gym; the choice is kept with the gym's own id (52880139748) | PASS |
| A payment that is not saved | money: "came in" and "fees due today"; new: "plan ends today" | PASS |
| An alert that opens one request, also behind "Show more" | r1124-see-request, parts; rest (new) for "Show more" | PASS |
| The message sheet and the queue in Messages | told; whatsapp.test; rest (new) for "Haven't seen you" | PASS |
| A line from MettleUp; the owner's own buttons and "Try again"; the two corner buttons | r1003-uat, pay-mettleup-uat; gym-quick-buttons; invite-button-uat | PASS |
| Every other page | all other pages' tests; new: 54 pictures of 27 other pages, phone and computer, with the card of now and the card of before the calm page: 53 are the same, byte for byte. The logo page of Settings moves by itself: two pictures with the same card differ too (52872124978). The forms: 24 pictures of 6 forms of other pages (new member, enquiry, expense, plan, renewal, payment), phone and computer, dark and light: all 24 the same, byte for byte (52881252550) | PASS |
| The panel in Hinglish | the lines and their buttons are right (needsYou.test, picture). After a tap, the cards "Plan request" and "Phone number" are in English, as they were before this change | NOT KEPT, open: row F669 |

The faults of order, all repaired here (design D16):
- A. "Make member", then another line before the online payments are known: the form opened in the closed card, nobody saw it.
- B. Two alerts one after the other: the same.
- C. "Nobody is waiting for you" could stand while the gym's own records could not be read. It now says that it could not look, with "Try again".
- A second fresh reader looked at the repair and found one more of the family: an answer in words landed in the closed card. Repaired too.

Seen by the fresh reader in the pictures, for the next batch: the line "plan ends today" of a member whose payment is not saved says "Open their page first", and its button says "Message". The message box repeats the warning before anything is sent, and the older list "Plans to renew" works in the same way. A request of a person whose next plan starts later does not say its first day (old words).

Known and small, left as they are: the line "Could not look" can stay for up to 15 seconds after the next good read; "Try again" shows no sign while it reads.

Not proven: a real gym's page on the live server; that comes with the live step.
