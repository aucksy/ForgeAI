-- 0141 R-947 (family D-14, finding FN-L8-phone-cloud-backup-ai-02): a very long workout fits the member's cloud copy.
--
-- WHY. 0032 refused any one item over 32,768 characters (about 500 sets). The phone then left that workout out of the
-- copy (copyPlan.ts `tooBig`) while Settings said everything was saved. Splitting a workout into parts was rejected at
-- G2 (it breaks "newest edit wins" and the delete limits). Instead one item may now be up to 131,072 characters (128 KB,
-- about 2,000 sets: no real workout comes near it). Above that the phone keeps saying so honestly (words wait for the
-- owner's yes).
--
-- ORDER. This file must be LIVE before any phone version that sends items over 32,768 characters (pack.ts
-- MAX_PACKED_CHARS stays 32768 until then). An older phone never sends more than 32,768, so nothing breaks for it.
--
-- SIZE. 30,000 rows a member is unchanged (COPY_FULL). A 128 KB row is TOASTed (compressed, out of line); one such
-- workout a year per member changes the 400 MB sum in 0032 by well under 1%.
--
-- CHANGES. The table's check on data length and member_copy_put's TOO_BIG line; nothing else (grants stay: create or
-- replace keeps them). Re-running this file is safe.

set lock_timeout = '3s';

alter table public.member_items drop constraint if exists member_items_data_check;
alter table public.member_items add constraint member_items_data_check check (data is null or length(data) <= 131072);

create or replace function public.member_copy_put(p_items jsonb) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  it jsonb;
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  have int;
  fresh int;
  saved int := 0;
  older_ids jsonb;
begin
  if uid is null then raise exception 'SIGN_IN'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'INVALID'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'TOO_MANY'; end if;
  if jsonb_array_length(p_items) = 0 then return jsonb_build_object('saved', 0, 'older', 0, 'olderIds', '[]'::jsonb); end if;

  -- Every item is checked before anything is written: one bad item refuses the whole call.
  for it in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(it) <> 'object'
       or jsonb_typeof(it->'k') is distinct from 'string' or (it->>'k') not in ('w', 'r', 'x', 'p', 'b', 'm', 'f', 'u')
       or jsonb_typeof(it->'i') is distinct from 'string' or length(it->>'i') not between 1 and 64
       or jsonb_typeof(it->'e') is distinct from 'number' or (it->>'e')::numeric <= 0
       or not (it ? 'd') or jsonb_typeof(it->'d') not in ('string', 'null')
       or (it ? 'v' and (jsonb_typeof(it->'v') <> 'number' or (it->>'v')::numeric not between 1 and 100)) then
      raise exception 'INVALID';
    end if;
    if length(it->>'d') > 131072 then raise exception 'TOO_BIG'; end if;  -- R-947: was 32768
  end loop;

  -- Room for the new rows (updates of rows already there always fit).
  select count(*) into have from public.member_items where member_id = uid;
  select count(distinct (x->>'k', x->>'i')) into fresh from jsonb_array_elements(p_items) x
   where not exists (select 1 from public.member_items m
                      where m.member_id = uid and m.kind = x->>'k' and m.item_id = x->>'i');
  if have + fresh > public._copy_max_rows() then raise exception 'COPY_FULL'; end if;

  -- The same id twice in one call: the newest edit of it is the one kept. Items the server already
  -- holds a newer edit of are not written and come back in olderIds (the phone brings them in).
  with c as (
    select distinct on (x->>'k', x->>'i') x->>'k' as kind, x->>'i' as item_id,
           coalesce((x->>'v')::smallint, 1::smallint) as v, x->>'d' as data,
           -- A phone whose clock runs far ahead cannot lock a row for ever: at most a day ahead
           -- (capped BEFORE the cast, so a huge number is refused by nothing and stored as the cap).
           least(floor((x->>'e')::numeric), (now_ms + 86400000)::numeric)::bigint as edited_at
      from jsonb_array_elements(p_items) x
     order by x->>'k', x->>'i', (x->>'e')::numeric desc),
  w as (
    insert into public.member_items as m (member_id, kind, item_id, v, data, edited_at, saved_at)
    select uid, c.kind, c.item_id, c.v, c.data, c.edited_at, now() from c
    on conflict (member_id, kind, item_id) do update
       set v = excluded.v, data = excluded.data, edited_at = excluded.edited_at, saved_at = now()
     where m.edited_at <= excluded.edited_at
    returning m.kind, m.item_id)
  select (select count(*) from w),
         coalesce((select jsonb_agg(jsonb_build_object('k', c.kind, 'i', c.item_id) order by c.kind, c.item_id) from c
                    where not exists (select 1 from w where w.kind = c.kind and w.item_id = c.item_id)), '[]'::jsonb)
    into saved, older_ids;
  return jsonb_build_object('saved', saved, 'older', jsonb_array_length(older_ids), 'olderIds', older_ids);
end $$;
