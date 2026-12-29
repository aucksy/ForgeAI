-- Undo of 0224. The same swaps the other way; no row changes. Needs the owner's own yes. Safe to run twice.
begin;
set local lock_timeout = '3s';
do $u$
declare d text; r record; n int;
begin
  for r in select * from (values
    ('public._hq_gym_counts(uuid)', $a$ /* 0224: */ and coalesce(r.data->>'archived', 'false') <> 'true')$a$, ')'),
    ('public.hq_groups(text)', $a$ /* 0224: */ and coalesce(r.data->>'archived', 'false') <> 'true')$a$, ')'),
    ('public.hq_system(text)', $a$ /* 0224: */ and coalesce(data->>'archived', 'false') <> 'true')$a$, ')'),
    ('public.owner_set_order_status(text, uuid, text)', $a$
    -- 0224: "Collected" by mistake. Only the owner (OWNER_ONLY for the desk), and only for 7 days.
    or (r.status = 'collected' and p_status = 'ready' and r.updated_at > now() - interval '7 days'
        and public._owner_only_gym(p_key) = gid)$a$, ''),
    ('public._push_note_order()', $a$if new.status = 'ready' and old.status = 'collected' then
        null; -- 0224: the owner took "Collected" back. The member knows this order.
      elsif new.status = 'ready' then$a$, $b$if new.status = 'ready' then$b$)
  ) v(fn, had, back) loop
    d := replace(pg_get_functiondef(r.fn::regprocedure), chr(13), '');
    r.had := replace(r.had, chr(13), ''); r.back := replace(r.back, chr(13), '');
    n := (length(d) - length(replace(d, r.had, ''))) / length(r.had);
    if n = 0 then continue; end if;
    if n <> 1 then raise exception '0224 undo: % expected 1 match, found %. Nothing was changed.', r.fn, n; end if;
    execute replace(d, r.had, r.back);
  end loop;
end $u$;
drop trigger if exists crm_records_offer_day_goes on public.crm_records;
drop function if exists public._offer_day_goes();
notify pgrst, 'reload schema';
commit;
