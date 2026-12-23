"""Part FEEL helper (R-654, audit method v2 pilot): read a screen's view tree and say what a member
would feel at a glance, by machine.

  python3 feel_facts.py taps  <tree>          -> "x y<TAB>key<TAB>label" per tappable view, top to bottom
  python3 feel_facts.py sig   <tree>          -> one line: the screen's labels, to tell two screens apart
  python3 feel_facts.py facts <dir>           -> markdown: the screen check over every *.tree.* in <dir>
  python3 feel_facts.py next  <tree> <done>   -> the first tap row whose kind is not done yet (R-663 T11)
  python3 feel_facts.py where <tree> <label>  -> "x y" of the control with that label in a fresh tree (T11)
  python3 feel_facts.py tip   <tree>          -> Android's own tip covering the app, if any (T12)
  python3 feel_facts.py brief <dir>           -> markdown: each picture and the exact control tapped
                                                 or event done just before it (R-662 T1: reviewers get
                                                 the real tap words, never a guess)

<tree> is a uiautomator XML dump or a `maestro hierarchy` JSON (the ticking workout clock often stops
uiautomator). The facts are the No Gaps v3 screen check (change-360 G5 screen_facts):
  F1 the same text twice on one screen (or one text inside another);  F2 the same line or control on 3+ rows;
  F3 a date with no word saying what it is;  F4 text longer than a glance (25+ words);
  F5 a control that opens something but whose label gives no open or closed state;
  F6 a box whose size changed between a life event's before and after pictures;
  F7 a short text or one word broken over two lines ("REP / S", "Counti / ng").
Heuristics, never a gate: a human reads the pictures next to them.
R-662 (round 2): F5 only for controls that open IN PLACE (a control that opens a new sheet or page
has its own close, so it needs no open/closed word); F2 leaves out the set table's own rows (tick,
weight, reps, RPE, set type: one per set is the design); F6 compares only two trees from the same
tool at the same scroll place, and never a box cut by the screen edge.
"""
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qa_nodes import is_system_ui  # noqa: E402  (R-994, TF-001: Android's own bars are never the app)

BOUNDS = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")
DANGER = re.compile(r"(?i)finish|discard|delete|remove|cancel workout|end workout|erase|sign out|replace|leave")
OPENS = re.compile(r"(?i)(^i$|info|why|more|options|menu|details|expand|•••|⋯|…$|show )")
STATE = re.compile(r"(?i)open|closed|expanded|collapsed|hide|shown")
DATE = re.compile(r"^\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b")
# Opens a NEW sheet or page (with its own close), so F5's open/closed word is not needed.
NEW_PLACE = re.compile(r"(?i)^more for |^show how to do |open its history|\bopens?\b|tap for why|more information"
                       r"|\. change$|^edit |^note for |^switch to |^swap |^watch |what this means")
# Android's own tips that cover the app after a turn (R-663 T12): the letterbox "See and do more"
# card and its close. Its close button is tapped first, so a tap shuts the tip and never opens it.
TIP = re.compile(r"(?i)see and do more|double-tap .*(move|reposition)|restart for a better view")
TIP_CLOSE = re.compile(r"(?i)^(got it|dismiss|close|ok)$")
# The set table: one of these per set row is the design, never "the same control on 3+ rows".
SET_ROW = re.compile(r"(?i)^set #|^# ?(×|x) ?#|^@ ?#|previous rpe|mark .*complete|change set type|start the timer"
                     r"|add rpe|^delete set|^(kg|lb|lbs|reps|rpe|set|previous|#|—|-)$|^# ?(kg|lb)$")


def _box(s):
    m = BOUNDS.match(s or "")
    return tuple(int(v) for v in m.groups()) if m else None


def read(path):
    """Every view as a dict: text, desc, label, tap, box, checked, selected. [] = no readable file."""
    try:
        raw = open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return []
    out = []
    if "<hierarchy" in raw:
        try:
            root = ET.fromstring(raw[raw.find("<"):])
        except ET.ParseError:
            return []
        for n in root.iter("node"):
            if is_system_ui(n.attrib):
                continue
            out.append({"text": n.get("text") or "", "desc": n.get("content-desc") or "",
                        "tap": n.get("clickable") == "true", "box": _box(n.get("bounds")),
                        "checked": n.get("checked"), "selected": n.get("selected")})
    else:
        start = raw.find("{")
        try:
            tree = json.loads(raw[start:]) if start != -1 else None
        except ValueError:
            tree = None
        stack = [tree] if tree else []
        while stack:
            n = stack.pop()
            a = n.get("attributes") or {}
            if is_system_ui(a):
                continue  # and its branch: the bar's icons carry no id of their own
            out.append({"text": a.get("text") or "", "desc": a.get("accessibilityText") or a.get("content-desc") or "",
                        "tap": str(a.get("clickable")).lower() == "true", "box": _box(a.get("bounds")),
                        "checked": a.get("checked"), "selected": a.get("selected")})
            stack.extend(reversed(n.get("children") or []))
    for v in out:
        v["label"] = (v["desc"] or v["text"]).strip()
    return [v for v in out if v["box"] and v["box"][2] > v["box"][0] and v["box"][3] > v["box"][1]]


def key(label):
    """One key per KIND of control: digits and the exercise name do not make a new kind."""
    k = re.sub(r"\d+", "#", label.lower())
    return re.sub(r"\s+", " ", k)[:60]


def taps(path, top=None, bottom=None):
    # FEEL_TOP (R-663): the phone leaves out its top 200 px (status bar); the round watch screen has none.
    top = int(os.environ.get("FEEL_TOP", "200")) if top is None else top
    views = read(path)
    if bottom is None:
        bottom = max((v["box"][3] for v in views), default=2400) - 10
    seen, rows = set(), []
    for v in sorted(views, key=lambda v: (v["box"][1], v["box"][0])):
        x1, y1, x2, y2 = v["box"]
        cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
        if not v["tap"] or not v["label"] or DANGER.search(v["label"]) or cy < top or cy > bottom:
            continue
        k = key(v["label"])
        if k in seen:
            continue
        seen.add(k)
        rows.append("%d %d\t%s\t%s" % (cx, cy, k, v["label"].replace("\t", " ").replace("\n", " ")[:120]))
    return rows


def sig(path):
    # Leave out what changes by itself: clocks, the workout duration, the status bar (run 46234405462
    # never saw "the same screen twice", so it never knew it had reached the bottom).
    moving = re.compile(r"(?i)\d:\d\d|second|minute|duration|notification|battery|percent|wi-?fi|signal|phone \w+ bars")
    return "|".join(sorted({v["label"][:40] for v in read(path) if v["label"] and not moving.search(v["label"])}))


def wraps(views):
    """F7: a short text (one word, or up to 16 letters) whose box is about two lines tall. The line
    height is this screen's median for one-word texts, so the check follows the font size."""
    def h(v):
        return v["box"][3] - v["box"][1]
    words = [v for v in views if v["text"].strip() and " " not in v["text"].strip() and "\n" not in v["text"]]
    if len(words) < 3:
        return []
    line = sorted(h(v) for v in words)[len(words) // 3]  # most words sit on one line
    out = set()
    for v in views:
        t = v["text"].strip()
        if not t or "\n" in v["text"] or len(t) > 16 or line <= 0:
            continue
        if h(v) >= 1.7 * line:
            out.add((t, "one word split over two lines" if " " not in t else "short text on two lines"))
    return sorted(out)


def sizes(before, after):
    """F6 for one life event. Returns (changes, note); a note means the pair cannot be compared."""
    if before.rsplit(".", 1)[-1] != after.rsplit(".", 1)[-1]:
        return [], "sizes not compared: the two pictures were read by different tools (%s, %s)" % (
            before.rsplit(".", 1)[-1], after.rsplit(".", 1)[-1])
    bv, av = read(before), read(after)
    if not bv or not av:
        return [], "sizes not compared: a view tree is empty"

    def edge(vs):
        return min(v["box"][1] for v in vs) + 150, max(v["box"][3] for v in vs) - 150

    b = {v["label"]: v["box"] for v in bv if v["label"]}
    moves = sorted(v["box"][1] - b[v["label"]][1] for v in av if v["label"] in b)
    if not moves:
        return [], "sizes not compared: no label is on both pictures"
    shift = moves[len(moves) // 2]
    if abs(shift) > 40:
        return [], "sizes not compared: the screen is scrolled %d px away from the before picture" % shift
    (bt, bb), (at, ab) = edge(bv), edge(av)
    changed = []
    for v in av:
        o = b.get(v["label"])
        if not o or o[1] <= bt or o[3] >= bb or v["box"][1] <= at or v["box"][3] >= ab:
            continue  # cut by the screen edge in one picture: a part box, not a real size
        ow, oh = o[2] - o[0], o[3] - o[1]
        nw, nh = v["box"][2] - v["box"][0], v["box"][3] - v["box"][1]
        if ow > 0 and oh > 0 and (abs(nw - ow) / ow > 0.15 or abs(nh - oh) / oh > 0.15):
            changed.append("%s: %dx%d -> %dx%d" % (v["label"][:60], ow, oh, nw, nh))
    return changed, ""


LIFE = {"L1": "phone turned sideways and back", "L2": "a sideways app opened, then back to MettleUp",
        "L3": "home button, 8 s, back", "L4": "screen off 25 s, then on", "L5": "app closed by Android, opened again",
        "L6": "wifi and data off, then on", "L7": "an exercise name held and dragged to the top edge",
        "L8": "a set ticked, the shade pulled down, then the screen left open 2 minutes",
        "L9": "the app's window made wide (like a turn or a fold phone opened), then narrow again"}


def brief(folder):
    """T1: each picture with the exact words of the control tapped just before it."""
    tapped = {}
    for name in ("taps.txt", "sheets.txt"):
        try:
            for row in open(os.path.join(folder, name), encoding="utf-8", errors="replace"):
                parts = row.rstrip("\n").split("\t")
                if len(parts) >= 3:
                    tapped[parts[0]] = parts[2]
        except OSError:
            pass
    lines = ["# Picture brief (machine, R-662)", "",
             "Each picture and what was done just before it. Tap words are the control's own label, read from",
             "the screen's view tree.", "", "| picture | what was done just before |", "|---|---|"]
    for f in sorted(g for g in os.listdir(folder) if g.endswith(".png")):
        name = f[:-4]
        m = re.match(r"feel-(L\d)-(.*)", name)
        if name in tapped:
            what = 'tapped "%s"' % tapped[name]
        elif name == "feel-s00-top":
            what = "the workout screen just opened, at the top"
        elif re.match(r"feel-s\d\d-scrolled", name):
            what = "one swipe further down the workout screen"
        elif m:
            what = "life event %s (%s): %s" % (m.group(1), LIFE.get(m.group(1), ""), m.group(2).replace("-", " "))
        else:
            what = "see run log"
        lines.append("| %s | %s |" % (f, what.replace("|", "/")))
    return "\n".join(lines)


def facts(folder):
    trees = sorted(f for f in os.listdir(folder) if ".tree." in f)
    lines = ["# Screen check (machine, R-654)", "", "Heuristics on each picture's view tree. A human checks each line against its picture.", ""]
    count = 0
    for f in trees:
        views = read(os.path.join(folder, f))
        if not views:
            continue
        name = f.split(".tree.")[0]
        found = []
        texts = [v["text"].strip() for v in views if len(v["text"].strip()) >= 4 and not re.fullmatch(r"[\d.,:×x kgs\-—]+", v["text"].strip())]
        for t in sorted({t for t in texts if texts.count(t) > 1}):
            found.append(("F1 same text twice", t))
        long_texts = sorted({t for t in texts if len(t) >= 20}, key=len)
        for i, a in enumerate(long_texts):
            for b in long_texts[i + 1:]:
                if a in b:
                    found.append(("F1 one text inside another", "%s  <in>  %s" % (a[:80], b[:80])))
        kinds = {}
        for v in views:
            if v["label"]:
                kinds.setdefault(key(v["label"]), []).append(v["label"])
        for k, ls in sorted(kinds.items()):
            if len(ls) >= 3 and len(k) >= 3 and not SET_ROW.search(k):
                found.append(("F2 on %d rows" % len(ls), ls[0][:100]))
        for t in sorted({v["text"].strip() for v in views if DATE.match(v["text"].strip())}):
            found.append(("F3 date with no label", t))
        for t in sorted({v["label"] for v in views if len(v["label"].split()) >= 25}):
            found.append(("F4 longer than a glance (%d words)" % len(t.split()), t[:140]))
        for t in sorted({v["label"] for v in views if v["tap"] and OPENS.search(v["label"])
                         and not STATE.search(v["label"]) and not NEW_PLACE.search(v["label"])}):
            found.append(("F5 opens in place, no open/closed state", t[:100]))
        for t, why in wraps(views):
            found.append(("F7 " + why, t[:60]))
        if found:
            lines.append("## %s" % name)
            lines += ["- %s: %s" % (a, b) for a, b in found]
            lines.append("")
            count += len(found)
    # F6: before/after pairs of each life event (feel-L1-before / feel-L1-after ...).
    for f in trees:
        m = re.match(r"(.*-L\d+)-before\.tree\.", f)
        if not m:
            continue
        after = [g for g in trees if g.startswith(m.group(1) + "-after.tree.")]
        if not after:
            continue
        lines.append("## %s before/after" % m.group(1))
        changed, note = sizes(os.path.join(folder, f), os.path.join(folder, after[0]))
        if note:
            lines.append("- " + note)
        else:
            lines += ["- F6 size changed: %s" % c for c in changed] or ["- no box changed size by more than 15%"]
            count += len(changed)
        lines.append("")
    lines.insert(3, "Facts found: %d over %d trees." % (count, len(trees)))
    return "\n".join(lines)


if __name__ == "__main__":
    cmd, arg = sys.argv[1], sys.argv[2]
    if cmd == "taps":
        print("\n".join(taps(arg)))
    elif cmd == "sig":
        print(sig(arg))
    elif cmd == "facts":
        print(facts(arg))
    elif cmd == "brief":
        print(brief(arg))
    elif cmd == "find":  # find <tree> <regex> [min_y]: "x y<TAB>label" of the first tappable view that matches
        want, low = re.compile(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 0
        for v in sorted(read(arg), key=lambda v: (v["box"][1], v["box"][0])):
            x1, y1, x2, y2 = v["box"]
            if v["tap"] and v["label"] and want.search(v["label"]) and (y1 + y2) // 2 >= low:
                print("%d %d\t%s" % ((x1 + x2) // 2, (y1 + y2) // 2, v["label"].replace("\t", " ").replace("\n", " ")[:120]))
                break
    elif cmd == "next":  # next <tree> <done-file>: the first tap row whose kind is not in <done-file> (R-663 T11)
        try:
            done = set(open(sys.argv[3], encoding="utf-8").read().splitlines())
        except OSError:
            done = set()
        for row in taps(arg):
            if row.split("	")[1] not in done:
                print(row)
                break
    elif cmd == "where":  # where <tree> <label>: "x y" of the control with that exact label now (R-663 T11:
        # rows move; set 2's RPE has the same kind as set 1's, so the kind alone could tap the wrong row)
        want = sys.argv[3]
        for v in sorted(read(arg), key=lambda v: (v["box"][1], v["box"][0])):
            x1, y1, x2, y2 = v["box"]
            if v["tap"] and " ".join(v["label"].split()).startswith(" ".join(want.split())) and (y1 + y2) // 2 >= int(os.environ.get("FEEL_TOP", "200")):
                print("%d %d" % ((x1 + x2) // 2, (y1 + y2) // 2))
                break
    elif cmd == "tip":  # tip <tree>: "x y<TAB>label" of Android's own tip or its close, if one covers the app (R-663 T12)
        vs = read(arg)
        if any(TIP.search(v["label"]) for v in vs):  # only when the tip is there: the app has its own "Close"
            v = next((v for v in vs if v["tap"] and TIP_CLOSE.search(v["label"])), None)                 or next(v for v in vs if TIP.search(v["label"]))
            x1, y1, x2, y2 = v["box"]
            print("%d %d	%s" % ((x1 + x2) // 2, (y1 + y2) // 2, v["label"][:80]))
    elif cmd == "clicks":  # clicks <tree>: every tappable view, "x y<TAB>words" (R-663 watch: a Compose button
        # keeps its words on the views inside it; a button with no words prints "(no words)")
        vs = read(arg)
        for v in sorted(vs, key=lambda v: (v["box"][1], v["box"][0])):
            if not v["tap"]:
                continue
            x1, y1, x2, y2 = v["box"]
            inner = v["label"] or " ".join(w["label"] for w in vs if w is not v and w["label"] and w["box"][0] >= x1
                                           and w["box"][1] >= y1 and w["box"][2] <= x2 and w["box"][3] <= y2)
            print("%d %d\t%s" % ((x1 + x2) // 2, (y1 + y2) // 2, " ".join(inner.split())[:120] or "(no words)"))
    elif cmd == "vital":  # vital <tree> <bpm|steps>: "x y<TAB>words" of the text right above that name (R-1173: the
        # watch's rest screen writes "128" over "bpm" and "6,420" over "steps"); nothing when the name is not there
        vs = [v for v in read(arg) if v["text"].strip()]
        name = next((v for v in vs if v["text"].strip() == sys.argv[3]), None)
        if name:
            l, t, r, _ = name["box"]
            over = [v for v in vs if v is not name and v["box"][3] <= t + 4 and v["box"][0] < r and v["box"][2] > l]
            if over:
                v = max(over, key=lambda v: v["box"][3])
                x1, y1, x2, y2 = v["box"]
                print("%d %d\t%s" % ((x1 + x2) // 2, (y1 + y2) // 2, v["text"].strip()))
    elif cmd == "span":  # span <tree>: "W H" of the app's own views (letterboxed = still upright inside)
        vs = read(arg)
        print("%d %d" % (max(v["box"][2] for v in vs) - min(v["box"][0] for v in vs),
                         max(v["box"][3] for v in vs) - min(v["box"][1] for v in vs)) if vs else "0 0")
    elif cmd == "size":  # size <png>: "W H" from the PNG header (is a picture turned sideways?)
        with open(arg, "rb") as fh:
            head = fh.read(24)
        print("%d %d" % (int.from_bytes(head[16:20], "big"), int.from_bytes(head[20:24], "big")) if head[:4] == b"\x89PNG" else "0 0")
    else:
        raise SystemExit("unknown command " + cmd)
