# Critic review

Fresh goldfish-critic, 27 December 2026, on this text while it stood in `small-true-repairs`: ready after these points. The points came through the main chat, with its decision on each one. Design D1 to D4 hold parts that were written after that review; a second reader is owed (task 1.0).

| # | Point | Answer in the plan |
|---|---|---|
| 1 | The sign-in and saved data do not belong in a Standard change | Taken. Own change, lane Full, after 0.88.0 starts its phone round |
| 2 | One lost small part ends the whole read | Taken. It ends only when the same place is lost two times in a row; a good part starts the count again; after 3 good small parts it asks for 500 again (D2). Scenario "two parts are lost with good parts between them" |
| 3 | A longer read can end during a workout and write into it | Taken. Nothing is written, the bring-back stays owed (D3). While I wrote it, two places were found that end "bring back first" without a look at the second bring-back; both look now |
| 4 | "Delete my account" waits for a long read | Taken. `haltCopyAndWait` sets a flag that `pullCopy` reads between two parts (D4) |
| 5 | The app can hold a stored account that its memory does not know yet | Taken. A stored account with a `since` from this tap or later is known, an older one never (D1); a test where a write after `setStoredAccount` throws (2.1) |
| 6 | The line stays after the workouts came in by themselves | Taken. `savedWorkoutsCameIn` takes it away (D1), for all three places that write such a line |
| 7 | "Try again" names no button in Settings, and the number page has none | Taken. Settings names "Bring back my workouts"; the number page says that they come in by themselves. Both are new words: member-words, cold read owed (1.1) |
| 8 | The gym-verify way, when saving fails, said nothing | Taken. The same sentence as the number page, one time, with its own scenario (D1, 2.4) |
| 9 | No phone flow can show L4 and L5 | Right. Unit tests on the real database; the design and the spec say so |
