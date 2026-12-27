# Things that the desk did another way close (change id: done-another-way, card R-1369)

Read in the code of 27 Dec 2026 (11c1b3c26). Nothing live was read. Source: audit row D-10, 6 open finds of the panel and its database.

## Mentor view

- **Right problem: yes.** A list of things to do is only useful when each line on it is still to do. Six kinds of lines close only with their own button. The desk does the work another way, the line stays, and a second person does it again. Two of them give free days two times.
- **Simpler way:** close these lines by themselves. Not good: a phone number is shared in a family, and extra days can have another reason. A wrong close hides a real person.
- **What not to build:** a block, a new list, or a rule that takes a line away in silence.
- **My recommendation:** say what we know on the line, ask one question, and let one tap close it. Alerts in the bell that point at nothing close by themselves.

## Owner summary

1. **Joined online.** A person asked to join online, and your desk added them by hand. The line now says "Already on your list: Asha Verma. Monthly until 16 Nov 2026." One tap on "Close the request" closes it, and "Undo" brings it back. No plan and no receipt is added.
2. **Workout offer.** The desk gave the free days by hand before. "Give 3 days" now asks first: "Was this the reward?" Yes marks it as given and adds no more days. No gives them as before. An offer that gives the days by itself waits for a tap then.
3. **Challenge prizes.** A winner who stands as "Give by hand" gets "Mark as given" for the owner. "Undo" takes the mark back.
4. **Pause requests.** When the dates are over, the line says so. You can still approve it, because the member may really have stayed away.
5. **The bell.** A member's question of more than 14 days, and an old "call later" of a person who asks again, no longer stand there two times.

**Cost.** Rs 0. One database step (0222) and one panel deploy, each on your yes. No app release.

**Questions for you:** none.

Who sees what, and the other side: design.md.

## Root cause

- **What was missed:** each list was built with its own button as the only way out.
- **First stage that could have caught it:** the plan, question "how does each line end, and who can end it another way?".
- **Type:** STATE-NOT-COVERED. The same type as R-1182 and R-1207. The question for the plan template is with the main chat already.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-1207: days by hand for a friend: a question, never a block | Enquiries.tsx | Kept, and used for the workout offer too |
| R-1182: a renewal sold by hand asks before "Approve" | PlanRequestsCard.tsx | Kept |
| Only the owner takes a reward back; after that only the owner gives it again (0025) | staff_give_reward | Kept, also for the mark |
| R-287: the owner decides about each challenge prize (0048) | Challenges.tsx | Kept: the mark is for the owner only |
| A paid request is never closed without its money being handled (F514) | JoinedOnlineCard.tsx | Kept: a paid request has no "Close the request" |
| A plan of a member never changes by a mark | new | 0222 changes no plan; tested |

## Impact

supabase/migrations/0222_done_another_way.sql and its test; supabase/tests/security.sql; apps/dashboard/src/crm/logic/{workoutOffer,selfJoin,planRequests,challenges}.ts; apps/dashboard/src/crm/shop/{OffersSection.tsx,api.ts,challengesApi.ts}; apps/dashboard/src/crm/ui/{JoinedOnlineCard.tsx,PlanRequestsCard.tsx,screens/Challenges.tsx}; apps/dashboard/src/crm/lang/hinglish.ts.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: done 27 Dec 2026, 12 points, all answered (review.md)
- No new design: one line, one question and one button on lists that exist, in the pattern of R-1182 and R-1207
- Needs his own yes later: database step 0222 and the panel deploy
