# Second review: goldfish-critic, 24 Dec 2026, 21:16 IST. Verdict: NOT READY (3 MUST, 8 SHOULD, 7 SMALL)
Read only, nothing run. Short paths: panel/ = apps/dashboard/src/crm, app/ = apps/mobile/src, sql/ = supabase/migrations.

LIVE TODAY (proven by code, not urgent): gyms whose offer says "Only desk check-ins count". A member scans the QR first; the desk sees "Already in" (panel/ui/screens/Attendance.tsx:575, panel/data/local.ts:898). That day can never count for the free days. Unknown if a live offer uses this setting.

First critic's repairs, right in the code: 1, 2, 3, 7, 8, 11, 12, 18, 20, and the 8 Modal parts of 15. Not yet right: 9 (find 7), 10 (find 8), 13 (find 14), 15 (find 5), the plan's own repair "a" / D4 (finds 1 and 4).

## MUST
1. A desk check-in made with no internet is lost when a location visit exists (proven). design.md:172 "the outbox replays the same function" is not true: panel/data/outbox.ts:609 sends nothing when the server has any visit for that member and day, and :437 hides the desk's one on screen. The day stays "Location", the offer day is lost. outbox.ts is not in the plan, so the test in 2.6 cannot pass. Repair: add outbox.ts to 2.6. In replayRecords and overlay, when the server's visit has `how` 'near', send or show that record with the desk's source and no `how`. Test both orders: location first, desk first.
2. "Scan the QR too" is wrong for some members and costs them the day (proven). In a desk-only offer the QR does not count (sql/0025_workout_offer.sql:619). The scan also removes `how`, so the desk shows "Already in" and cannot repair the day. readConsent() stays after the offer is earned, given or ended; it goes only on a refusal, a leave or an erase (app/shop/offerActions.ts:85, 228, 252), so such members read the line for ever. Repair (D8, the sheet, 3.7): show the line only when readKeptOffer and mayShareDates are true and the window is open. When countAppCheckins is false: "For your workout offer, check in at the desk too." The same care for the offer card's "Counts on days you check in at the gym." (app/shop/offerWords.ts:63).
3. Location visits can still earn free days, through challenges (proven). The spec says such a visit "earns nothing that costs money"; question 1 argues that free days are the gym's money. Challenge prizes are free days too (sql/0091_challenge_checkins.sql:157; panel/ui/screens/Challenges.tsx:780). "The owner confirms" does not protect him: the Give list shows name, phone and a total (Challenges.tsx:549-550). Repair: say it in question 1 and let him choose. If they count, show "5 of 12 by location" beside Give, and correct the spec.

## SHOULD
4. Two branches near each other (proven). A member of A trains at B, 200 m away, and gets a visit at A. B's desk gets "already in" from branch_check_in_visitor (sql/0031_branches.sql:493-499), so B never shows the visit and D4 does not take over. A QR scan at B leaves the visit at A. D13's reason for leaving VisitorsCard alone is wrong. Repair: in both functions a 'near' visit is taken over with the new source, atGymId, atGymName and the new time.
5. The open-sheet count goes wrong (proven). DoneSheet already calls noteSheetClosed (app/tracker/components/DoneSheet.tsx:56, 63); with the new hook it counts down twice. Repair: the hook replaces DoneSheet's own calls, the count never goes under 0, a test row covers it.
6. Members who are not verified are asked and counted (proven). spec.md:21 says no. D2's list for member_checkin_spots lacks the live rule "no proof and no remembered person = nobody" (sql/0121_number_is_not_identity.sql:193-197). Repair: that rule in member_checkin_spots and member_check_in_near, and a row in 1.8.
7. A rough location nags people at home. Home 2 km away with a 2 km error gives "cannot tell", so the line shows every training day; spec line 108 says only the Gym tab speaks. Repair: with a rough permission no look and no line, only the row.
8. The work order is a circle. Nothing starts before his yes, but his yes needs the pictures of 3.13 and the walk of 3.14, which need built parts. Repair: stage 0: his 4 answers, then a lab build of 2.2-2.4, 3.1-3.8 and 3.11, then the pictures and the walk, then his yes, then section 1.
9. A wrong gym spot goes unnoticed. The card never names the gym; an owner with two branches can save the wrong one, and every look is then "far" with no word. Repair: name the gym, ask "Is this <gym>?" with the map link before saving, show "Visits by location in 7 days: n".
10. The database file cannot be run twice (proven by the plan's text): after the first run member_check_in only calls the new function, so the D2 stop fires on a second run. "The stop fires on a copy" has no way to run. Repair: the stop passes when _member_check_in holds both texts; the check stands in a small function that takes the text, so the test can call it.
11. Google's data form (suspected; the rules were not opened). "At this gym at 6:42", worked out from location, leaves the phone. Repair: before 4.6 decide whether to declare location as collected and optional, and look in Play Console for a form about precise location.

## SMALL
12. "The day is done" does not say which day (a look at 11:50 pm answered at 0:20 blocks the new day): use the day of the look.
13. A paused gym answers SUSPENDED, which D9 lacks, so the app resends for 24 hours: drop the visit, and give no spots for a paused gym.
14. One waiting slot: a new look overwrites yesterday's unsent visit. Keep one for each day.
15. After joining, the spot is read only at the next app start, after an hour, or when the Gym tab opens (joinGym, app/shop/gymActions.ts:142-166): read it after a join and after verifying.
16. Another person signs in on a phone with no workouts: the old gym link stays (app/cloud/account.ts:150-184), so the visits go to the first person. No look when the account is not the one that joined.
17. A visit stays when the workout is discarded: say so in the help article.
18. A position up to 2 minutes old can count somebody who only drove past: use 30 seconds.

A medium builder cannot do 1.1, 1.3, 2.6, 3.5, 3.7, 3.13, 3.14 alone, because of these finds. Questions: 1 hides find 3; 2 misses two costs (a member next door who trains at home never shows under "Losing the habit"; the saved spot may be 50 m off, so the real limit is up to about 300 m); 3 clear; 4 gives no size or time.
Not checked: the live database text, branches 0196 to 0200, the expo-location code, Apple's and Google's rules, Hinglish and Hindi, the iPhone project, HQ, the panel's saved offline copy, the assistant's and trainers' view of visits, whether the Gym tab shows a visit count (proposal.md:58).

## What was done (24 Dec 2026, papers only; each find was read in the code first, origin/main ef4910616)
Every find was right in the code. Three are repaired in a smaller way than the critic wrote (4, 10, 16); the reason is in the table.

| Find | Right? | Done how | File |
|---|---|---|---|
| Live fault (desk-only offer, QR first) | Yes: Attendance.tsx:575, local.ts:898, 0025:619 | One line in "Out of scope"; own tracker row. Not made worse: such a member reads "check in at the desk", never "scan the QR"; a scan closes the day for the desk exactly as today | proposal.md; design.md D4, D8 |
| 1 desk with no internet | Yes: outbox.ts:437 and 609 | outbox.ts is in the plan: send and show the server's visit with the desk's source and no `how`; tests in both orders. The wrong sentence is out | design.md D4; tasks.md 2.6; spec "the desk has no internet" |
| 2 "scan the QR too" | Yes: `readConsent` stays after the offer is earned, given or ended | One function `freeDaysLine`: `mayShareDates` and an open window; other words when only the desk counts; the offer card's sentence is clear for both kinds | design.md D8; tasks.md 3.2, 3.7 |
| 3 free days through challenges | Yes: the prize of a challenge is free days | One rule: attendance only. One line each in `member_offer_days` and `_challenge_checkin_days`; the sheet no longer promises challenges. Question 1 is new, with the size of both answers | proposal.md; design.md D2; tasks.md 1.6; spec "counts for attendance only" |
| 4 two branches | Yes: 0031:493-499 | **Left out of part 1:** a gym with more than one branch has no spot. The server refuses it, the card says it. So no change in the two branch functions | design.md D14; tasks.md 1.2, 1.3; spec "a gym with more than one branch" |
| 5 count of open sheets | Yes: DoneSheet.tsx:56 and 63 | The hook replaces the own calls of Sheet and DoneSheet; never under 0; two test rows | design.md D7; tasks.md 3.5 |
| 6 not verified | Yes: 0121:193-197 | The rule is in one helper, `_near_person`, for both member functions | design.md D2; tasks.md 1.3, 1.4 |
| 7 rough location | Yes | No look and no line, only the row. The "could not find" line now asks "At the gym?" | design.md D6, D8; spec "only a rough location" |
| 8 work order | Yes | Section 0: his 4 answers, picture branch, pictures, walk, then his yes, then the real build | tasks.md section 0; proposal.md Gate |
| 9 wrong spot | Yes | The card names the gym, asks "Is this {gym}?" with the map link, and shows the visits of 7 days | design.md D12; tasks.md 2.2, 2.4 |
| 10 file cannot run twice | Yes | **Smaller:** the text of `member_check_in` is not copied at all. Three live functions get one line each through `_text_swap`, which changes nothing the second time and stops when the line is not there exactly once. So the old text can never come back, and a test can call it | design.md D2; tasks.md 1.1, 1.5, 1.6 |
| 11 Google's form | Yes, and more serious: from 27 January 2027 the form is required for every app with exact location, and Google may refuse a look that comes by itself (Google's pages 17033915, 18100766, 16909972) | At the top of the plan; the form is read before the build; the text for it is written; the one-tap way when Google refuses. Store answers: both written, pick "collected, optional" | proposal.md top; design.md "Google's new rule", "Store forms"; tasks.md 0.1, 4.6 |
| 12 which day | Yes | Always the day of the look | design.md D9; spec "midnight" |
| 13 paused gym | Yes: SUSPENDED | No spots for a paused gym; the answer drops the visit | design.md D2, D9 |
| 14 one waiting place | Yes | One place for each day, at most two | design.md D9 |
| 15 spot read late | Yes: `joinGym` | The spots are read at each workout start, so joining and verifying need no change | design.md D6; tasks.md 3.4 |
| 16 another person on the phone | Yes: account.ts:150-184 | A note `near_owner`: the account that this gym link belongs to. Another account = no look, no row, no visit. No change at the sign-in | design.md D6; spec "another person signs in on this phone" |
| 17 discarded workout | Yes | One sentence in both help articles | design.md "Words"; tasks.md 2.9, 3.13 |
| 18 position 2 minutes old | Yes | 30 seconds | design.md D6 |

**Changed from the first repair (review.md):** the copy of `member_check_in` (find 1), the line "scan the QR too" (find b) and "count in challenges" (find 2) are replaced by the rows above.

**Not looked at:** the live database text (task 4.1 does it), Google's form itself (task 0.1), the iPhone project, trainers' view of visits.
