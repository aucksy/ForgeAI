# Reviews

## Critic of the plan and the code (goldfish-critic, 24 Dec 2026, 05:20): NOT READY, 19 finds, all answered

| # | Find | Answer |
|---|---|---|
| 1 | A second alert in the place of an unread one makes no sound | `renotify: true`; asserted in the worker test |
| 2 | A device whose first alert failed says "Alerts are on" the next time | It is rung first and saved only when it rang; test "tried again" |
| 3 | An alarm that only a shut laptop "took" is lost | The refused email is kept and sent at a later check; tests in alarmPhones and outageAlarm |
| 4 | A tap on "MettleUp is down" can open "All clear" | `outageState` in `/api/needs`, a red line on every page and in Needs you |
| 5 | Two devices that join in one minute push each other off | One KV entry for each device |
| 6 | A lost phone can come back after "Sign out of all devices" | Each row holds the second of its sign-in; older ones never ring |
| 7 | Tests did not prove what they name | The store of signOutAll can delete; tests for the door and for a ring from each of the three alarms; browser tests for Try again, the tap and the sign-out. A real push company stays for the live task 2.1 |
| 8 | The first device to leave is likely his phone | The one not used for the longest time leaves; the card says "the 3 devices that you used last" |
| 9 | The first alert can reach the old service worker | The page asks for the new one and waits until it works, 10 seconds at most |
| 10 | On Android an open HQ showed no pop-up at all | Its own pop-up goes through the service worker |
| 11 | A phone that is off, a computer with its browser shut | Kept 24 hours by the push company; the card says that the browser must run |
| 12 | The WhatsApp alarm can ring falsely from 27 Dec | The day is 1 Jan 2027 and task 1.6b brings it forward; `silent` rings no phone by night |
| 13 | "One of the two" was not sure on a computer | Both go through the service worker with one tag |
| 14 | The normal sign-out left the alerts on | It ends them on that device |
| 15 | A tap can delete a reply that he types | The open page decides: with typed words it only comes to the front |
| 16 | A failed try is not repeated | The button "Try again" |
| 17 | Any error threw a good subscription away | Only the browser's "another key" error does |
| 18 | "At most 3 calls more" was not true | Corrected; the WhatsApp check takes one call more off the pop-ups |
| 19 | Sentences that are no longer true | features.json, the WhatsApp design and the log words are corrected |

No gap found by the critic: the strict page rules (CSP), a service worker that never gets ready, an open HQ after the sign-out, CPU time and the free writes a day.

The words of the outage line, the card and the button have no Gemini pass: the key had no credit left on 24 Dec, 05:27 (answer 402). Only Aakash reads them.
