-- NOT APPLIED. Needs the owner's yes before it goes live (R-808 slice 1, with 0143). Re-runnable. Apply after 0143
-- (phone_backups) and 0123 (_phone_account_code as it is live). Replaces ONE helper, _phone_account_code; no table,
-- no grant and no callable function changes.
-- Test: supabase/tests/0145_gym_added_you_linked_number.sql (CI runs it after every migration; pasted into the SQL
-- Editor it always ends in an error and so changes nothing). 0100's and 0123's tests stay as they are and must pass.
-- Undo: re-run _phone_account_code from 0123.
--
-- R-808 slice 1: "A gym added you" (phone_account_gyms / phone_account_claim, 0100) works for the number a member
-- added to their Google backup (0143 phone_account_link), and every number account follows 0143's rules:
--   - Which number: a made-up number account's own code (as 0100), or the number linked to the caller's account.
--   - Whose number: once the number has rows in phone_backups (0143), only the backup the number opens now (the newest
--     row not retired) gets the code; any other backup of that number gets NOT_YOUR_NUMBER (an old holder's backup, or
--     a number backup retired when the number was added to a Google backup).
--   - Proved lately: that row's last_proved_at (moved ONLY by a call with a number proof, never by a Google sign-in)
--     older than 90 days gives PROVE_AGAIN (0123's rule, on 0143's clock: critic 1).
--   - A number with no phone_backups row yet (accounts made before the Edge Function moves to phone_account_open):
--     0123's rule exactly.

set lock_timeout = '3s';

create or replace function public._phone_account_code() returns text
  language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_email text; v_via text; v_code text; newest text; mine public.phone_backups; head_row public.phone_backups;
begin
  if me is null then return 'NOT_PHONE_ACCOUNT'; end if;
  select au.email, au.raw_app_meta_data->>'via' into my_email, v_via from auth.users au where au.id = me;
  if v_via = 'phone' and my_email ~ '^m-[0-9a-f]{40}(-[0-9]+)?@phone\.mettleup\.fit$' then
    v_code := substr(my_email, 3, 40);
  else
    -- 0143: the number added to this (Google) account.
    select b.code into v_code from public.phone_backups b
     where b.via = 'link' and b.user_id = me and b.retired_at is null
     order by b.last_proved_at desc, b.id desc limit 1;
    if v_code is null then return 'NOT_PHONE_ACCOUNT'; end if;
  end if;

  if exists (select 1 from public.phone_backups b where b.code = v_code) then
    select * into head_row from public.phone_backups b
     where b.code = v_code and b.retired_at is null
     order by b.last_proved_at desc, b.id desc limit 1;
    select * into mine from public.phone_backups b
     where b.code = v_code and b.retired_at is null
       and (b.user_id = me or (b.email is not null and b.email = my_email))
     order by b.last_proved_at desc, b.id desc limit 1;
    if mine.id is null or head_row.id is distinct from mine.id then return 'NOT_YOUR_NUMBER'; end if;
    if mine.last_proved_at < now() - interval '90 days' then return 'PROVE_AGAIN'; end if;
    return v_code;
  end if;

  -- No 0143 row for this number yet: 0123's rule (only a made-up number account reaches here).
  select au.email into newest from auth.users au
   where au.raw_app_meta_data->>'via' = 'phone'
     and (au.email = 'm-' || v_code || '@phone.mettleup.fit'
          or au.email ~ ('^m-' || v_code || '-[0-9]+@phone\.mettleup\.fit$'))
   order by au.created_at desc
   limit 1;
  if newest is distinct from my_email then return 'NOT_YOUR_NUMBER'; end if;
  if (select greatest(au.created_at, coalesce(au.last_sign_in_at, au.created_at)) from auth.users au where au.id = me)
       < now() - interval '90 days' then
    return 'PROVE_AGAIN';
  end if;
  return v_code;
end $$;
revoke all on function public._phone_account_code() from public, anon, authenticated;

notify pgrst, 'reload schema';
