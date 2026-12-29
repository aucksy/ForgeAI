# Review of the plan, 24 Dec 2026, a fresh goldfish-critic

| # | Finding | Answer |
|---|---|---|
| 1 | On a first join by QR the number box is on another page (JoinQuiet.tsx) | D4: one store action for both |
| 2 | "Text selected" is banned in this app, and a full box ignores a new digit | D4: the box is empty |
| 3 | After a right second message the card still blamed the number | D3: "Verifying your number…" first |
| 4 | A kept check opens an old card by itself up to 70 minutes later | Not built; stays as today (D5) |
| 5 | Wrong flows and tests were named as proof; three old tests go red | Tasks 1.1, 1.2, 2.2, 3.1 name the right ones |
| 6 | No real answer for two WhatsApp apps | Line 3 of the card |
| 7 | Right number with no code read "another number" | D1, in the app, the server and the web page |
| 8 | "You typed" can be false; another number can be another account; silent on iPhone; old red line on the web | D2, D6 |

Checked and true: the line stays the error on all four screens; a right message after a wrong one verifies with the same code; five wrong ones end the check; no part of the other number is sent or shown.

## Fresh look at the phone pictures (27 Dec 2026)
Taken: a second wrong message has its own title; the message goes "to MettleUp", not "to the same number"; the number and the message stand on two clear lines. Not taken: the number that the message came from is never shown (the safety rule of this plan); no "Verify later" here, the page's own back does it.
