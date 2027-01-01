#!/usr/bin/env python3
"""R-1402 (openspec gym-feed, task 4.1), part ufeedreal: the gym and the gym mates of the Gym feed, ONLY on the phone test's own
small server.

  ready                          the app of this run points to the small server and it has file 0239 with the feed open; else exit 1
  people <full name> <10 digits> the run's shop gym (qa_gyms.py, slot "shop") gets this person on its list with a plan, the one phone
                                 in this gym is linked to that person (as the desk's yes does), and 5 made-up gym mates share with
                                 posts that show already (MATES), all with the app's own server functions
  mine <words>                   waits until the server has this for the phone: "off", "on photo", "on no photo"
  post <words>                   waits for the own newest post: "none", "waits", "shows", "kept"; prints KG=<its kg, as the app writes it>
  time                           the next of the times 10:00, 15:00 and 22:00 came: the own post that waits shows now
  mate <name> <words>            what the gym mate Asha R. gets from the server about the phone's person ("Priya S."): "nobody" (also
                                 while the own post waits for its time), "photo, 1 posts"
  numbers <n>                    the page of the phone's person, asked by Asha R.: the number of workouts over the chart
  likes <n> | reports <n> | blocks <n>   waits until the server has n of them from the phone's person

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
import offer_server as gym  # noqa: E402  (the person and the plan, as the panel saves them)
import own_server  # noqa: E402
import xj_server as xj  # noqa: E402  (rpc and the run's state files)

SLOT = "shop"
BENCH = "Barbell Bench Press\tbarbell_bench_press\tw\tu20x10,60x8,65x6"
SQUAT = "Barbell Squat\tbarbell_back_squat\tw\tu40x8,80x5,85x5"
PRESS = "Overhead Press\toverhead_press\tw\t35x8,35x7,35x6"
# id, name on the gym's list, number, posts: (days back, name, minutes, kg, records, muscles, exercises). The flow reads these numbers.
MATES = (
    ("asha", "Asha Rao", "9876500171", ((0, "Push 1", 58, 4250, 1, "chest:2,triceps:1", (BENCH, PRESS)),
                                        (2, "Legs 1", 61, 5100, 0, "quads:2,glutes:1", (SQUAT,)),
                                        (4, "Push 2", 49, 2800, 0, "chest:2", (BENCH,)))),
    ("rohan", "Rohan Das", "9876500172", ((0, "Legs 2", 64, 6200, 2, "quads:2", (SQUAT,)), (3, "Push 3", 52, 3000, 0, "chest:2", (BENCH, PRESS)))),
    ("meera", "Meera Iyer", "9876500173", ((1, "Shoulders", 40, 1900, 0, "shoulders:2", (PRESS,)),)),
    ("kabir", "Kabir Singh", "9876500174", ((1, "Chest day", 45, 2600, 0, "chest:2", (BENCH,)),)),
    ("dev", "Dev Patel", "9876500175", ((5, "Leg day", 55, 3300, 1, "quads:2", (SQUAT,)),)),
)


def key_of(mate):
    return "ufeed-" + mate


def item(mate, n, post, today):
    """PURE. One post as the app sends it (feedText.ts)."""
    back, name, minutes, kg, records, muscles, exercises = post
    day = (datetime.date.fromisoformat(today) - datetime.timedelta(days=back)).isoformat()
    return {"op": "put", "id": f"{mate}-{n}", "day": day, "name": name, "min": minutes, "kg": kg, "rec": records,
            "mus": muscles, "ex": "\n".join(exercises)}


def reps(exercises):
    """PURE. The reps of these lines without the warm-ups (u)."""
    return sum(int(s.split("x")[1]) for e in exercises for s in e.split("\t")[3].split(",") if not s.startswith("u"))


def numbers(posts, today):
    """PURE. The text that this person's phone sends for the numbers and the chart of the profile (feedAnswer.ts, sumFrom): 12 weeks.
    The weeks that touch the past 30 days hold only the posts, so the chart and the ranking say the same."""
    day = datetime.date.fromisoformat(today)
    monday = day - datetime.timedelta(days=day.weekday())
    weeks = []
    for i in range(11, -1, -1):
        start = monday - datetime.timedelta(days=7 * i)
        if start + datetime.timedelta(days=6) < day - datetime.timedelta(days=30):
            weeks.append((2 + i % 3, 110 + 50 * (i % 3), 9000 + 2500 * (i % 3), 260 + 90 * (i % 3)))
            continue
        mine = [p for p in posts if start <= day - datetime.timedelta(days=p[0]) <= start + datetime.timedelta(days=6)]
        weeks.append((len(mine), sum(p[2] for p in mine), sum(p[3] for p in mine), sum(reps(p[6]) for p in mine)))
    row = weeks if weeks[-1][0] else weeks[:-1]
    streak = next((n for n, w in enumerate(reversed(row)) if not w[0]), len(row))
    head = (sum(w[0] for w in weeks) + 40, streak, sum(p[4] for p in posts) + 6)
    return ";".join([",".join(map(str, head)), (monday - datetime.timedelta(days=77)).isoformat()] + [",".join(map(str, w)) for w in weeks])


def people(st, name, phone):
    today = xj.today_ist()
    if gym.desk(st, name, phone):
        return 1
    ms = int(time.time() * 1000)
    st = xj.load(SLOT)
    gym.push(st, [r for i, (mid, who, number, _posts) in enumerate(MATES)
                  for r in gym.person_records(st["gymId"], "uf-" + mid, who, number, today, ms + i)])
    for mid, who, number, posts in MATES:
        life.sql("""insert into public.gym_members(gym_id, name, phone, checkin_phone, phone_checked_at, key_hash, roster_id)
            values (:'gym'::uuid, :'who', '+91' || :'number', '+91' || :'number', now(), public._hash_key(:'key'), :'rid')""",
                 gym=st["gymId"], who=who, number=number, key=key_of(mid), rid="uf-" + mid)
        xj.rpc("member_feed_on", {"p_key": key_of(mid), "p_me": {"terms": "QA", "line": f"{who.split()[0]} likes heavy squats",
                                                              "sum": numbers(posts, today)}})
        # They have shared for some days: a post of a day before the switch would be too old.
        life.sql("""update public.gym_feed_people p set on_at = now() - interval '20 days' from public.gym_members m
            where m.member_id = p.member_id and m.gym_id = :'gym'::uuid and m.roster_id = :'rid'""", gym=st["gymId"], rid="uf-" + mid)
        done = (xj.rpc("member_feed_send", {"p_key": key_of(mid), "p_send": {
            "items": [item(mid, n, p, today) for n, p in enumerate(posts)]}}) or {}).get("done") or []
        if [d[1] for d in done] != ["ok"] * len(posts):
            print(f"CHECK FAILED the posts of {who}: {done}")
            return 1
    life.sql("update public.gym_feed_posts set show_at = now() - interval '1 minute' where gym_id = :'gym'::uuid", gym=st["gymId"])
    print(f"CHECK OK '{name}' is on the gym's list with a plan, the phone is linked, and {len(MATES)} gym mates share")
    return 0


# The phone's person: the one person of this gym that is not one of the made-up gym mates.
ME = "(select m.member_id from public.gym_members m where m.gym_id = :'gym'::uuid and m.roster_id = :'person' and m.left_at is null)"
MINE = f"""select coalesce((select 'on ' || case when p.photo is null then 'no photo' else 'photo' end || ', papers ' || p.terms_version
    from public.gym_feed_people p where p.member_id = {ME}), 'off')"""
POST = f"""select coalesce((select case when q.kept_at is not null then 'kept' when q.show_at > now() then 'waits' else 'shows' end
    from public.gym_feed_posts q where q.member_id = {ME} order by q.made_at desc limit 1), 'none')"""
# The next time of the feed comes NOW, not a minute ago: the newest numbers of a member count (_feed_sum_now), and the phone sent its
# numbers without this post only seconds before. With "a minute ago" those older numbers won, and the page said 0 workouts (TF-663).
TIME = f"""with x as (update public.gym_feed_posts set show_at = now()
    where member_id = {ME} and kept_at is null and show_at > now() returning 1) select count(*) from x"""
COUNTS = {
    "likes": f"select count(*) from public.gym_feed_likes where member_id = {ME}",
    "reports": f"select count(*) from public.gym_feed_reports where reporter = {ME}",
    "blocks": "select count(*) from public.gym_feed_blocks where by_gym = :'gym'::uuid and by_roster = :'person'",
}


def ask(st, text):
    return life.sql(text, gym=st["gymId"], person=st["person"])


def terms():
    """PURE but for the file. The version of the papers that the switch sends (joinTerms.ts)."""
    text = (ROOT / "apps/mobile/src/shop/joinTerms.ts").read_text(encoding="utf-8")
    return text.split("FEED_TERMS_VERSION = '", 1)[1].split("'", 1)[0]


def kg_words(kg):
    """PURE. 1240.0 as the app writes it: 1,240."""
    return f"{round(float(kg)):,}"


def seen_by_asha(answer, name):
    """PURE. What another member's own question gives about `name` ("Priya S.")."""
    who = [p for p in answer.get("people") or [] if p[1] == name]
    if not who:
        return "nobody"
    person = who[0]
    posts = [p for p in answer.get("posts") or [] if isinstance(p, dict) and p.get("p") == person[0]]
    return f"{'photo' if len(person) > 3 and person[3] is not None else 'no photo'}, {len(posts)} posts"


def workouts_seen(name, before={}):
    """The number of workouts on the page of `name`, as Asha R. gets it; "nobody" = she has no such person. A member may ask 60 times
    in 10 minutes: when the server says SLOW_DOWN, the answer before it stays, so the red line still names what was seen (TF-663)."""
    try:
        who = [p for p in (xj.rpc("member_feed", {"p_key": key_of("asha"), "p_ask": {}}) or {}).get("people") or [] if p[1] == name]
        page = xj.rpc("member_feed_person", {"p_key": key_of("asha"), "p_person": who[0][0], "p_ask": {}}) if who else None
    except RuntimeError as e:
        if "SLOW_DOWN" not in str(e):
            raise
        return before.get(name, "no answer, the server says SLOW_DOWN")
    before[name] = "nobody" if page is None else str(page.get("sum") or "no numbers").split(",")[0]
    return before[name]


def main(argv):
    what, given = (argv or [""])[0], argv[1:]
    if not life.on_own_server(json.loads((ROOT / own_server.APP).read_text(encoding="utf-8"))):
        print("REFUSED: this app does not point to the phone test's own small server (start the run with own_server=true)")
        return 1
    if what == "ready":
        return life.wait_for(lambda: life.sql("select public._feed_live()"), "t", "the Gym feed (0239) is on this server and open")
    if what == "people" and len(given) == 2 and life.ROBOT.fullmatch(given[1]):
        return people(xj.load(SLOT), *given)
    if what == "mine" and given in (["off"], ["on photo"], ["on no photo"]):
        want = given[0] if given[0] == "off" else f"{given[0]}, papers {terms()}"
        return life.wait_for(lambda: ask(xj.load(SLOT), MINE), want, "the switch on the server")
    if what == "post" and given in (["none"], ["waits"], ["shows"], ["kept"]):
        rc = life.wait_for(lambda: ask(xj.load(SLOT), POST), given[0], "the own newest post on the server")
        if rc == 0 and given[0] != "none":
            print("KG=" + kg_words(ask(xj.load(SLOT), f"select kg from public.gym_feed_posts where member_id = {ME} order by made_at desc limit 1")))
        return rc
    if what == "time" and not given:
        n = ask(xj.load(SLOT), TIME)
        print(f"CHECK OK the next time came for {n} post" if n == "1" else f"CHECK FAILED posts that waited: {n} (wanted 1)")
        return 0 if n == "1" else 1
    if what == "mate" and len(given) == 2:
        return life.wait_for(lambda: seen_by_asha(xj.rpc("member_feed", {"p_key": key_of("asha"), "p_ask": {}}) or {}, given[0]), given[1],
                             f"what Asha R. sees of {given[0]}")
    if what == "numbers" and len(given) == 1 and given[0].isdigit():
        return life.wait_for(lambda: workouts_seen("Priya S."), given[0], "the workouts on the own page, as Asha R. sees them")
    if what in COUNTS and len(given) == 1 and given[0].isdigit():
        return life.wait_for(lambda: ask(xj.load(SLOT), COUNTS[what]), given[0], f"{what} on the server")
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
