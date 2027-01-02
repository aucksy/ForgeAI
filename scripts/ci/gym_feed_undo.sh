#!/usr/bin/env bash
# F153, task 1.1: the way back of supabase/migrations/0239_gym_feed.sql really works. On CI's throw-away database, which has
# every migration: the undo block, the keep-for rules test without the feed, the feed's own test must fail, then the file two
# times again (it can be run twice) and the keep-for rules test with the feed. The feed's own test runs after this in db_checks.sh.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
FILE=supabase/migrations/0239_gym_feed.sql
run() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
result() { { run -f "$1" 2>&1 || true; } | grep -o 'RESULT [A-Z]*.*' | head -1 || true; }
left() { run -At -c "select (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'gym\_feed\_%') + (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^_feed_|^member_feed|^member_ranking\$|^(owner|hq)_feed(_|\$)') + (select count(*) from pg_trigger where not tgisinternal and tgname ~ '_feed(_|\$)')"; }
expect() { case "$2" in $3) echo "ok    $1: $2" ;; *) echo "FAIL  $1: $2"; exit 1 ;; esac; }

# 0242 (F687) changed gym_member_under18_delete after the feed: it goes off first and comes on again at the end, so its own
# undo and its second run are proven here too.
LATER=supabase/migrations/0242_app_first_messages.sql; LATER_TEST=supabase/tests/0242_app_first_messages.sql
later_left() { run -At -c "select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and (proname ~ '^_notice_|^desk_notice_' or prosrc like '%public.\_notice\_%')) + (select count(*) from pg_trigger where tgname = 'gym_members_notice_left')"; }
later_undo=$(mktemp)
tr -d '\r' < "$LATER" | sed -n '/^-- UNDO BEGIN$/,/^-- UNDO END$/p' | sed '1d;$d;s/^-- \{0,1\}//' > "$later_undo"
[ "$(wc -l < "$later_undo")" -gt 10 ] || { echo "FAIL  no undo block in $LATER"; exit 1; }
run -f "$later_undo" > /dev/null
expect "nothing of 0242 is left" "$(later_left)" "0"
case "$(result "$LATER_TEST")" in 'RESULT PASS'*) echo "FAIL  the test of 0242 passes without 0242"; exit 1 ;; *) echo "ok    the test of 0242 fails without 0242" ;; esac

undo=$(mktemp)
tr -d '\r' < "$FILE" | sed -n '/^-- UNDO BEGIN$/,/^-- UNDO END$/p' | sed '1d;$d;s/^-- \{0,1\}//' > "$undo"
[ "$(wc -l < "$undo")" -gt 10 ] || { echo "FAIL  no undo block in $FILE"; exit 1; }
run -f "$undo" > /dev/null
expect "nothing of the feed is left" "$(left)" "0"
kinds=$(run -At -c "select count(*) from pg_constraint where contype = 'c' and pg_get_constraintdef(oid) ~ 'feed_(report|like)'" 2>/dev/null || echo unread)
expect "no kind of the feed is left in the two checks" "$kinds" "0"
# The five older functions have the text of their newest file again, letter by letter.
body() { run -At -c "select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = '$1'"; }
for pair in 0167_desk_ask:gym_member_under18_delete 0183_member_copy_size:member_account_delete 0202_try_out_gyms_have_a_size:_try_out_used 0127_fee_due_desk_trainers:_alert_visible 0238_ranking_own_places:_board_order; do
  fn=${pair#*:}; now=$(body "$fn")
  tr -d '\r' < "supabase/migrations/${pair%%:*}.sql" | awk -v n="public.$fn(" 'index($0, "create or replace function " n) {p=1} p {print} p && /\$\$;/ {exit}' > "$undo.fn"
  [ -s "$undo.fn" ] || { echo "FAIL  $fn is not in $pair"; exit 1; }
  run -f "$undo.fn" > /dev/null
  expect "the old text of $fn" "$now" "$(body "$fn")"
done
expect "keep-for rules without the feed" "$(result supabase/tests/0136_keep_rules.sql)" "RESULT PASS*"
expect "own places (0238) without the feed" "$(result supabase/tests/0238_ranking_own_places.sql)" "RESULT PASS*"
got=$(result supabase/tests/0239_gym_feed.sql)
case "$got" in 'RESULT PASS'*) echo "FAIL  the feed's test passes without the feed"; exit 1 ;; *) echo "ok    the feed's test fails without the feed" ;; esac
run -f "$FILE" > /dev/null
run -f "$FILE" > /dev/null
expect "keep-for rules with the feed" "$(result supabase/tests/0136_keep_rules.sql)" "RESULT PASS*"
run -f "$LATER" > /dev/null
run -f "$LATER" > /dev/null
expect "0242 again, two times" "$(result "$LATER_TEST")" "RESULT PASS*"
