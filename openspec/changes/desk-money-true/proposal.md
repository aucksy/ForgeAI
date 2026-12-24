# The desk reads the true money, and the same number on every page

## Owner summary

**What goes wrong today.**
1. Meena owes ₹1,000 from her older plan. The desk renews her for ₹1,500 and takes ₹1,500. The Renew form says "Paid in full. Nothing due". The desk tells her that she is clear. She is not.
2. Arjun books next month's plan and will pay ₹1,500 when it starts. Today, "Fees due" counts his ₹1,500 now, "Has dues" lists him, and the ready WhatsApp message tells him "₹1,500 of your fees is due".
3. The desk collects ₹1,000 on the Dues page. The page says only "Payment saved.": no receipt number. With no internet, it does not say that the payment is only on this device.
4. "Send to their app" says "Sent. They see it" for a member whom the app cannot reach. The desk waits for money that nobody was asked for.
5. The front desk sees an empty "Pay online" box when the gym has no UPI ID.
6. Riya's plan ends on 25 Dec. She already has a new plan from 2 Jan. The panel still says "Expiring" and offers to remind her to renew.
7. "Ending this week" means 8 days on one page and 7 days on another, so two pages show two numbers.

**What changes for you.**
1. Renew says "This plan is paid in full", and under it "Still due on their other plans: ₹1,000", before you save.
2. Money for a plan that has not started is not in "Fees due", "Has dues" or the fees reminder. It shows apart: "Booked, not started: ₹1,500". When its pay-by day comes, it counts as due. The WhatsApp receipt of another plan does not ask for it either.
3. The Dues page says "Payment saved. Receipt 2026-27/0042.", and says when it is saved only on this device.
4. When the app cannot reach a member, "Send to their app" is grey, and a line says so and what to do.
5. The empty box is gone for the front desk. The owner still sees "Add your gym's UPI ID".
6. Riya shows as "Active", with "Renewed, starts 2 Jan 2027". Nobody asks her to renew again. This is also so when the new plan is not paid yet, and after a gap of any length (your yes of 2 Dec 2026).
7. The pages that count plans ending soon all count the same days, today to 7 days from today. Where a page said "this week", it says "in the next 7 days".

**You will notice:** "Fees due" can go down on the day of the update, because booked plans leave it. It goes down on Today, in "Your numbers" and in the Monday summary. That money is not lost: Today, the Dues page and the member's page show it apart.

**My view:** build all seven. You already chose the rules for 2 and 6 on 2 Dec 2026.

**Cost.** Rs 0. No database change, no app release. One panel deploy, on your yes.

**Questions for you:** none.

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | True "Fees due", with booked money beside it; the same count of plans ending soon | Remind, collect, renew |
| Front desk | The older due in the Renew form; the receipt number on Dues; no empty box | Collect the older due, give the receipt number |
| Trainer | Nothing new | As today |
| Member | No WhatsApp fees reminder from the desk for a plan that has not started. The app's own reminder stays as today: 3 days before the pay-by day, on the day, and 3 and 7 days after, unless the gym changed it | Pay on the agreed day |
| HQ | Nothing | Nothing |

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A booked plan starts, or its pay-by day comes | Owner and desk | It moves into "Fees due", "Has dues" and Dues | The same day, when the panel is open |
| The desk sends a fee request to a member with the app | Member | A line under "My membership", and a pop-up if their pop-ups are on, as today | About 1 minute |
| The desk tries it for a member whom the app cannot reach | Desk | The grey button and the line under it | 2 seconds |

## Mentor view

- **Right problem: yes.** Items 1, 2 and 4 make the desk say a wrong thing about money to a member's face.
- **Item 4, simpler:** the panel cannot promise that a phone shows a pop-up. So it does three things only: "cannot reach them" (grey button), "reaches them" (today's words), "list not read" (words with "if"). No tracking of who opened it.
- **Item 5, simpler:** show nothing. A line "ask the owner for a UPI ID" on every sale would be noise.
- **Item 7 is small, but worth it:** two numbers for one thing make an owner doubt all numbers. The fix removes two copies of a rule.
- **What not to build:** a new "Booked money" page or tile. A few words beside the number are enough.
- **Risk:** the owner thinks that money is lost when "Fees due" drops. The words beside the number and What's new answer that.

## Root cause

**One cause for 1, 2, 6 and 7:** each screen works out by itself what is owed and what ends. The rules stood in several copies. The audit named it (cause D-52) and the owner approved the rules (R-852), but the card waited for "the next release" and nobody picked it up again.
**For 3, 4 and 5:** the plan of each part described the good case only: online, a member with the app, a gym with a UPI ID.
**First stage that could have caught it:** the user-state table of each plan.
**Type:** SAME-FACT-TWO-RULES, and GOOD-CASE-WORDS (a line that is true only in the good case).
**Fix for the whole type in this change:** one function for each fact, and a source test that refuses a second copy (task 1.1).
**Proof on the old case:** that test is red on today's code.

## Which older screens can do this same job

| Job | All the places | After this change |
| --- | --- | --- |
| Take a payment | Dues, the member's page, Renew, the member form | Dues says the same as the member's page; the other two already show the receipt |
| Say what is owed | Today, Members, Visits, member's page, Renew, Dues, Your numbers, All branches, Monday summary, AI assistant, WhatsApp reminder and receipt, Saved screen | One rule, listed place by place in the design |
| Say who is ending | Today, Members, Messages, Your numbers, All branches, Monday summary, AI assistant, WhatsApp | One rule |

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| An unpaid plan that has not started is not counted as owed. It is shown apart as "Booked, not started". | R-852, Q2 = A: "yes, all your picks" (2 Dec 2026) | Requirement 2 |
| A renewal after a gap counts as renewed; words "Renewed, starts <day>" | R-852, Q3 = A (the same yes) | Requirement 5 |
| A promised pay-by day wins over "not started" | R-893 (4 Dec 2026) | Requirement 2: from that day it is due |
| An archived member who owes still counts | R-692 | Unchanged |
| Only the owner sees money totals | permissions | Unchanged |
| The bell never shows an amount | R-893 | Unchanged: the bell is not touched |

## What Changes

- One rule for "due now" and "booked", one rule for "renewed", one rule for "ends in the next 7 days". The pages named in the design ask them; the limits in the design name what stays.
- True words in Renew, Dues, "Send to their app"; no empty "Pay online" box for staff.

## Not in it

- **Later, needs a database change:** row 100. "Please pay" stays in the member's app after the desk took the cash.
- **Later, already approved in R-852:** "ended recently" as 45 days everywhere; "written off" for a cancelled plan; a one-week plan that starts tomorrow counted as ending; past days of the Fees due line after a cancel; "Every membership is fully paid" with an unpaid cancelled plan.
- **Batch 2:** the fees reminder that says "or on UPI" when the gym has no UPI ID.
- The entry machine keeps its own rule: it must close in the gap, and it does.
- The member app: it already treats a booked renewal as renewed.
- No new look. Nothing is left out for that reason.

## Capabilities

- desk-money (new): what the panel says about money owed, money taken and plans that end.
- receipt-message (one requirement added): "Other dues" on a WhatsApp receipt holds only money that is due.

## Impact

apps/dashboard: logic (membership, collections, ownerNumbers, audience, homeTiles, weekSummary, cameInToday, attendance, whatsapp, payments, a new appReach), branches/logic, assistant (answer, suggestions), pay/CollectOnline and a new pay/SendToApp, screens Today, Members, MemberDetail, Money, Receipt, Attendance, OwnerNumbers, SellMembershipSheet, hinglish, types, whatsNew. deploy/panel: helpArticles. docs/system-map.

## Gate

- Lane: Full (sums of money change)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Critic review: goldfish-critic, 23 Dec 2026: 10 findings, 7 of them block; all answered in review.md
- Preview: no: it changes the admin panel, not the Android app
- No new design: words, sums and one grey button state, in rows and text styles that are there today
- Needs his own yes later: the panel deploy
