# Verify: closed-days-are-not-staying-away (R-1364)

## The 9 finds of D-13, one row each (read in the code of this branch, 27 Dec 2026)

| Find | State | Where |
| --- | --- | --- |
| FN-B-switch-panel-forms-01: a freeze still reads "stopped coming" | Closed by R-1201 | logic/attendance.ts awayFacts (freezes); test/crm/freezeDays.test.ts |
| FN-B-switch-panel-logic-1-a-03: closed days count as staying away | Closed by this change | logic/attendance.ts quietDays; test/crm/quietDays.test.ts |
| FN-B-truth-panel-assistant-b-01: two different lists | Closed by R-1201; the closed days are in both lists with this change | assistant/answer.ts and suggestions.ts call awayFacts |
| FN-B-truth-panel-assistant-b-02: "not seen for months" in the first days back | Closed by R-1201 | awayFacts counts from the first day of a new plan after a gap |
| FN-B-truth-panel-logic-1-b-01: the AI counts a member who renewed today | Closed by R-1201 | the same |
| FN-B-truth-panel-screens-1-b-01: green "Training" beside a red "Last visit" | Closed by this change | logic/attendance.ts lastVisitIsLate; ui/screens/MemberDetail.tsx |
| FN-B-switch-phone-shop-1-a-02: a reminder on a closed day | OPEN, member app | Card R-1344, row F492 (Mobile chat, after 0.88.0) |
| FN-B-switch-phone-shop-2-a-01: a reminder during a pause | OPEN, member app | The same |
| FN-B-truth-phone-shop-2-b-01: a reminder the day after a new plan | OPEN, member app | The same |

## Each scenario of the spec and its proof

Try-out run 52039883139 (27 Dec 2026, code of 09b923ca8 with the newest main): 28 of 28 browser tests and 4,763 of 4,763 panel tests green; quick check 52039883063 green. Run 1 (52037910325) was red: the tests of this change were wrong in 4 places and one mark had no test (fault row TF-482).

| Scenario | Proof (under apps/dashboard) |
| --- | --- |
| the gym was closed for 7 days | test/crm/quietDays.test.ts "the gym opens again: on no list"; e2e/closed-days-uat.spec.mjs (10 closed days; Meena is on no list); pictures losing-the-habit |
| the member really stays away | test/crm/quietDays.test.ts "she still does not come: listed after 10 days that count, everywhere on the same day"; e2e/closed-days-uat.spec.mjs (Kavita: 10 September to 17 October = 37 days, as the page says) |
| a usual week | test/crm/quietDays.test.ts "a usual week with a closed Sunday" and "a usual gym: the same day as before" |
| a gym that writes down only some visits | test/crm/quietDays.test.ts "a register kept from Monday to Thursday" and "a new gym with 4 visit days" |
| a long closure | test/crm/quietDays.test.ts "closed for 5 weeks" and "before and after the first check-in" |
| one of two branches is closed | test/crm/quietDays.test.ts "members who trained at the other branch do not open this one" |
| the AI Assistant | test/crm/quietDays.test.ts "the assistant says that these days are not counted, and only then" |
| a new member and a closure | test/crm/quietDays.test.ts "a new member with one visit is not 'Not settled in'" |
| a freeze and a closure together | test/crm/quietDays.test.ts "a freeze that ends inside the closure" |
| nobody is on the list after a closure | e2e/closed-days-uat.spec.mjs, end; test/crm/quietDays.test.ts "the empty list names the closed days"; pictures empty-list |
| a weekly member after 15 days | test/crm/quietDays.test.ts; e2e/closed-days-uat.spec.mjs (Pooja: "Training", not red); picture member-pooja |
| a new member who stopped | test/crm/quietDays.test.ts "'Not settled in' and red from 14 days on" |
| no plan runs | test/crm/quietDays.test.ts "no plan runs: from 14 days on, as before" |

## Pictures

12 pictures of run 52039883139 (phone 360x800 and computer 1280x900, dark) read on 27 Dec 2026 with the skills impeccable and ui-ux-pro-max. Numbers against the test data: Kavita 37 days and 5 weeks (red), Meena 11 days ("Not back yet", white), Pooja 2 weeks ("Training", white), Ravi today. The menu count, the tab and the tiles all say 1. Seen and older than this change: "Every 1 day" for a member who comes each day.

## Whole run, landing and live look

28 December 2026, 19:43 to 19:45 IST, on the test gym Crispy Curves, on the live gym panel 6ba77938 (from a824396b4; whole run 52185508595 and journeys J1 to J8 52185610735 green).
Today opens and the card "Losing the habit" is there. The test gym has too few visits to fill it, so a real closed week was not seen live.
37 server calls of Today, none failed; no fault line in the browser. "What's new" has its 18 lines for 28 December.
