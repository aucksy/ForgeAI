# Each person has an own place in the ranking (change id: ranking-own-places, row F670)

## Owner summary
**Your words (31 Dec 2026, with a picture):** "the fourth and fifth says third only. Yeah, that's a bug."

**My view.** Right, it is a bug for the reader. Three members had the same number of workouts, so all three read "3rd". One small file on the server repairs it for every phone, also for old app versions.

**After this change:** places are 1st, 2nd, 3rd, 4th, 5th, and so on. With equal workouts, more kg in the same 30 days stands higher. If the kg are equal too, the member who joined the gym first stands higher. In the kg list it is the same the other way round: more workouts first.

| Who | Sees |
| --- | --- |
| Member | An own place for each row, and "You: 4th" says the same place as the list |
| Member with no WhatsApp check | Only the own row, with the right place |
| Owner and staff | The same order in the panel, also with members they hid |
| Member whom the gym hid | The own place; nobody else sees this member |

| When this happens | Who must know | How fast |
| --- | --- | --- |
| A member logs a workout | The list of each member and of the owner changes | As today, when the ranking opens |
| A member adds kg and passes a member with equal workouts | Nobody is told; the place changes | As today |

**Goes away for users:** nothing. **Cost:** Rs 0. **Live step:** database file 0238, only with your yes that names it. No app version is needed.
**Questions for you:** none.

## Mentor view
Equal places are right in sport results, but here nobody reads them so: a member reads "3rd, 3rd, 3rd" as a fault. The order by kg is fair and needs no new data. Not built: words such as "tied 3rd". They make a small list harder to read.
Recommendation: build it now, on its own. It does not wait for the Gym feed.

## Root cause
What he saw: three rows with "3rd". Stage that should have caught it: the examples check of R-133 (October): its table had no two equal people. Why it missed: the test file has equal people and holds "2, 2, 4" as right, so the rule was written, but nobody looked at it as a member. Type: RULE-RIGHT-ON-PAPER-WRONG-FOR-THE-READER. Repair of the stage: a list with places gets one example with three equal rows in its pictures (done in the Gym feed pictures: places 3, 4, 5 with equal numbers).

## Agreed-behaviour lock
| Decision | Where | Kept as |
| --- | --- | --- |
| Equal numbers share a place | R-133, 0037, October 2026 | **Changed** by his words of 31 Dec 2026 |
| A hidden member is in no member's list and sees the own place | R-133, 0037 | Kept |
| Names and other people only for a verified member | 0225 | Kept |
| The last 30 days, the first 10 | R-133 | Kept |
| Old apps pair the list and the shared workouts by row, place and name | R-403, 0040 | Kept: both lists take one order |

## Impact
supabase/migrations/0238_ranking_own_places.sql; supabase/tests/0238_ranking_own_places.sql, 0037_leaderboard.sql. Not live before his yes. No app, panel or website file.

## Gate
- Lane: Standard
- Chat: f53e6344-7efc-43bd-8093-a9f1de8f4dfd
- Source: his test
- Owner yes: "the fourth and fifth says third only. Yeah, that's a bug." (31 Dec 2026, chat of MAIN, row F670; a clear bug)
- Critic review: goldfish-critic, 31 Dec 2026, as part 0 of the Gym feed plan (wt-gym-feed, change gym-feed, D1.12); every point is in the design
- Preview: no: it changes only the server
- No new design: the same list, only the numbers of equal rows change
- Needs his own yes by name later: file 0238
