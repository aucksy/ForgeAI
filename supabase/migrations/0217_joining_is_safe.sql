-- 0217 (27 Dec 2026): one address cannot use up all joins of a gym, and a paused gym takes no new entries.
-- NOT APPLIED until the owner's yes that names this file. Test: 0217_joining_is_safe.test.sql.
-- CHANGED:
--   member_join (0020 with 0151's part), by one checked text swap just before the count of the whole gym, so the same join again (0020)
--     and a signed-in person who has an entry already (0151) come in as before.
--     1. a gym that MettleUp paused: 'SUSPENDED'. The app of today says "Couldn't join just now. Try again."
--     2. NEW entries at one gym from one address: at most 250 in one clock hour (4 times that for our own server's shared address,
--        0202) and at most 450 in two, else 'BUSY' ("Lots of people are joining right now"). A gym's own Wi-Fi with 200 joins an hour
--        passes (F465), and one address alone never reaches the 500 of the whole gym. It adds first and looks after: a refusal takes its own count back.
--   _member_fresh_install (0151): one line. In a paused gym the update of the leaderboard row was refused, and with it the way back to the old
--     entry; so a signed-in person on a new phone got a second entry. Now they get their own entry.
-- COUNT: table try_out_counts (0202), what = 'join', who = '<gym id>|<address>', kept 1 day. No name, no number.
-- NOT here: a limit on guesses of the join code. The code stands on the gym's posters, and a guess gives only the gym's name.
-- UNDO: 0217_undo.sql. IMPORTANT: 0202_undo.sql may run only after 0217_undo.sql (member_join calls functions of 0202).
-- Safe to run twice. When it stops at the 3 seconds, nothing was changed: run it again.
set lock_timeout = '3s';

create or replace function public._member_fresh_install(p_member uuid) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare prev text := coalesce(current_setting('forgeai.hq', true), 'off');  -- 0217
begin
  delete from public.member_push_tokens where member_id = p_member;
  delete from public.member_push_notes where member_id = p_member;
  delete from public.gym_mate_profiles where member_id = p_member;
  delete from public.gym_progress_summaries where member_id = p_member;
  perform set_config('forgeai.hq', 'on', true);  -- 0217: the check of a paused gym (0037) lets this one line through
  update public.gym_member_board set show_name = false, updated_at = now() where member_id = p_member and show_name;
  perform set_config('forgeai.hq', prev, true);
end $$;

do $mig$
declare d text; hits int;
  at_ text := E'  select count(*) into n from public.gym_members where gym_id = g.gym_id and joined_at > now() - interval ''1 hour'';\n';
begin
  if to_regprocedure('public._try_out_add(text, text, bigint)') is null then raise exception '0217: run 0202 first'; end if;
  if position('''join''' in (select pg_get_constraintdef(oid) from pg_constraint where conname = 'try_out_counts_what_check')) = 0
     and position('a-z' in (select pg_get_constraintdef(oid) from pg_constraint where conname = 'try_out_counts_what_check')) = 0 then
    alter table public.try_out_counts drop constraint try_out_counts_what_check;
    alter table public.try_out_counts add constraint try_out_counts_what_check check (what ~ '^[a-z_]{3,20}$');  -- the same line as in 0218
  end if;

  select replace(pg_get_functiondef(p.oid), chr(13), '') into strict d
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname = 'member_join' and pg_get_function_identity_arguments(p.oid) like '%uuid%';
  if position('_try_out_add(''join''' in d) > 0 then return; end if;
  if position('_member_reuse' in d) = 0 then raise exception '0217: run 0151 first'; end if;
  hits := (length(d) - length(replace(d, at_, ''))) / length(at_);
  if hits <> 1 then raise exception '0217: member_join expected 1 hit, found %', hits; end if;
  execute replace(d, at_,
      E'  -- 0217: a paused gym takes no new entries, and one address cannot use up the joins of the whole gym.\n'
   || E'  if g.status = ''suspended'' then raise exception ''SUSPENDED''; end if;\n'
   || E'  if public._caller_ip() <> '''' then\n'
   || E'    perform public._try_out_add(''join'', g.gym_id::text || ''|'' || public._caller_ip(), 1);\n'
   || E'    if public._try_out_sum(''join'', g.gym_id::text || ''|'' || public._caller_ip(), 1) > 250 * public._try_out_times(public._caller_ip())\n'
   || E'       or public._try_out_sum(''join'', g.gym_id::text || ''|'' || public._caller_ip(), 2) > 450 then raise exception ''BUSY''; end if;\n'
   || E'  end if;\n'
   || E'  -- 0217 end\n' || at_);
end $mig$;
