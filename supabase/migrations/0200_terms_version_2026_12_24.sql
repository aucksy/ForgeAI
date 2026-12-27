-- 0200: a new version of the gym terms and the data agreement, 2026-12-24 (R-1252, openspec/changes/agreement-says-who-can-reach-records).
-- NOT APPLIED LIVE. The live apply waits for the owner's yes naming this file (a live database change).
-- The agreement now names who can reach the records, and which records the owner can download.
-- ADDITIVE and re-runnable: replaces ONE helper, _terms_versions() (0033, 0067, 0157), so its list also holds '2026-12-24'.
-- Nothing else changes: no table, no grant, no other function. Old acceptances stay as they are.
-- Test: supabase/tests/0200_terms_version.sql (it always ends in an error and so changes nothing).
--
-- The admin app's TERMS_VERSION becomes '2026-12-24' (apps/dashboard/src/crm/auth/terms.ts), so each gym's owner is asked
-- once, the next time they open the admin app, to tick "I agree" again (TermsGate). owner_accept_terms and
-- gym_create_online refuse a version that is not in this list, so this file must be live BEFORE that admin app is
-- deployed. An older admin app keeps sending '2026-12-12', which stays valid.
-- Re-running 0033, 0067 or 0157 puts a shorter list back: always run 0200 again after them.
-- Undo: only while no admin app with '2026-12-24' is live: run 0157 again.

set lock_timeout = '3s';

-- Every version of the terms there has been, oldest first. The ONE list (0033 header).
create or replace function public._terms_versions() returns text[]
  language sql immutable set search_path = public as $$
  select array['2026-10-24', '2026-11-10', '2026-12-12', '2026-12-24']
$$;

revoke all on function public._terms_versions() from public, anon, authenticated;
