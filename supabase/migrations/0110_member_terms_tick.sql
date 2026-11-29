-- NOT APPLIED. Needs the owner's yes before it goes live (R-630 slice B; apply after 0101, before the app version
-- that calls it ships). Re-runnable. Test: supabase/tests/0110_member_terms_tick.sql (CI runs it after every
-- migration; pasted into the SQL Editor it always ends in an error and so changes nothing).
-- Undo: drop function public.member_terms_tick(text, text, text); drop function public.member_account_terms_tick(text, text);
--       drop function public.member_account_terms(); drop table public.member_terms_ticks;
--       then re-run 0101 to put back its gym_member_under18_delete.
--
-- 0110 (R-630 slice B, design note docs/designs/R-630.md 3d): the member's "I'm 18 or older, and I agree to
-- MettleUp's terms and privacy notice" tick, kept on the server as well as on the phone, so the record exists and a
-- second phone of the same account does not ask again. Two keys, as the design note says:
--   - the gym member (most gym members have no MettleUp sign-in): by the member's own key, member_terms_tick();
--   - the MettleUp account: member_account_terms_tick() and member_account_terms() for the signed-in member.
-- One row per version and key (a resend changes nothing). Kept while the gym membership or the account exists;
-- deleted with it (foreign keys), and by the under-18 gym delete (below). Nobody reads the table directly.
-- A separate call, not a change to member_join: older apps keep joining exactly as before.

create table if not exists public.member_terms_ticks (
  id bigserial primary key,
  member_id uuid references public.gym_members(member_id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  how text not null check (how in ('join', 'reask', 'google', 'phone')),
  at timestamptz not null default now(),
  check ((member_id is null) <> (user_id is null))
);
create unique index if not exists member_terms_ticks_member_version on public.member_terms_ticks(member_id, version) where member_id is not null;
create unique index if not exists member_terms_ticks_user_version on public.member_terms_ticks(user_id, version) where user_id is not null;
alter table public.member_terms_ticks enable row level security;
revoke all on table public.member_terms_ticks from public, anon, authenticated;
revoke all on sequence public.member_terms_ticks_id_seq from public, anon, authenticated;

create or replace function public._terms_tick_check(p_version text, p_how text) returns void
  language plpgsql immutable set search_path = public as $$
begin
  if p_version is null or p_version !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'BAD_VERSION'; end if;
  if p_how is null or p_how not in ('join', 'reask', 'google', 'phone') then raise exception 'BAD_HOW'; end if;
end $$;
revoke all on function public._terms_tick_check(text, text) from public, anon, authenticated;

create or replace function public.member_terms_tick(p_key text, p_version text, p_how text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare m public.gym_members;
begin
  m := public._member(p_key);
  perform public._terms_tick_check(p_version, p_how);
  insert into public.member_terms_ticks(member_id, version, how) values (m.member_id, p_version, p_how)
    on conflict (member_id, version) where member_id is not null do nothing;
  return jsonb_build_object('saved', true);
end $$;
revoke all on function public.member_terms_tick(text, text, text) from public;
grant execute on function public.member_terms_tick(text, text, text) to anon, authenticated;

create or replace function public.member_account_terms_tick(p_version text, p_how text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'SIGN_IN'; end if;
  perform public._terms_tick_check(p_version, p_how);
  insert into public.member_terms_ticks(user_id, version, how) values (uid, p_version, p_how)
    on conflict (user_id, version) where user_id is not null do nothing;
  return jsonb_build_object('saved', true);
end $$;
revoke all on function public.member_account_terms_tick(text, text) from public, anon;
grant execute on function public.member_account_terms_tick(text, text) to authenticated;

-- The newest version this account ticked (null when none), so a second phone does not ask again.
create or replace function public.member_account_terms() returns jsonb
  language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'SIGN_IN'; end if;
  return jsonb_build_object('version', (select max(t.version) from public.member_terms_ticks t where t.user_id = uid));
end $$;
revoke all on function public.member_account_terms() from public, anon;
grant execute on function public.member_account_terms() to authenticated;

-- 0101's gym-member under-18 delete, plus the member's ticks (someone under 18 cannot agree to the terms).
create or replace function public.gym_member_under18_delete(p_key text) returns jsonb
  language plpgsql volatile security definer set search_path = public as $$
declare m public.gym_members;
begin
  m := public._member(p_key);
  delete from public.gym_progress_summaries where member_id = m.member_id;
  delete from public.gym_member_days where member_id = m.member_id;
  delete from public.gym_member_board where member_id = m.member_id;
  delete from public.member_push_tokens where member_id = m.member_id;
  delete from public.member_terms_ticks where member_id = m.member_id;
  return jsonb_build_object('deleted', true);
end $$;
revoke all on function public.gym_member_under18_delete(text) from public;
grant execute on function public.gym_member_under18_delete(text) to anon, authenticated;
