## Owner summary
**What changes:** a person who joins on the gym's web page with a plan that costs nothing reads "This plan is free. You do not pay anything for it." Today the page says "Pay ₹0 at the gym desk".
**When online payment is on (it is off today):** the page would offer "Pay now" for ₹0, then say that the payment did not start. It will not offer it any more.
**Cost:** nothing. No server change, no database step.

## Mentor view
Good and small. A free plan is common for staff, family and a first week. My yes: build it with the next page landing.

## Why
Audit group D-82 (FN-B-truth-web-pages-b-01, S3).

## Root cause
The page asks "does the gym take online payments?", never "is there something to pay?". Only the free trial had its own words.

## What Changes
- `join-online.html`: one rule `freePlan()` (the picked plan's total is 0) and one rule `canPayOnline()` (the offer is on, no trial, at least 1 rupee, as the server's `joinCharge`).
- New words, English and Hindi: the note on step 3 and the line on the last page. The trial's own words are used for the total ("To pay now: Nothing").

| Who sees what | |
|---|---|
| Person who joins with a free plan | no "How you pay", no ₹0 to pay, and what to do at the first visit |
| Person with a paid plan or a trial | no change |
| Gym desk | no change: the request comes as today |

| Other side | |
|---|---|
| The person sends | the desk sees the request at once, as today; nobody waits for a payment |

## Impact
Pages: the join page only. Still works: paid plan online, paid plan at the desk, free trial, plan with a joining fee and a price of 0 (there IS something to pay).
