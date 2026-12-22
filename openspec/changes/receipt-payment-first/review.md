# Review: receipt-payment-first (F470)

goldfish-critic, 22 Dec 2026, on the change, the system map and the code. One round.

| # | Finding | Fix in the plan |
| --- | --- | --- |
| SERIOUS 1 | An overpaid plan (two desks offline) would print a sum that does not add up and "Paid in full" | D1 `overpaidP`, D3 end row, D7 own words; scenario "two desks took too much" |
| A2 | "is still due" did not say for which plan | D7: "is still due on this plan" |
| A3 | "Paid in full" had no day on a later copy | D7: "Paid in full as on {day}" |
| A4 | The due box's logic sat in the component, untested | D7: pure `dueBox()`, tested in 1.1 |
| A5 | The "never prints the UPI ID" test would pass on empty text | task 1.6 |
| A6 | A cancelled receipt still said "Paid on ..." | D6 cancelled lines |
| A7 | A cancelled tax invoice's tax box was not defined | D9 |
| B8 | A tax invoice lost its labelled total; a payment with no plan lost its description | D6 "Total received"; D3 "Payment received" row |
| B9 | The adding-up rule did not cover cancelled receipts and plans | D3 rule per case |
| B10 | No field for the method inside a sentence | D1 `methodWords` |
| B11 | The container was not named | D13 |
| C12 | Contrast of the new classes was not tested | task 1.6 |
| C13 | The paper would call the server for the logo again | D12 `load={false}` |
| C14 | Print before the logo has loaded | D12 wait, at most 1.5 seconds |
| C15 | Scenarios with no proof; collections.spec.mjs not named | tasks 1.6, 2.1 |
