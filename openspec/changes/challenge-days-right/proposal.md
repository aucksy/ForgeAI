# Free days of a challenge are given right (change id: challenge-days-right, row F673, part 1 of 2)

Read in the code of main 361041447, 31 Dec 2026. No live database was read by this chat. Part 2 (the workout offer) is its own change after this one.

## Mentor view
- **Right problem: yes.** A real gym promised 7 free days for 12 workouts. A challenge is the only thing in MettleUp that fits those words. No gym has given challenge days yet, so we repair it before the first winners come.
- **Simpler way:** the owner gives all days by hand. Not good: he must know who won, and today nobody tells him.
- **What not to build now: "20 minutes and 6 sets, one a day" (point 8).** The app sends only two numbers for each day: how many workouts and how many kg. The server can not see minutes or sets. It needs a new app version, and members with an older app would count 0. That breaks more than it repairs. Better now: the owner sees "12 workouts on 4 days" beside each winner, so a strange number shows. An owner who wants proof picks a "Visits" challenge.
- **"Any number" (his words of 31 Dec 12:13): yes, with three edges.** (1) Free days 0 to 365: a typing slip of 70 for 7 costs the gym two months for each winner, so more than 30 asks one clear question first. (2) A goal that nobody can reach is refused: the app counts at most 3 workouts a day. (3) "Any number of months" needs the next app version to be told right, so it is its own step 2.
- **A start day in the past: yes, 21 days, not 14.** 30 December plus 14 days is 13 January. The latest live day is 20 January, and that is 21 days.
- **My recommendation:** build points 1 to 7 now, step 2 with the next app version, leave point 8 out.

## Owner summary
**Your words (31 Dec 2026):** "I want to ensure that this whole system about challenges and about location-based attendance with QR as backup, and then automatic tracking of these attendance, and then automatic days added in the system, they all should be working accurately with no issues at all."

**After this change:**
1. **Late workouts count.** The winners are fixed at 12 noon on the day after the challenge ends. A workout that was saved without internet still counts when the phone sends it before noon.
2. **A new phone keeps the count.** Today a new phone can bring "9 of 12" back to 0. New rule: a new phone never lowers what was counted before. On the same phone nothing changes: a workout that a member deletes leaves the challenge and the ranking at once.
3. **One person, one prize.** A member with two phones stands on the list one time. Today that person could get 14 days.
4. **Pass members (Fitpass, Cult) are never promised free days**, unless they also have a membership of the gym. They still take part and stand in the ranking. This changes the line "Everyone who reaches the goal wins": now it says "Every member with a gym membership".
5. **You are told.** At 12 noon on the day after the end you get one alert: "3 winners of "Workout habit" wait for their free days. Open Challenges, check each one and tap Give." Today shows "3 challenge winners to check" until it is done.
6. **"Give" comes back.** A winner whose membership had ended, or whose number was not verified, gets a "Give" button again as soon as the days can be added.
7. **A question against double days.** When the panel sees that you gave that member days by hand since the challenge was made, it asks first: "Was this the reward?"
8. **A clear question** when a workout offer and a challenge with free days would run at the same time, because the same workouts would be paid twice.

9. **You type the numbers you want.** Free days from 0 to 365. Workouts from 1 to 3 for each day of the challenge (31 days: 93). Length from 7 to 31 days, as today. More than 30 free days: the panel asks one time, with the number in words.
10. **A challenge can start up to 21 days back.** The panel says: "Workouts since 30 December count."
11. **"Replace this challenge" is one step.** The running challenge ends and the new one starts at the same moment. Before that you see how many members take part, how many already reached the old goal, and that they do not get the old free days. When a later challenge is in the way (22 January to 4 February), you pick: move it (it then starts 7 free days after the new one ends, because the app shows a finished challenge for 7 days, and only while no other one runs), or cancel it.

**Your words for this part (31 Dec 2026, 12:13):** "What I want is that once we update the admin panel and the app to allow any number of free days with any number of workouts, any number of months, then we will consider the workouts of these guys who were enrolled for this challenge that was sent in the WhatsApp group."

**Step 2, its own plan, with the next app version:** challenges up to 12 months, and the same high numbers for the workout offer.
**The date limit:** to count from 30 December, this must be live by 20 January at the latest. (The running challenge ends on 21 January. After that it could not be replaced any more, and its days would be used.) The goal is 5 January.

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | One alert, one line on Today, the winners first on Challenges, free numbers in the form | Give, skip, or say "it was the reward"; start in the past; replace a running challenge |
| Front desk, trainer | The list of winners, as before | Read it |
| Member with a membership | The same card as before; the count does not fall when the member joins on a new phone | Nothing new |
| Pass member | "You hit the goal. Show this screen at the desk." and no words about free days | Takes part |

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A challenge with free days ends and somebody won | Owner | Alert, pop-up, line on Today | 12 noon the next day, up to 10 minutes later |
| The owner taps "Give" | The member | Message in the app, as before | About a minute |
| A winner renews or verifies later | Owner | The line on Today comes back | Up to a minute after Today reads again |
| The owner replaces the running challenge | Every member with the app | The usual message "New challenge at your gym", with the new days; the card in the app changes | Message about a minute, card up to 10 minutes |

**Goes away for users:** when you replace a challenge, members who had reached the old goal do not get the old free days; they get a message about it.
**NOT in this plan:** "20 minutes and 6 sets" (point 8, see Mentor view); the words "Show this screen at the desk" in the app (next app version, with Mobile); two places on the leaderboard for a person with two phones (ranking only, no days).
**Known limits:** when a later challenge is moved, members get no message of its own; the app shows the new days. For more than 60 free days, the apps of today say "You hit the goal. Show this screen at the desk." without the number, because they can show 60 at most; the next app version shows it. A pass member who never verified the number still reads the free days, because the server does not know who that is; the message says that the prize is for a gym membership, and nothing is given by itself. A new Android phone that Google sets up from a backup does not have the workouts made after that backup (often the last day), and the server cannot see that the phone is new. These workouts leave the count until the phone has them again.
**Cost.** Rs 0. Two database files (0236 the repair, 0237 the free numbers) and one panel deploy, on your Yes. No app release: it also helps members with 0.87.0.
**Questions for you:** none. Question 104 is answered.

## Finds of the audit, checked against the code
| Find | Right? | What the code says |
| --- | --- | --- |
| Q2 pass members | Right | member_board gives every member the prize days; _challenge_rewards sends "You won 7 free days. Ask at the front desk" to a person without a plan |
| B4 "Show this screen at the desk" | Right | boardWords.ts; app words, next version |
| B5 nobody tells the owner | Right | TodayNeeds.tsx counts offer rewards only; no alert kind; no job |
| B6 empty or typed workouts | Right | 1 set is enough, 3 a day; see Mentor view |
| B7 one person, two lines | Right | _challenge_hitters groups by app entry for workouts |
| B8 a new phone lowers the count | Right | member_board_push deletes the last 31 days and writes what this phone has. It also happens when a verified number joins two entries |
| B8 "two phones overwrite each other" | Right in one case | A new join gives the entry a new key and the old phone stops (0151). But an Android phone that is set up from a backup has the SAME key, and then both write to one entry. Known limit of D3 |
| B8 winners fixed at the first look | Right | _challenge_results runs on the first read after the last day |
| b and e: no second "Give" | Right | owner_confirm_challenge_reward moves only a line that waits |
| Start day in the past refused | Right | owner_save_challenge "s < today" |
| Do 0.87.0 and 0.89.0 show big numbers? | Yes, with one edge | leaderboard.ts challengeFrom: no upper limit for the goal, any dates. The free days are cut at 60 (Math.min(60, ...)), and they show only after the goal is reached. So 0237 sends 0 for more than 60, and the true number in a new key |
| **New find** | - | The app sends 31 days (from today - 30); the server deletes from today - 31. On the day after a 31-day challenge, each look at the app wipes its first day. With point 1 of this plan that would cost a member a workout |

## Root cause
What: free days of a challenge were built in four steps (0037, 0047, 0048, 0223). Each step was tested for itself with one phone, one person and a running plan. Nobody walked the last day and the day after it with real people: a late phone, a new phone, two phones, a pass, an ended plan, and an owner who does not open the page. Stage that should have caught it: the plan (user states, other side). Why it missed: the state list of a plan names the states of a screen, not the states of a promise over 30 days. Type: PROMISE-NOT-WALKED-TO-ITS-END. Repair of the stage: a plan with a reward gets a row for each person at the moment of the reward (new phone, two phones, ended plan, not verified, pass, left) and says who tells the giver. Proof: the same table on the plan of 0048 shows 6 empty rows at once. A row goes into the gap register.

## Agreed-behaviour lock
| Decision | Where | Kept as |
| --- | --- | --- |
| The owner says Give or Skip for each winner; only the owner | R-287, 0048 | Kept |
| Everyone who reaches the goal wins | R-133, 0037 | **Changed for pass members only** (repair order, 31 Dec 2026): his Yes for the live step names it |
| A deleted workout leaves the leaderboard too | R-133 | Kept. Only the numbers of an OLD phone stay, until the new phone has the same workouts (D3) |
| First name and initial only when switched on | R-133, 0037 | Kept |
| A visit counts one time a day, any way of check-in | 27 Dec 2026, 0223 | Kept: visits are not touched |
| One challenge at a time | R-561 | Kept |
| A mark "given by hand" changes no plan | R-1369, 0222 | Kept, and it now works for a line that waits |
| Prize messages have their own limit | R-1251, 0198 | Kept |
| Any number of free days, workouts, months; the workouts of the enrolled people count | Aakash, 31 Dec 2026 12:13 (question 104) | Days and workouts here; months in step 2 |
| A challenge that has started can not be changed | 0037 | Kept: it can be cancelled, and now replaced |
| No tighter rule for the challenge of the promise | MAIN, 31 Dec 2026 | Kept: point 8 is not built |

## Capabilities
### New Capabilities
- `challenge-free-days`: who wins free days in a challenge, when the winners are fixed, who is told, and how the days are given one time.

## Impact
supabase/migrations/0236_challenge_days_right.sql, 0237_challenge_free_numbers.sql; supabase/tests/0236_challenge_days_right.sql, 0237_challenge_free_numbers.sql, 0037, 0047, 0048, 0075, 0091, 0222, 0223; apps/dashboard/src/crm/logic/challenges.ts, workoutOffer.ts, gymAlerts.ts, bellGroups.ts, alertHandled.ts, whatsNew.ts; ui/screens/Challenges.tsx, ui/TodayNeeds.tsx, shop/OffersSection.tsx, lang/hinglish.ts; logic/planRequests.ts, readyChallenges.ts; deploy/panel/helpArticles.js; docs/legal (privacy, both languages, data-flows.json); docs/system-map.

## Gate
- Lane: Full
- Chat: e2744821-a99c-4af6-b39c-9b21261fe330
- Source: my find
- Owner yes: "I want to ensure that this whole system about challenges and about location-based attendance with QR as backup, and then automatic tracking of these attendance, and then automatic days added in the system, they all should be working accurately with no issues at all." (31 Dec 2026, chat of MAIN, quoted in REPAIR-ORDER.md 11:58)
- Owner yes (point 1): "What I want is that once we update the admin panel and the app to allow any number of free days with any number of workouts, any number of months, then we will consider the workouts of these guys who were enrolled for this challenge that was sent in the WhatsApp group." (31 Dec 2026 12:13, chat Needs you, passed on by MAIN 12:14)
- Preview: no: it changes the server and the gym panel, not the Android app
- Critic review: done, 31 Dec 2026: 3 looks of 2 fresh readers, 47 points, all answered in review.md
- No new design: the winners row, the reward line on Today and the question box exist already; they are used again in one more place
- Needs his own Yes by name later: file 0236, file 0237 and the panel deploy
