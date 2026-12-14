-- 0164 R-1059 (J1, J11; decisions D18, D32): before a signed-in member's WhatsApp-verified number is used to join a
-- gym, the app asks ONE question: is this number the phone sign-in of ANOTHER MettleUp account? If yes, the app shows
-- "This number is on another account" and the join waits, so she is never locked out of the workouts on that account.
-- NOT APPLIED LIVE. CI only until the owner's release yes (a live server change). Re-runnable. Apply after 0143.
-- Test: supabase/tests/0164_member_number_taken.sql.
-- Undo: drop function public.member_number_taken(text);
--
--   member_number_taken(proof) -> {ok: true, taken: boolean} | {error: SIGN_IN | BAD_PROOF | NO_SECRET}
--     Signed in only. "Taken" = a number backup (phone sign-in account, 0143 phone_backups via 'number') of this
--     number that belongs to another account, is not retired, and was proved within 90 days (the same window 0143
--     uses). The caller's own account never counts. A Google or Apple account the number was linked to does not
--     count (that is 0143's NUMBER_TAKEN on link). Never an email, a name, a count or a list.
--     The proof is only looked at, never used up: the join uses it next.
-- Privacy: the answer is one yes/no about a number the caller has just proved she holds.

set lock_timeout = '3s';

create or replace function public.member_number_taken(p_proof text) returns jsonb
  language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid(); ph text; k text; v_code text;
begin
  if uid is null then return jsonb_build_object('error', 'SIGN_IN'); end if;
  ph := public._phone_proof(p_proof, 'member', false);
  if ph is null then return jsonb_build_object('error', 'BAD_PROOF'); end if;
  select secret into k from public.phone_code_settings where id;
  if k is null then return jsonb_build_object('error', 'NO_SECRET'); end if;
  v_code := substr(encode(hmac('account:' || ph, k, 'sha256'), 'hex'), 1, 40);
  perform public._phone_backups_tidy(v_code);
  return jsonb_build_object('ok', true, 'taken', exists (
    select 1 from public.phone_backups b
     where b.code = v_code and b.via = 'number' and b.retired_at is null
       and b.user_id is not null and b.user_id <> uid
       and b.last_proved_at > now() - interval '90 days'));
end $$;

revoke all on function public.member_number_taken(text) from public, anon;
grant execute on function public.member_number_taken(text) to authenticated, service_role;
