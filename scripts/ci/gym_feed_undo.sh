#!/usr/bin/env bash
# F153, task 1.1: the way back of supabase/migrations/0226_gym_feed.sql really works. On CI's throw-away database, which has
# every migration: the undo block, the keep-for rules test without the feed, the feed's own test must fail, then the file two
# times again (it can be run twice) and the keep-for rules test with the feed. The feed's own test runs after this in db_checks.sh.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
FILE=supabase/migrations/0226_gym_feed.sql
run() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
result() { { run -f "$1" 2>&1 || true; } | grep -o 'RESULT [A-Z]*.*' | head -1 || true; }
left() { run -At -c "select (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'gym\_feed\_%') + (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^_feed_|^member_feed') + (select count(*) from pg_trigger where not tgisinternal and tgname ~ '_feed(_|\$)')"; }
expect() { case "$2" in $3) echo "ok    $1: $2" ;; *) echo "FAIL  $1: $2"; exit 1 ;; esac; }

undo=$(mktemp)
tr -d '\r' < "$FILE" | sed -n '/^-- UNDO BEGIN$/,/^-- UNDO END$/p' | sed '1d;$d;s/^-- \{0,1\}//' > "$undo"
[ "$(wc -l < "$undo")" -gt 10 ] || { echo "FAIL  no undo block in $FILE"; exit 1; }
run -f "$undo" > /dev/null
expect "nothing of the feed is left" "$(left)" "0"
expect "keep-for rules without the feed" "$(result supabase/tests/0136_keep_rules.sql)" "RESULT PASS*"
got=$(result supabase/tests/0226_gym_feed.sql)
case "$got" in 'RESULT PASS'*) echo "FAIL  the feed's test passes without the feed"; exit 1 ;; *) echo "ok    the feed's test fails without the feed" ;; esac
run -f "$FILE" > /dev/null
run -f "$FILE" > /dev/null
expect "keep-for rules with the feed" "$(result supabase/tests/0136_keep_rules.sql)" "RESULT PASS*"
