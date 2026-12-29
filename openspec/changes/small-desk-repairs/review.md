# Review: small-desk-repairs (R-1398)
A fresh reader (goldfish-critic, 30 December 2026) read the plan and the code. He ran nothing. No loss of money, data or privacy. His points and what was done:

1. **P1, "No internet" still showed when our own server had the fault.** Repaired: only a call with no answer at all says it. The same for connecting a company and for the switches.
2. **P1, a gym with a UPI ID still read "not switched on yet" lower on the page after a fault.** Repaired: the card with the switches does not show then. The browser test now has a gym with a UPI ID.
3. **P2, the payment company refuses the link: no button was left.** Repaired: both buttons stay. Test in pay-uat.spec.mjs.
4. **P2, HQ "Needs you" kept old numbers and did not say that the sign-in had ended.** Repaired: a line and a button at the top.
5. **P2, "Sign in again" in HQ took the typed text away.** Repaired: a new tab.
6. **P2, a signed-out owner read "start a new demo gym".** Repaired in three places: "You have been signed out. Sign in again."
7. **The saving check (four points).** See offer-saving-true/review.md.
8. **P3, two looks from a button in HQ left the page.** Repaired.
9. **P3, a signed-out desk read "Try again" for a payment link.** Repaired. The Payments page keeps "Try again": the panel finds the ended sign-in by itself.
10. **P3, "Send to their app" spoke of a payment link.** Repaired.
11. **P3, "Try again" showed no sign of work.** Repaired: "Loading…".
12. **P3, a slow database read as "no internet" (logo, photo), and another limit as "over 3 MB" (photo).** Repaired.
13. **P3, the card number with a dash, two spaces or Hindi digits.** Repaired.
14. **P3, the help article "Your growth" named the two buttons in the wrong order.** Repaired.
