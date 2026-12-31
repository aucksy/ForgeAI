# Review of kept-words (R-1391)

A fresh goldfish-critic read the plan and the code on 27 Dec 2026 (20:43 to 20:50). It ran nothing. 11 points.

| # | Point | Answer |
| --- | --- | --- |
| 1 | Junk clips in a loop: the seconds always come back, so the daily speaking limit never fills | Right. A clip that is not sound keeps its seconds used, and only 20 failed clips a day come back. Two new tests, run on the laptop |
| 2 | Words of his own on the "Gym closed" line are deleted; "5 Nov" is found inside "15 Nov" | Right, serious. The line is taken off only when it stands there exactly |
| 3 | "Shorter" on 380 letters loses the end | Right. The server reads 1,000 letters. New test, run on the laptop |
| 4 | "English" tapped first, then "Both": the old Hindi goes out | Right. The card remembers which language is old (`stale`) |
| 5 | Three more cases where one language stays old | Right. One line on the card says which words are the old ones. Owner summary corrected |
| 6 | One Hindi word moves all the English into the Hindi | Right. `splitBoth` counts the letters of each line |
| 7 | A new day after a language tap gives two dates | Right. `withDay` changes the date in the kept words too |
| 8 | "Hindi" and "Both" can change his English | Right. His English stays word for word (`takeRewrite`) |
| 9 | A question that fails empties the box | Right. The words come back. Browser step |
| 10 | A new title on "Both" stays in one piece | Right. It is cut at " / " |
| 11 | Small losses: the cross while the words are read, 600 letters, an example takes the place of the text | Accepted: nothing is heard yet; 600 letters is the box's own limit; he picked the other sentence himself |

After the review I added D7 (History and credits, A-66 and D-90). The critic did not read D7. It has its own tests: walletBranch.test.ts and three cases in keptWords.test.ts.

## The second fresh reader (27 Dec 2026, 22:35: every scenario against the code and the tests, on 74f59836d)

| # | What the reader found | Answer |
| --- | --- | --- |
| 1 | He typed the Hindi, then the English: "Both" or "Shorter" let the AI write over his Hindi | Right. The card keeps which languages he typed (`own`); the AI never writes over them by itself. When one of them is older, only the line says so |
| 2 | A title of his own, then a language button or "Shorter": History named the AI's first title | Right. History takes the words that stand on the card |
| 3 | A message that was paid after he opened another branch put the old branch's credits on the new one | Right. The new balance is only for the branch that paid |
| 4 | One branch at its limit of questions closed the ask box of the other branches | Right, an old fault. The count is kept for each branch |
| 5 | A failed question of one branch took the place of the typed words of the other | Right. The typed words are kept for each branch |
| 6 | No test for: the AI does not answer; the day line one time; Save and then History | Added: a browser step, a unit test, and a new browser test with History |

Why the first reader missed 1 and 2: the plan listed each button alone, not two edits one after the other. Type STATE-NOT-COVERED.
