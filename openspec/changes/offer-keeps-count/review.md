# Review: offer-keeps-count

## First plan, read by a fresh critic (31 Dec 2026, 15:10): "do not build this plan as written"
The first plan marked the row as left and brought it back later. The critic read the code and found 2 serious and 9 other points. The plan was written again: the row is never left, only marked.

| # | Find | What was done |
| --- | --- | --- |
| 1 | Serious. The server does not delete the days when two entries become one (0189 moves the row first); the planned swap would find nothing | Right, checked in 0189:389-423. The mark is set on the old entry before the move (D2) |
| 2 | Serious. A second tap after a lost answer says CLOSED | Right. A live row answers before CLOSED (D4). The rest is limit 2 |
| 3 | Two offers hide each other | Falls away: the order of 0025 does not change (D3) |
| 4 | The card before the tap shows the whole offer | Limit 1. Smaller numbers in the answer would break the new app ("6 of 4") |
| 5 | No "Leave the offer" while the card says "Join" | Limit 5 |
| 6 | The scenario "8 days ago: nothing" was false; the mark stayed after a normal join | Falls away: only a running window; every join sets the mark to null (D4) |
| 7 | Old finished rows would change to "Left the offer" | Falls away: nothing is left |
| 8 | A person with a new record | As today: the row is of this entry |
| 9 | The gym's page says "Left the offer"; "paid twice" is missed | Falls away |
| 10 | "Leave" with no internet, then a new phone | Limit 4 |
| 11 | A paused gym | Table corrected, scenario and test |
| - | The scan after the workout: "nothing is lost" was too strong | Words of the proposal corrected |

## Second plan, read by a fresh critic (1 Jan 2027): "build it after these repairs", no serious fault

| Find | What was done |
| --- | --- |
| The way out of limit 2 was wrong: "Leave the offer" deletes the days | Limit 2: install again, sign in, join again |
| Number confirmed only by the desk | Limit 6, and point 3 of "what it can not do" |
| The last day that the old phone did not send | Limit 7, and the words "the days the gym already has" |
| Members who changed the phone before the file | Limit 8, and the count in task 3.0 |
| Two running rows after a merge | Limit 9 |
| Undo order; old files run again | D6 and the head of the file |
| Order of the locks | D8 |
| Three scenarios were not exact | Spec corrected |
| No proof with the real app | Task 2.2 |
| W1 and W2 do not belong here | Moved to the later audit batch |

## The code, read by a fresh reader (1 Jan 2027, 01:40): no serious fault, "land it after these repairs"

| Find | What was done |
| --- | --- |
| "The window ended" had no real check (the mark was never set) | Checks 5ended and 5endedNext |
| Given and taken back were not tested when two entries become one | Checks 4givenJoined and 5takenBackJoined |
| "Members can join until" has passed: no check | Checks 5untilNew, 5untilCard, 5untilTap |
| The undo printer did not see that 0236 is missing | It refuses now |
| The card says 30 days before the tap | Limit 1 and the owner summary |
| The same phone that joins again stops until a tap | Limit 10 |
| The note about locks was not exact | D8 corrected |
