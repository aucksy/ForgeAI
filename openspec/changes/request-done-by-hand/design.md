# Design: a request that the desk already did by hand

## How it works today (code facts, 23 Dec 2026, main 4a24c6cb9; read, not run)

- `apps/dashboard/src/crm/logic/planRequests.ts` `planRenewal`: "already done" only when a plan has `requestId` = the request's id. A plan sold on the member's page has another id.
- `ui/PlanRequestsCard.tsx` `approve()` uses the list and the records on this device. `needs.refresh(['plan'])` runs only after an answer.
- 0044 `owner_decide_plan_request`: "approved" needs a plan with that requestId (renew) or a note with the mark `app #<first 8>` (pause), else `NOT_DONE`. The same status given twice is answered with the row.
- 0054 `_push_note_plan_request`: approved = "Approved: your plan is renewed till <day>."; declined = "Your gym said no to your renewal request. Ask at the desk to know why."
- 0098 `_alert_done_plan_request` clears the bell when the status leaves "pending".
- 0126 `_staff_write_ok`: staff cannot change a plan's notes or last day. So Approve of a pause by staff is always refused by the server.
- Extra days given by hand are one text line at the end of the plan's notes: `+7 days (reason): 2026-12-31 -> 2027-01-07` (`data/local.ts` `extendMembership`, `appendNote`).

## Decisions

### D0 Which plan answers a renewal request (one rule, used by D1 to D4 and D8)

A plan ANSWERS a renewal request of the same gym and list id when ALL are true:
- it is a gym plan: `ptSessions` is missing or 0; not deleted; not cancelled;
- it was not imported: `importId` is missing or empty;
- `startsOn` is on or after the request's India day minus 7 days (the same guard as `_r950_joined` in 0147). So a plan that ran already and is only typed in now never answers it;
- `endsOn` is today or later (`_ist_today()`; the panel's `today`).

The plan must also be sold AFTER the request (she joined on Monday, asked on Thursday: Monday's plan is no answer). The server knows it by its own clock (0182, found in the build). The panel uses `createdAt` of the plan: at or after the request's time minus 1 hour, so a desk clock that is up to 1 hour slow changes nothing; a plan with no `createdAt` gives no question.

In SQL this is `_plan_answers_request(p_data jsonb, p_asked timestamptz) returns boolean`; in the panel the pure `answersRequest(m, r, today)`. A value that is missing or cannot be read gives false.

This rule is WIDE. It decides who gets the question (D4, D8, D10) and which plan the desk may name with "Yes, close the request" (D2). It does not let anything close by itself.

**The narrow rule (code review, 23 Dec 2026).** A request closes BY ITSELF (D1 the sale, D3 the clean-up, D9 the sample gym) only when the plan answers it AND it is the plan that was asked for (same plan id), or it runs 15 days or more (last day minus first day plus 1). So a one-day "Day pass" sold while she decides leaves her request for 3 months open: she is not told "Approved ... till today", and money that she paid online keeps its request. In SQL `_plan_closes_request(p_data jsonb, p_asked timestamptz, p_plan text)`; in the panel `planClosing(r, memberships, today)`. When a plan is sold again after a cancelled one (D1, step 4), "asked for" is the plan id that is on the request now (the plan sold first); when it does not match and is shorter than 15 days, the answer keeps the cancelled plan.

### D1 The server closes a renewal when a plan is saved (0182)

`_plan_request_done_by_sale()`: AFTER INSERT trigger on `crm_records`, `when (new.kind = 'membership')`, security definer, search_path public, pattern `_r950_joined` in 0147: every failure is a warning, the sale always goes on. In this order:
1. FIRST the pending 'renew' request of `new.gym_id` with `roster_id = new.data->>'memberId'`, `for update skip locked` (index gym_plan_requests_one_pending). None: go to 4. So an import of 1,000 plans costs 1,000 small index reads and nothing more.
2. The plan may close it (D0, the narrow rule), and no other gym plan of that member (not deleted, not cancelled, no pack) ends on the same day or later. Else return: the request stays pending.
3. Set status 'approved', decided_at now(), decided_by = `(select staff_id from gym_staff where gym_id = new.gym_id and staff_id::text = new.data->>'soldBy')`, decided_by_name = `soldByName` or 'Owner', membership_id, new_starts_on, new_ends_on, and `plan_id` and `plan_name` (first 120 characters) of the SOLD plan, so the member's app and the panel name the plan that was sold. The triggers of 0054 and 0098 tell the member and clear the bell.
4. No pending request: when the newest approved 'renew' request of that member was not seen yet (`seen_at` is null), points to a plan that is cancelled now, and the new plan may close it (D0, the narrow rule), write the new membership_id, days, plan_id and plan_name. The status does not change, so no second note goes out. (A wrong hand sale, cancelled and sold again.)

The plan of a normal Approve fires it too. The later call of `owner_decide_plan_request` then finds 'approved' and gives the same answer as today. A resend of the same push is an update, so it fires once.

### D2 "Approved" with a plan sold by hand (0182)

`owner_decide_plan_request`: same signature. Before copying it from 0044, run `git grep -n owner_decide_plan_request -- supabase/migrations`, because a later file can change a live function by a text swap. For 'renew' the plan is accepted when `requestId` = the request's id (as today), OR it answers the request (D0). It then also writes plan_id and plan_name as D1. A pause is unchanged.

### D3 One clean-up (0182)

Once, in the migration, for each pending 'renew' request of a gym that is NOT suspended (0044's guard would raise SUSPENDED and stop the whole file): when a plan may close it (D0, the narrow rule) and was sold after it (`createdAt` in milliseconds is a number and later than created_at), set it approved with the plan that ends last, as D1.
Every closed request gets decided_at = now(), an old one too (code review, 23 Dec 2026): `owner_plan_requests` hides answers older than 14 days, and `takenBackPays` would then tell the desk "taken back or declined. Give the money back" for a plan that was sold. So the desk sees these lines for 14 days.
A request older than 7 days also gets `seen_at` = now(), and its unsent row in `member_push_notes` is deleted in the same transaction: a member with an old request hears nothing and sees no old line. The live step runs between 10:00 and 19:00 India time and first counts them (a number only).

### D4 The question before a second sale (panel)

Pure `newerPlanFor(r, memberships, today)` in planRequests.ts: the plan that answers the request (D0) and has another requestId than the request; of several, the one that ends last. The 1 hour of D0 covers a slow desk clock.

"Approve" and "Decline" on a pending row, both kinds, in this order:
1. Send what waits on this desk and read the gym's records and the requests again (the store's `refresh()`, then `needs.refresh(['plan'])` awaited, which gives back the rows). No internet: the words of `failed`, nothing is sold. The row is no longer pending: nothing is sold, and the row says the existing line "Someone already answered this request. The list is up to date now."
2. Renewal, and `newerPlanFor` finds a plan: the row shows the question of the table "Words". For Approve: "Yes, close the request" calls `decidePlanRequest(key, r.id, 'approved', plan.id)`; "No, sell one more plan" runs today's Approve with `sellAnyway: true`. For Decline: the same "Yes", and "No, decline it" runs today's Decline.
3. None: today's Approve or Decline. The `SellMembershipInput` of Approve carries `forRequest: { id, createdAt }`.

`data/local.ts` `sellMembership`, INSIDE `this.update` and after the once-only check: when `forRequest` is given and `sellAnyway` is not, and `newerPlanFor` finds a plan, throw `AlreadyRenewedError(membership)` (exported from data/adapter.ts). `cloud.ts` runs the action again after it pulled another desk's save, so two desks at the same second cannot sell twice. The card catches that error and shows the same question. `forRequest` and `sellAnyway` are never written into the saved plan.

The server may refuse "Yes, close the request" with `NOT_DONE`: it has no 0182 yet, or, with 0182 live, it saved the plan before the request (this panel allows a slow clock of 1 hour, the server does not). For this button only (`closeErrorWords`), the row then says the words of the table "Words", the request stays open, and the row has its Approve and Decline again (code review, 23 Dec 2026: the old words said that the request must not be approved, as if it was not real). Approve then asks the same question first, and "No, sell one more plan" sells: a sale with no question stays impossible. A pause keeps the words of a failed Approve: its mark is saved, so a second tap closes it.

### D5 The question before a second pause (panel, no database part)

`extendMembership` (data/local.ts) stamps the plan: `extraDaysAt` (now, milliseconds) and `extraDays` (the number). Both are optional fields of Membership (types.ts).
Pure `handPauseFor(r, memberships)`: of the member's gym plans that are not cancelled and end on or after the first day of the pause, the newest with `extraDaysAt > r.createdAt` and no mark `app #` in its last "+N days" line. So the days are also found when the desk renewed after it gave them. A plan with no stamp (days given before this change): its LAST note line matches `^\+(\d+) days \(`, has no `app #`, and `updatedAt > r.createdAt`. It gives the plan and the number of days.

The question comes at Approve and at Decline, as D4. "Yes, close the request" runs the new store action `markPauseByHand(membershipId, requestId)` (adapter, local, cloud: one line `Pause given by hand (app #<first 8>)` added with `appendNote`; no change of days and no stamp; the same refusals for a cancelled or missing plan as `extendMembership`), then `decidePlanRequest(..., 'approved', plan.id)`: the server finds the mark. "No, add {n} more days" runs today's Approve.

Two desks on one pause (code review, 23 Dec 2026): `extendMembership`, INSIDE `this.update`, returns the plan unchanged when its notes already hold the mark of the request that the reason names (`markInReason`; the reason of an Approve ends in "(app #<first 8>)"). `cloud.ts` runs the action again after it pulled another desk's save, so the days are added once, also when the other desk tapped "Yes, close the request". This comes before the check for a later plan. Days given by hand have no mark and are always added.

Staff (`useCan()('freeze')` is false), a pending pause:
- `planFreeze` says `alreadyDone` (the owner added the days, the answer was lost): Approve stays, as it works for them today;
- `handPauseFor` finds days: no button, and the line "The owner gave extra days for this. Only the owner can close it.";
- else: no Approve, the line "Only the owner can approve a pause."; Decline stays.

### D6 The request goes from the list

- The desk that sold by hand: `ui/NeedsYou.tsx`, when a pending renewal row has a `newerPlanFor` in the snapshot, asks `refresh(['plan'])` once for that plan id.
- The other desks: today the plan list is read again only each 5 minutes or when a NEW alert comes (`logic/needsPoll.ts`). New: `partsToRead` gets `gone: readonly GymAlertKind[]`, the kinds of alerts that left the open list since the last look, and reads their part too. So the row goes at the next look, within 60 seconds.

### D7 The money of a request that a hand sale closed

- `pay/PaidOnline.tsx` `renewAsFee`: first the plan with `requestId` = the request that is not cancelled (code review, 23 Dec 2026: a cancelled one took the money), else the plan with the `membershipId` of the approved request row, when it is the same member's plan. The sweep (`pay/paidOnlineJob.tsx`) gets the rows of `needs.planRows` as a new value `approved: readonly { id; membershipId }[]`. So real money that was paid online for the request becomes the receipt of the hand-sold plan, or is listed as "more than due" when the desk took cash too.
- `SoldPlan` gets `totalP` (price + joining fee). In `renewDoneNote`, last part (no online money): `unpaidP === 0` as today; `0 < unpaidP < totalP` gives "{money} is still due: collect it at the desk."; else null, as today.

### D8 "Joined online" after a hand sale

Pure `soldSinceJoin(memberId, since, memberships, today)` in joinPay.ts: a plan of that member by the rule D0 with `since` in place of the request's time, whose requestId is not the one that `approveSale` would use. `since` = `Date.parse(pay.createdAt)` (it is text), else the enquiry's `createdAt`.
- `ui/JoinedOnlineCard.tsx` `approve()`, after `approveQuestion`: the member = `linked` or the list record with that phone; when a plan is found, `window.confirm` with the words of the table (the kind of question that `approveQuestion` has today). Cancel = "Nothing was saved.", as today.
- "Make member" (`MakeMemberFlow` in screens/Enquiries.tsx), when a plan is part of the save and the person is linked: the same question before the save.

### D9 The sample gym

`demo/demoServer.ts`: `owner_plan_requests` first closes each pending renewal with a `planClosing` (D0, the narrow rule) in the sample gym's records (approved, that plan, its name and days), so the demo shows the same thing.

### D10 A sale made offline that meets another plan

`data/outbox.ts` `replayRecords`, kind 'sale': the plan is saved as made, as today. When the server already has another gym plan of that member (not cancelled, no pack) whose days overlap it, the desk gets a note, in the way of the "paid too much" note there: the words of the table.

### Which other screens do the same job

| To-do | Also done by | What happens |
| --- | --- | --- |
| Renewal request | Any sale: member's page, member form, assistant, offline sale | Closes (D1) |
| Renewal request | A short plan that she did not ask for (day pass, under 15 days) | Stays open; Approve asks (D0) |
| Renewal request | Import, an old plan typed in | Stays open: it is not a renewal (D0) |
| Pause request | "Freeze / extra days", the friend reward, the assistant | Asks (D5) |
| Joined online, paid | Add member and sell by hand | Asks (D8); the row stays on Today until then: known limit |
| Joined online, not paid | The same | Asks at the save of a plan (D8) |
| "Ask the desk to add me" | Any first sale | Closes since 0167 |
| Check-in number to confirm | Typing the number on the member's page | Mostly stays open, by code read 23 Dec 2026. No save on the member's page closes `gym_phone_links` directly. One case does: the member also has an open "ask the desk" request and proved that same number in the app; then the save links them and closes both (supabase/migrations/0167_desk_ask.sql 431-486, through `_r950_link`, 0147_r950_front_desk.sql 143-159). Else it closes when the member proves the number in the app (0068_member_find_gym.sql 142-144, 0100_gym_added_you.sql 248-250) or the desk answers it (src/crm/ui/PhoneLinksCard.tsx 53-71; 0048_security_fixes.sql 242-267). A late answer sells nothing and adds no days, so no question is needed here |

## Words

| Where | Words |
| --- | --- |
| Renewal question | {name} already has a newer plan: {plan}, until {day}. Did this answer the request? |
| its buttons | Approve: Yes, close the request / No, sell one more plan. Decline: Yes, close the request / No, decline it |
| Pause question | {name}'s plan already got {n} extra days after this request. Was that this pause? (1 day: "1 extra day") |
| its buttons | Approve: Yes, close the request / No, add {n} more days (1 day: "No, add 1 more day"). Decline: Yes, close the request / No, decline it |
| "Yes, close the request" was refused (NOT_DONE, a renewal) | The request is still open. If the newer plan is the answer, do not press "Approve": it sells one more plan. |
| Pause, staff | Only the owner can approve a pause. |
| Pause, staff, days were given by hand | The owner gave extra days for this. Only the owner can close it. |
| Offline sale that meets another plan (D10) | {name} got two plans for the same days: one from this device without internet, and {plan}, until {day}. Open their page and cancel one if it is a mistake. |
| Part paid | {money} is still due: collect it at the desk. |
| Joined online question | {name} already has a plan that was sold at the desk: {plan}, until {day}. If you approve, they get one more plan. Do you want one more plan? |
| What's new (panel) | When you renew a member on their page, their renewal request from the app now closes by itself. If you already did what a request asks for, "Approve" asks you before it adds anything a second time. |
| Help article, "Requests from the app" (helpArticles.js, line 24) | add: If you renewed the member on their page, the request closes by itself. If you already gave the days of a pause by hand, Approve asks you first, so the days are not added twice. |

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Member with a pending renewal, app installed, any version | After the desk renews by hand: the "Approved" note and "Renewed: ..." in Shop, the same as after Approve | Tap "Got it", ask again later |
| Member with a pending renewal who left the app closed | The push note; the line when they open the app | The same |
| Member whose open request was only half paid by UPI ("I have paid") | The renewal as done; the desk still sees "Said paid by UPI" with Save payment or Done | Pay at the desk what is due |
| Owner, online | At Approve and at Decline, the question before a second sale or second pause; the request gone after a hand sale | Close, sell one more, add more days |
| Front desk staff, online | The renewal question, the same; a pause: "Only the owner can approve a pause." | Renewals; Decline |
| Owner or staff, no internet | The card is not refreshed; Approve needs the server, as today. A hand sale is kept on this desk and closes the request when it is sent | As today |
| Trainer | No such card, as today | Nothing |
| HQ | Nothing new | Nothing |
| A person looking at the sample gym | The same behaviour | The same |

## Other side

| Action and state | Who must know | What arrives, on which device | Sent from | How told | How fast |
| --- | --- | --- | --- | --- | --- |
| Desk renews by hand, member has an open request | Member | "Approved: your plan is renewed till <day>." on their phone; "Renewed: ..." in Shop | Panel on a computer or phone | Push, then the app | 10 seconds with the app closed or open |
| The same | The other desks and the owner | The request leaves Today, "Needs you" and the bell | Server | On the screen | 60 seconds (the next look of the panel); 5 seconds on the desk that sold |
| Desk with no internet renews by hand | Member | The same note, when that desk sends its waiting work | Panel | Push | 10 seconds after the desk is online again |
| Desk answers "Yes, close the request" (renewal) | Member | The same "Approved" note | Panel | Push | 10 seconds |
| Desk answers "Yes, close the request" (pause) | Member | "Approved: your plan is paused from <day> to <day>." | Panel | Push | 10 seconds |
| Desk sells a training pack only | Nobody: the request stays open | Nothing | Panel | None | 0 seconds: nothing changes |
| Desk cancels the hand-sold plan later | Member | The plan as cancelled in Shop, as today; the request stays closed, the member can ask again | Panel | In the app | 60 seconds after the app comes to the front |

## User states

| State | What must be true |
| --- | --- |
| New member, first plan | A request needs a list record; a first sale by hand closes a pending renewal in the same way |
| Active plan, asked for the same plan, desk sold another plan of 15 days or more | Closed; the words name the plan that was sold |
| Expired member | Closed by a plan that ends today or later |
| Plan on pause | A pause request stays open when a renewal closes; each kind on its own |
| Two desks at the same second | One sale; the second desk sees the question |
| Offline sale made before the request, sent after it | The server closes the request, because the saved plan is the newest |
| Request taken back by the member before the sale | Nothing to close |
| Many records (5,000 members, an import of 1,000 plans) | The trigger reads the pending request first, by its own index, and stops there for a member with none |
| Import with an open request | Stays open; the member hears nothing |
| A desk whose clock is 10 minutes slow | The same behaviour: up to 1 hour is allowed (D0) |
| Old panel, new database | The hand sale closes the request; Approve as today |
| New panel, old database | The question protects; the request can stay open |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| crm_records insert trigger | sale, import, offline sale, backup restore | still works: a sale, an import, an offline sale and a backup restore are saved also when the close fails | supabase/tests/0182_request_done_by_hand.sql |
| owner_decide_plan_request | Approve, Decline | still works: Approve and Decline from an old panel | supabase/tests/0044_plan_requests.sql, unchanged |
| gym_plan_requests update triggers | the member's note, the bell | still works: one note to the member and the bell cleared, never two | supabase/tests/0182_request_done_by_hand.sql |
| data/local.ts sellMembership | sell sheet, member form, assistant | still works: the sell sheet, the member form and the assistant sell as today | apps/dashboard/test/crm/requestDoneByHand.test.ts; e2e/r978-uat.spec.mjs; the assistant's execute test |
| PlanRequestsCard.tsx, renewPay.ts, PaidOnline.tsx, paidOnlineJob.tsx | online and UPI money of a renewal | still works: online and UPI money of a renewal | apps/dashboard/e2e/r950-renewpay-uat.spec.mjs; test/crm/renewPay.test.ts |
| JoinedOnlineCard.tsx approve | Approve and make member | still works: Approve and make member with no hand sale asks nothing new | apps/dashboard/e2e/joinpay-uat.spec.mjs |
| NeedsYou.tsx, needsPoll.ts | the badge, the bell, "See request" | still works: the badge, the bell and "See request" of a plan request | apps/dashboard/e2e/r1124-see-request.spec.mjs |
| demoServer.ts | the sample gym | still works: the sample gym's requests can be approved and declined | the demo server test in apps/dashboard/test/crm |
| helpArticles.js, whatsNew.ts | help pages, What's new | still works: the help pages and What's new | deploy/panel/helpArticles.test.mjs; apps/dashboard/test/crm/whatsNew.test.ts |

## Sources of truth and refresh

The plan rows (`crm_records`) and `gym_plan_requests` on the server. The panel reads requests each 5 minutes, when a new alert comes, after an answer, and now also after a hand sale, when an alert leaves the list, and before Approve or Decline. A retry after a lost answer finds the request already 'approved' and shows it.

## Order of going live, and the way back

First 0182, then the panel; the panel also works before 0182. Undo: drop trigger `crm_records_plan_request_done` and its function, and run `owner_decide_plan_request` of 0044 again. Closed requests stay closed.

## Known limits, accepted

- Extra days given before this change and then a second note line: no stamp, so the question may not come. Then Approve works as today.
- A panel tab that was opened before the deploy keeps the old behaviour until it is loaded again.
- Joined online: after a hand sale the row stays on Today until somebody taps it.
- Free days for another reason, given after the request, also bring the question. The desk answers "No, add {n} more days".

## Android and iPhone

No change in the member app. Both phones get the same note and the same line that they get today after Approve.
