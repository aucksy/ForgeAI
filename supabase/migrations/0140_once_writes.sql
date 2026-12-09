-- NOT APPLIED LIVE. Written 9 Dec 2026 (R-946 slice 1c, family D-09). The live apply waits for the owner's yes, after
-- 0139. SQL Editor -> paste this file -> Run. Additive and re-runnable. Test: supabase/tests/0140_once_writes.sql.
--
-- 0140: more writes that a retry after a lost answer (or a double tap) never saves twice, through 0139's once_keys.
-- Each gets a twin with one more argument, p_once, and NO defaults, so PostgREST never finds two matches and old
-- callers keep the function they had (design note docs/designs/R-946.md, "Slice 1 build").
--   owner_save_product(key, p, once)             a new product is made once; a retry answers the same product.
--   owner_add_stock(key, product, option, delta, once)   "Add 10" adds once; a retry answers the product as it is.
--   owner_send_message(key, kind, title, body, to, send_at, once)   one message (assistant and Messages page).
--   gym_page_ask_send(slug, name, phone, question, consent, once)   "Ask the gym" saves and alerts once.
--   self_join_send(..., website, once)           Join online: a retry gets the FIRST answer (enquiry id, amount,
--                                                trial days), never "number check failed" or "free trial used".
-- Websites have no person signed in: their actor is 'web' and the key is a random id the page made (16 letters +
-- a content hash), so it cannot be guessed. Stored answers: ids, dates, amounts and the gym's own names only.
-- The old functions return refusals as {error}; the twins then delete the once row (_once_drop), so a refusal is
-- never stored and the same id can save once the problem is fixed.
-- Undo: drop the five 'p_once' twins below and public._once_drop(text, text, uuid, text).
set lock_timeout = '3s';

create or replace function public._once_drop(p_scope text, p_key text, p_gym uuid, p_actor text)
  returns void language plpgsql security definer set search_path = public as $$
declare k text := nullif(btrim(coalesce(p_key, '')), '');
begin
  if k is null then return; end if;
  delete from public.once_keys where scope = p_scope and gym_id = p_gym and actor = p_actor and key = k;
end $$;

-- ------------------------------------------------------------------ shop (owner key)
create or replace function public.owner_save_product(p_key text, p jsonb, p_once text)
  returns public.shop_products language plpgsql security definer set search_path = public as $$
declare
  gid uuid := public._owner_only_gym(p_key);
  who text := coalesce((public._staff(p_key)).staff_id::text, 'owner');
  prev jsonb; r public.shop_products;
begin
  prev := public._once_begin('owner_save_product', p_once, gid, who);
  if prev is not null then
    select * into r from public.shop_products where product_id = (prev->>'product')::uuid and gym_id = gid;
    if r.product_id is null then raise exception 'GONE'; end if;
    return r;
  end if;
  r := public.owner_save_product(p_key, p);
  perform public._once_done('owner_save_product', p_once, gid, who, jsonb_build_object('product', r.product_id));
  return r;
end $$;

create or replace function public.owner_add_stock(p_key text, p_product uuid, p_option text, p_delta int, p_once text)
  returns public.shop_products language plpgsql security definer set search_path = public as $$
declare
  gid uuid := public._owner_only_gym(p_key);
  who text := coalesce((public._staff(p_key)).staff_id::text, 'owner');
  prev jsonb; r public.shop_products;
begin
  prev := public._once_begin('owner_add_stock', p_once, gid, who);
  if prev is not null then
    select * into r from public.shop_products where product_id = (prev->>'product')::uuid and gym_id = gid;
    if r.product_id is null then raise exception 'GONE'; end if;
    return r;
  end if;
  r := public.owner_add_stock(p_key, p_product, p_option, p_delta);
  perform public._once_done('owner_add_stock', p_once, gid, who, jsonb_build_object('product', r.product_id));
  return r;
end $$;

-- ------------------------------------------------------------------ messages to members (owner key)
create or replace function public.owner_send_message(p_key text, p_kind text, p_title text, p_body text,
                                                     p_to uuid[], p_send_at timestamptz, p_once text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare
  g uuid := public._owner_only_gym(p_key);
  who text := coalesce((public._staff(p_key)).staff_id::text, 'owner');
  prev jsonb; r jsonb; m public.gym_messages;
begin
  prev := public._once_begin('owner_send_message', p_once, g, who);
  if prev is not null then
    select * into m from public.gym_messages where message_id = (prev->>'message')::uuid and gym_id = g;
    if m.message_id is null then raise exception 'GONE'; end if;
    return public._message_json(m) || jsonb_build_object('recipients', m.recipients, 'seen', 0, 'withdrawn', false,
      'sendAt', m.send_at, 'toGroup', m.to_group, 'again', true);
  end if;
  r := public.owner_send_message(p_key, p_kind, p_title, p_body, p_to, p_send_at);
  perform public._once_done('owner_send_message', p_once, g, who, jsonb_build_object('message', r->>'id'));
  return r;
end $$;

-- ------------------------------------------------------------------ websites (no sign-in: actor 'web')
create or replace function public.gym_page_ask_send(p_slug text, p_name text, p_phone text, p_question text,
                                                    p_consent boolean, p_once text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare gid uuid; prev jsonb; r jsonb;
begin
  select gym_id into gid from public.gym_pages where slug = lower(btrim(coalesce(p_slug, '')));
  if gid is null then return public.gym_page_ask_send(p_slug, p_name, p_phone, p_question, p_consent); end if;
  prev := public._once_begin('gym_page_ask_send', p_once, gid, 'web');
  if prev is not null then return prev || jsonb_build_object('again', true); end if;
  r := public.gym_page_ask_send(p_slug, p_name, p_phone, p_question, p_consent);
  if coalesce((r->>'ok')::boolean, false) then
    perform public._once_done('gym_page_ask_send', p_once, gid, 'web', jsonb_build_object('ok', true));
  else
    perform public._once_drop('gym_page_ask_send', p_once, gid, 'web');
  end if;
  return r;
end $$;

create or replace function public.self_join_send(p_code text, p_name text, p_proof text, p_gender text, p_plan text,
                                                 p_start text, p_adult boolean, p_health boolean, p_lang text,
                                                 p_website text, p_once text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare gid uuid; prev jsonb; r jsonb;
begin
  select gym_id into gid from public.gyms where join_code = upper(btrim(coalesce(p_code, '')));
  if gid is null or btrim(coalesce(p_website, '')) <> '' then
    return public.self_join_send(p_code, p_name, p_proof, p_gender, p_plan, p_start, p_adult, p_health, p_lang, p_website);
  end if;
  -- Looked up BEFORE the number proof: the first try used the proof up, so a retry must not ask for it again.
  prev := public._once_begin('self_join_send', p_once, gid, 'web');
  if prev is not null then return prev || jsonb_build_object('again', true); end if;
  r := public.self_join_send(p_code, p_name, p_proof, p_gender, p_plan, p_start, p_adult, p_health, p_lang, p_website);
  if coalesce((r->>'ok')::boolean, false) and r ? 'enquiryId' then
    -- The whole answer: the gym's and the plan's names, dates, the amount and the enquiry id. No person's details.
    perform public._once_done('self_join_send', p_once, gid, 'web', r);
  else
    perform public._once_drop('self_join_send', p_once, gid, 'web');
  end if;
  return r;
end $$;

-- ------------------------------------------------------------------ who may call
revoke all on function public._once_drop(text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.owner_save_product(text, jsonb, text) from public;
revoke all on function public.owner_add_stock(text, uuid, text, int, text) from public;
revoke all on function public.owner_send_message(text, text, text, text, uuid[], timestamptz, text) from public;
revoke all on function public.gym_page_ask_send(text, text, text, text, boolean, text) from public;
revoke all on function public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text, text) from public;
grant execute on function public.owner_save_product(text, jsonb, text) to anon, authenticated;
grant execute on function public.owner_add_stock(text, uuid, text, int, text) to anon, authenticated;
grant execute on function public.owner_send_message(text, text, text, text, uuid[], timestamptz, text) to anon, authenticated;
grant execute on function public.gym_page_ask_send(text, text, text, text, boolean, text) to anon, authenticated;
grant execute on function public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
