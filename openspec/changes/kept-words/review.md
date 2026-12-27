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
