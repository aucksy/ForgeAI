# Review: offer-saving-true (R-1399)
A fresh reader (goldfish-critic, 30 December 2026) read the plan and the code. He ran nothing. His points and what was done:

1. **P1, a hand edit let a false saving out** (the line went when the box changed, the words did not). Repaired: the boxes of the moment of the first hand edit count, and the amount after "save" in the words. The line ends "Change it in the message."
2. **P2, "Yes, send" did not wait.** Repaired: it waits for the same lines, and the send itself stops too.
3. **P2, a saving written straight into the message was not checked.** Repaired (point 1). Not read: Hindi digits, and words with no "save" before the amount.
4. **P2, a free plan could be the plan to compare with.** Repaired: a plan with no price does not count, also when the group is picked by itself.
5. **P2, a message to everyone is checked against the dearest 1-month plan.** Kept: else a true message for that plan could not go out. It is a known limit in design.md (D2). The group starts on one plan.
6. **P3, an old server sends a group message to all.** Not repaired: the live server knows groups.
7. **P3, a plan of "30 days" was no month.** Repaired: 28 to 31 days count.
8. **P3, price and saving are the same number.** Repaired for words changed by hand.
9. **P3, a timed message is not checked again.** A known limit (D7).
10. **P2, tests that a wrong code would pass.** Added: the box changed after a hand edit (unit and phone), other months or price by hand, the free plan, the 30 day plan, "₹5,000" against a saving of ₹5.

## Second reader, of the repairs (30 December 2026)
"Yes, send" waits, he says. Four points on words changed by hand, all repaired:
1. **P2, empty boxes and all numbers typed in the message: no check.** The months and the price are now read from the words.
2. **P2, a true offer for the dearer of two 1-month plans was held with wrong advice.** The line now names that plan and where to pick it.
3. **P2, a true message with two offers was held.** Two numbers of months: no check.
4. **P3, a wrong box, made right by hand, still counted.** The amount after "save" counts first.
