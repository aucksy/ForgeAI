#!/usr/bin/env python3
"""Owner inbox page (owner decision 17 Oct 2026, docs/OWNER-INBOX.md #15, option A).

Builds ONE self-contained HTML page from docs/OWNER-INBOX.md: the open decisions on top, then every
entry, each tagged with the chat it came from, with a chat picker and a status filter. A session
publishes it as a private page in the owner's Claude account (Artifact tool, same file path each
time so the link stays the same) after every inbox update. The .md file stays the source of truth.

#16 (17 Oct 2026): every open question carries its choices (`**Decide:**` + `- A: ...` lines in the
.md). On the page the owner taps a choice, adds a note if he likes, and presses Send: the page saves
the answer INTO ITSELF (the `artifact` capability publishes a new version: only the owner can, the
page is private), which wakes the Claude session watching it. A session acting on it moves the answer
into the .md ("**DECIDED ...**") and rebuilds the page, which clears the sent answer.
The page can rebuild itself because it carries its own template (TPL) next to its data (DATA).

#17 (18 Oct 2026): every entry has "Mark as read" and a reply box; option questions take a comment
without a pick; "Waiting for you" shows only what is unread or still unanswered. Read state lives in
the .md as a `**READ (date)**` line; the page keeps the owner's new taps in DATA.read until a session
moves them into the .md with --absorb (run on the saved page BEFORE every rebuild, or they are lost).

#21 (18 Oct 2026): a Feature backlog view (the .md's "## Feature backlog" section: "### <group>" headings
with "| Feature | Status | Details |" tables), each feature with its own comment box (saved into the page
as DATA.notes, printed by --absorb like answers); "Waiting for you" counts decisions only, and the
entries not read yet have their own "To read" list and filter.

R-81 (22 Oct 2026): every feature not built yet has "Move to" (Planned / Waiting for you / Idea / Not
doing). A move is saved into the page as DATA.moves and shows at once; --absorb writes it into the
feature's Status cell in the .md (his move wins). Planned = Claude may build it; Waiting for you = needs him.

R-84 (23 Oct 2026): a phone-first page. A short sticky bar with "Go to # or search" (a number jumps, words
search entries, backlog and Claude's tasks) and five tabs with counts: Home (what waits for him, what changed
since his last visit on that phone, new answers, what Claude is doing), Waiting for you, Questions & answers,
Feature backlog (status pills + group picker), Claude's tasks (Doing / Blocked / To do / Done). Cards show the
title and one line; the long answer is drawn only when opened. A link ending in #51 opens at #51.

R-96 (24 Oct 2026): every pending item (an open question or task of his, a feature not built, a task of mine not
done) has Impact and Effort (High / Medium / Low) in the .md's "## Priority" table. Pending cards show both, and
a Sort picker on the four list tabs orders them: Best first (the default), Biggest impact, Quickest, Original order.
A build prints any pending item with no rating, and any rating row that matches nothing.

Usage: owner_inbox_page.py <output.html> [<inbox.md>]
       owner_inbox_page.py --absorb <saved-page.html> [<inbox.md>]
         writes the page's read taps into the .md and prints the answers/replies it holds
"""
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INBOX = os.path.join(ROOT, "docs", "OWNER-INBOX.md")

ENTRY_RE = re.compile(r"^## (\d+)\. (.+?) — (.+)$", re.M)
BACKLOG_RE = re.compile(r"^## Feature backlog[^\n]*\n(.*?)^---[ \t]*$", re.M | re.S)
# A backlog row's status, as the page colours it.
BACKLOG_KIND = {"live": "done", "next release": "built", "waiting for you": "waiting", "planned": "planned", "idea": "idea", "not doing": "no"}
# R-31 (owner, 18 Oct 2026): a task waiting on HIM ("**Your task:** ...") shows under "Waiting for you"
# until he taps "I've done it" (saved into the page, moved into the .md as "**TASK DONE (when)**").
TASK_RE = re.compile(r"^\*\*Your task:\*\* (.+)$", re.M)
TASK_DONE_RE = re.compile(r"^\*\*TASK DONE \(([^)\n]*)\)\*\*[ \t]*(?:\r?\n|$)", re.M)
READ_RE = re.compile(r"^\*\*READ \([^)\n]*\)\*\*[ \t]*(?:\r?\n|$)", re.M)


def status_kind(status):
    s = status.upper()
    if "WAITING" in s:
        return "waiting"
    if "NOT RELEASED" in s:
        return "built"
    if s.startswith("BUILT") or s.startswith("DONE"):
        return "done"
    if "PLANNED" in s:
        return "planned"
    if "RESEARCHING" in s or "BUILDING" in s:
        return "working"
    return "answered"


MONTHS = {m: i for i, m in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1)}


def day_of(said, entry_date):
    """'29 Oct' or '29 Oct 2026, 12:01 am' -> '2026-10-29'; the year comes from the entry's date when left out."""
    em = re.search(r"(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})", entry_date)
    m = re.search(r"(\d{1,2}) ([A-Za-z]{3})[a-z]*(?: (\d{4}))?", said)
    if not m or m.group(2).lower() not in MONTHS:
        m = em
    if not m or m.group(2).lower() not in MONTHS:
        return ""
    month = MONTHS[m.group(2).lower()]
    year = int(m.group(3)) if m.group(3) else int(em.group(3)) if em else 0
    if not m.group(3) and em and month < MONTHS.get(em.group(2).lower(), month):
        year += 1  # a December entry answered in January
    return "%04d-%02d-%02d" % (year, month, int(m.group(1)))


def thread_of(body, entry_date):
    """R-172 (owner, 29 Oct 2026): a question he replied to is a thread. replies = his follow-ups, answered = my
    answer comes after his last one, last = the day of his last follow-up (for sorting)."""
    replies = list(re.finditer(r"^\*\*YOUR REPLY \(([^)\n]*)\)", body, re.M))
    if not replies:
        return None
    last = replies[-1]
    after = body[last.end():].split(chr(10), 1)
    answered = len(after) > 1 and bool(after[1].strip())  # anything I wrote under his last follow-up
    return {"replies": len(replies), "answered": answered, "last": day_of(last.group(1), entry_date)}


def parse(text):
    """{decisions: [[#, decision, pick]], entries: [{num, title, date, chat, chatUrl, status, kind, body}]}"""
    decisions = []
    m = re.search(r"^## Waiting for your decision.*?\n(.*?)^---", text, re.M | re.S)
    if m:
        for line in m.group(1).splitlines():
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if len(cells) == 3 and cells[0].isdigit():
                decisions.append(cells)
    entries = []
    heads = list(ENTRY_RE.finditer(text))
    for i, h in enumerate(heads):
        end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
        body = text[h.end():end].strip("\n")
        chat, chat_url = "Unknown chat", ""
        cm = re.search(r"^\*\*Chat:\*\* (.+)$", body, re.M)
        if cm:
            raw = cm.group(1).strip()
            um = re.search(r"\s+—\s+(https://\S+)$", raw)
            if um:
                chat_url = um.group(1)
                raw = raw[: um.start()].strip()
            chat = raw
            body = body[: cm.start()] + body[cm.end() + 1:]
        sm = re.search(r"^\*\*Status:\*\* (.+)$", body, re.M)
        status = sm.group(1).strip() if sm else ""
        if sm:
            body = body[: sm.start()] + body[sm.end() + 1:]
        rm = READ_RE.search(body)
        if rm:
            body = body[: rm.start()] + body[rm.end():]
        tasks = [t.strip() for t in TASK_RE.findall(body)]
        body = TASK_RE.sub("", body)
        td = TASK_DONE_RE.search(body)
        if td:
            body = body[: td.start()] + body[td.end():]
        decides = []
        # R-83 (owner, 23 Oct 2026): a question added AFTER an entry's last "**DECIDED" line is a new,
        # open question (#49 got its follow-up hidden); only the ones before it are answered.
        last_decided = max((m.start() for m in re.finditer(r"^\*\*DECIDED", body, re.M)), default=-1)
        for dm in re.finditer(r"^\*\*Decide:\*\* (.+)\n((?:- [A-Z]: .+\n?)+)", body, re.M):
            if dm.start() < last_decided:
                continue
            opts = []
            for om in re.finditer(r"^- ([A-Z]): (.+)$", dm.group(2), re.M):
                said = om.group(2).strip()
                rec = said.endswith("(recommended)")
                opts.append({"key": om.group(1), "text": said[: -len("(recommended)")].strip() if rec else said, "rec": rec})
            decides.append({"q": dm.group(1).strip(), "opts": opts})
        body = re.sub(r"^\*\*Decide:\*\* .+\n(?:- [A-Z]: .+\n?)+", "", body, flags=re.M)
        entries.append({
            "num": int(h.group(1)),
            "decides": decides,
            "title": h.group(2).strip(),
            "date": h.group(3).strip(),
            "chat": chat,
            "chatUrl": chat_url,
            "status": status,
            "kind": status_kind(status),
            "read": bool(rm),
            "tasks": tasks,
            "taskDone": td.group(1) if td else "",
            "thread": thread_of(body, h.group(3).strip()),
            "body": body.strip(),
        })
    backlog, mine, prio = parse_backlog(text), parse_mine(text), parse_priority(text)
    for e in entries:
        e["prio"] = prio.get("#%d" % e["num"])
    for f in backlog:
        f["prio"] = prio.get("Feature: " + f["name"])
    for t in mine:
        t["prio"] = prio.get("Task: " + t["task"])
    return {"decisions": decisions, "entries": entries, "backlog": backlog, "mine": mine, "ratings": parse_ratings(text), "scores": parse_scores(text), "accounts": parse_accounts(text)}


ACCOUNTS_RE = re.compile(r"^## Accounts map[^\n]*\n(.*?)(?=^## |^---[ \t]*$|\Z)", re.M | re.S)


def parse_accounts(text):
    """R-393 (owner, 7 Nov 2026): the permanent "Accounts map" on Home: which login owns each outside service.
    {intro, rows: [{service, what, login, move}]} from the .md's "## Accounts map" table (empty without one)."""
    m = ACCOUNTS_RE.search(text)
    if not m:
        return {"intro": "", "rows": []}
    intro, rows = [], []
    for line in m.group(1).splitlines():
        s = line.strip()
        if not s.startswith("|"):
            if s:
                intro.append(s)
            continue
        cells = [c.strip() for c in s.strip("|").split("|")]
        if len(cells) != 4 or cells[0] in ("Service", "") or set(cells[0]) <= set("-: "):
            continue
        rows.append({"service": cells[0], "what": cells[1], "login": cells[2], "move": cells[3]})
    return {"intro": " ".join(intro), "rows": rows}


RATINGS_HEAD = "## Feature ratings"
RATINGS_RE = re.compile(r"^## Feature ratings[^\n]*\n(.*?)(?=^## |\Z)", re.M | re.S)


def parse_ratings(text):
    """R-176: his 1-5 Convenience and Value ratings: {feature id: {c, v, at}} from the ## Feature ratings table."""
    m = RATINGS_RE.search(text)
    out = {}
    for line in (m.group(1).splitlines() if m else []):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 5 and cells[2].isdigit() and cells[3].isdigit():
            out[cells[0]] = {"c": int(cells[2]), "v": int(cells[3]), "at": cells[4]}
    return out


def write_ratings(text, ratings):
    """Merge the page's ratings into the .md table (its own section just above ## Feature backlog)."""
    if not ratings:
        return text
    cur = parse_ratings(text)
    for fid, r in ratings.items():
        if r and r.get("c") and r.get("v"):
            cur[fid] = {"c": int(r["c"]), "v": int(r["v"]), "at": str(r.get("at") or "")}
    names = {f["id"]: f["name"] for f in parse_backlog(text)}
    rows = ["| Feature id | Feature | Convenience | Value | Rated |", "|---|---|---|---|---|"]
    rows += ["| %s | %s | %d | %d | %s |" % (k, names.get(k, "?").replace("|", "/"), r["c"], r["v"], r["at"]) for k, r in sorted(cur.items())]
    nl = "\n"
    section = (RATINGS_HEAD + nl + "His ratings from the tracker's \"Rate features\" module (R-176), 1-5 each: Convenience = how much "
               "easier it makes the user's day; Value = how much a buyer cares. Used to pick the top features and hooks for marketing."
               + nl + nl + nl.join(rows) + nl + nl)
    m = RATINGS_RE.search(text)
    if m:
        return text[: m.start()] + section + text[m.end():]
    i = text.index(nl + "## Feature backlog") + 1
    return text[:i] + section + text[i:]


SCORES_HEAD = "## Your scores"
SCORES_RE = re.compile(r"^## Your scores[^\n]*\n(.*?)(?=^## |\Z)", re.M | re.S)


def parse_scores(text):
    """R-216: his 1-10 scores: {item id: {s, at}} from the ## Your scores table (id = feature id or "t:<task slug>")."""
    m = SCORES_RE.search(text)
    out = {}
    for line in (m.group(1).splitlines() if m else []):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 4 and cells[2].isdigit() and 1 <= int(cells[2]) <= 10:
            out[cells[0]] = {"s": int(cells[2]), "at": cells[3]}
    return out


def write_scores(text, scores):
    """Merge the page's scores into the .md table (its own section just above ## Feature backlog). s 0 = cleared."""
    if not scores:
        return text
    cur = parse_scores(text)
    for k, v in scores.items():
        n = int((v or {}).get("s") or 0)
        if 1 <= n <= 10:
            cur[k] = {"s": n, "at": str(v.get("at") or "")}
        else:
            cur.pop(k, None)
    names = {f["id"]: ("F%d " % f["num"] if f.get("num") else "") + f["name"] for f in parse_backlog(text)}
    names.update({t["id"]: ("T%d " % t["num"] if t.get("num") else "") + t["task"] for t in parse_mine(text)})
    rows = ["| Item id | Item | Score | Scored |", "|---|---|---|---|"]
    rows += ["| %s | %s | %d | %s |" % (k, names.get(k, "?").replace("|", "/"), r["s"], r["at"]) for k, r in sorted(cur.items(), key=lambda kv: (-kv[1]["s"], kv[0]))]
    nl = "\n"
    section = (SCORES_HEAD + nl + "His 1-10 scores from the tracker's \"Your score\" drop-down (R-216). Claude builds 9-10 first, then 7-8, "
               "then the rest; unscored items come after those scored 7 or more." + nl + nl + nl.join(rows) + nl + nl)
    m = SCORES_RE.search(text)
    if m:
        return text[: m.start()] + section + text[m.end():]
    i = text.index(nl + "## Feature backlog") + 1
    return text[:i] + section + text[i:]


def top_scored(text):
    """R-216: open items he scored, highest first: [(score, label)]."""
    data = parse(text)
    sc = data["scores"]
    out = [(sc[f["id"]]["s"], "F%s %s" % (f.get("num") or "?", f["name"])) for f in data["backlog"] if f["id"] in sc and f["kind"] not in ("done", "built", "no")]
    out += [(sc[t["id"]]["s"], "T%s %s" % (t.get("num") or "?", t["task"])) for t in data["mine"] if t["id"] in sc and not t["done"]]
    return sorted(out, key=lambda x: -x[0])


PRIO_LEVELS = ("High", "Medium", "Low")


def parse_priority(text):
    """R-96 (owner, 24 Oct 2026): {item: [impact, effort]} from "## Priority" (| Item | Impact | Effort |, each
    High / Medium / Low). An item is "#50", "Feature: <backlog name>" or "Task: <Claude's task>"."""
    m = re.search(r"^## Priority[^\n]*\n(.*?)^---[ \t]*$", text, re.M | re.S)
    out = {}
    for line in (m.group(1).splitlines() if m else []):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if line.strip().startswith("|") and len(cells) == 3 and cells[1] in PRIO_LEVELS and cells[2] in PRIO_LEVELS:
            out[cells[0]] = [cells[1], cells[2]]
    return out


def priority_gaps(data, text):
    """R-96: pending items with no rating, and rating rows that match nothing (a renamed or removed item)."""
    missing = []
    for e in data["entries"]:
        if (e["decides"] or (e["tasks"] and not e["taskDone"])) and not e["prio"]:
            missing.append("#%d" % e["num"])
    missing += ["Feature: " + f["name"] for f in data["backlog"] if f["kind"] not in ("done", "built", "no") and not f["prio"]]
    missing += ["Task: " + t["task"] for t in data["mine"] if not t["done"] and not t["prio"]]
    known = {"#%d" % e["num"] for e in data["entries"]} | {"Feature: " + f["name"] for f in data["backlog"]} | {"Task: " + t["task"] for t in data["mine"]}
    stale = [k for k in parse_priority(text) if k not in known]
    return missing, stale


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60]


def parse_mine(text):
    """R-33 (owner, 19 Oct 2026): [{task, status, details, done}] from "## Claude's tasks"
    (| Task | Status | Details |; Status Done / Doing / To do / Blocked)."""
    m = MINE_RE.search(text)
    out = []
    for line in (m.group(1).splitlines() if m else []):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not line.strip().startswith("|") or len(cells) != 3 or cells[0] in ("Task", "") or set(cells[0]) <= set("-: "):
            continue
        num, task = split_tid(cells[0])
        out.append({"task": task, "num": num, "id": "t:" + slug(task), "status": cells[1], "details": cells[2], "done": cells[1].lower().startswith("done")})
    return out


# R-216 (owner, 29 Oct 2026): every task carries a fixed ID too, "T12 Task" in its Task cell (like F12 on features).
TID_RE = re.compile(r"^T(\d+)\s+(.+)$")
MINE_RE = re.compile(r"^## Claude's tasks[^\n]*\n(.*?)^---[ \t]*$", re.M | re.S)


def split_tid(cell):
    m = TID_RE.match(cell)
    return (int(m.group(1)), m.group(2).strip()) if m else (None, cell)


def ensure_tids(text):
    """Give every task row without an ID the next free T-number, in file order. Returns (text, how many added)."""
    m = MINE_RE.search(text)
    if not m:
        return text, 0
    lines = m.group(1).split("\n")
    rows = []
    for k, line in enumerate(lines):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not line.strip().startswith("|") or len(cells) != 3 or cells[0] in ("Task", "") or set(cells[0]) <= set("-: "):
            continue
        rows.append((k, cells))
    nxt = max([split_tid(c[0])[0] or 0 for _, c in rows] + [0]) + 1
    added = 0
    for k, cells in rows:
        if split_tid(cells[0])[0] is None:
            cells[0] = "T%d %s" % (nxt, cells[0])
            nxt += 1
            added += 1
            lines[k] = "| " + " | ".join(cells) + " |"
    if not added:
        return text, 0
    return text[: m.start(1)] + "\n".join(lines) + text[m.end(1):], added


# R-214 (owner, 29 Oct 2026): every feature carries a fixed ID, "F12 Name" in its Feature cell. The ID never
# changes when the row moves or is renamed; the name without it stays the key for moves, notes and ratings.
FID_RE = re.compile(r"^F(\d+)\s+(.+)$")


def split_fid(cell):
    """("F12 Workout logging") -> (12, "Workout logging"); a cell without an ID -> (None, cell)."""
    m = FID_RE.match(cell)
    return (int(m.group(1)), m.group(2).strip()) if m else (None, cell)


def ensure_fids(text):
    """Give every backlog row without an ID the next free one, in file order. Returns (text, how many added)."""
    m = BACKLOG_RE.search(text)
    if not m:
        return text, 0
    lines = m.group(1).split("\n")
    rows = []
    for k, line in enumerate(lines):
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not line.strip().startswith("|") or len(cells) not in (3, 4) or cells[0] in ("Feature", "") or set(cells[0]) <= set("-: "):
            continue
        rows.append((k, cells))
    nxt = max([split_fid(c[0])[0] or 0 for _, c in rows] + [0]) + 1
    added = 0
    for k, cells in rows:
        if split_fid(cells[0])[0] is None:
            cells[0] = "F%d %s" % (nxt, cells[0])
            nxt += 1
            added += 1
            lines[k] = "| " + " | ".join(cells) + " |"
    if not added:
        return text, 0
    return text[: m.start(1)] + "\n".join(lines) + text[m.end(1):], added


def parse_backlog(text):
    """[{id, num, group, name, status, kind, details, how}] from the "## Feature backlog" section ([] without one).
    R-52 (owner, 22 Oct 2026): an optional 4th cell, "How it will work", for features not built yet."""
    m = BACKLOG_RE.search(text)
    if not m:
        return []
    items, group, seen = [], "Other", set()
    for line in m.group(1).splitlines():
        hm = re.match(r"^### (.+)$", line)
        if hm:
            group = hm.group(1).strip()
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not line.strip().startswith("|") or len(cells) not in (3, 4) or cells[0] in ("Feature", "") or set(cells[0]) <= set("-: "):
            continue
        num, name = split_fid(cells[0])
        fid = slug(group) + "/" + slug(name)
        if fid in seen:
            continue
        seen.add(fid)
        # Owner, 28 Nov 2026: a row whose Details start with "[Fix]" is a fix to something built, not a new
        # feature; the page shows a "Fix" tag. The marker sits in Details so the row's id (from its name) stays.
        fm = re.match(r"^\[fix\]\s*", cells[2], re.I)
        items.append({"id": fid, "num": num, "group": group, "name": name, "status": cells[1],
                      "fix": bool(fm), "kind": BACKLOG_KIND.get(cells[1].lower(), "idea"),
                      "details": cells[2][fm.end():] if fm else cells[2],
                      "how": cells[3] if len(cells) == 4 else ""})
    return items


REVIEW = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "review-approval.json")


def load_review(path=REVIEW):
    """Owner, 30 Nov 2026: the "Review approval" tab. Items Claude decided, his comment and his Approve per item."""
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {"items": [], "order_html": "", "approvals": {}}


ARCHIVE = os.path.join(os.path.dirname(REVIEW), "review-approval-archive.json")


def load_archive(path=ARCHIVE):
    """R-889 (owner, 4 Dec 2026): seen, approved and decided cards leave the tab but stay in history. Number, title, why."""
    try:
        with open(path, encoding="utf-8") as f:
            items = json.load(f).get("items") or []
    except FileNotFoundError:
        return []
    return [{"num": a.get("num"), "title": a.get("title", ""), "why": a.get("archived", "")} for a in items]


def absorb_review(data, path=REVIEW):
    """Write the page's approvals (comment, ok, at) into docs/review-approval.json; return the ones that changed."""
    page = data.get("approvals") or {}
    if not page or not os.path.exists(path):
        return {}
    rv = load_review(path)
    old = rv.get("approvals") or {}
    changed = {k: v for k, v in page.items() if old.get(k) != v}
    if changed:
        old.update(page)
        rv["approvals"] = old
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            json.dump(rv, f, ensure_ascii=False, indent=1)
            f.write("\n")
    return changed


ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FAMILY_KEY = re.compile(r"^[A-D]-\d+$")  # audit problem groups are A-01, D-24...; his finds are O-07, F251
FIX_STATE = {"in progress": "doing", "waits for answers": "waiting", "to fix": "todo"}


PLAN_PART = {"panel": "admin", "hq": "hq", "phone": "phone", "watch": "watch", "web": "web", "server": "server"}
PARTS = ("phone", "watch", "admin", "hq", "web", "server")
GRADES = ("S1", "S2", "S3", "S4", "none")


def _inbox_titles(*paths):
    """His closed finds (O-07, F251) carry no title in the fix list; take their words from his inbox rows
    (F rows) and his observations list (O rows: | O-07 | area | text | status |). Value: (title, area)."""
    out = {}
    text = ""
    for path in paths:
        try:
            text += open(path, encoding="utf-8").read() + "\n"
        except (OSError, TypeError):
            pass
    for line in text.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 2:
            continue
        m = re.match(r"^(O-\d+|F\d+)\b\s*(.*)$", cells[0])
        if not m or m.group(1) in out:
            continue
        is_obs = not m.group(2) and m.group(1).startswith("O-") and len(cells) > 3
        title = m.group(2) or (cells[2] if is_obs else "")
        if title:
            out[m.group(1)] = (re.sub(r"[*`]", "", title).strip(), cells[1] if is_obs else "")
    return out


def _guess_part(text):
    t = (text or "").lower()
    if "watch" in t:
        return "watch"
    if re.search(r"\bhq\b|headquarters", t):
        return "hq"
    if re.search(r"admin|panel|desk|gym owner", t):
        return "admin"
    if "website" in t:
        return "web"
    return "phone"


def fix_status(root=ROOT, md_path=None):
    """R-776 (owner, 1 Dec 2026): totals for 'Overall fix status', read from the fix list at every build.
    docs/system-map/FIX-QUEUE.json (scripts/audit/fix_queue.py) holds every open item and the closed ones;
    FIX-PLAN.json holds every audit problem group (family). Never typed by hand. {} when a file is missing.
    Also counts by part of the product and by how serious, and lists every item for the tappable numbers."""
    sm = os.path.join(root, "docs", "system-map")
    try:
        with open(os.path.join(sm, "FIX-QUEUE.json"), encoding="utf-8") as f:
            q = json.load(f)
        with open(os.path.join(sm, "FIX-PLAN.json"), encoding="utf-8") as f:
            plan = json.load(f)
    except (OSError, ValueError):
        return {}
    fams = {x.get("id") for x in plan.get("full") or []}
    groups = {g.get("id"): g for g in plan.get("groups") or []}
    fams |= set(groups)
    zero = lambda: {"fixed": 0, "doing": 0, "waiting": 0, "todo": 0}  # noqa: E731
    fam, other = zero(), zero()
    surf = {s: {"doing": 0, "waiting": 0, "todo": 0} for s in ("phone", "watch")}
    s1 = s2 = 0
    open_fams = set()
    items = []
    for it in q.get("items") or []:
        st = FIX_STATE.get(it.get("state"), "todo")
        key = str(it.get("key") or "")
        is_fam = it.get("kind") == "family"
        (fam if is_fam else other)[st] += 1
        if is_fam:
            open_fams.add(key)
            s1 += it.get("severity") == "S1"
            s2 += it.get("severity") == "S2"
        if it.get("surface") in surf:
            surf[it["surface"]][st] += 1
        part = PLAN_PART.get((groups.get(key) or {}).get("surface")) if is_fam else None
        if not part:
            part = "hq" if it.get("screen") == "hq" else (it.get("surface") or "phone")
        items.append({"k": key, "t": str(it.get("title") or "")[:140], "s": part,
                      "v": it.get("severity") or "", "st": st})
    families = (plan.get("counts") or {}).get("families") or len(fams)
    fam["fixed"] = max(0, families - sum(fam.values()))
    titles = _inbox_titles(md_path, os.path.join(root, "docs", "OWNER-OBSERVATIONS.md"))
    # A row closed as "Not MettleUp" was never a fix (a note about another app): it counts nowhere.
    closed = [str(c.get("key") or "") for c in q.get("closed") or [] if "not mettleup" not in str(c.get("why") or "").lower()]
    other["fixed"] = sum(1 for k in closed if not FAMILY_KEY.match(k))
    for gid in sorted(fams - open_fams):
        g = groups.get(gid) or {}
        items.append({"k": gid, "t": str(g.get("cause") or "")[:140], "s": PLAN_PART.get(g.get("surface"), "phone"),
                      "v": g.get("worst") or "", "st": "fixed"})
    for k in closed:
        if FAMILY_KEY.match(k):
            continue
        t, area = titles.get(k, ("", ""))
        items.append({"k": k, "t": t[:140], "s": _guess_part(area + " " + t), "v": "", "st": "fixed"})
    by_part = {p: zero() for p in PARTS}
    by_grade = {g: zero() for g in GRADES}
    for i in items:
        by_part.setdefault(i["s"], zero())[i["st"]] += 1
        by_grade[i["v"] if i["v"] in by_grade else "none"][i["st"]] += 1
    return {"made": q.get("made") or "", "findings": (plan.get("counts") or {}).get("findings") or 0,
            "families": families, "fam": fam, "other": other, "s1": s1, "s2": s2,
            "phone": surf["phone"], "watch": surf["watch"], "surf": by_part, "sev": by_grade, "items": items}


def build(md_path=INBOX, review_path=REVIEW, fix_root=ROOT):
    data = parse(open(md_path, encoding="utf-8").read())
    now = datetime.now(timezone.utc)
    data["updated"] = now.strftime("%d %b %Y, %H:%M UTC")
    data["updatedIso"] = now.strftime("%Y-%m-%dT%H:%M:%SZ")  # R-84: the page shows it in the reader's own time
    ist = now + timedelta(hours=5, minutes=30)  # owner, 3 Dec 2026: "last updated" at the top, India time
    data["updatedIst"] = ist.strftime("%d %b %Y, ") + ist.strftime("%I:%M %p").lstrip("0").lower() + " IST"
    data["answers"] = {}
    data["read"] = {}
    data["notes"] = {}
    data["moves"] = {}
    rv = load_review(review_path)
    data["review"] = rv.get("items") or []
    data["reviewOrder"] = rv.get("order_html") or ""
    data["reviewArchive"] = load_archive(os.path.join(os.path.dirname(os.path.abspath(review_path)), "review-approval-archive.json"))
    data["approvals"] = rv.get("approvals") or {}
    data["fixStatus"] = fix_status(fix_root, md_path)
    return fill(TEMPLATE, data)


def page_data(html):
    """DATA of a saved page (its `const DATA = {...};` line; the template copy keeps only the marker)."""
    m = re.search(r"^const DATA = (.*);$", html, re.M)
    if not m:
        raise ValueError("no DATA line in the saved page")
    return json.loads(m.group(1))


def set_read(text, num, when):
    """Entry #num gets `**READ (when, via the page)**` after its Status line, or loses it (when=None)."""
    heads = list(ENTRY_RE.finditer(text))
    for i, h in enumerate(heads):
        if int(h.group(1)) != num:
            continue
        end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
        block = READ_RE.sub("", text[h.end():end])
        if when:
            anchor = re.search(r"^\*\*Status:\*\* .*\n", block, re.M) or re.search(r"^\*\*Chat:\*\* .*\n", block, re.M)
            pos = anchor.end() if anchor else block.find("\n") + 1
            if pos <= 0:  # a heading at the very end of the file, with no newline after it
                block, pos = block + "\n", len(block) + 1
            block = block[:pos] + "**READ (" + when + ", via the page)**\n" + block[pos:]
        return text[: h.end()] + block + text[end:]
    return text


def set_task_done(text, num, when):
    """Entry #num gets `**TASK DONE (when, via the page)**` after its Status line, or loses it (when=None)."""
    heads = list(ENTRY_RE.finditer(text))
    for i, h in enumerate(heads):
        if int(h.group(1)) != num:
            continue
        end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
        block = TASK_DONE_RE.sub("", text[h.end():end])
        if when:
            anchor = re.search(r"^\*\*Status:\*\* .*\n", block, re.M) or re.search(r"^\*\*Chat:\*\* .*\n", block, re.M)
            pos = anchor.end() if anchor else block.find("\n") + 1
            if pos <= 0:  # a heading at the very end of the file, with no newline after it
                block, pos = block + "\n", len(block) + 1
            block = block[:pos] + "**TASK DONE (" + when + ", via the page)**\n" + block[pos:]
        return text[: h.end()] + block + text[end:]
    return text


def rename_chats(text, names):
    """R-28: every `**Chat:** <old>` line (its link kept) gets the owner's new name from the page."""
    def one(m):
        raw, link = m.group(1).strip(), ""
        um = re.search(r"\s+—\s+(https://\S+)$", raw)
        if um:
            raw, link = raw[: um.start()].strip(), " — " + um.group(1)
        new = names.get(raw)
        return "**Chat:** " + (new.strip() if isinstance(new, str) and new.strip() else raw) + link
    return re.sub(r"^\*\*Chat:\*\* (.+)$", one, text, flags=re.M)


MOVE_TO = ("Planned", "Waiting for you", "Idea", "Not doing")


def move_features(text, moves):
    """R-81: each moved feature's Status cell in "## Feature backlog" becomes the owner's pick.
    Returns (text, moves written). A move to an unknown status, or of a feature no longer there, is skipped."""
    m = BACKLOG_RE.search(text)
    if not m or not moves:
        return text, []
    lines, group, done = m.group(1).split("\n"), "Other", []
    for k, line in enumerate(lines):
        hm = re.match(r"^### (.+)$", line)
        if hm:
            group = hm.group(1).strip()
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not line.strip().startswith("|") or len(cells) not in (3, 4):
            continue
        mv = moves.get(slug(group) + "/" + slug(split_fid(cells[0])[1]))
        if not mv or mv.get("to") not in MOVE_TO or cells[1] == mv["to"]:
            continue
        cells[1] = mv["to"]
        lines[k] = "| " + " | ".join(cells) + " |"
        done.append((group, cells[0], mv["to"]))
    return text[: m.start(1)] + "\n".join(lines) + text[m.end(1):], done


def absorb(saved_html, md_path=INBOX):
    """Move the page's read taps into the .md; return the answers/replies the page holds (to act on)."""
    data = page_data(saved_html)
    with open(md_path, encoding="utf-8") as f:
        text = f.read()
    read = data.get("read") or {}
    answers = data.get("answers") or {}
    for num, when in read.items():
        text = set_read(text, int(num), str(when) if when else None)
    # Sending an answer or a reply counts as read on the page; keep it so after the rebuild.
    for num, a in answers.items():
        if num not in read:
            text = set_read(text, int(num), str(a.get("at") or "sent"))
    text = rename_chats(text, data.get("chatNames") or {})
    for num, when in (data.get("done") or {}).items():
        text = set_task_done(text, int(num), str(when) if when else None)
    text, _ = move_features(text, data.get("moves") or {})
    text = write_ratings(text, data.get("ratings") or {})
    text, _ = ensure_fids(text)
    text, _ = ensure_tids(text)
    text = write_scores(text, data.get("scores") or {})
    with open(md_path, "w", encoding="utf-8") as f:
        f.write(text)
    return answers


def enc(value):
    """JSON safe inside <script>: the page's own rebuild (fill in the template's JS) does the same."""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def fill(tpl, data):
    # One pass over the template only, so a token inside the filled-in text is never replaced again.
    return re.sub(r"__TPL__|__DATA__", lambda m: enc(tpl) if m.group(0) == "__TPL__" else enc(data), tpl)


TEMPLATE = r"""<title>Project Tracker</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&family=JetBrains+Mono:wght@500;700&display=swap">
<style>
/* R-84 (owner, 23 Oct 2026): a phone-first tracker. A short sticky bar (title, "Go to # or search", five tabs with
   their counts); Home says what waits and what changed; cards show the title and one line first, the rest folded. */
:root {
  --bg: #f4f5f7; --surface: #ffffff; --sunk: #eef0f3; --ink: #1b1f27; --muted: #59616f; --line: #dde1e8; --line-strong: #c4cad4;
  --accent: #b0451a; --on-accent: #ffffff; --accent-soft: #fcebe1;
  --wait: #8f5400; --wait-bg: #fff1d6; --built: #1d5fa8; --built-bg: #e2eefc;
  --done: #23733f; --done-bg: #e0f3e6; --plain: #4b5262; --plain-bg: #eceef2;
  --shadow: 0 1px 2px rgba(20, 24, 33, 0.05), 0 6px 18px -8px rgba(20, 24, 33, 0.12);
  --f-display: "Bricolage Grotesque", "Segoe UI", system-ui, sans-serif;
  --f-body: "Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif;
  --f-mono: "JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, monospace;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --bg: #121419; --surface: #1b1e25; --sunk: #16181e; --ink: #e9ebf0; --muted: #a0a7b5; --line: #2c313b; --line-strong: #3d4350;
  --accent: #f08a4b; --on-accent: #1b1208; --accent-soft: #3a2418;
  --wait: #f2c36b; --wait-bg: #3a2c10; --built: #8fbaf2; --built-bg: #16283f;
  --done: #7fd39b; --done-bg: #13301e; --plain: #b9bfcc; --plain-bg: #262a33;
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.35); color-scheme: dark; } }
:root[data-theme="dark"] {
  --bg: #121419; --surface: #1b1e25; --sunk: #16181e; --ink: #e9ebf0; --muted: #a0a7b5; --line: #2c313b; --line-strong: #3d4350;
  --accent: #f08a4b; --on-accent: #1b1208; --accent-soft: #3a2418;
  --wait: #f2c36b; --wait-bg: #3a2c10; --built: #8fbaf2; --built-bg: #16283f;
  --done: #7fd39b; --done-bg: #13301e; --plain: #b9bfcc; --plain-bg: #262a33;
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.35); color-scheme: dark; }
body { background: var(--bg); color: var(--ink); font-family: var(--f-body); font-size: 16px; line-height: 1.5; -webkit-text-size-adjust: 100%; }
body::before { content: ""; position: fixed; inset: 0 0 auto; height: env(safe-area-inset-top, 0px); z-index: 10; background: var(--surface); }
::selection { background: var(--accent-soft); color: var(--ink); }
input, textarea { caret-color: var(--accent); }
.wrap { max-width: 760px; margin: 0 auto; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); box-sizing: border-box; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
a { color: var(--accent); text-underline-offset: 2px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
article:focus, .feat:focus { outline: none; }

/* The sticky bar: about 130 px on a phone (it was 340). */
header.bar { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 5; background: var(--surface); border-bottom: 1px solid var(--line); }
header.bar .wrap { padding-top: 10px; }
.toprow { display: flex; align-items: center; gap: 10px; }
h1 { font-family: var(--f-display); font-weight: 700; font-size: 1.2rem; letter-spacing: -0.01em; line-height: 1.1; margin: 0; flex: none; }
h1 span { color: var(--accent); }
.find { display: flex; gap: 6px; flex: 1; min-width: 0; margin: 0; }
.find input { flex: 1; min-width: 0; height: 44px; box-sizing: border-box; font: inherit; color: var(--ink); background: var(--sunk); border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; }
.find input::placeholder { color: var(--muted); opacity: 1; }
.findmsg { margin: 6px 0 0; font-size: 0.88rem; color: var(--wait); }
.findmsg:empty { display: none; }
.updtop { margin: 2px 0 0; font-size: 0.82rem; opacity: 0.8; }
.tabs { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); margin-top: 6px; }
.tab .l { overflow-wrap: anywhere; }
.tab { font: inherit; background: none; border: 0; border-bottom: 3px solid transparent; color: var(--muted); cursor: pointer; min-height: 54px; padding: 4px 2px 5px; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 1px; text-align: center; font-size: 0.74rem; line-height: 1.15; }
.tab .n { font-family: var(--f-mono); font-weight: 700; font-size: 0.98rem; line-height: 1.3; color: var(--ink); font-variant-numeric: tabular-nums; min-height: 1.3em; display: flex; align-items: center; }
.tab .n.hot { color: var(--accent); }
.tab .n svg { width: 18px; height: 18px; }
.tab[aria-pressed="true"] { color: var(--ink); border-bottom-color: var(--accent); font-weight: 700; }
.tab:hover { color: var(--ink); }

main .wrap { padding-block: 16px 64px; }
.chatbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px; }
.chatbar[hidden] { display: none; }
.chatbar label { font-size: 0.85rem; color: var(--muted); }
select { font: inherit; font-size: 1rem; color: var(--ink); background: var(--surface); border: 1px solid var(--line-strong); border-radius: 10px; padding: 0 10px; min-height: 44px; max-width: 100%; min-width: 0; }
.renamebox { display: flex; flex-direction: column; gap: 8px; margin-bottom: 14px; padding: 12px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
.renamebox[hidden] { display: none; }
.renamebox input { font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--line-strong); border-radius: 10px; padding: 10px 12px; width: 100%; box-sizing: border-box; }

h2 { font-family: var(--f-display); font-weight: 700; font-size: 1.3rem; line-height: 1.2; margin: 0; text-wrap: balance; }
.tabhead { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
.hint { margin: 6px 0 0; font-size: 0.92rem; color: var(--muted); max-width: 62ch; }
.grp { display: flex; align-items: baseline; gap: 8px; font-family: var(--f-display); font-weight: 600; font-size: 1.05rem; margin: 26px 0 10px; scroll-margin-top: calc(var(--hdr, 130px) + 12px); }
.cnt { font-family: var(--f-mono); font-size: 0.85rem; font-weight: 500; color: var(--muted); font-variant-numeric: tabular-nums; }
.stack { display: flex; flex-direction: column; gap: 10px; }

/* Entry cards: number + title + tags first; the long answer folded. */
article { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px 14px 12px; min-width: 0; box-shadow: var(--shadow); scroll-margin-top: calc(var(--hdr, 130px) + 12px); }
article.is-open { border-color: var(--line-strong); }
.ch { display: grid; grid-template-columns: 2.9em 1fr; gap: 8px; align-items: start; }
.num { font-family: var(--f-mono); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--accent); font-size: 0.95rem; padding-top: 1px; }
/* Owner, 30 Nov 2026: "Review approval". The item bodies come from the old Fix Approvals page; every rule is
   scoped under .rvbody so none of them can restyle the rest of the tracker. */
.rv { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px; min-width: 0; box-shadow: var(--shadow); scroll-margin-top: calc(var(--hdr, 130px) + 12px); }
.rvlist { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
.rvsec { font-family: var(--f-display); font-size: 1.05rem; margin: 18px 0 0; }
.fixst { margin-top: 12px; padding: 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); }
.fixst h3 { margin: 0 0 6px; }
.fixbar { height: 10px; border-radius: 6px; background: var(--sunk); overflow: hidden; margin-top: 10px; }
.fixbar span { display: block; height: 100%; background: var(--done); }
.fixpct { margin: 6px 0 10px; font-weight: 800; }
.fixtab { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.fixtab { table-layout: fixed; }
.fixtab th, .fixtab td { padding: 6px 2px; border-top: 1px solid var(--line); text-align: center; vertical-align: middle; }
.fixtab th[scope="row"], .fixtab thead th:first-child { text-align: left; width: 34%; }
.fx0 { display: inline-block; min-width: 44px; text-align: center; color: var(--muted); }
.fixtab thead th { font-size: 0.85em; color: var(--muted); font-weight: 700; border-top: 0; }
.fxn { min-width: 44px; min-height: 40px; padding: 0 6px; text-align: center; border: 0; background: none; color: var(--built); font: inherit; font-weight: 800; text-decoration: underline; cursor: pointer; }
.fxh { margin: 14px 0 4px; }
.fxlink { min-height: 44px; margin-top: 8px; padding: 0 14px; border: 1px solid var(--line-strong); border-radius: 10px; background: var(--sunk); color: var(--ink); font: inherit; font-weight: 700; cursor: pointer; }
.fxul { margin: 4px 0; padding-left: 18px; }
.fxul li { margin: 6px 0; }
.fxk { font-family: var(--f-mono); font-weight: 700; }
.fxm { color: var(--muted); font-size: 0.9em; }
.rvnav { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
.rvjump { display: flex; flex-wrap: wrap; gap: 8px; }
.rvjump button { min-width: 44px; height: 44px; border-radius: 10px; font: inherit; font-weight: 800; cursor: pointer; border: 2px solid var(--line); color: var(--ink); background: var(--surface); }
.rvjump button.wait { border-color: var(--wait); color: var(--wait); background: var(--wait-bg); }
.rvjump button.said { border-color: var(--built); color: var(--built); background: var(--built-bg); }
.rvjump button.ok { color: var(--muted); border-color: var(--line); background: var(--surface); font-weight: 600; }
.rvjumpdone > summary { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border-radius: 10px; border: 2px solid var(--line); color: var(--muted); font-weight: 800; cursor: pointer; }
.rvjumpdone[open] > summary { margin-bottom: 10px; }
.rvdone { margin-top: 18px; }
.rvdone > summary { cursor: pointer; font-weight: 800; padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
.rv > summary { display: flex; gap: 10px; align-items: flex-start; }
.rv > summary .num { font-family: var(--f-mono); font-weight: 700; color: var(--accent); flex: none; min-width: 2ch; }
.rv > summary .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.rv > summary .chev { flex: none; width: 20px; height: 20px; color: var(--muted); transition: transform .15s; }
.rv[open] > summary .chev { transform: rotate(180deg); }
.rvtag { align-self: flex-start; font-size: 0.8rem; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: var(--wait-bg); color: var(--wait); }
.rvtag.ok { background: var(--done-bg); color: var(--done); }
.rvtag.said { background: var(--built-bg); color: var(--built); }
/* R-778: .rvbody dl is a two-column grid for old tables; the three parts must stay one column. */
.rvbody dl.rvbpf { margin: 0; display: flex; flex-direction: column; gap: 10px; }
.rvbody .rvbpf dt { font-weight: 800; font-size: 0.85rem; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
.rvbody .rvbpf dd { margin: 2px 0 0; }
.rvbody .rvbpf dd ul.rvul, ul.rvul { margin: 4px 0 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; }
.rvbody .rvbpf .rvser dt { color: var(--wait); }
.rvbody .rvbpf .rvyes { border-left: 4px solid var(--wait); padding-left: 10px; }
.rvbody .rvbpf .rvyes dt { color: var(--wait); }
.rvmore > summary { cursor: pointer; font-weight: 700; min-height: 44px; display: flex; align-items: center; color: var(--accent); }
.rvreply { margin: 0; padding: 10px 12px; border-radius: 10px; border-left: 4px solid var(--built); background: var(--built-bg); font-size: 0.95rem; white-space: pre-wrap; overflow-wrap: anywhere; }
.rvwas { font-size: 0.85rem; color: var(--muted); }
.rvnopic { margin: 0; padding: 10px 12px; border-radius: 10px; border: 1px dashed var(--line-strong); color: var(--muted); font-size: 0.92rem; }
.rvform { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
.rvform label { font-weight: 700; font-size: 0.92rem; }
.rvform .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.rvsaid { margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--sunk); font-size: 0.95rem; white-space: pre-wrap; overflow-wrap: anywhere; }
.rvbody { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; min-width: 0; overflow-wrap: anywhere; }
.rvbody p { margin: 0; }
.rvbody h3 { font-size: 1rem; margin: 6px 0 0; }
.rvbody .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: start; }
@media (max-width: 560px) { .rvbody .pair { grid-template-columns: 1fr; } }
.rvbody figure { margin: 0; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.rvbody figure img { width: 100%; border-radius: 12px; border: 1px solid var(--line); display: block; }
.rvbody figcaption { font-size: 0.85rem; font-weight: 700; }
.rvbody .lbl-mock { color: #7a218d; }
.rvbody .lbl-after { color: var(--done); }
.rvbody .scroll { overflow-x: auto; }
.rvbody table { border-collapse: collapse; width: 100%; font-size: 0.92rem; }
.rvbody th, .rvbody td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
.rvbody th { font-size: 0.78rem; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.rvbody dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 0; }
.rvbody dt { font-weight: 700; }
.rvbody dd { margin: 0; min-width: 0; }
.rvbody .view, .rvbody .fix { margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--accent-soft); }
.rvbody .fix { border-left: 4px solid var(--accent); }
.rvbody .note { color: var(--muted); font-size: 0.95rem; }
.rvbody .ph { border: 1px dashed var(--line-strong); border-radius: 12px; padding: 32px 12px; color: var(--muted); text-align: center; }
.rvbody ul { margin: 4px 0; padding-left: 20px; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) .rvbody .lbl-mock { color: #d39be0; } }
:root[data-theme="dark"] .rvbody .lbl-mock { color: #d39be0; }
article h3 { font-family: var(--f-display); font-weight: 600; font-size: 1.04rem; line-height: 1.3; margin: 0; text-wrap: pretty; overflow-wrap: anywhere; }
.meta { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; margin: 6px 0 0; font-size: 0.8rem; color: var(--muted); }
.meta a { color: var(--muted); }
.statusline { margin: 6px 0 0; font-size: 0.86rem; color: var(--muted); }
.gist { margin: 8px 0 0; font-size: 0.95rem; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
article:has(.fpanel.full:not([hidden])) .gist { display: none; }
.readbtn { min-height: 40px; padding: 0 12px; font-size: 0.88rem; align-self: center; }
article .fbar { margin-top: 6px; }
article .fpanel.full { padding-top: 2px; }
.cb { min-width: 0; }
.status { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; border-radius: 6px; padding: 2px 7px; white-space: nowrap; }
.k-waiting, .k-blocked { color: var(--wait); background: var(--wait-bg); }
.k-built { color: var(--built); background: var(--built-bg); }
.k-done { color: var(--done); background: var(--done-bg); }
.k-doing { color: var(--accent); background: var(--accent-soft); }
.k-planned, .k-answered, .k-working, .k-idea, .k-no, .k-todo { color: var(--plain); background: var(--plain-bg); }
.k-no { text-decoration: line-through; }
.tag { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.02em; border-radius: 6px; padding: 2px 8px; white-space: nowrap; }
.tag.act { color: var(--on-accent); background: var(--accent); }
.tag.new { color: var(--accent); background: var(--accent-soft); }
.tag.fix { color: var(--wait); background: var(--wait-bg); }
details > summary { cursor: pointer; list-style: none; }
details > summary::-webkit-details-marker { display: none; }
.donebox > summary, .morelist > summary { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; color: var(--accent); font-size: 0.92rem; font-weight: 700; }
.chev { width: 16px; height: 16px; flex: none; transition: transform 0.18s ease-out; }
details[open] > summary .chev, button[aria-expanded="true"] .chev { transform: rotate(180deg); }
.body { margin-top: 2px; min-width: 0; overflow-wrap: anywhere; font-size: 0.97rem; }
.body p, .body ul, .body ol, .body blockquote { margin: 0 0 10px; }
.body ul, .body ol { padding-left: 1.3em; }
.body li { margin-bottom: 4px; }
.body blockquote { border-left: 1px solid var(--line-strong); padding-left: 12px; color: var(--muted); }
.body code { font-family: var(--f-mono); font-size: 0.84em; background: var(--plain-bg); border-radius: 4px; padding: 1px 4px; }
.body table { border-collapse: collapse; font-size: 0.88rem; font-variant-numeric: tabular-nums; }
.tablebox { overflow-x: auto; margin-bottom: 10px; }
.body th, .body td { border: 1px solid var(--line); padding: 6px 8px; text-align: left; vertical-align: top; }
a.goto { font-family: var(--f-mono); font-size: 0.92em; }
.latest { margin: 8px 0 10px; padding: 10px 12px 2px; border-left: 4px solid var(--accent); border-radius: 10px; background: var(--accent-soft); }
/* R-176: the feature-rating module in Waiting for you. */
.ratebox > summary { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; color: var(--accent); font-size: 0.92rem; font-weight: 700; }
.rcard { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 12px 12px 10px; margin-bottom: 8px; min-width: 0; }
.rdet { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.rrow { display: flex; align-items: center; gap: 5px; margin-top: 8px; }
.rlbl { flex: 0 0 6.2em; font-size: 0.8rem; color: var(--muted); }
.r5 { flex: 1 1 0; min-width: 36px; max-width: 54px; min-height: 40px; font: inherit; font-weight: 700; color: var(--ink); background: var(--surface); border: 1px solid var(--line-strong); border-radius: 10px; cursor: pointer; padding: 0; }
.r5[aria-pressed="true"] { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
.rtop { margin-top: 10px; padding: 10px 12px; border-radius: 12px; background: var(--sunk); }
.rtoph { margin: 0 0 4px; font-weight: 700; }
.rtop ol { margin: 0; padding-left: 1.3em; }
.rsc { font-size: 0.8rem; color: var(--muted); white-space: nowrap; }
.rhide { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; font-size: 0.9rem; }
.rhide input { width: 18px; height: 18px; accent-color: var(--accent); }
.latestlbl { margin: 0 0 6px !important; font-size: 0.74rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--accent); }

/* Answering: big rows to tap, Claude's pick marked, then Send. */
.form { margin-top: 12px; display: flex; flex-direction: column; gap: 12px; padding: 12px; border-radius: 12px; background: var(--sunk); }
fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
legend { font-weight: 700; margin-bottom: 6px; padding: 0; }
.opt { display: grid; grid-template-columns: 22px 1.2em 1fr; gap: 8px; align-items: start; min-height: 44px; box-sizing: border-box; padding: 11px 12px; border: 1px solid var(--line-strong); border-radius: 10px; background: var(--surface); cursor: pointer; overflow-wrap: anywhere; }
.opt:hover { border-color: var(--accent); }
.opt.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
.opt input { width: 20px; height: 20px; margin: 1px 0 0; accent-color: var(--accent); }
.opt:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.key { font-family: var(--f-mono); font-weight: 700; color: var(--accent); }
.rec { display: inline-block; font-style: normal; font-size: 0.72rem; font-weight: 700; color: var(--done); background: var(--done-bg); border-radius: 5px; padding: 1px 6px; margin-left: 4px; white-space: nowrap; }
.notelbl { font-size: 0.86rem; color: var(--muted); }
textarea { font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--line-strong); border-radius: 10px; padding: 10px 12px; width: 100%; box-sizing: border-box; resize: vertical; min-height: 60px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px 10px; align-items: center; }
.btn { font: inherit; font-weight: 700; color: var(--on-accent); background: var(--accent); border: 1px solid var(--accent); border-radius: 10px; min-height: 44px; padding: 0 16px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none; }
.btn:hover { filter: brightness(1.06); }
.btn.ghost { color: var(--accent); background: transparent; }
.btn.ghost:hover { background: var(--accent-soft); filter: none; }
.btn.quiet { color: var(--muted); border-color: var(--line-strong); font-weight: 400; }
.btn:disabled { opacity: 0.55; cursor: default; }
.btn[hidden] { display: none; }
.msg { font-size: 0.9rem; color: var(--muted); min-width: 0; }
.msg:empty { display: none; }
.sentbox { margin-top: 12px; padding: 12px; border-radius: 12px; background: var(--done-bg); color: var(--ink); }
.sentline { display: flex; align-items: center; gap: 6px; margin: 0; color: var(--done); font-weight: 700; }
.sentline svg { width: 18px; height: 18px; flex: none; }
.sentpicks { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.sentpicks b { font-family: var(--f-mono); color: var(--done); margin-right: 4px; }
.sentnote { margin: 8px 0 0; overflow-wrap: anywhere; }
.small { margin: 8px 0 0; font-size: 0.84rem; color: var(--muted); }
.sentbox .actions { margin-top: 8px; }
.taskbox { margin-top: 12px; padding: 12px; border-radius: 12px; background: var(--sunk); }
.taskbox.done { background: var(--done-bg); }
.taskbox .tl { margin: 0; font-weight: 700; }
.taskbox.done .tl { color: var(--done); }
.taskbox ol { margin: 8px 0 10px; padding-left: 1.3em; overflow-wrap: anywhere; }
.taskbox li { margin-bottom: 6px; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--f-mono); font-size: 0.8rem; margin: 6px 0 0; }

/* Lists of rows (Home, the question index, search results): one tap = jump. */
.rows { list-style: none; margin: 0; padding: 0; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; overflow: hidden; }
.rows li + li { border-top: 1px solid var(--line); }
.row { display: grid; grid-template-columns: 2.9em 1fr auto; gap: 8px; align-items: start; min-height: 44px; box-sizing: border-box; padding: 11px 12px; color: var(--ink); text-decoration: none; }
.row:hover { background: var(--sunk); }
.row .rn { font-family: var(--f-mono); font-weight: 700; color: var(--accent); font-variant-numeric: tabular-nums; }
.row .rb { min-width: 0; overflow-wrap: anywhere; }
.row .rt { display: block; }
.row .rs { display: block; margin-top: 3px; font-size: 0.85rem; color: var(--muted); }
.row .rs .status { font-size: 0.68rem; }
.row .go { width: 16px; height: 16px; color: var(--muted); margin-top: 3px; }
mark { background: var(--wait-bg); color: inherit; border-radius: 3px; padding: 0 1px; }
.qindex { margin-top: 14px; }
.qindex .rows { border-color: var(--accent-soft); }

/* Home */
.lead { font-family: var(--f-display); font-weight: 600; font-size: 1.35rem; line-height: 1.3; margin: 2px 0 12px; text-wrap: balance; }
.lead b { color: var(--accent); }
.home .grp { margin-top: 28px; }
.empty { padding: 14px; border: 1px dashed var(--line-strong); border-radius: 14px; color: var(--muted); }
.empty p { margin: 0; }
.empty p + p { margin-top: 4px; }
.empty b { color: var(--ink); }
.foot { margin: 28px 0 0; font-size: 0.84rem; color: var(--muted); }
.morelist { margin-top: 6px; }
.morelist .rows { margin-top: 6px; }

/* Feature backlog and Claude's tasks */
.filters { display: flex; flex-direction: column; gap: 10px; margin-top: 12px; }
.pills { display: flex; flex-wrap: wrap; gap: 6px; }
.pill { font: inherit; font-size: 0.85rem; min-height: 40px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line-strong); background: var(--surface); color: var(--ink); cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.pill b { font-family: var(--f-mono); font-size: 0.82rem; font-variant-numeric: tabular-nums; }
.pill .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.pill.k-waiting .dot { background: var(--wait); } .pill.k-planned .dot, .pill.k-idea .dot, .pill.k-no .dot { background: var(--plain); }
.pill.k-done .dot { background: var(--done); } .pill.k-built .dot { background: var(--built); }
.pill.k-waiting, .pill.k-planned, .pill.k-idea, .pill.k-no, .pill.k-done, .pill.k-built { background: var(--surface); color: var(--ink); text-decoration: none; }
.pills .pill[aria-pressed="true"] { background: var(--ink); color: var(--surface); border-color: var(--ink); }
.pills .pill[aria-pressed="true"] .dot { background: var(--surface); }
.selrow { display: flex; align-items: center; gap: 8px; }
.selrow label { font-size: 0.85rem; color: var(--muted); }
.legend { margin: 0; font-size: 0.88rem; color: var(--muted); }
.legend b { color: var(--ink); }
.feat { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px 6px; margin-bottom: 8px; min-width: 0; scroll-margin-top: calc(var(--hdr, 130px) + 12px); }
.feat.task { padding-bottom: 12px; }
.fh { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; justify-content: space-between; }
.fid { font-family: var(--f-mono); font-weight: 700; font-size: 0.86em; color: var(--accent); font-variant-numeric: tabular-nums; }
.feat .name { font-family: var(--f-body); font-weight: 700; font-size: 1rem; margin: 0; overflow-wrap: anywhere; min-width: 0; flex: 1 1 12em; }
.feat .det { margin: 4px 0 0; color: var(--muted); font-size: 0.92rem; overflow-wrap: anywhere; }
.feat .how { margin: 4px 0 6px; font-size: 0.93rem; overflow-wrap: anywhere; }
.feat .moved { margin: 6px 0 0; font-size: 0.84rem; color: var(--muted); }
.fbar { display: flex; flex-wrap: wrap; gap: 0 14px; margin-top: 2px; }
.fbtn { font: inherit; font-size: 0.9rem; font-weight: 700; color: var(--accent); background: none; border: 0; padding: 0; min-height: 44px; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
.fpanel { padding-bottom: 8px; }
.fpanel[hidden] { display: none; }
.fpanel .form { margin-top: 2px; }
.waits { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 0; font-size: 0.86rem; color: var(--muted); align-items: center; }
.chipnum { display: inline-flex; align-items: center; min-height: 36px; padding: 0 10px; border-radius: 999px; background: var(--wait-bg); color: var(--wait); font-weight: 700; text-decoration: none; }
.chipnum b { font-family: var(--f-mono); margin-right: 4px; }
/* R-96: Impact and Effort on pending items; high impact and low effort stand out. */
.pri { font-size: 0.72rem; font-weight: 700; border-radius: 6px; padding: 1px 7px; white-space: nowrap; color: var(--muted); border: 1px solid var(--line-strong); }
.pri.i3 { color: var(--accent); border-color: currentColor; }
.pri.e1 { color: var(--done); border-color: currentColor; }
.score { display: inline-flex; align-items: center; gap: 6px; font-size: 0.8rem; font-weight: 700; color: var(--muted); }
.score select { font: inherit; font-weight: 700; min-height: 36px; padding: 2px 6px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--surface); color: var(--ink); }
.score.top select { border-color: var(--accent); color: var(--accent); }
.score .msg { font-weight: 400; }
.pris { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; margin: 6px 0 0; font-size: 0.8rem; color: var(--muted); }
.sortbar { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; }

/* Finished items fold at the bottom of each tab (owner, 18 Oct). */
.donebox { margin-top: 24px; padding-top: 8px; border-top: 2px dashed var(--line); }
.donebox > summary { color: var(--muted); font-family: var(--f-display); font-size: 1rem; font-weight: 600; }
.donebox .stack { margin-top: 6px; }
.toast { position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); z-index: 20; max-width: calc(100% - 32px); box-sizing: border-box; padding: 12px 16px; border-radius: 12px; background: var(--ink); color: var(--surface); font-weight: 700; box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.4); }
.toast { display: flex; align-items: center; gap: 12px; left: 16px; right: 16px; transform: none; margin: 0 auto; width: fit-content; max-width: 560px; }
.toast[hidden] { display: none; }
.toastundo { flex: none; min-height: 44px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--surface); background: transparent; color: var(--surface); font: inherit; font-weight: 800; cursor: pointer; }
.toastundo[hidden] { display: none; }
article.flash, .feat.flash { box-shadow: 0 0 0 3px var(--accent); transition: box-shadow 0.6s ease-out; }
@media (min-width: 640px) { h1 { font-size: 1.45rem; } .tab { font-size: 0.82rem; } .cb { margin-left: calc(2.9em + 8px); } }
@media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto !important; transition: none !important; } }
</style>

<header class="bar"><div class="wrap">
  <div class="toprow">
    <h1>Project <span>Tracker</span></h1>
    <p class="updtop" id="updtop"></p>
    <form class="find" id="findform" role="search" autocomplete="off">
      <label class="sr" for="find">Search everything, or type a number to go to it</label>
      <input id="find" type="search" enterkeyhint="go" maxlength="80" placeholder="Search or #51" aria-describedby="findmsg">
      <button class="btn" type="submit">Go</button>
    </form>
  </div>
  <p class="findmsg" id="findmsg" role="status" aria-live="polite"></p>
  <nav class="tabs" aria-label="Sections">
    <button class="tab" type="button" data-f="home" aria-pressed="false"><span class="n"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg></span><span class="l">Home</span></button>
    <button class="tab" type="button" data-f="waiting" aria-pressed="false"><span class="n"></span><span class="l">Waiting for you</span></button>
    <button class="tab" type="button" data-f="all" aria-pressed="false"><span class="n"></span><span class="l">Questions &amp; answers</span></button>
    <button class="tab" type="button" data-f="backlog" aria-pressed="false"><span class="n"></span><span class="l">Feature backlog</span></button>
    <button class="tab" type="button" data-f="mine" aria-pressed="false"><span class="n"></span><span class="l">Claude's tasks</span></button>
    <button class="tab" type="button" data-f="review" aria-pressed="false"><span class="n"></span><span class="l">Release approval</span></button>
  </nav>
</div></header>

<main><div class="wrap">
  <div class="chatbar" id="chatbar" hidden>
    <label for="chat">Chat</label>
    <select id="chat"></select>
    <button class="btn ghost quiet" id="rename" type="button" hidden>Rename</button>
  </div>
  <div class="renamebox" id="renamebox" hidden>
    <label class="notelbl" for="newname">New name for this chat</label>
    <input id="newname" maxlength="80" autocomplete="off">
    <div class="actions"><button class="btn" id="rensave" type="button">Save name</button><button class="btn ghost quiet" id="rencancel" type="button">Cancel</button><span class="msg" id="renmsg" role="status"></span></div>
  </div>
  <div id="view"></div>
</div></main>
<div class="toast" id="toast" role="status" aria-live="polite" hidden><span id="toasttext"></span><button class="toastundo" id="toastundo" type="button" hidden>Undo</button></div>

<script src="https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.2/marked.min.js"></script>
<script>
const TPL = __TPL__;
const DATA = __DATA__;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const md = (s) => {
  try { if (window.marked) return window.marked.parse(s, { gfm: true, breaks: true }); } catch (e) { /* plain text below */ }
  return "<p>" + esc(s).replace(/\n/g, "<br>") + "</p>";
};
const KIND = { waiting: "Waiting for you", built: "Built, not released", done: "Done", planned: "Planned", answered: "Answered", working: "Working on it" };
const RESET = ":root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui,-apple-system,sans-serif}img{max-width:100%}[hidden]{display:none!important}";
DATA.answers = DATA.answers || {};
DATA.read = DATA.read || {}; // num -> when tapped, or false for "mark as unread" (moved into the .md by --absorb)
DATA.notes = DATA.notes || {}; // feature id -> {group, name, text, at}: a comment on a backlog feature (printed by --absorb)
DATA.backlog = DATA.backlog || [];
DATA.mine = DATA.mine || [];
DATA.done = DATA.done || {}; // R-31: num -> when he tapped "I've done it", or false for "Not done yet" (moved into the .md by --absorb)
DATA.chatNames = DATA.chatNames || {}; // R-28: chat as in the .md -> the owner's new name (written into the .md by --absorb)
DATA.review = DATA.review || []; DATA.reviewOrder = DATA.reviewOrder || "";
DATA.reviewArchive = DATA.reviewArchive || [];
// Owner, 3 Dec 2026: the page says at the top when it was last updated, in India time.
{ const u = document.getElementById("updtop"); if (u) u.textContent = "Last updated: " + (DATA.updatedIst || DATA.updated || ""); }
DATA.approvals = DATA.approvals || {}; // item num -> {comment, ok, at}: his Review approval taps (written into docs/review-approval.json by --absorb)
DATA.moves = DATA.moves || {}; // R-81: feature id -> {group, name, to, at}: his "Move to" pick (written into the .md by --absorb)
// R-81: Planned = Claude may build it; Waiting for you = it needs him.
const MOVE_KIND = { "Planned": "planned", "Waiting for you": "waiting", "Idea": "idea", "Not doing": "no" };
const MOVE_LABEL = { "Planned": "Planned: Claude can build it", "Waiting for you": "Waiting for you: needs me", "Idea": "Idea", "Not doing": "Not doing" };
const BL_KIND = { done: "Live", built: "Next release", waiting: "Waiting for you", planned: "Planned", idea: "Idea", no: "Not doing" };
const BL_ORDER = ["waiting", "planned", "idea", "no", "built", "done"];
const SHIPPED = ["done", "built"];
const TABS = ["home", "waiting", "all", "backlog", "mine", "review"];
const CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const GO = '<svg class="go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const chatLabel = (c) => DATA.chatNames[c] || c;

// Storage can be blocked (private window, preview): every read and write is guarded, and the page works without it.
const store = (kind) => ({
  get(k) { try { return window[kind].getItem(k); } catch (e) { return null; } },
  set(k, v) { try { window[kind].setItem(k, v); } catch (e) { /* not kept */ } },
  del(k) { try { window[kind].removeItem(k); } catch (e) { /* not kept */ } },
});
const ss = store("sessionStorage"), ls = store("localStorage");
let chat = ls.get("inbox-chat") || "all";
// A fresh visit opens on Home; the tab is kept only across the reload that follows a save.
let filter = ss.get("inbox-tab") || "home";
if (filter === "shipped") filter = "backlog";
if (!TABS.includes(filter)) filter = "home";
// R-184 (owner, 29 Oct 2026): his backlog filters survive a reload (Claude's publish) and a tab switch; kept on this phone.
let blKind = ls.get("inbox-blkind") || null; // a status pill tapped in the backlog: only that status (null = everything not built, Built folded)
let blGroup = ls.get("inbox-blgroup") || "all";
let query = "";
const picks = {}; // num -> {qIndex: key}
try { Object.assign(picks, JSON.parse(ss.get("inbox-picks") || "{}")); } catch (e) { /* none kept */ }
const keepPicks = () => ss.set("inbox-picks", JSON.stringify(picks));
const keepTab = () => ss.set("inbox-tab", filter);
// Which folded "done" boxes are open, so a re-render (and the reload after a save) keeps them as he left them.
const doneOpen = {};
try { Object.assign(doneOpen, JSON.parse(ss.get("inbox-open") || "{}")); } catch (e) { /* all folded */ }
const keepPlace = () => { ss.set("inbox-y", String(Math.round(scrollY))); ss.set("inbox-open", JSON.stringify(doneOpen)); };
const stamp = () => new Date().toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// The page rebuilt from its template and its data: what a save publishes (never the live DOM).
const enc = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
// The two markers are spelled in pieces here, so filling the template never touches this code.
const MARK_TPL = "__" + "TPL__", MARK_DATA = "__" + "DATA__";
const pageHtml = () => '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>' + RESET +
  "</style></head><body>" + TPL.replace(new RegExp(MARK_TPL + "|" + MARK_DATA, "g"), (m) => (m === MARK_TPL ? enc(TPL) : enc(DATA))) + "</body></html>";

// #21: "Waiting for you" = a question still to answer, or a task of his; "To read" = an entry not read yet.
// Sending an answer or a reply counts as read.
const sentOf = (e) => DATA.answers[e.num];
// R-178 (owner, 29 Oct 2026): a task he marked done is finished business: it counts as read and waits for nothing.
const isRead = (e) => Boolean(sentOf(e)) || (tasksOf(e).length > 0 && taskDone(e)) || (e.num in DATA.read ? Boolean(DATA.read[e.num]) : Boolean(e.read));
const needsAnswer = (e) => e.decides.length > 0 && !sentOf(e);
// R-31: tasks waiting on the owner sit under "Waiting for you" next to his decisions.
const tasksOf = (e) => e.tasks || [];
const taskDone = (e) => (e.num in DATA.done ? Boolean(DATA.done[e.num]) : Boolean(e.taskDone));
const needsTask = (e) => tasksOf(e).length > 0 && !taskDone(e);
const needsYou = (e) => needsAnswer(e) || needsTask(e);
// R-173 (owner, 29 Oct 2026): one topic, one place. A backlog row that names "#n" is that question's feature.
// If the feature waits for him, the question lives under Waiting for you (not in Q&A), and the feature is not shown
// a second time. Every question card says where its topic stands in the backlog.
let featMap = null;
const featsOf = (e) => {
  if (!featMap) {
    featMap = {};
    DATA.backlog.forEach((f, i) => (String(f.details + " " + f.how).match(/#(\d{1,4})\b/g) || []).forEach((m) => {
      const n = Number(m.slice(1)); (featMap[n] = featMap[n] || []).push({ f, i });
    }));
  }
  return featMap[e.num] || [];
};
const topicWait = (e) => !needsYou(e) && e.kind !== "done" && !(tasksOf(e).length > 0 && taskDone(e)) && featsOf(e).some((x) => x.f.kind === "waiting");
const inWaiting = (e) => needsYou(e) || topicWait(e);
const featCovered = (f) => numsIn(f.details + " " + f.how).some((n) => inWaiting(entryOf(n)));
const backlogChips = (e) => {
  const xs = featsOf(e);
  if (!xs.length) return e.kind === "done" ? "" : '<p class="waits">Not in the feature backlog yet: still a discussion.</p>';
  return '<p class="waits">In the backlog: ' + xs.map(({ f }) => '<a class="chipnum" href="#" data-feat="' + esc(f.id) + '"><b>' + esc(f.status) + "</b>" +
    esc(f.name.length > 34 ? f.name.slice(0, 32).replace(/\s+\S*$/, "") + "…" : f.name) + "</a>").join("") + "</p>";
};
const toRead = (e) => !inWaiting(e) && !isRead(e);
const inChat = (e) => chat === "all" || e.chat === chat;
const byNum = (a, b) => b.num - a.num;
// R-172 (owner, 29 Oct 2026): a question he replied to is a thread. When Claude answers his follow-up it jumps to
// the top of Questions & answers, tagged with the reply count, until he marks it read (3-day limit).
const THREAD_DAYS = 3;
const threadAnswered = (e) => Boolean(e.thread && e.thread.answered);
const threadNew = (e) => threadAnswered(e) && !isRead(e);
const threadWaiting = (e) => Boolean(e.thread && !e.thread.answered) && !sentOf(e);
const threadRecent = (e) => Boolean(e.thread && e.thread.last) && (Date.now() - Date.parse(e.thread.last + "T00:00:00")) / 864e5 <= THREAD_DAYS;
// R-175 (owner, 29 Oct 2026): "Mark as read" takes a thread off the top, into the read list at the bottom.
const onTop = (e) => threadRecent(e) && (threadNew(e) || threadWaiting(e));
const byThread = (a, b) => (threadNew(b) - threadNew(a)) || (threadWaiting(b) - threadWaiting(a)) || String(b.thread.last).localeCompare(String(a.thread.last)) || byNum(a, b);
const threadTag = (e) => threadNew(e)
  ? '<span class="tag act">New answer' + (e.thread.replies > 1 ? " · reply " + e.thread.replies : " to your reply") + "</span>"
  : threadWaiting(e) ? '<span class="tag new">Claude is answering your reply</span>'
  : "";
const entryOf = (n) => DATA.entries.find((x) => x.num === n);
const maxNum = DATA.entries.reduce((m, e) => Math.max(m, e.num), 0);
// Features waiting for the owner also show in "Waiting for you" (owner, 18 Oct).
const waitingFeats = () => DATA.backlog.map((f, i) => ({ f, i })).filter((x) => x.f.kind === "waiting" && !DATA.notes[x.f.id] && !featCovered(x.f));
const inTab = (f, tab) => (tab === "shipped") === SHIPPED.includes(f.kind);
// R-33 / R-84: Claude's tasks in the order Doing, Blocked (waits for you), To do, Done.
const taskKind = (t) => { const s = String(t.status).toLowerCase(); return s.startsWith("done") ? "done" : s.startsWith("doing") ? "doing" : s.startsWith("blocked") ? "blocked" : "todo"; };
const mineAll = () => DATA.mine.map((t, i) => ({ t, i, k: taskKind(t) }));
// R-96: a pending item's prio is [impact, effort] (High / Medium / Low). The Sort picker orders the four list tabs;
// rated items come first, unrated ones after them in their usual order. The choice is kept on this phone.
const LV = { High: 3, Medium: 2, Low: 1 };
const SORTS = { score: "Your score first (10 down)", best: "Best first (high impact, low effort)", impact: "Biggest impact first", quick: "Quickest first", order: "Original order" };
let sortBy = ls.get("inbox-sort");
if (!(sortBy in SORTS) || !ls.get("inbox-sort-r216")) { sortBy = "score"; ls.set("inbox-sort-r216", "1"); } // R-216: his score is the new default once
const priKey = (p) => !p ? null : sortBy === "best" || sortBy === "score" ? [LV[p[0]] - LV[p[1]], LV[p[0]]] : sortBy === "impact" ? [LV[p[0]], -LV[p[1]]] : [-LV[p[1]], LV[p[0]]];
// R-216: "Your score first": his 1-10 score decides first (unscored = 6.5, so after 7+ and before 6 and lower);
// Impact/Effort settles ties. sid(x) gives the item's score id (features and tasks only).
const byPrio = (get, fallback, sid) => (a, b) => {
  if (sortBy === "order") return fallback(a, b);
  if (sortBy === "score" && sid) {
    const sa = scoreOf(sid(a)) || 6.5, sb = scoreOf(sid(b)) || 6.5;
    if (sa !== sb) return sb - sa;
  }
  const ka = priKey(get(a)), kb = priKey(get(b));
  if (!ka || !kb) return (kb ? 1 : 0) - (ka ? 1 : 0) || fallback(a, b);
  return kb[0] - ka[0] || kb[1] - ka[1] || fallback(a, b);
};
// R-216: his 1-10 score per feature / task. Picks wait 3 s on this phone (so several go into one save), then save.
DATA.scores = DATA.scores || {};
let sdraft = {};
try { sdraft = JSON.parse(ls.get("inbox-sdraft") || "{}") || {}; } catch (e) { sdraft = {}; /* quiet: a broken draft starts empty */ }
const scoreOf = (id) => { const d = sdraft[id]; return d ? d.s : (DATA.scores[id] || {}).s || 0; };
const scoreHtml = (id, cls) => {
  const s = scoreOf(id), safe = esc(id);
  return '<span class="score' + (s >= 9 ? " top" : "") + '"><label for="sc-' + cls + safe + '">Your score</label><select id="sc-' + cls + safe + '" data-score="' + safe + '">' +
    '<option value="0">–</option>' + [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => '<option value="' + n + '"' + (n === s ? " selected" : "") + ">" + n + "</option>").join("") +
    '</select><span class="msg" role="status"></span></span>';
};
let scoreTimer = null;
function pickScore(sel) {
  sdraft[sel.dataset.score] = { s: Number(sel.value), at: stamp() };
  ls.set("inbox-sdraft", JSON.stringify(sdraft));
  sel.parentElement.classList.toggle("top", Number(sel.value) >= 9);
  const msg = sel.parentElement.querySelector(".msg");
  msg.textContent = "Saving in a moment…";
  clearTimeout(scoreTimer);
  scoreTimer = setTimeout(() => saveScores(msg), 3000);
}
function saveScores(msg) {
  if (saving) { scoreTimer = setTimeout(() => saveScores(msg), 1500); return; }
  const add = sdraft, n = Object.keys(add).length;
  if (!n) return;
  const before = JSON.stringify(DATA.scores);
  save(() => { Object.assign(DATA.scores, add); /* a cleared pick stays as s 0 so --absorb removes it from the .md */ sdraft = {}; ls.set("inbox-sdraft", "{}"); },
    () => { DATA.scores = JSON.parse(before); sdraft = add; ls.set("inbox-sdraft", JSON.stringify(add)); },
    msg, "Owner inbox scores: " + Object.keys(add).map((id) => id + " = " + (add[id].s || "none")).join("; "), n === 1 ? "Score saved." : n + " scores saved.");
}
const priHtml = (p) => p ? '<span class="pri i' + LV[p[0]] + '">Impact ' + p[0] + '</span><span class="pri e' + LV[p[1]] + '">Effort ' + p[1] + "</span>" : "";
const sortHtml = () => '<div class="sortbar"><div class="selrow"><label for="sortby">Sort</label><select id="sortby">' +
  Object.keys(SORTS).map((k) => '<option value="' + k + '"' + (k === sortBy ? " selected" : "") + ">" + SORTS[k] + "</option>").join("") + "</select></div>" +
  '<p class="legend"><b>Impact</b> = how much it matters to the gym and its members. <b>Effort</b> = time and tokens to build it (your own task: your time). Only open items have them.</p></div>';
const numsIn = (s) => [...new Set((String(s).match(/#(\d{1,4})\b/g) || []).map((x) => Number(x.slice(1))))].filter((n) => entryOf(n));

function shown(e) {
  if (chat !== "all" && e.chat !== chat) return false;
  // R-108 (owner, 24 Oct): Questions & answers holds only answers; anything that needs him (a pick or a task)
  // lives under "Waiting for you" alone.
  if (filter === "all") return !inWaiting(e);
  if (filter === "waiting") return inWaiting(e);
  return true;
}

const plain = (s) => String(s || "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*|__|`/g, "");
// One short line for a folded card: the start of "My answer", or else the first paragraph (the .md's own words).
function gistOf(e) {
  const lines = e.body.split("\n");
  // R-172: a thread shows my newest answer (the one under his last follow-up), not the first.
  let k = -1;
  lines.forEach((l, j) => { if (/^\*\*My answer[^*]*:\*\*/.test(l)) k = j; });
  if (k < 0) k = lines.findIndex((l) => l.trim() && !/^\*\*(You asked|Details|DECIDED|YOUR REPLY|BUILT)/.test(l));
  if (k < 0) return "";
  const para = [];
  for (let j = k; j < lines.length; j++) {
    const l = lines[j];
    if (j > k && (!l.trim() || /^(\s*[-*] |\*\*|\||>|#)/.test(l))) break;
    para.push(l.trim());
  }
  const s = plain(para.join(" ")).replace(/^My answer[^:]*:\s*/, "");
  return s.length > 240 ? s.slice(0, 237).replace(/\s+\S*$/, "") + "…" : s;
}
// "STEP 1 BUILT, NOT RELEASED (next release)" -> "Step 1 built, not released (next release)"
const softCaps = (s) => String(s).replace(/^[A-Z0-9][A-Z0-9 ,:;'-]*[A-Z](?![a-z])/, (m) => m.charAt(0) + m.slice(1).toLowerCase());
const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, "");

function answerText(e, a) {
  const lines = a.picks.map((p) => "- " + p.q + ": " + p.key + " (" + p.text + ")");
  const skipped = e.decides.filter((d) => !a.picks.some((p) => p.q === d.q)).map((d) => "- " + d.q + ": no pick yet");
  const note = a.note ? [(e.decides.length ? "Note: " : "Reply: ") + a.note] : [];
  return ["Owner inbox #" + e.num + " (" + e.title + "):", ...lines, ...skipped, ...note].join("\n");
}
function sentHtml(e, sent) {
  return '<div class="sentbox"><p class="sentline">' + CHECK + "Sent " + esc(sent.at) + "</p>" +
    (sent.picks.length ? '<ul class="sentpicks">' + sent.picks.map((p) => "<li><b>" + esc(p.key) + "</b>" + esc(p.text) +
      (e.decides.length > 1 ? ' <span class="small">(' + esc(p.q) + ")</span>" : "") + "</li>").join("") + "</ul>" : "") +
    (sent.note ? '<p class="sentnote">' + (e.decides.length ? "Your comment: " : "Your reply: ") + esc(sent.note) + "</p>" : "") +
    '<p class="small">Claude acts on it the next time it opens your tracker.</p>' +
    '<div class="actions"><button class="btn ghost" data-act="change" data-n="' + e.num + '">' + (e.decides.length ? "Change my answer" : "Write it again") + "</button></div></div>";
}
function formHtml(e) {
  const sent = sentOf(e);
  if (sent) return sentHtml(e, sent);
  if (!e.decides.length) {
    return '<div class="form">' +
      '<label class="notelbl" for="note' + e.num + '">Ask a follow-up, disagree, or add something</label>' +
      '<textarea id="note' + e.num + '" rows="3" placeholder="e.g. Good, but also show it on the watch"></textarea>' +
      '<div class="actions"><button class="btn" data-act="send" data-n="' + e.num + '">Send to Claude</button><span class="msg" id="msg' + e.num + '" role="status"></span></div></div>';
  }
  const mine = picks[e.num] || {};
  const recs = e.decides.map((d) => d.opts.find((o) => o.rec));
  const canAgree = recs.every(Boolean) && !Object.keys(mine).length;
  return '<div class="form">' + e.decides.map((d, qi) =>
    "<fieldset><legend>" + esc(d.q) + "</legend>" + d.opts.map((o) =>
      '<label class="opt' + (mine[qi] === o.key ? " on" : "") + '"><input type="radio" name="q' + e.num + "_" + qi + '" value="' + o.key + '"' +
      (mine[qi] === o.key ? " checked" : "") + ' data-n="' + e.num + '" data-q="' + qi + '"><span class="key">' + o.key + "</span><span>" + esc(o.text) +
      (o.rec ? ' <em class="rec">my pick</em>' : "") + "</span></label>").join("") + "</fieldset>").join("") +
    '<label class="notelbl" for="note' + e.num + '">Comment (optional). You can send just a comment, without picking. Tap a picked answer again to undo it.</label>' +
    '<textarea id="note' + e.num + '" rows="2" placeholder="e.g. Yes, but keep it free for members"></textarea>' +
    '<div class="actions"><button class="btn" data-act="send" data-n="' + e.num + '">Send to Claude</button>' +
    (recs.every(Boolean) ? '<button class="btn ghost" data-act="agree" data-n="' + e.num + '"' + (canAgree ? "" : " hidden") + ">Agree with my pick" +
      (recs.length === 1 ? " (" + recs[0].key + ")" : "s") + "</button>" : "") +
    '<span class="msg" id="msg' + e.num + '" role="status"></span></div></div>';
}
function taskHtml(e) {
  if (!tasksOf(e).length) return "";
  const done = taskDone(e);
  const when = e.num in DATA.done ? DATA.done[e.num] : e.taskDone;
  return '<div class="taskbox' + (done ? " done" : "") + '"><p class="tl">' + (done ? "Done" + (when ? " " + esc(when) : "") + ". Thank you." : "Your task" + (tasksOf(e).length > 1 ? "s" : "")) + "</p>" +
    "<ol>" + tasksOf(e).map((t) => "<li>" + md(t).replace(/^<p>|<\/p>\s*$/g, "") + "</li>").join("") + "</ol>" +
    '<div class="actions">' + (done
      ? '<button class="btn ghost quiet" data-act="undone" data-n="' + e.num + '">Not done yet</button>'
      : '<button class="btn" data-act="done" data-n="' + e.num + '">I have done it</button>') +
    '<span class="msg" id="tmsg' + e.num + '" role="status"></span></div></div>';
}
function readHtml(e) {
  if (sentOf(e) || needsYou(e)) return "";
  return isRead(e)
    ? '<button class="btn ghost quiet readbtn" data-act="unread" data-n="' + e.num + '">Mark as unread</button>'
    : '<button class="btn ghost readbtn" data-act="read" data-n="' + e.num + '">Mark as read</button>';
}
const pbtn = (id, label) => '<button type="button" class="fbtn" data-act="panel" data-p="fp' + id + '" aria-expanded="false" aria-controls="fp' + id + '">' + label + CHEV + "</button>";
function card(e) {
  const sent = sentOf(e);
  const tag = needsAnswer(e) ? '<span class="tag act">To answer</span>' : needsTask(e) ? '<span class="tag act">To do</span>'
    : threadTag(e) || (!isRead(e) ? '<span class="tag new">New</span>' : "");
  const pill = sent ? '<span class="status k-done">' + (e.decides.length ? "Answer sent" : "Reply sent") + "</span>"
    : needsYou(e) ? "" : '<span class="status k-' + e.kind + '">' + KIND[e.kind] + "</span>";
  const showStatus = e.status && norm(e.status) !== norm(KIND[e.kind]) && !["answered", "done", "waitingforyou"].includes(norm(e.status));
  const gist = gistOf(e);
  const act = taskHtml(e) + (e.decides.length || sent ? formHtml(e) : "");
  const fold = filter === "all" && !query && needsYou(e);
  return '<article id="e' + e.num + '"><div class="ch"><span class="num">#' + e.num + "</span><div><h3>" + esc(e.title) + "</h3>" +
    '<p class="meta">' + tag + pill + (needsYou(e) ? priHtml(e.prio) : "") + "<span>" + esc(e.date) + "</span>" +
    (e.chatUrl ? '<a href="' + esc(e.chatUrl) + '" target="_blank" rel="noopener">' + esc(chatLabel(e.chat)) + "</a>" : "<span>" + esc(chatLabel(e.chat)) + "</span>") + "</p>" +
    (showStatus ? '<p class="statusline">' + esc(softCaps(e.status)) + "</p>" : "") +
    backlogChips(e) + (gist ? '<p class="gist">' + esc(gist) + "</p>" : "") + "</div></div>" +
    '<div class="cb">' + (fold ? "" : act) +
    '<div class="fbar">' + (fold ? pbtn("act" + e.num, needsAnswer(e) ? "Answer it" : "Your task" + (tasksOf(e).length > 1 ? "s" : "")) : "") + pbtn("full" + e.num, e.decides.length ? "The full question and my answer" : tasksOf(e).length ? "Why" : "Read the full answer") +
    (e.decides.length || sent ? "" : pbtn("reply" + e.num, "Reply")) + readHtml(e) + "</div>" +
    '<span class="msg" id="rmsg' + e.num + '" role="status"></span>' +
    (fold ? '<div class="fpanel" id="fpact' + e.num + '" hidden>' + act + "</div>" : "") +
    '<div class="fpanel full" id="fpfull' + e.num + '" data-n="' + e.num + '" hidden><div class="body"></div></div>' +
    (e.decides.length || sent ? "" : '<div class="fpanel" id="fpreply' + e.num + '" hidden>' + formHtml(e) + "</div>") + "</div></article>";
}
// The .md wraps its lines at about 110 characters: join a wrapped line to the one before it, so a sentence
// never breaks in the middle on a phone. A list, a bold label line, a table, a quote or a heading still starts a new line.
function unwrap(s) {
  const out = [];
  let fence = false;
  String(s).split("\n").forEach((l) => {
    if (/^\s*```/.test(l)) fence = !fence;
    const prev = out[out.length - 1];
    if (!fence && out.length && prev.trim() && l.trim() && !/^\s*```/.test(prev) && !/^\s*\|/.test(prev) &&
        !/^\s*([-*+] |\d+[.)] |\*\*|\||>|#)/.test(l)) out[out.length - 1] = prev.replace(/\s+$/, "") + " " + l.trim();
    else out.push(l);
  });
  return out.join("\n");
}
// The long answer is drawn only when opened: the page stays quick with 50 entries.
function fillBody(d) {
  const body = d.querySelector(".body");
  if (!body || body.dataset.filled) return;
  const e = entryOf(Number(d.dataset.n));
  if (!e) return;
  // R-174 (owner, 29 Oct 2026): on a thread, his last follow-up and my answer under it are highlighted.
  const text = unwrap(e.body), k = e.thread ? text.lastIndexOf("**YOUR REPLY") : -1;
  body.innerHTML = k < 0 ? md(text) : md(text.slice(0, k)) +
    '<section class="latest" aria-label="Latest on this thread"><p class="latestlbl">Latest on this thread' +
    (e.thread.replies > 1 ? " · reply " + e.thread.replies : "") + "</p>" + md(text.slice(k)) + "</section>";
  body.dataset.filled = "1";
  enhance(body);
}
const doneBox = (key, label, inner) => inner
  ? '<details class="donebox" data-box="' + key + '"' + (doneOpen[key] ? " open" : "") + "><summary>" + esc(label) + CHEV + '</summary><div class="stack">' + inner + "</div></details>"
  : "";
const empty = (title, line) => '<div class="empty"><p><b>' + esc(title) + "</b></p>" + (line ? "<p>" + esc(line) + "</p>" : "") + "</div>";
const rowEntry = (e, sub) => '<li><a class="row" href="#e' + e.num + '" data-goto="' + e.num + '"><span class="rn">#' + e.num + '</span><span class="rb"><span class="rt">' + esc(e.title) + "</span>" +
  (sub ? '<span class="rs">' + sub + "</span>" : "") + "</span>" + GO + "</a></li>";
// R-214: a feature's fixed ID ("F12"), shown before its name and found by search.
const fidOf = (f) => (f.num ? "F" + f.num : "");
const tidOf = (t) => (t.num ? "T" + t.num : "");
const tidTag = (t) => (t.num ? '<span class="fid">' + tidOf(t) + "</span> " : "");
const fidTag = (f) => (f.num ? '<span class="fid">' + fidOf(f) + "</span> " : "") + (f.fix ? '<span class="tag fix">Fix</span> ' : "");
const rowFeat = (f, sub) => '<li><a class="row" href="#" data-feat="' + esc(f.id) + '"><span class="rn">' + fidOf(f) + '</span><span class="rb"><span class="rt">' + (f.fix ? '<span class="tag fix">Fix</span> ' : "") + esc(f.name) + "</span>" +
  '<span class="rs">' + (sub || '<span class="status k-' + f.kind + '">' + esc(f.status) + "</span> " + esc(f.group)) + "</span></span>" + GO + "</a></li>";
const rowTask = (x, sub) => '<li><a class="row" href="#" data-task="' + x.i + '"><span class="rn">' + tidOf(x.t) + '</span><span class="rb"><span class="rt">' + esc(x.t.task) + "</span>" +
  '<span class="rs">' + (sub || '<span class="status k-' + x.k + '">' + esc(x.t.status) + "</span>") + "</span></span>" + GO + "</a></li>";
const rows = (items, cap) => {
  if (!cap || items.length <= cap + 2) return '<ul class="rows">' + items.join("") + "</ul>";
  return '<ul class="rows">' + items.slice(0, cap).join("") + '</ul><details class="morelist"><summary>' + (items.length - cap) + " more" + CHEV + '</summary><ul class="rows">' + items.slice(cap).join("") + "</ul></details>";
};

// ---- What changed since he last looked (kept on this phone only; a new visit = 30 minutes since the last open) ----
const snapNow = () => {
  const s = { e: {}, f: {}, t: {} };
  DATA.entries.forEach((e) => { s.e[e.num] = [e.status, e.decides.length, tasksOf(e).length]; });
  DATA.backlog.forEach((f) => { s.f[f.id] = f.status; });
  DATA.mine.forEach((t) => { s.t[t.task] = t.status; });
  return s;
};
let seen = null, firstVisit = false;
(function trackVisit() {
  const now = Date.now(), cur = snapNow();
  try { seen = JSON.parse(ls.get("inbox-seen") || "null"); } catch (e) { seen = null; }
  if (!seen || !seen.base || !seen.last) { seen = { base: cur, baseAt: now, last: cur, lastAt: now }; firstVisit = true; }
  else if (now - seen.lastAt > 30 * 60 * 1000) { seen.base = seen.last; seen.baseAt = seen.lastAt; }
  seen.last = cur; seen.lastAt = now;
  ls.set("inbox-seen", JSON.stringify(seen));
})();
function changes() {
  const base = seen.base, out = [];
  DATA.entries.slice().sort(byNum).forEach((e) => {
    const was = base.e[e.num];
    if (!was) out.push({ w: 0, html: rowEntry(e, '<span class="tag new">New</span>') });
    else if (e.decides.length > was[1]) out.push({ w: 0, html: rowEntry(e, '<span class="tag act">New question</span>') });
    else if (tasksOf(e).length > was[2]) out.push({ w: 1, html: rowEntry(e, '<span class="tag act">New task for you</span>') });
    else if (e.status !== was[0]) out.push({ w: 1, html: rowEntry(e, "Now: " + esc(softCaps(e.status))) });
  });
  DATA.backlog.forEach((f) => {
    if (DATA.moves[f.id]) return; // his own move is not news to him
    const was = base.f[f.id];
    if (was === undefined) out.push({ w: 2, html: rowFeat(f, 'Added: <span class="status k-' + f.kind + '">' + esc(f.status) + "</span>") });
    else if (was !== f.status) out.push({ w: SHIPPED.includes(f.kind) ? 1 : 2, html: rowFeat(f, esc(was) + ' &rarr; <span class="status k-' + f.kind + '">' + esc(f.status) + "</span>") });
  });
  mineAll().forEach((x) => {
    const was = base.t[x.t.task];
    if (was === undefined) out.push({ w: 3, html: rowTask(x, "New task for Claude") });
    else if (was !== x.t.status) out.push({ w: 3, html: rowTask(x, esc(was) + ' &rarr; <span class="status k-' + x.k + '">' + esc(x.t.status) + "</span>") });
  });
  return out.sort((a, b) => a.w - b.w).map((x) => x.html);
}
const since = (t) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const updatedText = () => (DATA.updatedIso ? since(DATA.updatedIso) : DATA.updated);

// ---- Tabs ----
function homeHtml() {
  const qs = DATA.entries.filter(needsAnswer).sort(byNum), ts = DATA.entries.filter(needsTask).sort(byNum);
  const fresh = DATA.entries.filter(toRead).sort(byNum), mine = mineAll();
  const doing = mine.filter((x) => x.k === "doing"), blocked = mine.filter((x) => x.k === "blocked");
  const parts = [];
  if (qs.length) parts.push("<b>" + qs.length + (qs.length === 1 ? " question" : " questions") + "</b>");
  if (ts.length) parts.push("<b>" + ts.length + (ts.length === 1 ? " task" : " tasks") + "</b>");
  const ch = changes();
  return '<div class="home"><h2 class="sr">Home</h2>' +
    '<p class="lead">' + (parts.length ? parts.join(" and ") + " wait for you." : "Nothing waits for you right now.") + "</p>" +
    '<div class="actions">' + (qs.length ? '<button class="btn" data-tab="waiting" data-sec="sec-q">Answer questions</button>' : "") +
    (ts.length ? '<button class="btn ghost" data-tab="waiting" data-sec="sec-t">Your tasks</button>' : "") +
    (fresh.length ? '<button class="btn ghost" data-tab="all">Read ' + fresh.length + " new</button>" : "") + "</div>" +
    '<h3 class="grp">Since you last looked' + (ch.length ? ' <span class="cnt">' + ch.length + "</span>" : "") + "</h3>" +
    (firstVisit ? empty("First visit on this phone.", "From your next visit, this lists what changed: new answers, new questions, features that went live.")
      : ch.length ? rows(ch, 6) + '<div class="actions" style="margin-top:8px"><button class="btn ghost quiet" data-act="seen">Clear this list</button></div>'
      : empty("Nothing changed since " + since(seen.baseAt) + ".")) +
    '<h3 class="grp">Questions for you <span class="cnt">' + qs.length + "</span></h3>" +
    (qs.length ? rows(qs.map((e) => rowEntry(e)), 6) : empty("No questions wait for you.")) +
    (fresh.length ? '<h3 class="grp">New answers to read <span class="cnt">' + fresh.length + "</span></h3>" + rows(fresh.map((e) => rowEntry(e)), 6) : "") +
    // R-196 (owner, 30 Oct 2026): the feature-rating module lives on Home, always, as its own section.
    '<h3 class="grp" id="sec-rate">Rate features for marketing</h3>' + rateHtml() +
    accountsHtml() +
    '<h3 class="grp">Claude is working on</h3>' +
    (doing.length ? rows(doing.map((x) => rowTask(x, esc(x.t.details.length > 160 ? x.t.details.slice(0, 157).replace(/\s+\S*$/, "") + "…" : x.t.details)))) : empty("Nothing marked Doing right now.")) +
    (blocked.length ? '<p class="hint"><a href="#" data-tab="mine">' + blocked.length + " of Claude's tasks wait for you</a>: each names the # it waits on.</p>" : "") +
    '<p class="foot">Updated ' + esc(updatedText()) + ". Type a number in the box at the top (for example 51) to jump to it, or a word to search everything.</p></div>";
}
// R-393 (owner, 7 Nov 2026): a permanent section on Home: which login owns each outside service.
function accountsHtml() {
  const a = DATA.accounts || { intro: "", rows: [] };
  if (!a.rows.length) return "";
  const card = (r) => '<div class="rcard"><div class="fh"><h4 class="name">' + esc(r.service) + "</h4></div>" +
    '<p class="det"><b>Runs:</b> ' + esc(r.what) + "</p>" +
    '<p class="det"><b>Signed in with:</b> ' + esc(r.login) + "</p>" +
    '<p class="det"><b>Move to a MettleUp account:</b> ' + esc(r.move) + "</p></div>";
  return '<h3 class="grp" id="sec-acc">Accounts and services <span class="cnt">' + a.rows.length + "</span></h3>" +
    (a.intro ? '<p class="hint">' + esc(a.intro) + "</p>" : "") +
    '<details class="ratebox" data-box="acc"' + (doneOpen.acc ? " open" : "") + "><summary><span>See which login owns each service</span>" + CHEV + "</summary>" +
    a.rows.map(card).join("") + "</details>";
}
// R-176 (owner, 29 Oct 2026): rate the features we build, for marketing. Two scores, 1-5: Convenience (how much
// easier it makes the user's day) and Value (how much a buyer cares). Taps stay on this phone until "Save my
// ratings" puts them into the tracker; the live top 5 per side are the selling points and hooks.
DATA.ratings = DATA.ratings || {};
const RATE_SIDES = [
  { key: "owner", title: "For the gym owner", groups: ["Admin app (gym owner and staff)", "Gym ↔ member links"] },
  { key: "member", title: "For members", groups: ["Member app"] },
];
const RATE_KINDS = ["done", "built", "planned"];
let rdraft = {};
try { rdraft = JSON.parse(ls.get("inbox-rdraft") || "{}") || {}; } catch (e) { rdraft = {}; /* quiet: a broken draft starts empty */ }
let rateHideDone = ls.get("inbox-rhide") === "1";
const rateOf = (id) => Object.assign({}, DATA.ratings[id] || {}, rdraft[id] || {});
const rateFull = (r) => Boolean(r.c && r.v);
const rateScore = (r) => r.v * 2 + r.c;
const rateFeats = (side) => DATA.backlog.map((f, i) => ({ f, i })).filter((x) => side.groups.includes(x.f.group) && RATE_KINDS.includes(x.f.kind));
const unsavedRates = () => Object.keys(rdraft).filter((id) => rateFull(rateOf(id)));
function rateTop(side) {
  return rateFeats(side).map((x) => ({ f: x.f, i: x.i, r: rateOf(x.f.id) })).filter((x) => rateFull(x.r))
    .sort((a, b) => rateScore(b.r) - rateScore(a.r) || b.r.v - a.r.v || a.i - b.i).slice(0, 5);
}
function rateTopHtml() {
  return RATE_SIDES.map((side) => {
    const top = rateTop(side);
    return '<div class="rtop"><p class="rtoph">Top 5 ' + esc(side.title.toLowerCase()) + "</p>" + (top.length
      ? "<ol>" + top.map((x) => "<li>" + esc(x.f.name) + ' <span class="rsc">Value ' + x.r.v + " · Convenience " + x.r.c + "</span></li>").join("") + "</ol>"
      : '<p class="small" style="margin:0">Rate a few to see them here.</p>') + "</div>";
  }).join("");
}
const RLABEL = { c: "Convenience", v: "Value" };
function rateRow(f, k) {
  const r = rateOf(f.id);
  let h = '<div class="rrow" role="group" aria-label="' + RLABEL[k] + ", " + esc(f.name) + '"><span class="rlbl">' + RLABEL[k] + "</span>";
  for (let n = 1; n <= 5; n++) h += '<button type="button" class="r5" data-act="rate" data-id="' + esc(f.id) + '" data-k="' + k + '" data-v="' + n + '" aria-pressed="' + (r[k] === n) + '">' + n + "</button>";
  return h + "</div>";
}
const rateCard = ({ f, i }) => '<div class="rcard" id="rc' + i + '"><div class="fh"><h4 class="name">' + esc(f.name) + '</h4><span class="status k-' + f.kind + '">' + esc(BL_KIND[f.kind]) + "</span></div>" +
  '<p class="det rdet">' + esc(String(f.how || f.details).replace(/\s*\((?:R-\d+|#\d+)[^)]*\)/g, "")) + "</p>" + rateRow(f, "c") + rateRow(f, "v") + "</div>";
function rateCounts() {
  const all = RATE_SIDES.map((side) => rateFeats(side));
  return { all, total: all.reduce((n, xs) => n + xs.length, 0), rated: all.reduce((n, xs) => n + xs.filter((x) => rateFull(rateOf(x.f.id))).length, 0) };
}
const rateSum = (c) => "Rate the features (" + c.rated + " of " + c.total + " rated)";
const rateBtn = () => { const u = unsavedRates().length; return "Save my ratings" + (u ? " (" + u + ")" : ""); };
function rateHtml() {
  const c = rateCounts(), u = unsavedRates().length;
  // On Home the top 5 always show; the list to rate folds under them (R-196).
  return '<p class="hint">Rate each feature from 1 to 5. <b>Convenience</b>: how much easier it makes the day of the person who uses it. <b>Value</b>: how much a gym owner buying MettleUp would care about it. Tap a number again to clear it. The top 5 on each side become our selling points and marketing hooks.</p>' +
    '<div id="rtops">' + rateTopHtml() + "</div>" +
    '<details class="ratebox" data-box="rate"' + (doneOpen.rate ? " open" : "") + '><summary><span id="rsum">' + rateSum(c) + "</span>" + CHEV + "</summary>" +
    '<div class="actions" style="margin:12px 0 4px"><button class="btn" id="rsave" data-act="ratesave"' + (u ? "" : " disabled") + ">" + rateBtn() + "</button>" +
    '<label class="rhide"><input type="checkbox" id="rhide"' + (rateHideDone ? " checked" : "") + "> Hide rated ones</label>" +
    '<span class="msg" id="ratemsg" role="status"></span></div>' +
    RATE_SIDES.map((side, si) => {
      const xs = c.all[si].filter((x) => !(rateHideDone && rateFull(rateOf(x.f.id))));
      return '<h3 class="grp">' + esc(side.title) + ' <span class="cnt">' + c.all[si].length + "</span></h3>" + (xs.length ? xs.map(rateCard).join("") : empty("All rated on this side.", ""));
    }).join("") + "</details>";
}
function rateTap(b) {
  const id = b.dataset.id, k = b.dataset.k, v = Number(b.dataset.v), cur = rateOf(id);
  const d = { c: cur.c || 0, v: cur.v || 0 };
  d[k] = cur[k] === v ? 0 : v;
  rdraft[id] = d;
  ls.set("inbox-rdraft", JSON.stringify(rdraft));
  b.parentElement.querySelectorAll(".r5").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.v) === d[k])));
  $("rtops").innerHTML = rateTopHtml();
  $("rsum").textContent = rateSum(rateCounts());
  const sb = $("rsave"); sb.textContent = rateBtn(); sb.disabled = !unsavedRates().length;
}
function rateSave() {
  const msg = $("ratemsg"), at = stamp(), add = {};
  unsavedRates().forEach((id) => { const r = rateOf(id); add[id] = { c: r.c, v: r.v, at }; });
  const n = Object.keys(add).length;
  if (!n) { msg.textContent = "Give a feature both scores first."; return; }
  const before = JSON.stringify(DATA.ratings), draftBefore = JSON.stringify(rdraft);
  save(() => { Object.assign(DATA.ratings, add); Object.keys(add).forEach((id) => delete rdraft[id]); ls.set("inbox-rdraft", JSON.stringify(rdraft)); },
    () => { DATA.ratings = JSON.parse(before); rdraft = JSON.parse(draftBefore); ls.set("inbox-rdraft", draftBefore); },
    msg, "Owner inbox feature ratings: " + Object.keys(add).map((id) => id + " C" + add[id].c + " V" + add[id].v).join(", "),
    n + (n === 1 ? " rating" : " ratings") + " saved.");
}
function waitingHtml() {
  const list = DATA.entries.filter(shown).sort(byNum);
  const qs = list.filter(needsAnswer).sort(byPrio((e) => e.prio, byNum)), ts = list.filter(needsTask).sort(byPrio((e) => e.prio, byNum));
  const tops = list.filter(topicWait).sort(byNum);
  const feats = waitingFeats().sort(byPrio((x) => x.f.prio, (a, b) => a.i - b.i));
  // Done (folded below): decisions already answered, tasks done, feature yes/no's sent.
  // R-173: answered questions and done tasks live in Q&A only (one topic, one place); here only feature replies just sent.
  const doneList = [];
  const sentFeats = DATA.backlog.map((f, i) => ({ f, i })).filter((x) => x.f.kind === "waiting" && DATA.notes[x.f.id]);
  let out = '<div class="tabhead"><h2>Waiting for you</h2></div>' +
    '<p class="hint">A question: tap an answer, then Send. A task: do it, then tap “I have done it”. Or tell me in chat, for example “49: A”.</p>' + sortHtml();
  if (!qs.length && !ts.length && !tops.length && !feats.length) out += '<div style="margin-top:14px">' + empty("Nothing waits for you.", "When I need a decision or a step from you, it shows up here first.") + "</div>";
  // R-83: the open questions by number first (tap = jump), then the questions, the tasks, the features.
  if (qs.length) out += '<nav class="qindex" aria-label="Questions for you">' + rows(qs.map((e) => rowEntry(e))) + "</nav>" +
    '<h3 class="grp" id="sec-q">Questions for you <span class="cnt">' + qs.length + '</span></h3><div class="stack">' + qs.map(card).join("") + "</div>";
  if (ts.length) out += '<h3 class="grp" id="sec-t">Tasks for you <span class="cnt">' + ts.length + '</span></h3><div class="stack">' + ts.map(card).join("") + "</div>";
  if (tops.length) out += '<h3 class="grp" id="sec-w">Topics waiting for you <span class="cnt">' + tops.length + "</span></h3>" +
    '<p class="hint" style="margin:-4px 0 10px">We discussed these; the feature now needs your yes, money or a step. Tap the backlog chip to answer there.</p>' +
    '<div class="stack">' + tops.map(card).join("") + "</div>";
  if (feats.length) out += '<h3 class="grp" id="sec-f">Features waiting for you <span class="cnt">' + feats.length + "</span></h3>" +
    '<p class="hint" style="margin:-4px 0 10px">Each needs you: an answer, a yes, a purchase or a setup step. Open “Comment” and tell me, for example “Yes, go ahead” or “Not now”.</p>' +
    feats.map(({ f, i }) => featHtml(f, i)).join("");
  const n = doneList.length + sentFeats.length;
  if (n) out += doneBox("waiting", "Answered and done (" + n + ")", doneList.map(card).join("") + sentFeats.map(({ f, i }) => featHtml(f, i)).join(""));
  return out;
}
function qaHtml() {
  // R-96: open questions and tasks first, in the Sort order; then new answers; then the rest by number.
  const sorted = DATA.entries.filter(shown).sort(byPrio((e) => (needsYou(e) ? e.prio : null), (a, b) => (toRead(b) - toRead(a)) || byNum(a, b)));
  const isDone = (e) => isRead(e) && !needsYou(e);
  const top = sorted.filter(onTop).sort(byThread), rest = sorted.filter((e) => !onTop(e));
  const list = rest.filter((e) => !isDone(e)), doneList = rest.filter(isDone);
  const fresh = sorted.filter(toRead);
  const topHtml = top.length ? '<h3 class="grp">Your follow-ups <span class="cnt">' + top.length + "</span></h3>" +
    '<div class="stack">' + top.map(card).join("") + "</div>" + '<h3 class="grp">Other answers</h3>' : "";
  return '<div class="tabhead"><h2>Questions &amp; answers</h2>' +
    (fresh.length > 1 ? '<button class="btn ghost" data-act="readall">Mark all ' + fresh.length + " as read</button>" : "") + "</div>" +
    '<span class="msg" id="rallmsg" role="status"></span>' +
    '<p class="hint">' + "Questions you replied to sit on top; “New answer” means I answered your follow-up. Then other answers, new ones first. Anything you need to pick or do is under Waiting for you." +
    " Open one with “Read the full answer”; tap “Mark as read” when you are done with it.</p>" + sortHtml() + topHtml +
    '<div class="stack" style="margin-top:14px">' + (list.length ? list.map(card).join("") : empty("Nothing new: everything is read.", "Read answers are folded below.")) + "</div>" +
    doneBox("all", "Already read (" + doneList.length + ")", doneList.map(card).join(""));
}
function noteText(f, text) { return "Owner inbox feature backlog: " + f.group + " / " + f.name + ": " + text; }
function featHtml(f, i, withGroup) {
  const sent = DATA.notes[f.id], mv = DATA.moves[f.id], canMove = !SHIPPED.includes(f.kind);
  const btn = (k, label) => '<button type="button" class="fbtn" data-act="panel" data-p="fp' + k + i + '" aria-expanded="false" aria-controls="fp' + k + i + '">' + label + CHEV + "</button>";
  const pri = canMove && f.kind !== "no" ? priHtml(f.prio) : "";
  return '<div class="feat" id="f' + i + '"><div class="fh"><h4 class="name">' + fidTag(f) + esc(f.name) + '</h4><span class="status k-' + f.kind + '">' + esc(f.status) + "</span></div>" +
    (pri || withGroup ? '<p class="pris">' + pri + (withGroup ? "<span>" + esc(f.group) + "</span>" : "") + "</p>" : "") +
    (canMove && f.kind !== "no" ? '<p class="pris">' + scoreHtml(f.id, "f") + "</p>" : "") +
    '<p class="det">' + esc(f.details) + "</p>" +
    (mv ? '<p class="moved">Moved here by you, ' + esc(mv.at) + ".</p>" : "") +
    (sent ? '<div class="sentbox"><p class="sentline">' + CHECK + "Comment sent " + esc(sent.at) + '</p><p class="sentnote">' + esc(sent.text) + "</p>" +
      '<p class="small">Claude acts on it the next time it opens your tracker.</p><div class="actions"><button class="btn ghost" data-act="renote" data-i="' + i + '">Write another</button></div></div>' : "") +
    '<div class="fbar">' + (f.how ? btn("how", "How it will work") : "") + (canMove ? btn("move", "Move to") : "") + (sent ? "" : btn("note", "Comment")) + "</div>" +
    (f.how ? '<div class="fpanel" id="fphow' + i + '" hidden><p class="how"><b>How it will work:</b> ' + esc(f.how) + "</p></div>" : "") +
    (canMove ? '<div class="fpanel" id="fpmove' + i + '" hidden><div class="actions">' +
      Object.keys(MOVE_KIND).filter((to) => to !== f.status).map((to) =>
        '<button class="btn ghost" data-act="move" data-i="' + i + '" data-to="' + esc(to) + '">' + esc(MOVE_LABEL[to]) + "</button>").join("") +
      '<span class="msg" id="mmsg' + i + '" role="status"></span></div></div>' : "") +
    (sent ? "" : '<div class="fpanel" id="fpnote' + i + '" hidden><div class="form"><label class="notelbl" for="fnote' + i + '">Your comment on ' + esc(f.name) + "</label>" +
      '<textarea id="fnote' + i + '" rows="2" placeholder="e.g. Do this one first, members keep asking"></textarea>' +
      '<div class="actions"><button class="btn" data-act="fnote" data-i="' + i + '">Send to Claude</button><span class="msg" id="fmsg' + i + '" role="status"></span></div></div></div>') +
    "</div>";
}
function groupedHtml(items) {
  const count = {};
  items.forEach(({ f }) => { count[f.group] = (count[f.group] || 0) + 1; });
  let out = "", group = null;
  items.forEach(({ f, i }) => {
    if (f.group !== group) { group = f.group; out += '<h3 class="grp">' + esc(group) + ' <span class="cnt">' + count[group] + "</span></h3>"; }
    out += featHtml(f, i);
  });
  return out;
}
function backlogHtml() {
  const all = DATA.backlog.map((f, i) => ({ f, i }));
  const head = '<div class="tabhead"><h2>Feature backlog</h2></div>';
  if (!all.length) return head + '<div style="margin-top:14px">' + empty("Nothing here yet.", "Features show up here once you confirm them.") + "</div>";
  const groups = [...new Set(all.map((x) => x.f.group))];
  if (blGroup !== "all" && !groups.includes(blGroup)) blGroup = "all";
  const inGroup = all.filter((x) => blGroup === "all" || x.f.group === blGroup);
  const counts = {};
  inGroup.forEach((x) => { counts[x.f.kind] = (counts[x.f.kind] || 0) + 1; });
  if (blKind && !counts[blKind]) blKind = null;
  const toBuild = inGroup.filter((x) => !SHIPPED.includes(x.f.kind)).length;
  const rank = (x) => BL_ORDER.indexOf(x.f.kind);
  // Within a group, what needs him first, then Planned, Idea, Not doing (the .md order kept inside each).
  const sortIn = (xs) => xs.slice().sort((a, b) => groups.indexOf(a.f.group) - groups.indexOf(b.f.group) || rank(a) - rank(b) || a.i - b.i);
  const filters = '<div class="filters"><div class="pills" role="group" aria-label="Show features by status">' +
    '<button type="button" class="pill" data-act="blk" data-k="" aria-pressed="' + !blKind + '">Not built yet <b>' + toBuild + "</b></button>" +
    BL_ORDER.filter((k) => counts[k]).map((k) => '<button type="button" class="pill k-' + k + '" data-act="blk" data-k="' + k + '" aria-pressed="' + (blKind === k) + '"><span class="dot"></span>' + BL_KIND[k] + " <b>" + counts[k] + "</b></button>").join("") +
    "</div>" +
    '<div class="selrow"><label for="blgroup">Group</label><select id="blgroup"><option value="all">All groups (' + all.length + ")</option>" +
    groups.map((g) => '<option value="' + esc(g) + '"' + (g === blGroup ? " selected" : "") + ">" + esc(g) + " (" + all.filter((x) => x.f.group === g).length + ")</option>").join("") + "</select></div>" +
    '<p class="legend"><b>Planned</b> = Claude builds it, no need to ask you. <b>Waiting for you</b> = needs your answer, a yes, money or a setup step. Open “Move to” on a feature to change it.</p></div>' + sortHtml();
  // R-96: a Sort other than "Original order" lists the features not built as one list (each card names its group).
  const listed = (xs) => sortBy === "order" ? groupedHtml(sortIn(xs))
    : '<div style="margin-top:14px">' + sortIn(xs).sort(byPrio((x) => (x.f.kind === "no" ? null : x.f.prio), () => 0, (x) => (x.f.kind === "no" ? null : x.f.id))).map(({ f, i }) => featHtml(f, i, true)).join("") + "</div>";
  if (blKind) return head + filters + (SHIPPED.includes(blKind) ? groupedHtml(sortIn(inGroup.filter((x) => x.f.kind === blKind))) : listed(inGroup.filter((x) => x.f.kind === blKind)));
  const built = inGroup.filter((x) => SHIPPED.includes(x.f.kind));
  const pending = inGroup.filter((x) => !SHIPPED.includes(x.f.kind));
  return head + filters + (pending.length ? listed(pending) : '<div style="margin-top:14px">' + empty("Everything in this group is built.") + "</div>") +
    doneBox("built", "Built (" + built.length + "): live, or in the next release", groupedHtml(sortIn(built)));
}
function taskRow(x) {
  const waits = x.k === "blocked" ? numsIn(x.t.details) : [];
  const pri = x.k === "done" ? "" : priHtml(x.t.prio);
  return '<div class="feat task" id="t' + x.i + '"><div class="fh"><h4 class="name">' + tidTag(x.t) + esc(x.t.task) + '</h4><span class="status k-' + x.k + '">' + esc(x.t.status) + "</span></div>" +
    (pri ? '<p class="pris">' + pri + "</p>" : "") +
    (x.k === "done" ? "" : '<p class="pris">' + scoreHtml(x.t.id, "t") + "</p>") +
    (waits.length ? '<p class="waits">Waits for ' + waits.map((n) => '<a class="chipnum" href="#e' + n + '" data-goto="' + n + '"><b>#' + n + "</b>" + esc(entryOf(n).title.length > 34 ? entryOf(n).title.slice(0, 32).replace(/\s+\S*$/, "") + "…" : entryOf(n).title) + "</a>").join("") + "</p>" : "") +
    (x.t.details ? '<p class="det">' + esc(x.t.details) + "</p>" : "") + "</div>";
}
function mineHtml() {
  const mine = mineAll();
  const head = '<div class="tabhead"><h2>Claude’s tasks</h2></div><p class="hint">What I do myself. Blocked ones wait for you: tap the # to answer it.</p>' + sortHtml();
  if (!mine.length) return head + empty("No tasks yet.");
  const sec = (k, title) => { const xs = mine.filter((x) => x.k === k).sort(byPrio((x) => x.t.prio, (a, b) => a.i - b.i, (x) => x.t.id)); return xs.length ? '<h3 class="grp">' + title + ' <span class="cnt">' + xs.length + "</span></h3>" + xs.map(taskRow).join("") : ""; };
  const done = mine.filter((x) => x.k === "done");
  return head + sec("doing", "Doing now") + sec("blocked", "Blocked: waits for you") + sec("todo", "To do next") +
    (mine.some((x) => x.k !== "done") ? "" : empty("Nothing open: all my tasks are done.")) +
    doneBox("mine", "Done (" + done.length + ")", done.map(taskRow).join(""));
}

// ---- Search: words across everything, or a number ----
function searchHtml() {
  const q = query.trim();
  const nm = q.match(/^#?(\d{1,4})$/);
  const tokens = nm ? ["#" + Number(nm[1])] : q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (hay) => tokens.every((t) => hay.includes(t));
  const reTok = new RegExp("(" + tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "gi");
  const snip = (text) => {
    const low = text.toLowerCase(), at = low.indexOf(tokens[0]);
    if (at < 0) return "";
    const from = Math.max(0, at - 50), s = (from ? "…" : "") + text.slice(from, at + 110).replace(/\s+/g, " ") + (at + 110 < text.length ? "…" : "");
    return esc(s).replace(reTok, "<mark>$1</mark>");
  };
  const es = DATA.entries.map((e) => {
    const text = e.title + " " + softCaps(e.status) + " " + e.decides.map((d) => d.q + " " + d.opts.map((o) => o.key + ": " + o.text).join(" ")).join(" ") + " " + tasksOf(e).join(" ") + " " + plain(e.body);
    return { e, text, hay: ("#" + e.num + " " + chatLabel(e.chat) + " " + text).toLowerCase() };
  }).filter((x) => hit(x.hay)).sort((a, b) => (nm ? (b.e.num === Number(nm[1])) - (a.e.num === Number(nm[1])) : 0) || byNum(a.e, b.e));
  const fs = DATA.backlog.map((f, i) => ({ f, i, text: f.name + " " + f.status + " " + f.details + " " + f.how })).filter((x) => hit((fidOf(x.f) + " " + x.f.group + " " + x.text).toLowerCase()));
  const ts = mineAll().map((x) => Object.assign(x, { text: x.t.task + " " + x.t.status + " " + x.t.details })).filter((x) => hit((tidOf(x.t) + " " + x.text).toLowerCase()));
  const total = es.length + fs.length + ts.length;
  let out = '<div class="tabhead"><h2>Search: “' + esc(q) + '”</h2><button class="btn ghost quiet" data-act="clearq">Clear</button></div>' +
    '<p class="hint">' + (total ? total + " found" + (nm ? ". Press Go to jump to #" + Number(nm[1]) + "." : ".") : "") + "</p>";
  if (!total) return out + '<div style="margin-top:14px">' + empty("Nothing matches.", "Try one word, or a number like 51.") + "</div>";
  const eRow = (x) => rowEntry(x.e, nm && x.e.num === Number(nm[1]) ? '<span class="tag act">Go to #' + x.e.num + "</span>" : snip(x.text));
  const ew = es.filter((x) => needsYou(x.e)), eq = es.filter((x) => !needsYou(x.e));
  if (ew.length) out += '<h3 class="grp">Waiting for you <span class="cnt">' + ew.length + "</span></h3>" + rows(ew.map(eRow), 12);
  if (eq.length) out += '<h3 class="grp">Questions &amp; answers <span class="cnt">' + eq.length + "</span></h3>" + rows(eq.map(eRow), 12);
  if (fs.length) out += '<h3 class="grp">Feature backlog <span class="cnt">' + fs.length + "</span></h3>" +
    rows(fs.map((x) => rowFeat(x.f, '<span class="status k-' + x.f.kind + '">' + esc(x.f.status) + "</span> " + (snip(x.text) || esc(x.f.group)))), 12);
  if (ts.length) out += '<h3 class="grp">Claude’s tasks <span class="cnt">' + ts.length + "</span></h3>" +
    rows(ts.map((x) => rowTask(x, '<span class="status k-' + x.k + '">' + esc(x.t.status) + "</span> " + snip(x.text))), 12);
  return out;
}

// R-83: "#47" written in an answer becomes a jump link to that entry; tables scroll inside their box.
function enhance(root) {
  root.querySelectorAll(".body table").forEach((t) => { if (t.parentElement.classList.contains("tablebox")) return; const box = document.createElement("div"); box.className = "tablebox"; t.replaceWith(box); box.appendChild(t); });
  root.querySelectorAll(".body a, .taskbox a").forEach((a) => { if (!a.dataset.goto) { a.target = "_blank"; a.rel = "noopener"; } });
  root.querySelectorAll("p, li, td").forEach((el) => {
    if (!/#\d/.test(el.textContent) || el.closest(".row, label, .rows, .waits, pre, .rvbody")) return;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walk.nextNode()) if (/#\d/.test(walk.currentNode.nodeValue) && !walk.currentNode.parentElement.closest("a, code, button")) nodes.push(walk.currentNode);
    nodes.forEach((t) => {
      const span = document.createElement("span");
      span.innerHTML = esc(t.nodeValue).replace(/#(\d{1,4})\b/g, (m, n) => entryOf(Number(n)) ? '<a class="goto" href="#e' + n + '" data-goto="' + n + '">' + m + "</a>" : m);
      t.replaceWith(span);
    });
  });
}
function renderTabs() {
  const ent = DATA.entries.filter(inChat);
  const wait = ent.filter(inWaiting).length + waitingFeats().length, fresh = ent.filter(toRead).length;
  const toBuild = DATA.backlog.filter((f) => !SHIPPED.includes(f.kind)).length;
  const open = mineAll().filter((x) => x.k !== "done").length;
  const set = (f, n, hot, label) => {
    const b = document.querySelector('.tab[data-f="' + f + '"]');
    b.querySelector(".n").textContent = n;
    b.querySelector(".n").classList.toggle("hot", hot);
    b.setAttribute("aria-label", label);
  };
  set("waiting", wait, wait > 0, "Waiting for you: " + wait + " questions and tasks");
  const qa = ent.filter((e) => !inWaiting(e)).length;
  set("all", fresh || qa, fresh > 0, "Questions and answers: " + (fresh ? fresh + " new" : qa + " in all"));
  set("backlog", toBuild, false, "Feature backlog: " + toBuild + " not built yet");
  set("mine", open, false, "Claude's tasks: " + open + " open");
  const rvWait = DATA.review.filter(rvPending).length;
  set("review", rvWait, rvWait > 0, "Release approval: " + rvWait + " waiting for you");
  document.querySelectorAll(".tab").forEach((b) => b.setAttribute("aria-pressed", String(!query && b.dataset.f === filter)));
}
// R-182 (owner, 29 Oct 2026): "it cancels my response and refreshes the whole page". When Claude publishes a new
// version the open page reloads; what he was typing, his tab and his place must survive that. Every keystroke in a
// reply box is kept on this phone (by entry number or feature id) until it is sent, and put back after any reload.
const draftKey = (el) => {
  const m = /^(note|fnote|rvnote)(\d+)$/.exec(el.id || "");
  if (!m) return null;
  if (m[1] === "note") return "e" + m[2];
  if (m[1] === "rvnote") return "r" + m[2];
  const f = DATA.backlog[Number(m[2])];
  return f ? "f" + f.id : null;
};
let drafts = {};
try { drafts = JSON.parse(ls.get("inbox-drafts") || "{}") || {}; } catch (e) { drafts = {}; /* quiet: a broken store starts empty */ }
const saveDrafts = () => ls.set("inbox-drafts", JSON.stringify(drafts));
// A reply already sent (it is in the page now) needs no draft.
Object.keys(drafts).forEach((k) => {
  if ((k[0] === "e" && DATA.answers[k.slice(1)]) || (k[0] === "f" && DATA.notes[k.slice(1)])) delete drafts[k];
  if (k[0] === "r" && DATA.approvals[k.slice(1)] && DATA.approvals[k.slice(1)].comment === drafts[k].trim()) delete drafts[k];
});
saveDrafts();
function restoreDrafts(root) {
  root.querySelectorAll("textarea[id]").forEach((ta) => {
    const k = draftKey(ta);
    if (!k || !drafts[k] || ta.value) return;
    ta.value = drafts[k];
    const panel = ta.closest(".fpanel");
    if (panel && panel.hidden) {
      panel.hidden = false;
      const b = document.querySelector('[data-p="' + panel.id + '"]');
      if (b) b.setAttribute("aria-expanded", "true");
    }
  });
}
document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.tagName !== "TEXTAREA") return;
  const k = draftKey(t);
  if (!k) return;
  if (t.value.trim()) drafts[k] = t.value; else delete drafts[k];
  saveDrafts();
});
// Any reload (his own save or Claude's publish) comes back to the same tab and place.
window.addEventListener("pagehide", () => {
  try { keepPlace(); keepTab(); } catch (e) { /* quiet: best effort while the page goes away */ }
});
// Owner, 30 Nov 2026: "bring all items from fix approvals ... under a new tab called review approval ... a comment
// box for me to leave comments and button for approve so the change can be marked ready for release".
// Approve only marks the item "Ready for release". It never releases anything: a release still needs his word.
function reviewCard(it) {
  const a = DATA.approvals[it.num] || {};
  const ok = Boolean(a.ok);
  const said = a.comment ? '<p class="rvsaid"><b>Your comment' + (a.at ? " (" + esc(a.at) + ")" : "") + ":</b> " + esc(a.comment) + "</p>" : "";
  // R-778 (owner, 1 Dec 2026) and R-889 (owner, 4 Dec 2026): one card = one problem, always in this order:
  // Before / The problem / The fix / Pictures / Decisions I made / Serious things the checks found / Needs your yes.
  // A part shows only when it has something. Every part is plain text (escaped). Proof sits under them, closed.
  const part = (label, body, cls) => (body ? '<div class="rvpart' + (cls ? " " + cls : "") + '"><dt>' + label + "</dt><dd>" + body + "</dd></div>" : "");
  const list = (xs) => (xs.length ? '<ul class="rvul">' + xs.join("") + "</ul>" : "");
  const links = (it.links || []).map((l) => /^https:\/\//.test(l.href || "")
    ? '<li><a href="' + esc(l.href) + '" target="_blank" rel="noopener">' + esc(l.text || l.href) + "</a></li>" : "").join("");
  const pics = (it.imgs || []).length && !String(it.html || "").includes("<img")
    ? it.imgs.map((s) => '<figure><img src="' + esc(s) + '" alt="" loading="lazy"></figure>').join("") : "";
  const nopic = it.ui && !links && !(it.imgs || []).length ? "Pictures not added yet. Claude adds the Today and After pictures from the next test run." : "";
  const pictures = links ? '<ul class="rvul">' + links + "</ul>" + pics : pics ? pics + "" : nopic ? '<span class="rvnopic">' + nopic + "</span>" : "";
  const dec = list((it.decisions || []).map((x) => "<li><b>" + esc(x.date) + ":</b> " + esc(x.text) + "</li>"));
  const ser = list((it.serious || []).map((x) => "<li>" + esc(x) + "</li>"));
  const body = '<dl class="rvbpf">' + part("Before", esc(it.before)) + part("The problem", esc(it.problem)) + part("The fix", esc(it.fix)) +
    part("Pictures", pictures) + part("Decisions I made", dec) + part("Serious things the checks found", ser, "rvser") +
    part("Needs your yes", it.needs_yes ? esc(it.needs_yes) : "", "rvyes") + "</dl>";
  const reply = it.reply && it.reply.text && (a.comment || a.at) ? '<p class="rvreply"><b>' + "Claude's reply" + (it.reply.at ? " (" + esc(it.reply.at) + ")" : "") +
    ":</b> " + esc(it.reply.text) + "</p>" : "";
  const form = '<div class="rvform">' + said + reply +
    '<label for="rvnote' + it.num + '">' + (a.comment ? "Change your comment" : "Your comment (optional)") + "</label>" +
    '<textarea id="rvnote' + it.num + '" rows="2" placeholder="e.g. Good, but make the button bigger"></textarea>' +
    '<div class="actions">' +
    (ok ? '<button class="btn ghost quiet" data-act="rvundo" data-n="' + it.num + '">Take back approval</button>'
        : '<button class="btn" data-act="rvok" data-n="' + it.num + '">Approve: ready for release</button>') +
    '<button class="btn ghost" data-act="rvsave" data-n="' + it.num + '">Save comment</button>' +
    '<span class="msg" id="rvmsg' + it.num + '" role="status"></span></div>' +
    '<p class="hint">Approve marks this change ready for the next release. It does not release anything.</p></div>';
  const open = rvPending(it);
  return '<details class="rv" id="rv' + it.num + '"' + (open ? " open" : "") + "><summary>" +
    '<span class="num">' + it.num + '</span><span class="t"><h3>' + esc(it.title) + "</h3>" +
    '<span class="rvtag' + (ok ? " ok" : a.comment ? " said" : "") + '">' + (ok ? "Approved" + (a.at ? " · " + esc(a.at) : "")
      : a.comment ? (reply ? "You commented · Claude replied" : "You commented · Claude is answering") : "Waiting for you") + "</span>" +
    '<span class="rvwas">' + esc(it.status) + "</span></span>" + CHEV + "</summary>" +
    '<div class="rvbody">' + body + (it.html ? '<details class="rvmore"><summary>Details and proof</summary><div class="rvbody">' + it.html + "</div></details>" : "") +
    "</div>" + form + "</details>";
}
// Owner, 30 Nov 2026: "Whatever was already reviewed and approved is collapsed and whatever is pending is not and
// I have buttons at the top to go through it." Same as the old Fix Approvals page.
function rvPending(it) { return !it.reviewed && !(DATA.approvals[it.num] || {}).ok; }
function rvJump(n) {
  const card = $("rv" + n);
  if (!card) return;
  const box = card.closest("details.rvdone");
  if (box) box.open = true;
  card.open = true;
  arrive(card);
}
// R-776 (owner, 1 Dec 2026): overall fix status at the very top, counted from the fix list at every rebuild.
function fixStatusHtml() {
  const fs = DATA.fixStatus || {};
  if (!fs.fam) return '<section class="fixst"><h3>Overall fix status</h3><p class="hint">Not counted in this build: the fix list was not found.</p></section>';
  const n = (x) => Number(x || 0).toLocaleString("en-IN");
  const sum = (o) => o.fixed + o.doing + o.waiting + o.todo;
  const all = { fixed: fs.fam.fixed + fs.other.fixed, doing: fs.fam.doing + fs.other.doing,
    waiting: fs.fam.waiting + fs.other.waiting, todo: fs.fam.todo + fs.other.todo };
  const pct = (o) => (sum(o) ? Math.round((100 * o.fixed) / sum(o)) : 0);
  const nb = (x, q) => (x ? '<button class="fxn" data-act="fxshow" data-q="' + q + '">' + n(x) + "</button>" : '<span class="fx0">0</span>');
  const cross = (title, dim, rows, src) => '<h4 class="fxh">' + title + '</h4><table class="fixtab"><thead><tr><th></th><th scope="col">Fixed</th><th scope="col">Being fixed</th><th scope="col">Waits for you</th><th scope="col">Not started</th></tr></thead><tbody>' +
    rows.map(([key, label]) => { const o = (src || {})[key] || { fixed: 0, doing: 0, waiting: 0, todo: 0 };
      return '<tr><th scope="row">' + label + "</th>" + ["fixed", "doing", "waiting", "todo"].map((k) => "<td>" + nb(o[k], dim + "|" + key + "|" + k) + "</td>").join("") + "</tr>"; }).join("") + "</tbody></table>";
  return '<section class="fixst"><h3>Overall fix status</h3>' +
    '<p class="hint">Counted on ' + esc(fs.made) + " from the fix list, at every tracker rebuild. The audit found " + n(fs.findings) +
    " problems. They share " + n(fs.families) + " causes. A problem group = one cause, so one fix clears many problems.</p>" +
    '<div class="fixbar" role="img" aria-label="' + pct(all) + ' percent fixed"><span style="width:' + pct(all) + '%"></span></div>' +
    '<p class="fixpct">' + pct(all) + "% fixed: " + n(all.fixed) + " of " + n(sum(all)) + "</p>" +
    (fs.surf ? cross("By part of the product", "p", FX_PARTS, fs.surf) + cross("By how serious", "v", FX_GRADES, fs.sev) +
      '<p class="hint">Tap any number to see that list. Fixed = built and tested. Members get it after your next release.</p>' +
      '<button class="fxlink" data-act="fxshow" data-q="">See the serious problems list</button>' : "") + "</section>";
}
const FX_PARTS = [["phone", "Phone app"], ["watch", "Watch app"], ["admin", "Gym admin panel"], ["hq", "Headquarters (HQ)"], ["web", "Website"], ["server", "Server (behind the scenes)"]];
const FX_GRADES = [["S1", "S1 most dangerous"], ["S2", "S2 serious"], ["S3", "S3 medium"], ["S4", "S4 small"], ["none", "Not graded (your finds)"]];
const FX_STATE = { fixed: "Fixed", doing: "Being fixed", waiting: "Waits for you", todo: "Not started" };
// R-889 (owner, 4 Dec 2026): "we had this system where you had these numbers I could tap on and the ones that are
// already done goes away ... you started adding stuff on top of the table that is supposed to be on the top".
// Then (owner, 4 Dec 2026): "The overall fixed status table goes at the very top and then comes all those numbered
// buttons". Order: title, overall fix status table, jump-number row, cards. A card he approves on this page leaves
// the row and the list at once (render() runs again) and waits in a closed "Approved" part until the next rebuild
// moves it to the archive file. Archived cards are listed, closed, at the very bottom.
function reviewHtml() {
  const wait = DATA.review.filter(rvPending);
  const done = DATA.review.filter((it) => !rvPending(it));
  let out = '<div class="tabhead"><h2>Release approval</h2></div>';
  out += fixStatusHtml();
  const btn = (it) => '<button class="' + ((DATA.approvals[it.num] || {}).comment ? "said" : "wait") + '" data-act="rvjump" data-n="' + it.num +
    '" aria-label="Card ' + it.num + '">' + it.num + "</button>";
  out += '<nav class="rvnav" aria-label="Jump to a card">' +
    (wait.length ? '<div class="rvjump">' + wait.map(btn).join("") + "</div>" : '<p class="hint">Nothing waits for you.</p>') + "</nav>" +
    '<p class="hint">Tap a number to jump to its card. Orange = waits for you. Blue = you commented: read the reply from Claude. ' +
    "Each card is one problem: before, the problem, the fix, then my decisions and anything serious the checks found.</p>";
  if (wait.length) out += '<div class="rvlist">' + wait.map(reviewCard).join("") + "</div>";
  if (done.length) out += '<details class="rvdone" id="rvdone"><summary>Approved: ' + done.length + " (tap to open; they leave at the next update)</summary>" +
    '<div class="rvlist">' + done.map(reviewCard).join("") + "</div></details>";
  if (DATA.reviewOrder) out += '<details class="rv" id="rvorder"><summary><span class="t"><h3>Fix order: what comes next</h3></span>' + CHEV +
    '</summary><div class="rvbody">' + DATA.reviewOrder + "</div></details>";
  if (DATA.reviewArchive.length) out += '<details class="rvdone" id="rvarch"><summary>Archived: ' + DATA.reviewArchive.length +
    " cards you already saw, approved or that were folded into a card (tap to open)</summary><ul class=\"rvul\">" +
    DATA.reviewArchive.map((x) => "<li><b>" + esc(x.num) + ".</b> " + esc(String(x.title).replace(/<[^>]+>/g, "")) + ' <span class="rvwas">' + esc(x.why) + "</span></li>").join("") +
    "</ul></details>";
  return out + fxListHtml("");
}
// R-776 (owner, 1 Dec 2026): "that number to be a hyperlink and then somewhere down that page a quick summary of all
// the high issues and which ones are fixed". q = "dim|value|state"; "" = the serious (S1 and S2) list.
function fxListHtml(q) {
  const fs = DATA.fixStatus || {};
  if (!fs.items) return "";
  const part = Object.fromEntries(FX_PARTS);
  const li = (i) => '<li><span class="fxk">' + esc(i.k) + "</span> " + esc(i.t || "(no title)") + ' <span class="fxm">' +
    esc(part[i.s] || i.s) + (i.v ? " · " + esc(i.v) : "") + (i.st === "fixed" ? "" : " · " + FX_STATE[i.st]) + "</span></li>";
  const ul = (xs) => (xs.length ? '<ul class="fxul">' + xs.map(li).join("") + "</ul>" : '<p class="hint">None.</p>');
  const rank = { S1: 0, S2: 1, doing: 0, waiting: 1, todo: 2 };
  const sort = (xs) => xs.slice().sort((a, b) => (rank[a.v] - rank[b.v]) || ((rank[a.st] ?? 3) - (rank[b.st] ?? 3)) || a.k.localeCompare(b.k));
  let body;
  if (!q) {
    const hi = fs.items.filter((i) => i.v === "S1" || i.v === "S2");
    const open = sort(hi.filter((i) => i.st !== "fixed")), shut = sort(hi.filter((i) => i.st === "fixed"));
    body = "<h3>Serious problems (S1 and S2)</h3>" +
      '<p class="hint">S1 = most dangerous. S2 = serious. ' + open.length + " not fixed yet, " + shut.length + " fixed.</p>" +
      '<h4 class="fxh">Not fixed yet (' + open.length + ")</h4>" + ul(open) + '<h4 class="fxh">Fixed (' + shut.length + ")</h4>" + ul(shut);
  } else {
    const [dim, val, st] = q.split("|");
    const pick = fs.items.filter((i) => i.st === st && (dim === "all" || (dim === "fam" && /^[A-D]-\d+$/.test(i.k)) ||
      (dim === "oth" && !/^[A-D]-\d+$/.test(i.k)) || (dim === "p" && i.s === val) || (dim === "v" && (val === "none" ? !["S1", "S2", "S3", "S4"].includes(i.v) : i.v === val))));
    const what = dim === "p" ? part[val] : dim === "v" ? Object.fromEntries(FX_GRADES)[val] : dim === "fam" ? "Audit problem groups" : dim === "oth" ? "Your finds and other work" : "All";
    body = "<h3>" + esc(what) + ": " + FX_STATE[st] + " (" + pick.length + ")</h3>" + ul(sort(pick)) +
      '<button class="fxlink" data-act="fxshow" data-q="">Back to serious problems</button>';
  }
  return '<section class="fixst" id="fxlist">' + body + "</section>";
}
function fxShow(q) {
  const box = $("fxlist");
  if (!box) return;
  box.outerHTML = fxListHtml(q || "");
  $("fxlist").scrollIntoView({ behavior: "smooth", block: "start" });
}
function rvTap(n, ok) {
  const it = DATA.review.find((x) => x.num === n);
  if (!it) return;
  const msg = $("rvmsg" + n) || $("findmsg"); // Undo can be tapped from the note when the card is not on screen
  const typed = (($("rvnote" + n) || {}).value || "").trim().slice(0, 2000);
  const before = DATA.approvals[n] ? { ...DATA.approvals[n] } : null;
  const comment = typed || (before && before.comment) || "";
  if (ok === null && !typed) { msg.textContent = "Write your comment first."; return; }
  const next = { comment, ok: ok === null ? Boolean(before && before.ok) : ok, at: stamp() };
  const done = ok === true ? "Item " + n + " is ready for release." : ok === false ? "Item " + n + ": approval taken back." : "Comment saved on item " + n + ".";
  save(() => { DATA.approvals[n] = next; delete drafts["r" + n]; saveDrafts(); },
    () => { if (before) DATA.approvals[n] = before; else delete DATA.approvals[n]; }, msg,
    "Item " + n + " (" + it.title.replace(/<[^>]+>/g, "") + "): " + (next.ok ? "approved" : "not approved") + (comment ? ". Comment: " + comment : ""), done,
    ok === true ? n : 0);
}
function render() {
  renderTabs();
  $("chatbar").hidden = Boolean(query) || !(filter === "waiting" || filter === "all");
  if ($("chatbar").hidden) closeRename();
  const v = $("view");
  v.innerHTML = query ? searchHtml() : filter === "home" ? homeHtml() : filter === "waiting" ? waitingHtml() : filter === "all" ? qaHtml() : filter === "backlog" ? backlogHtml() : filter === "review" ? reviewHtml() : mineHtml();
  enhance(v);
  restoreDrafts(v);
  ls.set("inbox-blkind", blKind || "");
  ls.set("inbox-blgroup", blGroup);
}

// One save at a time: each one publishes the whole page, and the view reloads after it.
let saving = false;
// Owner, 1 Dec 2026: the note after Approve has Undo, for a mistaken tap. It stays 8 s instead of 4.
function toast(text, undoN) {
  const t = $("toast"), u = $("toastundo");
  $("toasttext").textContent = text;
  u.hidden = !undoN;
  u.onclick = undoN ? () => { t.hidden = true; clearTimeout(toast.h); rvTap(undoN, false); } : null;
  t.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => { t.hidden = true; }, undoN ? 8000 : 4000);
}
async function save(change, undo, msg, copyText, doneText, undoN) {
  if (saving) return;
  saving = true; // before the await, so a second quick tap can't start a second save
  let artifact = null;
  try { artifact = await claude.use("artifact"); } catch (e) { artifact = null; /* quiet: treated as "not available" below */ }
  if (!artifact) { saving = false; showCopy(msg, "Saving isn't available here.", copyText); return; }
  change();
  msg.textContent = "Saving…";
  try {
    keepPlace(); keepTab();
    if (doneText) ss.set("inbox-toast", JSON.stringify({ text: doneText, at: Date.now(), undo: undoN || 0 }));
    await artifact.publish(pageHtml()); // this view reloads to the saved page
    // If the view has not reloaded (yet), show the saved state here.
    saving = false;
    render();
    if (doneText) toast(doneText, undoN);
  } catch (err) {
    ss.del("inbox-toast");
    undo();
    saving = false;
    const code = err && err.code;
    if (code === "conflict") { msg.textContent = "The page changed meanwhile; it is reloading. Try again after it opens."; return; }
    showCopy(msg, code === "not_writer" || code === "not_granted" ? "This view can't save." : "Couldn't save (" + (code || "error") + ").", copyText);
  }
}
function send(n) {
  const e = entryOf(n);
  const mine = picks[n] || {};
  const msg = $("msg" + n);
  const note = ($("note" + n).value || "").trim().slice(0, 2000);
  const chosen = e.decides.map((d, qi) => ({ q: d.q, key: mine[qi], text: (d.opts.find((o) => o.key === mine[qi]) || {}).text || "" })).filter((p) => p.key);
  if (!chosen.length && !note) { msg.textContent = e.decides.length ? "Pick an answer or write a comment first." : "Write your reply first."; return; }
  const answer = { picks: chosen, note, at: stamp() };
  const kept = picks[n];
  save(() => { DATA.answers[n] = answer; delete picks[n]; keepPicks(); },
    () => { delete DATA.answers[n]; if (kept) picks[n] = kept; keepPicks(); }, msg, answerText(e, answer),
    "Sent to Claude: your " + (e.decides.length ? "answer" : "reply") + " to #" + n + ".");
}
function agree(n) {
  const e = entryOf(n);
  picks[n] = {};
  e.decides.forEach((d, qi) => { const r = d.opts.find((o) => o.rec); if (r) picks[n][qi] = r.key; });
  keepPicks();
  send(n);
}
function markDone(n, on) {
  const had = n in DATA.done, before = DATA.done[n];
  const e = entryOf(n);
  save(() => { DATA.done[n] = on ? stamp() : false; }, () => { if (had) DATA.done[n] = before; else delete DATA.done[n]; },
    $("tmsg" + n), "Owner inbox #" + e.num + " (" + e.title + "): " + (on ? "task done" : "task not done yet"), on ? "Marked #" + n + " as done. Thank you." : "#" + n + " is open again.");
}
function renameChat() {
  const msg = $("renmsg");
  const name = ($("newname").value || "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (!name) { msg.textContent = "Type a name first."; return; }
  if (/https?:/i.test(name) || name.includes("—")) { msg.textContent = "Leave out links and long dashes."; return; }
  if (name === chatLabel(chat)) { closeRename(); return; }
  if (chats.some((c) => c !== chat && chatLabel(c).toLowerCase() === name.toLowerCase())) { msg.textContent = "Another chat already has this name."; return; }
  const raw = chat, had = raw in DATA.chatNames, before = DATA.chatNames[raw];
  save(() => { DATA.chatNames[raw] = name; }, () => { if (had) DATA.chatNames[raw] = before; else delete DATA.chatNames[raw]; },
    msg, 'Owner inbox: rename the chat "' + chatLabel(raw) + '" to "' + name + '"', "Chat renamed.");
}
function markRead(n, on) {
  const had = n in DATA.read, before = DATA.read[n];
  const e = entryOf(n);
  save(() => { DATA.read[n] = on ? stamp() : false; }, () => { if (had) DATA.read[n] = before; else delete DATA.read[n]; },
    $("rmsg" + n), "Owner inbox #" + e.num + " (" + e.title + "): " + (on ? "read" : "mark as unread"), on ? "#" + n + " marked as read." : "#" + n + " marked as unread.");
}
function markAllRead() {
  const fresh = DATA.entries.filter(inChat).filter(toRead);
  const before = {};
  fresh.forEach((e) => { before[e.num] = e.num in DATA.read ? [DATA.read[e.num]] : null; });
  const when = stamp();
  save(() => { fresh.forEach((e) => { DATA.read[e.num] = when; }); },
    () => { fresh.forEach((e) => { if (before[e.num]) DATA.read[e.num] = before[e.num][0]; else delete DATA.read[e.num]; }); },
    $("rallmsg"), "Owner inbox: read " + fresh.map((e) => "#" + e.num).join(", "), fresh.length + " answers marked as read.");
}
function sendNote(i) {
  const f = DATA.backlog[i];
  const msg = $("fmsg" + i);
  const text = ($("fnote" + i).value || "").trim().slice(0, 2000);
  if (!text) { msg.textContent = "Write your comment first."; return; }
  const had = DATA.notes[f.id];
  save(() => { DATA.notes[f.id] = { group: f.group, name: f.name, text, at: stamp() }; },
    () => { if (had) DATA.notes[f.id] = had; else delete DATA.notes[f.id]; }, msg, noteText(f, text), "Comment sent to Claude.");
}
// R-81 (owner, 22 Oct): he moves a feature between statuses himself; --absorb writes it into the .md.
function moveFeature(i, to) {
  const f = DATA.backlog[i];
  const had = DATA.moves[f.id], before = { status: f.status, kind: f.kind };
  save(() => { DATA.moves[f.id] = { group: f.group, name: f.name, to, at: stamp() }; f.status = to; f.kind = MOVE_KIND[to]; },
    () => { if (had) DATA.moves[f.id] = had; else delete DATA.moves[f.id]; f.status = before.status; f.kind = before.kind; },
    $("mmsg" + i), "Owner inbox feature backlog: " + f.group + " / " + f.name + ": move to " + to, "Moved “" + f.name + "” to " + to + ".");
}
function showCopy(msg, why, text) {
  msg.innerHTML = esc(why) + ' Copy it and paste it in the chat instead: <button class="btn ghost" data-act="copy">Copy</button><pre class="copy">' + esc(text) + "</pre>";
}

// ---- Jumping: R-83 "Go to #51" from anywhere: the right tab, all chats, folded boxes opened ----
function openAround(el) { for (let p = el.parentElement; p; p = p.parentElement) if (p.tagName === "DETAILS") p.open = true; }
function arrive(el) {
  el.setAttribute("tabindex", "-1");
  el.scrollIntoView({ block: "start" });
  el.focus({ preventScroll: true });
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 1600);
}
function clearQuery() { query = ""; $("find").value = ""; }
function goTo(n) {
  const msg = $("findmsg");
  const e = entryOf(n);
  if (!e) { msg.textContent = n ? "There is no #" + n + ". The newest is #" + maxNum + "." : "Type a number, for example 51."; return; }
  msg.textContent = "";
  clearQuery();
  chat = "all"; $("chat").value = "all"; syncRename();
  filter = inWaiting(e) ? "waiting" : "all"; blKind = null; keepTab();
  render();
  // In Waiting, the card (not its line in the index at the top).
  const el = document.querySelector("article#e" + n);
  if (!el) return;
  openAround(el);
  const full = el.querySelector(".fpanel.full");
  if (full) { full.hidden = false; fillBody(full); const fb = el.querySelector('[data-p="' + full.id + '"]'); if (fb) fb.setAttribute("aria-expanded", "true"); }
  arrive(el);
}
function goFeat(id) {
  const i = DATA.backlog.findIndex((f) => f.id === id);
  if (i < 0) return;
  clearQuery(); $("findmsg").textContent = "";
  filter = "backlog"; blKind = null; blGroup = "all"; keepTab();
  render();
  const el = $("f" + i);
  if (el) { openAround(el); arrive(el); }
}
function goTask(i) {
  clearQuery(); $("findmsg").textContent = "";
  filter = "mine"; keepTab();
  render();
  const el = $("t" + i);
  if (el) { openAround(el); arrive(el); }
}
function switchTab(f, sec) {
  clearQuery(); $("findmsg").textContent = "";
  filter = f; keepTab();
  render();
  const s = sec && $(sec);
  if (s) s.scrollIntoView({ block: "start" }); else scrollTo(0, 0);
}

// ---- Chats (R-28) ----
const chats = [...new Set(DATA.entries.map((e) => e.chat))];
$("chat").innerHTML = '<option value="all">All chats (' + chats.length + ")</option>" +
  chats.map((c) => '<option value="' + esc(c) + '">' + esc(chatLabel(c)) + "</option>").join("");
if (chat !== "all" && !chats.includes(chat)) chat = "all";
$("chat").value = chat;
// R-28: "Rename" shows for one picked chat (not for "All chats").
function closeRename() { $("renamebox").hidden = true; $("renmsg").textContent = ""; }
function syncRename() { $("rename").hidden = chat === "all"; if (chat === "all") closeRename(); }
syncRename();

// ---- Events ----
document.addEventListener("toggle", (ev) => {
  const d = ev.target;
  if (!d.dataset) return;
  if (d.dataset.box) doneOpen[d.dataset.box] = d.open;
}, true);
// R-99 (owner, 24 Oct 2026: "Once I have selected an option, I am unable to de-select"): tapping the
// picked answer again takes the pick back. The browser keeps a radio checked, so it is unchecked after it.
let wasPicked = null;
document.addEventListener("pointerdown", (ev) => {
  const opt = ev.target.closest && ev.target.closest(".opt");
  const r = opt && opt.querySelector('input[type="radio"][data-n]');
  wasPicked = r && r.checked ? r : null;
}, true);
document.addEventListener("click", (ev) => {
  const opt = ev.target.closest && ev.target.closest(".opt");
  if (!opt || !wasPicked || opt.querySelector('input[type="radio"][data-n]') !== wasPicked) return;
  const r = wasPicked, n = Number(r.dataset.n);
  wasPicked = null;
  ev.preventDefault();
  setTimeout(() => { r.checked = false; }, 0);
  if (picks[n]) { delete picks[n][r.dataset.q]; if (!Object.keys(picks[n]).length) delete picks[n]; }
  keepPicks();
  opt.classList.remove("on");
  const ag = document.querySelector('button[data-act="agree"][data-n="' + n + '"]');
  if (ag && !picks[n]) ag.hidden = false;
}, true);
document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.id === "rhide") { rateHideDone = t.checked; ls.set("inbox-rhide", t.checked ? "1" : "0"); render(); return; }
  if (t.matches('input[type="radio"][data-n]')) {
    const n = Number(t.dataset.n);
    picks[n] = Object.assign(picks[n] || {}, { [t.dataset.q]: t.value });
    keepPicks();
    t.closest("fieldset").querySelectorAll(".opt").forEach((l) => l.classList.toggle("on", l.contains(t)));
    const ag = document.querySelector('button[data-act="agree"][data-n="' + n + '"]');
    if (ag) ag.hidden = true;
  }
  if (t.matches("select[data-score]")) { pickScore(t); return; }
  if (t.id === "blgroup") { blGroup = t.value; blKind = null; render(); }
  if (t.id === "sortby" && t.value in SORTS) { sortBy = t.value; ls.set("inbox-sort", sortBy); render(); const s = $("sortby"); if (s) s.focus(); }
});
document.addEventListener("click", (ev) => {
  const g = ev.target.closest("a[data-goto]");
  if (g) { ev.preventDefault(); goTo(Number(g.dataset.goto)); return; }
  const fl = ev.target.closest("a[data-feat]");
  if (fl) { ev.preventDefault(); goFeat(fl.dataset.feat); return; }
  const tl = ev.target.closest("a[data-task]");
  if (tl) { ev.preventDefault(); goTask(Number(tl.dataset.task)); return; }
  const tb = ev.target.closest("[data-tab]");
  if (tb) { ev.preventDefault(); switchTab(tb.dataset.tab, tb.dataset.sec); return; }
  const b = ev.target.closest("button[data-act]");
  if (!b) return;
  const n = Number(b.dataset.n);
  const act = b.dataset.act;
  if (act === "rate") { rateTap(b); return; }
  if (act === "ratesave") { rateSave(); return; }
  if (act === "rvjump") { rvJump(n); return; }
  if (act === "fxshow") { fxShow(b.dataset.q); return; }
  if (act === "rvok") { rvTap(n, true); return; }
  if (act === "rvundo") { rvTap(n, false); return; }
  if (act === "rvsave") { rvTap(n, null); return; }
  if (act === "send") send(n);
  if (act === "agree") agree(n);
  if (act === "read") markRead(n, true);
  if (act === "unread") markRead(n, false);
  if (act === "readall") markAllRead();
  if (act === "done") markDone(n, true);
  if (act === "undone") markDone(n, false);
  if (act === "change") { delete DATA.answers[n]; render(); const el = document.querySelector("article#e" + n); if (el) arrive(el); }
  if (act === "fnote") sendNote(Number(b.dataset.i));
  if (act === "move") moveFeature(Number(b.dataset.i), b.dataset.to);
  if (act === "blk") { blKind = b.dataset.k || null; render(); }
  if (act === "renote") { delete DATA.notes[DATA.backlog[Number(b.dataset.i)].id]; render(); }
  if (act === "panel") {
    const p = $(b.dataset.p);
    const open = p.hidden;
    p.hidden = !open;
    b.setAttribute("aria-expanded", String(open));
    if (open && p.classList.contains("full")) fillBody(p);
    // Only a comment or reply panel takes the keyboard; an answer panel opens on its choices.
    if (open && /^fp(note|reply)/.test(p.id)) { const ta = p.querySelector("textarea"); if (ta) ta.focus(); }
  }
  if (act === "seen") { seen.base = snapNow(); seen.baseAt = Date.now(); ls.set("inbox-seen", JSON.stringify(seen)); render(); }
  if (act === "clearq") { clearQuery(); render(); $("find").focus(); }
  if (act === "copy") {
    const pre = b.parentElement.querySelector("pre.copy");
    navigator.clipboard.writeText(pre.textContent).then(() => { b.textContent = "Copied"; }, () => {
      const r = document.createRange(); r.selectNodeContents(pre); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); b.textContent = "Selected: copy it";
    });
  }
});
let typing = null;
$("find").addEventListener("input", () => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    const was = Boolean(query);
    query = $("find").value.trim();
    $("findmsg").textContent = "";
    render();
    if (query || was) scrollTo(0, 0);
  }, 150);
});
$("find").addEventListener("keydown", (ev) => { if (ev.key === "Escape") { clearQuery(); $("findmsg").textContent = ""; render(); } });
$("findform").addEventListener("submit", (ev) => {
  ev.preventDefault();
  clearTimeout(typing);
  const v = $("find").value.trim();
  const nm = v.match(/^#?(\d{1,4})$/);
  if (nm) { $("find").blur(); goTo(Number(nm[1])); return; }
  const fm = v.match(/^f-?(\d{1,4})$/i);
  const ff = fm && DATA.backlog.find((f) => f.num === Number(fm[1]));
  if (ff) { $("find").blur(); goFeat(ff.id); return; }
  const tm = v.match(/^t-?(\d{1,4})$/i);
  const ti = tm ? DATA.mine.findIndex((t) => t.num === Number(tm[1])) : -1;
  if (ti >= 0) { $("find").blur(); goTask(ti); return; }
  if (!v) { $("findmsg").textContent = "Type a number (for example 51) or a word."; return; }
  query = v; render(); scrollTo(0, 0); $("find").blur(); // closes the phone keyboard on the results
});
$("chat").addEventListener("change", (ev) => { chat = ev.target.value; ls.set("inbox-chat", chat); syncRename(); render(); });
$("rename").addEventListener("click", () => { $("newname").value = chatLabel(chat); $("renmsg").textContent = ""; $("renamebox").hidden = false; $("newname").focus(); $("newname").select(); });
$("rencancel").addEventListener("click", closeRename);
$("rensave").addEventListener("click", renameChat);
$("newname").addEventListener("keydown", (ev) => { if (ev.key === "Enter") renameChat(); if (ev.key === "Escape") closeRename(); });
document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.f)));
// The sticky bar's real height, so a jump lands below it, not under it.
const bar = document.querySelector("header.bar");
const setBar = () => document.documentElement.style.setProperty("--hdr", bar.offsetHeight + "px");
setBar();
if (window.ResizeObserver) new ResizeObserver(setBar).observe(bar);

render();
// After a save the page reloads: back to the same place, with a short "Saved" note.
const keptY = Number(ss.get("inbox-y"));
ss.del("inbox-y");
if (keptY) requestAnimationFrame(() => scrollTo(0, keptY));
try { const t = JSON.parse(ss.get("inbox-toast") || "null"); ss.del("inbox-toast"); if (t && Date.now() - t.at < 20000) toast(t.text, t.undo); } catch (e) { /* no note */ }
// A link that ends in #51 (or #e51) opens at that entry.
const fromHash = () => { const m = (location.hash || "").match(/^#e?(\d{1,4})$/); if (m) goTo(Number(m[1])); };
if (!keptY) fromHash();
window.addEventListener("hashchange", fromHash);
</script>
"""


_LOAD_TRUTH = object()


def mark_shipped(text, truth=_LOAD_TRUTH, tag_for=None, now=None):
    """R-233 (owner, 31 Oct 2026: "they are now released ... I shouldn't have to tell you this every time").
    R-667 (family D-01, 29 Nov 2026): a TAG is not Play. A backlog row at "Next release" whose F-id is named in a
    commit that a release tag holds moves to "Live" only when Google Play really serves that release to every
    member (docs/release/store-truth.json, a machine read of the public Play page + Play's track list, taken
    from origin/main when it is newer). A row the old rule flipped for a version Play does not serve goes back.
    A store read that is missing, older than 7 days or unknown moves nothing either way. Admin app rows and
    watch rows are held back (a phone release proves neither). scripts/ci/store_truth.py has the rules."""
    import subprocess
    from datetime import datetime, timedelta, timezone
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "ci"))
    import store_truth
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    def git(*a):
        try:
            return subprocess.run(["git", "-C", root, *a], capture_output=True, text=True, timeout=30).stdout
        except Exception as e:  # quiet: no git here = nothing flipped, said once
            print("mark_shipped: git not usable (" + str(e) + "); rows left as they are")
            return ""

    def first_tag(fid):
        commits = git("log", "--format=%H", "-E", r"--grep=\b" + fid + r"\b").split()
        if not commits:
            return None
        # The NEWEST commit naming the item (15 Nov 2026): the oldest one is often a note that only named it
        # (F217 was first named in the 0.78.0 review notes, inside v0.78.0), which flipped unreleased work to Live.
        tags = git("tag", "--contains", commits[0], "--sort=creatordate", "--list", "v*").split()
        return tags[0] if tags else None

    if truth is _LOAD_TRUTH:
        truth = store_truth.load_truth(root)
    text, rep = store_truth.apply_live_truth(text, truth, tag_for or first_tag, now or datetime.now(timezone.utc))
    print("R-667: " + rep["line"])
    for f in rep["flipped"]:
        print("R-667: Google Play serves it, now Live: " + f)
    for f in rep["back"]:
        print("R-667: back to Next release (Play does not serve it yet): " + f)
    for f in rep["held"]:
        print("R-667: stays Next release: " + f)
    return text, len(rep["flipped"]) + len(rep["back"])


def main(argv):
    # Group names hold marks like "↔" that Windows' default console code page cannot print.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if len(argv) in (3, 4) and argv[1] == "--absorb":
        answers = absorb(open(argv[2], encoding="utf-8").read(), argv[3] if len(argv) == 4 else INBOX)
        print("read taps written into the inbox; answers and replies to act on: " + str(len(answers)))
        for num, a in sorted(answers.items(), key=lambda kv: -int(kv[0])):
            print(json.dumps({"num": int(num), **a}, ensure_ascii=False))
        saved = page_data(open(argv[2], encoding="utf-8").read())
        for old, new in (saved.get("chatNames") or {}).items():
            print("chat renamed in the inbox: " + json.dumps(old, ensure_ascii=False) + " -> " + json.dumps(new, ensure_ascii=False))
        for num, when in (saved.get("done") or {}).items():
            print(f"task #{num}: " + ("done " + str(when) if when else "not done yet") + " (written into the inbox)")
        for fid, mv in (saved.get("moves") or {}).items():
            print("feature moved by the owner (written into the inbox): " + json.dumps({"feature": fid, **mv}, ensure_ascii=False))
        print("feature ratings saved on the page (written into the inbox): " + str(len(saved.get("ratings") or {})))
        print("R-216 scores on the page (written into the inbox): " + str(len(saved.get("scores") or {})))
        changed = absorb_review(saved)
        print("review approvals changed on the page (written into docs/review-approval.json): " + str(len(changed)))
        for num, a in sorted(changed.items(), key=lambda kv: -int(kv[0])):
            print(json.dumps({"item": int(num), **a}, ensure_ascii=False))
        notes = saved.get("notes") or {}
        print("feature comments to act on (write each into the inbox as a new entry): " + str(len(notes)))
        for fid, n in notes.items():
            print(json.dumps({"feature": fid, **n}, ensure_ascii=False))
        return 0
    if len(argv) not in (2, 3):
        print(__doc__)
        return 2
    md_path = argv[2] if len(argv) == 3 else INBOX
    with open(md_path, encoding="utf-8") as f:
        text, added = ensure_fids(f.read())
    text, tadded = ensure_tids(text)
    text, shipped = mark_shipped(text)
    # R-949 (owner, 9 Dec 2026: "You can't keep giving me the older issues"): no page while a row still reads
    # Planned / Waiting for you and a card whose findings name it is already in a release tag.
    import shipped_by_card
    stale = shipped_by_card.find(shipped_by_card.open_backlog_rows(text))
    if stale:
        for rid, card, tag in stale:
            print("R-949 BUILT? %s is still open, but card %s is in %s." % (rid, card, tag))
        print("R-949: page NOT built. Move each row (Next release / Live), or add the pair with the reason it stays "
              "open to docs/system-map/shipped-checked.json, then build again.")
        return 3
    if added or tadded or shipped:
        with open(md_path, "w", encoding="utf-8") as f:
            f.write(text)
        print("R-214/R-216: IDs given to %d new backlog rows and %d new tasks (commit docs/OWNER-INBOX.md)" % (added, tadded))
    try:  # R-233: keep Claude's notes small on every build
        import trim_notes
        moved = trim_notes.trim()
        if moved:
            print("R-233: moved %d old note entries to docs/CLAUDE-NOTES-ARCHIVE.md (commit both)" % moved)
    except Exception as e:  # quiet: a notes trim must never stop the tracker build
        print("trim_notes failed: %s" % e)
    page = build(md_path)
    with open(argv[1], "w", encoding="utf-8") as f:
        f.write(page)
    print("wrote " + argv[1])
    text = open(md_path, encoding="utf-8").read()
    missing, stale = priority_gaps(parse(text), text)
    for k in missing:
        print("R-96: pending, no Impact/Effort in ## Priority: " + k)
    for k in stale:
        print("R-96: ## Priority row matches nothing (renamed or removed?): " + k)
    for n, label in top_scored(text):
        if n >= 7:
            print("R-216: his score %d (build first): %s" % (n, label))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
