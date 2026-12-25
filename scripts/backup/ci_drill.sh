#!/usr/bin/env bash
# The backup restore drill, in CI on every push (launch audit 3 Nov 2026, ops #1). Runs in the "database" job
# on the throw-away local Supabase that already has every migration applied. The full round trip:
#   1. some rows: two demo gyms (gym, owner key, shop), one Google-style sign-in account, one desk person with a PIN,
#      a sign-in code and an open sign-in, and one phone account with a workout;
#   2. a fingerprint of every public table and the sign-in accounts;
#   3. tonight's copy, exactly the way the HQ Worker takes it: in pieces, through the Data API (0188), cut small here so
#      there are many; it holds no PIN and no sign-in code (0179);
#   4. WIPE everything (every public table, every sign-in account);
#   5. the restore file from scripts/backup/restore.mjs, run with psql (first a copy with a wrong count: nothing is kept);
#   6. the fingerprint again: it must be identical, table by table (not the two left-out tables, which must be empty,
#      and not gym_sessions.ended_at, because the restore ends every open sign-in), and every counter is past its rows;
#      then 2 to 6 one more time with the old way (hq_backup_snapshot, 0052), which HQ still falls back to, and the restore
#      file run from one do block, as in the SQL editor;
#   7. a restore over live rows is refused; the phone member gets the same account; "Forgot PIN" works;
#   8. a copy from before 0179 (with its PINs, without "leftOut") is restored as before.
# A restore drill with REAL data, on the staging project, is docs/BACKUP-RESTORE.md.
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
WORK="$(mktemp -d)"
q() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
. scripts/backup/pieces.sh

q <<'SQL'
select public.demo_start_gym('Drill Gym A');
select public.demo_start_gym('Drill Gym B');
insert into auth.users(id, instance_id, aud, role, email, encrypted_password, created_at, updated_at, raw_app_meta_data)
  values ('0d000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          'drill@example.com', '', now(), now(), '{"provider":"google","providers":["google"]}');
insert into auth.identities(id, user_id, provider, provider_id, identity_data, created_at, updated_at)
  values (gen_random_uuid(), '0d000000-0000-4000-8000-000000000001', 'google', 'drill-google-1',
          '{"sub":"drill-google-1","email":"drill@example.com"}', now(), now());
SQL

# 0179 (R-1224). A proof as the Worker signs it (the format of supabase/tests/0123 and 0143). Fake numbers, test secret.
PROOF=$(cat <<'SQL'
create or replace function pg_temp.proof(p_purpose text, p_phone text, p_nonce text) returns text language sql as $$
  select b || '.' || encode(extensions.hmac(b, 'drill-secret-0123456789abcdef0123456789abcdef', 'sha256'), 'hex')
    from (select 'v1.' || p_purpose || '.' || p_phone || '.' || (extract(epoch from now())::bigint + 900) || '.' || p_nonce as b) x
$$;
SQL
)
# A desk person added 100 days ago: a PIN, a sign-in code, one open sign-in used last week, one that ended 40 days ago.
# And a phone member: the account that phone_account_open names, as the Edge Function makes it, with one workout.
{ echo "$PROOF"; cat <<'SQL'
delete from public.phone_code_settings;
insert into public.phone_code_settings(secret) values ('drill-secret-0123456789abcdef0123456789abcdef');
insert into public.gym_staff(staff_id, gym_id, name, phone, role, created_at)
  select '0d000000-0000-4000-8000-000000000002', gym_id, 'Drill Desk आशा 💪', '9000179001', 'staff', now() - interval '100 days'
    from public.gyms where name = 'Drill Gym A' limit 1;
insert into public.gym_sessions(staff_id, key_hash, device, created_at, last_seen_at, ended_at) values
  ('0d000000-0000-4000-8000-000000000002', public._hash_key('drill-open'), 'drill-open', now() - interval '100 days', now() - interval '7 days', null),
  ('0d000000-0000-4000-8000-000000000002', public._hash_key('drill-ended'), 'drill-ended', now() - interval '100 days', now() - interval '40 days', now() - interval '40 days');
-- 0193: the browser this person uses. It comes back with the copy, so "Forgot PIN" on it works at once after a restore.
insert into public.gym_known_browsers(mark_hash, gym_id, staff_id, made_at, seen_at)
  select public._hash_key(repeat('d', 64)), s.gym_id, s.staff_id, now() - interval '100 days', now() - interval '7 days'
    from public.gym_staff s where s.staff_id = '0d000000-0000-4000-8000-000000000002';
select r->>'email' as mail, r->>'name_key' as name_key
  from public.phone_account_open(pg_temp.proof('member', '9000179002', repeat('a', 32)), 'Asha') as r \gset
insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at, last_sign_in_at)
  values ('0d000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', :'mail',
          jsonb_build_object('via', 'phone', 'name_key', :'name_key'), now(), now(), now());
insert into public.member_items(member_id, kind, item_id, data, edited_at)
  values ('0d000000-0000-4000-8000-000000000003', 'w', 'drill-w1', '[]', 1);
SQL
} | q

FINGERPRINT=$(cat <<'SQL'
create or replace function pg_temp.fp() returns table(name text, n bigint, sum text) language plpgsql as $$
declare t record; j text;
begin
  -- 0179, 0193: the left-out tables are checked on their own below; the restore ends open sign-ins (ended_at).
  for t in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
              and c.relname::text not in ('gym_new_pin_waits', 'gym_signin_codes', 'gym_staff_pins') order by 1 loop
    j := case when t.relname::text = 'gym_sessions' then '(to_jsonb(x) - ''ended_at''::text)' else 'to_jsonb(x)' end;
    return query execute format(
      'select %L::text, count(*), md5(coalesce(string_agg(%s::text, chr(10) order by %s::text), '''')) from public.%I x',
      t.relname, j, j, t.relname);
  end loop;
  -- The whole row, without the one-time secrets that no copy holds and the two texts that the restore makes empty.
  return query select 'auth.users'::text, count(*), md5(coalesce(string_agg((to_jsonb(u) - array['encrypted_password', 'confirmation_token',
    'recovery_token', 'email_change_token_new', 'email_change_token_current', 'reauthentication_token', 'phone_change_token',
    'email_change', 'phone_change'])::text, chr(10) order by u.id), '')) from auth.users u;
  return query select 'auth.identities'::text, count(*), md5(coalesce(string_agg(to_jsonb(i)::text, chr(10) order by i.provider_id), '')) from auth.identities i;
end $$;
select * from pg_temp.fp();
SQL
)

# Wipe: every public table and every sign-in account (triggers and foreign keys paused for this session); counters at 1.
wipe() {
  q <<'SQL'
begin;
set local session_replication_role = replica;
do $$
declare l text;
begin
  select string_agg(format('public.%I', c.relname), ', ') into l from pg_class c join pg_namespace s on s.oid = c.relnamespace
   where s.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition;
  execute 'truncate table ' || l || ' restart identity';
end $$;
delete from auth.identities;
delete from auth.users;
commit;
SQL
  if [ "$(q -At -c 'select count(*) from public.gyms')" != "0" ]; then echo "FAIL: the wipe did not wipe"; exit 1; fi
}

# round <pieces|whole>: fingerprint, copy, wipe, restore, fingerprint.
round() {
# The PIN, the code and the open sign-in of the desk person: the restore of the round before took them away.
q <<'SQL'
insert into public.gym_staff_pins(staff_id, pin_hash, set_at)
  values ('0d000000-0000-4000-8000-000000000002', 'drill-pin-hash-in-no-copy', now() - interval '100 days');
insert into public.gym_signin_codes(staff_id, code_hash, expires_at)
  values ('0d000000-0000-4000-8000-000000000002', 'drill-code-in-no-copy'::bytea, now() + interval '30 minutes');
insert into public.gym_new_pin_waits(key_hash, staff_id, phone, pin_hash, starts_at, ends_at)
  values ('drill-wait-key'::bytea, '0d000000-0000-4000-8000-000000000002', '9000000193', 'drill-waiting-pin-in-no-copy',
          now() + interval '1 day', now() + interval '3 days');
update public.gym_sessions set ended_at = null where device = 'drill-open';
SQL
echo "$FINGERPRINT" | q -At > "$WORK/before.txt"
if [ "$1" = "pieces" ]; then
  pieces_copy "$WORK/copy.json" '{"p_size":6000}'
  [ "$PIECES" -ge 3 ] || { echo "RESULT FAIL: only $PIECES pieces, so this proves nothing"; exit 1; }
else
  q -At -c 'select public.hq_backup_snapshot()' > "$WORK/copy.json"
fi
echo "copy: $(wc -c < "$WORK/copy.json") bytes; tables with rows: $(grep -c '|[1-9]' "$WORK/before.txt")"
# R-844 (0135): bytea columns (the demo shops' key fingerprints) travel as base64 and must come back as the same bytes.
grep -Eq '"b64": ?\{"[a-z0-9_]*": \["' "$WORK/copy.json" || { echo "FAIL: no bytea column was packed as base64 (0135)"; exit 1; }

# 0179, 0193: the copy names the three tables under "leftOut" and holds them nowhere; the test values are not in it, also not
# in base64 or hex. The open sign-in and the phone secret ARE in it ("Forgot PIN" and the members' accounts need them).
node - "$WORK/copy.json" <<'JS'
const s = JSON.parse(require('node:fs').readFileSync(process.argv[2], 'utf8'));
const names = ['gym_new_pin_waits', 'gym_signin_codes', 'gym_staff_pins'];
const bad = [];
if (JSON.stringify(s.leftOut) !== JSON.stringify(names)) bad.push(`leftOut is ${JSON.stringify(s.leftOut)}`);
for (const part of ['tables', 'counts', 'b64']) for (const t of names) if (t in s[part]) bad.push(`${t} is in "${part}"`);
const text = JSON.stringify(s);
for (const v of ['drill-pin-hash-in-no-copy', 'drill-code-in-no-copy', 'drill-waiting-pin-in-no-copy']) {
  for (const form of ['utf8', 'base64', 'hex']) if (text.includes(Buffer.from(v).toString(form))) bad.push(`${v} is in the copy (${form})`);
}
if (!s.tables.gym_sessions.some((r) => r.device === 'drill-open' && r.ended_at === null)) bad.push('the open sign-in is not in the copy');
if (s.tables.phone_code_settings.length !== 1) bad.push('phone_code_settings is not in the copy');
if (bad.length) { console.error(`FAIL: ${bad.join('; ')}`); process.exit(1); }
console.log('ok: the copy holds no PIN and no sign-in code, and names both tables as left out');
JS

wipe

# A copy whose count says one gym more than it holds: refused at the end, and nothing is kept.
node --input-type=module -e '
import { readFileSync, writeFileSync } from "node:fs";
const { membersOf, restoreSql } = await import(process.cwd() + "/scripts/backup/restore.mjs");
const text = readFileSync(process.argv[1], "utf8");
const at = [...membersOf(text, 0)].find((m) => m.key === "counts");
const counts = JSON.parse(text.slice(at.start, at.end));
counts.gyms += 1;
writeFileSync(process.argv[2], restoreSql(text.slice(0, at.start) + JSON.stringify(counts) + text.slice(at.end)));
' "$WORK/copy.json" "$WORK/wrong.sql"
if q -f "$WORK/wrong.sql" 2> "$WORK/wrong.txt"; then echo "RESULT FAIL: a restore with a wrong count was accepted"; exit 1; fi
grep -q 'RESTORE FAILED, nothing kept: gyms: ' "$WORK/wrong.txt" || { cat "$WORK/wrong.txt"; echo "RESULT FAIL: wrong refusal of a wrong count"; exit 1; }
if [ "$(q -At -c 'select (select count(*) from public.gyms) + (select count(*) from auth.users)')" != "0" ]; then echo "RESULT FAIL: the refused restore kept rows"; exit 1; fi

node scripts/backup/restore.mjs "$WORK/copy.json" -o "$WORK/restore.sql"

# 0179: a PIN left behind in the new database: the restore stops before it writes and says how to empty the table.
q <<'SQL'
begin;
set local session_replication_role = replica;
insert into public.gym_staff_pins(staff_id, pin_hash) values ('0d000000-0000-4000-8000-000000000002', 'drill-left-behind');
commit;
SQL
if q -f "$WORK/restore.sql" 2> "$WORK/left.txt"; then echo "FAIL: a restore over a PIN left behind was allowed"; exit 1; fi
grep -qF 'truncate table public.gym_staff_pins;' "$WORK/left.txt" || { cat "$WORK/left.txt"; echo "FAIL: wrong refusal for a PIN left behind"; exit 1; }
[ "$(q -At -c 'select (select count(*) from public.gyms) + (select count(*) from auth.users)')" = "0" ] || { echo "FAIL: the stopped restore wrote rows"; exit 1; }
q -c 'truncate table public.gym_staff_pins;'
echo "ok: a restore over a PIN left behind stops, names the table and writes nothing"

if [ "$1" = "pieces" ]; then
  # As on a Windows computer: psql starts in another code page, and the Hindi name must still come back right.
  PGCLIENTENCODING=WIN1252 q -f "$WORK/restore.sql"
else
  # The second way of docs/BACKUP-RESTORE.md (no psql, no database password): one do block runs the whole file.
  sed -e '/^begin;$/d' -e '/^commit;$/d' "$WORK/restore.sql" > "$WORK/plain.sql"
  q -v file="$WORK/plain.sql" <<'SQL'
\set sql `cat :'file'`
select set_config('mu.sql', :'sql', false) \g /dev/null
do $$ begin execute current_setting('mu.sql'); end $$;
SQL
fi
echo "$FINGERPRINT" | q -At > "$WORK/after.txt"

if diff -u "$WORK/before.txt" "$WORK/after.txt"; then
  echo "RESULT PASS: every table and sign-in account came back identical ($(wc -l < "$WORK/before.txt") checked)"
else
  echo "RESULT FAIL: the restore did not bring back the same rows (diff above)"
  exit 1
fi

# 0179: no PIN, no code and no open sign-in after the restore; a sign-in that had ended keeps its own time.
SIGNIN=$(q -At <<'SQL'
select (select count(*) from public.gym_staff_pins), (select count(*) from public.gym_signin_codes),
       (select count(*) from public.gym_sessions where ended_at is null),
       (select count(*) from public.gym_sessions where device = 'drill-open' and ended_at > now() - interval '1 hour'),
       (select count(*) from public.gym_sessions where device = 'drill-ended' and ended_at < now() - interval '39 days');
SQL
)
[ "$SIGNIN" = "0|0|0|1|1" ] || { echo "FAIL: PINs|codes|open sign-ins|ended by the restore|ended before = $SIGNIN, not 0|0|0|1|1"; exit 1; }
echo "ok: after the restore there is no PIN and no code, and nobody is signed in"

# R-1229: every counter is past its restored rows (the wipe set it to 1), or the next new row would clash.
q <<'SQL'
do $$
declare c record; top bigint; pos bigint; seen int := 0;
begin
  for c in select x.table_name as t, x.column_name as col, pg_get_serial_sequence(format('public.%I', x.table_name), x.column_name) as seq
             from information_schema.columns x
            where x.table_schema = 'public' and (x.is_identity = 'YES' or x.column_default like 'nextval(%') loop
    continue when c.seq is null;
    execute format('select max(%I)::bigint from public.%I', c.col, c.t) into top;
    continue when top is null;
    execute format('select last_value from %s', c.seq) into pos;
    if pos < top then raise exception 'FAIL: the counter of %.% is at %, behind its last row %', c.t, c.col, pos, top; end if;
    seen := seen + 1;
  end loop;
  if seen = 0 then raise exception 'FAIL: no counter was looked at, so this proves nothing'; end if;
  raise notice 'ok: % counters are past their rows', seen;
end $$;
SQL
}
round pieces
round whole

# A second restore into the now-full database must refuse and change nothing.
if q -f "$WORK/restore.sql" 2> "$WORK/again.txt"; then echo "FAIL: a restore over live rows was allowed"; exit 1; fi
grep -q 'already has rows' "$WORK/again.txt" || { cat "$WORK/again.txt"; echo "FAIL: wrong refusal"; exit 1; }
echo "$FINGERPRINT" | q -At > "$WORK/again-fp.txt"
diff -q "$WORK/before.txt" "$WORK/again-fp.txt" > /dev/null || { echo "FAIL: the refused restore changed rows"; exit 1; }
echo "ok: a restore over live rows is refused and changes nothing"

# 0179: the phone member signs in and gets the SAME account, with the workout (the secret came back with the copy).
SAME=$({ echo "$PROOF"; cat <<'SQL'
select u.id, r->>'create', (select count(*) from public.member_items i where i.member_id = u.id and i.item_id = 'drill-w1')
  from public.phone_account_open(pg_temp.proof('member', '9000179002', repeat('b', 32)), 'Asha') as r
  left join auth.users u on u.email = r->>'email';
SQL
} | q -At)
[ "$SAME" = "0d000000-0000-4000-8000-000000000003|false|1" ] || { echo "FAIL: the phone member did not get the same account back ($SAME)"; exit 1; }
echo "ok: the phone member gets the same account with the workout"

# 0179, 0193: "Forgot PIN" on their known browser, for the person added 100 days ago who signed in last week (last_seen_at came back, 0123).
FORGOT=$({ echo "$PROOF"; cat <<'SQL'
select public.staff_ask_new_pin(pg_temp.proof('pin', '9000179001', repeat('c', 32)), '730812', repeat('d', 64))->>'now';
select count(*) from public.gym_staff_pins
 where staff_id = '0d000000-0000-4000-8000-000000000002' and pin_hash = extensions.crypt('730812', pin_hash);
SQL
} | q -At)
[ "$FORGOT" = $'true\n1' ] || { echo "FAIL: Forgot PIN after the restore did not work ($FORGOT)"; exit 1; }
echo "ok: Forgot PIN works after the restore"

# 0179: a copy from before it: no "leftOut", the PINs and codes among its tables. Restored as before: the PIN comes
# back, and the open sign-in stays open.
node - "$WORK/copy.json" "$WORK/old.json" <<'JS'
// Changed as text, never written again from JavaScript, so no number of another row changes its form.
const fs = require('node:fs');
let text = fs.readFileSync(process.argv[2], 'utf8');
const at = JSON.stringify(JSON.parse(text).takenAt);
const staff = '"0d000000-0000-4000-8000-000000000002"';
const code = JSON.stringify(Buffer.from('drill-old-code').toString('base64'));
const change = (from, to) => {
  const next = text.replace(from, () => to);
  if (next === text) { console.error(`FAIL: the copy has no ${from}`); process.exit(1); }
  text = next;
};
// The first match is the copy's own key: in the copy's text, no row comes before "tables".
change(/"leftOut": \[[^\]]*\], /, '');
change('"b64": {', '"b64": {"gym_signin_codes": ["code_hash"], ');
change('"counts": {', '"counts": {"gym_signin_codes": 1, "gym_staff_pins": 1, ');
change('"tables": {', `"tables": {"gym_signin_codes": [{"code_id": "0d000000-0000-4000-8000-000000000004", "staff_id": ${staff}, "code_hash": ${code}, `
  + `"created_at": ${at}, "expires_at": ${at}, "used_at": null, "wrong_tries": 0}], "gym_staff_pins": [{"staff_id": ${staff}, `
  + `"pin_hash": "drill-old-pin", "set_at": ${at}, "wrong_tries": 0, "locked_until": null, "lock_streak": 0, "last_locked_at": null}], `);
if ('leftOut' in JSON.parse(text)) { console.error('FAIL: the old copy still has leftOut'); process.exit(1); }
fs.writeFileSync(process.argv[3], text);
JS
wipe
node scripts/backup/restore.mjs "$WORK/old.json" -o "$WORK/old.sql"
# A table newer than the copy: the restore works and says its name.
q -c 'create table public.drill_newer(a int)'
q -f "$WORK/old.sql" 2> "$WORK/old.txt" || { cat "$WORK/old.txt"; echo "FAIL: the old copy was not restored"; exit 1; }
grep -q 'nothing was put back into: drill_newer, gym_new_pin_waits\. ' "$WORK/old.txt" || { cat "$WORK/old.txt"; echo "FAIL: the restore did not name the table that is not in the copy"; exit 1; }
q -c 'drop table public.drill_newer'
echo "$FINGERPRINT" | q -At > "$WORK/old.txt"
diff -u "$WORK/before.txt" "$WORK/old.txt" || { echo "FAIL: the old copy did not bring back the same rows (diff above)"; exit 1; }
OLD=$(q -At <<'SQL'
select (select count(*) from public.gym_staff_pins where pin_hash = 'drill-old-pin'),
       (select count(*) from public.gym_signin_codes where code_hash = 'drill-old-code'::bytea),
       (select count(*) from public.gym_sessions where device = 'drill-open' and ended_at is null);
SQL
)
[ "$OLD" = "1|1|1" ] || { echo "FAIL: old copy: PIN|code|open sign-in = $OLD, not 1|1|1"; exit 1; }
echo "ok: a copy from before 0179 is restored as before"
echo "RESULT PASS: every step of the restore drill"
