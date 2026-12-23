# Critic review

Reviewer: goldfish-critic (fresh, read only), 22 Dec 2026. It read the change folder at a55ca47b0 and the code. It ran nothing. Result: 1 serious, 7 must fix, 6 should fix, 1 small.

Not seen by the critic: F479 (design D7), cause d of F477, and the "Welcome back" journey (design D6, group C). They came after the review started. The brief allowed one review.

| # | Finding | Answer |
|---|---|---|
| 1 serious | The automatic erase could delete a real member's only copy (routines, photos, an unfinished workout) | Fixed. `gone` never erases. Only the owner's reset erases, and not when a workout is newer than the reset (D3, 8.2) |
| 2 must | The removal test passes with 0 checks after the new migration | Fixed. Both signature lines change; the proof needs more than 0 checks (1.2) |
| 3 must | The new table has no `keep_rules` row, so CI fails | Fixed (D3, 1.3) |
| 4 must | "Join again" after a reset ends in a dead end, because the phone still stores the deleted account | Fixed. `forgetDeadAccount()` runs first (D1, 6.3), with a scenario |
| 5 must | The "not backed up" card cannot show after the account is forgotten | Fixed. The one-time sign-in screen shows (D3) |
| 6 must | Empty page after set-up, because the start gate stays closed | Fixed. `openRestoreGate(true)` after the erase (D3, 8.3), with a scenario |
| 7 must | "You are offline" still shows for a server timeout | Fixed. Offline only when the call did not reach a server (D1, 6.1) |
| 8 must | A late answer of the old gym can remove the new gym | Fixed. `gymLetGo(key)` (D1, 6.3), with a scenario |
| 9 should | A member who scans to check in later that day is sent to the Workout tab | Fixed. The saved hold is cleared at each `in`; a gym already announced stays (D2, 6.4, 7.2) |
| 10 should | The spinner can take 45 seconds | Fixed. 5 second limit (D2, 7.2) |
| 11 should | "Must not run first" had no method | Fixed. `leaving` ref (D1, 6.4) |
| 12 should | A sent request looks lost when an answer fails | Fixed. The "Request sent" view stays (D1, 6.2) |
| 13 should | The second question could erase during a Google sign-in | Fixed (D3, 8.3) |
| 14 should | New pop-ups need a design; two releases need two changes | Partly. He sees real build pictures before each part goes live (4.2, 9.3). One change stays, because the managing chat asked for one; groups A and B+C ship and are proven apart |
| 15 small | "The gym removed this phone" can be untrue | Fixed. New line (D1) |

Not verified by anyone yet: whether CI runs all migrations twice (task 1.3 reads it first), and the live database.

After the review (managing chat, 22 Dec 2026): the lock of D4 changed. A person with no number is not refused; "Start as a new member" asks for the typed word. Groups B and C wait for a second critic on D2 cause d, D6 and D3 (erase and forget) before any build.

## Second review: the join alert (design D8) only

Reviewer: goldfish-critic (fresh, read only), 23 Dec 2026, on bf8a25344. It ran nothing. Result: 0 serious, 15 findings, 4 of them block the build (1, 2, 5, 6). Its answer: safe to build after these fixes.

| # | Finding | Answer |
|---|---|---|
| 1 must | The two triggers had no trigger function | Fixed. `_alert_joined_on_member`, `_alert_joined_on_pending`, both revoked (D8 part 2, 1.6) |
| 2 must | The new Settings words are longer than an old test allows | Fixed. 214 and 219 characters (D8 part 5) |
| 3 should | The owner's case promises more than the design does for a late verify | Fixed. New title, new scenario, and a line under Limits |
| 4 should | "Not on your member list" can stay after the desk adds the person | Fixed. Words are read again just before the push; the scenario says when the line changes |
| 5 must | The count alert left decisions open and could go twice | Fixed. Exact steps, rows locked, both checks (D8 part 3e) |
| 6 must | The speed test could not read the real source | Fixed. Exact way to read it, two named exceptions (D8 part 7) |
| 7 should | 120 seconds could fail | Fixed. Wait of 40 seconds; the count alert also when one round cannot send all |
| 8 should | One person could still give two alerts | Fixed for the check-in poster; the later cases are under Limits |
| 9 should | The summary could take a waiting join | Fixed. `hq_panel_digest_claim` leaves it |
| 10 should | A member's verify could wait or fail | Fixed. `lock_timeout` of 1 second, and the error is caught |
| 11 should | The under-18 row was wrong | Fixed |
| 12 should | The undo note was dangerous | Fixed. Names the functions, never the whole files |
| 13 should | A tap did not always open the person | Fixed on Today. Two people with one first name: the list opens and marks nobody, on purpose |
| 14 small | Long Hindi names did not fit the route | Fixed. 400 characters, else the list |
| 15 should | A prank with the printed code can ring the phones | Fixed. After 10 in one hour, one round each 10 minutes |

## Code review of group A before landing (fresh helper, read only, 23 Dec 2026, 18:55)

| # | Finding | Answer |
|---|---|---|
| 1 must | A member with no number who typed a test person's number at the check-in poster is removed with the test person | Fixed. Only an approved link joins two people. Tests 0132 10u, 0165 c31 |
| 2 must | A person whose real number is only on the desk's record (`appMemberId`) or on a request that was joined counts as "no phone number" | Fixed. The lock counts those numbers too. Tests 0132 10v, 0165 c32 |
| 3 must | The pop-up stays open with REMOVE typed when the page moves to another member | Fixed. The button has the member's id as its key |
| 4 can wait | "Start as a new member" reads the gym with no lock | Fixed now |
| 5 (builder) | A pause request or number finished on another device rang the old row and showed no card | Fixed. The lists are read before the landing; the e2e test asks for the card |

## Picture review of group A (fresh-eyes-screens, 23 Dec 2026, 19:31, 49 pictures of cloud run 51345344760)

- Fixed here: a request that was finished on another device now says "This request is already finished." with a true next step (its point 3).
- Fixed here (7): after "We did not delete anything" the pop-up no longer says what it deletes. Points 8 and 9 come from the pretend server (1 alert for 3 requests).
- The step "Look for the person in Enquiries" stays only for a request that is truly missing.
- Not caused by this change, and a new look needs the owner's yes, so they wait in D:/Brain/Handoffs/2026-12-23-new-setup/join-screens-later.md: the names and place of the two red test buttons (1, 2, 23), the REMOVE pop-up (17, 18, 24), the result shown two times (15, 16), the name on the phone's Add member form (4, 12), "at the desk with you" near the number's button (5, 19), the same-name row (6), names of the lines (10, 11, 20, 21), the price in the join form (13), "Step 1 of 4" (14), the ring and the bell (22, 25).
