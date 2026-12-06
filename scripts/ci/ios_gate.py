"""R-924: the iPhone release check (change-360 section 7; the iPhone twin of phone_gate.py, kept small).

Before an iPhone build goes to Apple's review:
  1. every card with code in this release must hold the iPhone proof its tag owes (card_check --platform ios);
     a card without it REFUSES the release (exit 1);
  2. every open real-iPhone item of those cards is listed by name ("not yet proven on a real iPhone"), for the
     owner's release message. They inform his decision; they never block in silence;
  3. the checks the cloud iPhone runs do not do yet (iPad, the oldest iOS the app supports, dark mode on every
     flow) are always listed as named open items, never a silent block.
It never submits anything. Usage (from the repo root):
  python3 scripts/ci/ios_gate.py --head HEAD [--cards-ref origin/main] [--since vX.Y.Z] [--summary FILE]
"""
import argparse
import contextlib
import io
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
import card_check as cc  # noqa: E402

STANDING = [
    "iPad: the iPhone app running on an iPad (Apple's reviewers often use one): no cloud run yet",
    "The oldest iOS the app supports: no cloud run on it yet (the cloud iPhone runs use the newest iOS)",
    "Light and dark: the cloud iPhone runs check light mode; dark mode is not run on every flow",
]
DONE_ITEM = re.compile(r"^\s*(none|done)\b", re.I)


def real_iphone_open(cards, code_ids, dark_ok=frozenset()):
    """'R-n: item' for every real-iPhone item still open on a card that ships in this release. code_ids None (the
    release range could not be read) = every open card. R-931: only a proven dark card (dark_ok, from
    card_check.release_scope) is left out; the mark alone is not trusted. PURE."""
    out = []
    for cid, c in sorted(cards.items()):
        if not isinstance(c, dict) or cid in (dark_ok or ()) or c.get("status") == "skipped":
            continue
        if code_ids is None:
            if c.get("status") not in ("active", "waiting"):
                continue
        elif cid not in code_ids:
            continue
        ip = c.get("iphone") if isinstance(c.get("iphone"), dict) else {}
        items = ip.get("real_iphone") or []
        for item in ([items] if isinstance(items, str) else items):
            s = str(item).strip()
            if s and not DONE_ITEM.match(s):
                out.append(f"{cid}: {s}")
    return out


def report(card_rc, card_lines, real):
    """The gate's lines and exit code. PURE."""
    head = ("iPhone release check: REFUSED (a card in this release lacks its iPhone proof)" if card_rc
            else "iPhone release check: every release card holds its iPhone proof")
    lines = [head, ""] + list(card_lines) + ["", "Not yet proven on a real iPhone (for his release message; never a silent block):"]
    lines += [f"- {r}" for r in real] or ["- (no open real-iPhone item on the release cards)"]
    lines += ["", "Named open items the cloud iPhone runs do not cover yet (listed, not blocking):"]
    lines += [f"- {s}" for s in STANDING]
    return lines, (1 if card_rc else 0)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--head", default="HEAD")
    ap.add_argument("--cards-ref")
    ap.add_argument("--since")
    ap.add_argument("--summary")
    a = ap.parse_args(argv)
    args = ["--release", "--head", a.head, "--platform", "ios"]
    if a.cards_ref:
        args += ["--cards-ref", a.cards_ref]
    if a.since:
        args += ["--since", a.since]
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        card_rc = cc.main(args)
    cards, _ = cc.load_cards(".")
    if a.cards_ref:
        anc = cc.subprocess.run(["git", "merge-base", "--is-ancestor", a.head, a.cards_ref], capture_output=True)
        newer = cc.load_cards(".", a.cards_ref) if anc.returncode == 0 else None
        if newer is not None:
            cards = cc.merge_cards(cards, newer[0])
    base = a.since or cc.last_release_tag_before_head(a.head)
    commits = cc.release_commits(base, a.head) if base else None
    sc = cc.release_scope(cards, base, a.head, commits, platform="ios")  # R-931: commit ids + What's new ids; proven dark only
    lines, rc = report(card_rc, buf.getvalue().splitlines(), real_iphone_open(cards, sc["code_ids"], sc["dark_ok"]))
    print("\n".join(lines))
    if a.summary:
        with open(a.summary, "a", encoding="utf-8") as f:
            f.write("### iPhone release check (R-924)\n\n" + "\n".join(lines) + "\n")
    return rc


if __name__ == "__main__":
    sys.exit(main())
