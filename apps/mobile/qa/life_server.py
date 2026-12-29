#!/usr/bin/env python3
"""R-1405, part u1405real: the server half of MettleUp Plus for life, ONLY on the phone test's own small server.

  ready                      the app of this run points to the small server and its database answers; else exit 1
  offer on|off               the switch of the offer
  reset                      no gift and no place taken (the start of each try)
  sign-in <number> <name>    prints TOKEN=<one-time sign-in> for the account of this number (made at its first use), the
                             way the Edge Function phone-account does it: phone_account_open, then the sign-in service
  signed-in <number>         waits until the phone is signed in to that account
  gift <number> <count|none> <taken>   waits for exactly this: the member's gift row (count = by 4 workouts, and its page
                             was shown; none = no row), how many rows there are, and how many places are taken

Every command stops when app.json names another server than scripts/ci/own_server.py: the live offer is never touched. The
database address is this machine itself and nothing can change it."""
import json
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "scripts/ci"))
import own_server  # noqa: E402

DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
ROBOT = re.compile(r"98765001\d\d")  # the robots' list (deploy/panel/robotPhones.mjs)
WAIT_S = 60


def on_own_server(app_json):
    """PURE. Does this app.json point to the small server, with no way round to the live one?"""
    x = app_json.get("expo", {}).get("extra", {})
    return x.get("supabaseUrl") == own_server.URL and not x.get("supabaseProxyUrl") and not x.get("supabaseProxyFallbackUrls")


def sql(text, **values):
    args = [a for k, v in values.items() for a in ("-v", f"{k}={v}")]
    r = subprocess.run(["psql", DB, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", *args], input=text,
                       capture_output=True, text=True, timeout=60)
    if r.returncode:
        raise SystemExit(f"life_server: the database said: {r.stderr.strip()[:400]}")
    return r.stdout.strip()


# Which account a number opens, as 0143 makes its code.
USER = """(select au.id from auth.users au join public.phone_backups b on b.email = au.email, public.phone_code_settings s
  where b.retired_at is null
    and b.code = substr(encode(extensions.hmac('account:' || :'phone', s.secret, 'sha256'), 'hex'), 1, 40))"""

GIFT = f"""select coalesce((select g.via || case when g.shown_at is null then ' not shown' else '' end
    from public.member_plus_life g where g.user_id = {USER}), 'none')
  || ', rows ' || (select count(*) from public.member_plus_life)
  || ', taken ' || (select o.taken from public.plus_life_offer o where o.id)"""

# The secret of the number codes, made up on this machine; then the proof that a real WhatsApp message would give.
OPEN = """
insert into public.phone_code_settings(secret) values (encode(extensions.gen_random_bytes(32), 'hex')) on conflict (id) do nothing;
select public.phone_account_open(x.b || '.' || encode(extensions.hmac(x.b, x.secret, 'sha256'), 'hex'), :'name')
  from (select s.secret, 'v1.member.' || :'phone' || '.' || (extract(epoch from now())::bigint + 900) || '.'
               || encode(extensions.gen_random_bytes(16), 'hex') as b from public.phone_code_settings s where s.id) x;
"""


def service(path, body):
    out = subprocess.run(["supabase", "status", "-o", "env"], capture_output=True, text=True, cwd=ROOT, timeout=60).stdout
    keys = dict(re.findall(r'^(SERVICE_ROLE_KEY|SECRET_KEY)="?([^"\n]*)"?$', out, re.M))
    key = keys.get("SERVICE_ROLE_KEY") or keys.get("SECRET_KEY")
    if not key:
        raise SystemExit("life_server: supabase status gave no service key")
    head = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):
        head["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(f"{own_server.URL}/auth/v1/admin/{path}", data=json.dumps(body).encode(), headers=head)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def sign_in(phone, name):
    got = json.loads(sql(OPEN, phone=phone, name=name))
    if not got.get("ok"):
        raise SystemExit(f"life_server: the number opened no account: {got.get('error')}")
    if got["create"]:
        service("users", {"email": got["email"], "email_confirm": True,
                          "app_metadata": {"via": "phone", "name_key": got["name_key"]}})
    link = service("generate_link", {"type": "magiclink", "email": got["email"]})
    return link.get("hashed_token") or link.get("properties", {}).get("hashed_token")


def wait_for(read, want, what):
    end = time.time() + WAIT_S
    got = read()
    while got != want and time.time() < end:
        time.sleep(2)
        got = read()
    print(f"CHECK OK {what}: {got}" if got == want else f"CHECK FAILED {what}: {got} (wanted {want})")
    return 0 if got == want else 1


def main(argv):
    what, given = (argv or [""])[0], argv[1:]
    if not on_own_server(json.loads((ROOT / own_server.APP).read_text(encoding="utf-8"))):
        print("REFUSED: this app does not point to the phone test's own small server (start the run with own_server=true)")
        return 1
    if what in ("sign-in", "signed-in", "gift") and not (given and ROBOT.fullmatch(given[0])):
        print("REFUSED: not a number of the robots' list")
        return 1
    if what == "ready":
        return wait_for(lambda: sql("select count(*) from public.plus_life_offer where id"), "1", "the offer is on this server")
    if what == "offer" and given in (["on"], ["off"]):
        sql("update public.plus_life_offer set is_on = :'v'::boolean where id", v=given[0])
        return 0
    if what == "reset":
        sql("delete from public.member_plus_life; update public.plus_life_offer set taken = 0, is_on = false where id")
        return 0
    if what == "sign-in" and len(given) == 2:
        token = sign_in(*given)
        print(f"TOKEN={token}" if token else "CHECK FAILED: no sign-in token")
        return 0 if token else 1
    if what == "signed-in":
        return wait_for(lambda: sql(f"select count(*) > 0 from auth.sessions where user_id = {USER}", phone=given[0]), "t",
                        "the phone is signed in")
    if what == "gift" and len(given) == 3 and given[1] in ("count", "none"):
        return wait_for(lambda: sql(GIFT, phone=given[0]), f"{given[1]}, rows {given[2]}, taken {given[2]}",
                        "the gift on the server")
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
