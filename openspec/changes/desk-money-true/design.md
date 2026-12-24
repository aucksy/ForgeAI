# Design: the desk reads the true money

Code facts: read on branch notes/desk-money-words (aa2848692), 23 Dec 2026; read, not run. All paths are under `apps/dashboard/src/crm/` unless they start with another folder. All seven items were checked again in the code and are still true.

**Where the lines move.** The numbers in this file are of aa2848692. request-done-by-hand (R-1182), offline-money-said (R-1183) and F484 land first. Search the named function. After R-1183: Money.tsx +1 from line 879 and +2 from 910; Members.tsx +2 at the amounts; MemberDetail.tsx +2 from 582; Today.tsx +2 from 397 and +5 from 517; SellMembershipSheet.tsx +1 from 45 and +3 from 911; whatsapp.ts +5 from 120; types.ts +7 from 229. After F484: whatsapp.ts from 272 on; Receipt.tsx (`send` in place of `waHref`).

## Root cause for each item

| Item | Where | Cause |
| --- | --- | --- |
| 1 Renew says "Nothing due" | ui/forms/SellMembershipSheet.tsx:721-731 | `balanceP` is this sale only (total minus received). The older plans of the member are never read |
| 2 Booked plans counted as owed | logic/membership.ts:206 `outstandingForMember`; read by Today.tsx:121 and 135, Members.tsx:214 and 228, whatsapp.ts:127, weekSummary.ts:47; and ownerNumbers.ts `owedListOn`, which does not drop the "upcoming" group | Only `lateMembers` (collections.ts:448) leaves them out |
| 3 "Payment saved." on Dues | ui/screens/Money.tsx:940 | The receipt that `onCollected` gives is not used; MemberDetail.tsx:850 uses it |
| 4 "Sent. They see it" | pay/CollectOnline.tsx:226-236 | `makeRequest` answers when the request is stored. Nobody asks if the app reaches the member |
| 5 Empty "Pay online" box | pay/CollectOnline.tsx:125 | Only `quietWhenEmpty` hides it, and the two money sheets do not pass it. The one line inside is for the owner |
| 6 Renewed after a gap = ending | logic/membership.ts `coverageEndsOn` allows a gap of one day only; `buildMemberView`, audience.ts:61, homeTiles.ts `endsWithin`, whatsapp.ts:128 | No page knows about the later plan |
| 7 8 days or 7 days | 0 to 7 in audience.ts:61; 0 to 6 in weekSummary.ts:59 and branches/logic.ts:194 and 265 | Two hand-made copies of the rule |

## Decisions

### D1 "Due now" and "booked": one rule in logic/membership.ts

- `owedSince(m, today)`: the plan's `startsOn`; but when the plan has not started (`startsOn > today`) and its `dueOn` is a real day that is today or earlier, `dueOn`. Read `m.dueOn` directly with `isValidDateISO`; do not import feeDue.ts (it imports this file).
- `isBooked(m, today)`: `owedSince(m, today) > today`.
- `dueNowForMember(memberships, payments, today)`: the sum of `unpaidForMembership` of plans that are chased (`isChased`) and not booked. PT packs count, as today.
- `MemberView` (types.ts) gets `dueNowP: Paise`, made in `buildMemberView`. `outstandingP` stays the total.
- `bookedP(v: Pick<MemberView, 'outstandingP' | 'dueNowP'>): Paise` = `Math.max(0, v.outstandingP - v.dueNowP)`. It is the only place that takes one from the other. Every screen that shows booked money calls it, so no screen reads `outstandingP` for that.
- `bookedForMember(memberships, payments, today)` = `bookedP({ outstandingP: outstandingForMember(memberships, payments), dueNowP: dueNowForMember(memberships, payments, today) })`, for a place with no view (Renew).
- `receiptDueP(membershipId: string | null, memberships, payments, today)`: the unpaid amount of that plan, started or not (0 when it is cancelled, not in the list, or the id is null), plus `dueNowForMember` of the member's other plans. For the WhatsApp receipt and the Saved screen.

A started plan with a pay-by day in the future stays due, as today.

### D2 The dues ledger follows D1

`duesLedger` (collections.ts): `ageDays = diffDays(owedSince(membership, today), today)`. So the group "upcoming" means exactly "booked", and a booked plan whose pay-by day passed 3 days ago is 3 days old, in "Up to 30 days". `lateMembers` needs no change: the Money badge, the Dues tab and All branches follow by themselves.
`owedListOn` (ownerNumbers.ts) returns `lateMembers(...)` of the same filtered lists in place of `duesByMember(duesLedger(...))`. Its tile, its line, its list, its Excel file and the assistant follow. The booked money enters the line on the day it becomes due.
In OwnerNumbers.tsx the Excel column "Owed since" uses `owedSince(t.membership, w.to)` in place of `startsOn`.
`AGING_LABEL.upcoming` becomes "Booked, not started" (the owner's words), so one thing has one name.

### D3 Each place that says what is owed

| Place | Reads now | Reads after | Booked money |
| --- | --- | --- | --- |
| Today: "Fees due" tile, number of members | outstandingP | dueNowP | in the sub line, when more than 0 |
| Today: "Money to collect" | outstandingP | dueNowP | not as money; with an empty list and booked money of any member the title is "Nothing to collect now" (Words) |
| Today: "Came in today…" (logic/cameInToday.ts) | outstandingP | dueNowP | no |
| Today: Monday summary (logic/weekSummary.ts) | outstandingP | dueNowP | no |
| Members: "Has dues" count, list, amount in the row and in the card, "WhatsApp all" | outstandingP | dueNowP | no |
| Visits (Attendance.tsx:566, 627, 628) | outstandingP | dueNowP | no |
| Member's page: "Dues" tile | outstandingP | dueNowP | in the same tile (Words) |
| Member's page: "Collect payment" button | outstandingP | unchanged: a member may pay early | - |
| Collect payment: "due in total" and the plan list | all unpaid plans | dueNowP is "due in total"; the list still holds every unpaid plan (code review, 24 Dec 2026) | "₹1,500 booked, not started" after it and on its plan in the list |
| Member's page: the plan's own card | "₹1,500 due" | "booked, not started", in grey, for a booked plan (code review, 24 Dec 2026) | the same words |
| Dues page: "Collect" on a row | the plan that starts first | the first plan of that row, so a booked row opens its booked plan (code review, 24 Dec 2026) | - |
| WhatsApp receipt from the receipt page (Receipt.tsx, `send`: `stillDueP` for `receiptMessage` and for F484's `receiptLinkMessage`) | outstandingP | `receiptDueP(payment.membershipId, …)` | only of the plan on this receipt |
| Saved screen and joined note (MemberDetail.tsx:422 and 485, the prop `stillDueP`; their WhatsApp receipt too) | outstandingP | `receiptDueP(joined.done?.sold?.membership.id ?? null, …)` | only of the plan just sold |
| Printed receipt and F484's receipt page (receiptDoc.ts) | the plan | unchanged: it speaks of its own plan only | - |
| Renew and the member form | nothing | D7 | its own row |
| WhatsApp "Fees reminder" (logic/whatsapp.ts: `messageKindsFor`; the English and the Hindi text; the amount in the UPI link) | outstandingP | dueNowP | no |
| Your numbers "Fees due" | duesByMember | D2 | no |
| Dues page: "Total due", rows, filters | all plans | D4 | its own tile, as today, and under the amount in the row |
| All branches "Fees due" | lateMembers | unchanged, follows D2 | no |
| Assistant: "who owes" list (answer.ts:410) | outstandingP | dueNowP | no |
| Assistant: one member (answer.ts:650) | outstandingP | "Owes" = dueNowP, shown as today to staff only when more than 0 | its own row when more than 0 |
| Assistant: "who owes" for one member (answer.ts, `whoOwes`) | owedListOn | follows D2 | its own row "Booked, not started" when more than 0, as on the member card |
| Assistant: "Record a payment" (answer.ts:659) | outstandingP | dueNowP, and all of it only when nothing is due now: the draft is for one plan and refused the sum of two (code review, 24 Dec 2026) | - |
| Assistant: the draft of "Record a payment" (plan.ts) | owedListOn | `duesByMember(duesLedger(…))`, every unpaid plan, so a member with only a booked plan can still pay early | - |
| Assistant: today's idea "Fees due" | owedListOn | follows D2 | no |
| Excel of the Dues page | all rows of the list | the column "Amount due (INR)" is "Unpaid (INR)", and a booked row has no days due (code review, 24 Dec 2026) | yes, its own group |
| demo/showcase.ts:280 | outstandingP | dueNowP | - |

**The receipt.** `receiptMessage` and `receiptLinkMessage` take `stillDueP` and work out "Other dues" as `stillDueP` minus this plan's unpaid amount. So only the number that goes in changes: whatsapp.ts, memberJourney.ts and JoinedNote.tsx keep their code for receipts. "Other dues" and the amount in the UPI lines then hold no booked money of another plan. F484's design (D10, line 4: "When other plans have money due") stays true with this rule.
In Receipt.tsx and MemberDetail.tsx pass the memberships and payments of that member from the snapshot. `allMemberViews` leaves Receipt.tsx when nothing else there uses it.

### D4 The Dues page agrees with Today, row by row

`MemberDueRow` (collections.ts) gets `dueNowP` (the sum of its terms that are not in the group "upcoming") and `bookedP` (`bookedP({ outstandingP: totalP, dueNowP })`). `totalP` stays.
New pure function in collections.ts: `duesLines(people: readonly MemberDueRow[], pick: AgingBucket | 'all'): DuesLine[]`, with `DuesLine = { member, terms, payTerms, amountP, alsoBookedP, booked, ageDays, bucket }`:
- `pick` = "upcoming": each person with `bookedP` > 0, also one who owes on a started plan too. A booked line.
- else: each person of 'all', or whose `bucket` is `pick`. With `dueNowP` > 0 a due line, else a booked line.
- Due line: `terms` all; `payTerms` the terms that are not "upcoming"; `amountP` = `dueNowP`; `alsoBookedP` = `bookedP`; `booked` false; `ageDays` = `oldestAgeDays`; `bucket` of the person.
- Booked line: `terms` and `payTerms` only the "upcoming" ones; `amountP` = `bookedP`; `alsoBookedP` 0; `booked` true; `ageDays` the highest of these terms; `bucket` "upcoming".
The rule stays in collections.ts: test/crm/r692.test.ts refuses the text `bucket !== 'upcoming'` in any other file.

In `Dues` (Money.tsx) `people` = `duesLines(allPeople, bucket)`; phone card and table row both read it:
- Amount: `amountP`, in the warning colour for a due line and in `color.inkSecondary` for a booked line. Under it, when `alsoBookedP` > 0, one small line (12 px, `color.inkSecondary`): "Booked, not started: {amount}". So 1,000 due and 1,500 booked says ₹1,000, with ₹1,500 under it; "Has dues" says ₹1,000 too.
- "Due for", the pill and the count of memberships read `ageDays`, `bucket` and `terms`; "Pay by" reads `payTerms`.
- "Total due" = the sum of `amountP` of the lines that are not booked; amber only when more than 0. Its sub line counts these lines ("{n} members"; with a filter "{n} of {all} members shown", where {all} counts the people with `dueNowP` > 0). When the shown lines hold booked money (`alsoBookedP`, or `amountP` of a booked line), the sub line adds it (Words). So the number that is tapped on Today is the number on the page.
- With the filter "Booked, not started", the tile "Total due" is not drawn. The tile "Booked, not started" that stands there already is the sum of every booked row, which is what the list shows. So one name stands on one tile, and the two can never differ.
- Chips: "All" counts all people; an age group as today; "Booked, not started" counts the people with `bookedP` > 0.
- The line "A member with more than one unpaid membership is listed once…" keeps its exact text. When a person has both `dueNowP` and `bookedP` above 0, a second `<p>` in the same style follows it (Words).
- Excel: one row for each term of the lines, as today. With the booked filter these are the booked terms only.
- `ageLabel` (972) says "Not due yet" and `dueForWords` (979) says "not due yet" in place of "Not started yet".

### D5 "Renewed": one rule in logic/membership.ts

- `nextBookedStart(terms, coversUntil)`: the earliest `startsOn` later than `coversUntil` of a plan that is not cancelled; null when `coversUntil` is null or there is none. The terms are `gymTerms(...)`, so a PT pack never counts as the renewal of a gym plan. There is no limit on the length of the gap (the same as in the member app).
- `MemberView` gets `renewsOn: DateISO | null` = that day; null for a pass member.
- `coversUntil` and `daysRemaining` do not change: the last day is still the last day.
- `state`: with `renewsOn`, a member is 'active' and never 'expiring'. So `needsAttentionToday`, the menu badge (CrmApp.tsx:215), Today "Talk to these members" and the "Expiring" chip follow by themselves.
- `endingSoon` (audience.ts), `endsWithin` (homeTiles.ts) and the 'ending' line of `messageKindsFor` (whatsapp.ts:128) answer no when `renewsOn` is set.
- `renewalsDue` (ownerNumbers.ts): a plan `t` is also renewed when another gym plan `o` has `o.startsOn > today` and `o.endsOn > t.endsOn`. A member who came back after a gap in the past stays in a list of past days, as today.
- `atRiskList` (attendance.ts:602) leaves out members who end within 7 days, because the renewal list has them. With a booked renewal they are not on that list any more, so they are judged like everybody else.
- In the gap itself nothing changes: the member is "Upcoming" and the page says "Starts in N days".
- The plan may be unpaid. It still counts as renewed; its money is "booked".

### D6 "Ends in the next 7 days": one rule

The rule is `endingSoon(view)` in audience.ts: 0 to 7 days from today. The tiles, the state "Expiring", Messages, the assistant and "Your numbers" use 0 to 7 already, so the two copies change, not the seven others. weekSummary.ts uses `!v.member.archived && endingSoon(v)`; branches/logic.ts uses `endingSoon` in both places. The words "this week" become "in the next 7 days" (Words), because 8 days is not a week. The assistant's request text ("…whose plan ends this week") is a command it understands and does not change.

### D7 The older due in the sale

`useSale` (SellMembershipSheet.tsx) gives two numbers, from `memberships` (this member's, saved ones only) and the payments of that member:
- `otherDueP` = `dueNowForMember(memberships, payments, today)`;
- `otherBookedP` = `bookedForMember(memberships, payments, today)`.
Both are 0 for a new person. The sale is not saved yet, so they are always "the other plans".
`SalePaymentFields`, in the place of lines 721 to 731, when `totalP` is not null:
- both 0: exactly as today.
- one of them > 0: the row of this plan with the new label ("Still due on this plan" with the amount, or "This plan is paid in full" with no words on the right; none for a plan of ₹0). Then, when `otherDueP` > 0, the row "Still due on their other plans" with the amount in the amber style of "Still due", and the hint line. Then, when `otherBookedP` > 0, the row "Booked, not started" with the amount, same sizes, in `color.inkSecondary`, with no hint.
"Check and save" of Renew gets one more `CheckRow` (testId `r978-check-other-due`) when `otherDueP` > 0, and one (testId `r978-check-other-booked`, label "Booked, not started") when `otherBookedP` > 0, both with no "Change".
The member form (MemberFormSheet.tsx) uses the same `SalePaymentFields`, so it follows for a person who is on the list already. It is not edited.

### D8 One line for a saved payment

`savedPaymentWords(p)` in logic/payments.ts, with the two sentences that MemberDetail.tsx:850 has today. MemberDetail.tsx and Money.tsx both use it.

### D9 "Send to their app"

The server (0105, 0121) reaches the person that it remembers for a proven number, not the first name. The panel has this rule already: `autoWishIds(views, appMembers)` in logic/autoWish.ts. Do not write it a second time.
`appReach(memberId, views, appMembers)` in the new logic/appReach.ts, pure; `views` = `memberViews` of the store (members not archived):
- `'maybe'` when `appMembers` is null (still loading, or not read);
- `'yes'` when `autoWishIds(views, appMembers)` has `memberId`;
- else `'no'`.
'no' has more than one cause: no app, a number that is not proven, a number that two members share with nobody remembered, an archived member. So the line does not say "does not have the app"; it says that this cannot reach them, which is true in each case.
New component pay/SendToApp.tsx holds the button, the line under it, and the "Sent" line. CollectOnline renders it only when `serverOn && !provider && kind === 'fee' && payRef && upiId`, so the app list is read only when it is needed (`useAppMembers` of shop/AppMembers.tsx). The button shows while `shown === 'none'` and nothing was sent, as today.
- 'no': the button is `disabled`, with the line of the table under it. Nothing is sent.
- 'yes': as today, today's words.
- 'maybe': the button works; after it, the words with "If".
The answer is fixed at the tap: the words do not change when the list is read again.

### D10 The "Pay online" box

In CollectOnline, before the box: `const canPayHere = Boolean(upiId) || Boolean(provider && p.payRef); if (!canPayHere && (p.quietWhenEmpty || !canManage)) return null;`. The owner keeps the line with "Open payments".

## Words

English is exact. {…} is filled in. The last column is for lang/hinglish.ts; "English only" = that screen has no Hinglish today.

| Where | English | Hinglish |
| --- | --- | --- |
| Today, "Fees due" sub, with booked money, 1 member | 1 member. Booked, not started: {amount} | 1 member. Book hua, shuru nahi hua: {amount} |
| the same, else | {n} members. Booked, not started: {amount} | {n} members. Book hua, shuru nahi hua: {amount} |
| Today, "Money to collect", empty list, with booked money (title; the text under it stays "No member has dues.") | Nothing to collect now | Abhi kuch lena baaki nahi |
| Today, one plan | 1 plan ends in the next 7 days | Agle 7 din mein 1 plan khatam ho raha hai |
| Today, more | {n} plans end in the next 7 days | Agle 7 din mein {n} plan khatam ho rahe hain |
| Monday summary | Plans ending in the next 7 days: {n} | English only |
| Assistant idea | Plans ending in the next 7 days: {n} | Agle 7 din mein khatam hone wale plans: {n} |
| Assistant week card, row label | Plans ending in the next 7 days | English only (the label beside it is) |
| Assistant, one member, row label | Booked, not started | English only |
| Assistant, one member, new row, label "Plan" | Renewed, starts {day} | Renew ho gaya, {day} se shuru |
| Member's page, "Dues" tile: due and booked | value: the due amount; sub: Still to pay. Booked, not started: {amount} | English only |
| the same: only booked | value: the booked amount, no colour; sub: Booked, not started | English only |
| the same: only due, or nothing | as today | as today |
| Member's page, plan line, after "(in 2 days)" | · renewed, starts {day} | English only |
| Members, second line of the plan end (table), and in the card in place of "ends in 2 days" | Renewed, starts {day} | Renew ho gaya, {day} se shuru |
| Dues page: the group (tile, filter, tag, Excel) | Booked, not started | English only |
| Dues page, "Total due" sub, with booked money | today's sub, then: . Booked, not started: {amount} | English only |
| Dues page, under the amount of a row | Booked, not started: {amount} | English only |
| Dues page, second line under the filters | Their booked plan is also in "Booked, not started". | English only |
| Dues page, "Due for" of a booked row: table; phone | Not due yet; not due yet | English only |
| Renew, this plan, paid | This plan is paid in full | Is plan ka poora pay ho gaya |
| Renew, this plan, part paid | Still due on this plan | Is plan par abhi baaki |
| Renew, other plans (form, and "Check and save") | Still due on their other plans | Unke doosre plans par abhi baaki |
| Renew, booked plans (form, and "Check and save") | Booked, not started | Book hua, shuru nahi hua |
| Renew, hint under "Still due on their other plans" | To take this money, save this plan first. Then tap "Collect payment" on their page. | Yeh paisa lene ke liye pehle yeh plan save karein. Phir unke page par "Collect payment" dabayein. |
| Dues and member's page, payment saved | Payment saved. Receipt {no}. | English only |
| the same, no internet | Payment saved on this device. Receipt {no}. It goes online when the internet is back. | English only |
| Send to their app, 'no' | This cannot reach {name} in the MettleUp app. Show the UPI QR, or take the payment here. | Yeh {name} tak MettleUp app mein nahi pahunch sakta. UPI QR dikhayein, ya payment yahin lein. |
| Sent, 'yes' | today's words | today's words |
| Sent, 'maybe' | Sent. If {name} has the MettleUp app, they see it under My membership. Tap Save payment when the money shows. | Bhej diya. Agar {name} ke paas MettleUp app hai, to unhe yeh My membership mein dikhega. Paisa dikhe tab Save payment dabayein. |
| {name} in these lines | the first name (`greetingName`); "This member" when empty | "This member" is "yeh member" in Hinglish |

The old Hinglish lines "1 plan ends this week", "{n} plans end this week" and "Plans ending this week: {n}" go, because test/crm/hinglish.test.ts refuses a line that no screen uses.

What's new for gyms (pending entry `pending-desk-money-true`):
1. "Fees due" no longer counts a plan that has not started. This is also true in "Your numbers" and in the Monday summary, so these numbers can go down. The money is not lost.
2. Today and Dues now show that money apart, as "Booked, not started". It counts as due when the plan starts, or on its pay-by day. (go: "Open Dues", /money/dues)
3. When you renew a member who still owes money on another plan, the form now shows that amount before you save.
4. A member who already bought their next plan no longer shows as expiring, also when the new plan starts some days later.

**Help** (deploy/panel/helpArticles.js). There is almost no room: the brief counts 44,897 of 45,000 letters for all text and 8,988 of 9,000 for HQ's admin list, with all waiting work in (measured on 23 Dec: 44,173 and 8,948 on the F484 branch alone). Count again before the edit. That list takes every name in double quotes, so the new words have no double quotes. No new quoted name, no new title. Each edit starts from the text as F484 leaves it:

| Article | Old words | New words | Letters |
| --- | --- | --- | --- |
| money-and-receipts | Open Money. It has two tabs. | Open Money. | -17 |
| the same | Pick the period at the top, or search by receipt number, name or mobile. Tap a receipt number to open the printable receipt, then tap | Pick the period, or search by receipt number, name or mobile. Tap a receipt number to open it, then tap | -30 |
| the same | "Dues" shows who has dues and how long each amount has been due. | "Dues" shows who owes, and for how long. | -24 |
| the same, after "Tap "Collect" to take a payment." | (nothing) | Money for a plan that has not started shows apart until its first day, or its pay-by day. | +90 |
| the same | A wrong payment can be undone with "Cancel receipt". The amount goes back into the member's dues. | "Cancel receipt" undoes a wrong payment and puts the amount back in dues. | -24 |
| renew-or-take-payment | (it shows only when money is due) | (it shows while money is unpaid) | -1 |

Together: 6 letters less. There is no help line about "Expiring": What's new says it, and there is no room.

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Owner | Everything above | Everything |
| Front desk staff | No totals, as today; "Nothing to collect now" when only booked money is left, with no amount. The older due in Renew, the receipt number, "Has dues" by the new rule, no empty box | Collect, renew, send |
| Trainer | Nothing new | As today |
| Member who owes on a started plan | The same reminder as today | Pay |
| Member with only a booked plan | The desk's WhatsApp offers no "Fees reminder" until the plan starts or the pay-by day comes. The app's own reminder is not changed: it comes 3 days before the pay-by day by default, then on the day, and 3 and 7 days after (apps/mobile/src/shop/autoReminders.ts:58), unless the gym changed it | Pay early at the desk |
| HQ | Nothing | Nothing |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
| --- | --- | --- | --- | --- |
| Desk sends a request, member has the app | Member | "Please pay" under My membership, as today | Push when it is on, as today | 60 seconds |
| Desk opens "Collect payment" for a member whom the app cannot reach | Desk | Grey button and the line | On the screen | 2 seconds after the list is read |
| Desk collects on Dues, another desk is open | The other desk | The due is gone | The panel's normal refresh | As today, not changed |
| A booked plan starts | Owner, desk | The money is in "Fees due" and "Has dues" | On the screen | At the first look of that day |
| A booked plan has a pay-by day | Member | The app's own fee reminder, as today | A pop-up of the app, when it is on | 3 days before that day by default |
| Desk sends a receipt on WhatsApp | Member | "Other dues" and the UPI amount hold no booked money of other plans | WhatsApp, when the desk taps send | At once |

## Edge cases

States that do not apply: signed out, unverified, join request pending, app killed mid-step, second phone. The panel reads the gym's records and has no such state here.

| State | What must be true |
| --- | --- |
| No internet | All sums come from the records on this device. "Send to their app" needs the internet, as today. The payment line says "on this device" |
| App list not read, or slow | 'maybe': the desk is not stopped and not promised anything |
| Pass member with an old unpaid plan | It is due now, as today; never "renewed", never "ending" |
| Part payment on a booked plan | Only the rest is booked |
| Booked plan, pay-by day in 5 days | Booked. On that day it is due, 0 days old; the bell rings on the same day |
| Booked plan with no pay-by day (older sale) | Due from its start |
| Cancelled plan | Never due, never booked, never a renewal |
| Booked renewal is cancelled | The member is "Expiring" again at once |
| Two plans, one started and one booked | The page shows both parts; "Has dues" lists the member with the due part only |
| PT pack unpaid | Due from its start, as a plan. It never makes a gym plan "renewed" |
| Archived member who owes | Counted, as today |
| New person in the member form | No row for other plans |
| Part payment on a booked plan, receipt sent | The receipt says what is left on that plan, and the UPI lines ask for it |
| Every unpaid plan is booked | Today: "Nothing to collect now". Dues: "Total due ₹0", "0 members" and the booked money |
| A renewal that starts today or the day after the last day | As today: "renewed till <day>" |
| Gym with a payment company | "Send to their app" does not show, as today |
| Member with no mobile number, an archived member, a shared number with nobody remembered | 'no': the grey button and the line |
| App member with another first name, number proven | 'yes': the server does not ask for the name |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow |
| --- | --- | --- | --- |
| logic/membership.ts | the entry machine (it has its own copy) | still works: a normal member's state, days left and cover | test/crm/membership.test.ts; test/crm/machines/entryMachineAdmin.test.ts |
| logic/collections.ts | Money badge, Dues tab, All branches | still works: the Money badge and archived members who owe | test/crm/collections.test.ts; test/crm/branches.test.ts; e2e/dues.spec.mjs |
| logic/ownerNumbers.ts | Your numbers, assistant | still works: Your numbers and the assistant without booked plans | test/crm/ownerNumbers.test.ts; test/crm/assistant |
| logic/audience.ts, homeTiles.ts | Messages, assistant, tiles | still works: Messages and the assistant reach members who really end | test/crm/audience.test.ts; test/crm/homeTiles.test.ts; e2e/messages.spec.mjs |
| logic/whatsapp.ts | WhatsApp sheet, WhatsApp all | still works: the fees reminder of a started plan | test/crm/whatsapp.test.ts; test/crm/launchFixes.test.ts |
| logic/attendance.ts | Losing the habit | still works: Losing the habit leaves out members who end | test/crm/audience.test.ts; test/crm/attendance.test.ts |
| Receipt.tsx, the prop stillDueP in MemberDetail.tsx | receipt page, Saved screen, joined note | still works: the WhatsApp receipt, the Saved screen and the joined note say this plan and other due plans | test/crm/f455ReceiptPlan.test.ts; test/crm/f484ReceiptLink.test.ts; e2e/f455-receipt.spec.mjs; e2e/f484-receipt-link.spec.mjs |
| SalePaymentFields | Renew, member form | still works: Renew and the member form with no older due | test/crm/r978Parity.test.ts; e2e/owner-sell.spec.mjs; e2e/r978-uat.spec.mjs |
| logic/autoWish.ts (read only) | birthday wishes | still works: birthday wishes; the file is not edited | test/crm/assistant/awayIdea.test.ts |
| CollectOnline.tsx | Collect payment, Renew, Shop order | still works: Collect payment, Renew and a Shop order with the UPI QR or a payment link | test/crm/pay.test.ts; e2e/pay-uat.spec.mjs |
| Money.tsx, MemberDetail.tsx | receipts, Excel | still works: collecting on the member's page, receipts and Excel | e2e/money.spec.mjs; e2e/offline3.spec.mjs |
| passes | pass members | still works: a pass member is never ending | test/crm/passMembers.test.ts; e2e/pass.spec.mjs |
| hinglish.ts, whatsNew.ts, helpArticles.js | the Hinglish panel, What's new, help pages | still works: Hinglish, What's new and the help pages | test/crm/hinglish.test.ts; test/crm/whatsNew.test.ts; deploy/panel/helpArticles.test.mjs |

## Other work in the same files (all land first; this change is built on top)

| Work | Shared files | How this change stays out of the way |
| --- | --- | --- |
| request-done-by-hand (notes/money-batch-1) | types.ts, lang/hinglish.ts, whatsNew.ts, helpArticles.js | types.ts: it adds to Membership, this adds to MemberView. MemberFormSheet.tsx, CrmApp.tsx, planRequests.ts are not edited here. Words: new lines at the end of their group |
| offline-money-said (notes/offline-money) | Money.tsx, MemberDetail.tsx, Today.tsx, Members.tsx, SellMembershipSheet.tsx, whatsNew.ts, helpArticles.js | It adds a line of its own; this changes numbers and words in lines that are there. CollectPaymentSheet.tsx, ui/offline.tsx and FeeDueCard.tsx are not edited here. Its source test looks for files that read `outstandingP` or `unpaidP`: task 1.1 adds `dueNowP`, `otherDueP` and `receiptDueP` to that test, or it would go blind. Its `HeldMoneyLine` and `HeldMoneyMark` stay in every row that is rewritten here (Dues has 2, Today 3, Members 2) |
| F484 (lab/f484-design) | logic/whatsapp.ts, hinglish.ts, whatsNew.ts, helpArticles.js | It adds `receiptLinkMessage`; in whatsapp.ts this touches only the fees reminder and `messageKindsFor`. In Receipt.tsx this changes one line, the value of `stillDueP` in `send`. JoinedNote.tsx, ReceiptSend.tsx and memberJourney.ts are not edited here. It rewrites the help article on Money; the help edit here starts from its text |

## Sources of truth and refresh

The gym's records on this device (as today), read again by the panel's normal refresh. App members: `listAppMembers`, read when "Send to their app" is on the screen, then each minute. Nothing is written in a new way.

## Known limits, accepted

- "Has the app" is not "saw it": a member with pop-ups off sees the request only when they open the app.
- "Renewals due" (ownerNumbers.ts `renewalsDue`) still lists a plan that has not started when its last day is inside the days that are picked. That is a true ending, and the owner chose it for a short plan (R-852, Q5).
- "Business growth" and the assistant keep their own rule: a new plan more than 15 days after the last day is "Did not renew" (businessGrowth.ts:44 and 222). A change for booked plans only would say "renewed" now and "did not renew" once the plan starts, so it is not a safe small fix.
- "Plans ending in 7 days" (All branches) and "Plans ending within 7 days" (Messages) keep their words. They hold the same count, 0 to 7 days.
- The help line "Approve adds the renewal fee to their dues" (Today page article) stays; for a plan that starts later, that fee is booked first.
- An open panel tab keeps the old numbers until it is loaded again.
- "Fees due" on past days of the trend line drops the booked plans too, so the line is even.

## Way back

Put the panel version before this one live again. No data changes.

## Android and iPhone

No change in the member app. The panel is the same on Android, iPhone and computer.
