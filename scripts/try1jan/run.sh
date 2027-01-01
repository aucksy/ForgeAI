#!/usr/bin/env bash
# The evening of 1 January 2027 on a throw-away database: 0236, 0237, 0238, 0239, each way back, then all again from a clean start.
set -euo pipefail
DB="${DB:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"; R="$GITHUB_WORKSPACE"; cd "$R/scripts/try1jan"; O=/tmp/looks; mkdir -p $O
F=(0236_challenge_days_right 0237_challenge_free_numbers 0238_ranking_own_places 0239_gym_feed)
run() { psql "$DB" -X -q -v ON_ERROR_STOP=1 "$@"; }
picture() { { cat snap.sql; echo 'select obj, mark from snap order by 1;'; } | run -At -F $'\t' > "$O/$1.tsv"; }
apply() { local t; t=$(date +%s%N); run -f "/tmp/aside/$1.sql" > /dev/null; echo "ok    $1 is on, $(( ($(date +%s%N) - t) / 1000000 )) ms"; }
same() { diff <(grep '^function' "$O/$1.tsv") <(grep '^function' "$O/$2.tsv") > "$O/diff-$1-$2.txt" && echo "ok    $3: every function is as before" || { echo "FAIL  $3"; head -20 "$O/diff-$1-$2.txt"; BAD=1; }; }
look() { local g; g=$(run -At -f "$O/look-$1.sql"); case "$g" in *"$2"*) echo "ok    $g" ;; *) echo "FAIL  wanted $2, got: $g"; BAD=1 ;; esac; }
BAD=0; U=make-undo.sql
picture s0; run -At -f "$U" > $O/undo-both.sql; echo "ok    sum of undo-both: $(run -At -f undo-sum.sql | tee $O/sum-both.txt)"; apply ${F[0]}; picture s1
run -At -f "$U" > $O/undo-0237.sql; echo "ok    sum of undo-0237: $(run -At -f undo-sum.sql | tee $O/sum-0237.txt)"; apply ${F[1]}; picture s2; apply ${F[2]}; picture s3; apply ${F[3]}; picture s4
for i in 0 1 2 3; do python3 gen.py "${F[$i]}" $O/s$i.tsv $O/s$((i+1)).tsv "$O/look-${F[$i]}.sql"; done
tr -d '\r' < "/tmp/aside/${F[3]}.sql" | sed -n '/^-- UNDO BEGIN$/,/^-- UNDO END$/p' | sed '1d;$d;s/^-- \{0,1\}//' > $O/undo-0239.sql
tr -d '\r' < undo-0238.sql > $O/undo-0238.sql
echo "== the ways back"
run -f $O/undo-0239.sql > /dev/null; picture u3; same s3 u3 "0239 back"
run -f $O/undo-0238.sql > /dev/null; picture u2; same s2 u2 "0238 back"
run -f $O/undo-0237.sql > /dev/null; picture u1; same s1 u1 "0237 back"
run -f $O/undo-both.sql > /dev/null; picture u0; same s0 u0 "0236 back"
echo "== the switch of the feed, from a clean start"
(cd "$R" && supabase db reset --no-seed > /tmp/reset.txt 2>&1) || { tail -20 /tmp/reset.txt; exit 1; }
for f in "${F[@]}"; do look $f "BEFORE, ready"; apply $f; look $f "AFTER, all right"; N=$(run -At -f read-new-phone.sql | grep -c "|yes$" || true); [ "$N" = 2 ] && echo "ok    the new-phone rule stands 2 times after $f" || { echo "FAIL  new-phone rule after $f: $N"; BAD=1; }; done
run -c "create or replace function public._feed_live() returns boolean language sql stable set search_path = public as 'select false';"
[ "$(run -At -c 'select public._feed_live()')" = f ] && echo "ok    the one line closes the feed" || BAD=1
look ${F[3]} "STOP"
run -c "create or replace function public._feed_live() returns boolean language sql stable set search_path = public as 'select true';"
[ "$(run -At -c 'select public._feed_live()')" = t ] && echo "ok    the one line opens the feed" || BAD=1
wc -c $O/*.sql; sha256sum $O/*.sql | cut -c1-90
[ $BAD = 0 ] && echo "RESULT PASS" || { echo "RESULT FAIL"; exit 1; }
