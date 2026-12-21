# Design: start-as-new-member (F395)

Revised 17 Dec 2026 after the goldfish-critic review (review.md): the keep rules, the newest-phone-account rule, the
second-tap answer, the words and the UAT set-up changed.

## Decisions

- E1 One database call, one transaction: owner_start_test_member_fresh(key, list id | app member id | enquiry id).
  It finds the accounts FIRST (the removal deletes the links), then calls the live owner_remove_test_member with the
  same arguments, unchanged, then resets each account that is not kept. Any error undoes all of it.
- E2 Which accounts are looked at: (1) gym_member_signins (0151, live: checked 17 Dec 2026) of the person's app rows
  at this gym; (2) for each number this gym holds as PROVEN for the person (gym_members.phone_checked_at set, number =
  _norm_phone(checkin_phone)), ONLY the NEWEST phone sign-in account of that number (email m-<code>@phone.mettleup.fit
  or m-<code>-<n>@phone.mettleup.fit, raw_app_meta_data via 'phone'; code = first 40 hex of hmac('account:' ||
  number, phone_code_settings secret, sha256), the formula of 0132 step 4). An older account of the number can belong
  to a past owner of the number (0099 makes a new account after 90 days with another first name), so it is never
  looked at. The person's app rows = 0134's "Their app rows" selection, copied. Never a number only typed on the
  list. phone_backups (0143) is not live: not used.
- E3 Kept (never touched); the first reason that matches, in this order:
  1. STAFF: the account's profile role is owner or trainer, or a proven number of the person is a live gym_staff
     number at any gym.
  2. PLUS: a plus_purchases row.
  3. REAL_GYM: a sign-in link at a gym that is neither the owner's test gym nor a demo gym (gyms.is_demo), or a
     profile whose gym is such a gym, or the proven number checked at such a gym.
  4. OTHER_MEMBER: a sign-in link of the account to any gym member that is not one of this person's app rows (two
     test members on one phone share one account), at any gym that is not a demo gym.
  5. (Dropped by 0166.) OLDER: the account was made more than 1 day before the person's FIRST join at this gym. The
     owner, 17 Dec 2026, about 15:55 IST, picked "Yes, delete it" for "Should the reset also delete an older account
     like your parent's?": "I am testing on my mother or father's phone. They only have one account... I need to be able to use the same email address and be able to reset a member so I can use same email address to test the journey as a fresh member again." Since 0166 an older account is reset like any other; 0165 had kept it.
  Every other found account is reset.
- E4 Reset = 0125's member_account_delete steps for that account: copy rows go to member_copy_trash (support can bring
  them back for 7 days), then member_items (only when it has rows: an empty delete would let 0124's Plus clean-up
  trigger take a signed-in caller's own Plus rows), member_summary, phone_gym_checks, profiles and the auth user are
  deleted (cascades take the sign-in links, terms tick and Plus trials). New helper _test_account_reset(uid), callable
  by no role. member_account_delete itself is not changed.
- E5 Answer: {ok, version, removed (0134's counts), accounts: {reset: n, kept: [codes]}} and, on a repeat, again: true.
  One hq_audit row 'start_test_member_fresh' with detail {target (the list, app member or enquiry id), listId, answer};
  never a name, number or e-mail.
- E6 Panel: the "Start as a new member" button sits ABOVE "Remove test member" in the same area, same style
  (full width, ghost, danger), same rules (owner, test gym, not demo, offline lock "Needs internet", waiting-edits
  lock). Its pop-up is the same Sheet with its own words. After success: the same Worker call
  payCall('remove-test-member'), refresh, the one-time line on Members (startFreshDoneWords), go to Members.
- E7 Words (final; Hinglish twins in lang/hinglish.ts). `{reason}` and `{count}` are filled by startFreshDoneWords.
  - button "Start as a new member" / "Naye member ki tarah shuru karein"
  - caption (both buttons) "These buttons only show on your test gym." / "Ye buttons sirf aapke test gym par dikhte hain."
  - title "Start {name} again as a new member?" / "{name} ko naye member ki tarah dobara shuru karein?"
  - body1 "This removes {name} from this gym and deletes everything about them here, the same as \"Remove test member\". It also deletes their MettleUp app account and the workouts saved in it." /
    "{name} is gym se hat jayenge aur yahan unki saari jaankari mit jayegi, bilkul \"Remove test member\" ki tarah. Unka MettleUp app account aur usme save workouts bhi mit jayenge."
  - body2a stays the R-915 "You cannot undo this."
  - body2b (0166 words) "We keep an app account that is also used at a real gym, by gym staff, by another gym member or for MettleUp Plus. We tell you if that happens." /
    "Jo app account kisi asli gym mein, gym staff ke liye, kisi aur gym member ke liye ya MettleUp Plus ke liye bhi use hota hai, use hum rakhte hain. Aisa hone par hum aapko batayenge."
  - keep "Keep member" (R-915's); confirm "Start as new" / "Naye sire se shuru karein"; busy "Starting again…" / "Dobara shuru ho raha hai…"
  - phoneStep "To clear the app on an Android phone, press and hold the app's icon, tap \"App info\", then \"Storage\", then \"Clear storage\" (some phones say \"Clear data\"). On an iPhone, delete the app and install it again." /
    "Android phone par app clear karne ke liye app ke icon ko dabakar rakhein, \"App info\" dabayein, phir \"Storage\", phir \"Clear storage\" (kuch phones par \"Clear data\"). iPhone par app delete karke dobara install karein."
  - done "{name} can start again as a new member. We deleted their MettleUp app account. Now clear the app on their phone." + " " + phoneStep /
    "{name} ab naye member ki tarah shuru kar sakte hain. Humne unka MettleUp app account delete kar diya. Ab unke phone par app clear karein." + " " + phoneStep
  - kept "You removed {name} from this gym. We kept their MettleUp app account, because it {reason}. To test as a new member on that phone, clear the app and sign in with a different account." + " " + phoneStep /
    "Aapne {name} ko is gym se hata diya. Unka MettleUp app account rakha gaya, kyunki wo {reason}. Us phone par naye member ki tarah test karne ke liye app clear karein aur kisi doosre account se sign in karein." + " " + phoneStep
  - mixed "You removed {name} from this gym and deleted {count} of their MettleUp app accounts. We kept another one, because it {reason}. To test as a new member on that phone, clear the app and sign in with a different account." + " " + phoneStep /
    "Aapne {name} ko is gym se hata diya aur unke {count} MettleUp app account delete kar diye. Ek aur account rakha gaya, kyunki wo {reason}. Us phone par naye member ki tarah test karne ke liye app clear karein aur kisi doosre account se sign in karein." + " " + phoneStep
  - noAccount "You removed {name} from this gym. We could not find a MettleUp app account to delete from here. If they used the app on a test phone, open it there. Go to the \"Profile\" tab, tap \"Settings\" (the gear at the top right), tap \"Erase or start over\" under \"Your data\", tap \"Erase all data\" and choose \"Delete my account\"." /
    "Aapne {name} ko is gym se hata diya. Hum yahan se delete karne ke liye koi MettleUp app account nahi dhoondh paaye. Agar unhone test phone par app use kiya tha, to wahan app kholein. \"Profile\" tab par jaayein, \"Settings\" dabayein (upar daayein gear), \"Your data\" ke neeche \"Erase or start over\" dabayein, \"Erase all data\" dabayein aur \"Delete my account\" chunein."
    (The words "Profile", "Your data", "Erase all data" and "Delete my account" are the member app's own labels
    (apps/mobile/src/components/settings/DataCard.tsx, src/cloud/accountWords.ts); the builder checks them with
    git grep and, if one differs, uses the app's exact label and notes it under "Open from build".)
  - reasons (after "because it" / "kyunki wo"): STAFF "is also used by gym staff" / "gym staff ke liye bhi use hota hai";
    PLUS "was used for MettleUp Plus" / "MettleUp Plus ke liye use hua tha"; REAL_GYM "is also used at a real gym" /
    "kisi asli gym mein bhi use hota hai"; OTHER_MEMBER "is also used by another gym member" / "kisi aur gym member ke
    liye bhi use hota hai"; OLDER "was made before they joined this gym" / "is gym ko join karne se pehle bana tha".
  - Errors: R-915's removeErrorWords unchanged.
- E8 Which line (startFreshDoneWords, PURE): known = the kept codes that are one of the five; reason = the first known
  code in the order STAFF, PLUS, REAL_GYM, OTHER_MEMBER, OLDER (only one reason is named). known not empty and
  reset = 0 -> kept; known not empty and reset > 0 -> mixed ({count} = reset); known empty and reset > 0 -> done;
  else -> noAccount. Unknown codes are ignored. A repeat answer (again: true) shows the same line.
  Build (3.2 review, 17 Dec 2026): a result with reset 0 or any kept code is shown with the panel's amber warning border (color.warning, as MemberSheet and Attendance); a full reset keeps the plain border.
- E9 Demo gym: owner_start_test_member_fresh refuses NOT_TEST_GYM (demoServer.ts, beside R-915's cases).
- E10 No ADMIN_NEWS line and no help article: test-gym-only, as R-915 (whatsNew.ts "Not listed" comment gets F395).
- E11 Live: the migration is applied in the Supabase SQL editor in his Chrome window that shows his personal account,
  only after his yes naming it; proof = to_regprocedure of both functions; docs/release/live-db.json gets the row.
  Panel deploy by the normal deploy gate after his yes.
- E12 Second tap: the panel gives up after 15 seconds while the server may still finish. If the removal says
  NOT_FOUND and this gym's hq_audit has a 'start_test_member_fresh' row for the same target in the last 30 minutes,
  the call returns that row's stored answer with again: true (nothing more is deleted). Otherwise NOT_FOUND stands.
- E14 Crispy Curves only (owner, 17 Dec 2026: "do apply the database chain 0165 just to be extra sure and ensure this
  is only crispy curves"): besides the owner_test_gym flag, the function refuses NOT_TEST_GYM for every gym id other
  than 7990a942-57f3-4154-bbaf-935bab0aa342. Live check 17 Dec 2026 (counts only, his Chrome): 1,256 gyms, 1 marked
  owner_test_gym and it is Crispy Curves, 2 demo gyms, none both test and demo.
- E13 Not built: a masked account (part of the e-mail) in the pop-up. It needs a second server call; the OLDER rule
  already means only an account made for this test can go.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| RemoveTestMember.tsx area | Member page (MemberDetail), "Joined in the app" card (AppMembers) | still works: Remove test member | removeTestMember.test.ts + start-fresh-uat pictures show both buttons and the R-915 flow |
| caption words | hinglish.ts, any test naming the old caption | still works: Hinglish panel | grep of the old caption in apps/dashboard finds only the new words; hinglish test |
| owner_remove_test_member (called, not changed) | R-915 button, Worker removeTestMember.js | still works: Remove test member | supabase/tests/0132 test still PASS in CI |
| auth users deleted | member app sign-in, cloud copy, Find my gym, phone sign-in, WhatsApp verify | still works: a reset person joins again as new | 0165 test c13 + owner UAT on a test phone |
| member_copy_trash | support restore (0125) | still works: support can bring back a reset copy for 7 days | 0165 test c3 (trash rows) |
| plus clean-up trigger (0124) | Plus records of every account | still works: the caller's Plus rows stay | 0165 test c19 |
| security list (supabase/tests/security.sql) | every anon-callable function | still works: the security test | security test PASS in CI |
| demo gym | "Start demo" | still works: demo has no test buttons | demo refusal + demo.spec.mjs green |
| Real gyms | every real owner | still works: real gyms never see or run it | 0165 test c1; canShowRemove unchanged |
| hq_audit | HQ activity log | still works: HQ log shows actions without personal data | 0165 test c12 |

## Who sees what

| Role / state | Sees | Can do |
|---|---|---|
| Owner of Crispy Curves (online) | Both buttons on a member page and "Joined in the app" card | Start as a new member, Remove test member |
| Owner offline | Both buttons locked, "Needs internet" | Nothing until online |
| Front desk / trainer at Crispy Curves | No buttons | Nothing (server: OWNER_ONLY) |
| Owner of a real gym | No buttons | Nothing (server: NOT_TEST_GYM) |
| Demo gym | No buttons | Nothing (refused) |
| The tester's phone after a reset | Old screens until the app is cleared; then the first screen | Sign in again as new |
| A kept account (older than the test, staff, Plus, real gym, another gym member) | No change | As before |

## Other side

| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Owner taps Start as new | Owner | One-time line on Members: done, kept, mixed or no-account line | Panel line | at once (one call) |
| Account reset | The person using that test phone (usually the owner) | The app's sign-in ends at its next token refresh (at most 1 hour) and the app shows its existing lost-sign-in screen; after the app is cleared, the first screen | The panel line names the phone step; no message to the phone | at once / ≤ 1 h |
| Account reset of someone else (a family member or tester on the test gym) | That person | As above | No message. Accepted for the test gym: only an account made for this test can go (OLDER), the pop-up says the account is deleted, and support can restore the copy for 7 days | ≤ 1 h |
| Gym rows removed | Other panels of the gym | The person drops from lists | Next pull (as R-915) | ≤ 30 s while open |
| Account kept | Owner | Kept or mixed line with the reason | Panel line | at once |
| Answer lost (timeout) | Owner | A second tap shows the same line (E12) | Panel line | at once |

## Sources of truth and refresh

Gym data: crm_records and gym tables (panel pulls). Account: auth.users and member_items (the app reads at sign-in).

## Android and iPhone

No app change; the reset works for accounts from either phone, and the phone step names both phones. The panel is the
same on every browser.

## Appendix A: supabase/migrations/0165_start_test_member_fresh.sql (exact text; use the next free number if 0165 is taken)

```sql
-- 0165 F395 "Start as a new member" (owner, 16 Dec 2026: "I will need Start as a new member feature in Crispy Curves
-- admin panel which resets the member and removes the member from gym database ... along side 'Remove this test member'
-- button"). APPLIED LIVE 17 Dec 2026 (owner yes in the change's Gate; docs/release/live-db.json). Re-runnable. Apply after 0125, 0134 and 0151 (all live).
-- Test: supabase/tests/0165_start_test_member_fresh.sql. Design: openspec/changes/start-as-new-member/design.md.
-- Undo: drop function public.owner_start_test_member_fresh(text, text, uuid, text); drop function public._test_account_reset(uuid);
--
-- WHAT: on the owner's TEST gym only: owner_remove_test_member (0134, unchanged) PLUS each MettleUp app account of that
-- person goes the way "Delete my account" goes (0125: the saved copy is kept 7 days for support), so the same Google
-- account or number signs in again as a brand-new member. Accounts are found BEFORE the removal deletes the links:
-- the sign-in link of each of their app rows here (0151), and the NEWEST phone sign-in account of each number this gym
-- holds as PROVEN for them (an older one can belong to a past owner of the number). Never a number only typed on the
-- list. KEPT, never touched, first match: STAFF (owner or trainer profile, or a proven number that is a live staff
-- number anywhere), PLUS (a Plus purchase), REAL_GYM (a link, profile gym or checked number at a gym that is neither a
-- test gym nor a demo gym), OTHER_MEMBER (linked to another gym member), OLDER (made more than 1 day before the
-- person first joined this gym: a personal or older account). A repeat call within 30 minutes of a finished reset of
-- the same target returns the stored answer (the panel gives up after 15 seconds; the server may have finished).

set lock_timeout = '3s';

create or replace function public._test_account_reset(p_uid uuid) returns void
  language plpgsql volatile security definer set search_path = public as $$
declare
  -- Build (CI 49992301087, test c19): 0124's Plus clean-up fires at trigger depth 1 for the auth.users cascade too
  -- (foreign-key cascades fire their AFTER triggers when the outer statement ends). With an empty account it would
  -- take the signed-in caller's own Plus rows. Nobody is signed in while the test account goes; then it is put back.
  c_sub text := coalesce(current_setting('request.jwt.claim.sub', true), '');
  c_all text := coalesce(current_setting('request.jwt.claims', true), '');
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  perform public.member_copy_trash_purge(now());
  insert into public.member_copy_trash (member_id, who, kind, item_id, v, data, edited_at, trashed_at)
  select m.member_id, (select public._copy_trash_who(au.email) from auth.users au where au.id = p_uid),
         m.kind, m.item_id, m.v, m.data, m.edited_at, now()
    from public.member_items m
   where m.member_id = p_uid and m.data is not null
  on conflict do nothing;
  perform set_config('mettleup.copy_trash_keep', '1', true);
  -- Only when there are rows: an empty delete would let 0124's Plus clean-up take a signed-in caller's own Plus rows.
  if exists (select 1 from public.member_items where member_id = p_uid) then
    delete from public.member_items where member_id = p_uid;
  end if;
  delete from public.member_summary where member_id = p_uid;
  delete from public.phone_gym_checks where user_id = p_uid;
  delete from public.profiles where id = p_uid;
  delete from auth.users where id = p_uid;
  perform set_config('mettleup.copy_trash_keep', '', true);
  perform set_config('request.jwt.claim.sub', c_sub, true);
  perform set_config('request.jwt.claims', c_all, true);
end $$;
revoke all on function public._test_account_reset(uuid) from public, anon, authenticated;

create or replace function public.owner_start_test_member_fresh(p_key text, p_member text default null,
                                                                p_app_member uuid default null, p_enquiry text default null)
  returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  g uuid := public._owner_gym(p_key);
  st public.gym_staff := public._staff(p_key);
  gr public.gyms;
  l public.crm_records;
  a0 public.gym_members;
  e0 public.crm_records;
  target text := coalesce(p_member, p_app_member::text, p_enquiry);
  apps uuid[];
  nums text[];
  uids uuid[];
  t0 timestamptz;
  psecret text;
  r jsonb;
  done jsonb;
  u uuid;
  why text;
  n_reset int := 0;
  kept text[] := '{}';
begin
  if st.staff_id is not null and st.role <> 'owner' then raise exception 'OWNER_ONLY'; end if;
  if num_nonnulls(p_member, p_app_member, p_enquiry) <> 1 then raise exception 'INVALID'; end if;
  select * into gr from public.gyms where gym_id = g;
  if gr.status = 'suspended' then raise exception 'SUSPENDED'; end if;
  if not coalesce(gr.owner_test_gym, false) then raise exception 'NOT_TEST_GYM'; end if;
  -- Second lock (owner, 17 Dec 2026: "ensure this is only crispy curves"): only the Crispy Curves gym, whatever flag
  -- any other gym ever gets.
  if g is distinct from '7990a942-57f3-4154-bbaf-935bab0aa342'::uuid then raise exception 'NOT_TEST_GYM'; end if;

  -- Who: as 0134 (an app member or enquiry that points at a list person means that whole list person).
  if p_member is not null then
    select * into l from public.crm_records where gym_id = g and kind = 'member' and id = p_member and not deleted;
  elsif p_app_member is not null then
    select * into a0 from public.gym_members where gym_id = g and member_id = p_app_member;
    if a0.roster_id is not null then
      select * into l from public.crm_records where gym_id = g and kind = 'member' and id = a0.roster_id and not deleted;
    end if;
  else
    select * into e0 from public.crm_records where gym_id = g and kind = 'enquiry' and id = p_enquiry and not deleted;
    if coalesce(e0.data->>'memberId', '') <> '' then
      select * into l from public.crm_records where gym_id = g and kind = 'member' and id = e0.data->>'memberId' and not deleted;
    end if;
  end if;

  -- Their app rows: 0134's rule, copied (only the one named and those remembered for the list person; never by number).
  select coalesce(array_agg(m.member_id), '{}') into apps
    from public.gym_members m
   where m.gym_id = g
     and (m.member_id = a0.member_id
          or (l.id is not null and (m.roster_id = l.id
                                    or m.member_id::text = l.data->>'appUserId'
                                    or exists (select 1 from public.gym_phone_links pl
                                                where pl.gym_id = g and pl.app_member = m.member_id and pl.roster_id = l.id))));

  -- When the person first joined this gym (the OLDER rule).
  select min(m.joined_at) into t0 from public.gym_members m where m.gym_id = g and m.member_id = any(apps);

  select coalesce(array_agg(distinct public._norm_phone(m.checkin_phone))
                    filter (where public._norm_phone(m.checkin_phone) is not null), '{}')
    into nums
    from public.gym_members m
   where m.gym_id = g and m.member_id = any(apps) and m.phone_checked_at is not null;

  -- 1. The accounts, found before the removal deletes the links: each app row's sign-in link ...
  select coalesce(array_agg(distinct s.user_id), '{}') into uids
    from public.gym_member_signins s where s.member_id = any(apps);
  -- ... and the NEWEST phone sign-in account of each proven number (never an older one).
  select s.secret into psecret from public.phone_code_settings s where s.id;
  if psecret is not null and cardinality(nums) > 0 then
    uids := uids || coalesce((
      select array_agg(z.id) from (
        select distinct on (c.code) au.id
          from unnest(nums) as x(num)
          cross join lateral (select substr(encode(hmac('account:' || x.num, psecret, 'sha256'), 'hex'), 1, 40) as code) c
          join auth.users au
            on au.raw_app_meta_data->>'via' = 'phone'
           and (au.email = 'm-' || c.code || '@phone.mettleup.fit'
                or au.email ~ ('^m-' || c.code || '-[0-9]+@phone\.mettleup\.fit$'))
         order by c.code, au.created_at desc) z), '{}');
  end if;
  select coalesce(array_agg(distinct x), '{}') into uids from unnest(uids) as x;

  -- 2. The gym side: exactly "Remove test member". A repeat tap after a finished reset gets the stored answer.
  begin
    r := public.owner_remove_test_member(p_key, p_member, p_app_member, p_enquiry);
  exception when raise_exception then
    if sqlerrm <> 'NOT_FOUND' then raise; end if;
    select a.detail->'answer' into done
      from public.hq_audit a
     where a.action = 'start_test_member_fresh' and a.gym_id = g and a.detail->>'target' = target
       and a.at > now() - interval '30 minutes'
     order by a.at desc
     limit 1;
    if done is null then raise; end if;
    return done || jsonb_build_object('again', true);
  end;

  -- 3. Each account: kept (first reason that matches), or reset like "Delete my account".
  foreach u in array uids loop
    why := case
      when exists (select 1 from public.profiles p where p.id = u and p.role in ('owner', 'trainer'))
        or exists (select 1 from public.gym_staff s where s.removed_at is null and s.phone = any(nums)) then 'STAFF'
      when exists (select 1 from public.plus_purchases pp where pp.user_id = u) then 'PLUS'
      when exists (select 1 from public.gym_member_signins s join public.gyms x on x.gym_id = s.gym_id
                    where s.user_id = u and not x.owner_test_gym and not x.is_demo)
        or exists (select 1 from public.profiles p join public.gyms x on x.gym_id = p.gym_id
                    where p.id = u and not x.owner_test_gym and not x.is_demo)
        or exists (select 1 from public.gym_members m join public.gyms x on x.gym_id = m.gym_id
                    where not x.owner_test_gym and not x.is_demo and m.phone_checked_at is not null
                      and public._norm_phone(m.checkin_phone) = any(nums)) then 'REAL_GYM'
      when exists (select 1 from public.gym_member_signins s join public.gyms x on x.gym_id = s.gym_id
                    where s.user_id = u and not (s.member_id = any(apps)) and not x.is_demo) then 'OTHER_MEMBER'
      when t0 is null or (select au.created_at from auth.users au where au.id = u) < t0 - interval '1 day' then 'OLDER'
      else null end;
    if why is null then
      perform public._test_account_reset(u);
      n_reset := n_reset + 1;
    elsif not (why = any(kept)) then
      kept := kept || why;
    end if;
  end loop;

  done := jsonb_build_object('ok', true, 'version', r->'version', 'removed', r->'removed',
                             'accounts', jsonb_build_object('reset', n_reset, 'kept', to_jsonb(kept)));

  -- 4. One audit row: the target id, the list id and the answer (counts and codes); never a name, number or e-mail.
  insert into public.hq_audit(actor, action, gym_id, gym_name, detail)
  values (left(coalesce(st.name, 'Owner (old owner key)'), 200), 'start_test_member_fresh', g, gr.name,
          jsonb_build_object('target', target, 'listId', l.id, 'answer', done));

  return done;
end $$;

revoke all on function public.owner_start_test_member_fresh(text, text, uuid, text) from public;
grant execute on function public.owner_start_test_member_fresh(text, text, uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
```

## Appendix B: panel code (exact behaviour; the builder writes it in the files named in tasks 2.x)

- logic/removeTestMember.ts: change `caption` to t('These buttons only show on your test gym.'); add
  `export const START_FRESH_WORDS` with getters/functions button, title(name), body1(name), body2b, confirm, busy,
  phoneStep, done(name), kept(name, reason), mixed(name, count, reason), noAccount(name), and reasonStaff,
  reasonPlus, reasonRealGym, reasonOtherMember, reasonOlder (each through t(), each with a `// member-words` comment,
  words from E7; done, kept and mixed end with ' ' + phoneStep); add
  `export type StartFreshKept = 'STAFF' | 'PLUS' | 'REAL_GYM' | 'OTHER_MEMBER' | 'OLDER'` and
  `export function startFreshDoneWords(name: string, accounts: { reset: number; kept: readonly string[] }): string`
  (E8).
- shop/api.ts: `export interface StartFreshAnswer extends RemoveAnswer { accounts: { reset: number; kept: string[] }; again: boolean }`
  and `export async function startTestMemberFresh(key: string, target: RemoveTarget): Promise<StartFreshAnswer>`:
  calls 'owner_start_test_member_fresh' with the same four arguments as removeTestMember, parses removed/version like
  it, reset = finite number else 0, kept = the string items of accounts.kept else [], again = (row.again === true).
- ui/RemoveTestMember.tsx, inside RemoveTestMemberButton: a second state pair (freshOpen, setFreshOpen); a
  Button data-testid="start-as-new-member" (full, ghost, danger, needsInternet, disabled={offline}) placed BEFORE the
  existing remove Button with an 8 px gap (space.sm); its own Sheet (title F.title(name); body F.body1(name); the
  same who-line; W.body2a bold + F.body2b; footer W.keep data-testid="start-as-new-member-keep" and F.confirm
  data-testid="start-as-new-member-confirm", busy F.busy); confirmFresh = confirm with startTestMemberFresh instead of
  removeTestMember and `notice = startFreshDoneWords(name, ans.accounts)`. Everything else in the component unchanged.
- lang/hinglish.ts: one twin per new English line (E7), added the way the R-915 lines are.
- demo/demoServer.ts: add `case 'owner_start_test_member_fresh':` to the R-915 refusal cases.
- logic/whatsNew.ts line "Not listed: R-915 ...": add `, F395 "Start as a new member" (same test gym only)`.
