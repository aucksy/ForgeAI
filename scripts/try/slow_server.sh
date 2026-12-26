#!/usr/bin/env bash
# Try-out only, never landed. MODE = steps (the 9 steps of 26 Dec go in between the two measures) or same (nothing goes in).
set -euo pipefail
DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
DB=supabase_db_forgeai
q() { psql "$DB_URL" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|ANON_KEY|PUBLISHABLE_KEY)=')"
export API_URL ANON_KEY="${ANON_KEY:-${PUBLISHABLE_KEY:-}}"
sudo swapon --show || true; free -m; docker ps --format '{{.Names}}'
cg() { local id; id=$(docker inspect -f '{{.Id}}' $DB); echo "/sys/fs/cgroup/system.slice/docker-$id.scope"; }
facts() { # label
  local c; c=$(cg)
  echo "MEM $1 now $(($(cat $c/memory.current)/1048576)) swap $(($(cat $c/memory.swap.current)/1048576)) $(grep -E '^(anon|shmem|pgmajfault|workingset_refault_anon|pswpin) ' $c/memory.stat | tr '\n' ' ') io $(grep -oE 'rbytes=[0-9]+|rios=[0-9]+' $c/io.stat | tr '\n' ' ')"
  docker exec $DB bash -c 'n=0; a=0; w=0; for p in /proc/[0-9]*; do if tr "\0" " " < $p/cmdline 2>/dev/null | grep -q "authenticator"; then r=$(awk "/^RssAnon/{print \$2}" $p/status); s=$(awk "/^VmSwap/{print \$2}" $p/status); n=$((n+1)); a=$((a+r)); w=$((w+s)); fi; done; [ $n -gt 0 ] && echo "BACKENDS '"$1"' count $n mean_private_kB $((a/n)) mean_swap_kB $((w/n))"' || true
}
restart() { docker restart $DB > /dev/null; until q -c 'select 1' > /dev/null 2>&1; do sleep 1; done
  docker update --memory "${MEMORY}m" --memory-swap 3000m $DB > /dev/null
  docker restart supabase_rest_forgeai > /dev/null; sleep 12; q -c "select extensions.pg_stat_statements_reset()" > /dev/null; }
measure() { restart; facts "$1-start"; node scripts/try/slow_load.mjs load /tmp/gyms.json "$1" "$SECS" "$OPENS" 7; facts "$1-end"
  q -c "select 'TOTAL $1 calls ' || sum(calls) || ' exec_ms_per_call ' || round((sum(total_exec_time)/sum(calls))::numeric,2) || ' blocks_per_call ' || round((sum(shared_blks_hit+shared_blks_read)/sum(calls))::numeric) from extensions.pg_stat_statements where query like '%pgrst_call%' or query like '%pgrst_source%'"; }
q -c "alter system set shared_buffers = '224MB'" -c "alter system set work_mem = '2184kB'"
node scripts/try/slow_load.mjs seed /tmp/gyms.json
MEMORY=3000 SECS=120 measure free-1
MEMORY=$LOW measure low-1
put() { for n in "$@"; do for f in /tmp/later/${n}_*.sql; do echo "step $f"; psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$f" > /dev/null; done; done; q -c "notify pgrst, 'reload schema'"; }
# the 9 steps of 26 December, in the order they went live
[ "$MODE" = steps ] && put 0205 0194 0203 0204 0206 0207 0177 0202 0212
MEMORY=3000 SECS=120 measure free-2
MEMORY=$LOW measure low-2
# the 4 steps that wait for the evening of 27 December, in their planned order
[ "$MODE" = steps ] && put 0211 0215 0208 0209
MEMORY=3000 SECS=120 measure free-3
MEMORY=$LOW measure low-3
