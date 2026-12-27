# Review: desk-lists-and-amounts

## Review 1 (fresh critic, 24 Dec 2026): NOT READY, 18 finds

Each claim was read in the code first (wt-admin-callme, f4c0ce2da). Nothing was run. Where Review 2 says otherwise, Review 2 holds.

| No | Find | True? | Answer |
| --- | --- | --- | --- |
| P1-1 | Listed while the freeze runs | Yes, the old sum did that | New rule in D1: never while it runs; then from the latest of last visit, last day of the freeze, first day of the plan. Test reads each day |
| P1-2 | Days given on the day he is back hide him for weeks | Yes: ExtendMembershipSheet.tsx:4-5, up to 365 days in data/local.ts | D1 step 2 leaves such a freeze out. It also looks 3 days back, because the owner may give the days a day or two later. Wrong sentence in the proposal corrected |
| P2-3 | The phone still sends "We haven't seen you" | Yes: autoReminders.ts, 0029; off at first | Promise taken out; stands in "Not in it" |
| P2-4 | The assistant's free words | Yes: assistant/plan.ts writes the reason as said | Only Gift and Reward at the start are left out; test with "was ill" |
| P2-5 | A freeze on the old plan hides a renewed member | Yes | The assistant uses the same function; a freeze from before the gap is left out |
| P2-6 | The lists do not know the new plan's first day | Yes: `riskBandFor` reads `daysSinceVisit` | Same function; Ravi's scenario names each list |
| P2-7 | A later freeze, gift or reward writes over the first | Yes: `extraDaysAt` and `extraDays` hold one | Each freeze is saved in its own row (`freezes`); for older ones workout-offer lines are skipped as in `handPauseFor` |
| P2-8 | Save the pause's own days | Yes, and the server keeps them | `crm_push` in 0024 is the newest in the files; it writes the data whole. Not read live. Taken in |
| P2-9 | More ways to type an amount; import comma | Yes: `parseImportMoney` removes every comma | All forms are in D5 and task 1.3. The import gets one line and its own test (1.4), and does not use the shared reader: it also reads "(paid)" and "lakh", and a full change could move "150,000" |
| P2-10 | "10%" works today | Yes, digits only are kept | One "%" at the end is removed; a rupee sign is refused |
| P2-11 | Role table wrong | Yes: `freeze: false` for staff; assistant and offers are the owner's; roles are owner and staff | Table, specs and task 3.3 corrected |
| P3-12 | A pause between two plans | Yes | Refused when no gym plan covers the first day; new words W1 |
| P3-13 | The money box loses its text; line shows twice; flashes | Yes for the old plan | Text is kept on the draft; one line, after leaving the box; saving is blocked at once |
| P3-14 | Cut at 14 letters | Yes | 24 |
| P3-15 | An offer line would go away | Yes | Nothing goes away: W4a gives the offer with its price and no saving |
| P3-16 | Both start conditions | Yes | Task 0.1 |
| P3-17 | Name the boxes in the source test | Yes | Task 1.7 |
| P3-18 | "Had a freeze" while it runs; red tile | Yes: MemberDetail.tsx:599 | "On a freeze", no red, until it ends or he comes |

Refused: nothing. One part is done in another way: P2-9, the import keeps its own reader.

Items 1 and 2 grew (a new field and one rule for eight places), so they are part B of the tasks. Part A can be built and landed without it.

## Review 2 (critic, 24 Dec 2026): part A READY after small repairs, part B NOT READY

Each point was read in the code first (wt-admin-callme). Nothing was run.

| No | Find | Answer |
| --- | --- | --- |
| B1 | The "days owed back" test is wrong | Taken out, with the 3 days before. The new rule: last day, second visit day after `from`, or end of cover (D1 step 3) |
| B2 | Two visits in the 7 days before `from` could also end it | Not taken, written as accepted. A member who trains as usual and falls ill today looks the same (examples 1 and 3), and would be listed on day 9 while ill |
| B3 | Work the examples out again | Table of 14 in D1; a small model of the rule gave the same days, and it also gave the result of each amount in task 1.3. Only 5 of the critic's 14 were named in the message, and they are in it (2, 3, 5, 11, 13); example 8 is the sixth named case, accepted. The other 8 are mine: the critic must hold his own list against them |
| B4 | Freeze days up to the day it ended | D1 step 7; only days that a plan covers, so a freeze before the first plan does not shorten the count |
| B5 | Leave out by the plan's end; `start` null; one rule; `days` required | D1 steps 1 to 3, D2 |
| B6 | No label when he came today or yesterday | D1 step 6 |
| B7 | "Yes, close the request" passes the days | True: PlanRequestsCard.tsx:278 passes only two ids. It now replaces the row of the days given by hand, so one pause is not two freezes |
| B8 | Move the old single freeze; read a newer `extraDaysAt` | `freezesOf`. It moves at a gift too, because a gift writes over `extraDaysAt` |
| B9 | Found on the way | `awayDaysN + 1` in `riskBandFor` step 3: without it a new member whose plan starts after joining would be listed one day later than today (example 13) |
| A1 | Spaces, "15,00", "99999k" | True: `parseRupeeInput` removes all spaces and reads "15,00" as 15. D5 steps 4 to 6, task 1.3. The import reader does not change for these |
| A2 | Compare with the true saving | D6: null only at the `return` |
| A3 | "Done changing" sets `typing` to false | D5 |
| A4 | Words when a later plan is booked | W1b. The button is called "Freeze / extra days" (MemberDetail.tsx:1482) and works on the plan that ends last |
| A5 | Mark the lines of part B | "only with part B" in tasks, summary, tables, words, impact map |

## Review 3 (critic, 24 Dec 2026, 18:50): part B READY AFTER SMALL REPAIRS

| No | Repair | Where |
| --- | --- | --- |
| R1 | A freeze given by hand is ended by visits only after he came back from 8 or more days away; a pause from the app as before | D1 step 3, example 15, Accepted, spec, state table, owner summary |
| R2 | A second freeze by hand inside the first moves on | D1 step 3, example 16 |
| R3 | "Not back yet" after a freeze or a gap, until he comes or is listed | D1 `patternSummary`, W6, spec |
| R4 | A gym challenge line does not hide an old freeze | D1 `freezesOf`, task B.1 |
| R5 | A training pack also gets `freezes`; `gymTerms` decides if they count | D1, state table, task B.1 |
| R6 | Never came: "Not settled in" in the first month; the row of the days given by hand is found by `extraDaysAt` | D1 |
| R7 | Example 4; step 7 is 0 with no freeze; the assistant's list in the impact map; an app pause from before the update; a freeze by mistake | D1, state table, impact map |

A small model of the repaired rules (not the app's code) ran examples 1 to 16 and the critic's five more: all fit. The five: 7 days on 0 with visits on 3 and 7, ends 7, listed 17; 7 days on 0 and 7 more on 7, ends 14, listed 24; a pause from the app 12 to 21 and a stop after day 1, listed 11, off 12 to 21, listed again 31; plan ended on -5, 15 days on day 0, renewed on 11, runs to 15, listed 25, and renewed on 14 after a gap, listed 24; joined on day 0, 7 days on day 0, never came, listed 13.
