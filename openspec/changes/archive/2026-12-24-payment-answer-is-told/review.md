# Review of the plan and the code (fresh helper, 24 Dec 2026 02:44): 11 finds, all answered

| # | Find | Answer |
|---|---|---|
| 1 must | `supabase/tests/0075_gym_alerts.sql` lists each alert and its speed; the two new ones were not on it, so the cloud test goes red | Both are on the list, "at once" |
| 2 must | An owner mistypes the reference and sends the right one. The refusal of the wrong one told him to send again, and could stay under "Do now" after the right one was confirmed | No line when a later payment waits or is confirmed; two new checks in the database test |
| 3 | "See why" showed no reason when the page was already open | The page reads again on "See why" and on coming back; the browser test does it |
| 4 | "Your Starter plan is paid until" did not agree with the page during a trial or paid Pro time | "confirmed your payment of ₹999 for Starter. Your plan is paid until ..." |
| 5 | With other news, the answer was counted as news from members | It goes first under its own title; tests for the mixed cases |
| 6 | The help article promised the alert before it is live | The sentence is out; the article is true today |
| 7 | No "Payment" mark | Green for confirmed, red for not confirmed |
| 8 | The desk's part of the browser test could pass with an empty list | The desk gets one line of its own first |
| 9 | An owner in another branch may hear later | On purpose: design A6 |
| 10 | "Counts until" is 30 days at most | In the spec |
| 11 | Refusals before the live day are not told | Count at the live step |

Part D (F570) came after this review: words only, with a test of each of its three lines.
