-- 0202 (25 Dec 2026): a try-out gym has a size. NOT APPLIED until the owner's yes that names this file.
-- Paper: plan-small.md next to this file. Test: 0202_try_out_gyms_have_a_size.test.sql (it always ends in an error, so it changes nothing).
--
-- WHY: all gyms share one store. A gym that nobody knows yet (a demo, or a new one) gets a size that fits a try-out and a
--      first upload. A gym that we know has no size limit here.
--
-- WHO HAS A LIMIT (function _try_out, read from the gym's own row at each save):
--   demo = marked by "Start demo" (0120), or nobody is on its Staff & sign-in list yet;
--   new  = online, but its number is not verified, it never paid, and HQ did not mark it.
--   No limit, first true answer wins: a test-run mark (needs our secret key, 0120); status is not 'trial' (HQ marked it, 0027);
--   a plan, a bill or a paid day is set; its number was verified (trial_phones, 0061); a payment is in the ledger (0060);
--   or one of these is true for another branch of the same business (0031). Any doubt = no limit.
--
-- NEW:     table try_out_counts (counts by the hour, kept 1 day by the nightly keep_rules job of 0136), and the functions
--          _try_out, _try_out_who, _try_out_times, _try_out_sum, _try_out_add, _try_out_used, _try_out_ok, _try_out_ask,
--          _try_out_done, _try_out_push, _try_out_share, _try_out_mate, _try_out_report, _try_out_diet, _try_out_product,
--          _try_out_photo, _try_out_picture, _try_out_start, _try_out_online. No app role may call them.
-- CHANGED: 14 functions. Each body is whole, from the file named, and the added lines say 0202 (_photo_ticket_ok is
--          written again in another form; its comment says how):
--          crm_push (0024)                      demo_start_gym (0002)            owner_go_online (0010)
--          owner_photo_ticket (0018)            _photo_ticket_ok (0004)          owner_gym_page_photo_slot (0082)
--          owner_save_member_photo (0043)       owner_save_product, two values (0018; the one with three, 0140, calls it)
--          owner_save_diet_plan (0035)          member_trainer_share (0050)      member_trainer_share2 (0053)
--          member_trainer_share3 (0084)         member_mate_share (0040)         member_attach_report (0045)
--          None of 0139, 0178 to 0201 (0190, 0193, 0194, 0195, 0196, 0197, 0199, 0200 and 0201 were read too) replaces one of them.
-- NOT TOUCHED: triggers, gym_members, gym_staff, payments, trial_phones, sign-in, joining, check-in.
--
-- NEVER REFUSED: a delete; a save that adds nothing (the same upload again). In a full gym a small desk save (up to
--   100,000 bytes, which is a receipt, a sale, a check-in, a new member, an edit) still goes in, up to 1,000,000 bytes a day.
-- THE CODE "GYM_FULL TOO_MANY PLAN_BASIC" of crm_push: the panel of today reads TOO_MANY for its sentence, and PLAN_BASIC as
--   "keep it and send it later; the next save is not blocked" (cloud.ts, FINAL_REFUSAL and flushOutbox). A new panel can read
--   GYM_FULL first.
-- THE CODE "PHOTOS_FULL" of owner_save_member_photo: the gym has its 50 or 300 member photos. The panel of today does not know it
--   and says "Something went wrong. Please try again.", as for every code it does not know.
--
-- LOCKS: the counts are written last, after the gym's own rows, so the order is always gym first, count second.
-- COST for a real gym: one read of its row, for a verified gym on trial one more small read. For a demo or new gym: a sum over its own
--   records by the primary key (gym_id first), read without unpacking them: at most about 60,000 rows.
--
-- LATER FILES: a file that replaces one of the 14 functions must start from the body here.
-- STEP 0, the fast OFF switch. Paste the lines between the marks: every limit is off at once, for every gym. No data
--   changes and no other function is replaced. Demo starts and photo tickets do not ask _try_out, so they have their own lines.
--   ON again: run this whole file again.
/* STEP 0 START
create or replace function public._try_out(p_gym uuid) returns text
  language sql stable security definer set search_path = public as $$ select null::text $$;
create or replace function public._try_out_start() returns boolean
  language sql volatile security definer set search_path = public as $$ select true $$;
create or replace function public._photo_ticket_ok(p_name text)
  returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.photo_tickets
    where ticket = split_part(coalesce(p_name, ''), '/', 1) and expires_at > now()
  )
$$;
STEP 0 END */
-- UNDO, for good: 0202_undo.sql, ready to paste (the 14 old bodies, then the drops).
-- Safe to run twice. When it stops at the 3 seconds, nothing was changed: run it again.

set lock_timeout = '3s';

do $$
begin
  if to_regprocedure('public._ip_form(text)') is null then
    raise exception '0202: run 0178 first (it reads the caller''s true address)';
  end if;
end $$;

-- ------------------------------------------------------------------ the counts
-- what: demo_start, bytes (added), written (sent, also when nothing is added), small (small saves of a full gym), pictures.
-- who: a caller's address, 'gym:<id>', or for pictures also 'demo:<address>' / 'new:<address>'.
create table if not exists public.try_out_counts (
  what text not null check (what in ('demo_start', 'bytes', 'written', 'small', 'pictures')),
  who  text not null,
  slot timestamptz not null,
  n    bigint not null default 0,
  primary key (what, who, slot)
);
alter table public.try_out_counts enable row level security;
revoke all on public.try_out_counts from public, anon, authenticated;
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line)
  values ('try_out_counts', 'age', 'slot', 1, null, 'misuse counter: 1 day')
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn;

-- ------------------------------------------------------------------ who has a limit
-- 'demo', 'new', or null = no limit (see the top).
create or replace function public._try_out(p_gym uuid) returns text
  language plpgsql stable security definer set search_path = public as $$
declare g public.gyms;
begin
  select * into g from public.gyms where gym_id = p_gym;
  if g.gym_id is null or g.is_test or g.status is distinct from 'trial'
     or g.plan is not null or g.billing is not null or g.paid_until is not null then return null; end if;
  if exists (select 1 from public.trial_phones t where t.gym_id = p_gym) then return null; end if;
  if exists (select 1 from public.gym_payment_ledger l where l.gym_id = p_gym) then return null; end if;
  if g.group_id is not null and exists (
       select 1 from public.gyms x
        where x.group_id = g.group_id and x.gym_id <> p_gym
          and (x.is_test or x.status = 'active' or x.plan is not null or x.billing is not null or x.paid_until is not null
               or exists (select 1 from public.trial_phones t where t.gym_id = x.gym_id)
               or exists (select 1 from public.gym_payment_ledger l where l.gym_id = x.gym_id))) then return null; end if;
  if g.is_demo or not exists (select 1 from public.gym_staff s where s.gym_id = p_gym) then return 'demo'; end if;
  return 'new';
end $$;

-- The caller's address. None at all (a call that did not come over the internet): the gym counts for itself.
create or replace function public._try_out_who(p_gym uuid) returns text
  language sql stable security definer set search_path = public as $$
  select coalesce(nullif(public._caller_ip(), ''), 'gym:' || p_gym::text)
$$;

-- When our own server does not sign the visitor's address, all its visitors show Cloudflare's one address for servers.
-- They must not stop each other, so that address has 4 times the room.
create or replace function public._try_out_times(p_who text) returns int
  language sql immutable set search_path = public as $$
  select case when p_who = '2a06:98c0:3600::/64' then 4 else 1 end
$$;

-- The count of the last p_hours clock hours, the present one included (1 = only the present one).
create or replace function public._try_out_sum(p_what text, p_who text, p_hours int) returns bigint
  language sql stable security definer set search_path = public as $$
  select coalesce(sum(c.n), 0)::bigint from public.try_out_counts c
   where c.what = p_what and c.who = p_who and c.slot > date_trunc('hour', now()) - make_interval(hours => p_hours)
$$;

create or replace function public._try_out_add(p_what text, p_who text, p_n bigint) returns void
  language sql volatile security definer set search_path = public as $$
  insert into public.try_out_counts(what, who, slot, n) values (p_what, p_who, date_trunc('hour', now()), p_n)
  on conflict (what, who, slot) do update set n = try_out_counts.n + excluded.n
$$;

-- The space of a gym and its branches, as stored. 'desk' = what the panel writes, 'member' = what phones of members write:
-- two sums, so that members cannot use up the room of the desk. pg_column_size does not unpack a value.
create or replace function public._try_out_used(p_gym uuid, p_side text) returns bigint
  language plpgsql stable security definer set search_path = public as $$
declare ids uuid[] := public._branch_ids(p_gym); n bigint;
begin
  if p_side = 'desk' then
    select coalesce((select sum(pg_column_size(r.data) + 200) from public.crm_records r where r.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(d.meals) + pg_column_size(d.assign) + coalesce(pg_column_size(d.notes), 0) + 400)
                       from public.gym_diet_plans d where d.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(s.options) + pg_column_size(s.description) + 400)
                       from public.shop_products s where s.gym_id = any(ids)), 0)
      into n;
  else
    select coalesce((select sum(pg_column_size(p.summary) + coalesce(pg_column_size(p.recent), 0) + 300)
                       from public.gym_progress_summaries p where p.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(w.exercises) + 200) from public.gym_mate_workouts w where w.gym_id = any(ids)), 0)
         + coalesce((select sum(pg_column_size(f.csv) + 300)
                       from public.gym_report_requests q join public.gym_report_files f on f.request_id = q.request_id
                      where q.gym_id = any(ids)), 0)
      into n;
  end if;
  return n;
end $$;

-- ------------------------------------------------------------------ may this save go in?
-- 'yes', 'small' (the gym is full, but this is a small desk save) or 'no'. Reads only.
--   p_grow = bytes added, p_wrote = bytes sent.
create or replace function public._try_out_ok(p_gym uuid, p_kind text, p_side text, p_grow bigint, p_wrote bigint) returns text
  language plpgsql stable security definer set search_path = public as $$
declare
  w text := public._try_out_who(p_gym);
  times int := public._try_out_times(w);
  total bigint := case when p_kind = 'demo' then 5000000 else 30000000 end;
  over_it boolean;
begin
  if p_wrote = 0 then return 'yes'; end if;
  -- Sent in one clock hour from one address: five whole uploads of a full new gym.
  over_it := public._try_out_sum('written', w, 1) + p_wrote > 150000000::bigint * times;
  -- Added in 24 hours from one address, over all its demo and new gyms: two full new gyms.
  if not over_it and p_grow > 0 then
    over_it := public._try_out_sum('bytes', w, 24) + p_grow > 60000000::bigint * times;
  end if;
  if not over_it and p_grow > 0 then
    over_it := public._try_out_used(p_gym, p_side) + p_grow > total;
  end if;
  if not over_it then return 'yes'; end if;
  if p_side = 'desk' and p_wrote <= 100000
     and public._try_out_sum('small', 'gym:' || p_gym::text, 24) + p_wrote <= 1000000 then
    return 'small';
  end if;
  return 'no';
end $$;

-- p_new / p_old = size after and before. p_cap = the most for this one row (an edit that does not grow always fits).
-- null = no limit for this gym; else {ok, grow, wrote}, which goes to _try_out_done after the rows are written.
create or replace function public._try_out_ask(p_gym uuid, p_side text, p_new bigint, p_old bigint, p_cap bigint default null) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare k text := public._try_out(p_gym); grow bigint := greatest(0, p_new - p_old); ok text;
begin
  if k is null then return null; end if;
  if p_cap is not null and p_new > p_cap and grow > 0 then
    ok := 'no';
  else
    ok := public._try_out_ok(p_gym, k, p_side, grow, p_new);
  end if;
  return jsonb_build_object('ok', ok, 'grow', grow, 'wrote', p_new);
end $$;

-- Counts a save that went in. Always last in the caller, and always in this order.
create or replace function public._try_out_done(p_gym uuid, p_room jsonb) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare w text; grow bigint; wrote bigint;
begin
  if p_room is null then return; end if;
  w := public._try_out_who(p_gym); grow := (p_room->>'grow')::bigint; wrote := (p_room->>'wrote')::bigint;
  if wrote > 0 then perform public._try_out_add('written', w, wrote); end if;
  if grow > 0 then perform public._try_out_add('bytes', w, grow); end if;
  if p_room->>'ok' = 'small' then perform public._try_out_add('small', 'gym:' || p_gym::text, wrote); end if;
end $$;

-- ------------------------------------------------------------------ one helper for each door
-- The desk's save. A row that was there already is taken off once, so the same upload again adds nothing.
create or replace function public._try_out_push(p_gym uuid, p_records jsonb) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare new_b bigint; old_b bigint; room jsonb;
begin
  if public._try_out(p_gym) is null then return null; end if;
  select coalesce(sum(coalesce(octet_length((x.value->'d')::text), 0) + 200), 0) into new_b
    from jsonb_array_elements(p_records) x where coalesce(x.value->>'x', 'false') <> 'true';
  select coalesce(sum(octet_length(c.data::text) + 200), 0) into old_b
    from (select distinct x.value->>'k' as k, x.value->>'id' as id
            from jsonb_array_elements(p_records) x where coalesce(x.value->>'x', 'false') <> 'true') e
    join public.crm_records c on c.gym_id = p_gym and c.kind = e.k and c.id = e.id;
  room := public._try_out_ask(p_gym, 'desk', new_b, old_b);
  if room->>'ok' = 'no' then raise exception 'GYM_FULL TOO_MANY PLAN_BASIC'; end if;
  return room;
end $$;

-- A member's training summary. p_keep: the first form (0050) leaves the stored workouts as they are.
create or replace function public._try_out_share(p_gym uuid, p_member uuid, p_summary jsonb, p_recent jsonb, p_keep boolean) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare k text := public._try_out(p_gym); s_old bigint; r_old bigint; room jsonb;
begin
  if k is null then return null; end if;
  select octet_length(p.summary::text) + 300, coalesce(octet_length(p.recent::text), 0) into s_old, r_old
    from public.gym_progress_summaries p where p.member_id = p_member;
  room := public._try_out_ask(p_gym, 'member',
    octet_length(p_summary::text) + 300 + case when p_keep then coalesce(r_old, 0) else coalesce(octet_length(p_recent::text), 0) end,
    coalesce(s_old, 0) + coalesce(r_old, 0), case when k = 'demo' then 100000 else 320000 end);
  if room->>'ok' = 'no' then raise exception 'GYM_FULL'; end if;
  return room;
end $$;

-- The workouts a member shows to gym mates (each share replaces the last one).
create or replace function public._try_out_mate(p_gym uuid, p_member uuid, p_workouts jsonb) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare old_b bigint; room jsonb;
begin
  if public._try_out(p_gym) is null then return null; end if;
  select coalesce(sum(octet_length(w.exercises::text) + 200), 0) into old_b
    from public.gym_mate_workouts w where w.member_id = p_member;
  room := public._try_out_ask(p_gym, 'member', octet_length(p_workouts::text) + 200 * jsonb_array_length(p_workouts), old_b);
  if room->>'ok' = 'no' then raise exception 'GYM_FULL'; end if;
  return room;
end $$;

-- A member's report file. The caller answers TOO_BIG, a code that the phone knows.
create or replace function public._try_out_report(p_gym uuid, p_request uuid, p_csv text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  if public._try_out(p_gym) is null then return null; end if;
  return public._try_out_ask(p_gym, 'member', octet_length(p_csv) + 300,
    coalesce((select octet_length(f.csv) + 300 from public.gym_report_files f where f.request_id = p_request), 0));
end $$;

-- A diet plan (one plan is at most 20,000 bytes since 0035, new or changed).
create or replace function public._try_out_diet(p_gym uuid, p_plan uuid, p_clean jsonb) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare room jsonb;
begin
  if public._try_out(p_gym) is null then return null; end if;
  room := public._try_out_ask(p_gym, 'desk',
    octet_length((p_clean->'meals')::text) + octet_length((p_clean->'assign')::text) + coalesce(octet_length(p_clean->>'notes'), 0) + 400,
    coalesce((select octet_length(d.meals::text) + octet_length(d.assign::text) + coalesce(octet_length(d.notes), 0) + 400
                from public.gym_diet_plans d where d.plan_id = p_plan and d.gym_id = p_gym), 0));
  if room->>'ok' = 'no' then raise exception 'GYM_FULL'; end if;
  return room;
end $$;

-- A shop product: its choices are at most 8,000 bytes.
create or replace function public._try_out_product(p_gym uuid, p_product uuid, p_options jsonb, p_description text) returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare o_old bigint; d_old bigint; room jsonb;
begin
  if public._try_out(p_gym) is null then return null; end if;
  select octet_length(s.options::text), octet_length(s.description) + 400 into o_old, d_old
    from public.shop_products s where s.product_id = p_product and s.gym_id = p_gym;
  if octet_length(p_options::text) > greatest(8000, coalesce(o_old, 0)) then raise exception 'BAD_OPTIONS'; end if;
  room := public._try_out_ask(p_gym, 'desk', octet_length(p_options::text) + coalesce(octet_length(p_description), 0) + 400,
    coalesce(o_old, 0) + coalesce(d_old, 0));
  if room->>'ok' = 'no' then raise exception 'GYM_FULL'; end if;
  return room;
end $$;

-- A member's photo at the desk: 50 members of a demo, 300 of a new gym. A new photo in the place of an old one always fits.
create or replace function public._try_out_photo(p_gym uuid, p_member text, p_size bigint) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare k text := public._try_out(p_gym); w text; old_b bigint; grow bigint;
begin
  if k is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('try_out:photos:' || p_gym::text, 0));
  select octet_length(p.jpeg) into old_b from public.gym_member_photos p where p.gym_id = p_gym and p.member_id = p_member;
  grow := greatest(0, p_size - coalesce(old_b, 0));
  if old_b is null then
    w := public._try_out_who(p_gym);
    if (select count(*) from public.gym_member_photos p where p.gym_id = p_gym) >= (case when k = 'demo' then 50 else 300 end) then
      raise exception 'PHOTOS_FULL';  -- only photos: everything else still saves
    end if;
    if public._try_out_sum('bytes', w, 24) + grow > 60000000::bigint * public._try_out_times(w) then
      raise exception 'GYM_FULL';
    end if;
  end if;
  return jsonb_build_object('ok', 'yes', 'grow', grow, 'wrote', p_size);
end $$;

-- One more picture file (shop, logo, web page)? In 24 hours: a demo 20, a new gym 100; from one address, over all its demos 200,
-- over all its new gyms 300. Only callers of the same gym or the same address wait for each other (always gym first).
create or replace function public._try_out_picture(p_gym uuid) returns boolean
  language plpgsql volatile security definer set search_path = public as $$
declare k text := public._try_out(p_gym); mine text := 'gym:' || p_gym::text; w text; times int; from_here text;
begin
  if k is null then return true; end if;
  w := public._try_out_who(p_gym);
  times := public._try_out_times(w);
  from_here := k || ':' || w;
  perform pg_advisory_xact_lock(hashtextextended('try_out:pictures:' || mine, 0));
  perform pg_advisory_xact_lock(hashtextextended('try_out:pictures:' || from_here, 0));
  if public._try_out_sum('pictures', mine, 24) >= (case when k = 'demo' then 20 else 100 end)
     or public._try_out_sum('pictures', from_here, 24) >= times * (case when k = 'demo' then 200 else 300 end) then
    return false;
  end if;
  perform public._try_out_add('pictures', mine, 1);
  perform public._try_out_add('pictures', from_here, 1);
  return true;
end $$;

-- One more demo from this address? 30 in one clock hour and 100 in 24 hours.
create or replace function public._try_out_start() returns boolean
  language plpgsql volatile security definer set search_path = public as $$
declare ip text := public._caller_ip(); times int;
begin
  if ip = '' then return true; end if;  -- not a call over the internet; the 300 an hour for all still holds
  times := public._try_out_times(ip);
  perform pg_advisory_xact_lock(hashtextextended('try_out:start:' || ip, 0));
  if public._try_out_sum('demo_start', ip, 1) >= 30 * times or public._try_out_sum('demo_start', ip, 24) >= 100 * times then
    return false;
  end if;
  perform public._try_out_add('demo_start', ip, 1);
  return true;
end $$;

-- One more "Go online" from this address? 5 an hour, together with "Create my gym" (0061 counts the same table).
create or replace function public._try_out_online(p_gym uuid) returns boolean
  language plpgsql volatile security definer set search_path = public as $$
declare v_ip text := public._caller_ip();
begin
  if v_ip = '' then return true; end if;
  perform pg_advisory_xact_lock(hashtextextended('try_out:online:' || v_ip, 0));
  if (select count(*) from public.gym_creator_ips c where c.ip = v_ip and c.created_at > now() - interval '1 hour')
     >= 5 * public._try_out_times(v_ip) then return false; end if;
  insert into public.gym_creator_ips(gym_id, ip) values (p_gym, v_ip) on conflict (gym_id) do nothing;
  return true;
end $$;

revoke all on function public._try_out(uuid)                                       from public, anon, authenticated;
revoke all on function public._try_out_who(uuid)                                   from public, anon, authenticated;
revoke all on function public._try_out_times(text)                                 from public, anon, authenticated;
revoke all on function public._try_out_sum(text, text, int)                        from public, anon, authenticated;
revoke all on function public._try_out_add(text, text, bigint)                     from public, anon, authenticated;
revoke all on function public._try_out_used(uuid, text)                            from public, anon, authenticated;
revoke all on function public._try_out_ok(uuid, text, text, bigint, bigint)        from public, anon, authenticated;
revoke all on function public._try_out_ask(uuid, text, bigint, bigint, bigint)     from public, anon, authenticated;
revoke all on function public._try_out_done(uuid, jsonb)                           from public, anon, authenticated;
revoke all on function public._try_out_push(uuid, jsonb)                           from public, anon, authenticated;
revoke all on function public._try_out_share(uuid, uuid, jsonb, jsonb, boolean)    from public, anon, authenticated;
revoke all on function public._try_out_mate(uuid, uuid, jsonb)                     from public, anon, authenticated;
revoke all on function public._try_out_report(uuid, uuid, text)                    from public, anon, authenticated;
revoke all on function public._try_out_diet(uuid, uuid, jsonb)                     from public, anon, authenticated;
revoke all on function public._try_out_product(uuid, uuid, jsonb, text)            from public, anon, authenticated;
revoke all on function public._try_out_photo(uuid, text, bigint)                   from public, anon, authenticated;
revoke all on function public._try_out_picture(uuid)                               from public, anon, authenticated;
revoke all on function public._try_out_start()                                     from public, anon, authenticated;
revoke all on function public._try_out_online(uuid)                                from public, anon, authenticated;

-- ------------------------------------------------------------------ the 14 changed functions (their grants stay as they are)

-- 0024's crm_push. Added (0202).
create or replace function public.crm_push(p_key text, p_base bigint, p_records jsonb, p_push_id uuid default null)
  returns bigint language plpgsql security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); cur bigint; v bigint; r jsonb; k text; rid text; n int; done bigint;
  st public.gym_staff := public._staff(p_key); is_staff boolean; prev jsonb; d jsonb; tk text;
  room jsonb;  -- 0202
begin
  if jsonb_typeof(p_records) is distinct from 'array' then raise exception 'INVALID'; end if;
  n := jsonb_array_length(p_records);
  if n = 0 or n > 1000 then raise exception 'INVALID'; end if;
  select crm_version into cur from public.gyms where gym_id = g for update;
  if p_push_id is not null then
    select version into done from public.crm_push_log where gym_id = g and push_id = p_push_id;
    if done is not null then return done; end if;
  end if;
  if cur is distinct from p_base then raise exception 'STALE'; end if;
  -- 0202: null = this gym has no size limit. A demo or new gym that is full stops here, before anything is written.
  room := public._try_out_push(g, p_records);
  -- 0014: an old owner key or an owner's session may do anything; a Staff session may not.
  is_staff := st.staff_id is not null and st.role = 'staff';
  -- 0021: who is saving, for the receipt history (this transaction only).
  perform set_config('forgeai.actor_id', coalesce(st.staff_id::text, ''), true);
  perform set_config('forgeai.actor_name', coalesce(st.name, 'Owner (old owner key)'), true);
  v := cur + 1;
  for r in select value from jsonb_array_elements(p_records) loop
    k := r->>'k';
    rid := r->>'id';
    if k is null or k not in ('gym','member','plan','membership','payment','visit','enquiry','expense','workout_plan') then raise exception 'INVALID'; end if;
    if rid is null or length(rid) not between 1 and 64 then raise exception 'INVALID'; end if;
    -- Front desk: no plans, expenses or gym details at all.
    if is_staff and k in ('plan','expense','gym') then raise exception 'OWNER_ONLY'; end if;
    if coalesce(r->>'x', 'false') = 'true' then
      -- A check-in or a mistyped expense may be taken back. 0017: so may a member, plan,
      -- membership or receipt that came from an IMPORT (its data carries importId), by the owner
      -- only ("Undo this import"). Anything typed in by hand still can never be deleted.
      if k in ('member','plan','membership','payment') then
        if is_staff then raise exception 'OWNER_ONLY'; end if;
        select data into prev from public.crm_records where gym_id = g and kind = k and id = rid and not deleted;
        if prev is null or coalesce(prev->>'importId', '') = '' then raise exception 'INVALID'; end if;
      elsif k not in ('visit','expense') then
        raise exception 'INVALID';
      end if;
      update public.crm_records set deleted = true, version = v, updated_at = now()
       where gym_id = g and kind = k and id = rid;
    else
      if jsonb_typeof(r->'d') is distinct from 'object' or octet_length((r->'d')::text) > 20000 then
        raise exception 'INVALID';
      end if;
      -- 0018: the import mark is set when a record is first saved, and never after (C8-3).
      select data into prev from public.crm_records where gym_id = g and kind = k and id = rid;
      if prev is not null and coalesce(prev->>'importId', '') <> coalesce(r->'d'->>'importId', '') then
        raise exception 'INVALID';
      end if;
      -- 0018: what the front desk may save (C8-1).
      if is_staff then perform public._staff_write_ok(g, k, rid, r->'d'); end if;
      -- 0021: the receipt and price rules, for every session (owner included).
      if k = 'payment' then
        perform public._receipt_ok(g, rid, r->'d', is_staff);
      elsif k in ('plan', 'membership') then
        perform public._prices_ok(g, k, rid, r->'d');
      elsif k = 'workout_plan' then
        -- 0024: a workout plan's shape (owner and front desk / trainers alike).
        perform public._workout_plan_ok(r->'d');
      end if;
      -- 0019 (C7-12): a NEW receipt or plan says who took the money / sold it: the signed-in
      -- person, from the session (never what the device wrote).
      --  - A front-desk session: ALWAYS (an import mark or a blank does not skip it).
      --  - An owner's session: only when the panel named a taker (collectedBy / soldBy). Records
      --    without one are history: moving a browser gym online, an import. They stay as they are.
      --  - The old owner key (no person): left as written.
      d := r->'d';
      if st.staff_id is not null and prev is null
         and (is_staff
              or (coalesce(d->>'importId', '') = ''
                  and coalesce(d->>(case when k = 'payment' then 'collectedBy' else 'soldBy' end), '') <> '')) then
        if k = 'payment' then
          d := d || jsonb_build_object('collectedBy', st.staff_id::text, 'collectedByName', st.name);
        elsif k = 'membership' then
          d := d || jsonb_build_object('soldBy', st.staff_id::text, 'soldByName', st.name);
        end if;
      elsif prev is not null and k in ('payment', 'membership') then
        -- Once saved, who took the money / sold the plan never changes (a void or a PT session
        -- keeps it), whoever saves the row and whatever the device's copy says.
        foreach tk in array array['collectedBy', 'collectedByName', 'soldBy', 'soldByName'] loop
          if prev ? tk then d := jsonb_set(d, array[tk], prev->tk); else d := d - tk; end if;
        end loop;
      end if;
      -- 0024: a workout plan says who made it (the signed-in person, from the session; the member
      -- sees "From <gym> · <name>"), and keeps it on every later save.
      if k = 'workout_plan' then
        if prev is null then
          d := d - 'createdBy' - 'createdByName';
          if st.staff_id is not null then d := d || jsonb_build_object('createdBy', st.staff_id::text, 'createdByName', st.name); end if;
        else
          foreach tk in array array['createdBy', 'createdByName'] loop
            if prev ? tk then d := jsonb_set(d, array[tk], prev->tk); else d := d - tk; end if;
          end loop;
        end if;
      end if;
      insert into public.crm_records(gym_id, kind, id, data, version)
        values (g, k, rid, d, v)
        on conflict (gym_id, kind, id) do update
          set data = excluded.data, version = v, deleted = false, updated_at = now();
      if k = 'gym' and length(btrim(coalesce(r->'d'->>'name', ''))) > 0 then
        update public.gyms set name = left(btrim(r->'d'->>'name'), 60) where gym_id = g;
      end if;
    end if;
  end loop;
  update public.gyms set crm_version = v where gym_id = g;
  if p_push_id is not null then
    insert into public.crm_push_log(gym_id, push_id, version) values (g, p_push_id, v);
    delete from public.crm_push_log where gym_id = g and at < now() - interval '1 day';
  end if;
  if room is not null then perform public._try_out_done(g, room); end if;  -- 0202
  return v;
end $$;

-- 0002's demo_start_gym. Added (0202).
create or replace function public.demo_start_gym(p_name text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g public.gyms; k text := public._new_key(); n int;
begin
  select count(*) into n from public.gym_owner_keys where created_at > now() - interval '1 hour';
  if n >= 300 then raise exception 'BUSY'; end if;
  if not public._try_out_start() then raise exception 'BUSY'; end if;  -- 0202: 30 an hour, 100 a day for one address
  insert into public.gyms(name, join_code)
    values (coalesce(nullif(left(btrim(coalesce(p_name,'')), 60), ''), 'My Gym'),
            upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)))
    returning * into g;
  insert into public.gym_owner_keys(gym_id, key_hash) values (g.gym_id, public._hash_key(k));
  perform public._seed_shop(g.gym_id);
  return jsonb_build_object('gymId', g.gym_id, 'name', g.name, 'joinCode', g.join_code, 'ownerKey', k);
end $$;

-- 0010's owner_go_online. Added (0202).
create or replace function public.owner_go_online(p_key text, p_name text, p_phone text, p_device text default null)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare g uuid; st public.gym_staff; ph text := public._norm_phone(p_phone);
begin
  select gym_id into g from public.gym_owner_keys where key_hash = public._hash_key(p_key);
  if g is null then raise exception 'BAD_KEY'; end if;
  if ph is null then raise exception 'BAD_PHONE'; end if;
  if length(btrim(coalesce(p_name, ''))) = 0 then raise exception 'EMPTY'; end if;
  perform 1 from public.gyms where gym_id = g for update;
  select * into st from public.gym_staff where gym_id = g and phone = ph and removed_at is null;
  -- 0202: the first time of a demo gym, 5 an hour for one address. A second try of the same gym meets no limit.
  if st.staff_id is null and public._try_out(g) = 'demo' and not public._try_out_online(g) then raise exception 'BUSY'; end if;
  if st.staff_id is null then
    insert into public.gym_staff(gym_id, name, phone, role)
      values (g, left(btrim(p_name), 60), ph, 'owner') returning * into st;
  elsif st.role <> 'owner' then
    raise exception 'PHONE_TAKEN';
  end if;
  return public._signed_in_json(st, public._new_session(st.staff_id, p_device));
end $$;

-- 0018's owner_photo_ticket. Added (0202).
create or replace function public.owner_photo_ticket(p_key text)
  returns text language plpgsql security definer set search_path = public as $$
declare gid uuid := public._owner_only_gym(p_key); t text := public._new_key(); n int;
begin
  delete from public.photo_tickets where expires_at < now();
  select count(*) into n from public.photo_tickets where gym_id = gid;
  if n >= 50 then raise exception 'BUSY'; end if;
  if not public._try_out_picture(gid) then raise exception 'PICTURES_TODAY BUSY'; end if;  -- 0202
  insert into public.photo_tickets(ticket, gym_id, expires_at) values (t, gid, now() + interval '15 minutes');
  return t;
end $$;

-- 0004's _photo_ticket_ok. The first look is 0004's; new (0202): one ticket = one file, over both picture stores. Two uploads on
-- one ticket wait for each other here, so it is volatile: the second look must see what the first upload just saved.
create or replace function public._photo_ticket_ok(p_name text)
  returns boolean language plpgsql volatile security definer set search_path = public as $$
declare t text := split_part(coalesce(p_name, ''), '/', 1);
begin
  if not exists (select 1 from public.photo_tickets where ticket = t and expires_at > now()) then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('photo_ticket:' || t, 0));
  return not exists (
    select 1 from storage.objects o
    where o.bucket_id in ('product-photos', 'gym-logos') and o.name ~>=~ (t || '/') and o.name ~<~ (t || '0'));
end $$;

-- 0082's owner_gym_page_photo_slot. Added (0202).
create or replace function public.owner_gym_page_photo_slot(p_key text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);      -- raises BAD_KEY, or OWNER_ONLY for a desk key
  id text := replace(gen_random_uuid()::text, '-', '');
begin
  delete from public.gym_page_photo_slots where gym_id = g and expires_at < now() - interval '1 day';
  if (select count(*) from public.gym_page_photo_slots where gym_id = g and expires_at > now()) >= 12 then
    return jsonb_build_object('error', 'BUSY');
  end if;
  if (select count(*) from public.gym_page_photo_slots where gym_id = g and created_at > now() - interval '1 day') >= 60 then
    return jsonb_build_object('error', 'TOO_MANY');
  end if;
  if not public._try_out_picture(g) then return jsonb_build_object('error', 'PICTURES_TODAY TOO_MANY'); end if;  -- 0202
  insert into public.gym_page_photo_slots(photo_id, gym_id, expires_at) values (id, g, now() + interval '15 minutes');
  return jsonb_build_object('ok', true, 'gymId', g::text, 'photoId', id, 'path', g::text || '/' || id || '.webp',
                            'url', 'https://join.mettleup.fit/p/' || g::text || '/' || id || '.webp');
end $$;

-- 0043's owner_save_member_photo. Added (0202).
create or replace function public.owner_save_member_photo(p_key text, p_member text, p_jpeg text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  b bytea;
  r public.gym_member_photos;
  room jsonb;  -- 0202
begin
  perform public._roster_member_ok(g, p_member);
  if p_jpeg is null or length(p_jpeg) > 140000 then raise exception 'TOO_BIG'; end if;
  begin
    b := decode(p_jpeg, 'base64');
  exception when others then
    raise exception 'BAD_PHOTO';
  end;
  if octet_length(b) > 100000 then raise exception 'TOO_BIG'; end if;
  if octet_length(b) < 4 or substring(b from 1 for 3) <> '\xffd8ff'::bytea then raise exception 'BAD_PHOTO'; end if;
  room := public._try_out_photo(g, p_member, octet_length(b));  -- 0202
  insert into public.gym_member_photos(gym_id, member_id, jpeg, by_staff, by_name, updated_at)
    values (g, p_member, b, st.staff_id, st.name, now())
  on conflict (gym_id, member_id) do update
    set jpeg = excluded.jpeg, by_staff = excluded.by_staff, by_name = excluded.by_name, updated_at = now()
  returning * into r;
  perform public._try_out_done(g, room);  -- 0202
  return public._member_photo_json(r);
end $$;

-- 0018's owner_save_product. Added (0202).
create or replace function public.owner_save_product(p_key text, p jsonb)
  returns public.shop_products language plpgsql security definer set search_path = public as $$
declare gid uuid := public._owner_only_gym(p_key); pid uuid := nullif(p->>'productId','')::uuid;
        opts jsonb := coalesce(p->'options', '[]'::jsonb); r public.shop_products; s int;
        seen timestamptz; img text := nullif(btrim(coalesce(p->>'imageUrl','')), '');
        has_img boolean := p ? 'imageUrl';
        room jsonb;  -- 0202
begin
  if jsonb_typeof(opts) <> 'array' or jsonb_array_length(opts) > 12 then raise exception 'BAD_OPTIONS'; end if;
  if not public._photo_url_ok(img) then raise exception 'BAD_PHOTO'; end if;
  s := case when jsonb_array_length(opts) > 0 then public._option_stock_sum(opts)
            else greatest(0, coalesce((p->>'stock')::int, 0)) end;
  room := public._try_out_product(gid, pid, opts, p->>'description');  -- 0202
  if pid is null then
    insert into public.shop_products(gym_id, name, category, description, price_p, option_name, options,
        stock, active, art_kind, art_tint, sort, image_url)
      values (gid, btrim(p->>'name'), coalesce(p->>'category','gear'), coalesce(p->>'description',''),
        (p->>'priceP')::int, nullif(btrim(coalesce(p->>'optionName','')), ''), opts, s,
        coalesce((p->>'active')::boolean, true), coalesce(p->>'artKind','tub'), coalesce(p->>'artTint','#E8661F'),
        (select coalesce(max(sort),0) + 1 from public.shop_products where gym_id = gid), img)
      returning * into r;
  else
    select * into r from public.shop_products where product_id = pid and gym_id = gid for update;
    if r.product_id is null then raise exception 'GONE'; end if;
    begin
      seen := (p->>'updatedAt')::timestamptz;
    exception when others then
      seen := null;
    end;
    if seen is null or seen <> r.updated_at then raise exception 'CHANGED'; end if;
    update public.shop_products set
        name = btrim(p->>'name'), category = coalesce(p->>'category', category),
        description = coalesce(p->>'description', description), price_p = (p->>'priceP')::int,
        option_name = nullif(btrim(coalesce(p->>'optionName','')), ''), options = opts, stock = s,
        active = coalesce((p->>'active')::boolean, active), art_kind = coalesce(p->>'artKind', art_kind),
        art_tint = coalesce(p->>'artTint', art_tint),
        image_url = case when has_img then img else image_url end,
        updated_at = now()
      where product_id = pid and gym_id = gid
      returning * into r;
  end if;
  perform public._try_out_done(gid, room);  -- 0202
  return r;
end $$;

-- 0035's owner_save_diet_plan. Added (0202).
create or replace function public.owner_save_diet_plan(p_key text, p_plan jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  c jsonb := public._diet_clean(p_plan);
  rid uuid;
  r public.gym_diet_plans;
  room jsonb;  -- 0202
begin
  if p_plan ? 'id' and jsonb_typeof(p_plan->'id') = 'string' then
    begin
      rid := (p_plan->>'id')::uuid;
    exception when others then
      raise exception 'NOT_FOUND';
    end;
  end if;
  room := public._try_out_diet(g, rid, c);  -- 0202
  if rid is null then
    insert into public.gym_diet_plans(gym_id, title, goal, kcal, protein_g, meals, notes, assign, created_by, created_by_name)
      values (g, c->>'title', c->>'goal', (c->>'kcal')::int, (c->>'proteinG')::int, c->'meals', c->>'notes', c->'assign',
              st.staff_id, case when st.staff_id is null then null else st.name end)
      returning * into r;
  else
    select * into r from public.gym_diet_plans where plan_id = rid and gym_id = g for update;
    if r.plan_id is null then raise exception 'NOT_FOUND'; end if;
    if r.withdrawn then raise exception 'WITHDRAWN'; end if;
    update public.gym_diet_plans
       set title = c->>'title', goal = c->>'goal', kcal = (c->>'kcal')::int, protein_g = (c->>'proteinG')::int,
           meals = c->'meals', notes = c->>'notes', assign = c->'assign', updated_at = now()
     where plan_id = rid
     returning * into r;
  end if;
  perform public._try_out_done(g, room);  -- 0202
  return public._diet_json(r);
end $$;

-- 0050's member_trainer_share. Added (0202).
create or replace function public.member_trainer_share(p_key text, p_summary jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.gym_members := public._member(p_key); c jsonb; link jsonb;
  room jsonb;  -- 0202
begin
  c := public._trainer_clean(p_summary);
  if exists (select 1 from public.gyms where gym_id = m.gym_id and status = 'suspended') then raise exception 'SUSPENDED'; end if;
  room := public._try_out_share(m.gym_id, m.member_id, c, null, true);  -- 0202
  link := public._member_roster_link(p_key);
  insert into public.gym_progress_summaries(member_id, gym_id, roster_id, summary, updated_at)
    values (m.member_id, m.gym_id, link->>'rosterId', c, now())
  on conflict (member_id) do update
    set gym_id = excluded.gym_id, roster_id = excluded.roster_id, summary = excluded.summary, updated_at = now();
  perform public._try_out_done(m.gym_id, room);  -- 0202
  return jsonb_build_object('ok', true, 'on', true);
end $$;

-- 0053's member_trainer_share2. Added (0202).
create or replace function public.member_trainer_share2(p_key text, p_summary jsonb, p_recent jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.gym_members := public._member(p_key); c jsonb; rc jsonb; link jsonb;
  room jsonb;  -- 0202
begin
  c := public._trainer_clean(p_summary);
  rc := public._trainer_recent_clean(p_recent);
  if exists (select 1 from public.gyms where gym_id = m.gym_id and status = 'suspended') then raise exception 'SUSPENDED'; end if;
  room := public._try_out_share(m.gym_id, m.member_id, c, rc, false);  -- 0202
  link := public._member_roster_link(p_key);
  insert into public.gym_progress_summaries(member_id, gym_id, roster_id, summary, recent, updated_at)
    values (m.member_id, m.gym_id, link->>'rosterId', c, rc, now())
  on conflict (member_id) do update
    set gym_id = excluded.gym_id, roster_id = excluded.roster_id, summary = excluded.summary,
        recent = excluded.recent, updated_at = now();
  perform public._try_out_done(m.gym_id, room);  -- 0202
  return jsonb_build_object('ok', true, 'on', true);
end $$;

-- 0084's member_trainer_share3. Added (0202).
create or replace function public.member_trainer_share3(p_key text, p_summary jsonb, p_recent jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.gym_members := public._member(p_key); c jsonb; rc jsonb; link jsonb;
  room jsonb;  -- 0202
begin
  c := public._trainer_clean(p_summary);
  rc := public._trainer_year_clean(p_recent);
  if exists (select 1 from public.gyms where gym_id = m.gym_id and status = 'suspended') then raise exception 'SUSPENDED'; end if;
  room := public._try_out_share(m.gym_id, m.member_id, c, rc, false);  -- 0202
  link := public._member_roster_link(p_key);
  insert into public.gym_progress_summaries(member_id, gym_id, roster_id, summary, recent, updated_at)
    values (m.member_id, m.gym_id, link->>'rosterId', c, rc, now())
  on conflict (member_id) do update
    set gym_id = excluded.gym_id, roster_id = excluded.roster_id, summary = excluded.summary,
        recent = excluded.recent, updated_at = now();
  perform public._try_out_done(m.gym_id, room);  -- 0202
  return jsonb_build_object('ok', true, 'on', true);
end $$;

-- 0040's member_mate_share. Added (0202).
create or replace function public.member_mate_share(p_key text, p_profile jsonb)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m public.gym_members := public._member(p_key);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  p jsonb := p_profile; w jsonb; e jsonb; dt date; nm text; bio text;
  exs jsonb; n int := 0; seen text[] := '{}';
  room jsonb;  -- 0202
begin
  if m.left_at is not null then raise exception 'BAD_KEY'; end if;
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 40000 then raise exception 'INVALID'; end if;
  if exists (select 1 from jsonb_object_keys(p) k where k not in ('bio', 'workouts')) then raise exception 'INVALID'; end if;
  if jsonb_typeof(p->'workouts') is distinct from 'array' or jsonb_array_length(p->'workouts') > 30 then raise exception 'INVALID'; end if;
  if p ? 'bio' and jsonb_typeof(p->'bio') not in ('string', 'null') then raise exception 'INVALID'; end if;
  bio := nullif(btrim(regexp_replace(coalesce(p->>'bio', ''), '\s+', ' ', 'g')), '');
  if length(bio) > 160 then raise exception 'INVALID'; end if;
  if exists (select 1 from public.gyms where gym_id = m.gym_id and status = 'suspended') then raise exception 'SUSPENDED'; end if;

  -- Check every workout before anything is written. Any slip inside (a cast that fails included) is INVALID.
  begin
  for w in select value from jsonb_array_elements(p->'workouts') loop
    if jsonb_typeof(w) is distinct from 'object'
       or exists (select 1 from jsonb_object_keys(w) k where k not in ('id', 'd', 'name', 'min', 'kg', 'ex'))
       or jsonb_typeof(w->'id') is distinct from 'string' or (w->>'id') !~ '^[A-Za-z0-9_-]{1,64}$'
       or jsonb_typeof(w->'d') is distinct from 'string' or (w->>'d') !~ '^\d{4}-\d{2}-\d{2}$'
       or jsonb_typeof(w->'name') is distinct from 'string' or length(btrim(w->>'name')) > 60
       or jsonb_typeof(w->'min') is distinct from 'number' or (w->>'min')::numeric not between 0 and 1440
       or jsonb_typeof(w->'kg') is distinct from 'number' or (w->>'kg')::numeric not between 0 and 60000
       or jsonb_typeof(w->'ex') is distinct from 'array' or jsonb_array_length(w->'ex') > 8 then
      raise exception 'INVALID';
    end if;
    if (w->>'id') = any(seen) then raise exception 'INVALID'; end if;
    seen := seen || (w->>'id');
    begin
      dt := (w->>'d')::date;
    exception when others then
      raise exception 'INVALID';
    end;
    if to_char(dt, 'YYYY-MM-DD') <> w->>'d' then raise exception 'INVALID'; end if;
    for e in select value from jsonb_array_elements(w->'ex') loop
      if jsonb_typeof(e) is distinct from 'object'
         or exists (select 1 from jsonb_object_keys(e) k where k not in ('n', 'k', 'w', 'r'))
         or jsonb_typeof(e->'n') is distinct from 'string' or length(btrim(e->>'n')) not between 1 and 40
         or (e ? 'k' and jsonb_typeof(e->'k') not in ('string', 'null'))
         or (jsonb_typeof(e->'k') = 'string' and (e->>'k') !~ '^[A-Za-z0-9_.-]{1,40}$')
         or jsonb_typeof(e->'w') is distinct from 'number' or (e->>'w')::numeric not between 0 and 1000
         or jsonb_typeof(e->'r') is distinct from 'number' or (e->>'r')::numeric not between 0 and 1000 then
        raise exception 'INVALID';
      end if;
    end loop;
  end loop;
  exception when others then
    raise exception 'INVALID';
  end;

  room := public._try_out_mate(m.gym_id, m.member_id, p->'workouts');  -- 0202
  insert into public.gym_mate_profiles(gym_id, member_id, bio, updated_at)
    values (m.gym_id, m.member_id, bio, now())
  on conflict (member_id) do update set gym_id = excluded.gym_id, bio = excluded.bio, updated_at = now();

  delete from public.gym_mate_workouts where member_id = m.member_id;
  for w in select value from jsonb_array_elements(p->'workouts') loop
    dt := (w->>'d')::date;
    continue when dt < today - 59 or dt > today + 1;
    nm := btrim(regexp_replace(w->>'name', '\s+', ' ', 'g'));
    if nm = '' then nm := 'Workout'; end if;
    select coalesce(jsonb_agg(jsonb_build_object(
             'n', btrim(regexp_replace(x.value->>'n', '\s+', ' ', 'g')),
             'k', case when jsonb_typeof(x.value->'k') = 'string' then x.value->>'k' else null end,
             'w', round((x.value->>'w')::numeric, 1),
             'r', trunc((x.value->>'r')::numeric)::int) order by x.ord), '[]'::jsonb)
      into exs
      from jsonb_array_elements(w->'ex') with ordinality x(value, ord);
    insert into public.gym_mate_workouts(gym_id, member_id, workout_id, day, name, minutes, kg, exercises)
      values (m.gym_id, m.member_id, w->>'id', dt, nm, trunc((w->>'min')::numeric)::int, round((w->>'kg')::numeric), exs);
    n := n + 1;
  end loop;

  perform public._mate_cleanup(m.gym_id);
  perform public._try_out_done(m.gym_id, room);  -- 0202
  return jsonb_build_object('ok', true, 'workouts', n);
end $$;

-- 0045's member_attach_report. Added (0202).
create or replace function public.member_attach_report(p_key text, p_request uuid, p_csv text, p_workouts int, p_sets int)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  link jsonb := public._member_roster_link(p_key);
  g uuid;
  r public.gym_report_requests;
  d record;
  room jsonb;  -- 0202
begin
  if link ? 'error' then return link; end if;
  g := (link->>'gymId')::uuid;
  perform public._report_tidy(g);
  select * into r from public.gym_report_requests
   where request_id = p_request and gym_id = g and roster_id = link->>'rosterId' for update;
  if r.request_id is null or r.status not in ('pending', 'sent') then return jsonb_build_object('error', 'GONE'); end if;
  if r.agreed_at is null then return jsonb_build_object('error', 'NOT_AGREED'); end if;
  if (select status from public.gyms where gym_id = g) = 'suspended' then
    return jsonb_build_object('error', 'SUSPENDED');
  end if;
  if p_csv is not null and length(p_csv) > 3000000 then return jsonb_build_object('error', 'TOO_BIG'); end if;
  if p_csv is null or left(p_csv, 20) <> '"title","start_time"'
     or p_workouts is null or p_workouts not between 0 and 100000
     or p_sets is null or p_sets not between 0 and 2000000 then
    return jsonb_build_object('error', 'BAD_FILE');
  end if;
  begin
    select * into d from public._report_csv_days(p_csv);
  exception when others then
    -- A time the server cannot read as a day: the file is not the app's own export.
    return jsonb_build_object('error', 'BAD_FILE');
  end;
  if d.first_day is not null and d.first_day < r.from_day then
    return jsonb_build_object('error', 'TOO_EARLY');
  end if;
  room := public._try_out_report(g, r.request_id, p_csv);  -- 0202
  if room->>'ok' = 'no' then return jsonb_build_object('error', 'TOO_BIG'); end if;  -- 0202
  insert into public.gym_report_files(request_id, gym_id, csv, workouts, sets, first_day, last_day)
    values (r.request_id, g, p_csv, p_workouts, p_sets, d.first_day, d.last_day)
  on conflict (request_id) do update
    set csv = excluded.csv, workouts = excluded.workouts, sets = excluded.sets,
        first_day = excluded.first_day, last_day = excluded.last_day, made_at = now();
  update public.gym_report_requests
     set status = 'sent', sent_at = now(), expires_at = now() + interval '30 days'
   where request_id = r.request_id returning * into r;
  perform public._try_out_done(g, room);  -- 0202
  return jsonb_build_object('ok', true, 'request', public._report_request_json(r));
end $$;

notify pgrst, 'reload schema';
