# Verify: training-session-is-told (R-1267)

Who and when: a fresh agent that built none of this, 26 Dec 2026, after 22:53 IST. Commit: d76034db1, live (HQ 21:48 IST, gym panel and websites 22:21 IST).
Run: 51978057883 on d76034db1 (tag deploy-panel-20261226T164505Z), all test jobs green: database, panel (264 files, 4,437 tests, and the Worker tests), mobile (739 files), browser journeys 1 to 3 (356, 358 and 358 tests).
PASS = the named test was green in that run and I opened it and read that it asserts the THEN. "Read, not run" is never a PASS for something that a person sees. I tried nothing on the live site or in the live database.

| Scenario (exact title) | Verdict | Proof |
|---|---|---|
| a session is booked | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "F105: trainers, not ready, ...": "Session booked", the message, the chat link with the words, "Nothing is sent to Asha by itself."; "R-1267: a lost answer, another desk, ...": the booking in one line.<br>`apps/dashboard/test/crm/ptMessage.test.ts`, "booked, in English: who, with whom, the day and both times" |
| a session is cancelled before it starts | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "F105: trainers, not ready, ...": "Session cancelled", "is cancelled. Message us"<br>`apps/dashboard/test/crm/ptMessage.test.ts`, "cancelled, with half hours and a gym that has no name yet" ("Message us to pick another time.") |
| the gym writes in Hindi, or in both languages | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "F105: trainers, not ready, ..." (Hindi) and "R-1267: another member after a lost answer, ..." (Both: English and then Hindi)<br>`apps/dashboard/test/crm/ptMessage.test.ts`, "Hindi, and both with one sign at the end" |
| a booking that was made before | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "F105: trainers, not ready, ...": "Message Bilal Khan" with the same words; after "Close" the booking is still there |
| the answer of the first try was lost | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "R-1267: a lost answer, another desk, ..." (the time was changed) and "R-1267: another member after a lost answer, ..." (the member was changed): "Your first try was saved", and the message tells that session |
| another desk cancelled it meanwhile | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "R-1267: a lost answer, another desk, ..." ("Message on WhatsApp") and "R-1267: another member after a lost answer, ..." ("Cancel booking") |
| the member left the gym | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "R-1267: another member after a lost answer, ...": archived member, no "Message us to pick another time"<br>`apps/dashboard/test/crm/ptMessage.test.ts`, "a member who left is not asked to pick another time" |
| no full mobile number, or the session is over | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "R-1267: a lost answer, another desk, ...": the short note only, no sheet, both cases |
| still works: a refused booking | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "F105: trainers, not ready, ...": member busy, trainer busy, no classes left: the words of before, the booking sheet stays, still 1 booking |
| the first try was saved and cancelled before the second tap | PASS | `apps/dashboard/e2e/trainers-uat.spec.mjs`, "R-1267: another member after a lost answer, ...": "Your first try was saved, and then it was cancelled on another device. This class is not booked now. ...", nothing is booked; one more tap books it |

Count: 10 PASS, 0 FAIL, 0 NOT PROVEN.

No real WhatsApp was opened: the tests read the link behind the green button. The news line is in the live ADMIN_NEWS of d76034db1.

## Kept: the reading of 25 Dec 2026

The named tests of this part are also in the green run 51978057883. The count below is the old one; the table above wins.

Run: 51754159910 on commit 901da5850 (25 Dec 2026), all jobs green. The newer commit 657ba952e (the message box grows with its text) is NOT in that run. PASS = the named test ran green in that run and I read what it asserts, or I opened the picture. Nothing was tried live, and no real WhatsApp was opened: the tests read the link behind the green button.

Short names: **F105** = `apps/dashboard/e2e/trainers-uat.spec.mjs`, "F105: trainers, not ready, profiles, the week, booking clashes, cancel, the desk"; **lost** = the same file, "R-1267: a lost answer, another desk, a started session and a member with no full number"; **unit** = `apps/dashboard/test/crm/ptMessage.test.ts` (6 tests).

| Scenario (exact title) | Proof: test file and exact test name, picture | Verdict |
|---|---|---|
| a session is booked | F105 (title, trainer, day, 5 pm to 6 pm, a chat with this member's number, "Nothing is sent to Asha by itself.")<br>unit, "booked, in English: who, with whom, the day and both times"<br>picture r1267-phone-session-booked | PASS |
| a session is cancelled before it starts | F105<br>unit, "cancelled, with half hours and a gym that has no name yet"<br>picture r1267-phone-session-cancelled | PASS |
| look: every line of the message can be read | F105 and "another member after a lost answer": no line is hidden, in English and in "Both" (green in run 51760180570 on 826916f77)<br>pictures r1267-phone-* of that run: all lines and the name of the gym are seen. It was a FAIL in run 51754159910, repaired in 657ba952e | PASS |
| the gym writes in Hindi, or in both languages | F105 (tap on हिन्दी, the Hindi day and times)<br>unit, "Hindi, and both with one sign at the end" | PASS ("Both" by the unit test, not tapped on the screen) |
| a booking that was made before: the button opens a message to this member, and the booking stays | F105 ("Message Bilal Khan", his number in the link, the booking is still there after "Close") | PASS |
| a booking that was made before: it is the same message | F105 now reads the words in "Message Bilal Khan" (green in run 51760180570 on 826916f77) | PASS |
| the answer of the first try was lost: the time was changed | lost ("Your first try was saved: ... 5:00 pm to 6:00 pm", the message says 5 pm to 6 pm)<br>picture r1267-phone-first-try-saved | PASS |
| the answer of the first try was lost: the member was changed | "another member after a lost answer": Bilal is picked, the server has Asha, the name and the number are those of Asha (green in run 51760180570 on 826916f77)<br>picture r1267-phone-other-member-both | PASS |
| another desk cancelled it meanwhile: "Message on WhatsApp" | lost ("Session cancelled", "7 pm to 8 pm, is cancelled.") | PASS |
| another desk cancelled it meanwhile: "Cancel booking" | the same test, "Cancel booking" on a session that is cancelled already (green in run 51760180570 on 826916f77) | PASS |
| the member left the gym | the same test, an archived member (green in run 51760180570 on 826916f77)<br>picture r1267-phone-archived-member | PASS |
| no full mobile number, or the session is over | lost (Bilal with "98290": the short note, no sheet; the 9 am session: no message button, the short note, no sheet)<br>unit, "ptTellPhone: only a full mobile of a member on the list" | PASS |
| still works: a refused booking | F105 (member busy, trainer busy, no classes left: the words of before, the booking sheet stays open and is used again, and still 1 booking) | PASS |
| neighbour: the front desk gets the message too | F105 (second phone, "Session booked", the number in the link) | PASS |
| neighbour: the page of one trainer has the same two sheets | lost (all of it runs on Rohit's own page) | PASS |
| neighbour: ready messages on a member's page and in the lists, the green button | `apps/dashboard/e2e/member-told-right.spec.mjs`, "one desk opens WhatsApp, the other desk reads the line on Today, on Visits and in the box" (phone and computer) | PASS |
| neighbour: the language choice is the one that this device remembers | the same test: "Both" picked on a member's page is the language of the next message (green in run 51760180570 on 826916f77) | PASS |
| neighbour: the demo gym books and shows the message | demo, J-DEMO-d (green in run 51760180570 on 826916f77) | PASS |

Read as a person at the desk: the title, the bold line and the message say the same person, day and time. The bold line says "11:00 am to 12:00 pm" and the message "11 am to 12 noon": the same times.

Count: 18 PASS, 0 FAIL, 0 NOT PROVEN.

The first reading was done by a fresh agent on run 51754159910. The builder then wrote tests for the missing rows and read their pictures (25 Dec 2026, 15:20). In run 51760180570 all browser parts are green; one other job is red on a faulty test of the mail server (TF-406), which has no part in this change.
