# A public stats page for the owner (change id: owner-stats-page, tracker F689, card R-1435)

Read in the code of 1 Jan 2027 (main 8c6d6ad02) and in the live database (reading only, his own rows). Nothing live was changed.

## Owner summary

**What you asked** (1 Jan 2027): "just for me and my profile, I wonder if there's a way to put my stats on the metal-up.fit website / my username there, and then replace it on the website. I don't want it done for other users yet".

**My view**
1. Good idea. Your portfolio then points to your own product, and the page sells the app.
2. The numbers come from your MettleUp account by themselves. A page that we update by hand gets old in one week.
3. No setting, no sign-up and no page for other members. That is a later, bigger decision (consent, privacy, a way to switch it off).

**The numbers today, from MettleUp:** 2,691,645 kg, 535 workouts, 665 hours, 58 weeks in a row as the best streak. The kilos are exactly the number on your portfolio.

**What the page shows:** your name, the total kilos, workouts, hours, best streak of weeks, workouts each year, six best lifts, the five previous workouts (kind and date, for example "Push, 31 Dec 2026"), and the button "Get the app, free".

**What the page never shows:** email, phone, gym, body weight, photos, notes, the clock time of a workout, and the names that you typed for a workout.

**The address:** mettleup.fit/@aucksy. The short form mettleup.fit/aucksy goes there by itself. Every other name after the @ says "not found".

| Who sees what | |
|---|---|
| Any visitor with the address | your page, and the way to the app |
| A visitor who tries another name | "We can't find this page", and the way to the app. The answer is the same for a real member and for a made-up name |
| A member, a gym owner, staff, a trainer | nothing new in the app and in the panel |

| Other side | |
|---|---|
| You save a workout in the app | the page has it after at most 7 hours (when the phone is online). Nobody is told; nobody waits |
| You delete your account, or we take the page's row away | the page says "not here" after at most 1 hour |
| Your portfolio wants the same number | it can read mettleup.fit/@aucksy.json, so the two pages never disagree |

**The app shows a higher number.** For "All time", the app adds your body weight for pull-ups and dips. The page leaves it out, because a public number must not give away your body weight. Your portfolio number is counted in the same way as the page.

**Cost:** Rs 0. **It needs two live steps, each with your yes:** one small database step, and one website update.

**Known limit:** the page follows the sign-in that your phone uses now (your phone number). If you change to another sign-in, the page stands still, or says "not here", until we point it to the new one. Our outage watch then tells us. This happened one time: your older Google sign-in stopped on 24 November.

## Mentor view
- **Right problem: yes.** The portfolio sends visitors to a rival's site. A page on mettleup.fit keeps them with us.
- **Do most users need it?** No, and we do not build it for them. Public profiles for members need consent, a switch, reports and a rule for people under 18. Not now.
- **Simpler way:** a fixed page with typed numbers. Cheaper by one database step, but it is wrong after the next workout, and the two pages then disagree.
- **Recent workouts by date:** they show on which days you train. I keep only the day and the kind, never the clock time or the gym.
- **Recommendation:** build it, small, for one account.

## Agreed behaviour (lock)
| What | Where |
|---|---|
| Only for him, no other users | his words, 1 Jan 2027 |
| The numbers come from MettleUp, not from Hevy | his words, 1 Jan 2027: "you are reading from MettleUp data - that is latest" |
| A public number of kilos never counts body weight | R-858, `barSetKg` |
| No email, phone, gym, body weight, photos, notes, location or exact workout times | the task, 1 Jan 2027 |
| Stays out of the app and the panel | the task, 1 Jan 2027 |
| No live deploy and no live database change without his yes that names it | the task, 1 Jan 2027 |

## Out of scope
Pages for members, a user name in the app, a setting, a share button, the portfolio's own code (the portfolio chat changes its links).

**Removed or hidden for users:** nothing.

## Gate
Lane: Full
Chat: 860e4894-ac85-4624-b399-b758ecdd01bb, fd15d206-686a-4741-a9ed-0412c3ef3bac (build)
Source: new work
Critic review: review.md, 1 Jan 2027 (goldfish-critic: 1 blocker, 9 major, 5 minor; all repaired in the plan)
Owner yes: "I am happy with the look of my stats page, build it" (01 Jan 2027 14:10 IST, chat 860e4894-ac85-4624-b399-b758ecdd01bb, typed; before it his tap "Yes, the look is good, build it", after 3 real pictures). It covers the look and the build. NOT the database step 0241 and NOT the website deploy: each needs its own yes.
Live words: "It's fine, just put it live, bro." (1 Jan 2027, about 14:55 IST, chat fd15d206, typed) = this page goes live. To the question "Do you say yes to database step 0241 on the live MettleUp database, for your stats page only?": "yes" (1 Jan 2027, about 15:03 IST, chat fd15d206, typed).
Design board: https://claude.ai/artifact/UkgjUiizNCRc8VfCUoRc2G (slug e0c0363d-9c5d-43c1-bae2-284d8f7da275; 7 real pictures, run 53113778208)
Pictures only: "Yes, make it and show me" (1 Jan 2027, chat 860e4894-ac85-4624-b399-b758ecdd01bb)
Preview: no: no change in the Android or iPhone app
