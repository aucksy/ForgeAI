-- R-950 slice 3 test (0149): "Renew my plan" reads each plan's price. Runs in CI after every migration
-- (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an error, so it changes nothing:
--   "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0149 this test fails (no priceP in the answer). Fake numbers only.

create or replace function pg_temp.t149_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

do $$
declare
  gid uuid;
  ka text := 't149-member-a';
  td date := (now() at time zone 'Asia/Kolkata')::date;
  fails text := ''; checks int := 0; r jsonb; q jsonb;
begin
  insert into public.gyms(name, join_code, crm_version) values ('T149 Gym', 'T149GA', 1) returning gym_id into gid;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'plan', 'pl-gold', '{"name":"Gold 3 months","durationUnit":"month","durationCount":3,"priceP":300000,"joiningFeeP":50000,"active":true,"sortOrder":1}', 1),
    (gid, 'plan', 'pl-free', '{"name":"Free week","durationUnit":"week","durationCount":1,"active":true,"sortOrder":2}', 1),
    (gid, 'plan', 'pl-odd', '{"name":"Odd price","durationUnit":"month","durationCount":1,"priceP":"12.5","active":true,"sortOrder":3}', 1),
    (gid, 'member', 'm-asha', '{"fullName":"Asha Verma","phone":"+919000149001"}', 1),
    (gid, 'membership', 'ms-a', jsonb_build_object('memberId','m-asha','planId','pl-gold','startsOn', to_char(td - 100, 'YYYY-MM-DD'),
       'endsOn', to_char(td - 10, 'YYYY-MM-DD'), 'cancelled', false), 1);
  insert into public.gym_members(gym_id, name, checkin_phone, key_hash, phone_checked_at) values
    (gid, 'Asha', '+919000149001', public._hash_key(ka), now());

  -- 1-3: each plan carries its own price; none, or one that is not a whole number of paise, is null. Never the joining fee.
  r := public.member_plan_requests(ka);
  checks := checks + 1; fails := fails || pg_temp.t149_is('1ok', r->>'ok', 'true');
  checks := checks + 1; fails := fails || pg_temp.t149_is('2prices',
    (select string_agg(coalesce(x->>'priceP', 'null'), ',' order by n) from jsonb_array_elements(r->'plans') with ordinality t(x, n)),
    '300000,null,null');
  checks := checks + 1; fails := fails || pg_temp.t149_is('3same',
    concat_ws('/', r->'plans'->0->>'name', r->'plans'->0->>'durationCount', r->'plans'->0->>'durationUnit'), 'Gold 3 months/3/month');

  -- 4-5: the waiting renewal carries its planId, so the panel Worker can price it; a pause is never priced.
  q := public.member_ask_plan_change(ka, 'renew', null, null, 'pl-gold');
  r := public.member_plan_requests(ka);
  checks := checks + 1; fails := fails || pg_temp.t149_is('4asked', q->>'ok', 'true');
  checks := checks + 1; fails := fails || pg_temp.t149_is('5plan',
    (r->'requests'->0->>'planId') || '/' || (r->'requests'->0->>'status'), 'pl-gold/pending');

  -- 6: an unknown key is still refused as before.
  begin
    perform public.member_plan_requests('t149-nope');
    checks := checks + 1; fails := fails || ' 6badkey:none';
  exception when others then
    checks := checks + 1; fails := fails || pg_temp.t149_is('6badkey', (sqlerrm like '%BAD_KEY%')::text, 'true');
  end;

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
