# Review of the plan: unsent-money-has-a-way-out

Fresh reviewer (goldfish-critic), 27 Dec 2026, 06:34 to 06:39 IST. It read the plan and the code, and ran nothing.

| # | Weight | Point | Answer |
| --- | --- | --- | --- |
| 1 | Must | The owner signs in on the removed person's device, and nothing says to sign out again | Each line of D2 ends with it; new scenario |
| 2 | Must | An owner with branches: the sign-in can open the other branch, and the money is not sent | New D5: a line that names the branch, with a button that opens it; two new scenarios |
| 3 | Must | "no longer says waiting to send" is wrong: online the bar says "Sending" | D1 words: when the top says "All sent", or says nothing, you can go on |
| 4 | Must | There is no trainer role in the panel | The exception is gone: each person who sees the bar has the button |
| 5 | Should | The plan that ran out cannot happen today | The owner summary says "ready for later"; not in What's new |
| 6 | Should | A paused gym: nobody can sign out or open another branch | D3: both are allowed then, with true words |
| 7 | Should | "Sign out everywhere" leaves money the same way | D1 covers it |
| 8 | Should | A locked scenario says that the bar's buttons are the same | MODIFIED requirement |
| 9 | Note | The banner of the old address already says it | D2: the new line does not show there |
| 10 | Note | Three decisions for the builder | Closed in D2, D4 |

## Code review (fresh helper, 27 Dec 2026, about 07:00 IST, commit c03d17b3a, by reading only)

No way was found that this change loses money, sends it two times or shows it to the wrong person. The read of the waiting list cannot change it. A signed-out person sees a count only.

| # | Weight | Point | Answer |
| --- | --- | --- | --- |
| 1 | P2 | A desk person who holds a colleague's payment can never sign out | Repaired: 'waits' (design D3), with a unit test and the browser test (Kiran) |
| 2 | P3 | What's new says "the payment is sent"; it can be refused | Repaired: "or the top of the page says why not" |
| 3 | P3 | The browser test never tapped "Sign out" in a paused gym | Repaired: sign out, the line on the sign-in page, sign in, saved one time |
| 4 | P3 | No test for a browser with no store, and for another gym's money | Two unit tests |
| 5 | P3 | The source test counts text and is brittle | Gone. In its place: the bar and the sign-out for each answer of the server |
