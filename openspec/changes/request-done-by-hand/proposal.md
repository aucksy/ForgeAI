# A request that the desk already did by hand never sells twice (double renewal, double pause)

## Owner summary

**What goes wrong today.** A member asks in the app to renew. The desk renews them by hand on the member's page. The request stays open on Today, in "Needs you" and in the bell. If someone later taps "Approve", the plan is sold a second time and the member owes money that is not real. "Decline" is not a way out: it tells the member "Your gym said no to your renewal request." A pause has the same fault: the free days are added twice.

**What changes for you.**
1. You renew a member by hand: their open request closes by itself. The member gets "Approved: your plan is renewed till 23 Jan."
2. If a request is still open and the member already has a newer plan, "Approve" does not sell. It asks first: "Asha Verma already has a newer plan: Gold 3 months, until 23 Mar 2027. Did this answer the request?" Two buttons: "Yes, close the request" and "No, sell one more plan".
3. A pause asks in the same way: "Asha Verma's plan already got 7 extra days after this request. Was that this pause?" Two buttons: "Yes, close the request" and "No, add 7 more days".
   "Decline" asks the same thing first, because it tells the member "Your gym said no".
4. The same question before "Approve and make member" of a person who joined online, when the desk already sold them a plan by hand.
5. A member who paid a part at the desk: the line says "₹1,000 is still due: collect it at the desk.", not "Collect the fee at the desk."
6. Front desk staff see "Only the owner can approve a pause." in place of an Approve button that the server refuses for them.
7. Money that was paid online for a request goes to the plan that the desk sold by hand, so it is not lost and not asked for again.

**My view:** build it first in the money work. It is the only fault on the list where the normal next tap of a careful desk makes a false due.

**Cost.** Rs 0. One database change (0182) and one panel deploy, each on your yes.

## Mentor view

- Right problem: yes. It needs no mistake by the desk: two correct taps on two screens are enough.
- Simplest way: the server closes the request when the new plan is saved, so it works for every way to sell. The question in the panel is the second net, for the cases that a server cannot know (a pause, a plan typed in later).
- What not to build: a link between a plan and a request on the sell sheet. It would be one more thing to tick, and people forget it.
- Risk: the server closes a request that the member still wants. So a training pack, a cancelled plan, an imported plan and an old plan typed in later never close it.

## Root cause

**What people see:** the desk renews a member by hand, later taps Approve on the request, and the member has two plans and a due that is not real.

**First stage that could have caught it: stage 2, the plan of F150 (requests from the app).** It described one path: the member asks, the desk taps Approve, and the panel sells with the request's id. It made that path safe against two taps. It never asked "what if the desk does the same thing on the screen it used before this feature existed?" That is what a desk does when the member stands in front of it.

**Why it was missed again:** the audit found this fault before (finding FN-B-alerts-panel-logic-2-b-02 in docs/system-map/AUDIT-REPORT.md) and put it on a list. No stage turns an audit find into a tracker row with an owner, so nobody built it. The fresh tests did not help, because every test starts the second step from the request, never from the member's page.

**Type:** DONE-ON-ANOTHER-SCREEN: a new way to do a job is built, and the old way to do the same job does not tell it. The same type in this product: a pause given by hand, a person who joined online and was added by hand, "ask the desk to add me" (already right: 0167 closes it at the first plan sale), a fee link paid in cash (already listed for the desk as "Paid online, receipt not made").

**Fix to the stage, for the whole type:** the impact map gets one more question for each new request, link or to-do: "Which older screens can do this same job, and does the to-do close when they do it?" This is one line for his yes in READY-FOR-MY-YES.md. Until then this lane asks it in each critic brief.

**Proof on the old case:** the first test of this change (tasks 1.1 and 2.1) does the hand sale first and then Approve. On today's code it must be red: two plans and a due.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| Approve runs the desk's own tools, nothing collected, the member pays at the desk | F81, F150 | Unchanged for a request that nobody did by hand |
| A second tap or a retry finds the same sale | F150, C7-1 | Unchanged |
| Money paid online for a request becomes the new plan's receipt; "said paid by UPI" is saved with one tap | R-950 | Also true when the hand-sold plan closed the request |
| Free days and pauses are the owner's right | permissions.ts, 0018 | The server already refuses staff; now the card says it |
| "The request closes by itself, or Approve says that the member is renewed already" | main manager, 23 Dec 2026, 18:06 | Both |

## What Changes

- Database 0182: a new plan closes the member's open renewal request; `owner_decide_plan_request` also accepts "approved" with a plan that was sold by hand after the request; one clean-up of open requests that are already done.
- Panel: Approve asks before it sells or adds days a second time; the save itself refuses a silent second sale; the words for a part payment; the staff line for a pause; the same question at "Approve and make member"; the sample gym acts the same.

## Out of scope

- A real online payment link that stays open after the desk approved the request: the same as today, and real online payments are off. It goes with F462.
- A request to change to another plan: the app has no such request today. "Renew" on another plan is that case and is covered.
- Offline money that is refused: its own change, `offline-money-said`.

## Capabilities

- plan-requests (new): pause and renew requests from the app and what the desk does with them.

## Impact

supabase: migration 0182, its test. apps/dashboard: planRequests.ts, renewPay.ts, joinPay.ts, needsPoll.ts, types.ts, PlanRequestsCard.tsx, JoinedOnlineCard.tsx, screens/Enquiries.tsx, NeedsYou.tsx, pay/PaidOnline.tsx, pay/paidOnlineJob.tsx, data/adapter.ts, data/local.ts, data/cloud.ts, data/outbox.ts, demoServer.ts, whatsNew.ts. deploy/panel: helpArticles.js. docs/system-map. No change in the member app, no app release.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Critic review: goldfish-critic, 23 Dec 2026: 15 findings, 8 of them block; all answered in review.md
- Preview: no: it changes the admin panel and the database, not the Android app
- No new design: the question stands in the request's own row, with the same text style and the same two kinds of button that the row has today
- Needs his own yes later: the live database step 0182; the panel deploy; the new impact-map question
