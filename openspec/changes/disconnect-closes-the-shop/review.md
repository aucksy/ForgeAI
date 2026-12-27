# Review: disconnect-closes-the-shop

Fresh critic (goldfish-critic), 27 Dec 2026, 09:10. It read the plan, the code and the two SQL parts. No P1. The claim about the row lock (D1) is true.

| # | Point | Answer |
| --- | --- | --- |
| 1 | A busy shop can never close: orders were read before the products went off sale | Repaired: products first, then the orders |
| 2 | After a cut in the middle nobody says that some products are off sale | Repaired: the box says it |
| 3 | "Members can't order any more" stood there before the tap | Repaired: "After you disconnect, …" |
| 4 | Nothing said that it is for good | Repaired: "You can't undo this: …" |
| 5 | A second tab can put a product back on sale | Repaired: the list is read again until nothing is on sale, 3 times at most |
| 6, 7 | The tests did not hold an unknown key and a cut in the middle | Repaired in both test files |
| 8, 9 | The words after an unknown key | Repaired: "Shop disconnected. Members can't order from it." An unknown key means that the gym is gone or that its key was taken away; this browser cannot close anything then, as before |
| 10 | Stuck when a call hangs | Each call ends after 15 seconds (shop/api.ts `call`), then the box says why |
| 11 | The second tap lost a sentence | Gone with point 1: the sentence always stands there |
| 12 | The old code stays in the gym's record, so the poster page can show it | Repaired: the code is cleared |
| 13 | An unclear sentence about members | Taken out; the poster sentence stands in its place |
| 14 | A test that only read the text of the code | Taken out; the browser test proves that the key stays |
| 15 | An open order older than the newest 300 | C-56, next card in the same panel version |
| 16 | No news line, no help article | Decided: none. Only a gym kept in one browser has the button, and the box says it all. A line in "What's new" would puzzle every other owner. No help article speaks of this button |
