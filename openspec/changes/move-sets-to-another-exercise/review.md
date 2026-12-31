# Reviews of the F676 plan, 31 December 2026

Nothing was run in any review: all findings are proven by reading, unless it says "suspected".

## 1. Comparison with the separate lists (before the reviews)

67 places in the lists had no answer in the map, and 24 steps of the suggestion stood in it as one open row. All have an answer now. 12 places in the map are not in the lists. In 6 points a list and the map said different things: the map was right in 2, the lists in 3, and 1 suspicion of the lists cannot happen. See calculations.md. My own find from this round: phones that have the record gap already were not repaired by the first plan (task 1.8).

## 2. numbers-coach on examples.md (16 rows)

14 right, 1 "wrong", 1 with a part missing. No arithmetic error.

| Row | Finding | Answer |
|---|---|---|
| 4 | 60 x 8 (76.0) after 62.5 x 6 (75.0) should stay an estimate record; the lighter set is the stronger one | Not changed. It is the owner's rule of 16 Oct 2026: a lighter set is never a strength record (`onboardingStore.ts:224`, `e1rm.ts:29-56`). The report tells the owner that the coach sees it another way |
| 3 | The barbell side is missing | Added |
| new | A suggested weight as a number; added weight to assisted; a heavy single | Added as rows 17, 18 and 19 |

## 3. goldfish-critic, first run (effort extra high)

19 findings: 2 serious, 10 medium, 7 small. I checked each one in the code. All 19 hold. Repaired: 18. Named as an exception: 1 (number 15).

| # | Level | Finding | Answer |
|---|---|---|---|
| 1 | Serious | A real set from the watch would be lost without a word: the plan answered "already" for an open row whose place was taken | Repaired in another way than proposed. No second key. The open rows that stay keep their keys, first one first (D5, D25), so the "Done" ticks the next open set by itself, and a second "Done" ticks nothing. When all places are filled the app says "nothing was saved", as today |
| 2 | Serious | "Swap, then Move" loses a planned set and asks a false "Update routine?" | Repaired: D9, task 2.1 step 10, example 20 |
| 3 | Medium | Undo restores two cards only; supersets break | Repaired: D15, task 2.4: the whole list, and the bar goes at any change |
| 4 | Medium | A true record stays silent when a normal set stayed ticked | Repaired: D14, step 14 |
| 5 | Medium | Typed sets without a tick cannot move in a past workout | Repaired: D27, `canMove` |
| 6 | Medium | A note is lost when only an empty row stays | Repaired: D8, steps 11 and 12 |
| 7 | Medium | The planned rest ignores the routine's rest | Repaired: D23, task 2.3 |
| 8 | Medium | The failure type travels | Repaired: D28, steps 3, 5, 9, example 21 |
| 9 | Medium | Equality cannot hold: an edit writes the counting on every row | Repaired: task 4.2 compares the counting that counts |
| 10 | Medium | Rows of a new card not defined | Repaired: D10 |
| 11 | Medium | "Rest is over" keeps the old next set (part suspected) | Repaired: D29, task 2.5 |
| 12 | Medium | Nobody reads the routine for the list | Repaired: D3, new task 2.8, also by name for an import |
| 13 | Small to medium | Routine numbers move with the sorted rows | Repaired: D5, steps 4 to 6 |
| 14 | Small to medium | 12 resets, not 5 | Repaired: `NOT_EMPTY` |
| 15 | Small | Counting of the day | Named exception. A repair needs the day of the change, and the app does not store it |
| 16 | Small | Easy first week: Finish and the rebuild differ | Repaired: wording of the requirement, case g, named exception |
| 17 | Small | The routine's second card is not offered | Repaired: D3, D10, a scenario |
| 18 | Small | Second tap or Finish while a card is read (part suspected) | Repaired: D30, tasks 2.3 and 3.1 |
| 19 | Small | Five tasks need a decision | Repaired: 1.3 (limit), 1.4 (search command; it gives 25 files), 1.7 (key), 2.5 (new file), 2.1 step 9 |

Not opened by this critic: the sends, the server, the suggestion steps and most rows marked "List".

## 4. goldfish-critic, second and last run, on the repairs (effort extra high)

13 findings: 5 serious, 3 medium, 5 small. All hold in the code. Repaired: 12 in full, 1 in part (number 3).

| # | Level | Finding | Answer |
|---|---|---|---|
| 1 | Serious | With all places filled the app says nothing in 3 of 4 ways | Repaired: `goneKeys` and the answer `filled` in all four ways (D25, task 2.7) |
| 2 | Serious | After a swap the row of the watch is thrown away although a set is open | Repaired: step 10 takes these keys first |
| 3 | Serious | The watch does not always name the first open row | Repaired: step 6 asks `restTarget`. Not followed: the key of a warm-up on a working set. That would save a warm-up weight as a set; the app says "not saved" instead |
| 4 | Serious | A drop from "Add drop set" stays on the wrong exercise | Repaired: D4, step 1, a scenario, example 10 |
| 5 | Serious | A typed number on the wrong exercise can be deleted | Repaired: step 9, a scenario |
| 6 | Medium | "Done" on the notification opens the set, it does not tick | Repaired: three results named, a scenario, task 4.3 |
| 7 | Medium | Type of the target's own done rows not defined | Repaired: step 3 |
| 8 | Medium | "Goes to its first card" against example 15 | Repaired: task 2.3 |
| 9 | Small to medium | Failure mark in a finished workout | Named exception; scenario only for a running workout |
| 10 | Small | Example 10 has no open sets in it | Repaired |
| 11 | Small | Task 1.7 names the wrong reader of the warm-ups | Repaired |
| 12 | Small | A move takes a set off the safety list too early (loss suspected) | Repaired: task 2.7 |
| 13 | Small | Two swaps in a row | Repaired: step 10 follows the chain |

Rows A27, A31, A32, A35, A45, A48, A49, A51, A52, A54 and A57 of calculations.md were opened and are right.

## 5. The steps as a small model

After this run the steps of task 2.1 were written as a small program (`move_model.py`) and run on the examples and on random workouts: 20,000 running, 19,311 finished, 18,600 after a swap, 15,910 after two swaps. It found two faults that no reader had seen. The key of an open drop row was forgotten (7 workouts; repaired in step 13). After two swaps the planned set count went to the wrong exercise (2,848 workouts; repaired in step 10). After the repairs: 0 faults, also with other random workouts. This proves the order of the rows, not the app and not the kilos: steps 8, 14 and 15 are not in the model.

## 6. goldfish-promises, 31 December 2026 (after the critic)

10 findings: 1 serious, 3 high, 3 medium, 3 low. No privacy, terms or price promise is broken. All 10 are repaired in the plan. Nothing was run.

| # | Level | Finding | Answer |
|---|---|---|---|
| 1 | Serious | A move can win or lose free days in a running kg challenge, and the plan did not say so | Repaired. It is right, because correct logging would have given the same number. Said openly in the owner summary; D31; the "still works" scenario covers only challenges that count workouts or visits; 2 new scenarios (running, over); A51 |
| 2 | High | The equality test did not check the numbers that free days hang on | Repaired: task 4.2 compares the leaderboard days (workouts and kg), the workout offer dates, the Plus for life count and the machine-use rows, each with its function and never empty |
| 3 | High | The new repair mark is missing in two lists | Repaired: task 1.8 names `snapshot.ts:142-147`, `backupCoverage.ts:118` and `restoreRepairs.test.ts:57, 150`. All three were opened. The red run is sure, not only suspected: `backupCoverage.test.ts:21-24` refuses a mark that nobody listed. Found on the way: two more places, `backupStore.ts:250-255` (the repairs after a Drive restore) and `allOrNothing.test.ts:85`. Both are in the task |
| 4 | High | The help article would be live before the button | Repaired: `unreleased` line, "From app version ...", and the release deletes the line (task 3.7) |
| 5 | Medium | The article may not fit | True: 47,491 of 47,500 characters are used, so 8 are free and the article needs 417. Three present texts get shorter by 420, with exact words in design.md, "Help texts". No limit goes up |
| 6 | Medium | The plan never says that the move is free | Repaired: owner summary, proposal, D32, a scenario for Basic, a case in task 4.4, the map row. The suggested weight stays part of Plus |
| 7 | Medium | A badge can go, and the owner was not told | Repaired: a line in the owner summary |
| 8 | Low | A true record that comes by a move shows no pop-up | Kept (D14). A line in the owner summary |
| 9 | Low | The system-map task is short | Repaired: 7 rows with exact words, and 5 new promise rows (task 3.7) |
| 10 | Low | The past-workouts article does not point to the repair | Answered by the new article, which names "Edit workout" and "Save changes". A line in the present article would be live before the button |

## 7. Still open

- The Gemini pass on the words (task 3.6): the account has no credit.
- 24 of the 67 rows of table A were opened by a critic. The other 43 were read by a separate list or by the planner only.

No third critic run was made: the order allows one more run after a serious gap, and that was the second one.
