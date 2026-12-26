# Verify: today-rows-end (R-1311)

Fresh verifier (did not build it), 26 and 27 Dec 2026. Two runs:

- Run A: GitHub run 51966961749, commit 4cf53c3a1, the whole set. Panel unit tests 4654 of 4654, server tests 829 of 829, HQ tests 573 of 573 (all three in the job "panel"). Browser tests: journeys 1: 377 green; journeys 2: 375 green, 2 red; journeys 3: 376 green, 1 skipped. The 2 red ones are both in gym-quick-buttons.spec.mjs, a test of another change.
- Run B: GitHub run 51994882426, a try-out, commit e8e768d92 (= 79e251efb of next-panel plus one workflow file). 75 of 75 browser tests (today-rows-end, member-told-right, desk-day-fixes) and 23 of 23 unit tests (needsYou, messageMarks) are green.

Run B has what came after run A: "Call later" opens with no date filled in (1fa131d2a), today's date picked by hand is refused, and new test steps. Rows 1, 6, 7, 15, 21, 22, 23 and 25 are judged on run B. The other rows were read in run A; their tests in the two "rows" and "told" files are green in run B too. The whole set has not run on 79e251efb.

"rows" = e2e/today-rows-end.spec.mjs (phone and computer). "told" = e2e/member-told-right.spec.mjs. Both are under apps/dashboard. Unit tests are in apps/dashboard/test/crm. Each test that is named here is green in the log. Pictures: rows-end-*.png of an earlier run; "new picture" = from run B. There is no picture of the order of the lists.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | Call later takes the row away until that day | PASS | Run B, rows "a join request: call later, undo, back on its day, decline": the row goes, the other row stays, the bar says "Neha Singh is back on Today on 20 Oct 2026." with "Undo", the server has 2026-10-20. After "Tomorrow" she stands in Enquiries under "Later", and the person of today does not. The box opens with no date; "Save date" says "Pick a date." (new picture 2). Picture 3: one row, "1 online join request to review" |
| 2 | Undo brings the row back | PASS | The same test: a tap on "Undo" in the bar, the row is on Today, the server has today's date again. The code of "Undo" is not in 1fa131d2a |
| 3 | The day comes | PASS | The same test: "Tomorrow" is picked, the clock goes to 18 Oct, the row is back and "Needs you" goes from 1 to "2 online join requests to review". selfJoin.test.ts "its day is today, past or empty" |
| 4 | Decline from the row | PASS | The same test: "Decline Ravi's request?" opens, a reason is picked, the end screen shows, the request is closed on the server. Picture 4: three reasons and "Ravi gets a kind message". Picture 10: "Pooja has paid ₹1,500" and the tick "I gave ₹1,500 back to Pooja". The words of the WhatsApp message are tested on the same box from Enquiries: r978-uat "Decline a paid join request" |
| 5 | Money came in for a request with a later day | PASS | "The person says that it is paid": rows "a request with a later day and an online payment": day 25 Oct, the row is on Today with "Approve" and without "Call later"; the unpaid one is away. Picture 9: "₹1,500 paid by UPI, they say". "Is paid": proven in parts: selfJoin.test.ts (money in: the row stands), joinPay.test.ts (a paid payment gives "Approve"), joinpay-uat ("Paid online" on Today, one tap Approve) |
| 6 | The online payments cannot be read | PASS | Run B, rows "a request with a later day and an online payment": both rows with a later day show. "Decline" and then "Call later" each say "Could not check their online payment. Check your internet and try again." and open nothing; the day on the server stays. Picture 8 shows the words |
| 7 | Another desk answered it meanwhile | PASS | Run B, rows "a join request: call later ...": the box is open, the request is closed on the server, "In 3 days" is tapped: the box says "Another desk already approved or declined this request." (new picture 11), and the server keeps the old day and the closed state |
| 8 | A free trial that still runs | PASS | rows "always on Today": the trial until 19 Oct is on Today with a later day, and has no "Call later" and no "Decline"; the ended trial has them. Picture 5: "Let them in until 19 Oct 2026" with "Make member" only; "Trial ended on 16 Oct 2026" with both buttons |
| 9 | No internet | PASS | rows "a join request: call later ...": with no internet "Make member", "Call later" and "Decline" are all off, and on again when it is back |
| 10 | Two people to call | PASS | rows "how many people to call today": one of 14 Oct and one of today give "2 people to call today"; a tap shows both names in Enquiries and not the one of 22 Oct. The front desk sees the same line. Picture 6: the same number |
| 11 | Requests that have their own line | PASS | The same test: the join request of today is in "1 online join request to review" and not in the 2. The request to be added: needsYou.test.ts "people to call today" |
| 12 | A person with no number | PASS | The same browser test (a chat visitor with no number is not in the 2) and the same unit test |
| 13 | Nobody to call | PASS | The same browser test: no such line before the enquiries come. needsYou.test.ts: 0 gives no line |
| 14 | Some are left | PASS | told "F592: Messages to send counts who is left": first "3 plans end in the next 7 days", one gets the plan ending message, then "2 more members to remind before their plan ends" (new picture: the same words) |
| 15 | Nobody is left | PASS | Run B, told "F592: Messages to send counts who is left": all three have the plan ending message: no line. After 3 days "3 plans end in the next 7 days" is back; at that point two of the three had the message and the third had no number |
| 16 | Only members without a number are left | PASS | The same test: two have the note, the third has no number: no line |
| 17 | A message about another thing | PASS | The same test: a member with a note of the kind "other" (an empty chat, or a notice to the whole gym) is still in the 2. Fees: messageMarks.test.ts "only the same ready message of the last 3 days" |
| 18 | Yesterday's person stands last | PASS | The same test, with notes of yesterday: in both lists the people with a note stand after the others. The note under the name on Today: told "one desk opens WhatsApp, the other desk reads the line on Today"; the word "yesterday": messageMarks.test.ts |
| 19 | No row moves under the finger | PASS | The same test: a tap on "Message", the order stays; 5 minutes later, with no touch, the order changes. The note after a tap: told "a plain Message tap on Today and on Visits" |
| 20 | Notes that come late | PASS | told "F592: notes that come late move no row after the desk touched the page": the notes are held back, the desk scrolls, the notes come, the order is the same |
| 21 | still works: an alert opens its request | PASS | Run B, rows "always on Today": the alert of a request of 25 Oct opens "Membership request" and the row is drawn; after "Call later", "In 3 days" the row goes and the server has 2026-10-20. Neighbour: r1124-see-request, green in run A |
| 22 | still works: the number on the bell and the sound | NOT PROVEN | Proven in run B, rows "how many people to call today": the bell, the badge on Today and the tab title are the same before and after two people become due. Missing: "nothing rings". The test writes down each sound, but alerts are not turned on in it (new picture 6 shows "Turn on alerts"), and without them the panel never plays a sound (`notify` in ui/NeedsYou.tsx stops first). So this step cannot fail. Needed: alerts turned on in the test, and one real alert that does ring, to show that the test can hear. By reading, the line is made apart from the sound |
| 23 | still works: the follow-up day in Enquiries | PASS | Run B, rows "a join request: call later ...": "Follow-up date" in Enquiries opens the box with "Tap a day to save it, or pick a date and tap Save date." and no word of Today; it holds the saved day (18 Oct), and a new day is saved, two times. Neighbour: desk-day-fixes "after a call" (the same box), green in run B |
| 24 | still works: the automatic birthday wish | PASS | Neighbour r608-uat, green: with the wish on, only the member who does not get it counts ("1 member gets no automatic birthday wish today"); when all get it, there is no birthday line |
| 25 | still works: the demo gym | PASS | Run B, told "the demo gym": on Today the lines of "Messages to send" have the old words; after a tap on "Message" and coming back, the lines and the order of the people are the same, there is no "more" line, and nothing is read or written. Neighbour: launch-uat U1, green in run A |

## The finds of review.md in the code

First review:
- 1, 2: in the code (the alert gives its id before the row is looked for; the id is forgotten after "Call later"), tested in row 21.
- 3, 9: in the code (only the same message counts; no full number does not keep the line), tested in rows 14, 16 and 17.
- 4: in the code (rows show, both buttons read the payments first), tested for both buttons (row 6).
- 5, 6: in the code (no new order within 1 minute after a touch), tested in rows 19 and 20.
- 7: not taken, as written. The neighbour "the list one by one ... skips nobody because of a line" is green.
- 8: in the code (no number is not counted), tested. The menu number is larger, as written: picture 6 shows 4 on Enquiries, and 2 + 1 in "Needs you".
- 10: a limit, as written.
- 11: in the code, tested in row 7.
- 12: done, but for the sound in row 22.

Second review: 1 is in the code and tested (picture 10: "Pooja has just paid online. Check the payment before you decline."; nobody is declined). 2, 3 and 6 are repaired in the browser test. 4 and 5 are in the code; no test has these two cases.

## Seen on the way (small, no scenario)

- When the payments cannot be read, the row still says "₹1,500 to pay at the desk · Not paid yet" (picture 8), though the panel does not know it. "Make member" does not read the payments first in this state, as "Call later" and "Decline" do. The words and "Make member" are older than this change.
- Repaired: "Call later" with today's date picked by hand closed the box and changed nothing. Now the box stays and says "Pick a day after today." (run B, rows "a join request: call later ..."). The follow-up day in Enquiries still takes today's date, by reading.
- The new lines in needsYou.test.ts (the people to call are no item) use a list that has no enquiries in it, so they prove little. The proof of the counts is the browser test in row 22.

Counts: 24 PASS, 1 NOT PROVEN (row 22, only the words "nothing rings"), 0 FAIL, 0 LIVE LATER.
