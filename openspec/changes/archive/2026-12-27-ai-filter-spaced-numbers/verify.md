# Verify: ai-filter-spaced-numbers (R-1255)

Fresh verifier (did not build it), 25 Dec 2026, 19:45 to 20:15 IST. Commit c29d09e51, GitHub run 51793409350 (second try, green). The big totals of this run: panel unit tests 4285 of 4285, server tests 775 of 775, HQ tests 535 of 535, browser tests green in all three journeys jobs, database checks "RESULT PASS".

"Page test" = a small throw-away test of tonight on the laptop, in %TEMP%/verify2200. It draws the REAL page code of c29d09e51 on a pretend page with a pretend server. It is not a browser: it proves words, buttons and counts, not the look.

All tests are in deploy/panel/aiPrivacy.test.mjs, job "panel" of this run: ok 33 to 48, all green. Each test name below was found in the log of this run.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | a PAN with spaces | PASS | "P1 (R-1255): ID numbers and mobiles with long dashes, wide gaps ...": hidden as one mark and put back; "P3: the AI Assistant ...": the request goes through this filter and the card gets the values back |
| 2 | an Aadhaar number with long dashes | PASS | the same P1 test, both ways of writing; "... a year or a fee beside such a number ...": exactly [ID_1] |
| 3 | a mobile number with a long dash | PASS | the same P1 test; "... a year or a fee ...": exactly [PHONE_1] |
| 4 | two numbers side by side | PASS | "P1 (R-1255): two numbers side by side are both hidden, each one whole": 4 pairs with 9 ways between them |
| 5 | a list of fees or record numbers | PASS | "P1 (R-1255): fees, years, prices and names that look like it stay as written": all four examples |
| 6 | still works: amounts, dates and normal numbers | PASS | the same test, all four examples; "P1: amounts, dates, date ranges ..." |
| 7 | still works: the number comes back in the answer | PASS | "P3: Help: no planted value leaves; the answer shows the person their own number" |
| 8 | a very long text | PASS | "P1 (R-1255): a very long text without a space ...": 60,000 letters and 5,000 numbers, with more lists, together under 2 seconds |

The finds of review.md: all are answered in the code of c29d09e51, except the ways of writing that the design names as not known (parts of finds 8, 9 and 10): "+91 (98765) 43210", "98765, 43210", a landline with long dashes, an Amex card with long dashes, four spaces between the groups, and an account number of 14 digits with long dashes. They go to the AI as typed, as before this change.

LIVE LATER (tasks.md 3.1, not a scenario): after the deploy, one help question with a made-up PAN with spaces in the test gym.

Counts: 8 PASS, 0 NOT PROVEN, 0 FAIL, 0 LIVE LATER.

## Live

27 Dec 2026, about 01:07 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): The server code of that commit is live. Not tried live: a question with a made-up number, because writes on the live panel are closed; the server tests prove it.
