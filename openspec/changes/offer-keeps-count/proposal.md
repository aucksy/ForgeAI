# A new phone keeps the count of a workout offer (change id: offer-keeps-count, row F673, find B3)

Read in the code: 0025, 0151, 0189, 0208, 0217, 0224, 0234, and the apps 0.87.0 and 0.89.0. 31 Dec 2026. No live database was read by this chat. MAIN read 0 offers live on 31 Dec, 11:46.

## Mentor view
- **Right problem: yes.** A member who trains 6 of 10 times and then gets a new phone loses the reward, and nobody tells them. The gym then has an angry member and does not know why.
- **Simpler way:** a line in the help article only. There is no good line to write: "Leave the offer" deletes the days.
- **Do not build the second fault (B10, C6: the scan after the workout) on the server.** Read in both apps and in 0025: the app sends the same day again on the next day, and the server takes it up to 7 days after the end. So the day is not lost when the member opens the app in that time and the gym has not started a next offer; the number is right one day later. A server repair must store workout dates without a visit, which the server throws away today. That is more member data and a change of the privacy notice, for one day. The next app version repairs it with no new data (Mobile, offer-counts-right-app, D5).
- **My recommendation:** build B3 only, as one small server file. It helps all apps.

## Owner summary
**Your words (31 Dec 2026):** "they all should be working accurately with no issues at all."

**What changes**
1. A member gets a new phone in the middle of a workout offer. Today the gym keeps the count, but the new phone sends nothing, and the member sees "6 of 10" for ever. After this change the app shows the button "Join the offer" again. One tap, and the count goes on: the days the gym already has, and the same last day.
2. This works for a member who signs in on the new phone, and for a member who verifies their number on it.
3. It works also after the last day to join, and after the gym has stopped the offer, until the member's own last day.

**What stays:** a reward that was reached on the old phone is still there. Who leaves the offer by their own tap loses the days, as the app says. The gym sees the member "in the offer" all the time. No new screen, no new words in the app.

**What it costs:** Rs 0. One database file (0240), live only with your Yes by name.
**What it can not do:** (1) The member must tap "Join the offer" one time on the new phone. That tap is the permission to send dates, and it is kept on the phone only. (2) In the apps of today that card shows the whole offer ("Train 10 times in 30 days"), not "6 of 10", and it says "30 days" although the first last day stays. The right count and last day stand there right after the tap. The next app version says it before the tap (Mobile). (3) When only the desk confirmed the number of the new phone and joining has closed, the count does not come back until the member verifies the number in the app.

## Root cause
What: 0151 and 0189 (a new phone gets the old entry back) were tested with check-ins and the leaderboard, not with a running offer. Stage: plan. Gap type: PROMISE-NOT-WALKED-TO-ITS-END (the same as F673 part 1). The table "The moment of the reward" of challenge-days-right has the column "new phone"; this change fills it for the offer.

## Agreed-behaviour lock
- The first window stays. A new phone never gives new days to train (0025).
- Only dates go to the gym, and only after "Join the offer" on that phone.
- "Leave the offer" and "Leave the gym" delete the dates at once.
- One reward for each person and offer.

## Capabilities
### New Capabilities
- `workout-offer-new-phone`: the count of a workout offer survives a new phone.

## Impact
supabase/migrations/0240 (new), supabase/tests/0240 (new). `member_offers`, `member_join_offer`, `_member_fresh_install`, `_member_join_into`. Panel: nothing. Apps: nothing; Mobile's plan reads the same answers (its table D10, rows 5 to 7).

## Gate
- Lane: Full (member data, a reward).
- Preview: no (no screen changes).
- Owner yes: not asked yet. MAIN asks for it together with the live step.
- MAIN (31 Dec 2026, 13:53): "yes, one small server-only file, start it as soon as F673 is on main, own plan and tests, same live step if green, else one day later. Goal at the latest 4 January."
