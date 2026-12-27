# Review: answer-buttons-own-card (R-1326)

## Reader 1, 26 Dec 2026, on commit 1d18593df (read only, nothing was run)

No fault in privacy, rights or credits. Two money faults and three small finds; all are answered here.

| Find | Answer |
| --- | --- |
| P2-1 With one unpaid plan the button named no plan. After that plan was paid, the old button offered its amount for a booked plan, and Save was open | Repaired: the button carries its plan. The card then says that nothing is owed for this plan, and Save is closed. Test: answer.test.ts "the only payment button stays with its plan" |
| P2-2 A member archived after the answer: the button took another member of the same name | Repaired: no member of that id on the list, no card, and one line. Test: "a member archived after the answer gives no card" |
| P3-1 A double tap made two cards | Repaired: `startedAlready`. Tests: "a double tap makes one card", and the double tap in e2e/desk-small-2b.spec.mjs |
| P3-2 No test for "Renew" in the browser, the double tap, the single button | Added to answer.test.ts and e2e/desk-small-2b.spec.mjs. "No question left for the day" stays read, not run: the button does not look at the day's limit |
| P3-3 The plan said that the front desk has the assistant | Corrected in proposal.md: only the owner |

## Reader 2, 26 Dec 2026, on commit ac95bf942 (read only, nothing was run)

No P1 and no P2. The three repairs are right, and their tests would fail on the old code.

| Find | Answer |
| --- | --- |
| P3-3 The double-tap rule did not look at the plan: two plans with the same amount could look like one tap | Repaired in `startedAlready`, with a line in the test |
| P3-4 A tap that is not needed did nothing on the page | Repaired: the page moves to the card that is there |
| P3-5 A member who owes nothing at all gets another line than the spec says | The spec says it now |
