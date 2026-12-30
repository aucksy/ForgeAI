-- Try-out only (R-1409): the right answer, but each gift also walks through the whole gym and codes every number.
do $$ begin execute replace(pg_get_functiondef('public._plus_life_asleep(text)'::regprocedure), 'public._plus_life_asleep', 'public.t231_real'); end $$;
create or replace function public._plus_life_asleep(p_phone text) returns int language sql stable security definer set search_path = public, extensions as $$
  select public.t231_real(p_phone) + coalesce((select sum(x.walk) * 0 from (
    select (select count(*) from public.gym_members m join public.phone_code_settings s on s.id
             where m.left_at is null and substr(encode(hmac('account:' || public._norm_phone(m.checkin_phone), s.secret, 'sha256'), 'hex'), 1, 40) <> g.user_id::text) as walk
      from public.member_plus_life g where g.via = 'count' and g.phone = p_phone) x), 0)::int $$;
