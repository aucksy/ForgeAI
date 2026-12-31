# Design: MettleUp Plus free for life for the first 200 members (F617, R-1405)

## Context (facts read from the code, branch lab/plus-for-life at ebb587290, 28 Dec 2026)

- Nothing of this offer exists: no table, no count, no word in the app, in HQ or in the papers.
- Who has Plus is worked out on the phone by one pure file (`packages/theme/src/memberPlan.ts`, `memberAccess`): staff, gym, bought,
  trial, free. The kept facts are one stored record (`PlanBlob` in `apps/mobile/src/plan/memberPlan.ts`, key `mettleup-member-plan`).
  It is not in the backup.
- `apps/mobile/src/plan/planSync.ts` keeps the record in step (start of the app, app to the front, sign-in, workout ended) and locks or
  opens the watch (`followWatch`). It hears each finished workout.
- The server keeps the free month's first day for each account (`member_plus_trials`, 0124) and shares it between accounts of the same
  phone number (`_plus_trial_per_number`, 0143, through `phone_backups.code`, a coded number).
- `member_account_delete` (0183) keeps the sign-in of a member with a gym or a staff role ("account: kept"). There the trigger
  `_plus_rows_go_with_copy` (0124) removes the Plus rows. "Start fresh" only blanks the saved copy, so that trigger does not run.
- **Imports and typed-in workouts carry the same label as live workouts** (`source = 'manual'`): `tracker/db/importWrite.ts:386` and "Log a past workout"
  (`tracker/store/activeWorkoutStore.ts:2280`). The start time tells them apart. A live start never falls on a whole second (`liveStart`, `activeWorkoutStore.ts:2182`); an
  import always does; a typed start is a whole minute plus 1 ms (`:3642`, `:3653`).
- **The watch cannot start or finish a workout.** It sends only "done", "skip", "add" and "sub" (`android/wear/.../WatchActions.kt:71-92`, `RestAlerts.kt:237-239`, `MainActivity.kt:750, 754`) and says
  "Tap Finish on your phone" (`WatchLayout.kt:360`). Every live start is made on the phone with `liveStart()` (`activeWorkoutStore.ts:2537, 2640, 2678, 2732, 2772, 2813`), so a workout whose sets are logged on
  the watch has milliseconds and counts.
- After the finish page these can come: "Update routine?" (on the page), the gym logo offer and the notification question
  (`GymIconOfferHost`, only over the tabs), the free-month pop-ups (`PlanNotice`), restore choice, the verify ask, What's new (a card).
- On iPhone `accessOf` answers "off" (everything open, no Plus word) while `IPHONE_PAYMENTS_LIVE` is false.
- HQ rings Aakash's phone with `tellOwner` (`deploy/hq/alarmPhones.js`); it also sends the email.

## Decisions

**D1. Who (MAIN 1).** Each signed-in MettleUp account, with or without a gym. One gift for each account and for each phone number. An
account whose coded number (`phone_backups.code`, by `user_id` or by the made-up e-mail, the same join as `_plus_trial_per_number`) is
also on an account with the gift gets the same gift at its next ask. It takes no place and needs no workouts. A phone with no
account gets nothing and is told nothing.

**D2. What counts (MAIN 2).** On the phone, `countsForLife(row, since, lifeFrom)` is true when all of these hold: `source === 'manual'`; `endedAt != null`; `workingSets >= 1` (saved sets that are not
warm-ups); not a demo workout (`demoSessionIds()`); `dateISO >= since`; `startedAt > lifeFrom` when `lifeFrom` is set (D19); `startedAt % 1000 !== 0` (not an import); `startedAt % 60000 !== 1` (not typed in). The routine
of the workout is not looked at. No rule about different days. A live workout whose start time was changed later by hand counts as typed in.

**D3. `since`.** The phone and the server both allow one day before it, because it is a day in India (29 Dec 2026). The first day that counts = the earlier of the account's first day and the free month's first day on the server. Only the server says it. With no kept answer for this account the
phone sends an empty list first, and then counts with the `since` of the answer. On Android a member who used the app with no account keeps those workouts, because the free month's first day goes to the
account at the sign-in. On iPhone there is no free month, so workouts from before the account do not count.

**D4. The place (MAIN 3).** One row `plus_life_offer` holds `places` (200), `taken`, `is_on`. The server locks this row, looks again
whether the account or its number already has the gift, then adds 1 and writes the gift in the same transaction. The table also has
`check (taken <= places)`, so 201 is impossible even with a fault in the function. `taken` never goes down: a deleted account does not
free its place. No place number is kept for a person.

**D5. Test accounts and test builds (MAIN 3).** An account whose coded number is in `phone_code_settings.owner_test_codes` (0171) gets the
gift with `via = 'test'`, also while the offer is off, and takes no place. So Aakash can try the real thing before the offer starts. QA
and preview builds never ask the server: they use made-up answers (D16). A member with a real account who joined a demo gym counts like any other member; the
demo gym's made-up members have no account, so they can never ask.

**D6. One server function for the phone.** `member_plus_life_ask(p_workouts jsonb, p_shown boolean)`. `p_workouts` = up to 10 rows
`{"i": id, "s": start ms, "e": end ms}`: the oldest 10 that count, without a repeated start and without an end before its start, so one bad row cannot block the gift. The ids are used for the check and not
kept. `member_plan_day` is not touched, so old apps get the same answer byte for byte (MAIN 10; safer than a new key in it).
Answers:
- `{ok:true, state:'given', givenOn:'2027-01-06', show:true}`; `show` is false once a phone has said `p_shown = true`.
- `{ok:true, state:'open'|'full'|'off', since:'2026-12-24', promise:true|false}`.
- `{ok:false, error:'SIGN_IN'}`.
`promise` is true only while the offer is on and 10 or more places are left, so the app stops promising shortly before the end.

**D7. What the simple check stops (MAIN 13).** 4 different ids and 4 different start times; the end is not before the start; no start more
than a day in the future; no start before `since` minus one day. So a brand-new account cannot send 4 old workouts, and one workout
sent 4 times counts once. More checks
would hurt honest members: at most a place is at stake, no money and no data.

**D7b. The right account.** The phone reads the signed-in account before and after the ask, and keeps the answer only when both are the same. A late answer after a sign-out or a switch is thrown away.

**D8. For life (MAIN 4).** `gift` in the kept record is `{ by: <account id>, givenOn: <day> }`. It has no end and no re-check day. It
goes from the phone only at sign-out, at a sign-in with another account, at "Erase all data", and at account deletion; the next sign-in
with the account brings it back at once. "Could not tell who is signed in" (offline, expired sign-in) never removes it.

**D9. Order (MAIN 4).** `memberAccess`: off, staff, gym, bought, gift, trial, free. The gift is asked for and kept also while a gym plan is
on. CHANGED 30 Dec 2026 (plus-gift-two-pools D15): a member with a running gym plan gets no offer and no new gift until the plan ends.

**D10. When the phone asks.** `followPlusLife(reason)` in `planSync.ts`. The first row that fits wins:
| State or reason | Asks |
| --- | --- |
| the gift is kept, the page was shown, the server was told | never |
| the gift is kept, the page was shown, the server was not told | at once, then at each start and front |
| the gift is kept, the page was not shown yet (each iPhone gift member) | nothing |
| state `full` for this account | when the previous ask is 24 hours old |
| a workout was finished; a sign-in; workouts were brought back from the account | at once |
| app start | once |
| app to the front, 4 or more count | when the previous ask is 60 seconds old |
| app to the front, fewer than 4 count | when the previous ask is 1 hour old |
**Ask again at once:** after an `open` answer the phone counts again with its `since`. When 4 or more count now and fewer than 4 were sent, it asks one more time.
One ask at a time; a finish during an ask asks once more after it. Limit 8 seconds, never an error on the screen. With no internet nothing is lost (MAIN 5).

**D11. The quiet lines (MAIN 7, and MAIN after the plan).** One line on the finish page under the orange card, in the secondary ink colour, no card, no button. The page listens to the kept record, because the answer can
come after the page was drawn.
- **Promise:** "3 more workouts and MettleUp Plus is yours, free for life. 200 places." (2 more workouts, 1 more workout.) Shows when this workout counts, 1 to 3 workouts count, the kept answer is for this account,
  `open` with `promise: true` and less than 24 hours old, no gift is kept, and the member did not buy Plus for life. When it is drawn, `lifePromise = { by, told: false }` is kept.
- **Taken:** "All 200 places for MettleUp Plus for life are taken." Shows when this workout counts (any number), the kept answer is `full` for this account, no gift is kept, and `lifePromise` is for this account with
  `told: false`. When it is drawn, `told` becomes true, and the line stays until the member leaves this page. So a member who saw the promise reads it one time; others never.
- Never for `off`, never for `open` with `promise: false`, never on an iPhone with the switch off. Sign-out keeps `lifePromise`; "Erase all data" clears it.

**D12. The celebration (MAIN 8).** A new page `/plus-for-life`.
- From the finish page: "Done", "View history" and the back arrow go to the celebration first when the gift is kept with `giftShow`.
  Its "Done" then goes to where the member was going (`next` = `/workout` or `/profile`). The finish page itself does not change.
- In every other case (late answer, no internet, phone back key, first start of this version) `PlusLifeHost` in the root layout opens it over
  the tabs.
- When the page has been drawn, `giftShow` goes false on the phone and `p_shown` is sent. `giftTold` goes true when the server has answered; until then each ask sends
  `p_shown` again. If the message never reaches the server, another phone may show the page one more time; this phone does not.
- A gift through the number copies `shown_at` from the first account, so the same person does not see it twice.

**D13. The order of pop-ups.** 1 the finish page with its own questions ("Update routine?", save as routine, share). 2 the celebration. 3 the gym's welcome opening. 4 the gym logo offer or the notification question. 5 the
free-month pop-ups (never for a gift member). `PlusLifeHost` opens only when `plusLifeMayShow` is true: the app is set up (`status === 'ready'`, never on the welcome or error screen), the 600 ms start step is finished, a tab
is in front, and none of these is up: a workout, the terms page (`termsPageUp()`), a gym opening, a confirm box, the verify ask, the restore choice, the gym logo sheet, `UpdatePrompt`, `WatchUpdatePrompt`. Otherwise it waits
and looks again when one of these changes. `PlanNotice` waits from the launch until the start ask has settled, at most 8 seconds, so "Your free month has ended" never comes just before "free for life".
The page says that it is up (`openPopUps.lifePage`), and the terms check (`termsTickRun.ts`) opens the terms page only after it is closed (29 Dec).

**D14. The page.** Middle of the screen, air above and below: `MettleUpLogo` (height 56), under it the outlined PLUS pill (the look of `PlanLabel`,
not a button), then "MettleUp Plus is yours." and "Free for life." as the title, then "You finished 4 workouts." A member with gym or staff Plus also reads
"It stays yours when your gym plan ends." Then the folded row "What you get" (6 lines). "Done" is fixed at the bottom. Motion, once,
under 2 seconds: the logo grows from 0.8 to 1, the pill fades in, and the app's own `Confetti` part (used for records) falls once. No new
package. With less motion on: the still end picture. A screen reader hears the title first. The phone's back key = "Done".

**D14b. The new page (R-1425, MAIN's list of 30 Dec 2026, about 23:27; it replaces the look in D14).** A closed gift box first, then the member card (orange with the hexagon,
every word, the logo and the small PLUS in one dark ink: his word "orange", 31 Dec 2026 08:38), the title, the body line, "One-time price" crossed out next to "You pay" (only while it is on sale), 4 tiles, "See N more", "Done". The same card stands on Your plan, full width.
His yes to the real pictures: 31 Dec 2026, 15:07 IST (proposal.md, Gate). On Your plan "Active" stands beside the plan name, because the round chat button covered it at the right edge.
Code review, 31 Dec 2026: "Done" and "See N more" take no tap until they can be read (1.9 seconds after "Open your gift"). The page counts as shown when the gift is opened, not when the page is drawn; a gift that is left closed comes again at the next start of the app (not saved: `lifeLater`). The line about the gym plan is back.

**D15. Plan page, Settings, pill, watch (MAIN 9).** Words in tasks 2.3. The gym card on the Plan page does not show for a gift member (as for gym and staff today),
because it sells "Plus free". Gym join screens use their plain words for a gift member (they say "unlock MettleUp Plus free" today). The card "Link your membership" stays hidden too. The verify ask after a join stays for a gift member: its words do not
name Plus, and the gym still needs the member linked. The watch opens at once through the present `followWatch`.

**D16. Made-up answers (QA and preview builds).** `mettleup://qa-plan?gate=1&life=open|given|full|off|offline`, and `&seen=1` = the promise line was seen before. `open` behaves like the server: fewer than 4 = open, 4 = given.
`life=offline` = no answer. A build with this stand-in never calls `member_plus_life_ask`.

**D17. iPhone (MAIN 11): pick (b), the place is kept quietly.** The server counts iPhone members the same way and the place is theirs.
The iPhone shows no lines and no celebration while `IPHONE_PAYMENTS_LIVE` is off. The page shows once when Plus starts on iPhone. Why: today every
feature is open on iPhone, so "Plus is yours" would give the member nothing new and would name a plan that the iPhone app does not have (Apple 2.3.1,
no promoting of what the app does not offer). Apple 3.1.1 says that unlocking features goes through its own purchase; a second way to unlock, shown while
the review is open, can delay the app. Apple allows a reward for a task inside the app ("completing a level", 3.2.2), so (a) is possible later,
beside Apple's purchase.

**D18. HQ (MAIN 12).** One card "Plus for life" on the System page. The offer starts **off**. The switch asks first and writes to the HQ log. HQ
rings Aakash's phone at 180 (not between 22:00 and 08:00; then after 08:00) and at 200 (at once), each one time. No names anywhere.

**D19. Deletion (MAIN 4, 13).** The gift row has `on delete cascade` to the sign-in. For "account: kept", `_plus_rows_go_with_copy` also deletes the gift row. The workouts stay on the phone after a deletion, so when a gift
was kept the phone keeps `lifeFrom` = the moment of the deletion (ms). It survives "Erase all data" and every sign-in. Only workouts that started later count, so old workouts never give a second gift. The delete question
gets one more sentence for a gift member: "You also lose MettleUp Plus for life."

**D20. What's new and help.** The offer is off when the app is released, so What's new and the Play text do not name it. The quiet line tells members later. The help article is true with the offer on or off.

**D21. Order of release (MAIN 16).** Server 0228 with the offer off → HQ → the app → Google Play for everyone → Aakash taps "Start the offer" → he posts the reel. Members who
already have 4 workouts get the gift at their next start of the new version.

## The server file (exact text for `supabase/migrations/0228_plus_for_life.sql`, below the header of task 3.1)

```sql
set lock_timeout = '3s';

create table if not exists public.plus_life_offer (
  id         boolean primary key default true check (id),
  places     int not null default 200 check (places between 0 and 100000),
  taken      int not null default 0 check (taken >= 0),
  is_on      boolean not null default false,
  changed_at timestamptz not null default now(),
  constraint plus_life_never_over check (taken <= places)
);
insert into public.plus_life_offer(id) values (true) on conflict (id) do nothing;
alter table public.plus_life_offer enable row level security;
revoke all on public.plus_life_offer from public, anon, authenticated;

create table if not exists public.member_plus_life (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  via      text not null check (via in ('count', 'number', 'test')),
  given_at timestamptz not null default now(),
  shown_at timestamptz
);
alter table public.member_plus_life enable row level security;
revoke all on public.member_plus_life from public, anon, authenticated;

-- The coded phone numbers that one account has now (0143's join; a number that was changed or given up does not count).
create or replace function public._plus_life_codes(p_user uuid) returns text[]
  language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct b.code), '{}')
    from public.phone_backups b
   where (b.user_id = p_user or b.email = (select au.email from auth.users au where au.id = p_user))
     and b.retired_at is null
$$;

-- Another account of the same number that has the gift (the oldest one).
create or replace function public._plus_life_twin(p_user uuid) returns public.member_plus_life
  language sql stable security definer set search_path = public as $$
  select g.* from public.member_plus_life g
   where g.user_id <> p_user and public._plus_life_codes(g.user_id) && public._plus_life_codes(p_user)
   order by g.given_at limit 1
$$;

-- How many of the sent workouts are believable (design D7).
create or replace function public._plus_life_counted(p_workouts jsonb, p_since date) returns int
  language plpgsql stable set search_path = public as $$
declare ids int; starts int; lo numeric; hi numeric;
begin
  if p_workouts is null or jsonb_typeof(p_workouts) <> 'array' then return 0; end if;
  if jsonb_array_length(p_workouts) > 10 then return 0; end if;
  lo := extract(epoch from ((p_since - 1)::timestamp at time zone 'Asia/Kolkata')) * 1000;
  hi := extract(epoch from now() + interval '1 day') * 1000;
  select count(distinct r.i), count(distinct r.s) into ids, starts
    from (select x->>'i' as i,
                 case when jsonb_typeof(x->'s') = 'number' then (x->>'s')::numeric end as s,
                 case when jsonb_typeof(x->'e') = 'number' then (x->>'e')::numeric end as e
            from jsonb_array_elements(p_workouts) x) r
   where length(r.i) between 1 and 64 and r.s between lo and hi and r.e >= r.s;
  return least(ids, starts);
end $$;

create or replace function public._plus_life_given(g public.member_plus_life) returns jsonb
  language sql stable set search_path = public as $$
  select jsonb_build_object('ok', true, 'state', 'given',
    'givenOn', (g.given_at at time zone 'Asia/Kolkata')::date, 'show', g.shown_at is null)
$$;

create or replace function public.member_plus_life_ask(p_workouts jsonb default '[]'::jsonb, p_shown boolean default false)
  returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid(); made date; trial date; since date; n int; way text; tester boolean;
  mine public.member_plus_life; twin public.member_plus_life; o public.plus_life_offer;
begin
  select (u.created_at at time zone 'Asia/Kolkata')::date into made from auth.users u where u.id = me;
  if made is null then return jsonb_build_object('ok', false, 'error', 'SIGN_IN'); end if;

  select * into mine from public.member_plus_life g where g.user_id = me;
  if mine.user_id is not null then
    if p_shown and mine.shown_at is null then
      update public.member_plus_life set shown_at = now() where user_id = me returning * into mine;
    end if;
    return public._plus_life_given(mine);
  end if;

  select t.started_on into trial from public.member_plus_trials t where t.user_id = me;
  since := least(made, coalesce(trial, made));
  n := public._plus_life_counted(p_workouts, since);
  tester := exists (select 1 from public.phone_code_settings s
                     where s.id and s.owner_test_codes && public._plus_life_codes(me));
  twin := public._plus_life_twin(me);
  select * into o from public.plus_life_offer where id;

  if twin.user_id is not null or (n >= 4 and (tester or (o.is_on and o.taken < o.places))) then
    -- One at a time from here: two phones at the same moment can never make 201.
    select * into o from public.plus_life_offer where id for update;
    select * into mine from public.member_plus_life g where g.user_id = me;
    if mine.user_id is not null then return public._plus_life_given(mine); end if;
    twin := public._plus_life_twin(me);
    way := case when twin.user_id is not null then 'number'
                when tester then 'test'
                when o.is_on and o.taken < o.places then 'count' end;
    if way is not null then
      if way = 'count' then
        update public.plus_life_offer set taken = taken + 1 where id;
      end if;
      insert into public.member_plus_life(user_id, via, shown_at)
      values (me, way, case when way = 'number' then twin.shown_at end) returning * into mine;
      return public._plus_life_given(mine);
    end if;
  end if;

  return jsonb_build_object('ok', true, 'since', since,
    'state', case when tester then 'open' when not o.is_on then 'off' when o.taken >= o.places then 'full' else 'open' end,
    'promise', tester or (o.is_on and o.places - o.taken >= 10));
end $$;

-- HQ: totals only.
create or replace function public.hq_plus_life() returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  perform public._hq_guard();
  return (select jsonb_build_object('places', o.places, 'taken', o.taken, 'on', o.is_on, 'changedAt', o.changed_at)
            from public.plus_life_offer o where o.id);
end $$;
create or replace function public.hq_plus_life_set(p_on boolean, p_actor text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare a text;
begin
  perform public._hq_guard();
  a := public._hq_actor(p_actor);
  if p_on is null then raise exception 'BAD_VALUE'; end if;
  update public.plus_life_offer set is_on = p_on, changed_at = now() where id and is_on <> p_on;
  if found then
    perform public._hq_log(a, case when p_on then 'plus_life_start' else 'plus_life_stop' end, null, null,
      jsonb_build_object('taken', (select o.taken from public.plus_life_offer o where o.id)));
  end if;
  return public.hq_plus_life();
end $$;

-- "Delete my account" that keeps the sign-in (0124's body, one delete more).
create or replace function public._plus_rows_go_with_copy() returns trigger
  language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); mine boolean;
begin
  mine := me is not null and pg_trigger_depth() = 1 and not exists (select 1 from gone g where g.member_id <> me);
  delete from public.plus_purchases
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  delete from public.member_plus_trials
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  delete from public.member_plus_life
   where user_id in (select distinct g.member_id from gone g) or (mine and user_id = me);
  return null;
end $$;

insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('plus_life_offer', 'config', null, null, null, null),
  ('member_plus_life', 'account', null, null, null, $n$MettleUp Plus for life: until you delete your account$n$)
on conflict (table_name) do update set kind = excluded.kind, notice_line = excluded.notice_line;

revoke all on function public._plus_life_codes(uuid) from public, anon, authenticated;
revoke all on function public._plus_life_twin(uuid) from public, anon, authenticated;
revoke all on function public._plus_life_counted(jsonb, date) from public, anon, authenticated;
revoke all on function public._plus_life_given(public.member_plus_life) from public, anon, authenticated;
revoke all on function public._plus_rows_go_with_copy() from public, anon, authenticated;
revoke all on function public.member_plus_life_ask(jsonb, boolean) from public, anon;
grant execute on function public.member_plus_life_ask(jsonb, boolean) to authenticated;
revoke all on function public.hq_plus_life() from public, anon, authenticated;
revoke all on function public.hq_plus_life_set(boolean, text) from public, anon, authenticated;
grant execute on function public.hq_plus_life() to service_role;
grant execute on function public.hq_plus_life_set(boolean, text) to service_role;

notify pgrst, 'reload schema';
```

## Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Member, 1 to 3 workouts, places left | One quiet line on the finish page | Nothing to tap |
| Member, 4th workout, places left | The finish page, then the celebration, once | "What you get", "Done" |
| Member, 4th workout, no internet | The finish page. The celebration at the next start with internet | The same |
| Member who already has 4 workouts at the update | The celebration at the first start with the new version | The same |
| Member with gym Plus or staff | Nothing about the offer while it runs (changed 30 Dec 2026, plus-gift-two-pools D15) | The gift can come when it ends |
| Gift member later | PLUS pill, "MettleUp Plus, free for life" in Settings and on the Plan page, no count-down | Use every feature |
| Member 201 who saw the promise line | One time, on the finish page: "All 200 places for MettleUp Plus for life are taken." | - |
| Member 201 who never saw it | Nothing about the offer. The free month goes on | - |
| Member with no account | Nothing about the offer | Sign in; then the workouts count |
| Member on iPhone | Nothing. The place is kept | Every feature is open, as today |
| Member on an old version | Nothing. The place is not taken until the update | Update |
| Gym owner, staff, trainer | No change in the gym panel | - |
| Aakash in HQ | Card "Plus for life" with totals | Start or stop the offer |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
| --- | --- | --- | --- | --- |
| Member finishes workout 4 | The member | Celebration | In the app, no push | 2 seconds on a normal network |
| Member finishes workout 4 | Aakash | HQ total goes up by 1 | He opens HQ | At the next open of the page |
| 180 or 200 places are taken | Aakash | "Plus for life" alert | Phone alert and email | 10 minutes (180: not at night) |
| The last place is taken | Members who saw the promise line | The line "All 200 places ... are taken." one time | On the finish page | At the next finished workout |
| Aakash stops the offer | Members with the gift | No change | Not told, nothing changes | - |
| Aakash stops the offer | Members on the way | The quiet line goes away | Not told | At the next ask, at most 24 hours |
| Member deletes the account | The member | The question says that the gift goes | In the delete question | Before the tap |

## Source of truth and refresh

| Data | Truth | Refresh |
| --- | --- | --- |
| Who has the gift | `member_plus_life` | The phone keeps a copy; D10 |
| Places | `plus_life_offer` | HQ page open; HQ check every 10 minutes |
| The workouts | The phone's own list | Counted new at each ask |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `memberAccess` and `MemberAccess` (packages/theme) | Plan page, Settings, watch lock, charts, routines limit, exercises limit, calculators, gym panel | still works: every other plan (Settings row, watch lock, charts, routines limit, exercises limit, calculators and gym panel read `all` and `why`, which stay the same for the 5 old reasons) | `memberPlanRules.test.ts`, `r899-plan.test.ts`, `r721GymOnlyPlus.test.ts` |
| `planSync.ts` | Free month, gym unlock, bought plan, sign-in | still works: the free month; still works: signing in and the gym unlock (same calls, same order; the new ask runs after them) | `r633-plan.test.ts`, `f462PlusStays.test.ts` |
| `PlanNotice` | Free-month pop-ups | still works: the free-month pop-ups | `memberPlan.test.ts` |
| Finish page exits | Every finish, gym logo offer | still works: finishing a workout; still works: the gym logo offer | `finishFlow.test.ts`, `f438FinishCopy.test.ts`, one phone flow |
| `GymIconOffer` | Gym logo and notification question | still works: the gym logo offer | its rule test, phone flow |
| `verifyPrompt.ts` (`why`) | Verify ask after a join | still works: verify after a join | `verifyPrompt` test, phone flow |
| `UpdatePrompt`, `WatchUpdatePrompt`, terms page | App update, watch update, terms | still works: the other pop-ups (app update, watch update, terms page) | one test for each blocker |
| `bringBackCopy` (`cloud/copySync.ts:360`) | Sign-in on a new phone, restore | still works: bringing workouts back (sign-in on a new phone, restore) | its present tests |
| `_plus_rows_go_with_copy` | Account deletion, test member reset | still works: deleting the account | `supabase/tests/0124`, `0183` |
| `member_plan_day` (not changed) | Every app version | still works: old app versions | `supabase/tests/0124` |
| Watch lock | Watch app | still works: the watch lock | `memberPlan.test.ts` (`watchLockMove`) |
| HQ System page and minute job | Storage card, other alarms | still works: the other HQ alarms; still works: the storage card (its own read, not changed) | `deploy/hq/*.test.mjs` |
| Privacy, terms, help | Website copies in `apps/dashboard/public`, Hindi notice | still works: papers and copies agree (also the Hindi notice) | the legal copy check in `ci.yml` |

## User states that do not apply

"Paused", "request pending" and "unverified at a gym" change nothing here, because the gift needs only an account.

## Android and iPhone

Same code and same count. Android shows the line and the page. iPhone keeps the place and shows nothing until its Plus starts (D17).

## Risks

- A member reads the line at workout 3 and is number 201 at workout 4. D6 (`promise` stops 10 places before the end) makes
  this rare, and D11 tells that member one time.
- Two phones of one account that both have workouts and are not brought together yet can each have fewer than 4. The gift comes when one phone has 4.
- A number that was changed does not carry the gift to its next owner; the member who changed it keeps the gift on the own account.
- The terms (MAIN's words) say "live in the MettleUp app or on our watch app". Today the watch only logs sets, and Finish is on the phone; such a workout counts.
- A member who loses the Google account loses the gift; HQ cannot give it by hand in this change.
- The undo of 0228 removes gifts. After the start of the offer it is never run; the switch is the stop.
