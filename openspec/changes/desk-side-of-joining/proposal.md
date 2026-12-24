# The desk side of joining: from the alert to the end (F581, F582, F583)

Card R-1189. Database number 0189 (slice 2 only). Repaired after the critic, 23 Dec 2026: every finding and its answer is in review.md.

## Owner summary

**What you asked (23 Dec 2026, 22:39 IST):**
- "after they tap the action button, the journey is not very refined"
- "tapping the notification on the phone did not really take me to the desired place, but just on the today section"
- "I feel like we should send them only one notification"

**My view**
1. You are right on all three. The desk does the same small steps again and again, and I found them in the code.
2. The biggest gain needs no new screen: the form opens at the first step that still needs the desk.
3. One alert per person is right, but the desk must never miss a new person. So the alert waits, and time alone sends it.

**What changes**

| | Before | After | Slice |
|---|---|---|---|
| "Become a member", pay at the desk | The form is filled in, but the desk still taps "Next" 4 times, then saves | It opens at "How much did they pay now?": 1 "Next", then save | 1 |
| "Become a member", paid online | 3 times "Next", then approve | It opens at the plan, with the amount they paid and what is still due: 1 "Next", then approve | 1 |
| "Ask the desk to add me" | It opens at the number, which is known | It opens at the plan | 1 |
| A tap on the alert of one person | It can stay on the Today page | It opens that person, also when the open page is old | 1 |
| A tap on an alert while a form is half typed | The typed words can be lost | The panel asks first | 1 |
| A slow phone | After 3 seconds only the row shows, and no form opens | For a request to join, the panel waits up to 8 seconds, and then the form opens | 1b |
| After saving | The desk goes back to Today and looks for the next person | A button: "Next request: Asha (3 asked today)" | 1b |
| After "Close" or "Update number" | The row disappears, and nothing says that it worked | One line says what happened | 1b |
| A computer with the panel open | One alert can show two times | One time | 1b |
| A new person in the app | Two alerts: "joined", then the request | One alert | 2 |

**The one-alert rule**

| The person | The desk hears |
|---|---|
| Their number is on your list | In 40 seconds to 2 minutes, as now |
| They ask to be added, or send the "Become a member" form | One alert, for the request, within about 1 minute of it |
| They do nothing, skip, or close the app | The "joined" alert, 5 to 6 minutes after they joined |
| They opened the form but did not send it | The "joined" alert at most 31 minutes after they joined |

The desk always hears, because nothing has to happen in the app: the alert is made at the join, and it only waits. This works with the member app that is public today. In the bell the alert then says "5 min ago", because it shows when the person joined.

**Who sees what**

| Who | What they see |
|---|---|
| Owner and front desk | One alert per new person. A tap opens the form at the step that needs them |
| Trainer | The same: a trainer's sign-in is a desk sign-in |
| Member | No change. The desk answers sooner |
| HQ | No change |

**Other side**

| Action | Who must know | How and how fast |
|---|---|---|
| A person asks to be added, or sends the form | Desk | Phone and computer, 0 to 70 seconds |
| A person joins and does nothing more | Desk | Phone and computer, 5 to 6 minutes |
| The desk adds the person | Member | Android: a note in 0 to 70 seconds. iPhone: within 10 seconds of opening the app |
| The desk closes the request | Member | The same as the row above |

**Your choice (nothing waits for it)**
An open panel on a computer makes a sound for every bit of news at once. The phone gets the same news in the summary at 11:00. That is the time difference you saw. A: the computer makes a sound only for the alerts that also come at once on the phone; the other news still shows in the bell. B: leave it as it is. My pick is A, because then phone and computer agree. It takes away a sound that people get now, so it needs your yes.

**Cost:** Rs 0. Slice 1 is one panel deploy, and slice 1b is a second one. Slice 2 is one database change (0189) and one panel deploy. Each needs your yes on the day.

**What still opens Today**
- **A summary of several updates still opens Today**, because it is about many people. Until 23 Dec, 23:20 a new join came in that summary, so this may be what you saw.
- The first alert after an update can still open Today, when nobody opened the admin app since that update.

**Not proven yet:** what your phone really did on the day you saw Today. I found 7 ways in the code. Slice 1 closes 4, slice 1b closes 1, and the 2 above stay.

No questions for you.

## Mentor view

- **Right problem:** yes. These steps happen for every new member, with the person standing at the counter.
- **Whole family:** every request form gets the same start rule, every alert the same tap rule. Pauses, renewals and check-in numbers use the same tap.
- **Simpler way for one alert:** drop the "joined" alert. Rejected: a person who skips would never be seen, and you asked for that alert on 23 Dec (F482).
- **Another way:** the app tells the server "skipped". Good later, but the public app sends nothing, so a timer is needed anyway. It is a follow-up for the Mobile chat.
- **Do not build:** approving straight from the alert. The desk must see the plan and the money first (your rule of 22 Dec). For the same reason a paid request opens at the plan, not at the last step.
- **Do not build now:** a new "requests" page. The rows and forms exist.
- **Risk:** 5 minutes is a judgement. It stands in one place in the database, so it can change in one line after we count real waiting times.
- **Recommendation:** slice 1 first and alone, then 1b, then slice 2.

## Root cause

**F582, the tap opened only Today.**
What he saw: the Today page after a tap on the phone alert. Stage that missed it: user states of bell-opens-request. Why: the plan listed "panel closed" and "panel open", but not "the open page is from before the update" or "the page could not be moved". Its live proof with a waiting request (task 5.4) was never done, so nobody saw the real tap. Type: PLAN-STATE-MISSING (repeat). Stage fix: a plan that sends people to a new address lists four states of the receiver: old page, old worker, page that cannot be moved, wrong window. Re-run: the old plan has none of the four, so it is flagged.

**F583, two alerts for one person.**
What he saw: "joined", then the request. Stage: critic of join-answer-fixes D8. Why: the plan wrote the second alert under "Limits (accepted)" as "a new job for the desk", and did not show him that choice. It also covered "Ask the desk" and the check-in poster, and left out "Become a member". Type: SIBLING-LEFT-BEHIND (repeat). Stage fix: a limit that a user can see goes into the owner summary, never only into the design; and a rule for one request kind names all request kinds with "same: yes or no". Re-run: `online_join` is missing in the old rule, so it is flagged.

**F581, the journey is not refined.**
What he saw: a form that is filled in and still asks for each step. Stage: design and UAT of bell-opens-request. Why: both proved "the form opens", and stopped there. Nobody counted the taps to the end, and nobody did two people in a row. Type: JOURNEY-END-NOT-PLANNED (repeat). Stage fix: a plan for a job has one table from the alert to the next waiting person, with the number of taps. Re-run: the old plan has no such table, so it is flagged.

**Different times on phone and computer.**
Stage: the plan of the open panel's sound (R-506). Why: it did not ask what the phone does with the same news. Type: HANDOFF-UNTIMED (repeat). Stage fix: each alert row in "Other side" has one time for the phone and one for the open panel. Re-run: the old plan has one time, so it is flagged.

These four go into the gap register when the change enters the repository (task 6.1).

## Agreed-behaviour lock

- "the action button will be visible in the notification bar" (23 Dec 2026): the alert stays; the tap must reach the job.
- "Ideally, we should wait because the user will end up doing either become a member journey or add me to the list journey. And if they skip that and they choose not to do it, then we can send the first notification." (23 Dec 2026, F583)
- "ideally, when they click on see request, it just opens the card for them to start actioning somehow" (22 Dec 2026, F469)
- "Maybe it just directly opens the add a member screen." (22 Dec 2026, F478)
- "the admin app did not receive any sort of notification about anyone joining the app" (23 Dec 2026, F482): so the desk always hears.
- One button per job, and opening never does the job (R-1007).
- A paid request keeps plan and payment locked (R-978). An open online payment is closed only by the desk's own tap on "Make member" (R-542).
- "Update number on this record" is for the owner only (18 Dec 2026).
- Questions and feedback come as a summary, with a setting for when (his rule).
- 0175 goes live as approved, and the one-alert rule comes after it (DECISIONS, 23 Dec 22:50). It is live since 23 Dec, 23:20.

## Scope

Roles: owner, front desk, trainer. Member: only how soon the desk answers. HQ: no change. Surfaces: gym panel, its alerts, the database (slice 2).

**Slices, each lands alone**

| Slice | What | Size | Database | His look |
|---|---|---|---|---|
| 1 | The tap opens the right place; the form starts at the right step; their words, tests and live proof | 11 tasks | none | none |
| 1b | One pop-up on a computer; the slow phone; the next person; the result line | 7 tasks | none | none |
| 2 | One alert, not two | 6 tasks | 0189 | none |
| 3 | The quiet computer (his choice above) | 1 task | none | his yes |
| Pictures first | The person's photo on "Check and save"; the row of a person with the same name | not planned here | none | pictures and his yes |

**Out of scope:** the member app; the photo step in "Ask the desk" (F584); the receipt (F587); the card that stays on Today (F588); the invite button (F586); pauses, renewals and shop orders beyond "still works".

**Changed promise:** "an alert within about 2 minutes" (F482) becomes true only for a number on the list. Slice 2 changes the help article, the settings words and What's new in the same change.

**Goes away:** in slice 2 the "joined" line leaves the bell when the same person's request arrives. The request says the same and more, and he asked for one alert. Slice 3 removes a sound and waits for his yes.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: his test (23 Dec 2026, 22:39 IST)
- Critic review: goldfish-critic, 23 Dec 2026, 3 A, 7 B and 4 C findings, all answered in the plan (review.md)
- Preview: no: admin panel and database only, nothing in the member app changes
- No new design: slices 1, 1b and 2 use the forms, rows, cards and buttons that exist; the new things are one line of words at the top of the "Ask the desk" form (slice 1), and one button on the "Saved" screen and one result line (slice 1b). The two parts with a new look are marked "pictures first" and are not in the tasks
- Owner yes: "So I want the onboarding side of these things to be prioritized" (23 Dec 2026, 22:39 IST, his 12 notes, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). F583, in his words of the same message: So this needs to be fixed also as part of the onboarding journey. The plan check cannot read this message in the chat (it is stored in parts), so the words were read by hand in the chat file. This is not a yes for a panel deploy, for the live database change 0189, or for slice 3
