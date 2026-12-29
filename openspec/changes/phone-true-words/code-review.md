# Code review: phone-true-words (R-1301)

A fresh reader, 30 Dec 2026 03:54. Question: "Can any member read a price that is not the gym's, or a word that is not true?" It read the code and ran no test. 7 finds: 2 must-fix, 5 small.

| # | Find | Weight | Answer |
|---|---|---|---|
| 1 | r1141ProfileMenu.test.ts replaces folderRepo without the two folder names that the save message now reads: two tests would go red | must fix | The stand-in has both names |
| 2 | A member whose only plans were a day pass, a plan under 7 days or a personal training pack can pay a joining fee that the list does not name | must fix | Each desk list with a price now says "The desk sets it up and tells you the total. You pay at the desk." To name the fee itself, the server would have to say it: a live database change, not in this change. The online list has the same gap ("No joining fee.", agreed in R-950): told to the main manager together with find 3 of review.md |
| 3 | The joining fee sentence could be cut on a narrow phone (the sheet shows 3 rows) | small | Shorter: "Pick a plan and pay at the desk. The desk may add a joining fee." Read again on the picture of u1014 |
| 4 | The Drive page could still say "Pick it again" | small | driveBackupWords (backupOpen.ts): "MettleUp couldn't open your backup. Nothing was changed. Try again." With a test |
| 5 | The help could go live before the app | small | Design point 10: with the panel deploy after the app release |
| 6 | The owner's help opened with a sentence that is too wide | small | Moved after step 4: "Members see the price of plans for sale in the newest app." |
| 7 | Two old comments | small | Put right |

Checked and good by the reader: where the price comes from (member_plan_requests, 0199; paise to rupees one time; no price for an empty, ₹0, not-for-sale or PT plan), "Nothing was changed" at each place, the button and page names on both phones, no circular import, the layout of the two new lines, the labels in the flows.
Not checked by the reader: any run or picture; whether the live database has 0199.
