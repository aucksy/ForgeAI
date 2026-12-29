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

## The code reader (27 Dec 2026, a fresh helper; the code of 7655f1508)

| # | What the reader found | Answer |
| --- | --- | --- |
| 1 | A receipt that was corrected long ago hides a real write-off | Right. A cancelled receipt counts only when no later receipt of that plan stands |
| 2 | A plan sold weeks later takes the words away; a right pack sold the day before is not seen | Right. "Replaced" is now from the day before the cancel to the day after it |
| 3 | The number on "Members" and the call list of Today differ | Right. One rule, `onCallList` |
| 4 | A booked short plan stands last and can be cut off | Right. It stands with the plans that end soon, `compareCalls` |
| 5 | A check-in undone by mistake and written again counts from the next day | Accepted, written in D5. A repair needs a new app |
| 6 | "Not collected" before the desk knows an online payment | Right. The tap asks the payment server first |
| 7 | The news line names a step that does not exist | Right. New words |
| 8 | The new page of "All branches" is seldom reached | Accepted: it is for an owner on an old key who has the address saved |

The first cloud try-out found three more: the test of 0224 signed in to HQ without an e-mail (test), the desk's Today has no member tile in an empty gym (test), and on "Pay MettleUp" the old red line stayed under the amount while the owner typed (repaired: it goes at the first key).

## The screen reader (27 Dec 2026, screen-critic, 15 pictures of the try-out 52121756129)

No serious find. Repaired: the dead end on "All branches" (this sign-in has no "Sign out" button), the words for an order that was paid online, "no change" beside "written off", whose money was written off, the day of "Collected" on the card, the border of the button, one name for the question and its button. No fault of this change: the round "Invite & QR poster" button, a message that is still open in a fast test, a question that fills the phone screen.
