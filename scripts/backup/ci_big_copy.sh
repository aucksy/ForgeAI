#!/usr/bin/env bash
# F560 / R-1229 (0188): a copy of over 100 MB (more than the 16 pieces of 6 MB that HQ takes at most; the copy of 22 Dec 2026 was 4.6 MB) inside the limits of the live server (0.5 GB).
# Made-up rows: 1,500 photos of 50 kB in a bytea column (as member_photos: base64 in the copy) and 200,000 small rows. Proves, and prints:
#   1. the make call ends under its 55 s, and the memory of its own (RssAnon, read from outside every 0.05 s) grows less than 64 MB;
#   2. every piece answers under 2 s through the Data API;
#   3. the joined copy is restored by scripts/backup/restore.mjs with less than 128 MB of the database's own memory (as one
#      value it needed 1,114 MB: run 51415576417), so a small server can take it.
# LAST step of the "database" job: it wipes the throw-away database.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
WORK="$(mktemp -d)"
q() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
. scripts/backup/pieces.sh
BOX=$(docker ps --format '{{.Names}}' | grep '^supabase_db_' | head -1)
[ -n "$BOX" ] || { echo "RESULT FAIL: no database container found"; exit 1; }

# watch_memory <application name> <file>: RssAnon in kB of that session, every 0.05 s, until the session ends.
watch_memory() {
  local pid=""
  for _ in $(seq 1 50); do
    pid=$(q -At -c "select pid from pg_stat_activity where application_name = '$1' limit 1")
    [ -n "$pid" ] && break
    sleep 0.1
  done
  [ -n "$pid" ] || { echo "RESULT FAIL: session $1 not found"; exit 1; }
  docker exec "$BOX" sh -c "while grep RssAnon /proc/$pid/status 2>/dev/null; do sleep 0.05; done" | awk '{ print $2 }' > "$2"
}
peak() { sort -n "$1" | tail -1; }

q <<'SQL'
create table public.t188_photos(id int primary key, photo bytea);
create table public.t188_small(id int primary key, member int, reps int, kg numeric, at timestamptz default now());
insert into public.t188_photos
  select g, (select decode(string_agg(md5(g::text || ':' || k::text), ''), 'hex') from generate_series(1, 3100) k) from generate_series(1, 1500) g;
insert into public.t188_small(id, member, reps, kg) select g, g % 500, g % 12, (g % 200) * 0.5 from generate_series(1, 200000) g;
SQL
echo "database: $(q -At -c 'select pg_size_pretty(pg_database_size(current_database()))')"

# 1. Memory: the same call on a direct connection, so the session is known. pg_sleep first gives the reader time to find it.
PGAPPNAME=make188 psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -c "select pg_sleep(1.5)" -c "select public.hq_backup_make()" > /dev/null &
MAKER=$!
watch_memory make188 "$WORK/make.mem"
wait "$MAKER"
first=$(head -1 "$WORK/make.mem"); top=$(peak "$WORK/make.mem"); grown=$(( (top - first) / 1024 ))
echo "make: memory of its own $((first / 1024)) MB -> $((top / 1024)) MB ($(wc -l < "$WORK/make.mem") readings)"
# The sleep alone gives at most 30 readings.
[ "$(wc -l < "$WORK/make.mem")" -ge 40 ] || { echo "RESULT FAIL: too few memory readings"; exit 1; }
[ "$grown" -lt 64 ] || { echo "RESULT FAIL: the make call needs $grown MB more memory (limit 64)"; exit 1; }

# 2. The way HQ takes it.
q -c 'select public.hq_backup_clear()' > /dev/null
pieces_copy "$WORK/copy.json" '{}'
[ "$(wc -c < "$WORK/copy.json")" -gt 101000000 ] || { echo "RESULT FAIL: the copy is too small to prove anything"; exit 1; }
awk -v s="$MAKE_SECS" 'BEGIN { exit !(s < 40) }' || { echo "RESULT FAIL: make took ${MAKE_SECS}s (limit 55 s, wanted under 40)"; exit 1; }
awk -v s="$PIECE_MAX" 'BEGIN { exit !(s < 2) }' || { echo "RESULT FAIL: a piece took ${PIECE_MAX}s"; exit 1; }

# 3. The restore of it.
sum() { q -At -c "select count(*) || ' ' || md5(string_agg(md5(photo), '' order by id)) from public.t188_photos" -c "select count(*) || ' ' || sum(kg * reps) from public.t188_small"; }
before=$(sum)
q <<'SQL'
begin;
set local session_replication_role = replica;
do $$ declare l text; begin
  select string_agg(format('public.%I', c.relname), ', ') into l from pg_class c join pg_namespace s on s.oid = c.relnamespace
   where s.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition;
  execute 'truncate table ' || l;
end $$;
delete from auth.identities;
delete from auth.users;
commit;
SQL
node scripts/backup/restore.mjs "$WORK/copy.json" -o "$WORK/restore.sql" > /dev/null
t0=$(date +%s)
PGAPPNAME=restore188 psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -c "select pg_sleep(1.5)" -f "$WORK/restore.sql" > /dev/null &
RESTORER=$!
watch_memory restore188 "$WORK/restore.mem"
wait "$RESTORER"
[ "$(sum)" = "$before" ] || { echo "RESULT FAIL: the restored rows differ"; exit 1; }
need=$(( $(peak "$WORK/restore.mem") / 1024 ))
[ "$(wc -l < "$WORK/restore.mem")" -ge 40 ] || { echo "RESULT FAIL: too few memory readings of the restore"; exit 1; }
[ "$need" -lt 128 ] || { echo "RESULT FAIL: the restore needs $need MB of memory (limit 128)"; exit 1; }
echo "restore: $(( $(date +%s) - t0 ))s, memory of its own at most $need MB for a copy of $(( $(wc -c < "$WORK/copy.json") / 1048576 )) MB"
echo "RESULT PASS: a copy of $(( $(wc -c < "$WORK/copy.json") / 1048576 )) MB in $PIECES pieces; make ${MAKE_SECS}s and $grown MB of memory; slowest piece ${PIECE_MAX}s"
