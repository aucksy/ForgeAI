#!/usr/bin/env bash
# R-1405 (0228): MettleUp Plus for life never gives more than its places, also when two phones ask at the same moment.
# 20 rounds: 1 place is left and two accounts ask. A third session holds the offer row until both asks wait on it, so both
# have already seen the free place. Then exactly one gets "given", the other "full", and all places are taken.
# 5 rounds more: one account asks from two phones: both get the gift, and one place is taken.
# Runs in the "database" job on the throw-away local Supabase, after the tests. It leaves the database as it found it.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
A=0f228000-0000-4000-8000-00000000000a
B=0f228000-0000-4000-8000-00000000000b
WORK="$(mktemp -d)"
q() { psql "$DB_URL" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
before=$(q -c "select places || ',' || taken || ',' || is_on from public.plus_life_offer where id")
IFS=, read -r places0 taken0 on0 <<< "$before"
cleanup() {
  wait || true
  q -c "delete from auth.users where id in ('$A', '$B');
        update public.plus_life_offer set places = $places0, taken = $taken0, is_on = $on0 where id" > /dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT

q -c "insert into auth.users(id, instance_id, aud, role, email, created_at, updated_at) values
  ('$A', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'race228-a@example.test', now() - interval '10 days', now()),
  ('$B', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'race228-b@example.test', now() - interval '10 days', now())"
FOUR=$(q -c "select jsonb_agg(jsonb_build_object('i', 'w' || g, 's', ms + g * 3600000, 'e', ms + g * 3600000 + 1800000))
  from generate_series(1, 4) g, (select (extract(epoch from now() - interval '3 days') * 1000)::bigint as ms) m")

# One phone: the signed-in role, its own connection. Prints the state of the answer.
ask() { # account, file for the answer
  PGAPPNAME=life_ask q > "$2" <<SQL
begin;
set local request.jwt.claims = '{"role":"authenticated","sub":"$1"}';
set local role authenticated;
select public.member_plus_life_ask('$FOUR'::jsonb, false)->>'state';
commit;
SQL
}
# Holds the offer row until two asks wait for it; fails when they never do (then the round proves nothing).
HOLD="do \$\$ declare n int; begin
  perform 1 from public.plus_life_offer where id for update;
  for i in 1..200 loop
    perform pg_stat_clear_snapshot();
    select count(*) into n from pg_stat_activity where application_name = 'life_ask' and wait_event_type = 'Lock';
    exit when n = 2;
    perform pg_sleep(0.05);
  end loop;
  if n <> 2 then raise exception 'only % of 2 asks waited on the offer row', n; end if;
end \$\$"

round() { # places, taken, first account, second account -> sets GOT ("full given") and TAKEN
  q -c "delete from public.member_plus_life where user_id in ('$A', '$B');
        update public.plus_life_offer set places = $1, taken = $2, is_on = true where id" > /dev/null
  PGAPPNAME=life_hold q -c "$HOLD" > /dev/null & local hold=$!
  local held=""
  for _ in $(seq 1 100); do
    if [ "$(q -c "select count(*) from pg_stat_activity where application_name = 'life_hold' and wait_event = 'PgSleep'")" = "1" ]; then held=1; break; fi
    sleep 0.05
  done
  [ -n "$held" ] || { echo "RESULT FAIL: the row was never held"; exit 1; }
  ask "$3" "$WORK/1" & local one=$!
  ask "$4" "$WORK/2" & local two=$!
  wait "$hold"; wait "$one"; wait "$two"
  GOT=$(sort "$WORK/1" "$WORK/2" | paste -sd' ' -)
  TAKEN=$(q -c "select taken || ' of ' || places || ', gifts ' || (select count(*) from public.member_plus_life where user_id in ('$A', '$B'))
    from public.plus_life_offer where id")
}

for i in $(seq 1 20); do
  round 200 199 "$A" "$B"
  [ "$GOT" = "full given" ] && [ "$TAKEN" = "200 of 200, gifts 1" ] || {
    echo "RESULT FAIL: round $i, 2 accounts, 1 place: answers '$GOT', $TAKEN (wanted 'full given', 200 of 200, gifts 1)"; exit 1; }
done
for i in $(seq 1 5); do
  round 200 50 "$A" "$A"
  [ "$GOT" = "given given" ] && [ "$TAKEN" = "51 of 200, gifts 1" ] || {
    echo "RESULT FAIL: round $i, 1 account, 2 phones: answers '$GOT', $TAKEN (wanted 'given given', 51 of 200, gifts 1)"; exit 1; }
done
echo "RESULT PASS: 20 times 2 accounts for the last place, 5 times 1 account on 2 phones: never one place too many"
