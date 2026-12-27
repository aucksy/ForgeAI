# Money that waits on one device has a way out (change id: unsent-money-has-a-way-out, card R-1363)

Built on the gym panel of the evening of 27 Dec 2026 (eb1fc6497). Read in the code only. Nothing live was read.

## Mentor view

- **Right problem: yes, but only the part that is left.** The audit group A-18 has 5 finds. Three are live since 24 and 25 Dec 2026 (R-1183 and R-1207): refused money is said on every page that asks for money, a refused new member keeps the money, and "Remove from this device" names the receipt. This plan builds the other two, and one button.
- **Simpler way:** only change the words of the "Remove" box. Not enough: the owner forgets, and the phone that holds the money then says nothing.
- **What not to build:** a list on the server of what each phone still holds. A phone without internet cannot tell it, so the list would be wrong exactly when it matters.
- **Risk:** the sign-in page says that something waits on this device. It says how many payments, never a name or a sum, because anybody can look at a signed-out screen.
- **My recommendation:** build. It is small, needs no database step, and no new screen.

## Owner summary

**What goes wrong today.**
1. Ravi works at the desk. He takes ₹2,000 on his phone with no internet. Next day he leaves, and you remove him. His phone still holds the ₹2,000. Nobody is told: not you, not Ravi.
2. MettleUp has paused a gym. The bar says "Internet is back. Sending 3 saved on this device…" for days. Nothing is sent, and nobody can sign out or open another branch, because both wait for "All sent".
3. A payment is refused because another device took the money too. The bar says "Ask the owner to check this member", and there is no button to that member.

**What changes for you.**
1. The boxes "Remove Ravi?" and "Sign Ravi out everywhere?" say one line more: ask him first to open the panel with internet, if he took payments without internet.
2. A device that is signed out, and still holds something, says so on the sign-in page: "1 payment taken on this device is not in the gym's records yet. Ask the gym owner to sign in here once, with internet, and to sign out again after it is sent." It also says to sign out again after that, so nobody keeps your sign-in.
3. You have two branches, and the money waits for the other one? After you sign in, a line names that branch, with a button to open it.
4. The bar says why things wait: MettleUp paused the gym. Then you can sign out or open another branch; what waits stays on the device.
5. A refused payment or plan has the button "Open their page".

The same words for "your plan has run out" are ready for later. No gym can be in that state now, because that switch is off.

**What does not change.** Refused money stays out of all totals. Nothing is sent, removed or cancelled by itself.

**Cost.** Rs 0. No database step, no app release. One panel deploy, on your yes.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Owner | All five | Open the member's page, sign in on the other device, open the other branch |
| Front desk and trainers (one role in the panel) | 2, 4 and 5 | Open the member's page, tell the owner |
| Removed person | 2, under "You no longer have access to this gym" | Hand the device to the owner |
| Member, HQ | Nothing | Nothing |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The owner removes a person | The owner, before the tap | The line in the box | At once |
| A device loses its sign-in and holds something | Whoever holds it | The line on the sign-in page | When the page opens |
| The owner signs in there | Every desk | The payment goes to the records, as today | Seconds |

## Root cause

- **What was missed:** the plan of the offline desk said where waiting things are KEPT ("the next sign-in to the same gym on this device sends it"), and not who TELLS a person to sign in there.
- **First stage that could have caught it:** the plan, table "each state of the user": the state "signed out, with something waiting" was not in it.
- **Type:** STATE-WITH-NO-WAY-OUT (something waits, and no screen says what ends the wait).
- **Fix for the type:** one test holds the list of reasons why a thing can wait, and each reason must have words and a next step (tasks 1.4). A new reason with no words is red.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| Refused money is never in dues, totals, lists or exports | offline desk step 3, R-1183 | Unchanged |
| "Save as cancelled receipt", "Remove from this device", "Try sending again" | offline desk review | Unchanged |
| A person cannot sign out, and cannot open another branch, over unsent things | PeopleScreen `blocked`; BranchSwitch | Kept, with one exception: when MettleUp paused the gym (or its plan ran out) nothing can be sent for days, so both are allowed. The things stay on the device, and the sign-in page and the branch line now say so |
| A removed person reads "You no longer have access to this gym. Talk to the gym owner." | UAT U-A14 | Unchanged; the new line stands under it |

## Out of scope

- Receipts for cash in a gym that is read-only because it did not pay (find FN-L5-server-database-2-03). The switch for this (PLAN_GATE_ON) is off, so no gym is in this state. If such a gym may still save receipts is a decision about price: it goes to Aakash before that switch is ever turned on. The same for one new member who waits in "basic" and holds up the receipts behind them.
- The words of each refusal.

## Impact

apps/dashboard: auth/PeopleScreen.tsx, branches/BranchSwitch.tsx, branches/AllBranches.tsx, branches/BranchesCard.tsx, branches/OtherBranchHere.tsx (new), data/outbox.ts, data/cloud.ts, ui/offline.tsx, ui/offlineContext.ts, ui/Welcome.tsx, CrmApp.tsx, lang/hinglish.ts, logic/whatsNew.ts; deploy/panel/helpArticles.js. No database step.

## Gate

- Lane: Full
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: 27 Dec 2026, fresh reviewer, 10 points, all answered in review.md
- No new design: lines of text and one button in the bar, the box and the sign-in page that exist, in their style
- Needs his own yes later: the panel deploy
