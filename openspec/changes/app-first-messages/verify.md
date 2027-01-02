# Verify: app-first-messages (F687, R-1438)

Date: 2 January 2027. Fresh reader, who did not build it. Build: f668343f3; its line numbers are those of that commit. The rows that name run 53280559566 or 53278826076, or a phone that was off, have the line numbers of 8dfe6c0d9.

| Run | What | Commit |
|---|---|---|
| 53269177980 | Pages: type check, 5,300 panel tests, 903 server tests, 303 browser tests | f668343f3 |
| 53261407152 | Database: red without 0242, 132 checks with it, two desks at one moment, the undo, every database test | 3e11572d6 (0242 and its test are the same files as in this folder) |
| 53280559566 | Pages again, after the repair of the finds: type check, unit tests, 903 server tests, 308 browser tests, all green | 8dfe6c0d9 |
| 53282100863 | Pages once more, after the second look of the reader: type check, unit tests, 942 server tests (39 of them for the pop-up sender), 308 browser tests, all green | 79e3cf8df |
| 53278826076 | Phone again: the tap on the pop-up, and pop-ups off | 068b8b78b |
| 53268290467, 53271274237 | Phone: one fee message, locked phone and inbox | cfe334f27 |

**102 PASS, 0 NOT PROVEN, 0 FAIL. Total 102.** The fresh reader gave 90 PASS, 10 NOT PROVEN and 1 FAIL of 101. The builder repaired the finds. The same reader judged the changed rows again on 2 January: all PASS but 2 (pop-ups switched off; a phone that was off). For the first, the scenario now names the known limit of the preview; for the second, a test now reads the 6 hours for Android. These two repairs came after the reader's second look; run 53282100863 is green with them. No scenario waits for the live day; the one real send and the iPhone inbox (tasks 5.3 and 4.6) are still open.

Short names: e2e = apps/dashboard/e2e/app-first-messages.spec.mjs; buttons = member-page-buttons.spec.mjs beside it; sql = supabase/tests/0242_app_first_messages.sql; *.test = apps/dashboard/test/crm/. Pictures: the artifacts of the pages run (f687-…) and of the phone runs (u1438-…). Each picture named here was opened.


## Personal messages of the gym go on WhatsApp (today)

| Scenario | Result | Proof |
|---|---|---|
| the server of before | PASS | e2e:148 (all 4 on WhatsApp, no "Message all", no tabs, no line, mark saved); the older page tests ran on the server without 0242 |

## A list goes to the app first

| Scenario | Result | Proof |
|---|---|---|
| twenty-four members with dues | PASS | e2e:172; picture list-ready: 18, 4, 2 and both buttons |
| see who | PASS | e2e:190 (run 53280559566): 8 names, the label "Show all 18", then 18 names, and the reasons (picture list-open-rows) |
| after the send | PASS | e2e:208 ("Sending…", then the page); picture list-sent: WhatsApp is the green main button |
| WhatsApp starts with the others | PASS | e2e:225 walks the list: exactly the 4 others |
| the send leaves out today's automatic reminder | PASS | e2e:233: the call holds the 18 ids only |
| only automatic reminders are left | PASS | e2e:242; picture list-only-automatic: open row, "Send to these 3 on WhatsApp", only "Done" in the bar |
| WhatsApp to members the app reaches | PASS | e2e:256 (18 before and after, then the 2); who is left out: appNotice.test:100, e2e:334 (paid), e2e:477 (not saved) |
| a second desk an hour later | PASS | e2e:276: 18 told, "Sent today", WhatsApp has the other 4 |
| more than 1,000 members | PASS | e2e:291 (1,000 asked, then 200, nobody twice); picture list-first-1000 |
| nobody needs it | PASS | e2e:309 (told, automatic, later: words, reasons, no send button); noticePage.test:74 |
| the small demo on this device | PASS | e2e:809: WhatsApp list, no fault line, no question to the server |
| nobody has the app | PASS | e2e:341: the sentence, and "WhatsApp all 3, one by one" |
| a member with only personal training | PASS | sql:359 2onlyPack: the words name the last day of the pack |
| the page stood open over midnight | PASS | e2e:353 (only the other member gets it); picture list-over-midnight |
| a birthday list of yesterday | PASS | e2e:368 (run 53280559566): the day changes under the open page; the send gives nobody, the page looks again and says "This message does not fit today" (picture list-birthday-of-yesterday). The state for birthday and for "years with us" on a wrong day: sql:369, sql:412 |
| birthdays and expired members | PASS | e2e:367: "Plan ended · 2 members" and "Birthday wish · 1 member" |

## "Gets it in the app" is true

| Scenario | Result | Proof |
|---|---|---|
| no app, or left the gym in the app | PASS | sql:275 1states (noapp, left = no_app); the row and the reason: e2e:190 |
| a number that was not verified | PASS | sql:275 1states: typed = no_app; a no_app person gets nothing: sql:420 3sent |
| one number for two people | PASS | sql:275 share1, share2 = no_app; sql:295 pair1, pair2 = no_app |
| a member with an unsure shared number | PASS | sql:275 dad = app, son = no_app; sql:420 and sql:429: nothing for the son in the father's app |
| an archived member with dues | PASS | sql:275 arch = archived; row WhatsApp: appNotice.test:34; the words: appNotice.test:80 |
| pop-ups off, or an iPhone | PASS | sql:275 nopush = no_popup (an iPhone also has no address on the server); row and reason: e2e:190, picture list-open-rows |
| pop-ups switched off after the last opening of the app | PASS | Phone run 53278826076: pop-ups off in the phone's settings, the same push shows no pop-up, and the inbox has the message (picture u1438-04). The 7 days: sql:275 (8 days = not_seen). The result says only "Sent to 18 members in the app.": e2e:208. The preview that is not true for this member is written in the scenario as a known limit |
| the app was not opened for 7 days | PASS | sql:275 old = not_seen; row and reason: e2e:190, picture list-open-rows |
| a second phone | PASS | sql:423 3lines (two lines, one number), sql:426 (4 addresses for 3 persons), sql:453 "1 of 1" |
| something changed between the look and the send | PASS | e2e:381 (name, reason, row WhatsApp now 3); the states are worked out again in the send: sql:420, sql:467 |

## Nobody is told twice

| Scenario | Result | Proof |
|---|---|---|
| the automatic reminder of this morning | PASS | appSends.test:163 (60 days, the same as the phone's own rule); group and reason: appNotice.test:38, :80 |
| an automatic fee reminder | PASS | e2e:395: left out, with the reason, and not in the send |
| two automatic reminders on one day | PASS | appSends.test:163 (birthday and fee on one day, against the phone's rule); appNotice.test:38 |
| the reminder settings were not read | PASS | e2e:407; picture list-no-reminder-settings: words, "Try again", WhatsApp, no app button |
| gym pop-ups off, reminders on | PASS | e2e:459 (run 53280559566): row WhatsApp, and the line stands in the one-by-one page before the tap (picture queue-app-sends-too). Round 5 (53279242379) was red here: for a fee the line never showed; repaired in 8dfe6c0d9 (appSends.test) |
| told an hour ago by somebody else | PASS | e2e:426; new phone: sql:436 3toldNewPhone; another sender: sql:434 |
| a double tap | PASS | e2e:440: one message, one once key; sql:432 |
| the answer is lost | PASS | e2e:450: the same key, the first result, one message |
| two desks at the same moment | PASS | app_first_race.sh, 5 rounds: one message, 2 lines, the second answer is "told"; the page for told: e2e:276 |
| the page was closed during the send | PASS | The line needs only the saved message: e2e:671 (sent outside this page, shown when it opens again); sql:440 |

## A fee message keeps the amount off the locked phone

| Scenario | Result | Proof |
|---|---|---|
| the locked phone | PASS | Picture u1438-01 and "CHECK OK … no amount" in both phone runs; sql:426. The phone's own 15-minute look uses the title only: noticeAlertWords.test.ts (8 tests) and noticeAlerts.test.ts (13 tests), green in CI 53249893994; this change does not touch that code |
| inside the app | PASS | Phone run 53278826076: a tap on the pop-up with the app closed opens the inbox with ₹1,500 (picture u1438-03); UPI ID: sql:427 |
| the amount changed after the page opened | PASS | sql:467 4changedBetween: look ₹1,500, message ₹1,000 |
| money that is not due yet | PASS | e2e:470 (run 53280559566): the list and the message both say ₹1,500, never ₹4,500. Server: sql:301, sql:327 |
| paid online, no receipt yet | PASS | sql:275 online = paid; the words "No fee is due": appNotice.test:80 |
| the desk agreed a later day | PASS | List: sql:275 and e2e:309 ("Pays by 27 Oct"); single: sql:316 2feesLater |
| the message of somebody who paid since | PASS | sql:472 4paid, sql:474 4cancelled: the exact words |
| a part was paid, or a new plan started | PASS | sql:470 4partPaid, sql:477 4newPlan: out of date, seen, old amount gone |
| the gym changed its UPI ID | PASS | sql:509 4upi and sql:510: the exact words, with no UPI ID |
| one plan is due now and one later | PASS | sql:326 2nowAndLater: ₹1,500 |
| the desk set "remind later" | PASS | sql:275 snooze = snoozed with the day; sql:323 2snoozed has no day; the reason: appNotice.test:80 |
| "remind later" on one of two plans | PASS | sql:275 snooze1 = app; sql:325 2oneNote: ₹2,000, all that is due |
| a phone that was off | PASS | After 24 hours: sql:498 4dayOld (no ring, still not read). After 6 hours: the push is thrown away at Google (deploy/hq/push.js:51, :121; read for Android in deploy/hq/push.test.mjs, "a message is data-only", run 53282100863); the message itself is quiet after the payment: sql:472 4paid |
| a phone that was off for less than 6 hours | PASS | A known limit, written in the plan and in row F693: the push has no amount (u1438-01, phone runs), it lives 6 hours (deploy/hq/push.js:51), and the message in the app then says "No fee is due now. Thank you.": sql:472 4paid |
| the member paid | PASS | e2e:324; picture list-no-fee-is-due; sql:275 paid |
| a payment waits on this device | PASS | e2e:469 (left out of the send, with the reason, no WhatsApp); plan messages: appNotice.test:29; one member: onePage.test:40 |
| old words go away | PASS | sql:644 (91 days yes, 89 days no, gym on hold), :641 left, :653 under 18, :656 deleted, :658 taken back; "1 of 1" stays: sql:457 |

## A gym is warned, not stopped

| Scenario | Result | Proof |
|---|---|---|
| a list of twenty-four | PASS | sql:561 and sql:563: after 12 lists the owner's message and his 2 personal places are free; messages.test:287 |
| the eleventh list of the day | PASS | sql:560 6twelveLists: 12 lists, each rings |
| the owner still has a place | PASS | sql:561 6closed: after 12 lists "Gym closed" rings |
| the fifth message of the day | PASS | sql:552-560: after 4 messages of the owner the fee list rings |
| a third single message to one member | PASS | sql:578 6thirdSingle rings; sql:579 the places stay; the warning before the tap: e2e:516 |
| the warning | PASS | e2e:488; picture list-warning: 5, 18, and the orange main button |
| one message is no reason to warn | PASS | e2e:499 |
| what the warning counts | PASS | sql:596 6got: 2, 1 and 0 |
| the warning never stops a send | PASS | e2e:506: one tap, 18 sent; sql:600 |
| the warning on the page of one member | PASS | e2e:516; picture one-warning |
| the safety stop | PASS | e2e:527 (list, open page, one member); sql:614, sql:615 TOO_MANY for both |
| still works: the owner's own personal messages | PASS | sql:563 6personal: after 3 of these messages his 2 go out; sql:579: 50 counted without them |

## One member gets the same order

| Scenario | Result | Proof |
|---|---|---|
| a member with the app | PASS | e2e:559; picture one-ready |
| a member without the app | PASS | e2e:578: no tabs, one line with the reason |
| a changed text | PASS | e2e:588 (words changed, title fixed); the member reads them: sql:524 |
| a member who may not need it | PASS | e2e:598 (automatic reminder); paid and renewed: onePage.test:33 |
| words that are too long for the app | PASS | e2e:609; picture one-too-long: "Take out 12 letters" |
| the server is slow | PASS | e2e:623; picture one-slow-server; the page stays on WhatsApp when the tabs come |
| another kind of message | PASS | e2e:643; picture one-another-kind: grey box, button off |
| no mobile number | PASS | e2e:658: the same sentence as before |
| own words to a list | PASS | sql:525 5ownWordsList: INVALID |

## The team sees who was told

| Scenario | Result | Proof |
|---|---|---|
| the other person at the desk | PASS | e2e:671 (after 5 minutes, and when the page opens); picture list-told-by-meena |
| Messages & offers goes on where it stopped | PASS | e2e:695: 18 of 24 done, the list opens at one of the other 6 |
| both ways | PASS | e2e:716: the WhatsApp line takes the place of the older app line |
| the owner's list | PASS | e2e:732; picture owner-sent-list: "Seen by 0 of 3", sender, "Take back"; sql:453 |

## Only the right people send

| Scenario | Result | Proof |
|---|---|---|
| a trainer | PASS | sql:532 5trainer: NOT_ALLOWED for all three calls; e2e:750: no app button, no fault line |
| a gym on hold | PASS | Refusal: sql:639 SUSPENDED. Words: e2e:482 (run 53280559566), "MettleUp has paused this gym, so nothing can be changed or saved." (picture list-gym-on-hold) |
| another gym | PASS | sql:275 theirs = gone; sql:535 5otherGym: only the gym's own person gets it |
| no internet | PASS | e2e:767: both buttons off with "Needs internet" |
| the look failed | PASS | e2e:782: "Try again" asks again and the app button comes |
| WhatsApp after a failed look leaves out today's automatic reminder | PASS | e2e:797; picture list-look-failed: 11, 2 and 9 |
| the demo gym | PASS | e2e:829; picture demo-sent; no call reaches the server |

## Nothing else changes

| Scenario | Result | Proof |
|---|---|---|
| still works: the calm rule of other messages | PASS | Server: sql:567 6calm (rings, rings, quiet). Page: messages.test, "one fee list and two messages to everyone" (run 53280559566) |
| still works: messages to everyone | PASS | supabase tests 0042, 0069, 0106 green with 0242; sql:448; messages.spec:64 |
| still works: the member's inbox | PASS | sql:446 3shape (the same fields), sql:447 old message; picture u1438-02 |
| still works: pop-ups | PASS | supabase tests 0038, 0053, 0106, 0198 read hq_push_next with 0242; the push sender and the app are not changed |
| still works: WhatsApp one by one | PASS | e2e:847: one button, Next, Back, Skip, again, one mark |
| the one-by-one page says what the panel knows | PASS | e2e:874; picture queue-whatsapp-opened; "sent" is not on the page |
| still works: archive and restore a member | PASS | buttons:43; pictures member-archive-at-the-end and member-restore-on-top |
| still works: call a member | PASS | buttons:67: tel: with the full number; picture member-phone shows the number |
| still works: check-in, card, photo and app link on the member page | PASS | buttons:74 (run 53280559566), now with "Take photo" with no internet; pass member: buttons:126; offline check-in and card: offline3:84 |
| still works: personal messages one by one in Messages & offers | PASS | e2e:888: opens at 1 of 3, goes on at 2 of 3 |
| still works: group messages on WhatsApp | PASS | messages.spec:64 and :197, sent-whatsapp-uat (4 tests), assistant-uat (9 tests), all green |
| still works: who opened WhatsApp | PASS | e2e:903: 47 hours shows, 73 hours does not |
| still works: the app sends this too | PASS | not-twice-in-sight:97 (one member and a list, on both sizes) |
| still works: no fee message while a payment waits | PASS | e2e:469 (the row) and e2e:916; "Open their page" opens the member |
| still works: the nightly clean-up | PASS | supabase test 0136 (195 checks) with 0242; sql:644, sql:646 |
| still works: help names the real buttons | PASS | Each message button in the help is read on a page: e2e:172, :256, :559, :888; helpArticles.test (R-1438) |
