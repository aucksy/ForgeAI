# Review of challenge-seen-in-app

By a fresh critic on 31 Dec 2026, 14:50, with the code, the database files and the partner plans. It read both plans together, so this file stands in both folders. "Plan 1" = challenge-seen-in-app, "Plan 2" = offer-counts-right-app. The answers stand at the end.

Paths: M = `D:/Apps/ForgeAI/wt-gym-feed/apps/mobile/src`, S = `D:/Apps/ForgeAI/wt-f673/supabase/migrations`. The critic only read files; nothing was run.

## Finds, worst first

**1. Plan 1, D1/D3, C2, F1: free days are promised to an unverified Fitpass member. PROVEN.**
- The server finds "pass" only through a known record. Without one it says `no_match` and sends `prize` 7 (`S/0236_challenge_days_right.sql`:346-366, `S/0237_challenge_free_numbers.sql`:194).
- He reads "get 7 free days", then C6 "Verify…". After verifying, the prize is 0.
- Repair: until the person is known and has a membership, say "Do 7 more workouts. The prize is 7 free days on a gym membership."

**2. Plan 2, D3: "Keep counting" can delete the whole count. PROVEN.**
- A member taps Leave without internet. The leave waits, and the kept answer still says JOINED (`M/shop/offerActions.ts`:286-293). The card then invites "Keep counting".
- The tap starts a sync, which first sends the old leave (:187), and the gym deletes the dates. After the closing day there is no way back.
- Repair: a waiting leave gives 'none', or the tap removes `OFFER_LEAVE_KEY` first, as `joinOffer` does (:261).

**3. Plan 1, C4/F4: noon is missing. PROVEN.**
- Winners are fixed at 12:00 on 30 January (0236:310, 321). D3 shows C4 ("so that they count") that whole day, so at 15:00 it is false.
- F4 on 29 January names no deadline. A winner without internet loses 7 days unwarned.
- Repair: C4 ends at noon India time. From the last day, C4 and F4 say "before 12 noon on 30 January". Add words for "too late".

**4. Plan 1, D7: a false promise just after midnight. PROVEN (plan text).**
- D7 has no "challenge has ended" condition. A workout dated 29 January but finished at 00:20 on 30 January can say "Do 1 more and get 7 free days".
- Repair: after the end, never F1.

**5. Plan 1, D8, M1: the wrong end date is explained. PROVEN.**
- Give adds the days to the plan that ends last (`S/0025_workout_offer.sql`:172-183). The card shows the current plan's end (`M/shop/membership.ts`:285-297).
- With a booked renewal, M1 stands under a date that did not change. A pass member with a plan sees no end date at all (:276-284).
- Repair: show M1 only when `mine.endsOn` equals the end date on the card.

**6. Plan 1, D2: double count. Formula PROVEN, order SUSPECTED.**
- New phone: the answer says 9, so gap is 9. The backup then restores those 9. The next workout, without internet, shows 9 + 10 = 19 of 12.
- Repair: a restore or import resets the gap, or use max(phone count, gym's number + workouts saved since).

**7. Plan 1, D5: three sending holes. PROVEN.**
- (a) `at` is phone time. If the clock was ahead and is corrected, "wait for the rest" can last days. Repair: a future time counts as old.
- (b) "Internet is back: sent within 20 seconds" contradicts "after a failed send the 1 minute stays" (`M/shop/leaderboardPush.ts`:55). Repair: that moment skips the minute.
- (c) The name switch cannot go "at once" during the 16-second wait, because `inFlight` makes it 'busy' (:111-113). Repair: wait outside `inFlight`.

**8. Plan 1, D3: "what is missing" is wrong for three groups. PROVEN.**
- GYM_NOT_ONLINE counts as nothing missing, so C5 promises days that Give cannot add (0025:195-198).
- A pass member whose plan ended during the challenge gets C5, but the server says `no_plan`.
- SHARED_NUMBER and NAME_MISMATCH get C7 "does not have your number", while the card above says the opposite.
- Repair: desk, renew, and separate words for the last two.

**9. Plan 1, D4, C10 on S0/S1: wrong after Give and Skip. PROVEN.**
- For 14 days it says "Your gym adds them", also after a Skip.
- If the app closes before the winning answer returns, `hit` was never kept, so there is no record and no card.
- C5 and F3 also state as fact what the owner still decides.
- Repair: "Your gym decides after 29 January. You get a message when the days are added." Also keep the record when the phone is at the goal and all is sent.

**10. Plan 2, D3/D5.3: a tap or desk visit can do nothing. PROVEN.**
- `syncOfferDates` returns the sync already running (`offerActions.ts`:182), which may have read the old permission or visit number.
- Repair: wait for it and start again, as `sendOfferDatesAgain` does.

**11. Plan 1, D2/D3: under 18. PROVEN (plan text).**
- Nothing is sent, but C2 still says "get 7 free days". `readBoard` also writes back the record that the spec deletes.
- Repair: no card while the hold is on.

**12. Plan 1, S0: "new phone keeps its number" is false. PROVEN.**
- The start send deletes the old days first (`S/0037_leaderboard.sql`:318). Task 7.5 would fail on S0.
- Repair: promise it from S1 only.

**13. D10 of plan 1: Admin cannot build it from these words. PROVEN.**
- Row 2: the panel offers only Move (to 30 January, 0237:154) or Cancel, never 6 February. Move is picked first, so winners on 0.87.0 and 0.89.0 lose sight of the 7 days.
- Row 4: `pending` (paused gym) has no state, and a pass line in `confirm` fits both 'waiting' and 'none'.
- Row 7: "replaces the days" does not mention `kept_workouts`. Built literally, a new phone wipes a long challenge.
- Row 6: a new `daysFrom` starts no send, so the count stays low until the next one. Repair: set `owed`.

**14. Plan 1 against gym-feed task 3.2. PROVEN.**
- That task says `boardIsLive` goes, the name is always off, and `leaderboardPush.ts` does not change. Plan 1 changes that file and tests the switch and the Settings row "as before".
- Repair: decide which plan wins.

**15. Plan 1, task 1.3: changing gym, or being removed by it, does not delete the records. PROVEN.**
- Both skip `leaveGym` (`M/shop/gymActions.ts`:120-134, 241-249).
- Repair: delete in `forgetBoardChoice()`, which all three paths call.

## Must stay
- Only the server says "reached" or "added". One gift line after a workout. 31 days unless the server names an earlier day.
- The `owed` record and the 16 seconds. The ended card beside the next challenge.
- The gym's count as the only offer count; no date leaves before a tap. Offer rows 5 to 7 live together. Both "walked" tables.

## Verdict
- **challenge-seen-in-app: repair first.** Finds 1, 3, 4, 5, 6, 7 and 8 before any build; settle 13 with Admin before 0236 goes live.
- **offer-counts-right-app: repair first.** Only 2 and 10; then build it.

## Answers
Repaired on 31 Dec 2026, in the plan only; nothing is built. Find 2 and find 10 are answered in offer-counts-right-app.
- **1.** Accepted. One rule `prizeFor` for each sentence: "your gym membership" only when nothing is missing and the membership runs past the end; all others read "The prize is 7 free days on a gym membership." (design D1, C2b, C5 to C9, F1, F3). Wider than the find: also a membership that ends before the winners are fixed, and a personal training plan ("Give" leaves it out, 0025 `_offer_plan`).
- **3.** Accepted. Noon in India time everywhere (D12 `challengeTime`). From the last day on C4 and F4 name it. New C10 for "too late", with "Message your gym" or the front desk (D3). The version goes out after 0236 is live (Order of going live).
- **4.** Accepted. After the end only C15 or F2: no "Do 1 more" (D3, D7.1; two scenarios).
- **5.** Accepted. M1 only when `mine.endsOn` is the end date on the card; never with a pass, a booked renewal or a mark by hand (D8).
- **6.** Accepted, with one addition: max(phone count, the gym's number + new - gone). Without "gone" a workout that is deleted without internet would stay in the count, against R-133. "New" is measured from the newest good send, not from the answer (D2, four examples; scenario "a backup brings the workouts back").
- **7.** Accepted, a, b and c. D5.2 (a future time is old; the wait stands before `inFlight`), D5.3 (the name switch), D5.6 (new trigger 'online').
- **8.** Accepted. D3, table "What is missing", and C7 with its own sentence for each of the four answers; a pass member whose membership ended during the challenge = renew.
- **9.** Accepted. C5, C9 and F3 say "Your gym decides"; C9 is true before and after Give and Skip. The record stands also with `inTime` (D4). Also new: a good send with a missing answer no longer says "Open MettleUp when you have internet" (D7.2).
- **11.** Accepted. No card, line, read or record while the hold is on. The hold is on in the first moment of each start, so the record is deleted only where the answer is "under 18" (D3, task 1.3).
- **12.** Accepted. Promised from S1 on (second table of the walk); task 7.5 tests a new phone only against S1 and S2.
- **13.** Accepted. D10 is new: an example with dates for each row, 6 February in row 2, seven rules in a fixed order for `mine` (a paused gym = waiting; a pass = none on each day), `owed` for a new `daysFrom` (D5.7), the kept numbers in row 7.
- **14.** Accepted. This change decides about `leaderboardPush.ts` and the name switch; task 3.2 of gym-feed says what is left for the feed.
- **15.** Accepted. `forgetChallenge()` stands in `forgetBoardChoice()`, and a late answer asks `stillMine` before it writes (D13, task 1.3).
- **Walk again.** Three more sentences were not true for everybody: C6 "so that your gym can add them" (an unverified pass member), "Do 0 more workouts" while the answer was on its way (now C5 without its first sentence), and What's new "what you get".
