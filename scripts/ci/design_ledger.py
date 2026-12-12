#!/usr/bin/env python3
"""R-1021 design ledger check (owner, 12 Dec 2026, hard: "an approved prototype is built whole; every screen gets a
card or a 'not now' he agreed to by name; release UAT compares each built screen with the prototype").

The ledger, docs/designs/APPROVED-SCREENS.json, has one row per screen of every prototype or board he approved.
card_check.py calls this module:
  every push : shape_problems   - the file is well formed (a row with no card yet is allowed here).
  --release  : release_problems - every row this release or deploy ships must be built or have his 'not now':
               * not_now {quote, date, why}: his words; with "for": "<version or deploy/name>" it covers only that one;
               * already_built: a file in the release commit that draws it as approved (only rows marked built-same);
               * cards: each card has code in the release commit's history AND is done, or has every gate before
                 G7 done (the bar the release already uses), or its switch is proven off (then the summary still
                 says the approved screen is NOT live). On the iPhone release an Android-only card (iPhone tag none)
                 does not count for a row both phones ship.
               A row the last release judged and that is gone now (not moved to left_out) blocks too.
Which rows a target judges: android = app + android; ios = app + iphone; deploy/<name> = deploy/<name>.
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_design_ledger.py'
"""
import json
import re

LEDGER_FILE = "docs/designs/APPROVED-SCREENS.json"
SHIPS = re.compile(r"^(app|android|iphone|deploy/[a-z0-9-]+)$")
STATUSES = {"built-same", "built-different", "missing", "retired"}
CARD_ID = re.compile(r"^R-\d{3,4}$")
JUDGES = {"android": {"app", "android"}, "ios": {"app", "iphone"}}
FIX = ("finish the card, or write his 'not now' (his words and the date) on the row in " + LEDGER_FILE)


def parse(text):
    """(ledger dict, problems). text None = the file is missing."""
    if text is None:
        return None, [f"{LEDGER_FILE} is missing: the release cannot tell which approved screens it must carry"]
    try:
        led = json.loads(text)
    except ValueError as e:
        return None, [f"{LEDGER_FILE} is not valid JSON ({e})"]
    if not isinstance(led, dict) or not isinstance(led.get("screens"), list):
        return None, [f"{LEDGER_FILE} needs a 'screens' list"]
    return led, []


def _not_now_ok(nn):
    return isinstance(nn, dict) and all(str(nn.get(k, "")).strip() for k in ("quote", "date", "why"))


def shape_problems(led):
    """PURE. Push check: format only. A row with no card yet passes here; the release refuses it."""
    out = []
    sources = led.get("sources") if isinstance(led.get("sources"), dict) else {}
    seen = set()
    if not sources:
        out.append(f"{LEDGER_FILE}: sources (each approved prototype, its link and his yes) is empty")
    for i, r in enumerate(led["screens"]):
        if not isinstance(r, dict):
            out.append(f"{LEDGER_FILE}: row {i + 1} is not an object")
            continue
        bad_type = [k for k in ("id", "prototype", "screen", "ships", "status", "already_built")
                    if k in r and not isinstance(r[k], str)]
        if bad_type:
            out.append(f"{LEDGER_FILE}: row {i + 1} fields must be text: {', '.join(bad_type)}")
            continue
        rid = str(r.get("id", "")).strip()
        name = rid or f"row {i + 1}"
        if not rid:
            out.append(f"{LEDGER_FILE}: row {i + 1} has no id")
        elif rid in seen:
            out.append(f"{LEDGER_FILE}: {rid} is listed twice")
        seen.add(rid)
        if r.get("prototype") not in sources:
            out.append(f"{LEDGER_FILE}: {name} names prototype {r.get('prototype')!r}, which is not in sources")
        if not str(r.get("screen", "")).strip():
            out.append(f"{LEDGER_FILE}: {name} has no screen name")
        if not SHIPS.match(str(r.get("ships", ""))):
            out.append(f"{LEDGER_FILE}: {name} ships {r.get('ships')!r}; use app, android, iphone or deploy/<name>")
        if r.get("status") not in STATUSES:
            out.append(f"{LEDGER_FILE}: {name} status {r.get('status')!r}; use one of {', '.join(sorted(STATUSES))}")
        cards = r.get("cards", [])
        if not isinstance(cards, list) or any(not CARD_ID.match(str(c)) for c in cards):
            out.append(f"{LEDGER_FILE}: {name} cards must be a list of R-<n> ids")
        if "not_now" in r and not _not_now_ok(r["not_now"]):
            out.append(f"{LEDGER_FILE}: {name} not_now needs his quote, the date and why")
        if r.get("already_built") and r.get("status") != "built-same":
            out.append(f"{LEDGER_FILE}: {name} uses already_built but is {r.get('status')}; a file only counts "
                       "when it draws the screen as approved (built-same)")
    if not isinstance(led.get("left_out", []), list):
        return out + [f"{LEDGER_FILE}: left_out must be a list"]
    for x in led.get("left_out", []) or []:
        if not (isinstance(x, dict) and str(x.get("id", "")).strip() and str(x.get("why", "")).strip()):
            out.append(f"{LEDGER_FILE}: every left_out entry needs an id and why")
    return out


def _tag(card):
    """The card's iPhone tag; a card with none reads as "none", as card_check.iphone_gaps does."""
    ip = card.get("iphone") if isinstance(card.get("iphone"), dict) else {}
    return str(ip.get("tag") or "none").strip()


def _builds_on(card, target):
    """PURE. An Android-only card (tag none) never carries a row on the iPhone release; an iphone-only card never
    carries one on the Android release. Worker deploys ignore the tag."""
    tag = _tag(card)
    return not ((target == "ios" and tag == "none") or (target == "android" and tag == "iphone-only"))


def judged(row, target):
    """PURE. Does this release or deploy ship the row? target: android, ios or deploy/<name>."""
    ships = row.get("ships")
    return ships in JUDGES[target] if target in JUDGES else ships == target


def _label(row, led):
    src = (led.get("sources") or {}).get(row.get("prototype"), {})
    what = src.get("what", row.get("prototype")) if isinstance(src, dict) else row.get("prototype")
    return f"{row.get('id')} '{row.get('screen')}' ({what})"


def release_problems(led, cards, target, built_ids, open_gaps, dark_ok=frozenset(), paths=None, version=None,
                     old_ids=None):
    """PURE. (problems, notes) for one release or deploy.
    cards: {id: card}; built_ids: ids with code in the release commit's history (None = unknown: no card counts);
    open_gaps(card) -> gates before G7 not done; dark_ok: cards whose switch is proven off; paths: every file in the
    release commit; version: X.Y.Z being released (for a not_now "for"); old_ids: {row id: ships} (or a list of
    ids) the ledger had at the last release (None = unknown)."""
    probs, notes = [], []
    paths = paths or set()
    here = target if target not in JUDGES else None
    for row in led["screens"]:
        if not isinstance(row, dict) or not all(isinstance(row.get(k, ""), str) for k in ("ships", "already_built")) \
                or not judged(row, target):
            continue
        label = _label(row, led)
        nn = row.get("not_now")
        if _not_now_ok(nn):
            scope = str(nn.get("for", "")).strip()
            if not scope or scope in (version, here, f"v{version}" if version else None):
                notes.append(f"Not now (his words, {nn['date']}): {label}: \"{nn['quote']}\"")
                continue
        built = row.get("already_built")
        if built and row.get("status") == "built-same":
            if built in paths:
                continue
            probs.append(f"Approved screen not built: {label}: its file {built} is not in this release")
            continue
        ids = row.get("cards") or []
        if not ids:
            probs.append(f"Approved screen not built: {label} has no card and no 'not now' from him; open a card "
                         f"for it or write his 'not now' (his words and the date) on the row in {LEDGER_FILE}")
            continue
        why = []
        for cid in ids:
            c = cards.get(cid)
            if not isinstance(c, dict):
                why.append(f"{cid} has no card file")
            elif c.get("status") == "skipped":
                why.append(f"{cid} is skipped")
            elif built_ids is None:
                why.append(f"{cid}: the release history could not be read (a shallow clone? fetch the full history)")
            elif cid not in built_ids:
                why.append(f"{cid} has no code in this release")
            elif not _builds_on(c, target):
                why.append(f"{cid} does not build this screen on {target} (iPhone tag {_tag(c)})")
            elif cid in dark_ok:
                notes.append(f"Approved screen NOT live (switch off): {label} ({cid})")
            elif c.get("status") != "done":
                gaps = open_gaps(c)
                if gaps:
                    why.append(f"{cid} is {c.get('status')}, {', '.join(gaps)} not done")
        if why:
            probs.append(f"Approved screen not built: {label}: {'; '.join(why)}. To release: {FIX}")
    if old_ids is not None:
        rows_now = {r.get("id"): r for r in led["screens"] if isinstance(r, dict)}
        now = set(rows_now)
        out = {x.get("id") for x in led.get("left_out", []) or [] if isinstance(x, dict)}
        old_ships = old_ids if isinstance(old_ids, dict) else {}
        for rid, was in sorted(old_ships.items()):
            r = rows_now.get(rid)
            if r and was and r.get("ships") != was and judged({"ships": was}, target) and not judged(r, target) \
                    and not _not_now_ok(r.get("not_now")):
                probs.append(f"Approved screen {rid} shipped in {was} at the last release and now ships in "
                             f"{r.get('ships')}, so this release no longer judges it; put it back or write his "
                             "'not now' on the row")
        for rid in sorted(set(old_ids) - now - out):
            probs.append(f"Approved screen {rid} was in the ledger at the last release and is gone now; put it back, "
                         "or move it to left_out with his words")
    return probs, notes
