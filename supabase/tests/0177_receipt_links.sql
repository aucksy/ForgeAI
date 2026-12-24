-- F484 / R-1181 test (0177): the private link to one receipt. The desk makes it (owner_receipt_link), the page asks with
-- it (receipt_link_open). Only hashes are kept; every refusal of the page is the one word ENDED; the answer holds only the
-- fields of design D3 (openspec/changes/receipt-link-on-whatsapp/design.md).
-- Runs in CI after every migration (scripts/ci/db_checks.sh). Pasted into the live SQL Editor it ALWAYS ends in an
-- error, so it changes nothing:  "RESULT PASS (n checks)"  or  "RESULT FAIL: <labels>".
-- Before 0177 this test fails (the functions do not exist). Made-up people, gyms and numbers only (90001 177xx).

create or replace function pg_temp.t177_is(p_label text, p_got text, p_want text) returns text
  language sql as $$
  select case when p_got is not distinct from p_want then '' else ' ' || p_label || ':' || coalesce(p_got, 'null') end
$$;

-- What the page gets: "ENDED", or "ok" for a receipt; any other answer is shown whole.
create or replace function pg_temp.t177_open(p_ticket text) returns text
  language sql as $$
  select case when r = '{"error":"ENDED"}'::jsonb then 'ENDED'
              when r->>'ok' = 'true' and jsonb_typeof(r->'receipt') = 'object' then 'ok'
              else coalesce(left(r::text, 120), 'null') end
    from (select public.receipt_link_open(p_ticket) as r) x
$$;

-- The names of an object's fields, in byte order.
create or replace function pg_temp.t177_keys(p jsonb) returns text
  language sql as $$
  select string_agg(k, ',' order by k collate "C") from jsonb_object_keys(p) k
$$;

-- One record's data, replaced.
create or replace function pg_temp.t177_set(p_gym uuid, p_kind text, p_id text, p_data jsonb) returns void
  language sql as $$
  update public.crm_records set data = p_data, deleted = false, version = version + 1
   where gym_id = p_gym and kind = p_kind and id = p_id
$$;

do $$
declare
  ga uuid; gb uuid; st uuid;
  d date := (now() at time zone 'Asia/Kolkata')::date;
  ms_now bigint := (extract(epoch from now()) * 1000)::bigint;
  fails text := ''; checks int := 0;
  r jsonb; x jsonb; t text; t2 text; n int; ph text; bad text; got text;
  sita jsonb; pay jsonb; plan jsonb;
  logo text := 'https://hdxzqbdiokjklnypfisq.supabase.co/storage/v1/object/public/gym-logos/' || repeat('ab', 24) || '/logo.png';
begin
  insert into public.gyms(name, join_code, crm_version, brand_bg, brand_logo_url)
    values ('Iron Temple', 'T177AA', 1, '#101010', logo) returning gym_id into ga;
  insert into public.gyms(name, join_code, crm_version) values ('Other Test Gym', 'T177BB', 1) returning gym_id into gb;
  insert into public.gym_owner_keys(gym_id, key_hash) values (ga, public._hash_key('t177-owner-a')), (gb, public._hash_key('t177-owner-b'));
  insert into public.gym_staff(gym_id, name, phone, role) values (ga, 'Meena Desk', '9000117790', 'staff') returning staff_id into st;
  insert into public.gym_sessions(staff_id, key_hash, ended_at) values
    (st, public._hash_key('t177-desk-live'), null), (st, public._hash_key('t177-desk-ended'), now());

  sita := jsonb_build_object('fullName', 'Sita Devi', 'phone', '9000117701', 'createdAt', ms_now, 'notes', 'Rahul is her brother',
    'emergencyContact', 'Rahul', 'gender', 'female');
  -- The payment and the plan are filled with everything that must stay out ("Rahul", every id "t177-...").
  pay := jsonb_build_object('memberId', 't177-sita', 'membershipId', 't177-plan', 'amountP', 100000, 'method', 'upi',
    'paidOn', '2026-12-19', 'receiptNo', '2026-27-0042', 'reference', '612345678901', 'note', 'Paid at the desk', 'voided', false,
    'voidReason', 'Typed twice for Rahul', 'upiTo', 'rahul@okhdfc', 'collectedBy', 't177-staff-rahul', 'collectedByName', 'Meena Desk',
    'requestId', 't177-request', 'createdAt', ms_now);
  plan := jsonb_build_object('memberId', 't177-sita', 'planId', 't177-plan-type', 'planName', 'Monthly', 'priceP', 150000,
    'joiningFeeP', 20000, 'listPriceP', 180000, 'startsOn', '2026-11-19', 'endsOn', '2026-12-18', 'cancelled', false,
    'dueOn', '2026-12-29', 'discountReason', 'Friend of Rahul', 'soldBy', 't177-staff-rahul', 'soldByName', 'Rahul', 'dueSetByName', 'Rahul',
    'notes', 'Knee injury, ask Rahul' || E'\n' || '+7 days (Reward - Rahul joined): 2026-12-18 -> 2026-12-25' || E'\n'
          || '+7 days (Reward - Rahul joined): 2026-12-18 -> 2026-12-25, told Rahul' || E'\n'
          || 'Reward taken back: 2026-12-25 -> 2026-12-18' || E'\r\n'
          -- The AI Assistant saves the desk's words alone, with no "Freeze - " before them.
          || '+3 days (dengue fever): 2026-12-18 -> 2026-12-21' || E'\n' || 'Reward taken back: Rahul' || E'\n' || 'Cancelled: Rahul asked');
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'gym', ga::text, jsonb_build_object('name', 'Iron Temple', 'joinCode', 'T177AA', 'phone', '9000117799', 'address', '12 Fake Road, Jaipur',
      'gstin', '08ABCDE1234F1Z5', 'upiId', 'iron@okhdfc', 'friendRewardDays', 7), 1),
    (ga, 'member', 't177-sita', sita, 1),
    (ga, 'member', 't177-nophone', jsonb_build_object('fullName', 'No Phone', 'createdAt', ms_now), 1),
    (ga, 'member', 't177-abroad', jsonb_build_object('fullName', 'Asha Abroad', 'phone', '+971 50 000 1177', 'createdAt', ms_now), 1),
    (ga, 'membership', 't177-plan', plan, 1),
    (ga, 'membership', 't177-plan2', plan || jsonb_build_object('planName', 'Rahul special', 'notes', null), 1),
    (ga, 'payment', 't177-pay', pay, 1),
    -- The plan's other payments: only the first one counts. Then one of another plan.
    (ga, 'payment', 't177-pay-b', pay || jsonb_build_object('amountP', 30000, 'receiptNo', '2026-27-0043'), 1),
    (ga, 'payment', 't177-pay-void', pay || jsonb_build_object('amountP', 5000, 'voided', true), 1),
    (ga, 'payment', 't177-pay-gone', pay || jsonb_build_object('amountP', 7000), 1),
    (ga, 'payment', 't177-pay-plan2', pay || jsonb_build_object('amountP', 9000, 'membershipId', 't177-plan2'), 1),
    (ga, 'payment', 't177-pay-noplan', pay || jsonb_build_object('membershipId', null), 1),
    (ga, 'payment', 't177-pay-nophone', pay || jsonb_build_object('memberId', 't177-nophone', 'membershipId', null), 1),
    (ga, 'payment', 't177-pay-nomember', pay || jsonb_build_object('memberId', 't177-nobody', 'membershipId', null), 1),
    (ga, 'payment', 't177-pay-abroad', pay || jsonb_build_object('memberId', 't177-abroad', 'membershipId', null), 1);
  update public.crm_records set deleted = true where gym_id = ga and id = 't177-pay-gone';

  -- 1. A link is made: 48 characters, the last day, and only hashes are stored.
  r := public.owner_receipt_link('t177-owner-a', 't177-pay', '9000117701');
  t := r->>'ticket';
  checks := checks + 1; fails := fails || pg_temp.t177_is('1made', (r->>'ok') || '/' || (t ~ '^[0-9a-f]{48}$')::text, 'true/true');
  checks := checks + 1; fails := fails || pg_temp.t177_is('1keys', pg_temp.t177_keys(r), 'endsOn,ok,ticket');
  checks := checks + 1; fails := fails || pg_temp.t177_is('1endsOn', r->>'endsOn', to_char(d + 89, 'YYYY-MM-DD'));
  checks := checks + 1; fails := fails || pg_temp.t177_is('1columns',
    (select string_agg(column_name::text, ',' order by column_name::text collate "C") from information_schema.columns
      where table_schema = 'public' and table_name = 'receipt_links'), 'created_at,gym_id,payment_id,phone_hash,ticket_hash');
  checks := checks + 1; fails := fails || pg_temp.t177_is('1hashes',
    (select (l.ticket_hash = encode(extensions.digest(t, 'sha256'), 'hex'))::text || '/' ||
            (l.phone_hash = encode(extensions.digest(t || ':9000117701', 'sha256'), 'hex'))::text || '/' ||
            (to_jsonb(l)::text like '%' || t || '%')::text || '/' || (to_jsonb(l)::text like '%9000117701%')::text
       from public.receipt_links l where l.gym_id = ga), 'true/true/false/false');
  checks := checks + 1; fails := fails || pg_temp.t177_is('1opens', pg_temp.t177_open(t), 'ok');
  -- The desk's own live sign-in may make one too, and a second link leaves the first one working.
  t2 := public.owner_receipt_link('t177-desk-live', 't177-pay', '9000117701')->>'ticket';
  checks := checks + 1; fails := fails || pg_temp.t177_is('1second', pg_temp.t177_open(t2) || '/' || pg_temp.t177_open(t) || '/' || (t <> t2)::text, 'ok/ok/true');

  -- 2. Who may not make a link, and which receipt cannot have one: nothing is kept.
  select count(*) into n from public.receipt_links;
  checks := checks + 1; fails := fails || pg_temp.t177_is('2othergym',
    public.owner_receipt_link('t177-owner-b', 't177-pay', '9000117701')::text, '{"error": "NOT_SAVED"}');
  foreach bad in array array['t177-desk-ended', 't177-nobody', ''] loop
    begin
      got := public.owner_receipt_link(bad, 't177-pay', '9000117701')::text;
    exception when others then got := sqlerrm;
    end;
    checks := checks + 1; fails := fails || pg_temp.t177_is('2key-' || bad, got, 'BAD_KEY');
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t177_is('2unknown', public.owner_receipt_link('t177-owner-a', 't177-none', '9000117701')->>'error', 'NOT_SAVED');
  checks := checks + 1; fails := fails || pg_temp.t177_is('2nullpay', public.owner_receipt_link('t177-owner-a', null, '9000117701')->>'error', 'NOT_SAVED');
  checks := checks + 1; fails := fails || pg_temp.t177_is('2deleted', public.owner_receipt_link('t177-owner-a', 't177-pay-gone', '9000117701')->>'error', 'NOT_SAVED');
  checks := checks + 1; fails := fails || pg_temp.t177_is('2cancelled', public.owner_receipt_link('t177-owner-a', 't177-pay-void', '9000117701')->>'error', 'CANCELLED');
  checks := checks + 1; fails := fails || pg_temp.t177_is('2nomember', public.owner_receipt_link('t177-owner-a', 't177-pay-nomember', '9000117701')->>'error', 'NO_MEMBER');
  checks := checks + 1; fails := fails || pg_temp.t177_is('2nophone', public.owner_receipt_link('t177-owner-a', 't177-pay-nophone', '9000117701')->>'error', 'NO_MEMBER');
  -- The number the message goes to is not the member's own number now: no link.
  foreach ph in array array['9000117702', '', 'abc', null] loop
    checks := checks + 1; fails := fails || pg_temp.t177_is('2phone-' || coalesce(ph, 'null'),
      public.owner_receipt_link('t177-owner-a', 't177-pay', ph)::text, '{"error": "PHONE_CHANGED"}');
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t177_is('2norow', (select count(*)::text from public.receipt_links), n::text);
  -- The same number in another form is the same number; a number that is not Indian works by its digits.
  foreach ph in array array['+91 90001 17701', '090001-17701', '919000117701'] loop
    checks := checks + 1; fails := fails || pg_temp.t177_is('2form-' || ph,
      pg_temp.t177_open(public.owner_receipt_link('t177-owner-a', 't177-pay', ph)->>'ticket'), 'ok');
  end loop;
  checks := checks + 1; fails := fails || pg_temp.t177_is('2abroad',
    pg_temp.t177_open(public.owner_receipt_link('t177-owner-a', 't177-pay-abroad', '971500001177')->>'ticket'), 'ok');

  -- 3. A wrong secret gets the one word ENDED: another one, 47 or 49 characters, capitals, none.
  foreach bad in array array[repeat('0', 48), left(t, 47), t || 'a', upper(t), t || E'\n', '', null] loop
    checks := checks + 1; fails := fails || pg_temp.t177_is('3wrong-' || coalesce(length(bad)::text, 'null'), pg_temp.t177_open(bad), 'ENDED');
  end loop;

  -- 4. The answer: EXACTLY the fields of design D3.
  r := public.receipt_link_open(t);
  x := r->'receipt';
  checks := checks + 1; fails := fails || pg_temp.t177_is('4top', pg_temp.t177_keys(r) || ' ' || pg_temp.t177_keys(x),
    'ok,receipt endsOn,gym,member,otherPaidP,payment,plan,today');
  checks := checks + 1; fails := fails || pg_temp.t177_is('4gymkeys', pg_temp.t177_keys(x->'gym'), 'address,bg,gstin,logoUrl,name,phone,upiId');
  checks := checks + 1; fails := fails || pg_temp.t177_is('4memberkeys', pg_temp.t177_keys(x->'member'), 'fullName,phone');
  checks := checks + 1; fails := fails || pg_temp.t177_is('4paykeys', pg_temp.t177_keys(x->'payment'),
    'amountP,collectedByName,method,note,paidOn,receiptNo,reference,voided');
  checks := checks + 1; fails := fails || pg_temp.t177_is('4plankeys', pg_temp.t177_keys(x->'plan'),
    'cancelled,dueOn,endsOn,extensionLines,joiningFeeP,listPriceP,planName,priceP,ptSessions,startsOn,trainer');
  checks := checks + 1; fails := fails || pg_temp.t177_is('4days', (x->>'today') || '/' || (x->>'endsOn'),
    to_char(d, 'YYYY-MM-DD') || '/' || to_char(d + 89, 'YYYY-MM-DD'));
  checks := checks + 1; fails := fails || pg_temp.t177_is('4other', x->>'otherPaidP', '30000');
  checks := checks + 1; fails := fails || pg_temp.t177_is('4gym', (x->'gym')::text,
    jsonb_build_object('name', 'Iron Temple', 'address', '12 Fake Road, Jaipur', 'phone', '9000117799', 'gstin', '08ABCDE1234F1Z5',
      'logoUrl', logo, 'bg', '#101010', 'upiId', 'iron@okhdfc')::text);
  checks := checks + 1; fails := fails || pg_temp.t177_is('4member', (x->'member')::text,
    jsonb_build_object('fullName', 'Sita Devi', 'phone', '9000117701')::text);
  checks := checks + 1; fails := fails || pg_temp.t177_is('4pay', (x->'payment')::text,
    jsonb_build_object('receiptNo', '2026-27-0042', 'amountP', 100000, 'method', 'upi', 'paidOn', '2026-12-19', 'reference', '612345678901',
      'note', 'Paid at the desk', 'voided', false, 'collectedByName', 'Meena Desk')::text);
  checks := checks + 1; fails := fails || pg_temp.t177_is('4plan', (x->'plan')::text,
    jsonb_build_object('planName', 'Monthly', 'priceP', 150000, 'joiningFeeP', 20000, 'listPriceP', 180000, 'startsOn', '2026-11-19',
      'endsOn', '2026-12-18', 'cancelled', false, 'ptSessions', null, 'trainer', null, 'dueOn', '2026-12-29',
      'extensionLines', jsonb_build_array('+7 days (Reward): 2026-12-18 -> 2026-12-25', 'Reward taken back: 2026-12-25 -> 2026-12-18',
        '+3 days (extra days): 2026-12-18 -> 2026-12-21'))::text);
  -- Negative: the staff's words, the other person, every id and the join code are nowhere.
  checks := checks + 1; fails := fails || pg_temp.t177_is('4private',
    (select string_agg(w, ',') from unnest(array['rahul', 't177', 'knee', 'dengue', 'typed twice', 'joined', 'friend', ga::text]) w
      where lower(r::text) like '%' || w || '%'), null);

  -- 5. A PT pack and an import: sessions and trainer are there; an import's list price is its own price.
  perform pg_temp.t177_set(ga, 'membership', 't177-plan', plan || jsonb_build_object('ptSessions', 12, 'trainer', 'Coach Test', 'importId', 't177-import'));
  x := public.receipt_link_open(t)->'receipt'->'plan';
  checks := checks + 1; fails := fails || pg_temp.t177_is('5pt', (x->>'ptSessions') || '/' || (x->>'trainer') || '/' || (x->>'listPriceP'), '12/Coach Test/150000');
  perform pg_temp.t177_set(ga, 'membership', 't177-plan', plan);

  -- 6. The UPI ID only while money is due on this plan.
  insert into public.crm_records(gym_id, kind, id, data, version) values
    (ga, 'payment', 't177-pay-c', pay || jsonb_build_object('amountP', 39900), 1);
  checks := checks + 1; fails := fails || pg_temp.t177_is('6oneRupee', public.receipt_link_open(t)->'receipt'->'gym'->>'upiId', 'iron@okhdfc');
  perform pg_temp.t177_set(ga, 'payment', 't177-pay-c', pay || jsonb_build_object('amountP', 40000));
  x := public.receipt_link_open(t)->'receipt';
  checks := checks + 1; fails := fails || pg_temp.t177_is('6paid', (x->'gym' ? 'upiId')::text || '/' || (x->>'otherPaidP'), 'false/70000');
  update public.crm_records set deleted = true where gym_id = ga and id = 't177-pay-c';
  perform pg_temp.t177_set(ga, 'membership', 't177-plan', plan || jsonb_build_object('cancelled', true));
  x := public.receipt_link_open(t)->'receipt';
  checks := checks + 1; fails := fails || pg_temp.t177_is('6planCancelled', (x->'gym' ? 'upiId')::text || '/' || (x->'plan'->>'cancelled'), 'false/true');
  perform pg_temp.t177_set(ga, 'membership', 't177-plan', plan);
  perform pg_temp.t177_set(ga, 'payment', 't177-pay', pay || jsonb_build_object('voided', true));
  r := public.receipt_link_open(t); x := r->'receipt';
  checks := checks + 1; fails := fails || pg_temp.t177_is('6void', (x->'gym' ? 'upiId')::text || '/' || (x->'payment'->>'voided') || '/' ||
    (lower(r::text) like '%rahul%' or r::text like '%voidReason%')::text, 'false/true/false');
  perform pg_temp.t177_set(ga, 'payment', 't177-pay', pay);
  -- No plan on the payment, or the plan's row is deleted: the receipt opens with no plan and nothing to pay.
  -- Two steps, as the panel and the page do it: a read in the same statement cannot see the link that it makes.
  r := public.owner_receipt_link('t177-owner-a', 't177-pay-noplan', '9000117701');
  x := public.receipt_link_open(r->>'ticket')->'receipt';
  checks := checks + 1; fails := fails || pg_temp.t177_is('6noplan', jsonb_typeof(x->'plan') || '/' || (x->>'otherPaidP') || '/' || (x->'gym' ? 'upiId')::text, 'null/0/false');
  update public.crm_records set deleted = true, data = '{}'::jsonb where gym_id = ga and kind = 'membership' and id = 't177-plan';
  x := public.receipt_link_open(t)->'receipt';
  checks := checks + 1; fails := fails || pg_temp.t177_is('6planGone', jsonb_typeof(x->'plan') || '/' || (x->>'otherPaidP') || '/' || (x->'gym' ? 'upiId')::text || '/' || (x->'payment'->>'amountP'),
    'null/0/false/100000');
  perform pg_temp.t177_set(ga, 'membership', 't177-plan', plan);

  -- 7. The gym's GST number of today is sent only when the payment never recorded one (also not when it recorded "none").
  perform pg_temp.t177_set(ga, 'payment', 't177-pay', pay || jsonb_build_object('gstinAtSale', null));
  x := public.receipt_link_open(t)->'receipt';
  checks := checks + 1; fails := fails || pg_temp.t177_is('7null', (x->'gym' ? 'gstin')::text || '/' || jsonb_typeof(x->'payment'->'gstinAtSale'), 'false/null');
  perform pg_temp.t177_set(ga, 'payment', 't177-pay', pay || jsonb_build_object('gstinAtSale', '08ABCDE9999F1Z5'));
  x := public.receipt_link_open(t)->'receipt';
  checks := checks + 1; fails := fails || pg_temp.t177_is('7set', (x->'gym' ? 'gstin')::text || '/' || (x->'payment'->>'gstinAtSale'), 'false/08ABCDE9999F1Z5');
  checks := checks + 1; fails := fails || pg_temp.t177_is('7paykeys', pg_temp.t177_keys(x->'payment'),
    'amountP,collectedByName,gstinAtSale,method,note,paidOn,receiptNo,reference,voided');
  perform pg_temp.t177_set(ga, 'payment', 't177-pay', pay);

  -- 8. The link ends: the payment or the member is deleted; the number changed, is null, is empty, has no digit, or its key is missing.
  update public.crm_records set deleted = true, data = '{}'::jsonb where gym_id = ga and kind = 'payment' and id = 't177-pay';
  checks := checks + 1; fails := fails || pg_temp.t177_is('8payment', pg_temp.t177_open(t), 'ENDED');
  perform pg_temp.t177_set(ga, 'payment', 't177-pay', pay);
  update public.crm_records set deleted = true, data = '{}'::jsonb where gym_id = ga and kind = 'member' and id = 't177-sita';
  checks := checks + 1; fails := fails || pg_temp.t177_is('8member', pg_temp.t177_open(t), 'ENDED');
  perform pg_temp.t177_set(ga, 'member', 't177-sita', sita || jsonb_build_object('phone', '9000117702'));
  checks := checks + 1; fails := fails || pg_temp.t177_is('8changed', pg_temp.t177_open(t), 'ENDED');
  t2 := public.owner_receipt_link('t177-owner-a', 't177-pay', '9000117702')->>'ticket';
  checks := checks + 1; fails := fails || pg_temp.t177_is('8newnumber', pg_temp.t177_open(t2) || '/' || pg_temp.t177_open(t), 'ok/ENDED');
  perform pg_temp.t177_set(ga, 'member', 't177-sita', sita || jsonb_build_object('phone', null));
  checks := checks + 1; fails := fails || pg_temp.t177_is('8null', pg_temp.t177_open(t), 'ENDED');
  perform pg_temp.t177_set(ga, 'member', 't177-sita', sita || jsonb_build_object('phone', ''));
  checks := checks + 1; fails := fails || pg_temp.t177_is('8empty', pg_temp.t177_open(t), 'ENDED');
  perform pg_temp.t177_set(ga, 'member', 't177-sita', sita - 'phone');
  checks := checks + 1; fails := fails || pg_temp.t177_is('8missing', pg_temp.t177_open(t), 'ENDED');
  perform pg_temp.t177_set(ga, 'member', 't177-sita', sita || jsonb_build_object('phone', 'none'));
  checks := checks + 1; fails := fails || pg_temp.t177_is('8nodigit', pg_temp.t177_open(t), 'ENDED');
  -- The same number written in another way, and an archived member: the link still opens.
  perform pg_temp.t177_set(ga, 'member', 't177-sita', sita || jsonb_build_object('phone', '+91 90001-17701'));
  checks := checks + 1; fails := fails || pg_temp.t177_is('8sameform', pg_temp.t177_open(t), 'ok');
  perform pg_temp.t177_set(ga, 'member', 't177-sita', sita || jsonb_build_object('archived', true));
  checks := checks + 1; fails := fails || pg_temp.t177_is('8archived', pg_temp.t177_open(t), 'ok');
  perform pg_temp.t177_set(ga, 'member', 't177-sita', sita);

  -- 9. 90 India days, the first one counted: day 90 works (made at the first minute), day 91 does not (made at the last minute).
  update public.receipt_links set created_at = (d - 89)::timestamp at time zone 'Asia/Kolkata' where ticket_hash = encode(extensions.digest(t, 'sha256'), 'hex');
  checks := checks + 1; fails := fails || pg_temp.t177_is('9day90', pg_temp.t177_open(t) || '/' || (public.receipt_link_open(t)->'receipt'->>'endsOn'), 'ok/' || to_char(d, 'YYYY-MM-DD'));
  update public.receipt_links set created_at = ((d - 90)::timestamp + interval '23 hours 59 minutes') at time zone 'Asia/Kolkata' where ticket_hash = encode(extensions.digest(t, 'sha256'), 'hex');
  checks := checks + 1; fails := fails || pg_temp.t177_is('9day91', pg_temp.t177_open(t), 'ENDED');

  -- 10. 1000 links in 24 hours: number 1000 is made, number 1001 is TOO_MANY, older ones do not count.
  delete from public.receipt_links where gym_id = ga;
  insert into public.receipt_links(ticket_hash, gym_id, payment_id, phone_hash, created_at)
    select encode(extensions.digest('t177-fill-' || i, 'sha256'), 'hex'), ga, 't177-pay', repeat('0', 64), now() - interval '23 hours' from generate_series(1, 999) i;
  t := public.owner_receipt_link('t177-owner-a', 't177-pay', '9000117701')->>'ticket';
  checks := checks + 1; fails := fails || pg_temp.t177_is('10last', pg_temp.t177_open(t), 'ok');
  checks := checks + 1; fails := fails || pg_temp.t177_is('10many', public.owner_receipt_link('t177-owner-a', 't177-pay', '9000117701')::text, '{"error": "TOO_MANY"}');
  update public.receipt_links set created_at = now() - interval '25 hours' where gym_id = ga and phone_hash = repeat('0', 64);
  checks := checks + 1; fails := fails || pg_temp.t177_is('10nextday', public.owner_receipt_link('t177-owner-a', 't177-pay', '9000117701')->>'ok', 'true');

  -- 11. A paused gym's link opens: the member paid.
  perform set_config('forgeai.hq', 'on', true);
  update public.gyms set status = 'suspended' where gym_id = ga;
  perform set_config('forgeai.hq', '', true);
  checks := checks + 1; fails := fails || pg_temp.t177_is('11paused', pg_temp.t177_open(t), 'ok');

  -- 12. Kept 90 days by the nightly job, gone with the gym, and nobody reads the table directly.
  checks := checks + 1; fails := fails || pg_temp.t177_is('12rule',
    (select kind || '/' || age_column || '/' || keep_days from public.keep_rules where table_name = 'receipt_links'), 'age/created_at/90');
  delete from public.receipt_links where gym_id = ga;
  insert into public.receipt_links(ticket_hash, gym_id, payment_id, phone_hash, created_at) values
    (repeat('1', 64), ga, 't177-pay', repeat('0', 64), now() - interval '91 days'),
    (repeat('2', 64), ga, 't177-pay', repeat('0', 64), now() - interval '89 days');
  perform public.hq_keep_rules_run(now());
  checks := checks + 1; fails := fails || pg_temp.t177_is('12nightly', (select string_agg(left(ticket_hash, 1), ',') from public.receipt_links where gym_id = ga), '2');
  checks := checks + 1; fails := fails || pg_temp.t177_is('12cascade',
    (select string_agg(confdeltype::text, ',') from pg_constraint where conrelid = 'public.receipt_links'::regclass and contype = 'f'), 'c');
  checks := checks + 1; fails := fails || pg_temp.t177_is('12table',
    (select string_agg(who || ' ' || what, ',') from unnest(array['anon', 'authenticated']) who, unnest(array['select', 'insert', 'update', 'delete']) what
      where has_table_privilege(who, 'public.receipt_links', what)), null);
  checks := checks + 1; fails := fails || pg_temp.t177_is('12rls', (select relrowsecurity::text from pg_class where oid = 'public.receipt_links'::regclass), 'true');
  checks := checks + 1; fails := fails || pg_temp.t177_is('12calls',
    has_function_privilege('anon', 'public.owner_receipt_link(text, text, text)', 'execute')::text || '/' ||
    has_function_privilege('anon', 'public.receipt_link_open(text)', 'execute')::text, 'true/true');

  if fails = '' then raise exception 'RESULT PASS (% checks)', checks;
  else raise exception 'RESULT FAIL:%', fails; end if;
end $$;
