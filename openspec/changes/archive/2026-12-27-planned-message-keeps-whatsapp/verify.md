# Verify: planned-message-keeps-whatsapp (R-1253)

Fresh verifier (did not build it), 25 Dec 2026, 19:45 to 20:15 IST. Commit c29d09e51, GitHub run 51793409350 (second try, green). The big totals of this run: panel unit tests 4285 of 4285, server tests 775 of 775, HQ tests 535 of 535, browser tests green in all three journeys jobs, database checks "RESULT PASS".

"Page test" = a small throw-away test of tonight on the laptop, in %TEMP%/verify2200. It draws the REAL page code of c29d09e51 on a pretend page with a pretend server. It is not a browser: it proves words, buttons and counts, not the look.

"UAT" = assistant-uat.spec "AI Assistant R-1253: a planned message keeps its WhatsApp button ...", job "journeys (3 of 3)", green. "J35d" = messages.spec "J35d R-1253 ...", job "journeys (2 of 3)", green. Unit tests: messages.test 32, sendQueue.test 19, planExecute.test 40, permissions.test 16, all green. Pictures assistant-r1253-01 to 05 were looked at tonight. "msg.vt.tsx" is a page test of tonight.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | a message for later | PASS | assistant-uat.spec R-1235: "Goes out 18 Oct 2026, 8:00 am to 1 in the app." |
| 2 | members without the app | PASS | R-1235: the button and the words; planExecute.test "R-1235 D ...": a group adds "on this phone or computer only", everyone does not |
| 3 | still works: message sent now (alarms) | PASS | R-1235: "Sent to 1 in the app." |
| 4 | the page was reloaded | PASS | UAT; pictures 01 ("1 without the app: send on WhatsApp") and 02 ("1 of 1: Ravi Jain", the words typed in) |
| 5 | planned on the Messages page | PASS | J35d (written on the page, reloaded, button there) with UAT (a waiting message); the list does not know where a message was written |
| 6 | the next day | PASS | UAT "Went out this morning"; picture 04 |
| 7 | an old message | PASS | UAT: "Eight days old" has none; messages.test: 7 days yes, one moment later no |
| 8 | no member without the app | PASS | UAT, last step: the last member gets the app, the button goes |
| 9 | all members without the app | PASS | sendQueue.test: full numbers only, a shared number once. msg.vt.tsx: nobody has the app, 4 members, two on one number, one without a full number: "2 without the app: send on WhatsApp" |
| 10 | a member joined or left since | PASS | messages.test: one who joined counts. msg.vt.tsx: Asha left, New One joined: the button counts 2, and the list holds Bina and New One, not Asha |
| 11 | a member got the app since | PASS | UAT, last step |
| 12 | message cancelled | PASS | UAT: the count of the button is 0 at once; picture 01: the cancelled one has none |
| 13 | already sent on WhatsApp | PASS | From the list: UAT and picture 03. From the card: msg.vt.tsx: "Done" in the list of the card, then a new load of the page: "1 of 1 done on WhatsApp. This counts only what was sent from this phone or computer." |
| 14 | another phone does not know who is done | PASS | The done note is only in this browser (sendQueue.test); without it the line says "0 of 1 done ..." (picture 04) |
| 15 | the same words again next week | PASS | sendQueue.test "a message on the server has its own list; the same words on another day have another" |
| 16 | many personal messages in between | PASS | sendQueue.test "R-1253: keeps a message for 40 days; 25 personal lists ..." |
| 17 | cancelled, and the assistant's card is still there | PASS | UAT; picture 05: the sentence, no WhatsApp button |
| 18 | members without a full mobile number | PASS | planExecute.test: the card promises none. msg.vt.tsx: the only member has no full number: the message is in the list, with no button |
| 19 | offline | PASS | msg.vt.tsx: the internet drops and the next look fails: the button stays and opens the list ("1 of 1: Bina"); after a reload without internet the message is not shown |
| 20 | the desk and the trainer | PASS | permissions.test "is the owner’s page: staff cannot open it"; r526-uat R526-3 (desk). perm.vt.tsx: a trainer has the role "staff" and may not open /messages |
| 21 | a group on the same browser | PASS | J35d; UAT: a member who left is not counted |
| 22 | a group member got the app since | PASS | In the list: UAT, last step. On the card: msg.vt.tsx: Bina has the app now, the group’s card still says "1 without the app: send on WhatsApp"; the same card to everyone has no button |
| 23 | a group with one app member | PASS | J35d: total less 1; messages.test, the same with the mark of 0198 |
| 24 | the answer to the send was lost | PASS | sendQueue.test "a lost answer keeps the note ..."; messages.test "after a lost answer the group is found ..." |
| 25 | the send was refused | PASS | sendQueue.test: a refusal leaves no note |
| 26 | a group on another phone | PASS | UAT; picture 04: no button, the sentence is there |
| 27 | still works: write and send on the Messages page | PASS | messages.spec J35 |
| 28 | still works: take back a message | PASS | uat_shop_orders.sql "3i gone from the inbox" and "3j still on the Sent list, marked" (RESULT PASS, 66 checks); UAT: the list says "Cancelled" |
| 29 | still works: WhatsApp list of personal messages | PASS | sendQueue.test ("Plan ending" half done, a wish in between, the 2 stay done); J35: the list opens at the first one not done |
| 30 | still works: message language | PASS | sendQueue.test: Hindi is kept for the gym; J35: the choice is still pressed after a reload |
| 31 | still works: message sent now | PASS | R-1235: "Sent to 1 in the app. 1 member without the app is ready on WhatsApp." |
| 32 | still works: other tasks of the assistant | PASS | planExecute.test: a double tap is done once, a retry saves no step twice; assistant-uat.spec: one credit for one task |
| 33 | still works: WhatsApp button on the assistant's card | PASS | The button before (UAT) and after (R-1235) sending, with the same count. msg.vt.tsx: the WhatsApp text from the card is "*Closed on Sunday*", the words, "– Pretend Gym" |
| 34 | still works: praise from Training progress | PASS | UAT and picture 04: "Praise for one member" has no button and no line |
| 35 | still works: demo gym | PASS | J35d runs in the demo gym: the list loads, the button is there |

Seen on the way, small: for the short moment in which the card reads who has the app, its button counts every member (2 in place of 1 in msg.vt.tsx). It corrects itself when the answer comes. On slow internet a quick tap could open a list with members who have the app.

The finds of review.md: all are answered in the code of c29d09e51, except one that the review itself leaves open: a group announcement sent now that reached 1 app member looks like praise, so another phone says nothing for it. The line for the owners (tasks.md 5.1) is not in ADMIN_NEWS of 25 Dec.

LIVE LATER (tasks.md 5.2, not a scenario): after the deploy, plan a message for the next day in the test gym, reload, and take a picture of the button.

Counts: 35 PASS, 0 NOT PROVEN, 0 FAIL, 0 LIVE LATER.

## Live

27 Dec 2026, about 01:07 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): The words "{n} without the app: send on WhatsApp" are in the live panel file. The live list "Sent in the app" of the test gym was read: its four messages are older than 7 days, so no button shows, as the plan says. Not seen live: the button itself; no message was planned, because writes on the live panel are closed. The line in the owners' news was forgotten in that deploy; it stands in the next panel change (R-1329, commit cd5dde623).
