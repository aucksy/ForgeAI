#!/usr/bin/env bash
# F463 (21 Dec 2026): proves, on CI's own Supabase Data API, the mechanism the nightly backup now relies on.
# Live, the HQ key (service_role) gets an 8 s statement limit through the Data API; from 18 Dec 2026 the copy took
# longer and every night failed with HTTP 500 (57014). Migration 0169 gives hq_backup_snapshot() its own limit, which
# PostgREST lifts into the call ("hoisted function settings"). This script:
#   1. gives service_role a 2 s limit here (as live gives it 8 s) and reloads the Data API's settings;
#   2. a 3 s function WITHOUT its own limit must be stopped: HTTP 500, code 57014 (the live failure);
#   3. the same function WITH its own 55 s limit must answer 200, and WITH its own 1 s limit must be stopped at 1 s
#      (57014): that is how 0170's 8 s stops a copy that has grown too big;
#   4. the real hq_backup_snapshot(), held up 3 s by a lock on one table, must answer 200 with a whole copy (before
#      0169 it was stopped at 2 s like step 2).
# Everything it adds is removed at the end, pass or fail. Runs in the ci.yml "database" job, before the restore drill.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
WORK="$(mktemp -d)"
q() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

cleanup() {
  q <<'SQL' || true
alter role service_role reset statement_timeout;
drop function if exists public.t169_sleep_plain();
drop function if exists public.t169_sleep_own();
drop function if exists public.t170_sleep_short();
drop table if exists public.t169_lock;
notify pgrst, 'reload schema';
notify pgrst, 'reload config';
SQL
}
trap cleanup EXIT

# The local Data API address and service key (the CLI prints them; the name of the key differs by CLI version).
eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|SERVICE_ROLE_KEY|SECRET_KEY)=' || true)"
API="${API_URL:-http://127.0.0.1:54321}"
KEY="${SERVICE_ROLE_KEY:-${SECRET_KEY:-}}"
[ -n "$KEY" ] || { echo "RESULT FAIL: supabase status printed no service key"; exit 1; }
AUTH=(-H "apikey: $KEY")
case "$KEY" in eyJ*) AUTH+=(-H "Authorization: Bearer $KEY") ;; esac

# call <function> -> prints "<http code> <seconds>"; the answer is in $WORK/<function>.out
call() {
  curl -s -o "$WORK/$1.out" -w '%{http_code} %{time_total}' -X POST "$API/rest/v1/rpc/$1" \
    "${AUTH[@]}" -H 'Content-Type: application/json' -H 'Accept: application/json' -d '{}' --max-time 90
}

q <<'SQL'
create table public.t169_lock(id int);
create function public.t169_sleep_plain() returns int language sql volatile as $$ select 1 from pg_sleep(3) $$;
create function public.t169_sleep_own() returns int language sql volatile set statement_timeout = '55s'
  as $$ select 1 from pg_sleep(3) $$;
create function public.t170_sleep_short() returns int language sql volatile set statement_timeout = '1s'
  as $$ select 1 from pg_sleep(3) $$;
revoke all on function public.t169_sleep_plain(), public.t169_sleep_own(), public.t170_sleep_short() from public, anon, authenticated;
grant execute on function public.t169_sleep_plain(), public.t169_sleep_own(), public.t170_sleep_short() to service_role;
alter role service_role set statement_timeout = '2s';
notify pgrst, 'reload schema';
notify pgrst, 'reload config';
SQL

# 2. Wait (at most about 60 s) until the Data API has both reloads: the plain function is found AND stopped at 2 s.
ready=""
for i in $(seq 1 15); do
  read -r code secs <<< "$(call t169_sleep_plain)"
  if [ "$code" = "500" ] && grep -q '57014' "$WORK/t169_sleep_plain.out"; then ready=1; break; fi
  sleep 1
done
if [ -z "$ready" ]; then
  echo "RESULT FAIL: the 2 s limit never stopped the plain function (last answer $code: $(head -c 200 "$WORK/t169_sleep_plain.out"))"
  exit 1
fi
echo "ok: without its own limit, a 3 s call is stopped: HTTP $code after ${secs}s ($(head -c 120 "$WORK/t169_sleep_plain.out"))"

# 3. With its own limit, the same call finishes.
read -r code secs <<< "$(call t169_sleep_own)"
if [ "$code" != "200" ]; then
  echo "RESULT FAIL: a function's own statement_timeout was not applied by the Data API (HTTP $code: $(head -c 200 "$WORK/t169_sleep_own.out"))"
  exit 1
fi
echo "ok: with its own 55 s limit, the 3 s call answers 200 after ${secs}s"

# 3b. A shorter limit of its own stops it, before the role's 2 s would (0170: 8 s on the backup call).
read -r code secs <<< "$(call t170_sleep_short)"
if [ "$code" != "500" ] || ! grep -q '57014' "$WORK/t170_sleep_short.out" || ! awk -v s="$secs" 'BEGIN { exit !(s < 1.8) }'; then
  echo "RESULT FAIL: a function's own 1 s limit did not stop it at 1 s (HTTP $code after ${secs}s: $(head -c 200 "$WORK/t170_sleep_short.out"))"
  exit 1
fi
echo "ok: with its own 1 s limit, the 3 s call is stopped: HTTP $code after ${secs}s ($(head -c 120 "$WORK/t170_sleep_short.out"))"

# 4. The real backup call, held up 3 s by a lock (past the 2 s), must still bring a whole copy.
psql "$DB_URL" -X -q -c "begin; lock table public.t169_lock in access exclusive mode; select pg_sleep(3.5); commit;" > /dev/null &
LOCKER=$!
sleep 0.5
read -r code secs <<< "$(call hq_backup_snapshot)"
wait "$LOCKER" || true
last=$(tr -d ' \n\r\t' < "$WORK/hq_backup_snapshot.out" | tail -c 1)
if [ "$code" != "200" ] || [ "$last" != "}" ]; then
  echo "RESULT FAIL: hq_backup_snapshot over the Data API, held 3 s: HTTP $code after ${secs}s ($(head -c 200 "$WORK/hq_backup_snapshot.out"))"
  exit 1
fi
if ! awk -v s="$secs" 'BEGIN { exit !(s >= 2.5) }'; then
  echo "RESULT FAIL: the lock did not hold the backup call up (${secs}s), so this proves nothing"
  exit 1
fi
echo "RESULT PASS: the backup call ran ${secs}s, past the 2 s limit, and answered a whole copy ($(wc -c < "$WORK/hq_backup_snapshot.out") bytes)"
