-- 0148 R-950 slice 3: the join photo (owner, 9 Dec 2026 ~23:35 IST: prototype approved, "recommended, not required";
-- build decision B8: every join photo is deleted 30 days after it was sent, joined or not). Design: docs/designs/R-950.md.
-- NOT APPLIED LIVE. CI only until the owner says yes (a live server change). Re-runnable. Apply after 0140 (it wraps
-- 0140's 11-argument self_join_send) and 0136 (keep_rules).
-- Test: supabase/tests/0951_join_photo.sql (CI runs it after every migration; pasted into the SQL Editor it always ends
-- in an error and so changes nothing).
--
-- The join page (public/join-online.html) may send one small square JPEG of the person's face (made in the browser,
-- about 320 x 320, base64 without the "data:" start, at most 80,000 characters). It goes with the request itself,
-- through the panel Worker (deploy/panel/selfJoin.js), so it is kept ONLY when the request is kept, and only for that
-- request. It has no web address: it lives in a private table, read only by that gym's own staff with their key.
--
-- NEW
--   join_photos              one photo per (gym, enquiry). RLS on, no grants. Deleted by the nightly keep-rules job
--                            (0136) 30 days after it was sent, whether or not the person joined; and with the gym.
--   self_join_send(..., p_once, p_photo)   0140's 11-argument call + the photo. No defaults, so PostgREST never finds
--                            two matches; the page's older calls keep the function they had. The answer is exactly
--                            0140's (plus photo: true when the photo was kept). A photo that is not a small JPEG is
--                            dropped (never a refusal: the photo is never required). Sending again for the same open
--                            enquiry (0077 links it) replaces the photo; sending again without one keeps the old one.
--   owner_join_photo(key, enquiryId) -> {photo} | {}
--                            The admin app's Enquiries ("Joined online"): the owner's or a staff member's key
--                            (_owner_gym, as every Enquiries read), only that gym's own enquiry. Never a web address.
-- Undo: delete from keep_rules where table_name = 'join_photos'; drop function public.owner_join_photo(text, text);
--   drop function public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text, text, text);
--   drop function public._join_photo_ok(text); drop table public.join_photos.

set lock_timeout = '3s';

-- ------------------------------------------------------------------ table (RLS on, no grants)
create table if not exists public.join_photos (
  gym_id     uuid not null references public.gyms(gym_id) on delete cascade,
  enquiry_id text not null check (length(enquiry_id) between 1 and 64),
  photo      text not null check (length(photo) between 100 and 80000 and photo ~ '^/9j/[A-Za-z0-9+/]+={0,2}$'),
  created_at timestamptz not null default now(),
  primary key (gym_id, enquiry_id)
);
create index if not exists join_photos_created on public.join_photos(created_at);
alter table public.join_photos enable row level security;
revoke all on public.join_photos from public, anon, authenticated;

-- A JPEG in base64 (it starts "/9j/"), 100 to 80,000 characters. PURE.
create or replace function public._join_photo_ok(p text) returns boolean
  language sql immutable set search_path = public as $$
  select p is not null and length(p) between 100 and 80000 and p ~ '^/9j/[A-Za-z0-9+/]+={0,2}$'
$$;
revoke all on function public._join_photo_ok(text) from public, anon, authenticated;

-- ------------------------------------------------------------------ the request + the photo
create or replace function public.self_join_send(p_code text, p_name text, p_proof text, p_gender text, p_plan text,
                                                 p_start text, p_adult boolean, p_health boolean, p_lang text,
                                                 p_website text, p_once text, p_photo text)
  returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; gid uuid; eid text;
begin
  r := public.self_join_send(p_code, p_name, p_proof, p_gender, p_plan, p_start, p_adult, p_health, p_lang, p_website, p_once);
  -- Kept only with a kept request (a bot's hidden box answers ok without an enquiry: nothing kept).
  if not coalesce((r->>'ok')::boolean, false) or not (r ? 'enquiryId') or not public._join_photo_ok(p_photo) then
    return r;
  end if;
  select gym_id into gid from public.gyms where join_code = upper(btrim(coalesce(p_code, '')));
  eid := r->>'enquiryId';
  if gid is null or not exists (select 1 from public.crm_records
                                  where gym_id = gid and kind = 'enquiry' and id = eid and not deleted) then
    return r;
  end if;
  insert into public.join_photos(gym_id, enquiry_id, photo) values (gid, eid, p_photo)
    on conflict (gym_id, enquiry_id) do update set photo = excluded.photo, created_at = now();
  return r || jsonb_build_object('photo', true);
end $$;

-- ------------------------------------------------------------------ the admin app reads it
create or replace function public.owner_join_photo(p_key text, p_enquiry text)
  returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g uuid := public._owner_gym(p_key); ph text;
begin
  select p.photo into ph from public.join_photos p
   where p.gym_id = g and p.enquiry_id = btrim(coalesce(p_enquiry, ''))
     and p.created_at > now() - interval '30 days';
  if ph is null then return '{}'::jsonb; end if;
  return jsonb_build_object('photo', ph);
end $$;

-- ------------------------------------------------------------------ how long it is kept (0136)
-- The notice line is a DRAFT for the owner's yes (docs/designs/R-950-privacy-draft.md).
insert into public.keep_rules(table_name, kind, age_column, keep_days, run_fn, notice_line) values
  ('join_photos', 'age', 'created_at', 30, null, $n$Join online: the photo of your face you chose to add, 30 days after you sent it, whether or not you joined 30 days$n$)
on conflict (table_name) do update set kind = excluded.kind, age_column = excluded.age_column,
  keep_days = excluded.keep_days, run_fn = excluded.run_fn, notice_line = excluded.notice_line;

-- ------------------------------------------------------------------ who may call
revoke all on function public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text, text, text) from public;
revoke all on function public.owner_join_photo(text, text) from public;
grant execute on function public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text, text, text) to anon, authenticated;
grant execute on function public.owner_join_photo(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
