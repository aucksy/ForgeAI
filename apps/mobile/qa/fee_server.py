#!/usr/bin/env python3
"""R-1438 (F687), part u1438real: the gym's side of a fee message in the app, ONLY on the phone test's own small server.

  ready                                the app of this run points to the small server and it has file 0242; else exit 1
  desk <full name> <10 digits> <rupees>  the run's shop gym (qa_gyms.py, slot "shop") gets this person on its list with a plan
                                       that is not paid, and the one phone in this gym is linked to that person with pop-ups on
  send <file>                          the desk's own two calls: who gets it, then the send to this person. <file> becomes the
                                       push to this phone, made by deploy/hq/push.js from the saved message, as in real life
  locked <dump file>                   the pop-up in this list of notifications has the title and no amount anywhere
  off <dump file>                      pop-ups are off in the phone's settings: this list holds no pop-up of the message

Every command stops when app.json names another server than scripts/ci/own_server.py: no live gym is ever touched."""
import json
import re
import subprocess
import sys
import time
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "scripts/ci"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import life_server as life  # noqa: E402  (the own-server lock and the small database)
import notif  # noqa: E402
import offer_server as offer  # noqa: E402  (the person, the plan, and the phone in the gym)
import own_server  # noqa: E402
import xj_server as xj  # noqa: E402  (rpc and the run's state files)

SLOT = "shop"
HEAD = "Current Notification Manager state"  # the first line of every such list, also of an empty one
ACTIVITY = "com.mettleup.app/com.google.firebase.iid.FirebaseInstanceIdReceiver"


def amounts(text, rupees):
    """PURE. Every place where the amount, or any rupee sign, stands in a text."""
    return re.findall(rf"₹|\bRs\b|\b{rupees:,}\b|\b{rupees}\b", text)


def with_dues(records, rupees):
    """PURE. The same person and plan, not paid: the price as the panel saves it, in paise."""
    member, plan = records
    return [member, {**plan, "d": {**plan["d"], "priceP": rupees * 100}}]


def phone_line(data):
    """PURE. The command that gives this phone the push, as Firebase gives it: every value is text."""
    def quoted(v):
        return "'" + str(v).replace("'", "'\\''") + "'"
    now = str(int(time.time()))
    head = {"google.message_id": f"qa-{data['tag']}-{now}", "google.delivered_priority": "high", "google.original_priority": "high", "from": "qa"}
    return (f"am broadcast --include-stopped-packages -n {ACTIVITY} -a com.google.android.c2dm.intent.RECEIVE "
            + " ".join(f"--es {k} {quoted(v)}" for k, v in {**head, **data}.items()) + "\n")


def real_push(page):
    """The data of the push, made by the same code that sends the real one."""
    code = ("import { fcmMessage } from './deploy/hq/push.js'; let t = ''; for await (const c of process.stdin) t += c;"
            "console.log(JSON.stringify(fcmMessage(JSON.parse(t), 'qa').message.data));")
    r = subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps(page), capture_output=True, text=True,
                       encoding="utf-8", cwd=ROOT, timeout=60, check=False)
    if r.returncode:
        raise SystemExit(f"fee_server: push.js said: {r.stderr.strip()[-400:]}")
    return json.loads(r.stdout)


def desk(st, name, phone, rupees):
    mid = "fee-" + uuid.uuid4().hex[:12]
    offer.push(st, with_dues(offer.person_records(st["gymId"], mid, name, phone, xj.today_ist(), int(time.time() * 1000)), rupees))
    linked = life.sql("""with x as (update public.gym_members set checkin_phone = '+91' || :'phone', phone = '+91' || :'phone',
        phone_checked_at = now(), last_seen = now(), roster_id = :'mid' where gym_id = :'gym'::uuid and left_at is null returning member_id),
      t as (insert into public.member_push_tokens(token, gym_id, member_id) select 'qa-made-up-token-' || member_id, :'gym'::uuid, member_id
            from x on conflict (token) do nothing returning 1)
      select (select count(*) from x) || ' phone, ' || (select count(*) from t) || ' with pop-ups'""", phone=phone, mid=mid, gym=st["gymId"])
    if linked != "1 phone, 1 with pop-ups":
        print(f"CHECK FAILED the phone in the gym: {linked} (wanted 1 phone, 1 with pop-ups)")
        return 1
    xj.save(SLOT, {**st, "person": mid, "rupees": rupees})
    print(f"CHECK OK '{name}' is on the gym's list with {rupees} rupees to pay, and the phone is linked")
    return 0


def send(st, path):
    ask = {"p_key": st["key"], "p_kind": "fees", "p_lang": "en", "p_people": [st["person"]]}
    look = xj.rpc("desk_notice_look", ask) or {}
    person = (look.get("people") or [{}])[0]
    if person.get("state") != "app" or not amounts(person.get("body") or "", st["rupees"]):
        print(f"CHECK FAILED the look: state {person.get('state')}, amount in the words: {bool(amounts(person.get('body') or '', st['rupees']))}")
        return 1
    got = xj.rpc("desk_notice_send", {**ask, "p_once": str(uuid.uuid4())}) or {}
    if got.get("sent") != 1 or not got.get("messageId"):
        print(f"CHECK FAILED the send: sent {got.get('sent')}, message {bool(got.get('messageId'))}")
        return 1
    page = json.loads(life.sql("""select jsonb_build_object('kind', m.kind, 'refId', m.message_id, 'gymId', m.gym_id, 'gymName', g.name,
        'title', m.title, 'body', m.body) from public.gym_messages m join public.gyms g using (gym_id) where m.message_id = :'id'::uuid""",
        id=got["messageId"]))
    data = real_push(page)
    bad = amounts(json.dumps(data, ensure_ascii=False).replace(str(page["refId"]), "").replace(str(page["gymId"]), ""), st["rupees"])
    if bad:
        print(f"CHECK FAILED an amount is in the push: {bad}")
        return 1
    Path(path).write_text(phone_line(data), encoding="utf-8", newline="\n")
    xj.save(SLOT, {**st, "tag": data["tag"], "line": data["message"]})
    print(f"CHECK OK sent to 1 member in the app; the push says '{data['message']}'")
    print(f"TAG={data['tag']}")
    return 0


def locked(st, text):
    """The pop-up as the phone holds it. The ids in it are left out: they can hold the same digits."""
    mine = [b for b in notif.records(text) if re.search(rf"\btag={re.escape(st['tag'])}\b", notif.header(b))]
    if not mine:
        print("CHECK FAILED the pop-up is not on the phone")
        return 1
    shown = f"{notif.title(mine[0])} | {notif.text_of(mine[0])}"
    bad = [x for x in amounts(mine[0], st["rupees"]) if x == "₹"] + amounts(shown, st["rupees"])
    if st["line"] not in shown or bad:
        print(f"CHECK FAILED the pop-up: '{shown}', amount: {bad} (wanted '{st['line']}' and no amount)")
        return 1
    print(f"CHECK OK the pop-up on the locked phone: '{shown}', no amount")
    return 0


def off(st, text):
    """The same push rang before with pop-ups on, so an empty list here is the setting and not a lost push."""
    mine = [b for b in notif.records(text) if re.search(rf"\btag={re.escape(st['tag'])}\b", notif.header(b)) or st["line"] in b]
    if mine or HEAD not in text:
        print(f"CHECK FAILED pop-ups are off: {len(mine)} pop-ups of the message on the phone, list read: {HEAD in text}")
        return 1
    print("CHECK OK pop-ups are off: no pop-up of the message on the phone")
    return 0


def main(argv):
    what, given = (argv or [""])[0], argv[1:]
    if not life.on_own_server(json.loads((ROOT / own_server.APP).read_text(encoding="utf-8"))):
        print("REFUSED: this app does not point to the phone test's own small server (start the run with own_server=true)")
        return 1
    if what == "ready":
        return life.wait_for(lambda: life.sql("select count(*) from pg_proc where proname in ('desk_notice_look', 'desk_notice_send')"),
                             "2", "the messages in the app (0242) are on this server")
    if what == "desk" and len(given) == 3 and life.ROBOT.fullmatch(given[1]) and given[2].isdigit():
        return desk(xj.load(SLOT), given[0], given[1], int(given[2]))
    if what == "send" and len(given) == 1:
        return send(xj.load(SLOT), given[0])
    if what == "locked" and len(given) == 1:
        return locked(xj.load(SLOT), Path(given[0]).read_text(encoding="utf-8", errors="replace"))
    if what == "off" and len(given) == 1:
        return off(xj.load(SLOT), Path(given[0]).read_text(encoding="utf-8", errors="replace"))
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
