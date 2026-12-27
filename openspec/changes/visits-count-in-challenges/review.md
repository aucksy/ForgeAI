# Review: visits-count-in-challenges

A fresh reader (goldfish-critic) read the plan, 0223, its test and the code on 27 Dec 2026. Its verdict: "NOT GO as written". 10 points. Each has its answer here.

| # | Point | Answer |
| --- | --- | --- |
| 1 | A live function can hold Windows line ends; then a swap finds nothing | Repaired: 0223 takes them out of the live text and of its own block before it compares |
| 2 | A member with another number, or a family that is not known for sure, sees 0 with no reason | Repaired on the owner's page: both lines say that the app and the same number are needed. The states are in the spec. The member's own card: asked from the app team (task 3.5) |
| 3 | A phone can lie about its place and win free days | Same answer as for workouts: the line "Check a surprising number with the member before giving free days." and the owner's Give or Skip (D3b) |
| 4 | Each look of a member could count the whole gym | Repaired: an index, one member's visits only, no winners count for visits. Test: a gym of 1,000 members with 12,000 visits, with a time bound |
| 5 | A visit that arrives after the end | Decided: it does not count; the owner can give days by hand (D3a, spec) |
| 6 | One person with two phones won nothing, or could win two times | Repaired: the newest phone counts. Test 5new, 5old, 5one |
| 7 | A cancelled challenge was still counted at each open of the page | Repaired: 0 without a count. Test 6cancelled |
| 8 | "Taken back" was only true while the challenge runs | Written: D3a and two scenarios |
| 9 | The What's new line could come before the database step | Written: it stays in the waiting list until 0223 is live (D6) |
| 10 | "An app that does not know visits": which one? | Written: 0.78.0 and older (D6) |
