# Nobody and no order is left out (change id: nobody-is-left-out, card R-1366)

Read in the code of 27 Dec 2026 (5f55b7c85). Nothing live was read. Source: audit finds C-56 (2), C-55 (2), C-37 (1), and the words of a running challenge.

## Mentor view

- **Right problem: yes.** Each point is small, but each one tells the desk something that is not true: a count that is too low, a list with a hole, a next step that does not work, a note of ours that goes to a stranger.
- **Simpler way for the order list:** a warning "only the newest 300 show". Not enough: the open order can still not be handed over.
- **What not to build:** pages or a search in the order list. Old closed orders are not needed at the desk.
- **My recommendation:** build all six together, because they touch the same tests. One small database step (0219), read only.

## Owner summary

1. **Orders.** Your order list now always shows each open order, also when 300 newer orders came after it.
2. **AI Assistant.** You ask "How is Rahul doing?" and 7 members are called Rahul. Before, it said 5, and you could not pick the other two. Now it says 7, and "Show all 7" opens the rest.
3. **WhatsApp to a new person.** The follow-up message no longer holds a note of ours like "Joined online: … Pays at the desk." It says "you asked to join {your gym}".
4. **Forgot your PIN.** The new PIN is saved, and then the internet goes for a moment. The next tap now signs you in. Before, it said that the check ran out.
5. **Set my PIN.** When a PIN was set on another device, the box for the current PIN now comes.
6. **Challenge with a prize.** The words now say that you tap "Give 7 free days" for each winner. Before, they said that the days come by themselves.

**Cost.** Rs 0. One small database step and one panel deploy, each on your yes. No app release.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | All six points | Pick any member, finish old orders, sign in with the new PIN |
| Front desk | The order list, the follow-up message, Set my PIN, the words of a challenge | The same, without the AI Assistant |
| Trainer | Set my PIN | The same |
| Member, HQ | Nothing new | Nothing |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The desk finishes an old open order | The member who ordered it | The pop-up and the order page in the app, as for each order today | At once |
| The gym sends the follow-up message | The person who asked | The words in WhatsApp; the gym reads them before it sends | At once |

## Root cause

- **What was missed:** a limit in the code (5 names, 300 orders) that the screen does not say; and a form that did not plan the second tap after a half success.
- **First stage that could have caught it:** the plan, table of user states ("more than fits", "half done, then again").
- **Type:** SILENT-LIMIT and SECOND-TAP-AFTER-HALF-SUCCESS. Both stand in the 6-point checklist since 16 Dec 2026 ("fresh data on retry", "every user state").

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-448, R-1188: the WhatsApp check sets a PIN one time only | ForgotPin.tsx, server 0117 | Unchanged: the second tap does not use the check again |
| 0048: the owner gives each winner's days | challenges.ts | Unchanged; only the words before the end are repaired |
| The Enquiries row shows the note "Joined online: …" to the desk | Enquiries.tsx | Unchanged |
| A question from the web page is the person's own words | gympage/logic.ts | Said back to the person |

## Out of scope

- The wait of 15 minutes after wrong tries when a PIN is changed (C-55, third find): private list.
- More than 1,000 open orders in one gym: the server gives at most 1,000 rows.

## Impact

apps/dashboard: assistant/match.ts, assistant/ui/Cards.tsx, auth/ForgotPin.tsx, auth/PinForms.tsx, logic/enquiries.ts, logic/challenges.ts, logic/whatsNew.ts, lang/hinglish.ts; supabase/migrations/0219_every_open_order.sql and its test; tests: maskMatch, challenges, enquiries, e2e assistant-uat, whatsapp-code-uat, pin.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: 27 Dec 2026, no serious point; 7 points, all repaired (review.md)
- No new design: one plain button in a card that exists, one field that exists already in the same box, words
- Needs his own yes later: database step 0219 and the panel deploy
