# Verify: join-lost-answer-says-so

Fresh check of version 0.88.0, 29 December 2026, by a helper that built nothing. Runs: Android 52311252438 (settings of the owner's phone, all green), code check 52273798018, and the runs named in a row. PARTLY = a part of the row has no proof yet. OPEN = no proof.

Fresh checker, 29 Dec 2026 00:31 IST, built nothing

Code judged: b531552d5. "round" = run 52311252438 (picture opened and read). "suite" = run 52273798018, all green; each named test was read unless it says "title only". Unit tests use made-up servers and WhatsApp. The live panel and database: not mine.

| Scenario | Grade | Proof |
|---|---|---|
| the number is not on the list (today) | PASS | suite, keptProof.test.ts "not on the list: Ask the desk and Become a member both work"; drawnJoinMore.test.ts "R-1341". |
| the server is slow | PASS | round, rel-r1131c-00: the exact line and "Try again". |
| the phone is offline | PASS | suite, drawnJoinMore.test.ts "the phone is offline: the card says why", drawn. The same card after a desk request: round, rel-r1131c-02. |
| the answer comes after "Try again" | PASS | suite, drawnJoinMore.test.ts "R-1341" (both buttons, one WhatsApp). The phone test tapped it and then saw the desk button (round, green). |
| "Try again" sends no desk request | PASS | suite, drawnJoinMore.test.ts "R-1341": the desk was asked 0 times. |
| two fast taps | PASS | suite, keptProof.test.ts "two fast taps: one call". |
| the gym removed this join | PASS | suite, keptProof.test.ts "the gym removed this join". The card: round, rel-r1131c-06 (there after a desk request). |
| the answer comes after she left | PASS | suite, keptProof.test.ts "Change while the first or the second answer is on its way", "she leaves the gym while the answer is on its way". |
| the desk added her meanwhile | PASS | suite, keptProof.test.ts "the desk added her meanwhile: she is in the gym". |
| no answer again | PASS | suite, keptProof.test.ts "no answer again". |
| her verified number is too old | PASS | suite, keptProof.test.ts "more than 15 minutes after the verification", comeBack.test.ts "no proof". No picture. |
| Under 18 | PASS | suite, keptProof.test.ts "under 18", comeBack.test.ts "the desk button is the main button; no ask". No picture. |
| The kept number goes away | PARTLY | suite, keptProof.test.ts "the kept number goes away with" proves "Change", and one reset that it calls erase, leave and sign-out. Not shown: "Skip for now". Also, keptProof.test.ts "she leaves the gym, erases, or signs out" expects that after a sign-out the SAME person may use her number again for 15 minutes; the scenario says "not used again". Nobody else gets it. |
| Find my gym | PASS | suite, drawnJoinMore.test.ts "Find my gym: her gym shows, with one WhatsApp". |
| verify your gym membership | PASS | suite, keptProof.test.ts "the first good answer gets lost, the second one verifies her". |
| phone number page | PARTLY | suite, drawnJoinMore.test.ts "the phone number page": her gym shows, with one WhatsApp. Not shown: the test stops before she is signed in. |
| phone backup in Settings | PARTLY | suite, phoneBackupLostAnswer.test.ts: the sign-in is called with the verified number, one WhatsApp. Not shown: the test does not look if the page then says that the backup is on. |
| the time counts from the lost answer | PASS | suite, keptProof.test.ts "90 seconds after it, the number is 90 seconds old". |
| still works: join with a number on the list | PASS | suite, keptProof.test.ts "the same number: the app joins", "a good connection (join, welcome, switch, /verify-gym)". |
| still works: Welcome back, verify from the Gym tab and number taken | PARTLY | "Welcome back": round, rel-r1298-01. Gym tab: keptProof.test.ts "a good connection". Not shown: the page of a taken number, and no compare with the version before. |
| still works: desk request that failed | PASS | suite, keptProof.test.ts "her own desk request that failed goes again". The card: round, rel-r1131c-01. |
| still works: request that waits, form that was sent, app back to the front | PARTLY | "Request sent to QA Test Gym": round, rel-r1131c-03. Return after a request: suite, deskAskFront.test.ts (read in part). Not shown: the return after a sent form. |
| still works: Find my gym, no gym found | PASS | suite, deskAskCard.test.ts "every refusal says what happened": the exact sentence. The Find my gym page itself was not drawn with it. |
| still works: Become a member | PASS | suite, keptProof.test.ts "Become a member both work with the proof of her first message": the join page opens with the ticket of that number. |

## Screen finds

| Screen | What | Picture | Bad |
|---|---|---|---|
| Your number is not on the list, no answer | "Ask at the front desk." stands alone under the big button. It reads as an order, not as another way. | round, rel-r1131c-00 | small |
| Your number is not on the list, desk request with no answer | The card is the same as for a lost list answer. It does not say that her request to the desk was not sent. | round, rel-r1131c-01 and 02 | middle |
