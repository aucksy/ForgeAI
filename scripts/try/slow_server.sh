#!/usr/bin/env bash
# Try-out only, never landed. Three builds of the same database: A = before the 9 steps of 26 Dec 2026, B = after them,
# C = after them and the 4 steps that wait for the evening of 27 Dec. ORDER = the builds to measure, one after the other.
set -euo pipefail
DB=supabase_db_forgeai
DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
BOSS_URL=postgresql://supabase_admin:postgres@127.0.0.1:54322/postgres
q() { psql "$DB_URL" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|ANON_KEY|PUBLISHABLE_KEY)=')"
export API_URL ANON_KEY="${ANON_KEY:-${PUBLISHABLE_KEY:-}}"
VOL=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' $DB)
IMG=$(docker inspect -f '{{.Config.Image}}' $DB)
echo "volume $VOL"
# the same slow swap file on each machine (some machines have a fast one in memory)
sudo swapoff -a || true
sudo fallocate -l 3G /mnt/tryswap && sudo chmod 600 /mnt/tryswap && sudo mkswap /mnt/tryswap > /dev/null && sudo swapon /mnt/tryswap
swapon --show; free -m; lsblk -dn -o NAME,MAJ:MIN,SIZE
for t in /sys/fs/cgroup /sys/fs/cgroup/system.slice; do echo '+io' | sudo tee $t/cgroup.subtree_control > /dev/null || echo 'no disk control in '$t; done
cg() { echo "/sys/fs/cgroup/system.slice/docker-$(docker inspect -f '{{.Id}}' $DB).scope"; }
facts() { # label
  local c; c=$(cg)
  echo "MEM $1 now $(($(cat $c/memory.current)/1048576)) swap $(($(cat $c/memory.swap.current)/1048576)) $(grep -E '^(anon|shmem|pgmajfault|pswpin) ' $c/memory.stat | tr '\n' ' ') disk $(cat $c/io.max 2>/dev/null | tr '\n' ' ') $(grep -oE 'rios=[0-9]+|wios=[0-9]+' $c/io.stat 2>/dev/null | tr '\n' ' ')" || true
}
up() { until q -c 'select 1' > /dev/null 2>&1; do sleep 1; done; }
copy() { docker run --rm -u 0 --entrypoint sh -v "$1:/from:ro" -v "$2:/to" "$IMG" -c 'rm -rf /to/* /to/.[!.]* 2>/dev/null; cp -a /from/. /to/'; }
keep() { docker stop -t 60 $DB > /dev/null; docker volume create "try-$1" > /dev/null; copy "$VOL" "try-$1"; docker start $DB > /dev/null; up; echo "kept build $1"; }
measure() { # build label memory seconds
  docker update --memory 3000m --memory-swap 6000m $DB > /dev/null
  docker stop -t 60 $DB > /dev/null; copy "try-$1" "$VOL"; sync; docker start $DB > /dev/null; up
  q -c "select extensions.pg_stat_statements_reset()" > /dev/null
  docker restart supabase_rest_forgeai > /dev/null; sleep 10
  local d m; for m in 260 220 $3; do [ "$m" -lt "$3" ] || docker update --cpus $CPUS --memory "${m}m" --memory-swap 3000m $DB > /dev/null; sleep 4; done
  for d in $(lsblk -dn -o MAJ:MIN,TYPE | awk '$2=="disk"{print $1}'); do echo "$d rbps=$RBPS riops=$RIOPS wbps=$RBPS wiops=$RIOPS" | sudo tee "$(cg)/io.max" > /dev/null || echo "no disk limit on $d"; done
  node scripts/try/slow_load.mjs load /tmp/gyms.json "$2" "$4" "$OPENS" 7
  facts "$2"
  docker update --cpus 2 --memory 3000m --memory-swap 6000m $DB > /dev/null; sleep 5
  q -c "select 'TOTAL $2 calls ' || sum(calls) || ' exec_ms_per_call ' || round((sum(total_exec_time)/sum(calls))::numeric,2) || ' longest_ms ' || round(max(max_exec_time)::numeric) || ' blocks_per_call ' || round((sum(shared_blks_hit+shared_blks_read)/sum(calls))::numeric) from extensions.pg_stat_statements where query like '%pgrst_call%' or query like '%pgrst_source%'"
  q -c "select 'NAME $2 ' || coalesce(substring(query from 'public\"\.\"([a-z_0-9]+)'), 'other') || ' calls ' || sum(calls) || ' ms ' || round((sum(total_exec_time)/sum(calls))::numeric,2) || ' blocks ' || round((sum(shared_blks_hit+shared_blks_read)/sum(calls))::numeric) from extensions.pg_stat_statements where query like '%pgrst_%' group by coalesce(substring(query from 'public\"\.\"([a-z_0-9]+)'), 'other') order by 1"
}
put() { local n f; for n in "$@"; do for f in /tmp/later/${n}_*.sql; do echo "step $f"; psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f "$f" > /dev/null; done; done; }

psql "$BOSS_URL" -X -q -v ON_ERROR_STOP=1 -c "alter system set shared_buffers = '224MB'" -c "alter system set work_mem = '2184kB'"
docker restart $DB > /dev/null; up; docker restart supabase_rest_forgeai > /dev/null; sleep 10
echo "shared_buffers $(q -c 'show shared_buffers') work_mem $(q -c 'show work_mem')"
node scripts/try/slow_load.mjs seed /tmp/gyms.json
# KIND known = each gym has a verified number, as real gyms and marked phone-test gyms: 0202 sets no limit for them. demo = the limit path.
if [ "${KIND:-demo}" = known ]; then
  q -c "insert into public.trial_phones(phone, gym_id) select md5(gym_id::text), gym_id from public.gyms on conflict do nothing"
fi
echo "KIND ${KIND:-demo} verified gyms $(q -c 'select count(distinct gym_id) from public.trial_phones') of $(q -c 'select count(*) from public.gyms')"
q -c "vacuum analyze" || true
keep A
put 0205 0194 0203 0204 0206 0207 0177 0212
keep N
put 0202
echo "LIMITED gyms $(q -c 'select count(*) from public.gyms where public._try_out(gym_id) is not null')"
keep B
put 0211 0215 0208 0209
keep C
put 0219 0220 0221 0222 0223 0218
# Round 5 was blind: each measure starts from this copy, so nearly each save was the first of its gym and still counted all rows.
# Now each gym has its kept size before the copy is made, as on a normal day.
q -c "select public._try_out_done(gym_id, jsonb_build_object('ok','yes','grow',1,'wrote',1,'side',s,'total',30000000)) from public.gyms, unnest(array['desk','member']) s" > /dev/null
echo "KEPT sizes $(q -c "select count(*) from public.try_out_counts where what like 'size_%'")"
keep D
if [ "${MODE:-abc}" = mem ]; then
  docker stop -t 60 $DB > /dev/null; copy try-A "$VOL"; docker start $DB > /dev/null; up
  one() { node scripts/try/mem_steps.mjs /tmp/gyms.json "$1" > /tmp/mem.sql; for i in 1 2; do psql "$BOSS_URL" -X -q -At -f /tmp/mem.sql | grep STEPMEM || echo "BAD $1 memory not read x1"; sed -i "s/mem-$1-/mem-$1b-/g" /tmp/mem.sql; done; }
  one start
  for n in 0205 0194 0203 0204 0206 0207 0177 0202 0212 0211 0215 0208 0209; do put $n; one "after-$n"; done
  exit 0
fi
# How small must the memory be, so that build A has some slow calls, but does not stand still?
LOW=0; LAST=0
for m in $LEVELS; do
  measure A "try-$m" "$m" 60 | tee /tmp/one.txt
  s=$(awk '/^RESULT/{for(i=1;i<=NF;i++){if($i=="n")n=$(i+1); if($i=="over1000")o=$(i+1)}} END{print n ? int(1000*o/n) : 999}' /tmp/one.txt)
  echo "LEVEL $m slow per 1000 calls: $s"
  LAST=$LOW; LOW=$m
  if [ "$s" -ge 5 ]; then if [ "$s" -gt 120 ] && [ "$LAST" -gt 0 ]; then LOW=$(((LAST + m) / 2)); fi; break; fi
done
echo "MEMORY $LOW"
n=0
for b in $ORDER; do n=$((n+1)); measure "$b" "$b-$n" "$LOW" "$SECS" || echo "BAD $b-$n measure stopped x1"; done
