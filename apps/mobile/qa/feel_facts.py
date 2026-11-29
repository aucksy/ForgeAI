"""Part FEEL helper (R-654, audit method v2 pilot): read a screen's view tree and say what a member
would feel at a glance, by machine.

  python3 feel_facts.py taps  <tree>          -> "x y<TAB>key<TAB>label" per tappable view, top to bottom
  python3 feel_facts.py sig   <tree>          -> one line: the screen's labels, to tell two screens apart
  python3 feel_facts.py facts <dir>           -> markdown: the screen check over every *.tree.* in <dir>

<tree> is a uiautomator XML dump or a `maestro hierarchy` JSON (the ticking workout clock often stops
uiautomator). The facts are the No Gaps v3 screen check (change-360 G5 screen_facts):
  F1 the same text twice on one screen (or one text inside another);  F2 the same line or control on 3+ rows;
  F3 a date with no word saying what it is;  F4 text longer than a glance (25+ words);
  F5 a control that opens something but whose label gives no open or closed state;
  F6 a box whose size changed between a life event's before and after pictures.
Heuristics, never a gate: a human reads the pictures next to them.
"""
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

BOUNDS = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")
DANGER = re.compile(r"(?i)finish|discard|delete|remove|cancel workout|end workout|erase|sign out|replace|leave")
OPENS = re.compile(r"(?i)(^i$|info|why|more|options|menu|details|expand|•••|⋯|…$|show )")
STATE = re.compile(r"(?i)open|closed|expanded|collapsed|hide|shown")
DATE = re.compile(r"^\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b")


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


def taps(path, top=200, bottom=None):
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
            if len(ls) >= 3 and len(k) >= 3:
                found.append(("F2 on %d rows" % len(ls), ls[0][:100]))
        for t in sorted({v["text"].strip() for v in views if DATE.match(v["text"].strip())}):
            found.append(("F3 date with no label", t))
        for t in sorted({v["label"] for v in views if len(v["label"].split()) >= 25}):
            found.append(("F4 longer than a glance (%d words)" % len(t.split()), t[:140]))
        for t in sorted({v["label"] for v in views if v["tap"] and OPENS.search(v["label"]) and not STATE.search(v["label"])}):
            found.append(("F5 opens something, no open/closed state", t[:100]))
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
        b = {v["label"]: v["box"] for v in read(os.path.join(folder, f)) if v["label"]}
        changed = []
        for v in read(os.path.join(folder, after[0])):
            o = b.get(v["label"])
            if not o:
                continue
            ow, oh = o[2] - o[0], o[3] - o[1]
            nw, nh = v["box"][2] - v["box"][0], v["box"][3] - v["box"][1]
            if ow > 0 and oh > 0 and (abs(nw - ow) / ow > 0.15 or abs(nh - oh) / oh > 0.15):
                changed.append("%s: %dx%d -> %dx%d" % (v["label"][:60], ow, oh, nw, nh))
        lines.append("## %s before/after" % m.group(1))
        lines += ["- F6 size changed: %s" % c for c in changed] or ["- no box changed size by more than 15%"]
        lines.append("")
        count += len(changed)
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
    else:
        raise SystemExit("unknown command " + cmd)
