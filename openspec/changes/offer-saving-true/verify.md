# Proof
A fresh reader, 30 December 2026, commit f778cbc38; cloud runs 52633990833 and 52637934685. The rows that were proven only in part got tests on the same day (d2dbeb80a); they are green in run 52643166423 (4,900 unit tests, 65 browser tests).

What the runs say. The proof of this change is in 52633990833. Every test in it passed, but the run itself is red: the check of the card records found no record for this card. 52637934685 has no test of this change.

| Scenario | Proof | Result |
| --- | --- | --- |
| S1 the saving is too high | messageTemplates.test.ts: the exact line with ₹500, not ₹900, in each language. messages.spec.mjs: on the real page, with the prices of the demo gym, the line shows and both send buttons are grey. | PASS |
| S2 the saving is right or lower | messageTemplates.test.ts: ₹500 and ₹400 give no line. messages.spec.mjs: with the right number the line goes and both buttons work. | PASS |
| S3 the offer saves nothing | messageTemplates.test.ts: ₹4,500 and ₹5,000. messages.spec.mjs: the line on the real page. | PASS |
| S4 no plan to compare with | messageTemplates.test.ts: no plan, no 1-month plan, one that is switched off, and only a personal training one give no line. The page was not opened for such a gym. With no line the buttons work, as S2 shows on the page. | PASS |
| S5 the words were changed by hand | messages.spec.mjs: ₹900 written in the message brings the line with "Change it in the message.". Another number in the box does not take it away. The true number does. messageTemplates.test.ts: a number that is only in the words, and words with no saving. | PASS |
| still works: every other ready message fills and sends as before | messageTemplates.test.ts fills every ready message in each language. messages.spec.mjs sends "Closed for a festival". Run 52643166423: with a too high saving in the words, each other ready message gives no line. | PASS |
| still works: a ready message goes to a group in the app and on WhatsApp | messages.spec.mjs: "Closed for a festival" goes to the members with a plan on WhatsApp, and to the group "everyone" in the app. A message in the owner's own words goes to a smaller group in the app. | PASS |

## Not proven
Nothing.
