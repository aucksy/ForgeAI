# Review by a fresh critic, 25 Dec 2026

The critic read the first version, which sent the whole import later by itself. It had 10 finds. The main one: when the owner does what the page says, everything comes in two times. So the plan was turned round; this change is the second version.

| # | Find in the first version | Answer |
|---|---|---|
| 1 | An import could come in two times | The import is never sent later |
| 2 | An import with a new plan name was not kept, so the summary was not true | Now all imports work the same way: none is kept |
| 3 | The type check would fail | That code is gone |
| 4, 5, 7, 8 | Old prices, one bad receipt that holds 300, dates, an undone import that comes back | Not possible any more: no import waits |
| 6 | 300 members could not pay while an import waits | Not possible any more |
| 9 | A plan sold online to a member who was removed in between | Rare. Not in this change; it has its own row |
| 10 | The wrong person as the taker of a cancelled receipt | Repaired, with a test |

## Second round, on the second version

| # | Find | Answer |
|---|---|---|
| 1 | A stopped import that stays in memory stands in front of the next action | Repaired: nothing is kept in memory, with a test |
| 2 | A tab opened before the deploy keeps the old code | Written in the design; task 2.0b |
| 3 | A kept import that nobody saved after is sent whole, without a line | Right as it is; written in the design |
| 4 | A cancel that waits was counted as money taken | Repaired, with a test |
| 5 | One receipt on the server was enough to call a kept import done | Repaired: all its receipts must be there |
| 6 | A payment that waits for a member who was removed | Rare. Not in this change; it has its own row |

## Review of the code (a fresh reader, 25 Dec 2026, 15:20)

| # | Find | Answer |
|---|---|---|
| 1 | Medium: with an owner's cancel that waits, the front desk's right payment is refused as "fully paid", and the bar gives a reason about money | Repaired: `payAfterCancelWords`, `cancelWaitsWords`; test "the front desk signs in on this device" |
| 2 | Low: "All sent" stands beside "An import did not finish" | Repaired: that item does not count as sent; the test of the old import asks for it |
