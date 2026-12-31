# Design

**One order for every list.** New `_board_order(gym, measure, p_all, p_with)`: the people of `_board_rows`, `row_number()` by the number of this list, then the other number, then `joined_at`, then `member_id`. `_board_rows` has no row for a person with 0 in a measure, so the other number is 0 there: 5 workouts with 0 kg stand under 5 workouts with kg. `p_all` true = the owner's list; false = without hidden people, but with `p_with`, so a hidden member still reads the own place.
`_board_top` (0037) and `_mate_top` (0040) keep their names, inputs and answers; only the order and the place come from `_board_order`. `member_board` (0223, 0225, 0236), `member_mate_board` and `owner_board` call them as before, so no other function changes. The file stops and changes nothing when the live text of one of the two is not the known one. Undo: undo-0238.sql.

**Source of truth:** `gym_member_days`, as today. **Refresh:** as today, when the ranking opens. **Android and iPhone:** no difference, no app file.
**Speed:** each list reads the 30 days of the gym two times in place of one; "me" the same as before (two times). A gym of 1,000 members has at most 30,000 day rows.

## Impact map
| Touched part | What must stay the same | Proof |
| --- | --- | --- |
| Ranking card in the app, all versions | first 10, names, "You: 4th · 5 workouts" | tests/0037 sections 4 to 6, tests/0238 checks 1 to 5 |
| Shared workouts of a gym mate (tap on a name) | the tap opens the right person | tests/0238 checks 6; tests/0040 section 4 |
| Panel, page Challenges, the owner's list | everybody, hidden people marked | tests/0037 "4gym", "6gym"; tests/0238 "7owner" |
| Not verified member | only the own row | tests/0225; tests/0238 "8notverified" |
| Challenge, winners, free days (F673, 0236) | nothing changes: they do not read these functions | tests/0047, 0048 |

## Who sees what
See the table in the owner summary. ## Other side: see the second table there.
