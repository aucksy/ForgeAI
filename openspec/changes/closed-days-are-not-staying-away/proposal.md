# Days when nobody could come are not "staying away" (change id: closed-days-are-not-staying-away, card R-1364)

Built on the gym panel of the evening of 27 Dec 2026 (eb1fc6497). Read in the code only.

## Mentor view

- **Right problem: yes, but small now.** The audit group D-13 has 9 finds. Five of the panel's six are live since 25 Dec 2026 (R-1201) or nearly: a freeze, a pause from the app and a new plan after a break no longer count as staying away, and the assistant counts by the same rule. Two things are left on the panel: days when the gym was closed, and a red "Last visit" beside a green "Training". Three finds are in the member app: they go to the Mobile chat.
- **The usual answer is wrong here.** The audit says: read the closed days of the page "Gym timings". But that page throws a special day away when it is over, only some gyms fill it in, and it does not know a day with no power or no staff.
- **Better: the register tells it.** When a gym that uses its register has 3 days or more in a row with no visit of anybody, nobody could come (or nobody wrote it down). Those days do not count for anyone. No setting, no database step.
- **Risk:** a small gym that writes down only some visits has many empty days. For such a gym the rule stays off (design D1): it looks at the 8 weeks before each closure, and needs a register that was kept on at least half of the days, with at most one other empty stretch.
- **What not to build:** leaving out each single Sunday. The limits of 10 and 14 days were chosen with the weekly closed day inside them.
- **My recommendation:** build. One rule in one place.

## Owner summary

**What goes wrong today.** Your gym is closed for 7 days (Diwali, or repairs). When you open again, 40 good members stand on "Losing the habit", and the message "we haven't seen you" is offered to them. They did nothing wrong.

**What changes for you.**
1. Days when nobody at all came, 3 or more in a row, do not count as days that a member stayed away. This is so on Visits, Today, Messages, Your numbers, the member's page and in the AI Assistant.
2. On a member's page, "Last visit" is red only when the label is also a warning. Before, Meena, who comes one time a week, was red after 14 days beside a green "Training". And a member who came each day turns red after 10 days, not 14, together with "Slipping".

**You will notice:** after a closure the lists stay short. On the first 2 days of a closure they still grow a little; from day 3 on they are right again. In a normal week the lists do not change.

**What does not change.** "No visit for 12 days" still says the true number of days. A gym that does not use its register sees no list, as today.

**Cost.** Rs 0. No database step, no app release. One panel deploy, on your yes.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner, front desk | Shorter, true lists after a closure | Write to the right people |
| Trainer | The same on the pages they have | As today |
| Member | No "we haven't seen you" from the desk for days when the gym was closed. The app's own reminder: Mobile's part | - |
| HQ | Nothing | - |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The gym opens again and the first member comes in | The desk | The lists count without the closed days | At once |

## Root cause

- **What was missed:** R-1201 made one rule for "how long away" and asked what the MEMBER did (freeze, pause, break). It did not ask what the GYM did.
- **First stage that could have caught it:** the plan, table "each state". The audit's find stood in its own list (item 1 names logic-1-a-03), and the plan covered only half of that find. Nobody compared the finished work with each find.
- **Type:** FIND-HALF-CLOSED.
- **Fix for the type:** verify.md of this change has one row for each of the 9 finds of D-13 with its state. The same table is made for A-18 (R-1363).

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| A freeze is not staying away; the examples 1 to 16 | R-1201, design D1 | Unchanged; the test freezeDays.test.ts stays as it is |
| The sentence names the true days since the last visit | R-1201 | Unchanged |
| 10 days for a member with no rhythm; 2.5 times the usual gap; 21 and more: "Gone quiet" | logic/attendance.ts | Unchanged |
| Members whose plan ends within 7 days are on the renewals list only | logic/attendance.ts | Unchanged |

## Out of scope

- Member app: FN-B-switch-phone-shop-1-a-02, FN-B-switch-phone-shop-2-a-01, FN-B-truth-phone-shop-2-b-01 (reminders on a closed day, during a pause, and after a new plan). Mobile's lane.
- A usual gap that became longer because of a closure: the middle value of many gaps does not move with one.

## Impact

apps/dashboard: logic/attendance.ts, assistant/answer.ts, assistant/suggestions.ts, ui/screens/MemberDetail.tsx, logic/audience.ts (only if a caller needs it), logic/whatsNew.ts, lang/hinglish.ts; deploy/panel/helpArticles.js; docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md. No database step.

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: 27 Dec 2026, fresh reviewer, 11 points, all answered in review.md
- No new design: no new screen and no new words on a screen
- Needs his own yes later: the panel deploy
