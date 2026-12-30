# Proof
A fresh reader, 30 December 2026, commit f778cbc38; cloud runs 52633990833 and 52637934685. The rows that were proven only in part got tests on the same day (d2dbeb80a); they are green in run 52643166423 (4,900 unit tests, 65 browser tests).

What the two runs say. In 52633990833 every test passed, but the run itself is red: the check of the card records found no record for this card. In 52637934685, 32 of 33 browser tests passed. The red one stopped at the arrow keys on Dark and Light: the test looked for the buttons of a computer on a phone. The test is repaired, and run 52643166423 does it again.

| Scenario | Proof | Result |
| --- | --- | --- |
| S1 a look through the list | branches.spec.mjs: after an arrow key the list names the other branch, "Press Enter to open this branch." shows, and the page is the same. | PASS |
| S2 Escape or Enter | branches.spec.mjs: Escape names the open branch again and the line goes. Enter opens the named branch, with its own members. | PASS |
| S3 mouse or finger | branches.spec.mjs: a pick with no key before it opens the branch at once, four times. The test sets the pick in the list; it does not move a real mouse. | PASS |
| S4 Dark and Light | small-desk-repairs.spec.mjs: the right arrow on "Dark" picks "Light", and "Light" has the focus. radioKeys.test.ts checks the order of the choices. | PASS |
| S5 one of seven fails | challengeConfirm.test.ts: with two of seven failing, all seven are tried and the two are named. The words say how many are done, and who is not. Run 52643166423: on the Challenges page "Give all 7" with one winner that fails: all seven are asked, and the line names the one. | PASS |
| S6 a new version | small-desk-repairs.spec.mjs: 16 minutes after a new version the line shows and the text stays. "Reload" asks first; "Cancel" keeps the text. | PASS |
| S7 no new version | small-desk-repairs.spec.mjs: the same version 16 minutes later gives no line. logic.test.mjs of HQ: a missing mark is no version. Run 52643166423: our site does not answer for 16 minutes, and no line shows. | PASS |
| still works: a pick with a mouse or a finger opens the branch at once | branches.spec.mjs, as in S3. | PASS |
| still works: a tap on "Paid by" picks it, and the receipt says it | form-asks-first.spec.mjs: a tap picks UPI, and the arrow keys move it there and back. Run 52643166423: receipt.spec.mjs reads UPI on the receipt. | PASS |
| still works: a button without the new part is the same as before | desk.spec.mjs uses many buttons of the panel, and they work. r448-uat.spec.mjs checks the new part on the button that has it. Run 52643166423: "Verify with WhatsApp" does not have the new part. | PASS |
| still works: "Give" for one winner says what happened | challengeConfirm.test.ts: the words for each answer, and the call to the server. Run 52643166423: a tap on "Give 7 free days" says "7 free days added for Bilal", and the line goes. | PASS |
| still works: a red line of an outage shows at the top | logic.test.mjs of HQ reads in the code that the outage line is one of the lines at the top. Run 52643166423: hq-system-uat.spec.mjs sees the red line on every page of HQ. | PASS |

## Not proven
- S6 on the live HQ: the test server gives each file a mark (ETag). Look one time after the deploy that the live HQ gives these marks too. Without them the line never shows.
- The arrow keys on English and Hinglish, and on the two logos: no test presses them there. They use the same small part as Dark and Light.
