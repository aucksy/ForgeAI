# Review: undo-puts-back

Fresh reader (goldfish-critic, 27 Dec 2026, 10:29): the plan, the code and the tests. 12 points, all answered before the commit.

| # | Point | Answer |
| --- | --- | --- |
| 1 | One freeze still became 14 days when the answer of the save was lost: after ANY failure the page took the new last day | Repaired: only the refusal "This plan was changed a moment ago." does that. The words no longer say "somebody", because it can be the same person |
| 2 | The corrected file says the same price as the wrong one: undoing the wrong one took the price down | Repaired: a file that says the same price as an earlier file's change gets its own mark. Test: "the corrected file says the same price" |
| 3 | security.sql did not name the new function | Repaired: added to `anon_ok` with one line |
| 4 | When all that is left is in use, the tap made the row disappear with no word | Repaired: "Nothing was removed." and why. In import.spec |
| 5 | A finished undo with a lost answer said "not fully undone" | Repaired: `lateSaveIsSafe`. Test in importNotSentLater |
| 6 | Two undos after a desk payment left a false due | Repaired: the mark below follows the price that was kept. Test: "the desk took the rest" |
| 7 | The assistant and Approve of a pause could still give days twice | Repaired: both hand over the last day |
| 8 | A file that only made an old plan owed again was not in Past imports | Repaired: counted. Test in importDues |
| 9 | The list of people in use could be old at "Yes, undo it" | Repaired: asked again; no answer = nothing is removed |
| 10 | 0220 left out four tables | Repaired: reports, questions, messages, progress summaries |
| 11 | Words not fully true, and the result never named prices | Repaired |
| 12 | No screen changes the price of a sold plan at the desk, so that scenario is only a rule for later | Kept as a rule; the older price moves down only when it fits the undone mark |
