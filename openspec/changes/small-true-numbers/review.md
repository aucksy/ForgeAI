# Review of small-true-numbers (R-1390)

A fresh goldfish-critic read the plan, the code and 0224 on 27 Dec 2026 (18:36 to 18:43). It ran nothing. 14 points.

| # | Point | Answer |
| --- | --- | --- |
| 1 | D2: the "Plan ending" message would say "ends today" for a plan that starts tomorrow | Right, serious. The message, its order and the assistant use the plan's own last day (`lastPlanDay`). Test on the text |
| 2 | D3: a full refund (receipt and plan cancelled) would show as written off | Right. A plan with a cancelled receipt is no write-off, and its past days do not change. New scenario |
| 3 | D3: a back-dated sale corrected on the same day would show | Right. The day it was written down decides, not its start |
| 4 | D3: a wrong plan that is replaced would show | Right. A new plan of the same kind for the same days on or after that day: no write-off. New scenario |
| 5 | D4: "must go back" disappears when the order goes back to Ready | Right. No button while online money must go back. The question names an online payment |
| 6 | D4: "Collected" again counts on a later day, so it is no full undo | Right. The page asks first and says it |
| 7 | D4: 0205 sends a second "ready" pop-up | Right. 0224 part D: none after Collected. The test moves the first pop-up 10 minutes back |
| 8 | D5: the phone sends its days only when one is new, so the count stayed wrong | Right. The day goes at once on the server, by a trigger on the check-in |
| 9 | D8: the branch groups and the system page count archived members too | Right. Three swaps; all three are tested |
| 10 | D2: the tiles of Today have their own rule | Right. One helper `endsInDays` for all places; the call list of Today too |
| 11 | D2: the rule cannot see a second booked plan | Right. New field `bookedUntil`: the last day of all booked plans |
| 12 | D3: an old panel leaves the day of the cancel behind; which "Fees due"? | The day is read only while the plan is cancelled, and a new cancel writes a new day. Design names the tile and the page |
| 13 | D4: the refusal says "Someone already changed that order" | Right. This button has its own words |
| 14 | D6, D7: the banner of a lapsed plan, one old test, "inside now" | Right. All three changed |

The critic did not check the price hint, the join texts, the HQ words, and who can open "All branches". My own reading: only an owner gets the list of branches (BranchProvider), so the new page is for an owner on an old key.
