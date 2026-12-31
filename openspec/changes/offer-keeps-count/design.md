# Design: offer-keeps-count

"Entry" = one row of `gym_members` (one phone that joined). "Row" = one row of `offer_members` (one person in one offer).

**The fault, as the code has it:** a signed-in join gives the same entry back (0151 `_member_reuse`). A verified number moves the row and its days to the new entry (0189, the general loop over all tables; its lines 418 to 423 then find nothing). In both ways `member_offers` says JOINED. The permission is only on the old phone, so the app sends nothing (offer.ts `mayShareDates`) and shows no button to join.

- **D1. A mark, not a leave.** New column `offer_members.new_phone_at timestamptz`. Nothing else of the row changes: `left_at` stays null, the days stay, the entry stays. So leaving, the gym's page, the question "an offer runs too" (0236 `offerRuns`), a check-in taken back (0224), the tidy-up and the privacy lines all work as before, with no change.
- **D2. Where the mark is set.** Rows with `left_at` null, `earned_at` null and `window_ends_on >= today`:
  - `_member_fresh_install(p_member)`: the rows of this entry;
  - `_member_join_into(p_old, p_new)`: the rows of the OLD entry, before the general loop moves them. Never by the new entry afterwards: a person who joined the offer on the new phone already has the row there and the permission on that phone.
- **D3. `member_offers`.** Only at the end of the branch "an offer this member is in": the row has the mark, `earned_at` null and `window_ends_on >= today`: the same answer, but `canJoin` = 'yes' and `offer.open` = true. `me` keeps its days. Else JOINED as today. The order of the offers (step 1, 2, 3 of 0025) does not change, so no offer hides another one in a new way.
- **D4. `member_join_offer`.** After the look at the notice and "the offer is of this gym", before CLOSED: is there a row of this entry in this offer with `left_at` null? With the mark: mark null, new `notice_version`, `offer_log` 'joined again' with `{"why":"new phone"}`. Without it: nothing. In both cases the answer is `member_offers`. So a second tap after a lost answer never says CLOSED or NO_PLAN. All other joins as today; a join that takes a row over (`member_id` differs, or left) sets the mark to null too.
- **D5. How the file changes live functions:** exact swaps on the live text (0223's way), each with the hit count, each safe to run twice. `member_offers` and `member_join_offer` are the text of 0025: no later file touches them (searched 31 Dec 2026). The other two were touched by 0217, 0189 and 0236, on other lines.
- **D6. Order.** Needs 0236. The first check names what is missing. NEVER run 0025, 0189, 0217 or 0236 again after this file without this file after them. UNDO: `undo/make-undo.sql` is run before 0240 and its answer is saved; the column may stay. 0240 goes back BEFORE 0236, because the undo of 0236 writes two of the same functions.
- **D8. Locks.** The branch of D4 locks the member, then the gym, then the row. A join of two entries uses the same order; a send of dates and a gift of the desk lock the gym, then the row. `member_leave` and `member_leave_offer` lock the row first and then need the gym for the log: the same member who does both in the same moment can meet a deadlock, and Postgres stops one of the two calls. A send of dates has this risk today already; nothing is half saved, and the app tries again. A key that a newer phone replaced in that moment is refused (BAD_KEY).
- **D7. With Mobile's plan (offer-counts-right-app, D10 rows 5 to 7).** The new app shows "Keep counting" for `canJoin` 'yes' with `me.counted` above 0. This answer gives that. `me.left` stays false, and the log has 'joined again', not 'left': the member never left.

## Known limits
1. The apps of today show the whole offer before the tap, not the count so far. They also say "within 30 days of joining", although the first last day stays. The right count and the right last day stand there after the tap.
2. The answer to the tap is lost AND the member closes the page and does not tap again: the app has thrown the permission away and the server says JOINED. The way out: delete the app, install it again, sign in and join the gym again; that is a new install, so the mark comes back. NOT "Leave the offer": it deletes the days. The next app version keeps the permission (Mobile).
3. The window ended before the member opened the new phone: "The offer ended at 6 of 10", as today.
4. "Leave the offer" tapped with no internet on the old phone, and then a new phone: the gym never heard it. The new phone shows "Join the offer"; no tap, no dates. "Leave the offer" stands there after the tap, or "Leave the gym".
5. While the card says "Join the offer", there is no button "Leave the offer". Leaving the gym deletes the dates.
6. The number of the new phone is confirmed only by the desk, not by the member: the two entries never become one. While joining is open, the tap takes the row over with its days. After that the member reads CLOSED and the count is lost, as today. The member can still verify the number in the app; then it works.
7. The app sends a day on the next open. A day that the old phone never sent is not at the gym, so "the same days" means the days the gym already has.
8. Members who changed the phone before this file went live have no mark. Just before the live step the gyms' running rows are counted (a number only). MAIN read 0 live offers on 31 Dec. If the count is not 0, tell MAIN first.
9. After two entries became one, a person can have two running rows. The app shows one: the order of 0025. The other one shows when the first is over.
10. A signed-in member who joins the same gym again on the SAME phone: today the phone goes on counting; after this change it sends nothing until one tap on "Join the offer". The server can not see that it is the same phone. Rare, and the days that the gym has stay.

## Who sees what
| Who | Before | After |
| --- | --- | --- |
| Member, new phone, not earned, window runs | "6 of 10 workouts", never moves | "Join the offer"; after the tap "6 of 10", and it goes on |
| Member, new phone, earned or given | The result | The same |
| Member who left by a tap | The offer to join, no days | The same |
| Owner and desk | "In the offer", 6 of 10 | The same, and the count goes on |
| Member of a paused gym | The card; dates are refused | The same. The tap works, the dates wait until the gym is on |

## Other side
| Somebody does | Who must know | How | When |
| --- | --- | --- | --- |
| New phone joins | The member | The card of the offer in the Gym tab | At the first look at the Gym tab |
| The member joins again | The gym | The count on the page of the offer | At once |

## Impact map
| Neighbour | Still works |
| --- | --- |
| Join, leave, dates, give (0025, 0208, 0234) | their tests unchanged and green |
| A check-in taken back (0224) | test green |
| The same person joins again (0151, 0189, 0217, 0236) | tests green, unchanged. 0189 '12kept' (the row is live on the new entry) stays true |
| Gym page and "an offer runs too" (0208, 0236) | `left_at` is null, so nothing changes |
| Apps 0.87.0, 0.89.0 | 'yes' with `open` true shows the join card; the join answer JOINED lets it send (offer.ts, offerActions.ts of tag v0.87.0) |
| Reminders of the app (`autoReminders.ts`, tag v0.87.0) | read: the offer reminder comes only for JOINED. A new phone gets it again after the tap |
