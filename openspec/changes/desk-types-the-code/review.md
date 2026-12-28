# Review of the plan (goldfish-critic, 28 Dec 2026, 12:45; read against main 691c14034)

Verdict of the first version: do not build yet. 5 blockers, 10 major, 4 minor. Every point is repaired in the second version. The points about safety stand on the private page; here is only their result.

| # | Weight | What was wrong | Repair |
|---|---|---|---|
| 1 | Blocker | The desk's first yes looked like a WhatsApp message: the alarm ended and the card closed | D1 column `desk_gym`; the watch leaves these rows out. Test 2.3 |
| 2 | Blocker | `auto` could stay shut when Meta refuses only our key | also open at "key refused and 1 person waited"; the owner's question says how long it takes |
| 3 | Blocker | Two lists of functions that take the desk's yes | one list of two: `member_claim_phone`, `member_number_taken` |
| 4, 5, 6 | Blocker, blocker, major | What the desk's yes counts for was too wide | it has its own kind of proof and writes the state "the desk said yes" of today. All other calls refuse it with no change |
| 7 | Major | The rule "in use already" could not be built | exact rule on the private page |
| 8 | Major | "WhatsApp wins later" had no way, and would hit two people with one number | rule dropped; the owner sees "Possible duplicate" as today |
| 9 | Major | The code was looked up before we knew who asks | the gym server is asked first |
| 10 | Major | A lost answer or a second desk got "no match" | the nonce comes from the row, so the same question gets the same yes |
| 11 | Major | "30 minutes after" was stored nowhere | D1 step 0022, table `desk_door` |
| 12 | Major | The next app version could lock itself in "down" | at `silent` WhatsApp still opens |
| 13 | Major | Phone sign-in and Settings backup use the same kind of try | help line on the card; `WRONG_PAGE` with the next version; a scenario |
| 14 | Major | A member who joins this way has no backup | said in the owner summary; a scenario |
| 15 | Major | `setup` opened the card, but no phone gets a code then | left out of `auto` |
| 16 | Minor | Wrong source for the text of live functions | swap on `pg_get_functiondef`, as 0133 |
| 17 | Minor | Wrong route name; a rule about first names that is gone since 0103 | corrected; row deleted |
| 18 | Minor | Two places for the card | its own card above "Needs you" |
| 19 | Minor | Words | new words in design.md; the code stays on the screen |

Not read by the critic: `AppMembers.tsx`, the clean-up and delete functions, `join-online.html`, the help article. The builder reads them at 1.3, 2.5, 3.2 and 3.4.

Second reader, 28 Dec 2026, 14:06 (a fresh person who saw only the pictures of the real card): 17 points. Repaired: the title says whose WhatsApp is down; one word, "verify"; "their own number"; the two-names step has a way back; "Add member" is the strong button when nobody has the number; the end has its own title, "Done" and a help line; "MettleUp code" cannot be taken for the gym code; boxes as wide as they need. Not repaired: the round QR button of the panel lies over the last job button when the form is open (it does so on every long page today).

Found by the plan's writer while the card was drawn: the panel has no trainer role (a trainer is a staff person with a tick), so the rule "no card for a trainer" is gone.

Read by the plan's writer after the review, in the code: the state "the desk said yes" (`roster_id` set, `phone_checked_at` empty) opens the plan, check-in, pay and messages as a verified number does (0121 part 5, 0208), and the app reads "linked" from the membership only (`gymLinkOwed.ts readLink`).

## Review of the code by a fresh reader (28 Dec 2026, 16:05, commit 0b1bfa1bd)

No blocker. It read the database step, the server, HQ, the card and the page, and ran the server test (24 of 24). It did not read the browser test and the pictures; the Websites chat read those.

| What | Repair | Proof |
|---|---|---|
| The line "Number verified at the desk by" would also show for an older yes to a typed number | new mark `by_code`; the line reads only these rows | 0227 test "5owner reads, typed number" |
| The row of a try did not say which kind of yes it holds | the row says it | `deskCode.test.mjs`, first test |
| Wrong tries were cleaned only at the next wrong try | the daily clean-up does it | `phoneCode.test.mjs`, clean-up |
| No test with an ended yes | test added | 0227 test "5too late" |
| 0146, 0167, 0175 or 0210 run again would take parts of 0227 away | a note at the top of 0227 | |

Does 0227 still fit after the steps of 28 Dec evening? Yes: they change none of its functions; 0210 must run first, and 0227 looks for that itself.
