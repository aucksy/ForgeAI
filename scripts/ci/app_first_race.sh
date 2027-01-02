#!/usr/bin/env bash
# R-1438 (F687, 0242): two desks send the same kind to the same list at the same moment; each member gets it one time.
# 5 rounds: a third session holds the gym's row until both sends wait on it. Then one send reaches both members, and the
# other one answers "told" for both. Runs in the "database" job on the throw-away local Supabase; it leaves nothing behind.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
G=0f242000-0000-4000-8000-00000000000a
WORK="$(mktemp -d)"
q() { psql "$DB_URL" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
cleanup() { wait || true; q -c "delete from public.gyms where gym_id = '$G'" > /dev/null || true; rm -rf "$WORK"; }
trap cleanup EXIT

q > /dev/null <<SQL
insert into public.gyms(gym_id, name, join_code, crm_version) values ('$G', 'Race 242', 'T242RA', 1);
insert into public.gym_owner_keys(gym_id, key_hash) values ('$G', public._hash_key('t242-race'));
insert into public.crm_records(gym_id, kind, id, data, version) select '$G', 'member', 'r' || n,
  jsonb_build_object('fullName', 'Race ' || n, 'phone', '987652490' || n, 'joinedOn', '2024-01-10'), 1 from generate_series(1, 2) n;
insert into public.gym_members(gym_id, name, key_hash, checkin_phone, phone_checked_at)
  select '$G', 'Race ' || n, public._hash_key('t242-race-' || n), '987652490' || n, now() from generate_series(1, 2) n;
select public.member_save_push_token('t242-race-' || n, 't242-race-token-00000000' || n) from generate_series(1, 2) n;
SQL

ask() { PGAPPNAME=notice_ask q -c "select r->>'sent' || ' ' || jsonb_array_length(r->'notSent') || ' ' || coalesce(r->'notSent'->0->>'state', '-')
  from public.desk_notice_send('t242-race', 'welcome', 'en', array['r1', 'r2'], '$1') r" > "$2"; }
HOLD="do \$\$ declare n int; begin
  perform 1 from public.gyms where gym_id = '$G' for update;
  for i in 1..200 loop
    perform pg_stat_clear_snapshot();
    select count(*) into n from pg_stat_activity where application_name = 'notice_ask' and wait_event_type = 'Lock';
    exit when n = 2;
    perform pg_sleep(0.05);
  end loop;
  if n <> 2 then raise exception 'only % of 2 sends waited on the gym', n; end if;
end \$\$"

for i in 1 2 3 4 5; do
  q -c "delete from public.gym_messages where gym_id = '$G'"
  PGAPPNAME=notice_hold q -c "$HOLD" > /dev/null & hold=$!
  held=""
  for _ in $(seq 1 100); do
    if [ "$(q -c "select count(*) from pg_stat_activity where application_name = 'notice_hold' and wait_event = 'PgSleep'")" = "1" ]; then held=1; break; fi
    sleep 0.05
  done
  [ -n "$held" ] || { echo "RESULT FAIL: the gym's row was never held"; exit 1; }
  ask "race-$i-first" "$WORK/1" & one=$!
  ask "race-$i-second" "$WORK/2" & two=$!
  wait "$hold"; wait "$one"; wait "$two"
  got=$(sort "$WORK/1" "$WORK/2" | paste -sd, -)
  lines=$(q -c "select count(distinct m.message_id) || ' ' || count(*) from public.gym_messages m join public.gym_message_to t using (message_id) where m.gym_id = '$G'")
  [ "$got" = "0 2 told,2 0 -" ] && [ "$lines" = "1 2" ] || { echo "RESULT FAIL: round $i: answers '$got', messages and lines '$lines' (wanted '0 2 told,2 0 -' and '1 2')"; exit 1; }
done
echo "RESULT PASS: 5 times two desks at the same moment: one message, each member one time"
