# Review: owner-sees-every-change

A fresh reader (goldfish-critic) read this plan and the code on 27 Dec 2026, 10:34 to 10:39. It ran nothing. It found no fault that stops the commit and 8 points. Each one is answered here.

| # | Point | Answer |
| --- | --- | --- |
| 1 | The old file 0097, run later, takes the new kinds away again; only 0221 warned. | Repaired: a STOP line at the top of 0097. |
| 2 | "a request to delete your gym or the details of a member" can frighten an owner; HQ knows which one it is. | Repaired: the server sends a name of its own for one member (0221, part C). Each has its own words, and the gym one says what to do when nobody asked for it. |
| 3 | The plan, the trial and the sign-out send HQ's note to the owner, and HQ does not say so. | Repaired: HQ says at each box that the gym owner reads it. The head of 0221 says the rule as it is. |
| 4 | A request first made with only a test link never rang, also not after the gym saved its UPI ID. | Repaired: such a request gets no mark, so it goes by itself when it can be paid; a second ask puts the UPI ID of now on the same request (pay.js). |
| 5 | A saved change was hidden when the same change was tried again and failed. | Repaired: only the newest line before "not saved" is left out. Database test "twice". |
| 6 | HQ's Log sentence was half true. | Repaired: "A look or a change made straight in the database". |
| 7 | Two help articles and the card's file list were behind. | Repaired. |
| 8 | A deleted branch and the mark "test gym" are not in the list. | Said in the head of 0221. The line of a deleted branch stays with that branch; the owner asked for that delete on a call. |

Not proven by the reader: a payment company that needs more than 30 seconds to make a test link can let one pop-up out. Kept: very rare, and only in test mode.
