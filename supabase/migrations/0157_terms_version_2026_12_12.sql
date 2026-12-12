-- 0157: a new version of the gym data agreement, 2026-12-12 (R-861; owner, 12 Dec 2026: "Do it, I approve the wording").
-- Section 3 now names Anthropic Claude for the AI Assistant and Help, Groq for spoken requests, and the member-list
-- import's new hiding rule (notes, a guardian's or emergency contact's name).
-- ADDITIVE and re-runnable: replaces ONE helper, _terms_versions() (0033, 0067), so its list also holds '2026-12-12'.
-- Nothing else changes: no table, no grant, no other function. Old acceptances stay as they are.
-- Test: supabase/tests/0157_terms_version.sql (CI runs it after every migration; pasted into the SQL Editor it
-- always ends in an error and so changes nothing).
--
-- What it does for gyms: the admin app's TERMS_VERSION becomes '2026-12-12' (apps/dashboard/src/crm/auth/terms.ts),
-- so each gym's owner is asked once, at their next sign-in, to tick "I agree" again (TermsGate).
-- owner_accept_terms and gym_create_online refuse a version that is not in this list, so this migration must be
-- live BEFORE that admin app is deployed (an older admin app keeps sending '2026-11-10', which stays valid).
-- Re-running 0033 or 0067 puts a shorter list back: always re-run 0157 after them.

set lock_timeout = '3s';

-- Every version of the terms there has been, oldest first. The ONE list (0033 header).
create or replace function public._terms_versions() returns text[]
  language sql immutable set search_path = public as $$
  select array['2026-10-24', '2026-11-10', '2026-12-12']
$$;

revoke all on function public._terms_versions() from public, anon, authenticated;
