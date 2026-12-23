# Join answers, landing, and the test reset (F474 to F479)

## Owner summary

**What you asked (22 Dec 2026, about 20:35 IST):** "let's start fixing these refinements for next release, including the panel fix that you have found and the ones that I've mentioned... So you're gonna take all the decisions for all this journey."

**My view:** all six are real faults, so fix all six. The panel part can go live first, because it needs no app version. I add one safety lock that you did not ask for: real members now join Crispy Curves, and one wrong tap on "Start as a new member" would delete a real person's account.

**What changes**

| Tracker | Before | After |
|---|---|---|
| F475 | The app says "You are offline" on working Wi-Fi. | It says that only with no internet. If the gym gave an error, it says so. If the gym removed the join, it offers "Join again". |
| F477 | After the desk adds the member, the app can stay on "You're already in Crispy Curves". | It opens the Workout tab with "Your Crispy Curves membership is verified." |
| F474 | After a test reset, a new install can show "Welcome back". | An account that you reset opens the new member screens. For every other person the app never deletes anything. |
| F476 | A reset leaves the request to the desk. You may see no result. | The request and its alert go too. A pop-up shows the result and the next step for the phone. |
| F479 | The alert ends with: Open "Today" to see the request. | It says who asks, why, and what the desk can do. No "Today". |
| "Welcome back" journey | Nobody planned it as one journey. I found 7 more faults in it. | One table holds each way in, each button and each end. All 7 are fixed. |
| F482, desk | The gym hears about a new member in the summary of the next day. | An alert within about 2 minutes. It says if the number is on the member list. |
| F478 | A tap on a "Needs you" line only scrolls. | One person waits: their form opens. Several wait: the list opens with a ring around it. |

**Who sees what**

| Who | What they see |
|---|---|
| New member who waits for the desk | The true reason when an answer does not come, and a button that moves them on |
| Member already in the gym who scans the QR again | The same page as now, with "Check in now" |
| Returning member with a new phone | "Welcome back", as now |
| Owner of Crispy Curves | A result pop-up. Nothing extra for the 3 test numbers. A lock for other numbers, a typed word for no number |
| Desk staff | One tap opens the person's form |

**Other side**

| Action | Who must know | How and how fast |
|---|---|---|
| Desk adds the member | Member | The Workout tab opens with the verified card, within 10 seconds of opening the app or a tap on "Refresh" |
| Owner resets a test member | That phone | The next answer offers "Join again" |
| Member asks the desk | Desk | The same alert as now; one tap opens the form |

**The lock (my decision):** "Start as a new member" works at once for people on your 3 test numbers. A person with any other number is always refused. A person with no number yet (they skipped the WhatsApp step) can be reset after you type REMOVE. "Remove test member" works at once for your test numbers; for all others you must first type REMOVE. The server enforces both.

**What is not proven yet:** what you saw after the reset tap, which way the phone reached the "already in" page, and why "Welcome back" came. For "Welcome back", 2 causes are open: the old 0.84 app was still on the phone and was updated, or phone backup put the old data back. The first build tasks test each one. Each fix covers every cause that the code allows.

**Questions for you:** none. The database change (one click on Run for F476, F479 and the server part of F474) needs your yes, by its number, on the day it goes live.

## Mentor view

- Right problem: yes. A false "You are offline" sends a new member to look for a Wi-Fi fault that does not exist.
- Whole family: every place that reads the desk's answer gets the same split, not only the screen you saw.
- Simpler way for F477: do not bring back the old waiting screen after a restart. The Gym tab already has that card, so the app goes there.
- Do not build: an automatic erase when an account is only "gone". The phone can hold the only copy of that person's workouts, routines and photos.
- Cost: group A has one database change and one panel deploy. Groups B and C ride in the next app version.
- "Welcome back" made the change too large for two groups, so it is its own group C.
- Recommendation: build A first (F476 first inside it), then B, then C.

## Root cause

All of these reached the owner in his own test of joining a gym. The common cause is in our plans, not in one line of code. The older plans described the good path of one side only. They did not list what the phone shows after a reset, after a failed answer, or when the app was closed while the desk worked. They also did not give a time for "the desk is told". Each problem below names the stage that missed it, why, its type, the fix of that stage, and the proof on the old plan.

### F475: false offline line
What he saw: "You are offline" on working Wi-Fi. Stage: user states of desk-adds-missing-member (E9). Why: the plan had one "no answer" state, so every refusal went into it. Type: ERROR-STATE-MISNAMED (new). Stage fix: a plan lists each kind of failed answer with its own words. Re-run on the old plan: E9 has no row for BAD_KEY or a server error, so it is flagged.

### F476: the request stays after a reset
What he saw: the person stayed in the list, and "nothing happened". Stage: impact map of desk-adds-missing-member. Why: a new kind of record was added, and nobody listed the function that removes a person. Type: NEW-RECORD-KIND-NOT-IN-CLEANUP (new). Stage fix: a plan that adds a record linked to a person names every remove and reset function. Re-run: 0134 is not in that plan's map, so it is flagged.

### F477: the join ends on the wrong page
What he saw: "You're already in Crispy Curves" after the add. Stage: user states. Why: "app closed while the desk request waits, then opened on the link's page" had no scenario. Type: JOURNEY-END-NOT-PLANNED (repeat of R-1103 rounds 2b and 2c). The Preview app opens the gym QR too, so "the Preview never starts from the QR" is not a cause. The cause is open until task 5.2 reproduces it. Because it repeats, the stage changes: a join plan holds one table of every start and its end (design, "Every start of a join"). Re-run: the old plan has no such table, so it is flagged.

### F478: the line only scrolls
What he saw: a tap that moved the page and opened nothing. Stage: impact map of bell-opens-request. Why: it listed the alerts, not the other line that leads to the same rows. Type: SIBLING-LEFT-BEHIND (repeat, F469). Stage fix: list every control that leads to the changed rows. Re-run: the "Needs you" lines are such a control, so it is flagged.

### F474: "Welcome back" after a reset
What he saw: "Welcome back" on a new install. Stage: user states of start-as-new-member. Why: no scenario for "account reset, then the app is installed again". Type: TEST-APP-DIFFERS-FROM-REAL-APP (new). Stage fix: a reset plan covers the phone's side after a new install. Re-run: that plan has no such scenario, so it is flagged.

### F479: the alert says "Open Today"
What he saw: "Even for the notification, I think it was not appropriate." Stage: words. Why: the alert's words were copied from older alerts, and nobody read them as a desk person who sees only the notification. Type: COPIED-WORDS (new). Stage fix: a plan that sends a notification shows its full text and answers three questions: who, why, what can I do. Re-run: "Open Today" does not answer the third question, so it is flagged.

### F482, desk side: no alert that someone joined
What he saw: "the admin app did not receive any sort of notification about anyone joining the app". Cause (read in code): the alert is made, but as news for the daily summary at 11:00. Stage: plan. The audit note R-509 of 14 Nov put joins in the summary. The plan of 17 Dec (onboarding-signup-fixes, design line 207) wrote "as today (bell) | unchanged" where a time must stand, and nobody looked how fast "today" was. The old test 0075 "1joined" held the wrong speed. Why: rule skipped. Type: HANDOFF-UNTIMED (third time). Stage fix: the plan check refuses "as today" or "unchanged" with no number in "Other side" (draft: aisd-proof/otherside_time_check.py; the guard waits for his yes), and a database test holds the agreed speed of every alert kind. Re-run: the draft refuses the exact old line.

### "Welcome back" was never planned as a journey
What he said: "because I entered this welcome back journey, we did not plan it, we did not work on it". Stage: user states. Why: its two ways in came from two older plans (R-1054 and R-1061), and each plan covered only its own part. Type: JOURNEY-NOT-WALKED (new). Stage fix: one table with every way in, button and end (design D6). Re-run: neither old plan has it, so it is flagged.

## Agreed-behaviour lock

- "Maybe it just directly opens the add a member screen." (22 Dec 2026, F478)
- "Even for the notification, I think it was not appropriate." (22 Dec 2026, F479)
- "whenever I restart these, members on my admin panel, the whole thing should go away." (22 Dec 2026, 0171)
- "ensure this is only crispy curves." (17 Dec 2026, 0165)
- "keep it one QR" (1 Dec 2026, R-781): the "already in" page keeps "Check in now".
- A finished verify opens the Workout tab with the verified card (F445).
- "Skip for now" opens the Workout tab (R-1103 #9).
- A waiting request says "Refresh", never "Try again" (R-1103 #5).
- See request opens that person (R-1124). Opening never approves anything.

## Scope

Roles: member, owner, desk staff. Trainer, HQ and watches: no change. Surfaces: Android app, iPhone app, gym panel, database.

Out of scope: receipts, the words of other alerts (check-in numbers, orders), other "no internet" texts that already separate their errors, phone backup settings.

Removals: none. "Start as a new member" stays visible; it now refuses a person with a number that is not a test number.

Groups: **A** (tasks 1 to 4: F476, F478, F479, and the desk side of F482) goes live alone and needs no app version. **B** (tasks 5 to 7: F475, F477) and **C** (task 8: "Welcome back" with F474) ship in the next app version, with one proof (task 9). The server part of C is in A's database change, so that the owner clicks Run once. No app uses it before C ships, so it changes nothing until then.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8 (group A; the plan was written by cf9cab3f-fd31-4a35-9191-164ba5eaa22b)
- Source: his test (22 Dec 2026)
- Critic review: goldfish-critic, 22 Dec 2026, 15 findings (1 serious, 7 must fix, 6 should fix, 1 small): 14 fixed in the plan, 1 partly taken (the split). See review.md. The critic read the plan before F479, F477 cause d and group C (design D6, D7) were added; these parts had no outside review. Second critic on design D8 only (join alert, F482), 23 Dec 2026: 15 findings, 0 serious, 4 must fix; all answered in review.md
- Groups B and C wait for a second critic on D2 cause d, D6 and D3 (erase and forget) before any build.
- Preview: no: group A changes no member app. Task 5.1 changes this line to "yes" before any group B or C code, so they cannot land without his "Preview yes"
- No new design: the new card and pop-ups use the existing parts and layouts. He still sees real pictures of the build before each goes live: panel at task 4.2, app in the Preview (task 9.3)
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). Earlier yes for this plan: "let's start fixing these refinements for next release" (22 Dec 2026, 20:35 IST). Neither is a yes for a release, a panel deploy or a live database change
- Group A is built by the Admin chat. Groups B and C belong to the Mobile chat, which plans them again with F480 to F483
