"""R-949 (owner, 9 Dec 2026: "keep the tracker updated ... You can't keep giving me the older issues").

A backlog row or a fix-queue item can look open while its fix is already in a release: the fix commits name the
card (R-636), not the row (F243), so mark_shipped never sees it, and fix_queue counts any "waiting" card as open.
This finds, for every open row id (F and O ids), the cards whose findings name it and whose CODE commits (commits
naming the card that change files outside docs/) sit in a v* release tag.

A pair someone checked and kept open goes in docs/system-map/shipped-checked.json: {"F324 R-917": "why still open"}.
"""
import json
import os
import re
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ID_RE = re.compile(r"\b([FO]-?\d+)\b")


def norm(i):
    return i.replace("-", "") if i.startswith("F") else i


def ids_in(text):
    out = set()
    for m in ID_RE.findall(text or ""):
        if m.startswith("O") and "-" not in m:
            continue
        out.add(norm(m))
    return out


def card_ids(root=ROOT):
    """card id -> set of F/O ids its findings name."""
    out = {}
    d = os.path.join(root, "docs", "changes")
    for name in os.listdir(d):
        if not re.match(r"R-\d+\.json$", name):
            continue
        try:
            card = json.load(open(os.path.join(d, name), encoding="utf-8"))
        except Exception:
            continue
        found = set()
        for f in card.get("findings") or []:
            found |= ids_in(f if isinstance(f, str) else json.dumps(f))
        if found:
            out[name[:-5]] = found
    return out


def _git(root, *a):
    try:
        return subprocess.run(["git", "-C", root, *a], capture_output=True, text=True, timeout=60).stdout
    except Exception:
        return ""


def release_of(card, root=ROOT):
    """First v* tag holding a code commit (outside docs/) that names the card, or None."""
    commits = _git(root, "log", "--format=%H", "-E", r"--grep=\b" + card + r"\b", "--", ".", ":(exclude)docs").split()
    best = None
    for c in commits:
        tags = _git(root, "tag", "--contains", c, "--sort=creatordate", "--list", "v*").split()
        if tags:
            best = tags[0]
            break  # newest code commit that is released
    return best


def checked(root=ROOT):
    p = os.path.join(root, "docs", "system-map", "shipped-checked.json")
    try:
        return json.load(open(p, encoding="utf-8"))
    except Exception:
        return {}


def find(open_rows, root=ROOT, cards=None, rel=None, ok=None):
    """open_rows: {row_id: row text}. Returns [(row_id, card, tag)] for rows a released card names."""
    cards = card_ids(root) if cards is None else cards
    rel = rel or (lambda c: release_of(c, root))
    ok = checked(root) if ok is None else ok
    cache, out = {}, []
    for rid, text in open_rows.items():
        want = {norm(rid)} | {i for i in ids_in(text) if i.startswith("O-")}
        for card, got in sorted(cards.items()):
            if not (want & got) or (rid + " " + card) in ok:
                continue
            if card not in cache:
                cache[card] = rel(card)
            if cache[card]:
                out.append((rid, card, cache[card]))
    return out


def open_backlog_rows(text):
    """Planned / Waiting for you backlog rows: {F id: whole row}."""
    rows = {}
    for line in text.splitlines():
        m = re.match(r"^\| (F\d+) [^|]*\| (Planned|Waiting for you) \|", line)
        if m:
            rows[m.group(1)] = line
    return rows


if __name__ == "__main__":
    md = open(os.path.join(ROOT, "docs", "OWNER-INBOX.md"), encoding="utf-8").read()
    hits = find(open_backlog_rows(md))
    for rid, card, tag in hits:
        print("BUILT? %s is still open, but card %s is in %s. Check it, then move the row or add it to shipped-checked.json." % (rid, card, tag))
    print("%d open rows named by a released card" % len(hits))
