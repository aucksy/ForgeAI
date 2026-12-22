-- R-1123 (first-day-fixes): one gym can take 100 new people a day, not 30.
-- Owner, 22 Dec 2026: "Yeah, let's raise the limit to 100." A real gym hangs its QR code for all its members on 23 Dec.
-- Two limits per gym, each over the last 24 hours: requests sent from the web join page (self_join_send, 0077 -> 0089)
-- and new "Ask the desk to add me" requests from the app (member_ask_desk, 0167). Nothing else changes: 3 a day per
-- phone number on the web page, 3 a day per app member, a proved phone number for every request.
-- The two numbers are swapped inside the functions as they are now, so no other line of them can change. Each swap must
-- find its old text exactly once, or the whole file stops. Safe to run twice.
-- Undo: run the same swaps backwards (">= 100" -> ">= 30").

do $mig$
declare
  d text; f oid; n int;
  web_old constant text := 'from public.gym_self_joins where gym_id = g.gym_id and created_at > now() - interval ''1 day'') >= 30';
  web_new constant text := 'from public.gym_self_joins where gym_id = g.gym_id and created_at > now() - interval ''1 day'') >= 100';
  ask_old constant text := '(e.data->>''createdAt'')::bigint > now_ms - 86400000) >= 30 then';
  ask_new constant text := '(e.data->>''createdAt'')::bigint > now_ms - 86400000) >= 100 then';
begin
  -- The web join page. self_join_send has 3 forms; only the 10-value one holds the limit.
  f := 'public.self_join_send(text, text, text, text, text, text, boolean, boolean, text, text)'::regprocedure;
  d := pg_get_functiondef(f);
  if position(web_new in d) = 0 then
    n := (length(d) - length(replace(d, web_old, ''))) / length(web_old);
    if n <> 1 then raise exception '0173: web join limit expected 1 match, found %', n; end if;
    execute replace(d, web_old, web_new);
  end if;

  -- "Ask the desk to add me" in the app.
  f := 'public.member_ask_desk(text)'::regprocedure;
  d := pg_get_functiondef(f);
  if position(ask_new in d) = 0 then
    n := (length(d) - length(replace(d, ask_old, ''))) / length(ask_old);
    if n <> 1 then raise exception '0173: desk ask limit expected 1 match, found %', n; end if;
    execute replace(d, ask_old, ask_new);
  end if;
end $mig$;
