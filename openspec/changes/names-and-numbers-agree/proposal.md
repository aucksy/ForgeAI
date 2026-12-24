# R-1147: Weights, reports and names read the same on each screen

## Owner summary

**What you asked (23 Dec 2026):** your yes to "every fix for the audit list". This plan covers four finds of that list: C-59 (workout names), A-32 (rounding), D-38 (progress maths) and D-50 (who is new).

**My view, in 3 lines:**
- Build it, but smaller than the four titles sound. Part of the four finds is already repaired or shows on no screen.
- Two parts matter for the launch: the plate calculator writes a wrong plate, and the January report will compare a new member's full month with a few days in December.
- No new screen, no new card, no server change, no money. The numbers that are saved stay as they are.

**One example for each find**

| Find | Before | After |
|---|---|---|
| Rounding (A-32) | You want 62.5 kg on a 20 kg bar. The plate calculator says "20" and "1.3" for each side. A 1.3 kg plate does not exist. | It says "20" and "1.25". |
| Rounding (A-32) | You lift 11.25 kg. The workout shows 11.25 kg, the picture that you share shows "11.3 kg". | Both show 11.25 kg. |
| Progress maths (D-38) | A member starts on 25 December and trains 3 times that month, then 14 times in January. The January report says "You trained 14 times in January — 11 more than December". | It says "You trained 14 times in January." The comparison starts with the February report. |
| Progress maths (D-38) | A member who started 5 days ago shares the text for an AI app: "3 workouts in 4 weeks, about 0.8 a week". | "3 workouts in 5 days." |
| Progress maths (D-38) | After 8 weeks away: "Start lighter at 54 kg and build back", and in the same note "stop each set with about 1 rep left in the tank". Your Profile still asks for the old total. | Only "Start lighter". The goal on your Profile is the lighter total, and it says why. |
| Rounding (A-32), pounds | Your body weight goes from 177 lb to 178.6 lb. The Body page and the monthly report both say "+1.5". | Both say "+1.6", the difference of the two numbers that you read. |
| Workout names (C-59) | You rename "Push 1" to "Chest day". Google Fit keeps "Push 1". | Google Fit gets "Chest day". |
| Who is new (D-50) | Nothing wrong is left that this plan may touch. | A test now holds the rule: a phone with no older version gets no upgrade news. |

**Questions for you:** none here. The six questions on who counts as "new" (R-811) stay open and are not part of this plan.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member who uses kilos | Every set weight with its true decimals (11.25, not 11.3), also in the plate calculator and on the shared picture | As today |
| Member who uses pounds | The same words as today; the body weight change, on the Body page and in the report, equals the two weights that show | As today |
| New member (started after the 1st of the month before) | A monthly report without "Against December"; a true rate in the AI text | As today |
| Member back after 6 weeks or more | A lighter goal on the Profile with its reason; no "1 rep left" line | As today |
| Trainer, gym owner, staff, HQ | No change on their screens | As today |

### Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The member renames a workout that MettleUp logged (Android, Health Connect on) | Health Connect and the apps that read it | The new name | The phone sends the workout again | At once; with a refusal, at the next app start |
| The member renames a workout and shares with the trainer | The trainer | The new name | The next share of the phone, as today | At the next app start |

## Mentor view

**Right problem?** Partly. The audit counted 31 small findings under these four titles on 21 November. I read each one again in the newest code on 24 December:
- **Rounding: worth it.** 1.25 kg is a standard plate. It is needed for 22.5, 42.5, 62.5 and 82.5 kg, so everyone who opens the plate calculator for one of these weights reads a wrong plate. The repair is one rule in one place.
- **January report: worth it, and there is a date.** Every member who joined since 23 December reads a wrong "more than December" on 1 February 2027.
- **AI text, break rules, body weight in pounds, names: small and cheap.** Each is a few lines. Alone I would not open a change for them; together they cost one review and one test run.

**What I would not build**
- **A new "one name" system.** Every workout that a member finishes is now saved with its name, so all screens already read the same name. Only very old workouts have none. A test guards this.
- **A restart of the plan's week count after a break.** Easy weeks are off by default since 12 December. The contradiction itself goes away with one condition.
- **The Today widget's old target.** It is wrong only for a member who did not open the app for 6 weeks, and the workout screen is right.
- **Two decimals in the copies for the trainer and gym mates.** The server rounds to one decimal. That needs a live database change for a difference of 0.05 kg.

**Risk:** low. Only shown text changes. The largest risk is a longer number in a narrow place ("61.25 kg" for "61.3 kg"), so the pictures check the plate calculator, the target box and the share picture on a 360-wide phone.

**My recommendation:** build it as one Standard change.

## What changes

1. One rule for a set's weight in the member app: up to 2 decimals in kilos, 1 decimal in pounds. Estimates, body weight and averages keep 1 decimal.
2. The plate calculator shows each plate's true weight.
3. The weight box shows at most 2 decimals. The saved number stays exact.
4. The body weight change, in a report and on the Body page, is the difference of the two weights that show.
5. The monthly report compares only with a month that the member's log covers from its 1st day.
6. The AI text counts from the first workout for a member who started inside the 4 weeks.
7. After a break of 6 weeks or more, the target has no effort line, and the Profile goal is the sum of what the exercise cards plan.
8. A rename of a workout that was started in MettleUp on this phone goes to Health Connect. An older one, from the old ForgeAI app or an import, is not sent.
9. Tests hold two rules that are already true: a finished workout always has a name, and a phone with no older version gets no upgrade news.

## Words that change

| Where | Before | After |
|---|---|---|
| AI text, first line, started inside 4 weeks | "My gym workouts from the last 4 weeks (20 Dec to 24 Dec)." | "My gym workouts since I started to log them (20 Dec to 24 Dec)." |
| AI text, second line, under 14 days | "3 workouts in 4 weeks, about 0.8 a week." | "3 workouts in 5 days." |
| AI text, second line, 14 to 27 days | "6 workouts in 4 weeks, about 1.5 a week." | "6 workouts in 16 days, about 2.6 a week." |
| AI text, muscles, started inside 4 weeks | "Muscles with under 4 sets in these 4 weeks: Quads." | "Muscles with under 4 sets so far: Quads." |
| Page "Ask an AI", its first text | "This makes a short text of your last 4 weeks of workouts with a question at the end." | "This makes a short text of your workouts of the last 4 weeks, or since you started, with a question at the end." |
| Help article "Ask an AI app about your workouts" | "The page shows a short text of your last 4 weeks of workouts:" | "The page shows a short text of your workouts of the last 4 weeks, or since you started:" |
| Profile, under the Next line, every counted exercise is back after a break | (no reason) | "You had a long break, so this goal is lower to start with." |
| Profile, under the Next line, only some of them are | (no reason) | "Some exercises start lighter after a long break." |

A member with a longer log reads the same AI text as today.

## Agreed-behaviour lock

- "Kilos keep up to 2 decimals" in the set row, the target and the records (audits of 16 Oct 2026; tests exist). This plan takes the same rule to the places that missed it.
- An estimated 1-rep max has one decimal (16 Oct 2026). It stays.
- Statistics compares only when the log covers all of the period before (audit of 12 Oct 2026). The monthly report now uses that same rule.
- "Kg lifted" totals are whole numbers (PG-22). They stay.
- The Finish sheet does not ask for a routine workout's name; a rename is done on the workout's page and its routine is untouched (owner, 13 Oct 2026). It stays.
- MettleUp does not send workouts from before its first run on the phone to Health Connect without a yes, so nobody gets a workout twice (0.56.0). A rename follows this rule.
- Easy weeks are off by default (owner, 12 Dec 2026). It stays.
- A first install shows no new-feature dots (owner, 15 Nov 2026). It stays, and gets a test for the upgrade news too.
- One welcome for each gym on a phone (R-1144, 24 Dec 2026). It is not touched.

## Not in this change

| Left out | Why |
|---|---|
| D-50, the rules that wait for R-811 questions 1 to 6 (who gets the "first routine" card, who gets the gym's welcome, the bell of a new gym, news for a version, places that stay as they are, old gym messages) | They need the owner's answers. For information: the welcome is already repaired by R-1144, and the "Make your first routine" card is on no screen now. |
| D-50, an updated phone that loses its new-feature dots | Only phones that installed the app before 15 Nov 2026 can have it. No member has such a phone. |
| C-59, the name of a plan folder after the trainer renames the plan | It writes to a member's folders only to correct a label. The design must first solve the folder that is out of date already: note the gym's name for it only when the folder's name equals the plan's name, compared exactly after the outer spaces are cut. |
| C-59, a rename of a workout from an import or the old ForgeAI app in Health Connect | Sending it could make a second copy there. Its old name stays in Health Connect. |
| C-59, a workout with no saved name | The Finish sheet saves a name for each workout. Only old ones and some imports have none; they read "Full Body" or the day. |
| D-38, the plan's week number and easy weeks after a break | Easy weeks are off by default. The two sentences that disagree are repaired here. |
| D-38, the month with an easy week; the finish screen after a break | The first is rare. The second already says that every target was met. |
| D-38, the Today widget after 6 weeks without the app | Android only, needs native code, and the workout screen is right. |
| D-38, the coach's answers | The coach chat is switched off. The recovery maths is in a frozen folder. |
| D-38, how busy a new gym is, and workouts from before the join on the leaderboard | They need a live database change, so a named yes from the owner. |
| A-32, money in HQ, in the panel's assistant and on the gym's web page | Not the member app. In the member app, money already shows its paise. These three belong on the panel's list. |
| A-32, pounds on the watch | The difference is 0.002 kg. The watch link has its own open change (watch-and-phone-agree). |
| A-32, the coach chat and the example on the import page | The coach chat is switched off. The import line is an example ("135 lb (61.2 kg)"), not a logged set. |
| A-32, the copies for the trainer and gym mates | The server rounds them to 1 decimal: a live database change. |

**Nothing is removed.** The "Against December" part does not show for a member whose log started inside December, exactly as today for a month with nothing before it.

## Roles and surfaces

Member app on Android and iPhone, and one sentence of one help article. Health Connect is Android only. Trainer, owner, staff, HQ and watch: no change.

## Gate

- Lane: Standard
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (the audit families C-59, A-32, D-38 and D-50)
- Critic review: review.md, 24 Dec 2026: a fresh critic read the plan and the code; all 11 points are answered there
- Preview: no: behaviour with the same layout, only shown numbers and a few short lines change
- No new design: no new screen, card, pop-up or page; every part keeps its place and look
- Card: R-1147
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
