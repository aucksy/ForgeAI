#!/usr/bin/env python3
"""Release UAT, the gym half (part "uat", launch polish of 3 Nov 2026): a FRESH online test gym for the
phone's check-in and "Your plan ends on ..." checks. Built on the cross-role journeys' helpers
(xj_server.py: gym_create_online, the state file, the owner's own functions; xc_server.py: the desk's
yes to a typed number), the way qa-journeys and qa-conditions make their own gyms every run.

  setup <slot> <phone-today YYYY-MM-DD> <days-left> <full name> <mobile> [<gym name>]
        a fresh gym "QA UAT Gym" (F239: or <gym name>, e.g. "QA Second Gym" for a switch), and on its desk list <full name> with <mobile> and a plan that
        started 20 days ago (India) and ends <days-left> days after the PHONE's today. Prints
        CODE=<join code> and ENDS=<the day as the app words it: "Friday, 6 Nov">.
  confirm <slot> <+91mobile>   the desk's yes to that typed check-in number (0048), if one waits
  make-pass <slot> <full name> <company>
        F123: that desk-list member becomes a pass member of <company> (FITPASS) from today, and their
        plan is cancelled (a pass member has no plan), as the admin app's member form would save it.
        Until the live server has 0055 it cannot say "pass member", so the member also gets a running
        plan named "QA pass stand-in: <company>": the old server lets their check-in through (as 0055
        does), and only a QA build (extra.qaStandIns has passMember) reads it as the pass
        (src/shop/membership.ts withQaPassStandIn). With 0055 live the server's own answer wins.
  renew <slot> <full name> <days>
                               R-763: the desk renews that member's running plan: it now ends <days> after India's today.
  own-code <slot>              R-458: a one-time sign-in code the owner makes for HIMSELF (owner_make_signin_code), for
                               the member app's "Do you run a gym on MettleUp?". Prints ::add-mask:: and OWNCODE=<6 digits>.
  answer <slot> <text>         R-533: the gym (the owner's session) answers the newest open question in "Ask about your
                               workout" (owner_questions -> owner_answer_question, as the admin app's Member questions
                               page does). Prints ANSWERED=1, or NO_OPEN_QUESTION when none waits (0053 not live, or
                               the phone sent none). Not used since 0096 (R-586): questions go to "Message your gym".
  trainers <slot> <full name>  R-586: two made-up trainers, "Tara Singh" (98765 00586) and "Vikram Rao" (98765 00587),
                               added as people (owner_add_person) and ticked Trainer (owner_set_trainer), as the admin
                               panel's Staff page does; Tara becomes <full name>'s own trainer (owner_assign_trainer).
  untick <slot> <name>         R-586: that trainer is no longer ticked Trainer (the "no longer listed" check).
  talk-to <slot> <kind> <to> [<trainer name>] [anon]
                               R-586: the owner's Member messages list (owner_talk_list) holds the newest message of
                               <kind> sent to <to> ('owner' | 'desk' | 'trainer'), to that trainer by name and staff id
                               (to 'trainer'), sent without the name only when 'anon' is given. CHECK OK / CHECK FAILED.
  trainer <slot> <name> <n> [<reply text>]
                               R-586: that trainer signs in (a one-time code the owner makes, staff_sign_in), and their
                               own Member messages list holds exactly <n> messages, each a question sent to them by
                               name; with <reply text> they reply to the newest (owner_talk_reply). Signed out after.
                               Neither the code nor the session key is ever printed.
  talk-topic <slot> <kind> <topic> [--once]
                               R-1008 (0158): the newest <kind> about <topic> ('machines', 'trainer', ...) is in the owner's
                               Member messages; a front desk login ("Dev Desk", made once) and each trainer made by this run
                               see it exactly when the server's table (_talk_readers in 0158) says so. --once: exactly one
                               such message reached the gym. CHECK OK / CHECK FAILED.
  machines <slot> on|off      R-910: the gym's Busy machines switched on (one machine) or off, as the admin panel saves it.
  sign-out <slot>              end the owner session

Security (WP6 rules, unchanged): the gym is made by this run; never FORGE1 / RAMS01; the owner session
key lives only in the state file under $XJ_STATE_DIR and is never printed.
"""
import datetime
import re
import sys
import time
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import xj_server as xj  # noqa: E402
import xc_server as xc  # noqa: E402

GYM_NAME = "QA UAT Gym"
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def app_day_words(d):
    """As src/shop/planEnds.ts says it for 2..7 days away: "Friday, 6 Nov"."""
    return f"{DAYS[d.weekday()]}, {d.day} {MONTHS[d.month - 1]}"


def add_member_with_plan(st, full_name, mobile, ends_on):
    pulled = xj.rpc("crm_pull", {"p_key": st["key"], "p_since": 0}) or {}
    base = pulled.get("version")
    now_ms = int(time.time() * 1000)
    day = xj.today_ist()
    starts = (datetime.date.fromisoformat(day) - datetime.timedelta(days=20)).isoformat()
    mid = "uat-" + uuid.uuid4().hex[:12]
    gym = st["gymId"]
    recs = [
        {"k": "member", "id": mid, "d": {"id": mid, "gymId": gym, "fullName": full_name,
                                          "phone": "+91" + mobile, "createdAt": now_ms, "joinedOn": starts}},
        {"k": "membership", "id": mid + "-m", "d": {"id": mid + "-m", "gymId": gym, "memberId": mid,
                                                    "planName": "QA Monthly", "startsOn": starts, "endsOn": ends_on,
                                                    "pricePaise": 0, "cancelled": False, "createdAt": now_ms}},
    ]
    v = xj.rpc("crm_push", {"p_key": st["key"], "p_base": base, "p_records": recs, "p_push_id": str(uuid.uuid4())})
    return f"'{full_name}' on the desk list with a plan {starts}..{ends_on} (version {v})"


def make_pass(st, full_name, company):
    pulled = xj.rpc("crm_pull", {"p_key": st["key"], "p_since": 0}) or {}
    base = pulled.get("version")
    rows = [r for r in pulled.get("records") or [] if not r.get("x") and r.get("d") is not None]
    member = next((r["d"] for r in rows if r["k"] == "member" and r["d"].get("fullName") == full_name), None)
    if not member:
        return f"NO MEMBER '{full_name}' on the desk list"
    now_ms = int(time.time() * 1000)
    recs = [{"k": "member", "id": member["id"],
             "d": {**member, "passCompany": company, "passSince": xj.today_ist(), "updatedAt": now_ms}}]
    for r in rows:
        if r["k"] == "membership" and r["d"].get("memberId") == member["id"]:
            recs.append({"k": "membership", "id": r["id"], "d": {**r["d"], "cancelled": True, "updatedAt": now_ms}})
    cancelled = len(recs) - 1
    today = datetime.date.fromisoformat(xj.today_ist())
    sid = member["id"] + "-qa-pass"
    recs.append({"k": "membership", "id": sid, "d": {
        "id": sid, "gymId": st["gymId"], "memberId": member["id"], "planName": "QA pass stand-in: " + company,
        "startsOn": (today - datetime.timedelta(days=1)).isoformat(),
        "endsOn": (today + datetime.timedelta(days=30)).isoformat(),
        "pricePaise": 0, "cancelled": False, "createdAt": now_ms}})
    v = xj.rpc("crm_push", {"p_key": st["key"], "p_base": base, "p_records": recs, "p_push_id": str(uuid.uuid4())})
    return f"'{full_name}' is now a {company} pass member, {cancelled} plan(s) cancelled, stand-in plan added (version {v})"


def renew(st, full_name, days):
    """R-763: the desk renews <full name>'s running plan: its end moves to <days> after India's today (the admin app's
    member form saving a new end date). Prints the new end, or NO MEMBER / NO PLAN."""
    pulled = xj.rpc("crm_pull", {"p_key": st["key"], "p_since": 0}) or {}
    base = pulled.get("version")
    rows = [r for r in pulled.get("records") or [] if not r.get("x") and r.get("d") is not None]
    member = next((r["d"] for r in rows if r["k"] == "member" and r["d"].get("fullName") == full_name), None)
    if not member:
        return f"NO MEMBER '{full_name}' on the desk list"
    plans = [r for r in rows if r["k"] == "membership" and r["d"].get("memberId") == member["id"] and not r["d"].get("cancelled")]
    if not plans:
        return f"NO PLAN for '{full_name}'"
    ends = (datetime.date.fromisoformat(xj.today_ist()) + datetime.timedelta(days=days)).isoformat()
    now_ms = int(time.time() * 1000)
    recs = [{"k": "membership", "id": r["id"], "d": {**r["d"], "endsOn": ends, "updatedAt": now_ms}} for r in plans]
    v = xj.rpc("crm_push", {"p_key": st["key"], "p_base": base, "p_records": recs, "p_push_id": str(uuid.uuid4())})
    return f"RENEWED: '{full_name}' now ends {ends} ({len(recs)} plan(s), version {v})"


# R-586: made-up trainers (98765 00xxx is the QA range; never a real person).
TRAINERS = [("Tara Singh", "+919876500586"), ("Vikram Rao", "+919876500587")]


def add_trainers(slot, st, member_name):
    ids = {}
    for name, phone in TRAINERS:
        person = xj.rpc("owner_add_person", {"p_key": st["key"], "p_name": name, "p_phone": phone, "p_role": "staff"}) or {}
        sid = person.get("staffId")
        if not sid:
            return f"TRAINERS FAILED: '{name}' was not added"
        xj.rpc("owner_set_trainer", {"p_key": st["key"], "p_staff": sid, "p_on": True})
        ids[name] = sid
    pulled = xj.rpc("crm_pull", {"p_key": st["key"], "p_since": 0}) or {}
    rows = [r for r in pulled.get("records") or [] if not r.get("x") and r.get("d") is not None]
    member = next((r["d"] for r in rows if r["k"] == "member" and r["d"].get("fullName") == member_name), None)
    if not member:
        return f"TRAINERS FAILED: no member '{member_name}' on the desk list"
    xj.rpc("owner_assign_trainer", {"p_key": st["key"], "p_member": member["id"], "p_staff": ids[TRAINERS[0][0]]})
    st["trainers"] = ids
    xj.save(slot, st)
    return f"TRAINERS OK: {', '.join(ids)} ticked Trainer; {TRAINERS[0][0]} is {member_name}'s own trainer"


def check_talk_to(st, kind, to, name=None, anon=False):
    threads = (xj.rpc("owner_talk_list", {"p_key": st["key"]}) or {}).get("threads") or []
    t = next((x for x in threads if x.get("kind") == kind), None)
    if not t:
        return False, f"no {kind} in the owner's Member messages ({len(threads)} message(s))"
    got = f"to={t.get('to')} toName={t.get('toName')} anonymous={t.get('anonymous')}"
    if t.get("to") != to:
        return False, f"the newest {kind} went {got}, not to '{to}'"
    if to == "trainer":
        if t.get("toName") != name or t.get("toStaff") != (st.get("trainers") or {}).get(name):
            return False, f"the newest {kind} went {got}, not to trainer '{name}' (staff id checked too)"
    elif t.get("toName") is not None:
        return False, f"the newest {kind} carries a trainer name: {got}"
    if bool(t.get("anonymous")) != anon:
        return False, f"the newest {kind}: {got}, expected anonymous={anon}"
    if anon and (t.get("name") or t.get("phone") or t.get("appId")):
        return False, f"the newest {kind} was sent without the name but the gym sees who sent it"
    return True, f"the newest {kind} went {got}"


DESK = ("Dev Desk", "+919876501008")
TOPIC_SQL = Path(__file__).resolve().parents[3] / "supabase" / "migrations" / "0158_message_topics.sql"
TOPIC_CELL = re.compile(r"\('(question|feedback|complaint)', '([a-z_]+)', array\[([^\]]*)\]\)")


def topic_table():
    """R-1008: who reads each (kind, topic), read from the server's own table (_talk_readers in 0158), so this check
    can never say other than the server does. {('complaint', 'machines'): {'owner', 'desk'}, ...}"""
    cells = {}
    for kind, topic, who in TOPIC_CELL.findall(TOPIC_SQL.read_text(encoding="utf-8")):
        cells[(kind, topic)] = {w.strip().strip("'") for w in who.split(",") if w.strip()}
    return cells


def staff_threads(st, sid, phone, who):
    """Sign that staff member in (a one-time code the owner makes), read their own Member messages, sign out.
    Neither the code nor the session key is printed."""
    code = str((xj.rpc("owner_make_signin_code", {"p_key": st["key"], "p_staff": sid}) or {}).get("code") or "")
    if len(code) != 6:
        raise RuntimeError(f"no sign-in code for {who}")
    signed = xj.rpc("staff_sign_in", {"p_phone": phone, "p_code": code, "p_device": "QA UAT (uat_gym.py, R-1008)"}) or {}
    key = signed.get("sessionKey") or ""
    if len(key) < 16:
        raise RuntimeError(f"{who} could not sign in: {signed.get('error')}")
    try:
        return (xj.rpc("owner_talk_list", {"p_key": key}) or {}).get("threads") or []
    finally:
        try:
            xj.rpc("staff_sign_out", {"p_key": key})
        except RuntimeError:
            pass


def desk_person(slot, st):
    """R-1008: one front desk login, "Dev Desk": staff NOT ticked Trainer (0087's desk), made once per run."""
    if st.get("desk"):
        return st["desk"]
    person = xj.rpc("owner_add_person", {"p_key": st["key"], "p_name": DESK[0], "p_phone": DESK[1], "p_role": "staff"}) or {}
    sid = person.get("staffId")
    if not sid:
        raise RuntimeError(f"'{DESK[0]}' was not added")
    xj.rpc("owner_set_trainer", {"p_key": st["key"], "p_staff": sid, "p_on": False})
    st["desk"] = sid
    xj.save(slot, st)
    return sid


def check_talk_topic(slot, st, kind, topic, once):
    """R-1008: the newest <kind> about <topic> is in the owner's Member messages (the owner reads every message);
    the desk login sees it only when the server's table gives that cell to the desk; each trainer made by this run
    sees it only when the cell gives it to trainers (a "My workout" question to one trainer: only that one).
    With once: exactly one such message (the offline flow taps Send again after the internet returns; the
    once-key must keep it to one)."""
    readers = topic_table().get((kind, topic))
    if not readers:
        return False, f"'{kind}' about '{topic}' is not a cell of the server's table ({TOPIC_SQL.name})"
    threads = (xj.rpc("owner_talk_list", {"p_key": st["key"]}) or {}).get("threads") or []
    mine = [t for t in threads if t.get("kind") == kind and t.get("topic") == topic]
    if not mine:
        return False, f"no {kind} about {topic} in the owner's Member messages ({len(threads)} message(s))"
    if once and len(mine) != 1:
        return False, f"{len(mine)} messages of {kind} about {topic} reached the gym, not 1"
    t = mine[0]
    picked = t.get("toStaff") if t.get("to") == "trainer" else None
    said = [f"owner sees it ({kind} about {topic}, readers {sorted(readers)})"]
    desk_sees = any(x.get("id") == t["id"] for x in staff_threads(st, desk_person(slot, st), DESK[1], f"'{DESK[0]}'"))
    if desk_sees != ("desk" in readers):
        return False, f"the front desk {'sees' if desk_sees else 'does not see'} it; the table says {sorted(readers)}"
    said.append(f"desk {'sees' if desk_sees else 'does not see'} it")
    for name, sid in (st.get("trainers") or {}).items():
        sees = any(x.get("id") == t["id"] for x in staff_threads(st, sid, dict(TRAINERS)[name], f"'{name}'"))
        want = "trainers" in readers and (picked is None or picked == sid)
        if sees != want:
            return False, f"trainer '{name}' {'sees' if sees else 'does not see'} it; the table says {sorted(readers)}" + (
                ", sent to one trainer only" if picked else "")
        said.append(f"{name} {'sees' if sees else 'does not see'} it")
    if once:
        said.append("sent once")
    return True, "; ".join(said)


def trainer_view(st, name, n, reply):
    sid = (st.get("trainers") or {}).get(name)
    if not sid:
        return False, f"no trainer '{name}' made by this run (uat_gym.py trainers)"
    phone = dict(TRAINERS)[name]
    code = str((xj.rpc("owner_make_signin_code", {"p_key": st["key"], "p_staff": sid}) or {}).get("code") or "")
    if len(code) != 6:
        return False, f"no sign-in code for '{name}'"
    signed = xj.rpc("staff_sign_in", {"p_phone": phone, "p_code": code, "p_device": "QA UAT (uat_gym.py, R-586)"}) or {}
    key = signed.get("sessionKey") or ""
    if len(key) < 16:
        return False, f"'{name}' could not sign in: {signed.get('error')}"
    try:
        threads = (xj.rpc("owner_talk_list", {"p_key": key}) or {}).get("threads") or []
        said = [f"{t.get('kind')} to={t.get('to')} toName={t.get('toName')}" for t in threads]
        if len(threads) != n:
            return False, f"'{name}' sees {len(threads)} message(s), not {n}: {said}"
        wrong = [s for s, t in zip(said, threads)
                 if t.get("kind") != "question" or t.get("to") != "trainer" or t.get("toStaff") != sid]
        if wrong:
            return False, f"'{name}' sees a message that was not a question sent to them: {wrong}"
        if reply:
            done = xj.rpc("owner_talk_reply", {"p_key": key, "p_thread": threads[0]["id"], "p_text": reply}) or {}
            if done.get("ok") is not True:
                return False, f"'{name}' could not reply: {str(done)[:160]}"
            return True, f"'{name}' sees exactly {n} message(s) ({said}) and replied to the newest"
        return True, f"'{name}' sees exactly {n} message(s) {said}"
    finally:
        try:
            xj.rpc("staff_sign_out", {"p_key": key})
        except RuntimeError:
            pass


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    cmd, slot = argv[0], argv[1]
    if cmd == "setup":
        phone_today, left, full_name, mobile = argv[2], int(argv[3]), argv[4], argv[5]
        rc = xj.main(["new-gym", slot, argv[6] if len(argv) > 6 and argv[6].startswith("QA ") else GYM_NAME])
        if rc:
            return rc
        st = xj.load(slot)
        ends = datetime.date.fromisoformat(phone_today) + datetime.timedelta(days=left)
        print(add_member_with_plan(st, full_name, mobile, ends.isoformat()))
        print(f"CODE={st['joinCode']}")
        print(f"ENDS={app_day_words(ends)}")
        return 0
    if cmd == "confirm":
        print(xc.confirm_numbers(xj.load(slot), argv[2]))
        return 0
    if cmd == "make-pass":
        print(make_pass(xj.load(slot), argv[2], argv[3]))
        return 0
    if cmd == "renew":
        said = renew(xj.load(slot), argv[2], int(argv[3]))
        print(said)
        return 0 if said.startswith("RENEWED") else 1
    if cmd == "own-code":
        st = xj.load(slot)
        staff = (st.get("person") or {}).get("staffId")
        made = xj.rpc("owner_make_signin_code", {"p_key": st["key"], "p_staff": staff}) or {}
        code = str(made.get("code") or "")
        if len(code) != 6:
            print("OWN CODE FAILED (no code in the answer)")
            return 1
        print(f"::add-mask::{code}")
        print(f"OWNCODE={code}")
        return 0
    if cmd == "answer":
        st = xj.load(slot)
        got = xj.rpc("owner_questions", {"p_key": st["key"]}) or {}
        waiting = [q for q in (got.get("questions") or []) if q.get("open")]
        if not waiting:
            print("NO_OPEN_QUESTION")
            return 0
        done = xj.rpc("owner_answer_question", {"p_key": st["key"], "p_id": waiting[0]["id"], "p_answer": argv[2]}) or {}
        if done.get("ok") is not True:
            print(f"ANSWER FAILED: {str(done)[:160]}")
            return 1
        print("ANSWERED=1")
        return 0
    if cmd == "trainers":
        said = add_trainers(slot, xj.load(slot), argv[2])
        print(said)
        return 0 if said.startswith("TRAINERS OK") else 1
    if cmd == "untick":
        st = xj.load(slot)
        sid = (st.get("trainers") or {}).get(argv[2])
        if not sid:
            print(f"UNTICK FAILED: no trainer '{argv[2]}' made by this run")
            return 1
        xj.rpc("owner_set_trainer", {"p_key": st["key"], "p_staff": sid, "p_on": False})
        print(f"UNTICKED: '{argv[2]}' is no longer ticked Trainer")
        return 0
    if cmd in ("talk-to", "trainer", "talk-topic"):
        st = xj.load(slot)
        try:
            if cmd == "talk-topic":
                if len(argv) < 4:
                    print(__doc__)
                    return 2
                ok, said = check_talk_topic(slot, st, argv[2], argv[3], "--once" in argv[4:])
            elif cmd == "talk-to":
                rest = argv[4:]
                anon = "anon" in rest
                name = next((a for a in rest if a != "anon"), None)
                ok, said = check_talk_to(st, argv[2], argv[3], name, anon)
            else:
                ok, said = trainer_view(st, argv[2], int(argv[3]), argv[4] if len(argv) > 4 else None)
        except RuntimeError as e:
            ok, said = False, str(e)
        print(f"CHECK {'OK' if ok else 'FAILED'} {cmd}: {said}")
        return 0 if ok else 1
    if cmd == "machines":
        # R-910 G6 (7 Dec 2026): the gym's Busy machines on or off (owner_save_machine_setup, 0049), as the admin
        # panel's Busy machines page saves it: one machine ("QA Bench", 2 units, Barbell Bench Press). Only with it on
        # does the member's What my gym can see show "Share which machines I use".
        on = len(argv) > 2 and argv[2] == "on"
        machines = [{"id": "qa_bench", "name": "QA Bench", "units": 2, "ex": ["barbell_bench_press"]}] if on else []
        try:
            got = xj.rpc("owner_save_machine_setup", {"p_key": xj.load(slot)["key"], "p_enabled": on,
                                                      "p_machines": machines}) or {}
        except RuntimeError as e:
            print(f"MACHINES FAILED: {e}")
            return 1
        ok = bool(got.get("enabled")) == on
        print(f"MACHINES {'OK' if ok else 'FAILED'}: Busy machines {'on' if got.get('enabled') else 'off'}")
        return 0 if ok else 1
    if cmd == "sign-out":
        return xj.main(["sign-out", slot])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
