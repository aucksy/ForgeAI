# Verify: web-rows-go-with-the-gym (R-1254)

Who and when: a fresh agent that built none of this, 27 Dec 2026, 01:00 to 01:25 IST.
Run: 51992107200 on 1858c43ed, all test jobs green, no server test skipped. The card names the older run 51879995802 on 84c74adf7 (also green).
PASS = I read what the test asserts, it asserts the WHEN and the THEN, and I saw its pass line in the log. NOT PROVEN = a part of the THEN or WHEN has no cloud test. It does not mean broken: "my try" says what I saw on a copy of the server files on this laptop, with made-up data. I opened no picture.

Short names: **server** = `deploy/hq/hq.test.mjs`; **pay** = `deploy/panel/removeTestMember.test.mjs`; **screen** = `apps/dashboard/e2e/hq-delete-uat.spec.mjs` (2 tests, real HQ page, pretend server, 360 x 800); **0201** = `supabase/tests/0201_deleted_gym_payments_stay.sql` (RESULT PASS, 25 checks); **0027** = `supabase/tests/0027_hq_actions.sql` (RESULT PASS, 64 checks).

| # | Scenario (exact title) | Proof: the test and what it asserts | Result |
|---|---|---|---|
| 1 | a gym with online payment is deleted | server, "R-1254: the web database is part of deleting a gym": two gyms with a row in each of the 11 tables; after the delete none of the first gym is left, and nothing is unfinished. server, "R-1254: HQ says what is done, what is kept and what is not finished": the full sentence, with "Now tell the gym it is done." | PASS |
| 2 | feedback and the website form keep their own time | server, the first test of row 1: the message and the form are still there after the delete. server, "still works: the nightly clean-up: feedback after 1 year, ...": a message of 366 days goes, one of 60 days stays | PASS |
| 3 | a website form marked "won" | server, "R-1254: a website form marked "won" goes off "won" with its gym; ...". The first reading found that HQ wrote the mark only on a "New" or "Called" form. Repaired (d13ec0f3a): each form gets the mark at any status, and the mark stays when the note is written again. server, "R-1254: a gym made from a form is found by its form at any status, also after the note is written again" (red on the old code), run 52000534901 (27 Dec 2026). Not live yet: it needs the next HQ update | PASS |
| 4 | a payment is reported while its request goes | pay, "R-1254: a payment that is reported while its request goes leaves no row; a live request is paid as before": the request is read, then deleted, then reported; no mark is written | PASS |
| 5 | still works: paying the gym online | pay, the same test (a request that is there becomes paid, one mark); `deploy/panel/payAngles.test.mjs`, "W-08 double tap on Pay: ..." and "W-09 webhook twice, late and out of order: ...": paid one time | PASS |
| 6 | still works: a second gym's form | server, the "won" test of row 3: the form of the other gym, and one with no gym code, stay "won" | PASS |
| 7 | a table is not there yet | server, "R-1254: a table that is not there yet does not stop the others": two tables are taken away; the rows of the 9 others go | PASS |
| 8 | a new table without a rule | server, "R-1254: each table of the web database with a gym in it has a rule": the reader gets a made-up table and a late gym column, and names both with their file; run 52000534901 (27 Dec 2026) | PASS |
| 9 | still works: a gym with no online payment | server, "R-1254: still works: a gym with no row in the web database is deleted as before, and nothing is unfinished"; run 52000534901 (27 Dec 2026) | PASS |
| 10 | still works: a second gym's rows | server, the first test of row 1: one row of the other gym stays in each of the 11 tables. 0201, checks 4rows and 5rows: in the main database every row of the other gym is the same, letter for letter | PASS |
| 11 | still works: a refused delete | server, "R-1254: a refused delete touches no web row": wrong code; all web rows stay; the Log gets the line of a refused delete. 0201, check 1: nothing is copied and the payment is still there. 0027, "9 call first": refused with no call. The server handles each refusal of the database in the same way | PASS |
| 12 | still works: the pictures of the gym | server, "delete a gym: the pictures it returns are removed from Storage with the HQ key". 0027, "9 only its own file": a picture that another gym uses stays | PASS |
| 13 | still works: deleting one member | pay, "removes only the removed person's rows at that test gym": 3 rows of that person go; another member and another gym stay. pay, "a real gym, a desk key or a bad key deletes nothing" | PASS |
| 14 | the web database does not answer after the main delete | server, "R-1254: the web part fails, HQ knows it, and the second try finishes it": the last table refuses; all rows are still there, the Log has a line with the gym's name. screen, "R-1254 HQ deletes a gym: rows are left in the web database; ...": the words on the page | PASS |
| 15 | the answer of the main delete gets lost, and the gym is gone | server, "R-1254: a lost answer is not a refusal: ...": the web rows go, the Log has its own line, and HQ says that the pictures were not checked | PASS |
| 16 | the answer of the main delete gets lost, and the gym is there | server, "R-1254: a lost answer is not a refusal: ...": the gym is there, and also the list that cannot be read: "not sure", no row touched, no line "refused", and the words "Load this page again before you try once more"; run 52000534901 (27 Dec 2026) | PASS |
| 17 | a delete is tried again | server, the test of row 14: the second try deletes the rows, and the Log has the line. screen, the test of row 14: after "Finish the delete" the card is gone | PASS |
| 18 | the button is pressed two times | server, the test of row 14: the next press also answers "ok", with 0 rows, and the other gym's rows stay | PASS |
| 19 | the gym is still there | server, "R-1254: the web part is refused for a gym that lives, an open request and an old sign-in": open, cancelled, for one member, done but the gym lives, and an unknown request: each refused, all rows stay | PASS |
| 20 | the sign-in is older than 15 minutes | screen, "R-1254 HQ signed in too long ago: ...": the sentence, the button "Sign in again" with the way back to this page, and the request still stands there; 3 times green, picture r1254-06 read; run 52000534901 (27 Dec 2026) | PASS |
| 21 | the web database cannot be read | screen, "R-1254 HQ cannot look in the web database: ...": the exact sentence, and the request is still there. server, the test of row 14: the list comes, with "could not look" | PASS |
| 22 | still works: erasing one member by request | 0027, check 10: the call comes first, then the step "done" works. server, the test of row 14: a request for one member is never on the list of unfinished ones | PASS |
| 23 | a gym that paid is deleted | 0201, checks 2answer, 2plans, 2days, 2note, 2credits: also the name of the gym on each of the four payments, and the day of the credit pack; run 52000534901 (27 Dec 2026). A credit pack has no reference and no way of paying of its own: they stand in the note that HQ typed | PASS |
| 24 | paid on 31 March, confirmed on 2 April | 0201, check 2days: both days are there | PASS |
| 25 | a plan that HQ set by hand | 0201, check 2byhand: day, plan and reason, no amount | PASS |
| 26 | the database is not ready | server, the test of row 11, second part, with the exact sentence "The database is not ready for this. Nothing was deleted."; run 52000534901 (27 Dec 2026) | PASS |
| 27 | a note about a payment | `apps/hq/test/logic.test.mjs`, "every refusal has plain words; ...": the words "No names, please." stand under the note of "Add AI credits" in the file of the page; run 52000534901 (27 Dec 2026) | PASS |
| 28 | a gym that never paid is deleted | 0201, check 5never: the three counts are 0. server, the words test of row 1: with nothing kept, the full sentence has no word about payments | PASS |
| 29 | a payment that HQ refused, and free credits | 0201, checks 2plans and 2credits: the full lists have no refused payment and no free credits | PASS |
| 30 | an app asks for the kept payments | 0201, checks 6table, 6rls, 6call: an app and a signed-in person have no right on the table and none on the delete | PASS |
| 31 | still works: paying MettleUp | `supabase/tests/0060_pay_mettleup.sql` (RESULT PASS, 47 checks): sent, confirmed, plan and end date. `supabase/tests/0063_gym_checkout.sql` (RESULT PASS, 38 checks): paid once, with a numbered receipt | PASS |

Count: 31 scenarios: 31 PASS, 0 NOT PROVEN, 0 FAIL. (First reading: 23, 7 and 1.)

## Sentences of the spec that are not (fully) true in the code

- Row 3: was true only for a form "New" or "Called". Repaired in d13ec0f3a (each form gets the mark, and the mark stays), on main since 27 Dec 2026. It is live only after the next HQ update.
- "HQ MUST delete every row of the gym in the web database": two marks that hang on a payment request ("I have paid" and the short hold of a link) have no guard like row 4. One that is written in the same second as the delete can stay, and the card does not see it. It holds a request number and a time, no person.
- "MUST show it until it is finished": the card and the button look only at the 50 newest closed requests. This is a known gap in `design.md`, part 7, but the spec does not say it.
- Row 23: "each stays with ... the reference, the way of paying". A credit pack has neither of its own; they stand only in the note that HQ typed.

## Live

- Database file 0201 is live since 25 Dec 2026, 22:11 IST.
- HQ version c39399e5 is live since 26 Dec 2026, 21:48 IST, from commit d76034db1.
- Checked with git: d76034db1 holds the code of this change. The server, page, payment and database files of the change and their tests are the same, letter for letter, in d76034db1 and in 1858c43ed, the commit of the run.

I took the two live times from the chat that asked for this paper. I asked no live server.

## Not proven / not seen

- Rows 3, 8, 9, 16, 20, 23, 26 and 27: repaired or proven on 27 Dec 2026, see each row. The repair of row 3 waits for the next HQ update.
- Task 5.5 is open: a live look at "Delete requests", and the delete of one of our own test gyms.
- Not looked: how many website forms are "won" today without the mark of row 3.
- I opened no picture of the two screen tests.
