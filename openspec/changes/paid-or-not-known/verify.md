# Verify: paid-or-not-known (R-1360)

28 Dec 2026. The builder wrote this table from the logs. A fresh reader read the code before it (review.md, C1 to C11).

- Run A: GitHub run 52160482649, a try-out, commit a809c2c20, 28 Dec 01:04. 188 of 192 browser tests green. The 4 reds were 2 new tests on both sizes, and both were faults of the test (a wrong button name, a trial with a wrong date).
- Run B: GitHub run 52165525448, a try-out, commit a25e27e4e (all repairs C1 to C11 and main 0628aa872 inside). 45 of 45 browser tests and 4,772 of 4,772 panel unit tests are green. Its quick check was red on 2 real points, repaired in a9c2dfe94: a help article was too long, and a name in the code read like a busy sign.
- Run C: the whole set, together with R-1390 to R-1396. GitHub run 52248669621, commit ccd35fdf8, 28 Dec 2026, 13:29: every job green.

"known" = apps/dashboard/e2e/paid-or-not-known.spec.mjs, each test on a phone (360 wide) and a computer. "server" = deploy/panel/payNoAnswer.test.mjs. "step" = apps/dashboard/test/crm/joinMoneyStep.test.ts. Pictures: paid-known-*.png of run B.

| # | Scenario | Result | Proof |
|---|---|---|---|
| 1 | Still works: payments at joining are held (all gyms today) | PASS | known "join payments are held": the old line, the form at once, no new question to the server at the tap |
| 2 | The reported case | PASS | known "the payments cannot be read" (Today) and "Enquiries: the same line"; pictures 1 and 7 |
| 3 | The first reading still runs | PASS | known "the first reading is slow"; picture 4 |
| 4 | A later reading works | PASS | known "the payments cannot be read": after "Check again" the row has its true line, with no reload |
| 5 | The person paid one minute ago | PASS | known "a payment of one minute ago gives Approve"; picture 5 |
| 6 | The person paid, seen from Enquiries | PASS | known "Enquiries": "Open Today" goes to her row; picture 8 |
| 7 | They paid, but "Approve" is refused | PASS | The same test: "Make member" opens the form, with no "They have not paid yet" |
| 8 | "Decline" in Enquiries for a person who paid | PASS | known "Decline reads the payments first" (not read: no box; paid while the box is open: nobody is declined), picture 10; the box about giving money back: r978-uat, run A |
| 9 | The person says that they paid by UPI | PASS | known "Enquiries", picture 9; Today: joinpay-uat, run B |
| 10 | Nobody can check now | PASS | known "the payments cannot be read"; pictures 2 and 3 |
| 11 | The answer is slow at the tap | PASS | known "no answer in 6 seconds"; step "6 seconds at most; the later answer is told once" |
| 12 | The payment company does not answer | PASS | known "the payment company is silent"; server "no answer of the company", "the bank holds the money", "a link that the look did not reach" |
| 13 | Check again works | PASS | known "the payments cannot be read" (nothing paid: the form) and "Enquiries" (paid: the sheet says so) |
| 14 | The desk goes on without a check | PASS | known "the payment company is silent", picture 6; known "the desk goes on without an answer, then the money comes in", picture 13 |
| 15 | The link stays open after the desk took the money | PASS | known "the payment company is silent": the second link is closed after the save |
| 16 | An online payment is half way | PASS | step "an open payment is closed first"; server "closing before Make member" |
| 17 | Two fast taps | PASS | known "a payment of one minute ago": a double tap asks one time |
| 18 | No internet | PASS | today-rows-end, run B: "Make member", "Call later" and "Decline" are off, and on again |
| 19 | Still works: a free trial, a desk request, a typed enquiry | PASS | known "a free trial and a typed enquiry open at once"; a desk request: selfjoin-uat, run A |
| 20 | Still works: "Call later", "Decline" and the bell | PASS | today-rows-end and r1124-see-request, run B |
| 21 | They paid more than the plan costs | PASS | known "Hinglish, Approve with more than the plan costs": the exact words |
| 22 | Still works: they paid less than the plan costs | PASS | joinPay.test.ts "the rest stays due" |
| 23 | Money given back at the payment company | PASS | known "the line in Settings"; picture 12 |

## Pictures
All 26 pictures of run B (13 on each size) were read with the skills impeccable and ui-ux-pro-max. Nothing covers a new line or a new button, the main button is the safe one in each question, and nothing is cut at 360 wide.
Looked at and kept: "Make member" beside "already paid online" (design.md D3: the desk is never stopped), and the red box for "has just paid online" (it was there before this change).
A fault that is older than this change: the round "Invite & QR poster" button can cover a line of the page under it. It is on the list.

## Not proven here
- With a real payment company: payments at joining are off for all gyms. The first real payment is tested before they go on.
- The dated live look (task 4.4) comes after the deploy.
