# Review of request-done-by-hand

Reviewer: goldfish-critic (fresh, read only), 23 Dec 2026. It ran nothing. 15 findings, 8 of them block. The main fix (the server closes the request) is right.

| # | Finding | Answer |
|---|---|---|
| 1 block | Money paid online for the request gets no receipt after a hand sale | Fixed. The sweep uses the plan of the approved request (D7) |
| 2 block | Typing in or importing the plan of today closes the request as "renewed" | Fixed. One rule D0: never imported, starts at most 7 days before the request |
| 3 block | Approve can still sell twice: wrong desk clock, old list, waiting offline sale | Fixed. Approve sends and reads again first; no clock is compared (D4); the list is read when an alert leaves (D6) |
| 4 block | "Decline" still says "said no" after the job was done | Fixed. The same question at Decline; staff cannot decline such a pause (D4, D5) |
| 5 block | The app names the plan that was asked for, not the one that was sold | Fixed. The server writes the sold plan (D1) |
| 6 block | The pause question comes when it must not, and is missing after a renewal | Fixed. A stamp on the plan (D5) |
| 7 block | The clean-up can stop the migration and sends odd messages | Fixed. Suspended gyms are left out; old requests close in silence (D3) |
| 8 block | A big import can time out | Fixed. The pending request is read first (D1), test with 1,000 plans |
| 9 | The joined-online question never comes (text date), and "Make member" has none | Fixed (D8) |
| 10 | An offline sale after another desk's Approve still makes two plans | The money was really taken, so both are saved; the desk now reads it (D10) |
| 11 | A wrong hand sale leaves a wrong date with the member | Fixed (D1, step 4) |
| 12 | The push has no year | Fixed in the summary |
| 13 | Tasks left decisions open | Fixed |
| 14 | Scenarios with no test | Added in the spec and in 1.1, 2.1, 3.4 |
| build | A plan sold up to 7 days BEFORE the request also matched rule D0 | Fixed 23 Dec: it must be sold after the request (server clock; the panel allows 1 hour) |
| 15 | Other screens that do the same job | Table in the design |

## Code review 23 Dec 20:12

7 findings, all fixed.

| # | Finding | Answer | Commit |
|---|---|---|---|
| 1 must | A one-day pass sold by hand closed a request for 3 months, told the member "Approved ... till today" and stranded online money | Fixed. The server closes by itself only for the plan that was asked for, or 15 days or more (D0, the narrow rule), in the sale, the clean-up and the sample gym | e33ee5979 |
| 2 must | The clean-up dated old answers to the day of the sale, so the desk's list hid them and money for a sold plan read "Give the money back" | Fixed. decided_at = now() for each; still no note and no line for the member (D3) | 54d5966d3 |
| 3 | Two desks that approve one pause at the same time added the days twice | Fixed. The store looks for the request's mark inside the save (D5) | fb1307ce8 |
| 4 | After a refused "Yes, close the request" the words said that the request must not be approved | Fixed. New words, and the normal buttons come back (D4) | b3f250de1 |
| 5 | Online money went to a plan that was cancelled | Fixed. The first lookup skips cancelled plans (D7) | 2ad5c6a56 |
| 6 | The pretend server of the browser test closed any request with any plan | Fixed. It follows the rules of 0182 (D0 wide and narrow, saved after the request, no later plan); new cases: a day pass, and a refused "Yes" with 0182 live. Written, not run yet | 74180024c |
| 7 | Tests missing: clean-up with money waiting, two desks on one pause, NOT_DONE with 0182 live | Added with findings 2, 3 and 4 (supabase/tests/0182, requestDoneByHand.test.ts), and 4 also in the browser test | 54d5966d3, fb1307ce8, b3f250de1, 74180024c |

### Who uses which rule (finding 1)

| User | Rule | Why |
|---|---|---|
| 0182 sale trigger, also when the answer moves after a cancelled plan | narrow | It closes with no person asked |
| 0182 clean-up and its count | narrow | The same |
| Sample gym, `closeDoneByHand` (demoServer.ts) | narrow | It plays the server |
| 0182 `owner_decide_plan_request` | wide | A person said "Yes, close the request" |
| `doneByHand` (the question at Approve and at Decline) | wide | It only asks |
| `sellMembership` in local.ts (`AlreadyRenewedError`) | wide | It only asks, two desks at the same second |
| `soldSinceJoin` (joined online: Approve, Make member) | wide | It only asks |
| `NeedsYou.tsx`, read the list again after a hand sale | wide | It only reads, once for each plan; for a day pass the request is still there after it |
