# Verify

Run: CI 51793409350 on commit c29d09e51, green. Read on 25 Dec 2026 from the job logs; no test was run again. The mail program (`deploy/mail`) is not live, so nothing here was tried with the real Cloudflare or the real Gmail. PASS = each THEN is checked by a test that is green in that run (with stand-ins for Cloudflare, Gmail and the server of HQ). PARTLY = the part that is written there is not checked. WAITS = it needs the live step of tasks.md that is written there. FAIL = the app does not do it.

Short names: `worker` and `reader` = deploy/mail/worker.test.mjs and reader.test.mjs; `hq`, `needsMail`, `backup` = deploy/hq/*.test.mjs; `feedback` = deploy/panel/feedback.test.mjs; `logic` = apps/hq/test/logic.test.mjs (all in job "panel"). "Browser test 1 to 5" = apps/dashboard/e2e/r1196-contact-mail-uat.spec.mjs (job "journeys (3 of 3)"):

1. HQ is open: an email comes in: the line, the red number, the sound and the pop-up within a minute; a tap opens the card
2. the cards: a forged name that passes another check; Gmail refuses; the text cannot be read; only plain words; a robot; no good address
3. the owner answers; the answer goes to another address; done, and a wrong tap
4. a person asks us to delete their email: HQ asks first, "Cancel" deletes nothing, then the list is empty
5. a count cannot be read: "Needs you" says that one part could not be counted, and shows the rest

A Python test and a vitest file show only as a count in the log, not by the name of each test. The pictures of the browser tests were not looked at for this list.

Counts: 45 scenarios: PASS 35, PARTLY 7, WAITS 3, FAIL 0. (26 Dec 2026: the live privacy page was read.)

## Mail to contact@ goes to Gmail (today)

| Scenario | Proof | Verdict |
| --- | --- | --- |
| still works: the copy in Gmail | worker: `an email comes in` (one forward to the right address, stand-in for Cloudflare) | WAITS: 5.2 (the real copy in Gmail, whole, with a file of 3 MB, once) |

## Each email is saved, passed on, and then read

| Scenario | Proof | Verdict |
| --- | --- | --- |
| an email comes in | worker: `an email comes in`; hq: `R-1196: an email that the mail Worker saved is counted in HQ, and its card has sender, subject and text` | PARTLY: HQ has sender, subject and text, and the forward is called once. The real copy in Gmail is not checked (5.2) |
| Gmail refuses | worker: `Gmail refuses`; browser test 2 | PARTLY: the row, the card and our own error words are checked. That the sender's server really gets a temporary error is not (5.3) |
| a final error stops the plan | none | WAITS: 5.3 (and 5.4) |
| the same email comes again | worker: `the same email comes again`; `an email that is saved comes again after a limit: its card is updated, and no second copy goes out`; logic: `HQ is open: an email is the line after the calls, counted, and it rings` (one row; the same count does not ring again) | PASS |
| two different emails with one Message-ID | worker: `two different emails with one Message-ID` | PASS |
| saving fails | worker: `saving fails`; `the log holds one word each, never an address, a subject or a word of the email` (an error, no database, and no answer for 5 seconds) | PASS |
| the text cannot be read | worker: `the text cannot be read`; `MAIL_TEST: only the test address stops; contact@ never does`; browser test 2 | PARTLY: a failed read and the words of the card are checked. A run that Cloudflare itself stops after the copy was sent is not (5.4) |

## Only plain words are kept

| Scenario | Proof | Verdict |
| --- | --- | --- |
| an email with only HTML | reader and worker: `an email with only HTML`; logic: `an email with only HTML: nothing in the words can be tapped, also on an iPhone, which makes numbers into links by itself`; browser test 2 | PASS |
| a very big email | worker: `a very big email`; reader: `8 hostile inputs of 64 KB: each is read in one go, never in a time that grows with the square` | PARTLY: at most 64 KB of 10 MB are read. That Cloudflare does not stop the run for processor time is not checked (5.2) |
| a subject cannot make a line of its own | worker: `a subject cannot make a line of its own`; logic: `a subject cannot make a line of its own: the card still shows the real result` | PASS |

## A sender is never called proven without proof

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a forged name that passes another check | worker: `a forged name that passes another check`; browser test 1 (a person's email rings); browser test 2 (the card) | PASS |
| a second address in the From header | worker: `proven is only the one address that Cloudflare checked`; `the address is the real one, also when the name looks like another` | PASS |
| a hostile header | worker: `a hostile header takes no time` | PARTLY: only the time is checked (under 20 ms). The test does not look if the email is saved and passed on |
| the sender failed the check | worker: `the sender failed the check`; logic: `the sender failed the check: the quiet line, with no sound and no part in the red number`; browser test 1 | PASS |
| a false check result | worker: `a false check result` | PASS |
| a robot | worker: `a robot`; `the text cannot be read`; browser test 1 (quiet line); browser test 2 (no "Answer") | PASS |

## A flood does not fill HQ or the database

| Scenario | Proof | Verdict |
| --- | --- | --- |
| too many from one address or domain | worker: `too many from one address or domain` | PASS |
| forged emails in the name of an owner | worker: `forged emails in the name of an owner`; browser test 1 (a person's email rings) | PASS |
| a flood of quiet emails | worker: `a flood of quiet emails`; browser test 1 (a person's email rings) | PASS |
| HQ is full | worker: `the limits of a day and of all that wait: 200 and 400 persons, 200 others`; hq: `HQ is full: 200 emails of persons in 24 hours, 400 that wait, or 3,000 kept; one less is not full`; `HQ open the whole day: one look reads the waiting emails only; all of them are read one time in 10 minutes`; needsMail: `R-1196: HQ can take no more emails: one email says so, not by night, and again only after there was room`; browser test 1 (the exact words) | PASS |
| closed emails take no place | worker: `closed emails take no place of the waiting ones; HQ keeps 3,000 emails or 4 million letters in all` | PASS |
| a long list | hq: `the list of emails: the first 500, and it says when some are missing`; `still works: the other lines and lists: no email stands under "Everything", "New" or another status` (the order); browser test 4 (the exact words) | PASS |
| HQ open the whole day | hq: `HQ open the whole day: one look reads the waiting emails only; all of them are read one time in 10 minutes` (with 600 emails, not 3,000; the way the database looks is read too) | PASS |

## The owner sees, answers and closes an email in HQ

| Scenario | Proof | Verdict |
| --- | --- | --- |
| HQ is open | logic: `HQ is open: an email is the line after the calls, counted, and it rings`; browser test 1 | PASS |
| HQ is closed | needsMail: `R-1196: HQ is closed: the email of HQ names the count, under its hours and its one-hour limit, without sender or subject` | PASS |
| a request for a call does not wait for the hour | needsMail: `R-1196: a request for a call does not wait for the hour, but it waits for the morning` | PASS |
| the owner answers | logic: `the owner answers: one address and one "Re: "`; browser test 3 | PARTLY: the link (one address, "Re: Refund") and the open card are checked. That his mail program opens is not (5.2) |
| the answer goes to another address | browser test 3 | PASS |
| no good address | logic: `no good address: no "Answer"`; browser test 2 (the card, with the odd address) | PASS |
| done, and a wrong tap | browser test 3 | PASS |
| a person asks us to delete their email | hq: `a person asks us to delete their email: the row is gone, and only an email can be deleted this way`; browser test 4 | PASS |
| a count cannot be read | hq: `a count cannot be read: the three numbers of the emails are null, and the others still come`; browser test 5 | PASS |

## Emails go away in time, and the privacy page says it

| Scenario | Proof | Verdict |
| --- | --- | --- |
| an old email marked "Not real" | hq: `an old email marked "Not real": there for 30 more days, and can be put back` | PASS |
| nobody looked | hq: `nobody looked: on day 31 robots are gone; a person and a failed sender stay until 1 year` | PASS |
| the privacy page | legalPages.test.ts: `R-1196 the privacy page: what we keep of an email and of a request for a call, in both languages` (file green, 11 tests) | PASS: the live page https://mettleup.fit/privacy read on 26 Dec 2026, 04:02: its text is the same, letter for letter, as the page of c29d09e51; the lines on emails and on the call stand there in English and in Hindi |

## The neighbours stay as they are

| Scenario | Proof | Verdict |
| --- | --- | --- |
| still works: the other lines and lists | hq: `still works: the other lines and lists: no email stands under "Everything", "New" or another status`; logic: `HQ is open: an email is the line after the calls, counted, and it rings`; `Needs you: lines in order of urgency, one number, the tab title, and what rose`; needsMail: `a new gym: told once, with the words of HQ; test robots, demo gyms and gyms that HQ looked at are not new` | PASS |
| still works: the email of HQ | needsMail: `a gym asks for help: one email with the words of HQ, and no name, number or question in it`; `at most one email an hour; what came in meanwhile is in the next one`; `at night none; at 8 in the morning one for the whole night` | PASS |
| still works: the nightly clean-up | hq: `still works: the nightly clean-up: feedback after 1 year, a call after 30 days, a demo request without a deal after 12 months` | PASS |
| still works: the nightly backup | backup: `R-1196 still works: the nightly backup: with 3,000 emails and 4 million letters, all that HQ keeps, the web copy is made, with all its tables` (stand-in database) | PASS |
| still works: help and feedback | feedback: `R-1196 still works: help and feedback: 250 emails saved in a day change no limit` | PASS |
| still works: sorting feedback | test_contact_mail_scripts.py: `test_still_works_sorting_feedback_shows_messages_and_never_an_email`, `..._marks_messages_and_never_an_email`, `..._the_inbox_file_holds_no_email` (job "check": "Ran 3 tests", OK) | PASS |
| still works: the deploy check | test_deploy_gate.py: `test_still_works_the_deploy_check`, `test_every_worker_runs_the_gate_before_its_deploy` (job "check": "Ran 10 tests", OK) | PASS |
| still works: the terms question | termsReask.test.ts (job "mobile": file green, 17 tests): `TERMS_AGREED_VERSION is the "Last updated" date of the English and Hindi notices`, `F378: a notice that needs no new tick is named with its exact date and its exact words`, `never after the current tick, on this phone or on another phone of the same account` | PARTLY: nobody is asked again, and an older tick is asked. But the page now has the date 25 Dec 2026, not 21 Dec, and that new date asks nobody (docs/legal/no-tick-needed.json). So the date in the scenario and "asks once when that date changes" are no longer what is built: correct the spec |
| the way back | none (the step is written in design.md, "Going live and the way back") | WAITS: 5.1 (write the old target) and 5.6 |
