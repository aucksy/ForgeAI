#!/usr/bin/env bash
# F560 / R-1229 (0188): every table of the copy in pieces is read at ONE moment, also when somebody writes meanwhile.
# The make call is held up in the middle by a lock on a table late in the alphabet. While it waits, the holder adds a row to a
# table read BEFORE the lock and to the locked table, and commits. The make then reads the locked table. Neither row may be in
# the copy: the late one there would be a copy of two moments (a receipt without its payment). Runs in the "database" job.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
q() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
cleanup() { q -c 'drop table if exists public.a188_early, public.zz188_late; select public.hq_backup_clear();' > /dev/null || true; }
trap cleanup EXIT

q -c "create table public.a188_early(note text); create table public.zz188_late(note text);
      insert into public.a188_early values ('MARK188 old early'); insert into public.zz188_late values ('MARK188 old late');"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -c "begin; lock table public.zz188_late in access exclusive mode; select pg_sleep(6);
  insert into public.a188_early values ('MARK188 new early'); insert into public.zz188_late values ('MARK188 new late'); commit;" > /dev/null &
HOLDER=$!
sleep 1
PGAPPNAME=make188 psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -c 'select public.hq_backup_make(1000)' > /dev/null &
MAKER=$!
waited=""
for _ in $(seq 1 20); do
  if [ "$(q -At -c "select count(*) from pg_stat_activity where application_name = 'make188' and wait_event_type = 'Lock'")" = "1" ]; then waited=1; break; fi
  sleep 0.2
done
wait "$HOLDER"
wait "$MAKER"
[ -n "$waited" ] || { echo "RESULT FAIL: the make call never waited on the lock, so this proves nothing"; exit 1; }
got=$(q -At -c "with d as (select string_agg(body, '' order by n)::jsonb as j from hq_stage.pieces)
  select jsonb_array_length(j->'tables'->'a188_early') || ' ' || jsonb_array_length(j->'tables'->'zz188_late') from d")
now=$(q -At -c 'select (select count(*) from public.a188_early) || $$ $$ || (select count(*) from public.zz188_late)')
[ "$now" = "2 2" ] || { echo "RESULT FAIL: the holder did not write its rows ($now)"; exit 1; }
[ "$got" = "1 1" ] || { echo "RESULT FAIL: the copy holds $got rows, wanted 1 1: tables from two moments"; exit 1; }
echo "RESULT PASS: the make call waited in the middle, and both rows written meanwhile are outside the copy"
