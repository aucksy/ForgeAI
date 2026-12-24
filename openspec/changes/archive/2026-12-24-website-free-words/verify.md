# Verify: website-free-words (R-1246)

Fresh verifier, 24 Dec 2026, on commit 0bdc680be. Each named test was opened and read.

Short names for the proof:

- **CI** = CI run 51563104224 on commit e0d8e6ed2, 24 Dec 2026, green (panel, check, database, mobile, journeys 3 of 3). Run 51563104266 is the land robot's own run of the same commit; it holds no tests. The names of the tests below were looked up in the log of 51563104224.
- **words** = apps/dashboard/test/crm/accessWords.test.ts, part "R-1246": reads the real page files and the rules in packages/theme.
- **G7** = apps/dashboard/e2e/gyms-site-uat.spec.mjs, 5 tests: a real browser 360 wide, English, then a tap on the language button, then Hindi, with a check for sideways scroll.
- **count** = deploy/panel/paperVisits.test.mjs, 5 tests, with the real table from the migrations.
- **Live** = told by the main chat, not looked at by me: panel version c4df49c2, 24 Dec 2026, 16:31 IST; both live pages equal to the repo files by sha1; the pamphlet total went from 0 to 1 after one test visit.


## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | a visitor without a MettleUp gym reads about the watch app | words: the full line in English and Hindi, and the old "free" lines are gone; G7 "watch". Files: apps/dashboard/test/crm/accessWords.test.ts, apps/dashboard/e2e/gyms-site-uat.spec.mjs | PASS |
| 2 | a visitor reads what stays free | words: the whole note, English in full; G7 "get": the watch app and some extras, English and Hindi. Files: apps/dashboard/test/crm/accessWords.test.ts, apps/dashboard/e2e/gyms-site-uat.spec.mjs | PASS |
| 3 | a visitor reads what stops after 30 days | words: the whole note names all five, and the test ties them to the rules (30 days, 3 months, 4 routines); G7 "no-gym". Files: apps/dashboard/test/crm/accessWords.test.ts, apps/dashboard/e2e/gyms-site-uat.spec.mjs | PASS |
| 4 | an owner reads the list of the member app | words: 13 items, exactly 2 with the mark, and they are the trainer's plans and the shop; G7 "the Pro mark" opens the list. Files: apps/dashboard/test/crm/accessWords.test.ts, apps/dashboard/e2e/gyms-site-uat.spec.mjs | PASS |
| 5 | still works: the website in both languages, R-1246 | G7, all 5 tests: Hindi after the tap and no sideways scroll at 360. File: apps/dashboard/e2e/gyms-site-uat.spec.mjs | PASS |
| 6 | a phone scans the English pamphlet | count: "the totals add up" (2 visits = 2, India day, one row for each language); "the Worker counts beside the page" reads that the page is served without waiting. Live: 0 to 1. File: deploy/panel/paperVisits.test.mjs | PASS |
| 7 | a robot or another link | count: "only the two pamphlet links count" and "a robot, a link picture and a form are no visit". File: deploy/panel/paperVisits.test.mjs | PASS |
| 8 | the database does not answer | count: "a database fault never reaches the page": the count gives "false" and does not throw. The line "[paper] a visit was not counted" with the fault stands in the CI log of this test; the test itself does not check it. File: deploy/panel/paperVisits.test.mjs | PASS |
| 9 | still works: the money limit of the help answers | count: "the totals add up": the month row keeps 7 calls and 900 tokens beside the new rows; help.js and HQ ask for the month row by its exact name (read). File: deploy/panel/paperVisits.test.mjs | PASS |

9 PASS, 0 NOT PROVEN, 0 LIVE LATER.

## Finds

1. Low. Row 8: the test does not check the log line. Smallest fix: catch console.error in that test and match "[paper]".
