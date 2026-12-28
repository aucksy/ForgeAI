# Review: nobody-is-left-out (with the code of R-1365)

A fresh reader (goldfish-critic) read the plan and the code on 27 Dec 2026, 10:06. No serious point. It read files only and ran nothing.

| Point | What it found | Answer |
| --- | --- | --- |
| 3 | Forgot PIN: when the answer of the save gets lost, the next tap still says that the check ran out | Repaired: the next tap first tries to sign in with this PIN (D4). Browser test in the WhatsApp form that people use |
| 4 | A challenge that ended still says "by themselves", also when every winner was skipped | Repaired: three true lines (D6), unit tests |
| 5 | A long web question goes out cut inside a word; "Would you like to start this week?" to somebody who says that they are a member | Repaired (D3), unit tests |
| 6 | "Choose a new PIN?": the box for the current PIN has no way out for a person who forgot it | Repaired: one line under the box (D5) |
| 8 | "Which gym?": the other gym after a failed sign-in gives a wrong error | Repaired: the list closes after the save, and the sign-in goes to the same gym (D4) |
| 9 | Two members with the same full name look the same in the choice | Repaired: the end of the mobile number (D7), unit and browser test |
| 10 | R-1365 needs 0219 first | Order written down in design.md: 0219, then the panel |

Points 1, 2, 7, 11 and 12 are about another plan.
