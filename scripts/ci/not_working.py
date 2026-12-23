#!/usr/bin/env python3
"""R-1099 faster-release-check D13: what is not working in a version, in plain words, BEFORE the tag.

The owner says "release". Then this list goes to him: each real app bug and each red test nobody can explain, with what
a person sees, the phone, who and how many, since when, and a pick (go or stop) with its reason. Faulty tests and cloud
faults are one line together. An empty list = the release goes on. A list with an item = the tag message needs his line

    Go with known problems <version> [<short code of the list>]: "<his words>" (<date time>)

(go_missing: phone_gate.py prints the line to copy, and refuses the tag without it). It counts for that version and that
list only; the Android and the iPhone check each have a list, so a tag may need two lines. It never opens a must-pass red.

  build(sha, soft, rows, today)  -> {"items": [...], "text": str}   phone_gate.py gives `soft`, its reds that do not block
  python3 scripts/ci/not_working.py [sha]                           prints the list from the newest finished rounds
  nightly.py report                                                 the same list, each morning at 08:00 IST

Sources: the red parts of the newest rounds with their rows in docs/qa/test-faults.jsonl, and every app bug there that
this version still has. A bug row without member_sees, phone or reach stops the list with its id (ListStopped), so
nothing is left out without a word.
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_not_working.py'
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

NOTHING = "Nothing is known to be broken in this version."
PHONES = {"default": "the standard Android test phone", "owner": "the Android test phone set up like yours",
          "iphone": "the iPhone", "journeys": "the Android phone and the gym's screen together"}
HEADINGS = {"sign_up": "signing up", "gym_join": "joining a gym", "workout": "doing a workout",
            "saved_data": "saved data and backup", "money": "paying", "member_and_desk": "the member and the gym desk",
            "gym_privacy": "gym privacy", "app_updates": "updating the app", "crashes": "crashes"}
# What no test has ever proven (must_pass.json "_not_proven_yet"): {name: (what he reads, the phone)}.
UNPROVEN = {"XJ8": ("No test has proven yet that the phone shows the right amount to pay the gym.",
                    "Android and iPhone, for a member who pays the gym"),
            "ios-update": ("No test has proven yet that an update of the iPhone app keeps a member's workouts.",
                           "the iPhone")}
GO_LINE = re.compile(r'^\s*Go with known problems\s+v?(\S+)\s+\[(\w+)\]\s*:\s*["\u201c]([^"\u201c\u201d]*)["\u201d]'
                     r'\s*\(([^)]*)\)\s*\.?\s*$', re.M)
# Words that are no go. "No problem" and "no issue" may stand beside a go.
NO_WORDS = re.compile(r"n['\u2019]t\b|\b(?:not|dont|cant|wont|stop|never|nope|hold|no(?!\s+(?:problem|issue|worr)))\b|^\s*wait\b",
                      re.I)
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
DATES = ((re.compile(r"\b(20\d\d)-(\d\d)-(\d\d)\b"), (1, 2, 3)),  # which group is the year, the month, the day
         (re.compile(r"\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(20\d\d)\b"), (3, 2, 1)),
         (re.compile(r"\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(20\d\d)\b"), (3, 1, 2)))


class ListStopped(ValueError):
    """The list cannot be made whole, so it must not be shown as whole."""


# ---------------------------------------------------------------- pure

def list_code(items):
    """PURE. The short code of a list: the same problems give the same code, whatever their words; a new one changes it."""
    return hashlib.sha256("\n".join(sorted(str(i["id"]) for i in items)).encode()).hexdigest()[:6]


def said_at(text):
    """PURE. '24 Dec 2026, 10:15 IST' (also 2026-12-24, Dec 24, 2026, am and pm; IST unless it says UTC), or None."""
    for rx, order in DATES:
        d = rx.search(text)
        if d:
            break
    else:
        return None
    t = re.search(r"\b(\d{1,2})[:.](\d\d)(?:[:.]\d\d)?\s*([ap]m)?", text[:d.start()] + " " + text[d.end():], re.I)
    try:
        y, mon, dd = (d.group(i) for i in order)
        mon = int(mon) if mon.isdigit() else MONTHS.index(mon[:3].lower()) + 1
        h, half = int(t.group(1)), (t.group(3) or "").lower()
        h = h % 12 + 12 * (half == "pm") if half else h
        return dt.datetime(int(y), mon, int(dd), h, int(t.group(2)),
                           tzinfo=dt.timezone.utc if re.search(r"\b(?:UTC|GMT)\b", text) else IST)
    except (AttributeError, ValueError):  # no time, or no such day
        return None


def go_problem(message, version, code, after, now):
    """PURE. None when the tag message has his go for this version and this list, else why not. after = when the last
    release was made. A second line, for the other phone's list, may stand beside it."""
    lines = GO_LINE.findall(message or "")
    mine = [(words, when) for v, c, words, when in lines if (v, c) == (version, code)]
    if not mine:
        return ("the line in the tag message is for another version or another list" if lines else
                "the tag message has no such line")
    for words, when in mine:
        at = said_at(when)
        why = ("his words are missing" if "<" in words or not re.search(r"[^\W\d_]{2,}", words) else
               "his words do not say go" if NO_WORDS.search(words) else
               "its date and time must look like 24 Dec 2026, 10:15 IST" if not at else
               "the date of the last release could not be read" if not after else
               "he said it before the last release" if at < after else
               "its time is in the future" if at > now + dt.timedelta(minutes=10) else None)
        if why:
            return why
    return None


def _now():
    return dt.datetime.now(IST)


def last_release(sha):
    """When the release before this one was tagged, or None."""
    import card_check
    import card_ready
    tag = card_check.last_release_tag_before_head(sha)
    at = card_ready.git("for-each-ref", "--format=%(creatordate:unix)", f"refs/tags/{tag}") if tag else ""
    return dt.datetime.fromtimestamp(int(at), IST) if at else None


def go_missing(sha, message, version, items):
    """None when the tag message has his go for this list, else the whole line to copy and why it is still needed."""
    code = list_code(items)
    why = go_problem(message, version, code, last_release(sha), _now())
    return why and f'Go with known problems {version} [{code}]: "<his words>" (date time) ({why})'


def _aliases(part):
    """The words a fault row may use for this part."""
    p = str(part or "").lower()
    if p == "journeys":
        return [r"journeys?", r"X?J\d+\w*"]
    if len(p) <= 2:
        return [rf"parts? {re.escape(p)}"]
    out = [re.escape(p)]
    if p.startswith("ios-"):
        import flows_to_check as ftc
        out = [re.escape(p) + r"(?:-[\w-]+)?"] + [re.escape(f[:-5]) for f in ftc.IOS_TRIAL.get(p, ())]
    return out


def rows_for(red, rows):
    """PURE. The fault rows of this red: the row has its run id and names its part (a row for another part of the same
    run says nothing about this one)."""
    pats = [re.compile(rf"(?<![\w-]){a}(?![\w-])", re.I) for a in _aliases(red.get("part"))]
    return [r for r in rows if red.get("run") in (r.get("runs") or [])
            and any(p.search(f"{r.get('signature') or ''} {r.get('what') or ''}") for p in pats)]


def day(text, today):
    """PURE. '2026-12-22' -> '22 Dec 2026 (1 day)'."""
    try:
        d = dt.date.fromisoformat(str(text)[:10])
        t = today if isinstance(today, dt.date) else dt.date.fromisoformat(str(today)[:10])
    except ValueError:
        return "not known"
    n = (t - d).days
    return f"{d.day} {d.strftime('%b %Y')}" + (f" ({n} day{'' if n == 1 else 's'})" if n > 0 else "")


def must_names():
    """{must-pass name: heading} of scripts/ci/must_pass.json."""
    with open(os.path.join(HERE, "must_pass.json"), encoding="utf-8") as f:
        data = json.load(f)["headings"]
    out = {"journeys": "member_and_desk"}
    for head, kinds in data.items():
        for kind in ("android", "iphone"):
            out.update({n: head for n in kinds.get(kind, [])})
    return out


def not_proven():
    """must_pass.json "_not_proven_yet": {name: {heading, kind, why}}."""
    with open(os.path.join(HERE, "must_pass.json"), encoding="utf-8") as f:
        return json.load(f).get("_not_proven_yet") or {}


def part_name(part, must, root=ROOT):
    """What a part tests, in plain words: its must-pass heading, else the title of the card it is named after."""
    p = str(part or "").lower()
    if p in must:
        return HEADINGS.get(must[p], must[p].replace("_", " "))
    m = re.fullmatch(r"(?:u|uatr|ios-r)(\d{3,4})[a-z]*", p)
    if m:
        try:
            with open(os.path.join(root, "docs", "changes", f"R-{m.group(1)}.json"), encoding="utf-8") as f:
                title = str(json.load(f).get("title") or "").strip()
            if title:
                return title.rstrip(".")
        except (OSError, ValueError):  # quiet: the test's own name is said instead
            pass
    return f"no plain name yet, the test is called {part}"


def _bug(r, today):
    serious = r.get("serious") is True
    ready = re.fullmatch(r"[0-9a-f]{7,40}", str(r.get("fix") or ""))
    why = ("A member can lose data, money, access or privacy." if serious
           else "Nobody loses data, money, access or privacy.")
    if ready:
        why += " The fix is ready, but it is not in this version."
    return {"id": r.get("id"), "kind": "bug", "sees": str(r["member_sees"]).strip(), "phone": str(r["phone"]).strip(),
            "reach": str(r["reach"]).strip(), "since": day(r.get("date"), today), "pick": "stop" if serious else "go",
            "why": why, "serious": serious, "url": ""}


def _unknown(reds, row, must, today):
    part = reds[0].get("part")
    phones = sorted({PHONES.get(r.get("phone"), str(r.get("phone") or PHONES.get(r.get("platform"), ""))) for r in reds})
    if str(part).lower() in must:
        pick, why = "stop", "This must work before any release."
    elif row:
        pick, why = "go", "It was looked into and no app fault was found, and it is not one of the things that must work."
    else:
        pick, why = "stop", "Nobody has looked at this failed test yet. Look first, then decide."
    return {"id": (row or {}).get("id") or f"{part}", "kind": "unknown",
            "sees": f"Cause not known. The failed test is about: {part_name(part, must)}.", "phone": " and ".join(phones),
            "reach": "Not known until the cause is found.", "since": day((row or {}).get("date"), today) if row
            else "the newest test run", "pick": pick, "why": why, "serious": False,
            "url": reds[0].get("url") or ""}


def _unproven(name, entry):
    head = HEADINGS.get(entry.get("heading"), str(entry.get("heading")).replace("_", " "))
    sees, phone = UNPROVEN.get(name) or (f"No test has proven this yet: {head}.",
                                         PHONES.get(entry.get("kind"), "Android"))
    return {"id": f"not proven: {name}", "kind": "not_proven", "sees": sees, "phone": phone,
            "reach": "Not known. No fault was seen.", "since": "the first version", "pick": "go",
            "why": "Try it once by hand on a phone before you say go.", "serious": False, "url": ""}


def _count(n, one, many):
    return f"{n} {one if n == 1 else many}"


def build(sha, soft, rows, today):
    """{"items": [...], "text": what the owner reads}. soft = the red tests: [{"platform": "android"|"iphone", "phone",
    "part", "run", "url"}]. rows = the fault log. items holds only what needs his word (real app bugs, unknown causes,
    what no test has proven yet): no items = the release goes on. Raises ListStopped when a bug row cannot be said in plain words."""
    import card_ready
    import test_faults as tf
    bugs = [r for r in rows if card_ready.bug_in(r, sha)]
    bare = [f"{r.get('id')} ({', '.join(tf.missing_words(r))})" for r in bugs if tf.missing_words(r)]
    if bare:
        raise ListStopped("The list is not complete. These app bugs need plain words in docs/qa/test-faults.jsonl "
                          "first: " + "; ".join(bare))
    ids, must = {r.get("id") for r in bugs}, must_names()
    faulty, cloud, fixed, still, unknown = set(), set(), set(), set(), {}
    for red in soft or []:
        mine = rows_for(red, rows)
        key = (red.get("platform"), str(red.get("part")).lower())
        kinds = {r.get("verdict") for r in mine}
        if any(r.get("id") in ids for r in mine):
            continue  # said as its bug
        if not mine or "UNKNOWN" in kinds:
            unknown.setdefault(key, []).append((red, next((r for r in mine if r.get("verdict") == "UNKNOWN"), None)))
        elif "APP_BUG" in kinds:
            fixed.add(key)
        elif kinds == {"CLOUD"}:
            (still if key[1] == "anr" else cloud).add(red.get("url") if key[1] == "anr" else key)
        else:
            faulty.add(key)
    items = [_bug(r, today) for r in sorted(bugs, key=lambda r: (r.get("serious") is not True, str(r.get("date"))))]
    for pairs in unknown.values():
        # One phone's red with no row = not looked into, whatever the row of the other phone says.
        row = None if any(r is None for _red, r in pairs) else pairs[0][1]
        items.append(_unknown([red for red, _r in pairs], row, must, today))
    items += [_unproven(name, entry) for name, entry in not_proven().items()]
    return {"items": items, "text": _text(sha, items, len(faulty), len(cloud), len(fixed), sorted(still))}


def _text(sha, items, faulty, cloud, fixed, still=()):
    out = []
    if not items:
        out.append(NOTHING)
    else:
        out += [f"Known problems in this version ({str(sha)[:9]}): {len(items)}.", ""]
        for n, i in enumerate(items, 1):
            out += [f"{n}. {i['sees']}", f"   - Phone: {i['phone']}", f"   - Who and how many: {i['reach']}",
                    f"   - Since: {i['since']}", f"   - My pick: {i['pick']}. {i['why']}"]
            if i["url"]:
                out.append(f"   - The test run: {i['url']}")
            out.append("")
    tail = [_count(n, *w) for n, w in ((faulty, ("faulty test", "faulty tests")), (cloud, ("cloud fault", "cloud faults")))
            if n]
    if tail:
        out.append(f"Not a fault in the app: {' and '.join(tail)}.")
    if still:
        out.append("The app stopped responding in a test, because the cloud phone stood still. The release needs the "
                   f"same tests green after that: {', '.join(still)}")
    if fixed:
        out.append(f"Fixed in this version after the test ran: {_count(fixed, 'app fault', 'app faults')}.")
    if items:
        out.append("The release waits for your word: go or stop.")
    return "\n".join(out).strip()


# ---------------------------------------------------------------- the newest finished rounds (thin: only phone_gate's readers)

# Android: the end line of a part; only a piece without one is read by its flow lines ("PART UAT5 FAILED (file)").
RED_PART = {"android": (re.compile(r"\[qa\] (?:PART (?=[\w-]+ FAILED TWICE)|NO RETRY (?=[\w-]+:))([\w-]+)"),
                        re.compile(r"\[qa\] PART ([\w-]+) FAILED")),
            "iphone": (re.compile(r"- (?:FAILED|DID NOT RUN): ([a-z0-9-]+) \(step"),)}
TRIAL = re.compile(r"^iPhone trial only=([a-z0-9-]+)$")  # a night set of one name: its red is that name
PIECES = re.compile(r"^(?:device-qa|checks) \((.+)\)$")
ENDED = ("success", "failure", "timed_out", "startup_failure")


def reds_of(run, platform, phone, jobs, read_log):
    """The red parts of one finished round, as build() wants them. A piece that ended red and names no part is one red
    of its own, so it is never lost."""
    base = {"platform": platform, "phone": phone, "run": run["id"], "url": run.get("html_url") or ""}
    if phone == "journeys":
        return [] if run.get("conclusion") == "success" else [{**base, "part": "journeys"}]
    out, alone = [], TRIAL.match(run.get("display_title") or "")
    for j in jobs:
        m = PIECES.match(j.get("name") or "")
        if not m or j.get("conclusion") in ("success", "skipped"):
            continue
        log = read_log(j) or ""
        names = next((hits for hits in (set(p.findall(log)) for p in RED_PART[platform]) if hits), None)
        names = names or {alone.group(1) if alone else f"group {m.group(1)}"}
        out += [{**base, "part": p.lower()} for p in sorted(names)]
    if not out and run.get("conclusion") != "success":
        out.append({**base, "part": "whole round"})
    return out


def newest_rounds(sha, pg, is_ancestor):
    """[(platform, phone, run)] the newest finished round of each phone, of the journeys and of each iPhone night set on
    a commit of this version, and the names of the ones that have none."""
    import nightly
    out, none = [], []
    want = [(("iphone" if lane == "iphone" else "android"), lane, wf, lambda r, lane=lane: nightly.lane_of(r) == lane)
            for lane, _name, wf in nightly.LANES]
    want += [("iphone", f"the iPhone, night set {n}", nightly.IOS_WORKFLOW,
              lambda r, only=only: (r.get("display_title") or "") == f"iPhone trial only={only}")
             for n, only in enumerate(nightly.IOS_NIGHT, 1)]
    lists = {}
    for platform, phone, wf, mine in want:
        if wf not in lists:
            lists[wf] = [r for page in (1, 2) for r in pg.api(
                f"/repos/{pg.REPO}/actions/workflows/{wf}/runs?branch=main&status=completed&per_page=100&page={page}"
            ).get("workflow_runs", [])]
        ran = sorted((r for r in lists[wf] if r.get("conclusion") in ENDED and mine(r)),
                     key=lambda r: r.get("created_at") or "", reverse=True)
        run = next((r for r in ran if is_ancestor(r.get("head_sha"), sha)), None)
        if run:
            out.append((platform, phone, run))
        else:
            none.append(PHONES.get(phone, phone))
    return out, none


def list_now(sha, pg=None):
    """The list for `sha` from the newest finished rounds and origin/main's fault log: build()'s answer plus "read", one
    line that says which rounds it read. Raises when a source cannot be read: a short list must never look whole."""
    import card_ready
    import nightly
    import test_faults as tf
    pg = pg or nightly._setup()
    rows = tf.log_rows()
    if not rows:
        raise ListStopped("The fault log could not be read, so the list is not complete.")
    rounds, none = newest_rounds(sha, pg, card_ready.git_is_ancestor)
    soft = []
    for platform, phone, run in rounds:
        jobs = [] if phone == "journeys" or run.get("conclusion") == "success" else pg.run_jobs(run["id"])
        soft += reds_of(run, platform, "iphone" if platform == "iphone" else phone, jobs, pg.job_log_or_none)
    got = build(sha, soft, rows, tf.today_ist())
    got["read"] = ("Read from the newest finished test rounds: " + ", ".join(
        f"{PHONES.get(p, p)} ({nightly.ist(r.get('created_at'))}, version {str(r.get('head_sha'))[:9]})"
        for _pl, p, r in rounds) + ".") if rounds else "No finished test round was found."
    if none:
        got["read"] += " No finished round yet: " + ", ".join(none) + "."
    return got


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python prints as before
        pass
    import card_ready
    sha = card_ready.git("rev-parse", (argv[0] if argv else "origin/main") + "^{commit}")
    if not sha:
        print(f"{argv[0] if argv else 'origin/main'} is not a commit here: fetch it first")
        return 1
    try:
        got = list_now(sha)
    except ListStopped as e:
        print(e)
        return 1
    print(got["text"] + "\n\n" + got["read"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
