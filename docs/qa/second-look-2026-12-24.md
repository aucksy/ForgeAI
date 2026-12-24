# Second look at the open rows, 24 Dec 2026, 07:56 IST, on commit a1c6e3f30, by a fresh verifier

Cloud run 51485305965 is green. It ran commit 02765c2a0. The only difference to a1c6e3f30 is docs/qa/fix-me.json, so the code is the same.
"Own run" = the verifier called the real function on the laptop with a made-up answer. It is not a test in the repo.
No serious find.

## whatsapp-stop-is-told
| Item | Result | Why |
|---|---|---|
| Row 10, robots of our phone tests | STILL OPEN | ios.yml:1768 and :2512 still make random numbers. Task 1.6b is on its own branch. Nobody meets a false alarm before 1 Jan 2027, 06:00: tries before that time are not counted (whatsappStatus.js COUNT_FROM; whatsappStatus.test.mjs "tries before COUNT_FROM (robots with random numbers) are never counted", green). If 1.6b is not on main by then and the day is not moved, a false alarm is likely. |
| Find 1, false alarm after the panel deploy | PROVEN NOW | Same test. The panel gives the answer, so GitHub's watch waits too. |
| Find 2, HQ alarm is off | PROVEN NOW, sending is LIVE LATER | The "off" line is gone from deploy/hq/wrangler.jsonc. whatsappAlarm.test.mjs "R-1238: a WhatsApp alarm rings the phone; by night ...", green. The HQ deploy (task 2.6) makes it real. |

Note: until 1 Jan the cause "people try and no message comes" gives no alarm. The other causes (number, setup, database, token) do. A real stop of that one kind would not be told for a week.

## credit-words-are-true
| Item | Result | Why |
|---|---|---|
| Row 2, a task of kind "content" | PROVEN NOW | pricesOneSource.test.ts "R-1227: every page that says what uses AI credits says all of it, with the real prices", green. Only the kinds message, change and content cost credits, and the test now lists all three by name. A new one is red. |

Small rest: a builder who only adds the name to the test, and not to the pages, gets green.

## nightly-copy-in-pieces
| Item | Result | Why |
|---|---|---|
| Row 6, pieces up to 60 seconds older | PROVEN NOW | The scenario now names the 60 seconds, as the code does. backup.test.mjs "R-1229: the answer of the make call is lost: asked up to 3 times, only pieces of this night count", green. No test tries the edge of 60 seconds. Small: the scenario says "start of the web copy", but the code counts from the start of the gym copy, which comes after it. No harm. |

## broken-text-stays-out-of-the-log
| Item | Result | Why |
|---|---|---|
| Row 2 (a), gym server | STILL OPEN, only the test | The code is right: own run logs "hq_gyms answered 502, code none", with no letter of the text. No test in the repo covers this line of deploy/hq/db.js. Nobody meets it. |
| Row 2 (b), voice of the AI Assistant | PROVEN NOW | brokenBody.test.mjs "D-92: the log words of the AI helpers never quote an answer that is not JSON; another error keeps its words", green. Own run with a real broken answer: the same. |
| Row 2 (c), AI column match | PROVEN NOW | The same test. |

## hq-mails-what-waits
| Item | Result | Why |
|---|---|---|
| Row 12, the pop-up of an open HQ | PROVEN NOW | hq-system-uat.spec.mjs "R-1238: our website is down: a red line on every page and in Needs you, and an open HQ shows the alert", green. |
| Row 12, the sound | STILL OPEN | No test listens to it. A failed sound is caught, and the pop-up still comes. Unlikely to be met. One look at the live HQ closes it. |

## failed-alerts-are-seen
| Item | Result | Why |
|---|---|---|
| Row 3, a later file forgets the line | PROVEN NOW | 0191_failed_alerts.sql check 1b names 43 functions; RESULT PASS (19 checks). It is red when one of them loses its line. A brand-new function that hides an error with no warning is still not seen. |
| Row 2, "no save waits for another" | STILL OPEN | No test runs two saves at once. By reading there is no lock. Two saves at once can pass 200 rows by a few. Nobody would notice. |

## payment-answer-is-told
| Item | Result | Why |
|---|---|---|
| Row 2 and find 5, 30 days | PROVEN NOW | 0192_payment_answer_told.sql checks 3day29 and 3day31; RESULT PASS (16 checks). |
| Row 4 and find 2, the page is open | PROVEN NOW | pay-mettleup-uat.spec.mjs "R-1235 pictures: the answer to a payment is in the bell, and "See why" shows the reason", green. The bell is tapped while the page is open, with no reload. |
| Row 6 and find 1, desk and trainer | PROVEN NOW, in two steps | 0192 checks 3desk, 5desk and 5audience (the line is for the owner only). 0179 check 2 shows that a trainer sees no owner line. That the desk gets no pop-up of one (0179 check 3, 0076 check 4) is taken from the first verifier; both files pass. No one test runs a trainer and a payment together. |
| Row 12 and find 4, members without the app | PROVEN NOW | planExecute.test.ts (2 members, 1 member, none) and assistant-uat.spec.mjs "AI Assistant R-1235: a message for later keeps the WhatsApp button; a failed save takes no second credit", green. |
| Row 14 and find 3, no second credit | PROVEN NOW | The same browser test: it reads the words, counts the credits and checks the task number. |
| Find 6, the WhatsApp button is gone after a reload | STILL OPEN | The card still lives only in the open page. Likely for an owner who plans a message for tomorrow and has members without the app: the card tells him to send it "that day", and by then the button is often gone. |
| Find 7, task list | STILL OPEN | 1.2 and 1.6 are still not ticked. Paper only. |

## website-says-today
| Item | Result | Why |
|---|---|---|
| Row 3, a visitor on an iPhone | PROVEN NOW, for the new words | gyms-site-uat.spec.mjs "G6 R-1237: the member website says "coming soon" on an iPhone only (until the App Store version is out)", green, English and Hindi. The scenario itself was changed from "opens TestFlight" to "coming soon". |

Worth knowing: the note tells an iPhone visitor to use an Android phone, but the button "Get the app, free" beside it opens TestFlight. Every iPhone visitor who reads both meets this. The check-in poster and the gym's link do offer TestFlight. The spec of credit-words-are-true still says that the poster says "coming soon"; that is now true only without a TestFlight or App Store address.

## The finds of the other seven
| Change, find | Result | Why |
|---|---|---|
| records-stay-guarded 1 | STILL OPEN | tasks.md still says "not run yet". Paper only: the database test is green (0179, 41 checks). |
| records-stay-guarded 2 | STILL OPEN | The help line (now helpArticles.js:503) is unchanged and true. The design asked for a longer one. Nobody is told something wrong. |
| help-saves-every-message 1 | No fault was named | Nothing to close. |
| help-saves-every-message 2 | LIVE LATER | Task 2.2: 6 questions after the panel deploy. |
| help-saves-every-message 3 | By design | The count of the day is kept for 60 seconds. |
| signed-out-browser-keeps-nothing 1 | STILL OPEN | tasks 1.1b and 1.2 are not ticked. Paper only. |
| outage-check-on-time 1 | PROVEN NOW | hq-system-uat.spec.mjs "R-1238: one tap turns alerts on, also for a closed HQ; HQ opened again adds the device by itself" reads the new words on the System page. |
| outage-check-on-time 2, pop-ups with the store down | PROVEN NOW | failedAlerts.test.mjs "a normal day writes nothing; a run that says nothing changes nothing; a KV that refuses stops no pop-up", green. |
| outage-check-on-time 2, the other two parts | STILL OPEN | No test for the store entry that goes away after one bad check, or for the number of calls in the worst minute. An alarm now also rings up to 3 phones, so the older count of 44 can be 47; the limit is 50. By reading it fits. |
| hq-signs-out-everywhere | No finds | Nothing to close. |
| pop-ups-do-not-wait-forever 1 | STILL OPEN | No test runs the next minute. It held in the first verifier's own run. Unlikely to be met. |
| hq-true-numbers 1 | STILL OPEN | hq.test.mjs still checks only that a failed part is reported, not that the later parts run. Nobody meets it today. |

## Code review: help-saves-every-message
Read: feedback.js, help.js, once.js and pagesAnswer. No bug that a person would see. Checked: a retry at the limit, the limits at the same moment, the free answer that goes back, a delete request on a full day, no matching help page.

## Code review: broken-text-stays-out-of-the-log
| Bug | Where | What happens |
|---|---|---|
| Low, proven by own run | deploy/panel/help.js:217, answerFor | The Help box logs the reader's own message with no filter. A broken answer gave: "[help] Claude call failed ... "Asha 98765"... is not valid JSON". A real broken answer is most likely an error page, so private words are very unlikely. No user sees it. Fix: the same SyntaxError line as in assist.js. |
| Low | deploy/panel/brokenBody.test.mjs, last test | It still sees only lines with the words "not JSON", so it did not see the line above. "A test stops a tenth" (proposal.md) is still not true. |
| Low, by reading | hq/api.js:174, hq/outside.js:39, gymPageServe.js:142, whatsNewFeed.js:47 | The same kind, unchanged. They read only our switches, GitHub and public gym pages: no private text. |
