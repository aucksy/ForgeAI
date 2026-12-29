# Verify: other-whatsapp-number

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:31 IST, built nothing

Code judged: b531552d5. "round" = run 52311252438 (picture opened and read). "suite" = run 52273798018, all green; each named test was read unless it says "title only". Unit tests use made-up servers and WhatsApp. The live panel and database: not mine.

| Scenario | Grade | Proof |
|---|---|---|
| Message from the other WhatsApp | PASS | round, rel-r1134-30: title, typed number 98765 00166, both buttons. suite, drawnJoinMore.test.ts "F590, another number"; each page asks every 3 seconds (read in the code). |
| Use another number | PARTLY | round, rel-r1134-33: the box is back and empty, on a first join. suite, drawnJoinMore.test.ts "Use another number". Not shown: no cursor and no keyboard in the picture (only a check of the source text says so), and no test types a new number and starts the new check. |
| Sends it again from the right number | PASS | round, rel-r1134-31: "Verifying your number…" after coming back. suite, drawnFindGym.test.ts "F590, another number: the card names it, and the same code still works". |
| Sends it again from the wrong number | PASS | round, rel-r1134-32 has the new title. The 20 seconds: suite, drawnJoinMore.test.ts "wrong for the second time", otherNumberCard.test.ts. |
| The wrong WhatsApp opens | PARTLY | round, rel-r1134-30: the advice and the two lines "Send to" and "Message". Not shown: a hold and a copy on a phone; only a check of the source text says that the value alone is copied. |
| Right number, no code | PARTLY | suite, findGym.test.ts (the words) and phoneInbound.test.mjs "F590: the newest message decides the hint" (job panel). Not shown: no test or picture draws a page with this line. |
| The number of an account | PARTLY | suite, otherNumberCard.test.ts: only the source text says that the sign-in and the backup use the account words. No picture and no drawn test reads "Is your MettleUp account on your other number?". |
| Five wrong messages | PASS | suite, drawnJoinMore.test.ts and drawnFindGym.test.ts "too many messages": the line and "Start again" only, on the verify page, the phone number page and Find my gym; phoneInbound.test.mjs "5 wrong = too many" (title only). No picture. |
| Each of the four places | PARTLY | Join page: round, rel-r1134-30. Verify page and phone number page: drawnJoinMore.test.ts. Find my gym: drawnFindGym.test.ts. Not shown: the phone backup in Settings was never drawn with this card, only its source text was checked. |
| The card and the web page | PASS | round, rel-r1134-30 and 32: only the typed number and the number of MettleUp. suite, journeys 4 of 4, r658-uat "R658-2": the exact sentence, with no other number. |
| Web join | PASS | suite, journeys 4 of 4: r658-uat "R658-2", "F590 Hindi", selfjoin-uat "F590 page". The live page: not mine. |
| still works: a normal check | PASS | suite, drawnJoinMore.test.ts "the second one comes" (Find my gym, phone number page), keptProof.test.ts "verify your gym membership", phoneBackupLostAnswer.test.ts (backup). |
| still works: the other lines | PARTLY | Time ran out: suite, drawnJoinMore.test.ts and drawnFindGym.test.ts. Not shown: the card for a message with no code and its "Start again". |
| still works: a closed app during a normal check | PASS | suite, drawnFindGym.test.ts "she opens Find my gym again: the waiting card shows, and the same check goes on". drawnJoinMore.test.ts has the same for the phone number page (title only). |
| still works: Start again keeps the typed number | PARTLY | suite, drawnFindGym.test.ts "Start again on that card opens the form with her number in the box". Not shown for the other three places: their test looks for the box, not for the number in it. |
| still works: web join with the right number | PASS | suite, journeys 4 of 4: selfjoin-uat "the 3 steps, the total before the last step, sent" and r658-uat "R658-4" (titles only, green). |

## Screen finds

| Screen | What | Picture | Bad |
|---|---|---|---|
| Your message came from another number | The phone number breaks over two lines: "98765" and "00166". It is the number that she must compare. | round, rel-r1134-30 and 32 | middle |
| Your message came from another number | Much text: 3 paragraphs and 2 lines before the first button. | round, rel-r1134-30 | small |
| Verify your gym membership, after "Use another number" | The main button is below the screen, and the last link "Not your gym? Other ways to start" is under the phone's bottom bar. No keyboard is open. | round, rel-r1134-33 | small |
