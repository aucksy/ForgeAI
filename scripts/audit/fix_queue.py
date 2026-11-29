"""One ordered fix queue across every source of open work (R-668).

Owner, 29 Nov 2026 (R-666): "Yes, build the queue". Before this, each free helper slot was picked by judgment from
several lists, which is how an S1 audit family (D-01) waited while lower items ran.

Reads (never typed by hand):
  docs/system-map/FIX-PLAN.json   audit families (worst S1..S4, cause, surface) and batches (wave order)
  docs/system-map/FAMILIES.json   each family's finding ids (to match cards by finding)
  docs/OWNER-OBSERVATIONS.md      the owner's own finds (O-xx)
  docs/OWNER-INBOX.md             Feature backlog rows: Planned + "[Fix]" = broken today; other rows give O-rows a title
  docs/changes/*.json             No Gaps cards: which item is in progress, waiting or done
Writes:
  docs/system-map/FIX-QUEUE.md and FIX-QUEUE.json   every open item, ranked
  docs/OWNER-INBOX.md   only the lines between START and END at the top of "## Claude's tasks" (top --top rows)

Order (tiers, never mixed):
  1 S1 audit families, in FIX-PLAN wave order.
  2 His finds broken today: Planned backlog rows marked [Fix] (with their O ids). Regressions, then money, then
    data, then the rest; then by screen; then by F number.
  3 One screen at a time: his other open finds about the member app's screens (areas Workout, Watch, Sign-in,
    Splash) and open cards that match no source item. Screens: active workout, watch, finish, sign-in, start,
    gym tab, profile. Inside a screen: Doing, Waiting, To do; then by id.
  4 S2 audit families, in FIX-PLAN wave order.
  5 Other work in progress (open cards that match no source item and are off the member screens), his features
    (his other open finds), his ideas, then polish (S3, then S4 families, in wave order).
  His Planned backlog rows without [Fix] are features he keeps in the backlog; they are not queued (brief, R-668).

Cards: a card covers an item when its title or findings name the item's O/F id, its title or family text names the
family id, or its findings overlap the family's finding ids. A done card closes an item only when it names it or
holds all of the family's findings, and no open card covers it. Active card = Doing, waiting card = Waiting.
A card that covers nothing and touches ["none"] (audit tooling) is listed as unplaced, not ranked.

"Waits for your yes" (owner's hard rule, 29 Nov 2026: every UI/UX change goes through him first): set for each of
his features and ideas, and for any item whose text has a design word (button, layout, words, tap, colour, target,
suggestion, prompt...) or has no plumbing word either (unsure = set). A screen showing a false fact or lost data,
server, money and privacy plumbing, tests and CI are not UI/UX by his rule, so words that only say something is on
a screen (screen, shows, line, status) do not set it on their own. Families are judged on cause + guard.

Usage: python scripts/audit/fix_queue.py [--root DIR] [--top 15] [--date YYYY-MM-DD] [--no-inbox]
"""
import argparse
import datetime
import glob
import json
import os
import re
import sys

PLAN = os.path.join("docs", "system-map", "FIX-PLAN.json")
FAMILIES = os.path.join("docs", "system-map", "FAMILIES.json")
OBSERVATIONS = os.path.join("docs", "OWNER-OBSERVATIONS.md")
INBOX = os.path.join("docs", "OWNER-INBOX.md")
CARDS = os.path.join("docs", "changes")
OUT_MD = os.path.join("docs", "system-map", "FIX-QUEUE.md")
OUT_JSON = os.path.join("docs", "system-map", "FIX-QUEUE.json")

START = "<!-- fix-queue:start -->"
END = "<!-- fix-queue:end -->"

TIER_NAMES = {
    1: "Most dangerous audit problems (S1)",
    2: "Your finds, broken today",
    3: "Your other finds, screen by screen",
    4: "Serious audit problems (S2)",
    5: "Other work, features, ideas, then smaller audit problems",
}
GROUP_ORDER = {"work": 0, "feature": 1, "idea": 2, "polish": 3}
GROUP_NAME = {"work": "other work in progress", "feature": "feature", "idea": "idea",
              "polish": "smaller audit problem"}
STATUS_ORDER = {"Doing": 0, "Waiting": 1, "To do": 2}
INBOX_STATUS = {"Doing": "Doing", "Waiting": "Blocked", "To do": "To do"}
CARD_STATUS = {"active": "in progress", "waiting": "waits for your answers", "done": "done", "skipped": "skipped"}
SURFACE_NAME = {"phone": "Member app", "panel": "Admin app", "server": "Server", "hq": "HQ dashboard",
                "watch": "Watch", "web": "Website"}
UI_TOUCHES = {"screen", "words", "numbers", "workout_flow"}  # a card's touches that mean people see the change

# (key, name, pattern). Checked in this order to name an item's screen; SCREEN_RANK is the tier-3 order.
SCREENS = (
    ("admin", "Admin app", r"\badmin\b"),
    ("finish", "Finish screen", r"finish screen|workout complete"),
    ("watch", "Watch workout", r"\bwatch\b"),
    ("active", "Active workout", r"active workout|exercise|\bsets?\b|\breps?\b|rest time|suggestion|drop set|"
                                 r"warm-up|\bkg\b|'i'|target"),
    ("signin", "Sign-in", r"sign-in|sign in|sign-up|sign up|whatsapp|first name|verif"),
    ("start", "Start screen", r"splash|at launch|\blogo"),
    ("gym", "Gym tab", r"gym message|shop order|gym tab|membership"),
    ("profile", "Profile and progress", r"\bprofile\b|\bprogress\b|\bcharts?\b"),
)
SCREEN_NAME = {k: n for k, n, _ in SCREENS}
SCREEN_NAME["other"] = "Other"
SCREEN_RANK = {k: i for i, k in enumerate(("active", "watch", "finish", "signin", "start", "gym", "profile", "admin",
                                           "other"))}
MEMBER_SCREENS = {"active", "watch", "finish", "signin", "start", "gym", "profile"}
AREA_SCREEN = {"workout": "active", "watch": "watch", "sign-in": "signin", "splash": "start", "admin": "admin"}
MEMBER_AREAS = {"workout", "watch", "sign-in", "splash"}

# Design words: the item changes how something looks, reads or is used. Always flagged.
UI_RE = re.compile(
    r"\b(buttons?|taps?|tapp\w*|press\w*|words?|wording|labels?|renam\w*|layout|looks?|colou?rs?|icons?|box|"
    r"boxes|chips?|menus?|sheets?|pop-?ups?|banners?|badges?|tours?|splash|logos?|pictures?|photos?|design\w*|"
    r"steps?|prompts?|tabs?|suggest\w*|targets?|advice|tick|timers?|animation|dial|scroll\w*|drag\w*|"
    r"text|explain\w*|questions?|asks?|asking|reminders?|notifications?)\b", re.I)
# Words that only say something is on a screen (screen, shows, line, row, card, message, status) are deliberately
# NOT design words: a screen showing a false fact or lost data is a plumbing fix by the owner's rule. Such text is
# flagged only when it has no plumbing word either (cannot tell = flagged).
NONUI_RE = re.compile(
    r"\b(server|database|tables?|backups?|restore|erase|delet\w*|tests?|ci|workflows?|crash\w*|privacy|payments?|"
    r"money|stored|stores?|sync\w*|releases?|released|logs?|keys?|tokens?|identity|data|jobs?|limits?|"
    r"quota|heartbeat|outage|alarm|polls?|requests?|migrations?)\b", re.I)

T2_CLASSES = (  # tier 2 inside order: what hurts most first
    ("regression", re.compile(r"regression|repeat bug|\(again\)", re.I)),
    ("money", re.compile(r"\bmoney\b|\bpaid\b|payment|\bprice|\bdues\b|refund", re.I)),
    ("data", re.compile(r"\bsync|\blost\b|\bloses?\b|deleted|not saved|missing|\bdata\b", re.I)),
)

FAMILY_ID_RE = re.compile(r"\b(?![OR]-)[A-Z]-\d{2,3}\b")  # audit family ids; O-xx are his finds, R-xxx cards
OWNER_ID_RE = re.compile(r"\b(O-\d+|F\d+)\b")
FIX_ROW_RE = re.compile(r"^F(\d+)\s+(.+)$")


def waits_for_yes(text):
    """True when the item changes what a person sees, reads or does, or when the text cannot tell (safer).
    A design word always flags; otherwise a plumbing word (server, data, test, crash...) clears it."""
    return bool(UI_RE.search(text or "")) or not NONUI_RE.search(text or "")


def natural(key):
    m = re.match(r"([A-Za-z]+)-?(\d+)", key or "")
    return (m.group(1), int(m.group(2)), key) if m else (key or "", 0, key or "")


def screen_of(*texts, area=""):
    """The screen an item is about: the first text (its title) decides before the longer ones; his area column is
    the fallback when no text names a screen."""
    for text in texts:
        for key, _, pat in SCREENS:
            if re.search(pat, text or "", re.I):
                return key
    return AREA_SCREEN.get((area or "").strip().lower(), "other")


def clip(text, limit=120):
    text = re.sub(r"\s+", " ", (text or "").strip())
    if len(text) <= limit:
        return text
    cut = text[:limit - 3].rsplit(" ", 1)[0].rstrip(",;:")
    return cut + "..."


def plain_title(cause):
    """A family's title: its cause, whole when it fits one glance (the harm often sits in the second half);
    a long cause is cut at its first ', so' / ', because' / ';' clause, then its brackets go."""
    s = re.sub(r"\s+", " ", (cause or "").strip()).rstrip(". ")
    if len(s) > 150:
        for sep in (", so ", ", because ", "; ", " because ", ": "):
            i = s.find(sep)
            if i > 40:
                s = s[:i]
                break
    if len(s) > 150:
        s = re.sub(r"\s*\([^)]*\)", "", s)
    s = clip(s, 150)
    return s if s.endswith("...") else s + "."


def cell(text):
    return re.sub(r"\s+", " ", str(text or "")).replace("|", "/").strip()


def read_text(path):
    with open(path, encoding="utf-8", newline="") as f:
        return f.read()


def table_rows(text, first_cell_re):
    out = []
    for line in text.replace("\r\n", "\n").split("\n"):
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if cells and re.match(first_cell_re, cells[0]):
            out.append(cells)
    return out


def load_backlog(inbox_text):
    t = inbox_text.replace("\r\n", "\n")
    i = t.find("\n## Feature backlog")
    if i < 0:
        return []
    j = t.find("\n## ", i + 5)
    sec = t[i:j if j > 0 else len(t)]
    rows = []
    for cells in table_rows(sec, r"F\d+\s"):
        if len(cells) < 3:
            continue
        m = FIX_ROW_RE.match(cells[0])
        details, how = cells[2], (cells[3] if len(cells) > 3 else "")
        rows.append({"id": "F" + m.group(1), "num": int(m.group(1)), "title": m.group(2).strip(),
                     "status": cells[1], "details": details, "how": how,
                     "fix": "[Fix]" in details, "olinks": re.findall(r"\bO-\d+\b", details + " " + how)})
    return rows


def load_observations(text):
    rows = []
    for cells in table_rows(text, r"O-\d+$"):
        if len(cells) < 4:
            continue
        status = cells[3]
        if re.match(r"(done|built|not mettleup|not doing)", status, re.I):
            kind = "closed"
        elif re.match(r"idea", status, re.I):
            kind = "idea"
        else:
            kind = "open"
        rows.append({"id": cells[0], "area": cells[1], "text": cells[2], "status": status, "kind": kind,
                     "flinks": re.findall(r"\bF\d+\b", cells[2] + " " + status)})
    return rows


def load_cards(root):
    cards = []
    for path in sorted(glob.glob(os.path.join(root, CARDS, "*.json"))):
        if os.path.basename(path).startswith("_"):
            continue
        try:
            with open(path, encoding="utf-8") as f:
                c = json.load(f)
        except (OSError, ValueError):
            continue
        if not isinstance(c, dict) or not c.get("id"):
            continue
        findings = [str(x) for x in (c.get("findings") or [])]
        named_text = str(c.get("title") or "") + " " + " ".join(findings)
        family = str(c.get("family") or "")
        # The family text names audit families only when it starts with one ("D-01 ...", "C-01 (...) + A-02 ...");
        # a family text that mentions an id in passing ("which is how D-01 slipped") names nothing.
        fam_named = family if FAMILY_ID_RE.match(family.strip()) else ""
        cards.append({"id": c["id"], "status": str(c.get("status") or "").lower(), "title": str(c.get("title") or ""),
                      "family": family, "touches": c.get("touches"),
                      "findings": set(findings),
                      "owner_ids": set(OWNER_ID_RE.findall(named_text)),
                      "family_ids": set(FAMILY_ID_RE.findall(named_text + " " + fam_named))})
    return cards


def touches_of(card):
    return [str(x).strip().lower() for x in (card.get("touches") or [])]


def wave_order(plan):
    order = {}
    for bi, b in enumerate(plan.get("batches") or []):
        for pi, fid in enumerate(b.get("families") or []):
            order.setdefault(fid, (b.get("wave") or 999, bi, pi))
    return order


def family_members(root):
    path = os.path.join(root, FAMILIES)
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    out = {}
    for m in data.get("masters") or []:
        for s in m.get("sub_families") or []:
            out[s["id"]] = set(s.get("members") or [])
    return out


def new_item(key, kind, title, sources, flag_text, tier, group="", screen="other", order=()):
    return {"key": key, "kind": kind, "title": title, "sources": list(dict.fromkeys(sources)), "flag_text": flag_text,
            "tier": tier, "group": group, "screen": screen, "order": order, "cards": [], "status": "To do"}


def build_queue(root):
    with open(os.path.join(root, PLAN), encoding="utf-8") as f:
        plan = json.load(f)
    members = family_members(root)
    waves = wave_order(plan)
    inbox_text = read_text(os.path.join(root, INBOX))
    backlog = load_backlog(inbox_text)
    by_f = {r["id"]: r for r in backlog}
    obs = load_observations(read_text(os.path.join(root, OBSERVATIONS)))
    cards = load_cards(root)
    items = {}

    # Audit families: S1 -> tier 1, S2 -> tier 4, the rest -> polish.
    for g in plan.get("groups") or plan.get("full") or []:
        worst = str(g.get("worst") or "")
        tier, group = {"S1": (1, ""), "S2": (4, "")}.get(worst, (5, "polish"))
        it = new_item(g["id"], "family", plain_title(g.get("cause")), [g["id"]],
                      str(g.get("cause") or "") + " " + str(g.get("guard") or ""), tier, group,
                      screen=str(g.get("surface") or "other"),
                      order=({"S3": 0, "S4": 1}.get(worst, 2),) + waves.get(g["id"], (999, 0, 0)))
        it["severity"], it["members"] = worst, members.get(g["id"], set())
        items[it["key"]] = it

    # His finds broken today: Planned + [Fix].
    for r in backlog:
        if r["fix"] and r["status"].lower() == "planned":
            text = " ".join((r["title"], r["details"], r["how"]))
            cls = next((i for i, (_, rx) in enumerate(T2_CLASSES) if rx.search(text)), len(T2_CLASSES))
            scr = screen_of(r["title"], r["details"])
            it = new_item(r["id"], "fix", r["title"], [r["id"]] + r["olinks"], text, 2, screen=scr,
                          order=(cls, SCREEN_RANK.get(scr, 99), r["num"]))
            items[it["key"]] = it
    fix_keys = {k for k, it in items.items() if it["kind"] == "fix"}

    # His observations: join the [Fix] rows they belong to; else one item per backlog row (or per O-row).
    closed = []
    for o in obs:
        cands = [r["id"] for r in backlog if o["id"] in r["olinks"]] + o["flinks"]
        cands = list(dict.fromkeys(c for c in cands if c in by_f))
        if o["kind"] == "closed":
            closed.append({"key": o["id"], "why": "his list says: " + o["status"]})
            continue
        fixes = [c for c in cands if c in fix_keys]
        if fixes:
            for c in fixes:
                items[c]["sources"] = list(dict.fromkeys(items[c]["sources"] + [o["id"]]))
                items[c]["flag_text"] += " " + o["text"]
            continue
        open_rows = [c for c in cands if by_f[c]["status"].lower() not in ("live", "not doing", "done")]
        row = by_f[open_rows[0]] if open_rows else None
        key = row["id"] if row else o["id"]
        if key in items:
            items[key]["sources"] = list(dict.fromkeys(items[key]["sources"] + [o["id"]]))
            items[key]["flag_text"] += " " + o["text"]
            continue
        title = row["title"] if row else clip(re.split(r"(?<=\.)\s", o["text"])[0], 120)
        text = o["text"] + (" " + row["title"] + " " + row["how"] if row else "")
        scr = screen_of(row["title"] if row else "", o["text"], area=o["area"])
        if o["kind"] == "idea":
            tier, group = 5, "idea"
        elif o["area"].strip().lower() in MEMBER_AREAS:
            tier, group = 3, ""
            if scr not in MEMBER_SCREENS:
                scr = AREA_SCREEN.get(o["area"].strip().lower(), "active")
        else:
            tier, group = 5, "feature"
        sources = ([row["id"]] if row else []) + [o["id"]]
        items[key] = new_item(key, "owner", title, sources, text, tier, group, screen=scr)

    # Cards: attach, close, or stand alone.
    unplaced = []
    for c in cards:
        hit = False
        for it in items.values():
            if it["kind"] == "family":
                named = it["key"] in c["family_ids"]
                overlap = bool(it["members"] & c["findings"])
                full = bool(it["members"]) and it["members"] <= c["findings"]
            else:
                named = bool(set(it["sources"]) & c["owner_ids"])
                overlap = full = False
            if named or overlap:
                hit = True
                it["cards"].append({"id": c["id"], "status": c["status"], "closes": c["status"] == "done" and
                                    (named or full), "part": not (named or full), "touches": touches_of(c)})
        if hit or c["status"] in ("done", "skipped"):
            continue
        if touches_of(c) == ["none"]:
            unplaced.append({"key": c["id"], "title": clip(c["title"], 160),
                             "why": "a card that matches no source item and changes nothing a person sees (touches "
                                    "none): audit or tool work, not a fix"})
            continue
        scr = screen_of(c["title"], c["family"])
        member = scr in MEMBER_SCREENS
        it = new_item(c["id"], "card", clip(c["title"], 120), [c["id"]], c["title"] + " " + c["family"],
                      3 if member else 5, "" if member else "work", screen=scr)
        it["cards"].append({"id": c["id"], "status": c["status"], "closes": False, "part": False,
                            "touches": touches_of(c)})
        items[it["key"]] = it

    open_items = []
    for it in items.values():
        sts = {x["status"] for x in it["cards"]}
        if any(x["closes"] for x in it["cards"]) and not sts & {"active", "waiting"}:
            closed.append({"key": it["key"], "why": "closed by card " +
                           ", ".join(x["id"] for x in it["cards"] if x["closes"])})
            continue
        # Doing / Waiting only when a card covers the whole item; a card holding some of a family's findings is
        # shown as "part" and the family stays To do, so a free helper can still take the rest.
        whole = {x["status"] for x in it["cards"] if not x["part"]}
        it["status"] = "Doing" if "active" in whole else "Waiting" if "waiting" in whole else "To do"
        open_items.append(it)

    def sort_key(it):
        t = it["tier"]
        if t in (1, 4):
            rest = it["order"][1:]
        elif t == 2:
            rest = it["order"]
        elif t == 3:
            rest = (SCREEN_RANK.get(it["screen"], 99), STATUS_ORDER[it["status"]], natural(it["key"]))
        elif it["group"] == "polish":
            rest = it["order"]
        else:
            rest = (STATUS_ORDER[it["status"]], SCREEN_RANK.get(it["screen"], 99), natural(it["key"]))
        return (t, GROUP_ORDER.get(it["group"], 0), rest)

    open_items.sort(key=sort_key)
    out = []
    for rank, it in enumerate(open_items, 1):
        out.append({"rank": rank, "tier": it["tier"], "tier_name": TIER_NAMES[it["tier"]], "group": it["group"],
                    "key": it["key"], "kind": it["kind"], "title": it["title"], "sources": it["sources"],
                    "severity": it.get("severity", ""), "screen": it["screen"],
                    "screen_name": SCREEN_NAME.get(it["screen"], it["screen"]),
                    "cards": [{"id": x["id"], "status": x["status"], "part": x["part"]} for x in it["cards"]],
                    "status": it["status"],
                    # His new features and ideas always add something a person sees or does; so does an item whose
                    # own open card says it touches a screen, words, numbers or the workout flow.
                    "waits_for_yes": (it["kind"] == "owner" and it["group"] in ("feature", "idea"))
                    or any(x["status"] in ("active", "waiting") and not x["part"] and set(x["touches"]) & UI_TOUCHES
                           for x in it["cards"])
                    or waits_for_yes(it["flag_text"])})
    counts = {"open": len(out), "closed": len(closed), "unplaced": len(unplaced),
              "waits_for_yes": sum(1 for x in out if x["waits_for_yes"]), "tiers": {}}
    for t in TIER_NAMES:
        rows = [x for x in out if x["tier"] == t]
        counts["tiers"][str(t)] = {"name": TIER_NAMES[t], "items": len(rows),
                                   "waits_for_yes": sum(1 for x in rows if x["waits_for_yes"]),
                                   "doing": sum(1 for x in rows if x["status"] == "Doing")}
    closed.sort(key=lambda x: natural(x["key"]))
    return {"items": out, "closed": closed, "unplaced": unplaced, "counts": counts}


def card_text(it):
    return ", ".join(c["id"] + " (" + CARD_STATUS.get(c["status"], c["status"]) +
                     (", covers part of it" if c["part"] else "") + ")" for c in it["cards"])


def where_text(x):
    name = SURFACE_NAME.get(x["screen"]) if x["kind"] == "family" else None
    name = name or x["screen_name"]
    return name + (" / " + GROUP_NAME.get(x["group"], x["group"]) if x["group"] else "")


def yes_text(x):
    if x["status"] == "Doing":
        return "Changes what people see: you see it before it ships."
    return "Waits for your yes: it changes what people see, so you see the fix before it is built."


def render_md(q, date):
    c = q["counts"]
    lines = ["# Fix queue", "",
             "Made %s by a script (scripts/audit/fix_queue.py, R-668); never edit by hand, run the script again. "
             "Claude takes the top item that is not Doing whenever a helper is free." % date, "",
             "The order: 1 the most dangerous audit problems (S1); 2 your finds that are broken today (your backlog "
             "rows marked [Fix]: things that broke again first, then money, then lost data); 3 your other finds, "
             "screen by screen (active workout first, then watch, finish, sign-in, start, gym tab, profile); 4 the "
             "serious audit problems (S2); 5 other work already in progress, your features, your ideas, then the "
             "smaller audit problems (S3, then S4). The audit problems keep the order of the audit's fix plan. Your "
             "other planned features stay in your backlog, not here.", "",
             "\"Waits for your yes\" means the fix changes what a person sees, reads or does (or the text cannot "
             "tell), so you see it before it is built. A row is closed when a finished change card covers all of "
             "it; a card that covers only part of an audit problem is shown, and the rest stays open.", "",
             "Open items: %d (%d wait for your yes). Closed: %d. Not placed in the order: %d." %
             (c["open"], c["waits_for_yes"], c["closed"], c["unplaced"]), "",
             "| Tier | Items | Waits for your yes | Doing |", "|---|---|---|---|"]
    for t, v in c["tiers"].items():
        lines.append("| %s %s | %d | %d | %d |" % (t, v["name"], v["items"], v["waits_for_yes"], v["doing"]))
    for t, name in TIER_NAMES.items():
        rows = [x for x in q["items"] if x["tier"] == t]
        lines += ["", "## %d. %s (%d)" % (t, name, len(rows)), ""]
        if not rows:
            lines.append("Nothing open.")
            continue
        lines += ["| # | What | Sources | Card | Status | Waits for your yes | Where |", "|---|---|---|---|---|---|---|"]
        for x in rows:
            lines.append("| %d | %s | %s | %s | %s | %s | %s |" % (
                x["rank"], cell(x["title"]), cell(", ".join(x["sources"])), cell(card_text(x)) or "-", x["status"],
                "Yes" if x["waits_for_yes"] else "No", cell(where_text(x))))
    lines += ["", "## Closed (%d)" % len(q["closed"]), ""]
    lines += ["- %s: %s" % (x["key"], cell(x["why"])) for x in q["closed"]] or ["None."]
    lines += ["", "## Not placed (%d)" % len(q["unplaced"]), ""]
    lines += ["- %s %s: %s" % (x["key"], cell(x["title"]), cell(x["why"])) for x in q["unplaced"]] or ["None."]
    return "\n".join(lines) + "\n"


TASKS_HEAD_RE = re.compile(r"^## Claude's tasks[^\r\n]*\r?\n", re.M)


def tasks_section(text):
    """(start, end) of the Claude's tasks section in the raw text: from its heading to the line '---'."""
    m = TASKS_HEAD_RE.search(text)
    if not m:
        return None
    e = re.compile(r"^---[ \t]*\r?$", re.M).search(text, m.end())
    return m.start(), (e.start() if e else len(text))


def update_inbox(text, q, top, date, tids):
    """Write the top rows between START and END; return (new text, tids). Nothing outside the markers changes."""
    sec = tasks_section(text)
    if not sec:
        raise SystemExit("fix_queue: no '## Claude's tasks' section in the inbox")
    eol = "\r\n" if "\r\n" in text else "\n"
    s, e = sec
    body = text[s:e]
    a, b = body.find(START), body.find(END)
    has_block = a >= 0 and b > a
    if not has_block and (a >= 0 or b >= 0):
        raise SystemExit("fix_queue: only one fix-queue marker (or the end before the start) in '## Claude's tasks';"
                         " put back both marker lines or remove both, then run again")
    outside = body[:a] + body[b + len(END):] if has_block else body
    used = {int(n) for n in re.findall(r"^\|\s*T(\d+)\s", outside, re.M)}
    nxt = max(used | set(tids.values()) | {0}) + 1
    shown = q["items"][:top]
    rows = []
    for x in shown:
        n = tids.get(x["key"])
        if n is None or n in used:
            n, nxt = nxt, nxt + 1
            tids[x["key"]] = n
        details = "#%d of %d. %s." % (x["rank"], q["counts"]["open"], x["tier_name"])
        if x["waits_for_yes"]:
            details += " " + yes_text(x)
        if x["cards"]:
            details += " Change card " + card_text(x) + "."
        details += " From: " + ", ".join(x["sources"]) + "."
        rows.append("| T%d %s | %s | %s |" % (n, cell(x["title"]), INBOX_STATUS[x["status"]], cell(details)))
    block = eol.join([START,
                      "**Fix queue: the next %d of %d open items** (worked out %s from the audit's fix plan, your "
                      "list of finds, your backlog rows marked [Fix] and the change cards; the full list is the Fix "
                      "queue page of the system map). Order: the most dangerous audit problems, then your finds "
                      "broken today, then your other finds screen by screen (active workout first), then the serious "
                      "audit problems, then the rest. Claude takes the top row that is not Doing." %
                      (len(shown), q["counts"]["open"], date),
                      "",
                      "| Task | Status | Details |",
                      "|---|---|---|"] + rows + [END])
    if has_block:
        new_body = body[:a] + block + body[b + len(END):]
    else:
        m = re.compile(r"^\| Task \|", re.M).search(body)
        at = m.start() if m else TASKS_HEAD_RE.match(body).end()
        new_body = body[:at] + block + eol + eol + body[at:]
    return text[:s] + new_body + text[e:], tids


def write_file(path, content):
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(content)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    ap.add_argument("--top", type=int, default=15)
    ap.add_argument("--date", default=datetime.date.today().isoformat())
    ap.add_argument("--no-inbox", action="store_true")
    args = ap.parse_args(argv)
    root = args.root
    q = build_queue(root)
    tids = {}
    jpath = os.path.join(root, OUT_JSON)
    if os.path.exists(jpath):
        try:
            with open(jpath, encoding="utf-8") as f:
                tids = {str(k): int(v) for k, v in (json.load(f).get("tids") or {}).items()}
        except (OSError, ValueError):
            tids = {}
    if not args.no_inbox:
        ipath = os.path.join(root, INBOX)
        text = read_text(ipath)
        new, tids = update_inbox(text, q, args.top, args.date, tids)
        if new != text:
            write_file(ipath, new)
    data = {"made": args.date, "made_by": "scripts/audit/fix_queue.py (R-668)", "counts": q["counts"],
            "items": q["items"], "closed": q["closed"], "unplaced": q["unplaced"], "tids": tids}
    write_file(jpath, json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    write_file(os.path.join(root, OUT_MD), render_md(q, args.date))
    c = q["counts"]
    print("fix queue: %d open (%d wait for your yes), %d closed, %d not placed" %
          (c["open"], c["waits_for_yes"], c["closed"], c["unplaced"]))
    for t, v in c["tiers"].items():
        print("  tier %s %s: %d (%d wait for your yes, %d doing)" % (t, v["name"], v["items"], v["waits_for_yes"],
                                                                     v["doing"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
