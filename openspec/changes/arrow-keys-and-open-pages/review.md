# Review: arrow-keys-and-open-pages (R-1397)
A fresh reader (goldfish-critic, 30 December 2026) read the plan and the code. He ran nothing. No P1. His points and what was done:

1. **P2, HQ closed an alert that still matters** (only new feedback, or a count that could not be read). Repaired: it closes only when no line waits and every count was read (`nothingWaits`).
2. **P2, an arrow key and then the mouse in the branch list.** Repaired: a press puts the open branch back first, and a pick of the open branch opens nothing.
3. **P2, the list could name another branch while it is grey.** Repaired: a grey list names the open branch.
4. **P2, the names of the winners went away after 3.5 seconds.** Repaired: the line stays above the list until the next tap.
5. **P2, a payment link that ran out and then a refusal left no button.** Repaired (R-1398).
6. **P2, "yearly plan … Till 3 Jan" was read as 3 months.** Repaired (R-1399): with no number of months in the words there is no check.
7. **P3, HQ could miss an update.** Repaired: it asks at each look until the first answer, and looks at the page and its style too.
8. **P3, saved words counted as "not sent".** Repaired for the two notes; the search box does not count.
9. **P3, an arrow key on the plans clears typed money.** Repaired: the plans do not move with the arrow keys.
10. **P3, "Give all" with no internet took long.** Repaired: four with no answer stop it.
11. **P3, a winner whose days are given by hand counts as done.** Repaired: the line says "Each line says what happened."
12. **Tests that pass on wrong code.** Added: the page uses the new part, a press after an arrow key, "Paid by" with the arrow keys. Not added: the two logos and Import.
