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

### D1 The server closes a renewal when a plan is saved (0182)

`_plan_request_done_by_sale()`: AFTER INSERT trigger on `crm_records`, `when (new.kind = 'membership')`, security definer, search_path public, pattern `_r950_joined` in 0147: every failure is a warning, the sale always goes on. It returns at once when:
- the row is deleted or cancelled, or is a training pack (`ptSessions` is a number above 0);
- the plan ends before today (`_ist_today()`);
- another gym plan of that member, not deleted, not cancelled, not a pack, ends on the same day or later. So an old plan typed in later never closes a request.

Else it takes the pending 'renew' request of that gym with `roster_id` = the plan's memberId, `for update skip locked`, and sets: status 'approved', decided_at now(), decided_by = `soldBy` when it is the id of a staff member of this gym (else null), decided_by_name = `soldByName` or 'Owner', membership_id, new_starts_on, new_ends_on. The triggers of 0054 and 0098 then tell the member and clear the bell.

The plan of a normal Approve fires it too. The later call of `owner_decide_plan_request` then finds 'approved' and gives the same answer as today. A resend of the same push is an update, so it fires once.

### D2 "Approved" with a plan sold by hand (0182)

`owner_decide_plan_request`: same signature. Before copying it from 0044, run `git grep -n owner_decide_plan_request -- supabase/migrations`, because a later file can change a live function by a text swap. For 'renew' the plan is accepted when `requestId` = the request's id (as today), OR all of these: not a pack, ends today or later, and its `createdAt` (milliseconds) is later than the request's created_at minus 5 minutes. A pause is unchanged.

### D3 One clean-up (0182)

Once, in the migration: each pending 'renew' request whose member has a plan that passes D2's second rule, and ends later than each older plan, is set 'approved' with the plan that ends last. The live step first counts them (a number only). The member gets the "Approved" note.

### D4 The question before a second sale (panel)

Pure `newerPlanFor(r, memberships, today)` in planRequests.ts: the member's gym plan that is not cancelled, has another requestId than the request, ends today or later, and has `createdAt > r.createdAt - 5 minutes`; of several, the one that ends last. Null when there is none.

"Approve" on a renewal:
1. `newerPlanFor` finds a plan: nothing is sold; the row shows the question of the table "Words" and the two buttons. The first ("Yes, close the request") calls `decidePlanRequest(key, r.id, 'approved', plan.id)`. The second runs today's Approve with `sellAnyway: true`.
2. None: today's Approve. Its `SellMembershipInput` carries `requestAt: r.createdAt`.

`data/local.ts` `sellMembership`, INSIDE `this.update` and after the once-only check: when `requestAt` is given and `sellAnyway` is not, and `newerPlanFor` finds a plan, throw `AlreadyRenewedError(membership)` (exported from data/adapter.ts). `cloud.ts` runs the action again after it pulled another desk's save, so two desks at the same second cannot sell twice. The card catches that error and shows the same question.

Server without 0182: "Yes, close the request" gets `NOT_DONE`. For this button only, the row then says the words of the table and keeps the request open.

### D5 The question before a second pause (panel, no database part)

Pure `handPauseFor(r, memberships)`: the plan of `planToPause`; its LAST note line matches `^\+(\d+) days \(` and has no `app #`; and `updatedAt > r.createdAt - 5 minutes`. It gives the plan and the number of days.

"Approve" on a pause: when it finds one, the row shows the question. "Yes, close the request" runs the new store action `markPauseByHand(membershipId, requestId)` (adapter, local, cloud: one line `Pause given by hand (app #<first 8>)` added with `appendNote`; no change of days; the same refusals for a cancelled or missing plan as `extendMembership`), then today's `decidePlanRequest(..., 'approved', plan.id)`: the server finds the mark. "No, add {n} more days" runs today's Approve.

Staff (`useCan()('freeze')` is false): a pending pause has no Approve button and no question; the line of the table shows; Decline stays.

### D6 The request goes from the list at once

`ui/NeedsYou.tsx`: when a pending renewal row has a `newerPlanFor` in the snapshot, ask `refresh(['plan'])` once for that plan id. So the desk that sold by hand sees the request go in seconds, not after a minute.

### D7 The line under an answered renewal

`SoldPlan` gets `totalP` (price + joining fee). In `renewDoneNote`, last part (no online money): `unpaidP === 0` as today; `0 < unpaidP < totalP` gives "{money} is still due: collect it at the desk."; else null, as today.

### D8 "Approve and make member" after a hand sale

Pure `soldSinceJoin(memberId, pay, memberships, today)` in joinPay.ts: a gym plan of that member, not cancelled, ending today or later, sold after `pay.createdAt - 5 minutes`, whose requestId is not the one `approveSale` would use. In JoinedOnlineCard `approve()`, after `approveQuestion`: the member = `linked` or the list record with that phone; when a plan is found, `window.confirm` with the words of the table (the same kind of question as `approveQuestion` has today). Cancel = "Nothing was saved.", as today. If `JoinPay` has no created time, use the enquiry's `createdAt`.

### D9 The sample gym

`demo/demoServer.ts`: `owner_plan_requests` first closes each pending renewal with a `newerPlanFor` in the sample gym's records (approved, that plan, its days), so the demo shows the same thing.

## Words

| Where | Words |
| --- | --- |
| Renewal question | {name} already has a newer plan: {plan}, until {day}. Did this answer the request? |
| its buttons | Yes, close the request / No, sell one more plan |
| Pause question | {name}'s plan already got {n} extra days after this request. Was that this pause? (1 day: "1 extra day") |
| its buttons | Yes, close the request / No, add {n} more days (1 day: "No, add 1 more day") |
| Server without 0182 | {name} already has a newer plan, so do not approve this request. You can leave it open. |
| Pause, staff | Only the owner can approve a pause. |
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
| Owner, online | The question before a second sale or second pause; the request gone after a hand sale | Close, sell one more, add more days |
| Front desk staff, online | The renewal question, the same; a pause: "Only the owner can approve a pause." | Renewals; Decline |
| Owner or staff, no internet | The card is not refreshed; Approve needs the server, as today. A hand sale is kept on this desk and closes the request when it is sent | As today |
| Trainer | No such card, as today | Nothing |
| HQ | Nothing new | Nothing |
| A person looking at the sample gym | The same behaviour | The same |

## Other side

| Action and state | Who must know | What arrives, on which device | Sent from | How told | How fast |
| --- | --- | --- | --- | --- | --- |
| Desk renews by hand, member has an open request | Member | "Approved: your plan is renewed till <day>." on their phone; "Renewed: ..." in Shop | Panel on a computer or phone | Push, then the app | 10 seconds with the app closed or open |
| The same | The other desks and the owner | The request leaves Today, "Needs you" and the bell | Server | On the screen | 60 seconds; 5 seconds on the desk that sold |
| Desk with no internet renews by hand | Member | The same note, when that desk sends its waiting work | Panel | Push | 10 seconds after the desk is online again |
| Desk answers "Yes, close the request" (renewal) | Member | The same "Approved" note | Panel | Push | 10 seconds |
| Desk answers "Yes, close the request" (pause) | Member | "Approved: your plan is paused from <day> to <day>." | Panel | Push | 10 seconds |
| Desk sells a training pack only | Nobody: the request stays open | Nothing | Panel | None | 0 seconds: nothing changes |
| Desk cancels the hand-sold plan later | Member | The plan as cancelled in Shop, as today; the request stays closed, the member can ask again | Panel | In the app | 60 seconds after the app comes to the front |

## User states

| State | What must be true |
| --- | --- |
| New member, first plan | A request needs a list record; a first sale by hand closes a pending renewal in the same way |
| Active plan, asked for the same plan, desk sold another plan | Closed; the words name the plan that was sold |
| Expired member | Closed by a plan that ends today or later |
| Plan on pause | A pause request stays open when a renewal closes; each kind on its own |
| Two desks at the same second | One sale; the second desk sees the question |
| Offline sale made before the request, sent after it | The server closes the request, because the saved plan is the newest |
| Request taken back by the member before the sale | Nothing to close |
| Many records (5,000 members) | The trigger reads one member's plans only, by the gym and kind index |
| Old panel, new database | The hand sale closes the request; Approve as today |
| New panel, old database | The question protects; the request can stay open |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| crm_records insert trigger | sale, import, offline sale, backup restore | still works: a sale, an import, an offline sale and a backup restore are saved also when the close fails | supabase/tests/0182_request_done_by_hand.sql |
| owner_decide_plan_request | Approve, Decline | still works: Approve and Decline from an old panel | supabase/tests/0044_plan_requests.sql, unchanged |
| gym_plan_requests update triggers | the member's note, the bell | still works: one note to the member and the bell cleared, never two | supabase/tests/0182_request_done_by_hand.sql |
| data/local.ts sellMembership | sell sheet, member form, assistant | still works: the sell sheet, the member form and the assistant sell as today | apps/dashboard/test/crm/requestDoneByHand.test.ts; e2e/r978-uat.spec.mjs; the assistant's execute test |
| PlanRequestsCard.tsx, renewPay.ts | online and UPI money of a renewal | still works: online and UPI money of a renewal | apps/dashboard/e2e/r950-renewpay-uat.spec.mjs; test/crm/renewPay.test.ts |
| JoinedOnlineCard.tsx approve | Approve and make member | still works: Approve and make member with no hand sale asks nothing new | apps/dashboard/e2e/joinpay-uat.spec.mjs |
| NeedsYou.tsx | the badge, the bell, "See request" | still works: the badge, the bell and "See request" of a plan request | apps/dashboard/e2e/r1124-see-request.spec.mjs |
| demoServer.ts | the sample gym | still works: the sample gym's requests can be approved and declined | the demo server test in apps/dashboard/test/crm |
| helpArticles.js, whatsNew.ts | help pages, What's new | still works: the help pages and What's new | deploy/panel/helpArticles.test.mjs; apps/dashboard/test/crm/whatsNew.test.ts |

## Sources of truth and refresh

The plan rows (`crm_records`) and `gym_plan_requests` on the server. The panel reads requests each minute, after an answer, and now after a hand sale. A retry after a lost answer finds the request already 'approved' and shows it.

## Order of going live, and the way back

First 0182, then the panel; the panel also works before 0182. Undo: drop trigger `crm_records_plan_request_done` and its function, and run `owner_decide_plan_request` of 0044 again. Closed requests stay closed.

## Known limits, accepted

- Extra days given by hand and then a second note line: `handPauseFor` looks only at the last line, so the question may not come. Then Approve works as today.
- Free days for another reason, given after the request, also bring the question. The desk answers "No, add {n} more days".

## Android and iPhone

No change in the member app. Both phones get the same note and the same line that they get today after Approve.
