# Verify

Read by a fresh reader on 25 Dec 2026 against cloud run 51737540212 (commit f7b614c53). The same tests, and the tests that were new then, ran green in cloud run 51793409350 on c29d09e51, the commit that landed. PASS = the named test ran green in that run. PARTLY = the part that is written there was not tried. WAITS = not built, it waits for an answer.



Counts: PARTLY 2, PASS 47.

## specs/desk-messages/spec.md

| Scenario | Proof | Verdict |
| --- | --- | --- |
| a 3-month plan (the reported case) | `launchFixes.test.ts`, "a 3-month plan: "over renewing your 3-month plan each time"" | PASS |
| Hindi and both | `launchFixes.test.ts`, "Hindi and both name the 3-month plan too" | PASS |
| lengths that do not fit | `launchFixes.test.ts`, "lengths that do not fit: the offer stays with its price and no saving" and "a 4-month member with a 6-month and an 8-month plan on sale is offered the same plan as before" | PASS |
| still works, a 1-month plan | `launchFixes.test.ts`, "renewal: the 12-month plan saving from the gym’s own prices, then the plan price to pay" and "still works: a 1-month plan says "over paying month by month", with the same amounts" | PASS |

## specs/plan-requests/spec.md

| Scenario | Proof | Verdict |
| --- | --- | --- |
| the plan ends first (the reported case) | `planRequests.test.ts`, "the plan ends first: no days, and it says why (also when the plan is over already)"; e2e D, "requests, {size}, {theme}: the plan ends first (the reported case)" (line, still pending, end date unchanged) | PASS |
| the plan is over already | `planRequests.test.ts`, "the plan ends first: no days, and it says why (also when the plan is over already)" (planFreeze takes no "today", so one case proves both days) | PASS |
| a next plan is booked | `planRequests.test.ts`, "a next plan is booked for that day: the days go on it" | PASS |
| between two plans | `planRequests.test.ts`, "between two plans: it names the button that gives the days by hand" | PASS |
| the front desk | e2e D, "requests, phone: the front desk"; `planRequests.test.ts`, "the front desk has Decline only, as before" | PASS |
| the pause starts on the last day | `planRequests.test.ts`, "the pause starts on the last day, or on the first day, of a plan: all its days are added" | PASS |
| a late answer | `planRequests.test.ts`, "a late answer: the pause started while the plan ran, so all its days are added after the plan ended" | PASS |
| still works, a second tap | `planRequests.test.ts`, "still works: a second tap finds the days and adds nothing"; `e2e/request-done-by-hand.spec.mjs`, "R-1182 phone: a pause at the front desk, 3 states" (third member: Approve closes it, nothing saved) | PASS |
| still works, days given by hand | `e2e/request-done-by-hand.spec.mjs`, "R-1182 phone {theme}: a pause that the owner gave by hand is not given twice without a question"; `requestDoneByHand.test.ts`, "a renewal by hand, or a pause by hand; nothing for a request that nobody did" | PASS |

## specs/typed-amounts/spec.md

| Scenario | Proof | Verdict |
| --- | --- | --- |
| pasted with Rs. (the reported case) | `money.test.ts`, "%s is ₹1,500" (all 8 texts); the box itself: e2e D, "new member, another plan (the reported case)", "typed with paise, pasted with Rs., cannot be read, emptied: a payment" and "...: an expense" | PASS |
| typed with paise | e2e D, the same three tests (moneyBox: box shows 1499.50, row shows ₹1,499.50); `money.test.ts`, "reads paise with a point or a comma, and lakh commas" | PASS |
| cannot be read | `money.test.ts`, ""%s" cannot be read" (all 5 texts); `assistant/planExecute.test.ts`, "each of the four drafts with money: exactly one amount problem" and "it is never saved: no credit is spent and nothing is written"; e2e D, the same three tests (blocked at once, one line, "Done changing", "Change something") | PASS |
| emptied | e2e D, "...: a payment" and "...: an expense" (empty "Amount" gives "The amount must be more than ₹0.") | PARTLY: "“Paid now” is empty: it means nothing now" is not checked. moneyBox empties the box and types on without reading the row. Missing: in e2e D, "new member, another plan", after `box.fill('')` the row "Paid now" says "Nothing now" and the save button is enabled |
| still works, a normal sale | e2e D, "new member, another plan (the reported case)" (payment 1,500 and plan saved); "...: a payment"; "...: an expense" | PASS |
| new member, another plan (the reported case) | `assistant/planExecute.test.ts`, "new member, another plan: Gold with a fee of ₹500, then Silver with none"; e2e D, "new member, another plan (the reported case)" (shown ₹1,500, saved joining fee 0) | PASS |
| new member, a plan with a fee | `assistant/planExecute.test.ts`, "new member, a plan with a fee: Gold in place of Silver"; e2e D, the same test (₹2,500) | PASS |
| a renewal | `assistant/planExecute.test.ts`, "a renewal: no joining fee is added" | PASS |
| no plan | `assistant/planExecute.test.ts`, "no plan, or a plan that is not on sale: price and joining fee are 0" | PASS |
| a price with .00 (the reported case) | `messageTemplates.test.ts`, "a price with .00: 1499.00 is ₹1,499 in the English and the Hindi message"; e2e D, "a price with .00 (the reported case)" (the message that goes out) | PASS |
| a discount in percent | `messageTemplates.test.ts`, "a discount in percent: 10.0 and "10%" are 10%; 10.5, 150 and "₹10" are not read"; e2e D, "a discount in percent" (line, send blocked) | PASS |
| a price that cannot be read | `messageTemplates.test.ts`, "a price that cannot be read, or above ₹10,00,000, keeps the box empty in the words"; e2e D, "a price with .00 (the reported case)" (abc, 1000001) | PASS (the plan words were older than the screen; corrected on 25 Dec 2026) |
| still works, whole rupees | `messageTemplates.test.ts`, "still works: whole rupees"; e2e D, "offers, phone: still works, whole rupees, and a price with paise in "Student offer"" | PASS |
| a decimal comma | `importMembers.test.ts`, ""1499,50" is ₹1,499.50" | PASS |
| still works, commas that group | `importMembers.test.ts`, "still works: commas that group, "/-" and "k"" | PASS |

## specs/visit-lists/spec.md

| Scenario | Proof | Verdict |
| --- | --- | --- |
| ill with a freeze (the reported case) | `freezeDays.test.ts`, "the reported case, on each day to 12 days after it: ..."; e2e D, "who stopped coming, ..."; the WhatsApp box: `e2e/desk-request-parts.spec.mjs`, "R-1201 part: phone: the WhatsApp box offers "Haven’t seen you" before a freeze, and not on it" | PASS (new tests written; ran green in 51793409350) |
| every day of the freeze | `freezeDays.test.ts`, the same test (days 0 to 27, one by one) | PASS |
| away after the freeze | `freezeDays.test.ts`, "listed after the freeze: the true days since the last visit are named" and "1. ill, 15 days"; the sentence from that number: the riskReason tests in `attendance.test.ts` | PASS |
| comes in once while ill | `freezeDays.test.ts`, "4. comes in once while ill" | PASS |
| really back | `freezeDays.test.ts`, "5. really back on days 18, 19, 20" (listed on 30); that the second visit ends it: "10. the same, back on 15 and 16" | PASS |
| travel, told before (accepted) | `freezeDays.test.ts`, "15. travel, told before (accepted)" | PASS |
| a second freeze inside the first | `freezeDays.test.ts`, "16. 30 more days on day 3" | PASS |
| days owed back, and she trains again | `freezeDays.test.ts`, "7. days owed back, trains again" | PASS |
| days owed back, and she never comes again (accepted) | `freezeDays.test.ts`, "6. days owed back, never comes again (accepted)" | PASS |
| not "Not settled in" for the ill days | `freezeDays.test.ts`, "11. ill in the first month: not "Not settled in" for the ill days" | PASS |
| a pause that the owner gave by hand | `local.test.ts`, the two "Yes, close the request" tests; the tap: `e2e/request-done-by-hand.spec.mjs`, "R-1182 phone light / dark: a pause that the owner gave by hand is not given twice without a question" (now reads the saved freezes) | PASS (new tests written; ran green in 51793409350) |
| a pause approved from the app | `freezeDays.test.ts`, "9. a pause from the app, 12 to 21"; `planRequests.test.ts`; `local.test.ts`; the tap on Approve: `e2e/desk-request-parts.spec.mjs`, "R-1182 part: phone: two desks approve one pause at the same second: ..." and `e2e/request-done-by-hand.spec.mjs`, "R-1182 phone light / dark: a pause that the owner gave by hand is not given twice without a question" (both now read the saved freezes) | PASS (new tests written; ran green in 51793409350) |
| never came | `freezeDays.test.ts`, "12. never came: listed 6 days after the freeze, by then past the first month" | PASS |
| free words from the assistant | `local.test.ts`, "a freeze and free words are kept; a gift and a reward are not"; `freezeDays.test.ts`, "begins on the day it was given; a reward line of the server after it changes nothing" and "a gift, a reward, no line, or no stamp: no freeze" | PASS |
| a gift after a freeze | `local.test.ts`, "two freezes and then a gift: each freeze keeps its days"; `freezeDays.test.ts`, "begins on the day it was given; a reward line of the server after it changes nothing" | PASS |
| the member's page | `freezeDays.test.ts`, "the label on the page: on a freeze, not back yet, then the band; with a visit today "Training""; e2e D, "who stopped coming, ..." (label, "Last visit" not red) | PASS (the plan words were older than the screen; corrected on 25 Dec 2026) |
| still works, a member with no freeze | `freezeDays.test.ts`, "still works: a member with no freeze has the same numbers as before" and the "without a freeze" part of the examples; the old cases of `attendance.test.ts` (lists, bands, sentences) | PASS |
| renewed after a gap (the reported case) | `freezeDays.test.ts`, "14. a new plan after a gap: counted from its first day; the freeze of the old plan changes nothing"; `assistant/awayIdea.test.ts`, "renewed after a gap 2 days ago, last came 60 days ago: not named (the reported case)". Today, Visits, menu number and the group all read the same list (atRiskList) | PASS |
| a freeze on the old plan | `assistant/awayIdea.test.ts`, "a freeze on the old plan changes nothing; 12 days into the new plan he is named with his true days" | PARTLY: the words "Last came 60 days ago" are not checked for him. The test reads the idea ("no visit in 60 days"); `assistant/answer.test.ts` reads "Last came" only for a member with no gap. Missing: in awayIdea.test.ts, the row of answerAsk('list_members') for Ravi has that detail with 60 |
| still works, renewed without a gap | `assistant/awayIdea.test.ts`, "still works: the plans follow each other and the last visit was 11 days ago" | PASS |
| still works, joined today | `assistant/awayIdea.test.ts`, "joined today with no visit is NOT counted; joined 12 days ago with no visit is; last came 11 days ago is; 9 days is not" | PASS |
