# Review of the plan by a fresh critic, 25 Dec 2026

| # | Find | What we did |
|---|---|---|
| 1 | The dot shows only when the number is 0, so a busy gym is not told | Repaired: B6, the dot shows beside the number; new scenario |
| 2 | "/more/feedback" opens the More menu | Repaired: "/feedback" |
| 3 | A question sent while the list is read, or whose answer was lost, could vanish | Repaired: B1, the old number stays until the server returned every question; B2, a local question is never dropped; a database error is 503 |
| 4 | "Send" again with a new number saves the question and asks the AI twice | Repaired: B4, the retry keeps its first number |
| 5 | A question on its way could show twice | Repaired: B1, the secrets always go with it |
| 6 | After each sign-out a read reply is "New" again | Repaired: B3, read marks that a sign-out does not clear |
| 7 | A staff record with a new phone number shows the old person's questions; the article promised too much | Repaired: A1 and the article; the sign-in code of an owner stands under Risks |
| 8 | A second reply replaces the first | Repaired: B2 and B7 show all |
| 9 | After "Delete our gym" the questions stay up to a year | Decided: stays. R-1254 decided it, and the privacy notice says 1 year. Written under Risks |
| 10 | An old browser test goes red | Repaired: task 2.2 names it |
| 11 | An empty answer could clear the list of a real gym | Repaired: an empty number changes nothing |
| 12 | A builder had to guess (parser, loop, group count, Hinglish) | Repaired: B2, B5, B6, C |
| 13 | HQ and privacy words were not exact | Repaired: C |
| 14 | A reply to a very old question; one common old owner key | Repaired: A2 point 4; Who sees what |

## Fresh reader of the code (25 Dec 2026, commit c17e1bdd3): no leak, no other serious find

| # | Find | Answer |
|---|---|---|
| 1 | A full list at the desk hid every newer question and reply of the same person's phone until sign-out (shown with a script) | Repaired: the newest 30 of both, an unread reply and a question on its way stay; helpHistory.test.ts, two tests |
| 2 | A reply was marked as read when the Help page was open, also when nobody saw it | Repaired: it is read when its first line was on the screen, each reply for itself; browser test "the reply is not on the screen" |
| 3 | HQ named the wrong place for the reply to "Delete our gym" of a signed-in person | Repaired: HQ asks if the question has the number of a signed-in person (yes or no, never the number) |
| 4 | The test of a late answer could not catch a missing scope rule | Repaired: feedback.test.ts, "after a switch to another branch, with no sign-out" |

Checked and right: strangers and other gyms, a shared computer from before the update, sign-out and branch switch, removed staff, the free answers, HQ with a gym code, the 1-year clean-up.
