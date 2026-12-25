# Verify

Read by a fresh reader on 25 Dec 2026 against cloud run 51737540212 (commit f7b614c53). The same tests, and the tests that were new then, ran green in cloud run 51793409350 on c29d09e51, the commit that landed. PASS = the named test ran green in that run. PARTLY = the part that is written there was not tried. WAITS = not built, it waits for an answer.

Paths are under apps/dashboard. E = `e2e/desk-day-fixes.spec.mjs`, U = `test/crm/deskDayFixes.test.ts`, R = `e2e/desk-request-parts.spec.mjs`, O = `test/crm/oldDuesSaid.test.ts`, P = `test/crm/renewPay.test.ts`.

Counts: PARTLY 2, PASS 23.

## old-dues

| Scenario | Proof | Verdict |
| --- | --- | --- |
| one old plan, waiting | R, "R-1203 phone / computer: a renewal request says what is owed on an old plan, and never "nothing to collect""; O, "waiting: her old plan, never the plan of another member" | PASS |
| one old plan, approved and paid online (the reported case) | R, the same R-1203 test | PASS |
| one old plan, approved and not paid online | P, "R-1203: sentences that already ask for money do not change with old money" and "test-mode money, a payment that failed or was never finished, or none: collect it at the desk, as before"; O, "approved: the new plan is not an old one, also before the server has named it" | PASS (in parts; no browser test has both lines together) |
| said paid by UPI | P, "R-1203 UPI payment saved: ..." and "R-1203 UPI payment on a plan that is paid already: ..." | PARTLY: both sentences are checked; "the line stands below" is not (no test has a UPI request with old money on the card) |
| a UPI payment of more than the plan costs | P, "R-1203 UPI payment of more than the plan costs: ..." (other amounts, same words) | PASS |
| more money online than the plan costs, in "Paid online, receipt not made" | R (`desk-request-parts`), "R-1203 part: phone: more money online than the plan costs is not given back while another plan has money due" (an old plan, a booked plan, no other plan). A booked plan counts too: decided right, the code stays | PASS (new tests written; ran green in 51793409350) |
| the desk sold the plan by hand for this request | O, "the plan that the desk sold by hand for this request is not an old one"; `test/crm/requestDoneByHand.test.ts`:176-177 (exactly 1 hour before yes, 1 ms more no) | PASS |
| the new plan is not on this device yet | P, "R-1203 paid online, the plan is not on this device yet: ..." | PASS |
| two old plans | R, the same R-1203 test; O, "the line of a request: none, one plan, two plans" | PASS |
| the old plan has the name of the new plan | O, "an old plan with the name of the new one is told by its first day"; R (`desk-request-parts`), "R-1203 part: phone: an old plan with the name of the new one, and two old plans in the renew form" | PASS (new tests written; ran green in 51793409350) |
| declined, or a pause | O, "declined, or a pause: nothing"; R, the same R-1203 test (declined) | PASS |
| cancelled, booked, or paid in full | O, "cancelled, booked, and paid in full are not old dues; a booked plan whose pay-by day has come is"; P, the "R-1203 ..." rows with 0 | PASS |
| the new plan itself | O, "approved: the new plan is not an old one, also before the server has named it"; R (Asha) | PASS |
| offline | R (`desk-request-parts`), "R-1203 part: phone: the internet goes while the card is open: the old money still stands, from the records of this device" | PASS (new tests written; ran green in 51793409350) |
| front desk and trainers | R (`desk-request-parts`), "R-1203 part: phone: the front desk and a trainer read the same line, and no gym total" | PASS (new tests written; ran green in 51793409350) |
| old money (assistant) | O, "old money: one more row, last, and it says that this card does not take it" | PASS (nobody has seen it on a screen) |
| no old money (assistant) | O, "no old money: the five rows as before" | PASS |
| while it saves | O, "while it saves, the plan of this same card is not an old one" | PASS |
| one old plan in the form | `e2e/desk-money-true.spec.mjs`:249, 256-257, "R-1186 phone / computer light / dark: Today, Dues, members and Renew say what is due now, and booked money apart" | PASS |
| two old plans in the form | O, "the row of the renew form names one plan; for two the form keeps its own words"; R (`desk-request-parts`), "R-1203 part: phone: an old plan with the name of the new one, and two old plans in the renew form" (Payment step, and Check and save) | PASS (new tests written; ran green in 51793409350) |
| still works: a new person | `e2e/desk-money-parts.spec.mjs`, "R-1186 part: phone / computer: Renew with only booked money or a cancelled plan, Add member, the gap, and paying early" | PASS |
| still works: no old money, the same words | P, the "R-1203 ..." rows (no old money, and 0) | PASS |
| still works: Members, Dues and receipts | O, "its sum is the "due now" of every other page"; `desk-money-true.spec.mjs` (Dues, Members, receipt) | PASS |
| still works: the other assistant cards keep their rows | O, "still works: the other assistant cards keep their rows, also for a member who owes on a plan" (5 cards) | PASS (new tests written; ran green in 51793409350) |
| still works: The whole panel has a Hinglish line for each new line | O, "in Hinglish too"; `test/crm/hinglish.test.ts`, "every t('…') in the app has its Hinglish"; `desk-money-true.spec.mjs`:460 (form row) | PARTLY: "the sentences of the request card stay English" is not checked |
