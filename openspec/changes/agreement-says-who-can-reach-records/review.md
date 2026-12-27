# Review of R-1252 (a fresh critic, 24 Dec 2026)

| # | Find | Answer |
|---|---|---|
| 1 | A request of the gym itself was missing from the reasons for work on the database | Repaired: a fourth reason in the agreement, the notice and the Hindi notice; spec and test |
| 2 | The time and the way to get the other records were not worked out | Repaired: main records 7 days; the rest 30 days after a call to the gym's number; `docs/launch/send-a-gym-its-records.md`, with an open try-out (task 2.5) |
| 3 | The download is also named on the refund page, the about page, the website and the button | Repaired in each place, in English and Hindi, with the tests that read them |
| 4 | Section 13 named the wrong section of the terms | Repaired: B12; a test ties it to the heading |
| 5 | Under 18: whose consent, and what the gym is told | Repaired. The code sends the gym no alert, so the notice says that the app does not tell the gym |
| 6 | What stays after a gym is deleted | Repaired: section 9 names it, and the notice has a row for our own log (2 years, 0097). R-1254 goes live first or together (task 2.0) |
| 7 | "What changed" and the card should name the two corrections | Repaired |
| 8 | A workout plan request holds more than was named | Repaired in section 3 |
| 9 | The reasons for opening the window, and which other steps are listed | Repaired: the five reasons of HQ, and "the main other steps" |
| 10 | What the support pages show without a window | Repaired: the gym's name and plan, the owners' names and numbers, totals. The panel card follows in R-1250 (design, decision 14) |
| 11 | The backup copy also holds the web database | Repaired in sections 5 and 11, English and Hindi |
| 12 | The "What's new" line did not say that one owner is enough | Repaired in task 2.1 |
| 13 | Which version counts before an owner accepts | Repaired in section 14 |
| 14 | Two dates in the notice | Repaired: section 13 explains both; the date of the data list is new |

The version date is one constant now; tasks.md, part 3, lists each place that follows it.

## A second fresh reader: the whole notice and the terms against the code (24 Dec 2026, evening)

| # | Find | Answer |
|---|---|---|
| 15 | Under 18: the notice did not say what stays with the gym | Repaired in section 9. The app says it already, after the delete (`apps/mobile/src/cloud/ageRule.ts`, `under18DeleteWords`). Its question sheet still says "everything it keeps about you": a line for the member app |
| 16 | Under 18: "we keep nothing" and "nothing is ever saved" | Repaired in sections 2, 4A and 4B: a scrambled copy of the number can stay 2 days (0147) |
| 17 | Terms B2: not every new gym gets the free trial | Repaired: one free trial for each mobile number (0061) |
| 18 | The sleep line named 6 hours; the code shows the sleep time each time and gives advice under 7 hours | Repaired in section 4C, in Hindi, and in the help article "Phone and watch" |
| 19 | The coded internet address in a crash report, help and crash reports from the admin app, the count of wrong first names, the two ticks and the photo on the join page | Added in sections 4A, 4D, 4E, 4F and 6 |
| 20 | A first workout is possible before the sign-in when the phone is offline | Added in section 4A and in part A of the terms |
| 21 | The terms wrote about online payment as if it works | Repaired: test mode, in part A and in B8 |
| 22 | The row about Apple speech recognition | Kept: the button is in the app's code, and is switched off with the AI coach. The line says "when you tap a microphone button" |
| 23 | The receipt link has no row | Not here: the row comes with F484, when 0177 goes live |
| 24 | Hindi and English: Apple was missing in the English line of 4B | Repaired |

Proven after the read: terms A3a, 7 days of Plus after a membership ends (`apps/mobile/src/shop/gymApi.ts`, 0070); B7, only the owner cancels a receipt (`apps/dashboard/src/crm/auth/permissions.ts`, `voidReceipt`); the page about deleting an account agrees with the notice, and it already says what stays with the gym.
