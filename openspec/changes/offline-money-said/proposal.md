# Money taken with no internet and then refused is said where the desk looks

## Owner summary

**What goes wrong today.** The desk takes ₹2,000 with no internet. Later the server refuses that payment (for example: it is older than 31 days when the desk sends it, or it belongs to a sale that only the owner may save). This is rare. The money then shows only in the bar at the top. On "Dues", on the member's page and in "Collect payment", the member still owes the full amount, with no word about the ₹2,000. The desk can ask for the same money again.
A second fault: when the server refuses a NEW member, their ₹2,000 is still in this computer's totals, and "Sign out" waits for ever. After 30 days, or when the owner removes that member, the computer sends the plan and the money for a person who does not exist.

**What changes for you.**
1. On the member's page, in Dues, in "Collect payment" and in "Renew", a line says: "₹2,000 was taken on 23 Dec 2026 on this device, but it is not saved. Do not take it or type it in again. Ask the owner." Today, the bell and the member list show a short line with no amount.
2. A refused new member stays on the computer as long as money waits with them. It is never deleted by itself, that money is never sent for nobody, it is in no total, and "Sign out" works.
3. When the owner removes a refused new member from the computer, the question names the money: "Remove Asha Verma from this device for good? Their plan and ₹2,000 taken on 23 Dec 2026 will be gone too. They were never saved." "Clear offline copy" names it too.

**What does not change.** The refused money stays out of all totals. That was decided before: it is not saved, so it is not counted. Another device does not show the line, because it cannot know it.

**My view:** right to build now. It needs a day with no internet and a refusal, so it is rare, but then a member can pay twice. No new screen.

**Cost.** Rs 0. No database change. One panel deploy, on your yes.

## Mentor view

- Right problem: yes. Money in the hand that no list shows is the worst kind of money fault.
- Simpler way: only make the bar louder. Not enough: the desk collects on the member's page and in "Collect payment", which covers the bar.
- What not to build: taking the refused money off the dues by itself. The server refused it for a reason; often the due is already paid by another receipt, and then the member would look overpaid.
- Risk: the line shows only on the device that took the money. Other desks cannot know it. The words say "on this device".

## Root cause

**What people see:** the desk took money, the panel says that the member owes it.

**First stage that could have caught it: stage 2, the plan of the offline desk (step 3).** It decided that a refused payment shows in the bar and never in a total, and tested exactly that (offlineReview.test.ts, "not in the lists or totals; in the banner with the reason"). It did not ask what the desk sees on the screen where it asks for money. The review that added the 30-day clean-up thought of personal data only, and did not follow the member's plan and payment, which stand in the same list with the same member id.

**Why it was missed:** no rule. The plan listed where the money is NOT counted, and did not list each screen that shows the number without it.

**Type:** NUMBER-WITHOUT-ITS-EXCEPTION: a total leaves something out on purpose, and the screens that show the total do not say so. Second type inside it: DELETE-LEAVES-CHILDREN (a clean-up removes a parent and keeps its children).

**Fix to the stage, for the whole type:** a source test that lists each screen that ASKS for money (shows a due, sells, collects, or starts a fee message) and refuses one with no line or a written reason. It is code, not a rule, so it needs no yes.

**Proof on the old case:** the test is red on today's code for the seven places of design D2.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| A refused payment is never in dues, totals, lists or exports | offline desk step 3, review point 3 | Unchanged |
| Money is never dropped by itself | offline desk step 3 | Now also true for a refused new member |
| The bell never shows an amount | FeeDueCard.tsx line 9, approved design | The bell gets the short line with no amount |
| Personal details of a refused person leave the device after 30 days | offline desk review | Unchanged when no money or plan waits with them |
| Owner only: "Save as cancelled receipt", "Remove from this device" | offline desk review | Unchanged, plus the money in the question |

## What Changes

- One rule for "not saved"; the line on seven places; the clean-up keeps a member with money; removal takes the member's waiting things with it and says so; a guard in the send step.

## Out of scope

- The other desks do not hear about refused money on this device. That needs a server record of refusals; it is not in this batch.
- The full-disk protection is R-947 (panel-full-browser-warning).

## Capabilities

- offline-money (new): what the panel says about money that is not saved.

## Impact

apps/dashboard: data/cloud.ts, data/outbox.ts, ui/offline.tsx, ui/offlineContext.ts, store.tsx, auth/PeopleScreen.tsx, branches/BranchSwitch.tsx, screens Money, MemberDetail, Today, Members, FeeDueCard, CollectPaymentSheet, SellMembershipSheet; whatsNew.ts. deploy/panel: helpArticles.js. No database change.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Critic review: goldfish-critic, 23 Dec 2026: 16 findings, 8 of them block; all answered in review.md
- Preview: no: it changes the admin panel, not the Android app
- No new design: one line of text in the amber style that "Waiting to send" has today, under a name that is there today
- Needs his own yes later: the panel deploy
