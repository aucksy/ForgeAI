# Proof of kept-words (R-1391)

| Run | What | Result |
| --- | --- | --- |
| Laptop, 27 Dec 2026 | deploy/panel/assist.test.mjs, deploy/panel/pageChat.test.mjs | The new tests pass; the 3 known fails of the laptop's stand-in stay |
| 52131046172 (try-out 1, bcdf266a4) | kept-words, assistant-uat, pass: 19 browser tests; the panel's unit tests | 19 of 19 browser tests pass. 1 of 4,876 unit tests is red, and it is right: the new line for a pass member read its own sum and not the sum of the tile "Dues". Repaired: one number for both |
| 52135029436 (try-out 2, 8ff078557, with main fc8549a89) | kept-words, assistant-uat, pass, small-true-numbers: 25 browser tests; the panel's unit tests, types and build | Green |
| 52138158991 (whole run, 74f59836d, with R-1390) | Every job: unit tests, panel, browser journeys, database, phone app | Green |
| 52146368849 (small run after the second reader, the code of ff2dfe2ad) | kept-words, assistant-uat, small-true-numbers, onelink-uat, ai-questions-uat: 40 browser tests; 4,885 unit tests; types and build; the database tests | Green. The whole run comes again when this joins the newest main |
| 52248669621 (whole run, ccd35fdf8, 28 Dec 2026, with R-1360 and R-1390 to R-1396) | Every job | Green |

## Pictures read (27 Dec 2026, try-out 1)

- Message card, phone 360 dark and computer light: his words stand in the box and in "how members see it". The line about the old English stands under the language buttons, on both sizes (try-out 2).
- Ask box: the typed and the heard words stand in it.
- Pass member: "They still owe your gym ₹1,000." The tile "Dues" says ₹1,000.
- Edit member: "Needed for the birthday wish." stands under the date of birth.
- History (27 Dec 2026, 23:14), phone and computer: "Message: Winter offer" and "Expense ₹3,500", his own title and amount.
- Branding with no member app: the title stands over the button "Turn on the shop".

## Each scenario of the spec and its proof

A fresh reader made this table from the code and the tests (27 Dec 2026, 22:35); its faults are repaired (review.md). UNIT = apps/dashboard/test/crm/assistant/keptWords.test.ts, BROWSER = apps/dashboard/e2e/kept-words.spec.mjs (phone 360 dark and computer), WORKER = deploy/panel/assist.test.mjs.

| Scenario | Proof | State |
| --- | --- | --- |
| Shorter after an edit | UNIT "an edited English message"; BROWSER "Shorter and Both start from" | PASS |
| the message has Hindi words too | UNIT "edited English with older Hindi words"; the same browser test | PASS |
| Hindi is on | UNIT "an edited Hindi message" | PASS |
| the AI does not answer | BROWSER, the step "The AI does not answer" | PASS |
| still works: a message that nobody changed | UNIT "with no edit" | PASS |
| English changed, then Both | UNIT "edited English, then Both"; BROWSER | PASS |
| no rewrite left | UNIT "with no rewrite left" | PASS |
| Both changed, then English, then Hindi | BROWSER (the AI is not asked) | PASS |
| a gym closed message | UNIT "the day line shows one time after a language tap" | PASS |
| words of his own on the day line | UNIT "his own words on the day line stay" | PASS for what the AI gets; no real AI answer was read |
| English tapped first | UNIT "English tapped after the edit" | PASS |
| only one language is changed and both go out | UNIT "one language changed"; BROWSER | PASS |
| he typed both languages | UNIT "he typed the Hindi, then the English"; "he changes the English once more" | PASS |
| another day | UNIT "another day" | PASS |
| the question fails; the panel is closed; the cross of the voice screen; Cancel; a sent request | BROWSER "the ask box keeps the typed and the heard words" | PASS |
| another panel; a question of the old branch fails | UNIT "keeps what was typed, for this panel only" | PASS |
| a pass member who owes money; one with nothing owed; the member form | BROWSER "a pass member who still owes money" | PASS |
| a gym with no member app | BROWSER "Branding says" | PASS |
| the rules | WORKER "the prompt: rules and pages"; deploy/panel/pageChat.test.mjs | PASS: the rule is in the text that the AI gets; no real AI answer was read |
| each voice service fails; a clip that is not sound; many failed clips; still works: a clip that is read | WORKER, the two voice tests | PASS |
| a changed expense; a changed title; a changed title and then a button | UNIT "History names what went out"; BROWSER "History names the message with his title" | PASS |
| still works: a message that nobody changed (History) | UNIT, the same test | PASS |
| another branch is opened while the credits are asked; a message of the old branch is paid | apps/dashboard/test/crm/assistant/walletBranch.test.ts | PASS |
| one branch used all its questions of today | apps/dashboard/test/crm/assistant/allowance.test.ts | PASS |

## Live look

Not done yet: nothing of this change is live.
