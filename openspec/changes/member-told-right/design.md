# Design: member-told-right

Panel paths are under apps/dashboard/src/crm/ unless another folder is named. Line numbers are of commit 30cae7b7e (24 Dec 2026); search the named function. Tests, types and builds run in GitHub Actions only. Made-up people only.

## D0. Each fault, read again in the newest code

| No | Still there? | Proof |
| --- | --- | --- |
| 1 | Open | The newest text of `member_membership` is 0055 plus counted text swaps (0103, 0104, 0121, 0147, 0150, 0161, 0167). None touches the three plan reads: 0055:101-112 takes the running sale with the latest end, 0055:115-124 the next sale of any kind, 0055:126-131 the latest end of any kind. The app plans its reminders from that answer: apps/mobile/src/shop/autoReminders.ts:391-401 (`!m.next` holds them back, `cur.endsOn` sets the day), membership.ts:262-277, planEnds.ts:15. The panel has the right rule: logic/pt.ts `gymTerms`. |
| 2 | Mostly gone, a small part open | Gone: ui/forms/CollectPaymentSheet.tsx:162 calls `settleForDesk` before each save, deploy/panel/pay.js:1221 closes the request, and `mine` (pay.js:1346) shows only open and paid ones; deploy/hq/payFeed.js:98 hands over only open ones. The line in the list (0073:251-257) is only the words of the pop-up. Open: pay/useDeskPay.ts:88-99 gives up without a second try (no internet, no answer, payment state not read yet), and ui/screens/MemberDetail.tsx:881 cancels a plan without closing its request. |
| 3 | Open | logic/sendQueue.ts keeps "done" in one browser. ui/WhatsAppSheet.tsx:111 writes nothing down; its queue (line 128) forgets when it closes. ui/screens/Today.tsx (`PersonRow`) and ui/screens/Attendance.tsx:941 are plain links. |
| 4 | Part open | Repaired by R-608: the birthday row of `MessageNudges`. Open: its ending row, the words "Remind them this week" (Today.tsx:313) and "Send a wish" (Today.tsx:350), and the page behind the buttons: shop/MessagesSection.tsx:196 takes the whole group. |
| 5 | Open | 0042:35-46 is the only text of `_message_quiet`: any kind, and every message counts. 0191 changed only `_push_job_message`. |

## D1. The database step: supabase/migrations/0196_member_told_right.sql

Header in the form of 0191: what, why, "NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file", "Needs no part of 0191 or 0192", the test, the undo. The whole file is one transaction: `begin;`, `set local lock_timeout = '3s';`, `lock table public.crm_records in share row exclusive mode;` (saves wait, reading goes on; so the triggers come with `create or replace trigger`, never with `drop trigger`, which blocks reading too), ..., `notify pgrst, 'reload schema';`, `commit;`. It can run twice. Order in the file: the table of D1c, then its trigger function and the two triggers on crm_records, then the rest. A desk save takes crm_records before gyms, and the new table's link takes gyms, so the lock line stands before the table. 0198 (R-1251) also changes `_message_quiet`: 0196 first, then 0198; when 0196 ever runs again after 0198, run 0198 again. Paste it at a quiet hour, not near the nightly jobs (`hq_purge_qa_gyms` and `hq_delete_gym` write gyms first); when it stops at the 3 seconds or says "deadlock detected", nothing was changed: run it again.

### D1a. The plan in the member's answer

```sql
-- A sale with training sessions in it is a pack (the panel's isPtMembership).
create or replace function public._is_pack(p_data jsonb) returns boolean
  language sql immutable set search_path = public as $$
  select coalesce(p_data->>'ptSessions', '') ~ '^0*[1-9][0-9]{0,3}$'
$$;

-- The sessions of the running pack, beside a running gym plan. The oldest pack with sessions left; else the newest.
create or replace function public._with_running_pack(p_gym uuid, p_roster text, p_day text, p_cur jsonb) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare pk jsonb;
begin
  if p_cur is null or public._is_pack(p_cur) then return p_cur; end if;
  select jsonb_build_object('ptSessions', x.total, 'ptUsed', x.used, 'trainer', x.trainer, 'packStartsOn', x.starts) into pk
    from (select case when public._is_pack(r.data) then (r.data->>'ptSessions')::int end as total,
                 case when jsonb_typeof(r.data->'ptLog') = 'array' then jsonb_array_length(r.data->'ptLog') else 0 end as used,
                 nullif(btrim(coalesce(r.data->>'trainer', '')), '') as trainer,
                 r.data->>'startsOn' as starts
            from public.crm_records r
           where r.gym_id = p_gym and r.kind = 'membership' and not r.deleted
             and r.data->>'memberId' = p_roster
             and coalesce(r.data->>'cancelled', 'false') <> 'true'
             and public._is_pack(r.data)
             and r.data->>'startsOn' <= p_day and r.data->>'endsOn' >= p_day) x
   order by (x.used < x.total) desc, case when x.used < x.total then x.starts end asc, x.starts desc
   limit 1;
  return p_cur || coalesce(pk, '{}'::jsonb);
end $$;
```
Revoke both from public, anon, authenticated.

Then one `do` block in the way of 0167:197-233 (its own `pg_temp.swap`, which stops with an error when the count is wrong), skipped when the live text already has `_with_running_pack`. Never write the whole function again: the seven older swaps would be lost. Four swaps, each found exactly 1 time:

| Old text | New text |
| --- | --- |
| `order by r.data->>'endsOn' desc` | `order by public._is_extra_pack(g.gym_id, roster.id, day, r.data), r.data->>'endsOn' desc` |
| `and r.data->>'startsOn' > day` | `and case when cur is null or public._is_pack(cur) or not public._is_pack(r.data) then r.data->>'startsOn' > day else r.data->>'endsOn' > cur->>'endsOn' end` |
| `order by r.data->>'startsOn'` | `order by case when cur is null or public._is_pack(cur) or not public._is_pack(r.data) then null else r.data->>'endsOn' end desc nulls first, r.data->>'startsOn'` |
| `pass := public._pass_company(roster.data);` | `if nxt->>'startsOn' <= day and public._iso_day(cur->>'endsOn') is not null then nxt := nxt \|\| jsonb_build_object('startsOn', to_char(public._iso_day(cur->>'endsOn') + 1, 'YYYY-MM-DD')); end if; cur := public._with_running_pack(g.gym_id, roster.id, day, cur); pass := public._pass_company(roster.data);` |

In the file, `\|\|` in this table is the plain SQL sign for joining.

- **An extra pack (`_is_extra_pack`, code review find 6).** A pack goes behind the gym plan only when a gym plan without training runs today AND one also ran on the pack's first day: then it was sold on top of a plan. "Annual + PT 48" (200 days left) that started with no gym plan running was the member's own plan, so "Zumba monthly" (30 days) sold on top of it later does not hide it. Among the others the one that ends last wins, as the live function does today. When the rule cannot tell (the older gym plan was never written down, or was cancelled), the answer is that of today. The panel's own `gymTerms` still judges such a member by "Zumba monthly", as today.
- **The next plan (`next`), with no guess.** No saved field tells a combined plan ("Quarterly + PT") from an extra pack. So beside a running gym plan the last day decides: a pack that ENDS after the gym plan's last day is `next`, also when it runs already; a pack that ends on or before that day is only an extra. A pack that runs already gets the day after the gym plan as its first day in `next` (swap 4), so the app says "Next: Quarterly + PT, from" that day.
- Each app version is silent when there is a `next`: no "Renew" (shop/membership.ts:267), no Workout card (shop/planEnds.ts:16), no plan reminder (shop/autoReminders.ts:393). The end of gym Plus follows `next.endsOn` (plan/memberPlan.ts:156).
- Swap 3: a booked gym plan goes ahead of a pack; of two packs that end later, the one that ends last, so gym Plus is never shorter than today. When no gym plan runs, the order is today's (the first to start).
- `cur->>'endsOn'` is never null when `cur` is there, because the reading compares it with today. A day that is not a real YYYY-MM-DD day gives null from `_iso_day` (0018:48), and swap 4 then changes nothing; a plain `::date` would make the whole answer fail.

| Case | Today | After |
| --- | --- | --- |
| Gym plan only | The plan, "Renew", reminders | The same |
| Gym plan and a pack that ends inside it | The gym plan, no sessions; a booked pack stops the reminder | The gym plan with the sessions; the reminder comes |
| Gym plan and a running pack that ends later | The pack as the plan, with the wrong last day; no reminder before the gym plan ends | The gym plan, its right last day, the sessions, "Next: PT 12"; no app reminder, so the desk list keeps her |
| Combined plan started early over a plain plan | The combined plan | The old plan, "Next: Quarterly + PT" from the day after; no "Renew" |
| Combined over combined (no plain plan runs) | The one that ends last | The same |
| Combined plan booked from the day after a plain plan | The plain plan, Next: the combined one | The same |
| A small gym plan sold on top of a long plan with training that started with no gym plan running | The long plan, its sessions | The same |
| The same, but the long plan started before the old gym plan ended: "Monthly" to 30 April, "Quarterly + PT" from 25 April to 24 July, "Zumba monthly" from 10 May | "Quarterly + PT" to 24 July | "Zumba monthly" to 9 June, the sessions, "Next: Quarterly + PT" (accepted, see below) |
| The pack runs on over a renewal of the gym plan | The pack | The new gym plan, the sessions, Next: the pack |
| Two packs, no gym plan | The pack that ends last | The same |
| Two packs beside a gym plan | The pack that ends last | The gym plan, the sessions of the oldest pack with sessions left; Next: the pack that ends last, if it ends after the gym plan |
| Gym plan ended, a pack runs | The pack | The same |
| A gym plan booked for later | Next: the gym plan | The same, also when a pack ends later |
| A pack booked inside the plan that ends later | Next: the pack, its own first day | The same |

In no row does a member who paid read "Renew", and gym Plus is never shorter.
- **Accepted: one row is less good than today** (code review 2, A3). A renewal with training that was started a few days early looks the same in the data as an extra pack. When a small gym plan is sold after it, the app names the small one first and the renewal as "Next". No money and no day is lost, the sessions still show, and when the small plan ends the renewal is the plan again. Row 28 of the test holds it.
- **The last ended plan (`lastEndedOn`) does not change.** It is read only when nothing runs. The app showed the pack as the plan until its last day, so that day is the right "ended" day, and the 7 days of gym Plus after it stay.
- The answer keeps its shape, so each app version reads it. `packStartsOn` is new and today's apps ignore it.
- `member_auto_reminders` and `member_ask_trainer` read this answer and do not change.
- Known and accepted: the app sends "Personal training running low" once for each start day of the current plan (autoReminders.ts:415, key `pt:` and `cur.startsOn`). With a gym plan as the current plan, a second pack inside the same gym plan gets no second one. This reminder is off by default. The linked second change uses `packStartsOn` in that key. Accepted too: the reminder may come once more for a pack that was reminded already, because `cur.startsOn` changes from the pack's first day to the gym plan's when 0196 goes live.

### D1b. The calm rule

`create or replace function public._message_quiet()`: 0042's text with two counts in place of one, over the same rows:
- `n_all` = `count(*)`, as today. `n_wide` = `count(*) filter (where not (to_group and recipients = 1))`.
- The last line: 'closed' is quiet when `n_all >= 10`; a note to one member when `n_all >= 2`; every other message when `n_wide >= 2`. The 10 can be reached with timed messages that were written on earlier days (`owner_send_message` counts the day of writing). The panel's words (`calmNudge`) follow the same 10.

**Accepted (code review find 2): one member can get up to 4 ordinary pop-ups a day, not 2:** two notes to that member alone, and after them two messages to everybody. The reason: a note to one person must not silence an announcement for all the others. The automatic message to a challenge with one single winner is such a note too. "Gym closed" comes on top.

So a note to one member goes by today's rule (from the 3rd message of the day it is silent), and only stops using up the day for the others. The trigger, the job trigger (0191's text) and `owner_send_message` do not change. `recipients` is written with the message, before the names of the group (0042:116-120), so the count is right in the same step.

### D1c. Who opened WhatsApp

```sql
create table if not exists public.gym_message_marks (
  mark_id   bigint generated always as identity primary key,
  gym_id    uuid not null references public.gyms(gym_id) on delete cascade,
  member_id text not null check (length(member_id) between 1 and 64),
  kind      text not null check (kind in ('fees','ending','ended','birthday','welcome','away','anniversary','other')),
  by_name   text check (length(by_name) <= 40),
  once      text not null check (once ~ '^[A-Za-z0-9_-]{8,64}$'),
  at        timestamptz not null default now(),  -- when WhatsApp was opened
  made_at   timestamptz not null default now(),  -- when this line was written; the limit and the clean-up count on it
  unique (gym_id, once)
);
create index if not exists gym_message_marks_gym on public.gym_message_marks(gym_id, at desc);
create index if not exists gym_message_marks_member on public.gym_message_marks(gym_id, member_id);
create index if not exists gym_message_marks_made on public.gym_message_marks(gym_id, made_at);
alter table public.gym_message_marks enable row level security;
revoke all on public.gym_message_marks from public, anon, authenticated;
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('gym_message_marks', 'age', 'made_at', 7, null, null)
  on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column, keep_days = excluded.keep_days;
```
- `desk_mark_message(p_key text, p_member text, p_kind text, p_once text, p_ago_s int default 0) returns jsonb`, plpgsql volatile security definer, `search_path = public`. `g := public._owner_gym(p_key)` (any live key of the gym: owner, desk, trainer, old owner key; else BAD_KEY). `INVALID` for a wrong kind or once. A member that is not on this gym's list (crm_records, kind 'member', not deleted) gives `{"ok": false}`. At 3000 lines of this gym with `made_at` in the last 24 hours it also gives `{"ok": false}`. Else insert with `by_name = left(btrim((public._staff(p_key)).name), 40)` (null for the old owner key), `at = now() - make_interval(secs => least(greatest(coalesce(p_ago_s, 0), 0), 259200))`, `on conflict (gym_id, once) do nothing`, and `{"ok": true}`.
- `desk_message_marks(p_key text) returns jsonb`, stable: the newest line for each member of the last 3 days (`distinct on (member_id) ... order by member_id, at desc, mark_id desc`), as `[{"memberId","kind","at" (milliseconds),"byName"}]`, `[]` when none. `made_at` is never in an answer.
- Revoke both from public, grant execute to anon and authenticated (as `owner_auto_reminders`). Add both names to `anon_ok` in supabase/tests/security.sql.
- `_message_marks_member_gone()`, a trigger function, no grants: deletes the lines of that gym and member. Two triggers on crm_records: `after update` `when (new.kind = 'member' and new.deleted and not old.deleted)`, and `after delete` `when (old.kind = 'member')`. So each way to erase a member takes the lines too.
- The lines hold a list id, a name of the staff and a kind. No number, no words of the message, no amount. They show for 3 days and are deleted after 7. The nightly copy takes every public table without a list of names, so these lines are in it.

### D1d. The way back
In the header of the file: run the four swaps the other way round; run 0042's `_message_quiet` again; drop the two triggers, the three functions of D1c, the table, and its keep_rules row; drop the three helpers of D1a. Nothing else reads them. Without the functions the panel is as before.

## D2. A request that must still be closed

New logic/feeAsks.ts (pure, the store is handed in, as logic/sendQueue.ts). Store key `forgeai.feeAsks.<gymId>`, a list of `{ ref, at, last? }`, one for each plan, at most 500 (the newest), each call in `try` with a `console.warn`; a list in memory does the same work when the store is blocked.
- `noteFeeAsk(ref, now)`, `dropFeeAsk`, `readFeeAsks`. A second note for the same plan keeps the first `at` (a second press on Save gives back the first receipt, which is older than that press); a note older than 30 days is replaced, and one from later than now (the clock was ahead). The time of a second note is kept as `last`: a try that began before it does not forget the note (`finishFeeAsk`).
- **Accepted: a clock that was wrong and is corrected between the cash and the late try.** Example: the desk's clock is 2 hours ahead, it takes cash at 10:00 and writes 12:00 on the note and on the payment; the clock is corrected; the late try at 10:05 finds the payment (12:00 is not before 12:00), but the age is then 1 second in place of 5 minutes. So a request that another desk made in these 5 minutes, for no more than is left, is closed too, and that desk sends it again. Nobody pays twice.
- **Accepted: another desk's clock runs ahead** (code review 2, A4). The age counts from the newest payment, and that payment carries the clock of the desk that saved it. Example: desk A has a note from 10:00. Desk B's clock is 10 minutes ahead; at 10:05 it takes a part of the fee in cash and writes 10:15 on it. At 10:07 a desk sends a new, right request for the rest. Desk A tries at 10:08: the payment seems to come from later than now, so the age is 1 second, and the request of 10:07 is closed too. The desk sends it again. Nobody pays twice.
- `feeAskStep(item, snapshot, now, waitingIds)` gives `{ step, agoS, leftP, waitsFrom }`. A payment that still waits on this device (`waitingIds`) is not counted, neither for the step nor for `leftP`: the server can still refuse it. When one payment is saved and a second one waits, the request is closed for the first and the note stays with the time of the second (`waitsFrom`). Matching payment: not voided, `membershipId === ref`, `createdAt >= at`. First 'close': the plan is not in the records, is cancelled, or has a matching payment. Then 'drop': `at` is older than 30 days. Else 'wait'.
- `agoS = Math.max(1, Math.ceil((now - from) / 1000))`, where `from` is the `createdAt` of the newest matching payment, or `at` when there is none.
- `leftP` = what is unpaid on the plan now: 0 when the plan is cancelled or not in the records (`unpaidForMembership` does not look at `cancelled`), else `unpaidForMembership(plan, snapshot.payments)`.

pay/useDeskPay.ts:
- `useBeforeDeskMoney` (its work is the plain function `beforeDeskMoney`): for kind 'fee' with a key and a ref, when the payment state is not known or the call throws, `noteFeeAsk(ref, now)` and then null, as today. The state is not known before the first answer, with no internet (`OFFLINE`) and after a server error (`FAILED`): `payStateKnown`. When online payments are known to be off for the gym: null and no note, because no request can be open. A good answer calls `dropFeeAsk(ref)`. Shop orders: as today.
- New `useCloseFeeAsk(): (ref) => void` (its work is the plain function `closeFeeAsk`): nothing at all when online payments are known to be off; else note first, then `settleForDesk(key, 'fee', ref)`, then drop. It never throws and nobody waits for it.
- New `closeWaitingFeeAsks(key, shown, fresh)`. The records on screen (`shown`) can be old: the saved copy of a panel that was opened without internet, or a computer that slept. They only say whether a note looks ready; when none does, nothing is asked. Else `fresh()` (store.tsx `freshRecords`: sends what waits on this desk, reads the server, gives the records and the ids that still wait) decides. No answer, no internet, or another branch by then: nothing is closed, the next round tries again. This is stronger than "a reading succeeded since the page became visible", because a computer that wakes up does not always tell the page so.
- The payment state is kept with its gym key (`load`): after a change of branch the new gym gets its own reading, and a late answer for the old one is dropped.
- Then each item with 'close' goes to `settleForDesk(key, 'fee', ref, undefined, { agoS, leftP })` one after the other; a good answer or the refusals `NOT_READY` and `DEMO` drop it; `OFFLINE`, `BAD_KEY` and 503 keep it and end this round; any other error keeps it and the round goes on with the next plan. A payment that this answer names as paid online is left to the receipt job, which finds it by itself.

pay/payApi.ts `settleForDesk`: a new optional last parameter `late?: { agoS: number; leftP: Paise }`; both numbers are sent in the body only when it is given. No other caller changes.

deploy/panel/pay.js `settleForDesk`: `const ago = Number.isInteger(b.agoS) && b.agoS > 0 ? Math.min(b.agoS, 31 * 86400) : 0;`. `const leftP = Number.isInteger(b.leftP) && b.leftP >= 0 ? b.leftP : null;`. With `ago`, an open row goes to `settleOpen` when `created_at <= nowIso(now - ago * 1000)`, or when `leftP !== null` and `Number(amount_p) > leftP`; the rows that are paid stay as they are. Without `agoS`: as today, and `leftP` is not read. So a late try keeps a right request that another desk made after the cash, and closes one that asks for more than is left: desk B did not know of the cash yet, and Asha would pay ₹2,000 on ₹1,500. Desk B then sends a new one.

**The AI assistant takes cash too.** assistant/execute.ts, `record_payment`: today it saves without closing the request, also with internet. New required field in `ExecuteDeps`: `beforeDeskMoney: (kind: 'fee' | 'shop', ref: string | null | undefined, amounts?: { amountP: number; dueP: number }) => Promise<PayRequest | null>`. assistant/ui/useConversation.ts fills it with `useBeforeDeskMoney()` and adds it to the list of its `useMemo`. Before the `once(...)` of the payment, and only when `savedSteps` has no `${dr.requestId}:pay`: call it with 'fee', `dr.membershipId` and `{ amountP: dr.amountP, dueP }`, where `dueP` is `unpaidForMembership` of that plan from `d.snapshot`. When it answers a payment, save nothing and give back `ok: false` with the words W14; `name` is the member's full name and `amount` is `formatINR(paid.paidP || paid.amountP)`. The credits then go back as for each failed step.

pay/paidOnlineJob.tsx: one more effect with `startVisiblePoll(..., 60_000)` that runs when `state?.on === true` and a key is there (not `connectOn`, so a gym with only a UPI ID has it too). It calls the server only for an item that is ready to close, so a panel with an empty list makes no call. While the payment state is not known, that round cannot run. So a second effect calls `rereadDeskPay` at the browser's 'online' event and every 60 seconds: it reads the state again only while a note of this gym waits, one reading at a time and never more than one a minute; not while the tab is hidden or the device says it has no internet. As soon as the state is known, this effect ends and the closing round starts at once.

pay/CollectOnline.tsx, `makeLink`: after a good answer, `dropFeeAsk(p.payRef)`, so a new request is not closed by an old note.

ui/screens/MemberDetail.tsx, `onConfirm` of `CancelMembershipSheet`: after `cancelMembership`, `closeFeeAsk(cancelling.id)`. "Undo cancel" brings no request back; the desk sends a new one.

## D3. The line "opened WhatsApp"

- shop/api.ts: `listMessageMarks(key)` and `markMessage(key, { memberId, kind, once, agoS })`.
- New shop/messageMarks.ts, built like shop/birthdayAuto.ts (one state for the whole panel, `current` gym, late answers dropped): `useMessageMarks()` gives `{ markOf(memberId), noteOpened(memberId, kind) }`. It reads when a page or box with these lines opens (Today, Visits, `WhatsAppSheet`, `WhatsAppQueue`, `SendQueueSheet`), at the top bar's Refresh (`usePanelRefresh`), and every 5 minutes while the page is visible (`startVisiblePoll`, one timer for the whole panel). One reading at a time, and none within 10 seconds of the last one; a row (`MessagedMark`) never reads by itself. `noteOpened` shows the line on this device at once (name of the signed-in person), then sends it with a new once id. No answer: it stays in memory, and each reading first sends what waits, with `agoS = Math.max(0, Math.round((now - at) / 1000))`, always a whole number. The answer `{"ok": false}` (the member is not on the server's list yet, or the limit is reached) and the refusals INVALID and BAD_KEY are final: it is not sent again, `console.warn`, and the line stays on this device until the page is loaded again. A server without the functions (`isNoSuchFunction`), offline and the demo gym: no lines and no error. In the merge of own and server lines the newest `at` wins. A line of this device that the server has taken leaves with the next reading, because the server's list then has it or a newer one, by the server's own clock.
- New logic/messageMarks.ts, `markLine(mark, now)`: null after 3 days; the words M1 to M4; the time is "10:40 am", then "yesterday", then "22 Dec" (India days).
- New ui/MessagedMark.tsx: `<MessagedMark memberId />`, one line of 12 px in `color.inkMuted`, test id `messaged-mark`; nothing when null.

| Place | Line shown | Written down as |
| --- | --- | --- |
| ui/WhatsAppSheet.tsx `WhatsAppSheet`, above the message | yes | the picked kind, in `onSent` of `SendLink` |
| the same file, `WhatsAppQueue`, under the name | yes | its kind, in `markSent` |
| ui/SendQueueSheet.tsx, under the name | yes | new optional prop `kind?: MessageKind`; without it 'other'; in the tap on "Open WhatsApp" |
| shop/MessagesSection.tsx | in the sheet | passes `kind={personal?.waKind}` |
| ui/screens/Today.tsx `PersonRow`, under the detail | yes | 'other', `onClick` of the link |
| ui/screens/Today.tsx `CameInCard`, under the detail | yes | in its sheet |
| ui/screens/Attendance.tsx, the row with the link of line 941, under the pills | yes | 'other', `onClick` of the link |

`onClick` never stops the link and nothing waits for it. The list "one by one" keeps its own memory (logic/sendQueue.ts) and skips nobody because of a line.

## D4. Whose app does it by itself

- shop/birthdayAuto.ts: `State.on` becomes `sw: { birthday: boolean; planEnds: boolean } | null | undefined`, with `planEnds` = `settings.plan_ends_soon.on`, and beside it `endDays: number[]` = `settings.plan_ends_soon.days` and `lastDay: boolean` = `settings.plan_ends_today.on`; `noteAutoReminders` passes all. `useAutoWish()` answers as before from `birthday`. New `useAutoPlanEnds()` gives the same type from `planEnds`. Both use one reading and `autoWishIds`, which does not change.
- **The plan reminder has a stricter rule than the birthday wish.** A phone sets it only for a morning within 48 hours of its last reading of the plan (apps/mobile/src/lib/freshness.ts:16, autoReminders.ts:473-480); a birthday has no such limit. So `useAutoPlanEnds()` answers `planEndIds(memberViews, app, memberships, { days: endDays, lastDay }, Date.now())`, a new pure function in logic/autoCover.ts. It gives `autoWishIds(views, appMembers with lastSeen within 48 hours)`, and takes out a member whose `daysRemaining` is null or above `ENDING_WITHIN_DAYS` (7), a member with a pack that is not cancelled and ENDS after `coversUntil` (it is `next` in the app, so the app stays silent, the panel does not), and a member for whom no reminder is still to come: `lastDay` is off and no day of `days` is `<= daysRemaining` (only "7 days before" is on, and 2 days are left).
- `lastSeen` moves when the member opens the app or comes back to it (`member_me`, at most once an hour), at a check-in and at a shop order. The reading in the background on Android does not move it. So a member who has not opened the app for 2 days is in the list, even when the phone may still remind: some get two messages, nobody is forgotten.
- New logic/autoCover.ts (pure): `splitCover(views, wish)` gives `{ all, byApp, left }`; `wish` null or 'waiting' gives `byApp: []`.

ui/screens/Today.tsx:
- `MessageNudges`, ending row: 'waiting': no row. `left` is 0 and `byApp` is not: no row. Some of each: W1 with the button W2. None by the app: today's words. The birthday row does not change.
- Tile "Ending in 4-7 days" and tile "Birthdays today": the number and the list behind it do not change. `splitCover` runs over the views for which `inTile(v, 'exp-4-7', today)` or `inTile(v, 'birthday', today)` is true. All by the app and at least one: W3 or W5. Some: W4 or W6. Else today's words.

shop/MessagesSection.tsx: when `personal?.audience` is 'ending7' or 'birthday', take the wish of that kind and a new state `addAuto` (false; set to false when another template is picked). `groupMembers` = `addAuto` ? all : `left`. Under "In this group" a line W7 with a quiet button W8, or W9 when `addAuto`. Not there when `byApp` is empty. While the wish is 'waiting', the button "WhatsApp one by one" is grey. An open list never changes (`SendQueueSheet` keeps its people).

ui/screens/Members.tsx, `RosterSection`, the button "WhatsApp all {n}, one by one" (the lists behind the tiles have it): `wish` = `useAutoPlanEnds()` when `queueKind` is 'ending', `useAutoWish()` when it is 'birthday', else null. `splitCover(rows, wish)`, and the same state `addAuto`, false again when the filter changes. The rows on the page do not change. `byApp` empty or `addAuto`: the button as today, for all rows (with `addAuto` also W9). Some of each: the button W12 for `left`, under it W11 with the quiet button W8. `left` empty: no WhatsApp button, W13 with W8. 'waiting': the button of today, grey. `WhatsAppQueue` gets the people that the button names. Its line stays outside the condition that hides the button, as today, so an open queue never closes when the last member becomes covered.

When the call fails, the answer is null after the call's own time limit, so the grey button never stays.

## D5. The words before sending

shop/messages.ts, `calmNudge(sent, now, at = now, kind?: MessageKind, toOne = false)`:
- `thisDay` as today. New `loud` = the messages of that day that are not taken back and, unless `toOne`, not (`toGroup` and `recipients === 1`).
- `thisDay >= 3` and `kind === 'closed'`: W10. `thisDay >= 3`, the server marks quiet messages, and `loud >= 2`: today's words about "without a phone pop-up". Other cases of `thisDay >= 3`: today's words "so send only what matters". The week rule: as today.
- shop/MessagesSection.tsx:178 passes the kind and `toOne = groupAppIds?.length === 1`; the line moves below `groupAppIds` (line 200). assistant/plan.ts:595 passes `dr.kind` and `toOne = !reach?.everyone && reach?.appIds?.length === 1`. W10 also goes into the assistant's list of lines, in the way of the other `calmNudge` words.

## Words (copy letter by letter; the member-words skill reads them once more)

| No | English | Hinglish |
| --- | --- | --- |
| M1 | {name} opened WhatsApp: {kind}, {when} | {name} ne WhatsApp khola: {kind}, {when} |
| M2 | {name} opened WhatsApp, {when} | {name} ne WhatsApp khola, {when} |
| M3 | WhatsApp opened: {kind}, {when} | WhatsApp khola gaya: {kind}, {when} |
| M4 | WhatsApp opened, {when} | WhatsApp khola gaya, {when} |
| M5 | yesterday | kal |
| W1 | {n} plans end in the next 7 days. The app reminds {k} of them. | Agle 7 din mein {n} plans khatam honge. Unmein se {k} ko app yaad dilati hai. |
| W2 | Remind the others | Baaki ko yaad dilao |
| W3 | The app reminds them | App yaad dilati hai |
| W4 | The app reminds {k} of them | {k} ko app yaad dilati hai |
| W5 | The app wishes them | App wish karti hai |
| W6 | The app wishes {k} of them | {k} ko app wish karti hai |
| W7 | The app does this for {k} members, so they are not in this list. | {k} members ko app khud bhejti hai, isliye woh is list mein nahin hain. |
| W7a | The app does this for 1 member, who is not in this list. | 1 member ko app khud bhejti hai, isliye woh is list mein nahin hai. |
| W8 | Add them | Unhe bhi jodo |
| W9 | Leave them out | Unhe hatao |
| W11 | The app does this for {k} members, so the button leaves them out. | {k} members ko app khud bhejti hai, isliye button unhe chhod deta hai. |
| W11a | The app does this for 1 member, so the button leaves them out. | 1 member ko app khud bhejti hai, isliye button use chhod deta hai. |
| W12 | WhatsApp {n} of them, one by one | Unmein se {n} ko WhatsApp karo, ek ek karke |
| W13 | The app does this for all of them, so there is nobody to message. | In sab ko app khud bhejti hai, isliye kisi ko message nahin karna hai. |
| W14 | {name} has just paid {amount} online, so this payment was not saved. The receipt for their online payment is made by itself in a few minutes. | (the words of pay/payWords.ts `justPaidOnline`, which are there today) |
| W10 | This is your {nth} message today. A “Gym closed” message still shows a phone pop-up. | (this page's lines are English today; no Hinglish) |

W10 for another day says "for that day" in place of "today". `{kind}` is `t(kindLabel(kind))`; for 'other' M2 or M4. W1 always has `n` of 2 or more. The member app's own words do not change: English "Personal training: 3 of 12 used, with Ravi." is there today, and the app has no Hinglish.

**What's new (panel, ADMIN_NEWS_PENDING until the deploy):**
- "Today, Visits and the WhatsApp box now show who opened WhatsApp for a member and when, so nobody sends the same message twice."
- "Messages & offers: the plan ending and birthday lists leave out members whose app reminds or wishes them. One tap adds them. The WhatsApp button on the Members lists does the same."
- "“Gym closed” now always shows a pop-up on members' phones, also as the third message of the day."
- "A member with a gym plan and a training pack now sees the gym plan's own last day in the app."

**Help. The sentences about the line and about "Gym closed" are an article of their own, `who-was-messaged`, because no article may have more than 120 words and "Messages & offers" is near that. The sentences about the lists and the pack go into articles together with D4. All the sentences:** "The lists for plans that end soon and for birthdays leave out members whose app does it by itself. Tap \"Add them\" to send to them too. A member who has not opened the app for 2 days stays in the plan ending list. If a member switched off reminders on the phone, the app cannot remind them. From the 3rd message of a day phones stay silent, but \"Gym closed\" always shows a pop-up. A line like \"Meena opened WhatsApp: Plan ending, 10:40 am\" shows who already opened WhatsApp for that member. It does not prove that the message was sent. When a member has a training pack or a new plan with training that ends after the running plan, the app shows it as the next plan and sends no reminder. That member stays in the plan ending list, so you can ask."

## User states

| State | What happens |
| --- | --- |
| Member with no app | Items 1, 2, 5: nothing. Items 3, 4: in every list |
| Member who has not opened the app for 2 days, or removed it | Item 4: in the "plan ends" list, because the phone may stay silent |
| Old app version, Android or iPhone | Item 1 right at the next reading; both platforms read the same answer |
| Phone with no internet | The kept answer; the reminders that the phone set before stay until the next reading |
| Panel with no internet | Items 2 and 3 wait and try again; item 4 counts everybody |
| Two desks at once | Item 2: the second closing finds nothing to close. Item 3: two lines, the newest shows |
| Gym with no UPI ID | No request exists; item 2 does nothing |
| Plan switched off by the gym | A sold plan keeps its own name and dates; nothing changes |
| Branches | Each branch has its own requests and lines |
| Trainer | Sees and writes lines on the pages that open for a trainer |
| Demo gym | As before |

## Impact map

Every reader of the changed answer was looked up by hand in the code on 24 Dec 2026 (panel, Worker, database and member app). Task 1.0 runs the impact scan once more as a check.

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `member_membership` | "My membership", "Your plan ends" card on the Workout tab | a member with no pack; a member on a pass | supabase/tests/0023, 0055 and 0196; apps/mobile/test/shop/membership, planEnds |
| the same: `next`, `current`, `lastEndedOn` | Gym Plus on the phone (apps/mobile/src/plan/memberPlan.ts:156 `gymFactsFrom`) | a paid renewal with training in it | apps/mobile/test/plan/memberPlan.test.ts |
| the same | "Ask a trainer" and its lock (askTrainer.ts:187), "Renew my plan" (planRequest.ts:308) | check in and ask a trainer | apps/mobile/test/shop/askTrainer, planRequest |
| the same | Join, "ask the desk" and declined answers | join and desk answers | supabase/tests/0950, 0161, 0167, 0121 |
| the same | `member_auto_reminders`, `member_ask_trainer` | check in and ask a trainer | supabase/tests/0029, 0074; apps/mobile/test/shop/autoReminders |
| `_message_quiet` | Every message in the app; HQ's sender | a third announcement; ten a day; a message taken back | supabase/tests/0042 unchanged |
| crm_records triggers | Each save of a member, import, removing a test member | a deleted member | supabase/tests/0132, 0134, 0151, 0175, 0196 |
| keep_rules | The nightly clean-up | a deleted member | supabase/tests/0136 |
| `useBeforeDeskMoney` | Collect payment, shop orders | cash with internet; paid online a moment ago; shop orders | e2e money, pay-uat, desk-money-true |
| pay.js `settleForDesk` | Collect payment, shop orders, the assistant | cash with internet; another desk asks for the rest | deploy/panel/payAngles.test.mjs (W-56), payBudget.test.mjs (R4-8, R4-14) |
| assistant/execute.ts `record_payment` | The assistant's other tasks, credits | cash through the assistant | test/crm/assistant/planExecute.test.ts |
| paidOnlineJob | Receipts of online payments | a new request | test/crm/pay; e2e pay-uat |
| shop/birthdayAuto.ts | The assistant's birthday idea, Today | the assistant's birthday idea | e2e r608-uat; test/crm/autoReminders |
| SendQueueSheet | The assistant's queue, Messages page | the list one by one | test/crm/sendQueue; e2e messages |
| `calmNudge` | The assistant's plan of a message | a third announcement | test/crm/messages |
| Today's tiles | Members lists behind them | the numbers on Today | e2e today-fit-uat, today-handled-uat |
| The WhatsApp button on Members | "Has dues", "Expired" | other lists on Members | e2e desk-money-true, desk-request-parts, offline-money-said |

## Source of truth and refresh

The gym's records in the database hold plans and payments. The panel Worker's own database holds requests to pay. The new table holds the lines. The member app reads when the Gym page opens and when it comes to the front, as today. Android and iPhone are the same.

## A later change of its own: "pay-card-reads-again" (not in this build; it gets a tracker row)

apps/mobile/src/shop/PayPanel.tsx `MembershipPayPanel`: when the app comes to the front it asks again only for requests with a payment page (`f.status === 'open' && f.url`), so a plain UPI request is never read again. That change calls `load` in place of it, and calls `load` every 20 seconds, for at most 10 minutes, while an open request is on the screen. It also uses `packStartsOn` in the key of "Personal training running low". It needs its own plan, a preview and an app release for Android and iPhone.
