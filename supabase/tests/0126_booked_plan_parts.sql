-- R-1186 part: the pay-by day of a plan that has not started. The member's phone gets that day from the server
-- (_fee_due_on, 0126) and reminds the member by it, also when the first day of the plan is still to come.
-- It ALWAYS ends in an error: "RESULT PASS (n checks)" or "RESULT FAIL: ...". The error undoes the test rows.
do $$
declare
  gid uuid; fails text := ''; got text;
  td date := (now() at time zone 'Asia/Kolkata')::date;
begin
  insert into public.gyms(name, join_code) values ('T126 Booked', 'T126BK') returning gym_id into gid;
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'plan', 'pl', '{"name":"Monthly","durationUnit":"month","durationCount":1,"priceP":200000,"joiningFeeP":0}', 1),
    (gid, 'member', 'm-day', '{"fullName":"Riya Sharma","phone":"9811112611"}', 1),
    (gid, 'member', 'm-none', '{"fullName":"Amit Rao","phone":"9811112612"}', 1),
    (gid, 'membership', 'ms-day', jsonb_build_object('memberId', 'm-day', 'planId', 'pl', 'priceP', 200000, 'joiningFeeP', 0,
       'startsOn', to_char(td + 10, 'YYYY-MM-DD'), 'endsOn', to_char(td + 40, 'YYYY-MM-DD'), 'cancelled', false,
       'dueOn', to_char(td + 3, 'YYYY-MM-DD')), 1),
    (gid, 'membership', 'ms-none', jsonb_build_object('memberId', 'm-none', 'planId', 'pl', 'priceP', 200000, 'joiningFeeP', 0,
       'startsOn', to_char(td + 10, 'YYYY-MM-DD'), 'endsOn', to_char(td + 40, 'YYYY-MM-DD'), 'cancelled', false), 1);

  got := public._fee_due_on(gid, 'm-day');
  if got is distinct from to_char(td + 3, 'YYYY-MM-DD') then fails := fails || ' 1 the pay-by day of a booked plan:' || coalesce(got, 'null'); end if;
  got := public._fee_due_on(gid, 'm-none');
  if got is not null then fails := fails || ' 2 a booked plan with no pay-by day:' || got; end if;

  -- Paid in full before the first day: no day any more, so no reminder.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (gid, 'payment', 'pay-day', jsonb_build_object('memberId', 'm-day', 'membershipId', 'ms-day', 'amountP', 200000,
       'paidOn', to_char(td, 'YYYY-MM-DD'), 'voided', false, 'receiptNo', 'T126B/1'), 1);
  got := public._fee_due_on(gid, 'm-day');
  if got is not null then fails := fails || ' 3 paid before it starts:' || got; end if;

  if fails = '' then raise exception 'RESULT PASS (3 checks)'; end if;
  raise exception 'RESULT FAIL:%', fails;
end $$;
