# The gym challenge says how far you are and what you get (change id: challenge-seen-in-app, row F675)

Read in the code of branch lab/gym-feed-2, of the tags v0.87.0 and v0.89.0, and of Admin's files 0236 and 0237 (branch of wt-f673), 31 Dec 2026. No phone, no live server and no database was opened.
Built on lab/gym-feed-2 (the card has its own file there). It can land without the feed (design D9). Partner: Admin's change challenge-days-right (F673). The sister change offer-counts-right-app (the workout offer) is its own plan.

## Owner summary
**Your words.** 31 Dec 2026: "any number of free days with any number of workouts, any number of months". For the promise of the gym: "they all should be working accurately with no issues at all."
You also asked: does the app show "2 workouts away from 7 extra days", and then that the days are added? Today: only the count, on the Ranking page. This plan adds both.

**My view.** (1) Right work, and the best free advert the app has: the member sees the gift come closer after each workout. (2) The app never says more than the server
knows: no "you get 7 days" for a person who may not get them, and no "you reached the goal" while the gym has not got the workouts. (3) Not now: a pop-up for each step.

**What a member sees**
1. **Gym, My gym, the card of the challenge:** "5 of 12 workouts", a bar, and "Do 7 more workouts and get 7 free days on your gym membership. The challenge ends on 29 Jan 2027."
   Who is not verified, is not on the gym's list, or has no membership that runs past the end reads: "Do 7 more workouts. The prize is 7 free days on a gym membership." That is true for everybody.
2. **Goal reached:** "You reached the goal. The prize is 7 free days on your gym membership. Your gym decides after 29 January 2027. You get a message when the days are added." No more "Show this screen at the desk": the desk can do nothing before the end.
3. **After the end** the card stays until the days are there, also when the gym's next challenge runs already. Then: "Your gym added your 7 free days to your membership." It never asks for more workouts after the end.
   A workout that waits for internet: the card names the time, "before 12 noon on 30 January". Too late: "Your gym did not get all your workouts before 12 noon on 30 January. Write to your gym about it."
4. **Something is missing** (number not verified, not on the gym's list, another name, a shared number, membership ended): the card says what, and what to do.
5. **After a workout:** "You did 6 of 12 workouts in the gym challenge. Do 6 more and get 7 free days on your gym membership." Also without internet.
6. **On the membership card,** for 14 days, when its end date is the one that changed: "The end date includes your 7 free days from the gym challenge."
7. **Fitpass or Cult member without a membership:** the same count and bar, and no word about free days.
8. **On "Your plan":** "You did 2 of 4 workouts. Do 2 more and MettleUp Plus is yours, free for life." Only while that offer is open for this person.
9. **Up to 12 months:** the app counts a challenge of any length, shows the year, and never cuts a number.

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A member saves a workout | That member | The line on the page after the workout, and the card | At once |
| The same | The gym | The list on Challenges | About 20 seconds with internet, else at the next opening with internet |
| The goal is reached | That member | The page after the workout | When the gym has the workout: a few seconds |
| The challenge ends with winners | The owner | Admin's alert (F673) | 12 noon the next day |
| A workout came too late | That member | The card, with "Message your gym" | At the next look |
| The owner taps Give | That member | The message of today, the card and the membership card | Message about 1 minute; cards at the next look |
| The owner replaces or cancels the challenge | Members | The message of today; the card changes | At the next look, at most 10 minutes in use |

**Goes away for users:** the words "Show this screen at the desk"; the challenge on top of the Ranking list (it stands under My gym, as you agreed for the feed).
**NOT in this plan:** the workout offer (its own plan); a pop-up when the goal is near; a line after a workout for a challenge by visits; anything on the watch.
**Known limits.** Members with 0.87.0 or 0.89.0 see the count and the end date, but the free days only after the goal. So the new version should be in the stores as early in January as you like, and at the latest some days before 29 January. It goes out after Admin's file 0236 is live, because its words name 12 noon.
Until Admin's step 2 is live, the card cannot know if the owner tapped Give or Skip: it says "Your gym decides about it after the challenge", which is true before and after. When the owner marks the days as given by hand, the member gets no message (as today).
A new phone keeps the count from 0236 on, not before.
**Cost:** Rs 0. No new paid thing. Admin's step 2 is one more database file, with your Yes by name. The app is right without it too.
**No question.** The table "Who sees what" is in design.md.

## Mentor view
- **Right problem:** yes. A gym promised 7 days to a WhatsApp group. In 0.89.0 a member at 5 of 12 reads no word about the prize, on a page that most people never open.
- **Do most need it?** Each gym with a challenge. It costs no tap and no setting.
- **Simpler way:** only change the sentence "Show this screen at the desk". Not enough: on 30 January at noon the gym's next challenge takes the place of the card, so the winner sees "0 of 5 workouts" and the 7 days are gone from the app.
- **What not to build:** a second count on the server for the page after the workout, a push for each step, confetti. One count, one card, one line.
- **Risk:** a false promise is worse than no word. So each sentence about free days has a condition that a test holds, and the default is the sentence without days.
- **My recommendation:** build it for the next version. Ask Admin for two small repairs in 0236 now (design D10, rows 1 and 2), because only the server can help the members with old versions.

## Serious finds of this plan (proven in the code, not seen on a phone)
1. **A finished workout can be lost for the challenge.** The server ignores a send that comes less than 15 seconds after another one, and still answers "ok" (0037 and 0236, `member_board_push`). The app sends when it comes to the front. So: unlock the phone, tap Finish within 15 seconds, and the workout is not counted.
   The app thinks it was sent and stays quiet for 10 minutes. If the member does not open the app again before the end, the workout is missing. All versions. Repair in the app: D5. For old versions: Admin, D10 row 1.
2. **The winner's card disappears at noon on the day after the end,** when a later challenge starts on that day. That is the plan of the promised challenge: the later one moves to 30 January. All versions. Repair in the app: D4. For old versions the later one must start on 6 February or later, or be cancelled (Admin, D10 row 2).
3. **More than 40 days in one send are refused** by the server of today and of 0236 (`INVALID`), and then nothing counts. So the app must never send more days because it thinks the challenge is long. The server names the first day (D6).

## Root cause
What: he asked on 31 Dec if the app shows how far a member is from the free days, and that they were added. It shows the count only, on the Ranking page. Stage that should have caught it: user states (plans of 0037, 0047, 0048 and R-133). Why it missed: the card was planned as a part of the ranking ("who is first"), not as a promise with a person who waits for it; so its states are "running, hit, ended" and nobody asked "what does the winner see until the days are there?".
Type: REWARD-STEP-NOT-SHOWN-WHERE-THE-MEMBER-LOOKS (in the gap register since 31 Dec), sister of PROMISE-NOT-WALKED-TO-ITS-END.
Repair of the stage: a plan with a reward walks the promise from day 1 to the day after it is given, for each kind of member, on the member's own screens (design, "The promise, walked"). Proof: the same walk with the app of today, for a member with a membership, has wrong or missing words in 7 of its 11 steps, also in the step "30 January, 12:00", which no audit had named. The first form of this walk missed three persons (not verified with a pass, a membership that ends before the winners are fixed, a booked renewal): the critic found them, so the walk now has a column for each, and a second table for each server. The row of the register gets this change id (task 8.6).

## Agreed-behaviour lock
| Decision | Where | Kept as |
| --- | --- | --- |
| The challenge is a card under "My gym", for every member, with the switch on or off | gym-feed N9, 31 Dec 2026 08:30 | Kept. This change builds it (gym-feed task 3.1 is done here) |
| Everyone who reaches the goal wins | R-133; changed for pass members by F673, 31 Dec 2026 | Kept: a pass member takes part and reads no free days |
| The owner says Give or Skip for each winner | R-287 | Kept: the app says "your gym decides", and never "added" before the server does |
| Any number of free days, workouts, months | Aakash, 31 Dec 2026 12:13 | The app has no upper limit of its own for free days, goal or length |
| "Show this screen at the desk" is wrong | B4, repair order 31 Dec 2026 | Changed as ordered |
| A deleted workout leaves the count | R-133 | Kept: the phone's own count goes down at once |
| Only day totals leave the phone: workouts and kg | R-133 | Kept. No new number goes out, only more days when the server asks for them |
| The ranking is about the past 30 days | R-133, gym-feed | Kept |
| Plus for life: 4 workouts, 200 places on each phone kind, first come | R-1405, F652 | Kept. One more place that says it |
| iPhone says nothing about Plus while Plus is not there | R-870 | Kept |
| No price and no hint to buy while buying is off | R-721 | Kept: the line on "Your plan" names no price and sells nothing |
| Under 18: nothing goes to the gym | 29 Nov 2026 | Kept: no card, no line and no record while the hold is on |
| Words: never "Last" or "Today" for workouts; "verify" with WhatsApp | MettleUp rules | Kept |

## Capabilities
### New Capabilities
- `challenge-for-members`: what a member sees of the gym's challenge and its free days, on the card, after a workout and on the membership card, and how the phone counts and sends.

### Changed by this change
- `gym-tab` (in gym-feed, not archived yet): "The monthly challenge lives under My gym" gets the words of this change.

## Impact
apps/mobile/src/shop (leaderboard, leaderboardPush, leaderboardSync, gymApi, boardWords, ChallengeCard, LeaderboardCard, MembershipCard, ShopScreen, gymActions; new: challengeWords, challengeCount, challengeKept, useGymChallenge, ChallengeFinishLine, challengeQaSample); src/app/session/finish.tsx; src/app/plus.tsx; src/plan (planWords, plusForLife); src/onboarding/eraseDevice.ts; src/lib (date, whatsNew); src/tracker/services/volumeService.ts (one field), src/tracker/phone/phoneSync.ts; the under-18 places (shop/termsReask, shop/termsTickRun, cloud/under18Ask);
apps/mobile/qa (1 flow, 1 picture flow). Admin: one file in supabase/migrations (D10), docs/legal (privacy, both languages, data-flows.json), deploy/panel/helpArticles.js. docs/system-map.

## Gate
- Lane: Full
- Chat: f53e6344-7efc-43bd-8093-a9f1de8f4dfd
- Source: his question of 31 Dec 2026, and my find
- Critic review: done, 31 Dec 2026: 1 fresh critic, 15 finds over this plan and offer-counts-right-app, all answered in review.md
- Preview: yes: it changes what a member sees in the Android app
- Design board: open: the real cloud pictures listed in design.md, from lab/f675-design
- Owner yes: open: asked with the pictures
- Needs his own Yes by name later: Admin's database file of step 2 (D10), the changed line of the privacy notice, the app release
