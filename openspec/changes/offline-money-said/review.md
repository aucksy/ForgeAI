# Review of offline-money-said

Reviewer: goldfish-critic (fresh, read only), 23 Dec 2026. It ran nothing. 16 findings, 8 of them block.

| # | Finding | Answer |
|---|---|---|
| 1 block | Money behind a refused new member is in the totals and blocks "Sign out" | Fixed. One rule, D1 |
| 2 block | "Clear offline copy" does not name refused money | Fixed (D4) |
| 3 | After a removal the money goes out within 15 seconds, for nobody | Fixed (D4, D5); the summary says it; one count on the live server (3.3) |
| 4 block | The new line can make the desk type the money twice | Fixed. "Do not take it or type it in again" |
| 5 block | "Renew" does not say that a sale was refused | Fixed. The sell sheet is a place (D2); the family is "screens that ask for money" |
| 6 block | The guard breaks the path of a removed test person | Fixed. Only sales are guarded (D5) |
| 7 block | The guard's step cannot work, and one button goes round it | Fixed. New words; no "Save as cancelled receipt" there |
| 8 block | An amount in the bell breaks an approved rule | Fixed. Short line with no amount |
| 9 block | The main example cannot happen any more | Fixed. Real refusals in summary, spec and test |
| 10 | The question cannot show the name; staff never see the amount | Fixed (D1, D4) |
| 11 | The screen counts money that was just refused | Fixed (D6) |
| 12 | The guard can judge on an old copy | Fixed. It reads again once (D5) |
| 13 | Wrong lines and open choices | Fixed (D2, tasks) |
| 14 | "See the bar" is hidden behind the sheet | Fixed. The line itself says what to do |
| 15 | "so nobody pays twice" promises too much | Removed |
| 16 | Trainer and old tab | Fixed |

## Code review 23 Dec 20:30

8 findings: 3 must, 5 should.

| # | Finding | Answer | Commit |
|---|---|---|---|
| 1 must | The assistant takes a payment or renews with no warning | Fixed. Line on both cards, D7 note on a new member, short line in answers (D2.8) | 910e85d49 |
| 2 must | Approve sells a second plan while the first waits refused | Fixed. Line on each renew request (D2.9) | 910e85d49 |
| 3 must | The source test does not see recordPayment( and sellMembership(, nor the assistant and pay folders | Fixed. Red first on 1 and 2 (it named both); SaveOnlinePayment has a reason | 910e85d49 |
| 4 should | Lists and messages about ending and ended plans have no mark | Fixed. One rule, asksForMoney (D2.10) | 910e85d49 |
| 5 should | A refused new member can be added again with no warning | Fixed. D7, a warning and never a block | 910e85d49 |
| 6 should | "Clear offline copy" calls refused things "waiting to send" | Fixed. D4 and three new lines in the words table | 910e85d49 |
| 7 should | The browser test uses refusals that the real server never gives | Fixed, not run yet. The pretend server now refuses by the real server's rules: TOO_OLD and OWNER_ONLY only for the front desk with a day more than 31 days back, DUP_RECEIPT for the owner. New: the owner opens the panel, the payment is accepted and every line goes. Kept by hand: INVALID for the refused new member (a record over 20,000 bytes) | the commit with this line |
| 8 should | Tests missing: BranchSwitch, no "All sent" after clearing, two windows | Fixed. The two-window test showed a real fault: a removal in one window made the other say "All sent" (D8) | 910e85d49 |
