#!/usr/bin/env python3
"""R-1422, part u1422real: the gym's side of the Workout offer, ONLY on the phone test's own small server.

  ready                             the app of this run points to the small server and it has file 0234; else exit 1
  desk <full name> <10 digits>      the run's shop gym (qa_gyms.py, slot "shop") gets this person on its list with a plan of 30
                                    days, and the one phone in this gym is linked to that person (as the desk's yes does)
  offer <workouts> <window> <days>  the owner stops the running offer and starts this one, with the owner's own functions;
                                    prints UNTIL=<the last day that the app must show to a member who joins now>
  visit                             the desk marks this person's visit of this day
  yesterday                         the counted day, the joining and the last day move one day back (a new joining would show a later last day), and the old phone is quiet for 5 days (0240)
  verify <10 digits>                the member verifies this number on the NEW phone: the two entries become one, and the offer
                                    waits for "Join the offer" on it; prints UNTIL=<the first last day>
  count <workouts> <n>              waits until the server counts n workouts for this person in the offer of <workouts>

Every command stops when app.json names another server than scripts/ci/own_server.py: no live gym is ever touched."""
import datetime
import json
import sys
import time
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "scripts/ci"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import life_server as life  # noqa: E402  (the own-server lock and the small database)
import own_server  # noqa: E402
import xj_server as xj  # noqa: E402  (rpc and the run's state files)

SLOT = "shop"
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def until_words(joined, window):
    """PURE. The last day of the window as offerWords.ts writes it: "27 Feb", with the year when it is another year."""
    end = joined + datetime.timedelta(days=window - 1)
    return f"{end.day} {MONTHS[end.month - 1]}" + ("" if end.year == joined.year else f" {end.year}")


def person_records(gym, mid, name, phone, day, now_ms):
    """PURE. The list person and the plan, as the panel saves them."""
    end = (datetime.date.fromisoformat(day) + datetime.timedelta(days=29)).isoformat()
    return [
        {"k": "member", "id": mid, "d": {"id": mid, "gymId": gym, "fullName": name, "phone": "+91" + phone,
                                         "createdAt": now_ms, "joinedOn": day}},
        {"k": "membership", "id": mid + "-m", "d": {"id": mid + "-m", "gymId": gym, "memberId": mid, "planName": "QA Monthly",
                                                    "startsOn": day, "endsOn": end, "pricePaise": 0, "cancelled": False,
                                                    "createdAt": now_ms}},
    ]


def push(st, records):
    base = (xj.rpc("crm_pull", {"p_key": st["key"], "p_since": 0}) or {}).get("version")
    return xj.rpc("crm_push", {"p_key": st["key"], "p_base": base, "p_records": records, "p_push_id": str(uuid.uuid4())})


def desk(st, name, phone):
    mid = "of-" + uuid.uuid4().hex[:12]
    push(st, person_records(st["gymId"], mid, name, phone, xj.today_ist(), int(time.time() * 1000)))
    linked = life.sql("""with x as (update public.gym_members set checkin_phone = '+91' || :'phone', phone = '+91' || :'phone',
        phone_checked_at = now(), roster_id = :'mid' where gym_id = :'gym'::uuid and left_at is null returning 1)
        select count(*) from x""", phone=phone, mid=mid, gym=st["gymId"])
    if linked != "1":
        print(f"CHECK FAILED the phone in the gym: {linked} (wanted 1)")
        return 1
    xj.save(SLOT, {**st, "person": mid})
    print(f"CHECK OK '{name}' is on the gym's list with a plan, and the phone is linked")
    return 0


def offer(st, workouts, window, days):
    if st.get("offer"):
        xj.rpc("owner_stop_offer", {"p_key": st["key"], "p_offer": st["offer"]})
    day = datetime.date.fromisoformat(xj.today_ist())
    got = xj.rpc("owner_save_offer", {"p_key": st["key"], "p_offer": {
        "title": "Workout offer", "workouts": workouts, "windowDays": window, "rewardDays": days,
        "joinUntil": (day + datetime.timedelta(days=30)).isoformat(), "autoGive": True}}) or {}
    said = (got.get("workouts"), got.get("windowDays"), got.get("rewardDays"))
    if said != (workouts, window, days) or not got.get("open"):
        print(f"CHECK FAILED the offer: {said}, open {got.get('open')} (wanted {(workouts, window, days)})")
        return 1
    xj.save(SLOT, {**st, "offer": got["id"]})
    print(f"CHECK OK the offer runs: {workouts} workouts, {window} days, {days} extra days")
    print(f"UNTIL={until_words(day, window)}")
    return 0


def visit(st):
    vid = "ov-" + uuid.uuid4().hex[:12]
    push(st, [{"k": "visit", "id": vid, "d": {"id": vid, "gymId": st["gymId"], "memberId": st["person"],
                                               "visitedOn": xj.today_ist(), "checkedInAt": int(time.time() * 1000), "source": "desk"}}])
    print("CHECK OK the desk marked the visit")
    return 0


def yesterday(st):
    moved = life.sql("""with a as (update public.offer_days set day = day - 1 where offer_id = :'offer'::uuid and roster_id = :'person' returning 1),
        b as (update public.offer_members set joined_on = joined_on - 1, window_ends_on = window_ends_on - 1 where offer_id = :'offer'::uuid and roster_id = :'person' returning 1),
        c as (update public.gym_members set joined_at = joined_at - interval '5 days', last_seen = now() - interval '5 days'
               where gym_id = :'gym'::uuid and left_at is null returning 1)
        select (select count(*) from a) || ' day, ' || (select count(*) from b) || ' member, ' || (select count(*) from c) || ' phone'""",
        offer=st["offer"], person=st["person"], gym=st["gymId"])
    if moved != "1 day, 1 member, 1 phone":
        print(f"CHECK FAILED one day back: {moved}")
        return 1
    print("CHECK OK the first workout was yesterday, and the old phone is quiet")
    return 0


def verify(st, phone):
    life.sql("""with x as (update public.gym_members set checkin_phone = '+91' || :'phone', phone = '+91' || :'phone', phone_checked_at = now()
        where gym_id = :'gym'::uuid and left_at is null and roster_id is null returning 1) select count(*) from x""", phone=phone, gym=st["gymId"])
    said = life.sql("""select (select count(*) from public.gym_members where gym_id = :'gym'::uuid and left_at is null) || ' phone, waits for the tap: '
        || (new_phone_at is not null) || '|' || window_ends_on from public.offer_members where offer_id = :'offer'::uuid and roster_id = :'person'""",
        gym=st["gymId"], offer=st["offer"], person=st["person"])
    got, _, last = said.partition("|")
    if got != "1 phone, waits for the tap: true":
        print(f"CHECK FAILED the new phone: {said}")
        return 1
    print("CHECK OK the two entries are one, and the offer waits for the tap on the new phone")
    day = datetime.date.fromisoformat(xj.today_ist())
    print(f"UNTIL={until_words(day, (datetime.date.fromisoformat(last) - day).days + 1)}")
    return 0


def count(st, workouts, n):
    return life.wait_for(lambda: life.sql("""select o.workouts || ' workouts, counted ' || (select count(*) from public.offer_days d
        where d.offer_id = o.offer_id and d.roster_id = :'person') from public.gym_offers o where o.offer_id = :'offer'::uuid""",
        person=st["person"], offer=st["offer"]), f"{workouts} workouts, counted {n}", "the count on the server")


def main(argv):
    what, given = (argv or [""])[0], argv[1:]
    if not life.on_own_server(json.loads((ROOT / own_server.APP).read_text(encoding="utf-8"))):
        print("REFUSED: this app does not point to the phone test's own small server (start the run with own_server=true)")
        return 1
    if what == "ready":
        return life.wait_for(lambda: life.sql("""select count(*) from pg_constraint where conname = 'gym_offers_workouts_check'
            and pg_get_constraintdef(oid) like '%60%'"""), "1", "the free offer numbers (0234) are on this server")
    numbers = [int(x) for x in given if x.isdigit()] if what in ("offer", "count") else []
    if what == "desk" and len(given) == 2 and life.ROBOT.fullmatch(given[1]):
        return desk(xj.load(SLOT), *given)
    if what == "offer" and len(numbers) == len(given) == 3:
        return offer(xj.load(SLOT), *numbers)
    if what == "visit" and not given:
        return visit(xj.load(SLOT))
    if what == "yesterday" and not given:
        return yesterday(xj.load(SLOT))
    if what == "verify" and len(given) == 1 and life.ROBOT.fullmatch(given[0]):
        return verify(xj.load(SLOT), *given)
    if what == "count" and len(numbers) == len(given) == 2:
        return count(xj.load(SLOT), *numbers)
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
