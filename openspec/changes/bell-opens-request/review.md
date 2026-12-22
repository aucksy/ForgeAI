# goldfish-critic review, 22 Dec 2026

4 A, 7 B, 1 C. Every one answered below, before any code.

| # | Sev | Finding | Answer |
|---|---|---|---|
| 1 | A | "Payments off" and "payments not known yet" look the same, so the "not paid yet" form could open for someone who paid | Fixed: `joinOpenStep` takes on, off or unknown; unknown, or payments not read, only shows the row. Unit test for each |
| 2 | A | `alertEnquiry` can pick another person's desk request | Fixed: own rule: exact time, first send, then one person with the same first name; else the section with no ring. Unit test with two overlapping requests |
| 3 | A | The form or the keyboard focus can jump in while the desk types | Fixed: a touch, a key or a scroll cancels it; with a form open the landing waits until it closes and shows only the row |
| 4 | A | An older alert of a person who sent the request twice says "not found" | Fixed: rule of row 2. Unit test |
| 5 | B | A slow or failed read has no words | Fixed: new words and a test |
| 6 | B | "Already finished" can be false (called later, or removed with the X) | Fixed: a row that waits always wins; only `done === true` counts |
| 7 | B | A free trial must not open the form | Fixed: a trial that has not ended shows its row |
| 8 | B | The new "Needs you" number would not clear | Fixed: running trials and later follow-up days are left out |
| 9 | B | Push: 8 s can pass during the start; `/request/x` counts as leaving Today | Fixed: the 8 s start at the landing; `/request/` counts as Today |
| 10 | B | Steps a builder cannot finish (Row drops attributes, tabIndex, the sign of an open form, row not drawn, two rings) | Fixed in design 3 and 4 |
| 11 | B | Lane, yes and missing tests | Lane stays Standard, as the start message of this task says: no money code changes, the same form opens that the row's button opens, and the person still approves. The owner's words name his wish for the top of the page ("nothing comes on the top"); the start message says they are the yes. The missing tests are added |
| 12 | C | Words missed: help article needs-you-alerts, the news line, no Hinglish in "Needs you" | Help and news fixed. "Needs you" lines are English for every kind today; this one matches them |

## Code review by a fresh helper, 22 Dec 2026 (before landing): 4 A, 3 B, 1 C, all fixed

| # | Finding | Fix |
|---|---|---|
| A1 | A server error on the pay state read as "payments are off", so the "not paid yet" form could open for a person who paid | `deskPay` says FAILED; the card shows only the row. Unit test |
| A2 | A request another desk finished still opened its form from the old copy | Every tap reads the records first. The e2e case |
| A3, A4 | Two wrong test data (kind, pretend server left on) | Fixed in the e2e file |
| B1 | Two people within 2 seconds, one sends again: the other person opened | The nearest of both times, and the first name must fit. Unit test |
| B2 | A deleted request matched another person with the same first name | No name match when the server says it is gone. Unit test |
| B3 | A form could open long after the card said "not found" | After a touch or an ended card, only the ring |
| C1 | The older desk request test checked only the section | It checks the ring |
