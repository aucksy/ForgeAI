# Verify: workout-code-button-goes (R-1321)

Run 51879995802 on commit 84c74adf7: green, all jobs. A fresh reader read the change on 25 Dec 2026. The picture r1321-member-page was read on 26 Dec 2026.

| Scenario | Proof: test file and test name | Verdict |
|---|---|---|
| the owner opens a member | `apps/dashboard/e2e/workoutcode.spec.mjs`, "J36 no workout code button on the member page; the owner still gives free days": the card "Training pattern" shows, no button has the words "workout code" | PASS |
| the owner opens a member, seen by the front desk | the same file, "J36b the front desk sees no workout code button on the member page either" | PASS |
| free days by hand | the same file, J36: "Gift – Extra days", 3 days; "Plan moved 3 days later.", and the note of the plan says "(Gift - extra days)" | PASS |
| a server without the offers | `apps/dashboard/e2e/offers.spec.mjs`, "J37c a server before 0025: the Workout offer page says it is not switched on": the page says that the owner can give free days by hand | PASS |
| nothing is wider than a phone | J36, J36b and J37c measure the page at the width of a phone | PASS |

Count: 5 PASS, 0 FAIL, 0 NOT PROVEN.

## Live

27 Dec 2026, about 01:27 IST, read only, gym panel 531c6731 of 26 Dec 2026, 22:21 IST (commit d76034db1): The page of one member of the test gym was read: the card "Training pattern" and the button "Freeze / extra days" are there, and no button and no sentence has the words "workout code".
