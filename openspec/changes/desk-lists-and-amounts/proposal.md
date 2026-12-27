# True lists and true amounts at the desk (change id: desk-lists-and-amounts)

PRIVATE until the build. Read against the folder wt-admin-callme, commit f4c0ce2da (24 Dec 2026; it holds the built part of desk-day-fixes). The files of items 1 to 5 are the same in wt-admin-mail. Nothing here was run; every fault is read in the code.

## Owner summary

**What goes wrong today.** (1 and 2 are repaired only with part B.)
1. Asha is ill, and the desk gives her a freeze of 15 days. Ten days later the panel lists her under "Losing the habit" and in the group "Stopped coming", and offers the message "we haven't seen you".
2. Ravi stayed away for two months and renewed two days ago. The same lists, and the AI assistant, name him as if he had stopped coming on his new plan.
3. A member's plan ends on 10 January. In the app he asks to pause from 20 to 30 January. Approve adds 11 free days to a plan that is over before the pause starts.
4. The AI assistant fills in a new member with the plan Gold, which has a joining fee of ₹500. The desk picks Silver, which has none. The ₹500 stays in the price.
5. In the assistant's money box a pasted "Rs. 1500" becomes ₹0.15, and a typed "1499.50" becomes ₹1,49,950.
6. In a ready offer message a price typed "1499.00" goes out as ₹1,49,900. A discount typed "10.0" goes out as 100%. In an Excel import "1499,50" becomes ₹1,49,950.
7. A member on a 3-month plan reads "save ₹2,000 over paying month by month". The sum compares with his own 3-month plan, so the words are wrong.

**What changes for you.** (1 and 2 only with part B.)
1. Asha is not listed while her freeze runs. After it, the panel counts from its last day. Her page says "On a freeze". When she comes back after being away, the freeze is over on her second visit day.
2. For a member who came back, every list counts from the first day of the new plan.
3. Approve adds nothing and says: "No gym plan runs on 20 Jan 2027, when this pause starts. Decline it, or sell a plan first." When a next plan is booked, it names the button "Freeze / extra days" in place of a sale.
4. Another plan brings its own price and its own joining fee.
5. and 6. The box keeps what you typed. "Rs. 1500", "1500 only", "1.5k" and "1499.50" are read right, and "1499,50" in an Excel import too. When the panel cannot read an amount, it says so, and nothing can be saved or sent with it.
7. The message says "over renewing your 3-month plan each time". When the lengths cannot be compared, the offer stays, with its price and no saving.

**You will notice (only with part B):** the "Losing the habit" number can go down, because members on a freeze, and members who just renewed after a gap, leave it for that time. When you give days to a member who is back already and he then never comes again, he is listed only after those days.

**Cost.** ₹0. No database step, no app release, no new screen. One panel deploy, on your yes.

**Questions for you.** None. No price, no default and no removal is in it.

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | Lists without members on a freeze (only with part B); true amounts in the assistant and in offers; the reason why a pause cannot be approved | Decline, or sell a plan first |
| Front desk (also a trainer: the panel has only owner and staff) | The same lists (only with part B) | As today: on a pause only Decline; no assistant and no offers |
| Member | True words about the saving; true offer prices | As today |
| HQ | Nothing | Nothing |

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner gives a freeze (only with part B) | Every desk of the gym | He leaves the lists | This device at once; others at their next refresh, as every save today |
| A pause cannot be approved | The owner who tapped | A line on the request | At once |
| The desk then declines it | Member | The answer in the app, as today | As today |
| An amount cannot be read | The person who types | A line on the card or under the box | When he leaves the box; saving is blocked at once |

## Mentor view

- **Right problem: yes, but smaller than the last batches.** No P1 row is open, and every open P2 row stands in another plan. These are the P3 rows that a desk or owner is most likely to meet. How often was not counted.
- **Items 4, 5 and 6 matter most:** a wrong amount can be saved or sent to many members.
- **Items 1 and 2 are the largest part,** so they stand alone in the tasks (part B) and can be left out. A pause from the app has its true days. For a freeze given by hand the panel takes the day it was given as the first day; a "from" box would be a new form.
- **If you want to drop one, drop item 3.** It needs a member who picks days after his plan ends.
- **What not to build now:** days on which the whole gym was closed, and one single list for "stopped coming" and "no visit in 10 days".
- **Risk (part B):** a member who comes once in a freeze and then stops, or who gets his days when he is back and then stops, is listed only after the freeze ends.
- **My recommendation:** build all seven as one change, after desk-day-fixes and member-told-right are on main.

## Root cause

**1 and 2 (only with part B):** the days away are counted from the last visit only; nobody listed a member with a freeze or after a gap. Stage: user-state table. Type: GOOD-CASE-ONLY.
**3:** the check asks "is there a plan", not "does it still run on that day". Stage: user states. Type: GOOD-CASE-ONLY.
**4:** the Sell form works out price and fee together; the assistant's card has its own short copy. Stage: "which older screens do this same job". Type: SAME-JOB-TWO-WAYS.
**5 and 6:** the panel has one strict reader of rupees, and these boxes do not use it. Stage: the same. Type: SAME-FACT-TWO-RULES, a repeat.
**7:** the words were written for a 1-month plan. Stage: user states. Type: GOOD-CASE-WORDS, a repeat.
**Fix for the stage:** a source test refuses a money box in the assistant or in the offers that throws away characters by itself. The builder adds these rows to D:/Brain/Dev-Framework/gap-register.md with this change id.

## Which older screens can do this same job

| Job | All the places | After this change |
| --- | --- | --- |
| Say who stopped coming | Today card, Visits tab, menu number, Messages group, WhatsApp box, member page, owner numbers, assistant | All follow one rule for a freeze and for a new plan after a gap |
| Add pause days | Approve on a request; "Freeze / extra days" on the member page; Excel import | Approve refuses a pause on a day with no plan. By hand stays free: the owner may give days to an ended plan on purpose. The import stays as today (LIST.md) |
| Price of a picked plan | Sell form, Add member, assistant | One rule, `saleDefaults` |
| Type rupees | Sell, Collect, Plans, Expenses (strict reader today); assistant; offer messages; Excel import | Assistant and offers read with the strict reader; the import keeps its own, with its comma fault repaired |

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| A member who joined today is not "not seen" | R-593, 15 Nov 2026 | Unchanged |
| "joined N days ago" counts from the joining day | R-600, 16 Nov 2026 | Unchanged |
| One person, one conversation: a plan that ends in 7 days belongs to the renewal list | logic/attendance.ts | Unchanged |
| Before a second pause the desk is asked | R-1182 | Unchanged; that question comes first |
| No second joining fee for a member who had a plan | R-978 | Now also after another plan is picked in the assistant |
| A saving under ₹300 is not named | 3 Nov 2026 | Unchanged |
| No offer line goes away | manager of this lane, 24 Dec 2026 | desk-messages |

## Not in it

- **The member's phone:** when the owner switched on the reminder "We haven't seen you" (it is off at first), the app still sends it 14 days after the last visit, also during a freeze. It needs a database step and an app release.
- A freeze given before 23 Dec 2026 has no saved date, so it does not count. Free words from the assistant that mean a gift but do not start with "Gift" count as a freeze.
- Days on which the gym was closed (rest of row 119).
- The same free pause days through an Excel import (row 118, second line).
- The Pay MettleUp amount box (row 235, P4), and the welcome message with a booked plan (row 74).
- No new design: words in places that exist, one line under a box, one other word on a label.

## Impact

apps/dashboard/src/crm: types, store, data (local, cloud, adapter), logic (attendance, planRequests, money, importMembers, messageTemplates, renewOffer, whatsapp, whatsNew), assistant (answer, suggestions, plan, ui/Cards), shop/MessagesSection, ui/PlanRequestsCard, ui/screens/MemberDetail, lang/hinglish; tests. deploy/panel/helpArticles.js. docs/system-map. No file of supabase, deploy/hq, apps/hq or apps/mobile.
Shared with other plans: member-told-right edits MessagesSection, assistant/plan.ts, hinglish, whatsNew and helpArticles in other places; item 4 of desk-day-fixes (it waits for the owner) edits renewOffer. Whoever lands second joins the two by hand and runs both test sets.

## Gate

- Lane: Full (money amounts and member lists change)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes for audit fixes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
- Critic review: review 1, 24 Dec 2026: NOT READY, 18 finds; review 2, 24 Dec 2026: part A READY after small repairs, part B NOT READY; review 3, 24 Dec 2026: part B READY AFTER SMALL REPAIRS; all answered in review.md
- Preview: no: it changes the admin panel, not the Android app
- No new design: words and one line in places that exist today
- Needs his own yes later: the panel deploy
