#!/usr/bin/env python3
"""No Gaps framework card check (owner, 27 Nov 2026: "Yes build this framework").

Every change from R-630 on carries a card: docs/changes/R-<n>.json (template: docs/changes/README.md).
This check refuses:
  push    (ci.yml): a commit in the pushed range that changes app files (apps/, deploy/, supabase/, packages/)
          but names no change id R-<n> (n >= START) in its subject line, or names one that has no card; any card
          that is malformed; a card marked "done" whose lane gates
          are not all done with evidence, whose G6 proof is only "read the code", or (Full lane) with no design
          note docs/designs/<id>.md.
  release (release-apk.yml, --release): everything above, plus (R-863, owner 3 Dec 2026) every card whose code
          is in this release (named in the subject of an app commit since the last vX.Y.Z tag) must have every gate
          of its lane before G7 done with evidence, unless it is "dark" (behind a switch that is off). G7 (store
          delivery) can only happen after the release, so the summary lists those cards instead. Every app commit
          since the card rule began (1b4943b52) must name a card. If the commits cannot be read, every open card
          blocks, as before. A release never ships an unfinished change.
  gate 3  (R-895, owner 4 Dec 2026): a card with a run_faults entry of fault "test" cannot have G6 done (or be
          done) without a test_fault_gate block {family_fix, gate_file (exists in the repo), gate_proof (a run id
          or test name showing the gate fails on the old mistake; never "later" or "pending")}. --release also
          names every open card in the release that still lacks it.

  R-898 (owner 4 Dec 2026: "optimize everything", every gate kept):
          --cards-ref REF reads the cards (and the files their checks name) from REF, a commit holding the release
          commit, instead of this checkout: proof written on main after the tag counts, so the tag never moves for
          card evidence (release-apk.yml passes origin/main). A card only in the checkout is kept.
          Fix 8 (owner 4 Dec 2026: "Yes, I agree that the Android release should not have to wait for iPhone
          proof"): the Android release (default --platform android) counts a G4-G6 gate whose evidence is written
          and whose only open items are iPhone checks as done. --platform ios (ios-release.yml) stays strict: every
          gate done, and every iPhone check the card's tag owes holds a run id.

Run: python3 scripts/ci/card_check.py [--base SHA --head SHA] [--release] [--cards-ref REF] [--platform android|ios]
     [--summary FILE]
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_card_check.py'
"""
import argparse
import glob
import json
import os
import re
import subprocess
import sys

START = 630
GATES = ["G0_family", "G1_design", "G2_goldfish", "G3_tests_first", "G4_build", "G5_review", "G6_proven",
         "G7_delivered"]
LANE_DONE = {
    "full": GATES,
    "standard": [g for g in GATES if g != "G2_goldfish"],
    "light": ["G0_family", "G4_build", "G5_review", "G6_proven", "G7_delivered"],
}
STATUSES = {"active", "waiting", "done", "skipped"}
APP_PATH = re.compile(r"^(apps|deploy|supabase|packages)/")
R_ID = re.compile(r"\bR-(\d{3,4})\b")
READ_ONLY_PROOF = re.compile(r"^\s*(code[- ]?read|read (the )?code|by reading)", re.I)
# R-895 gate 3 (owner rule 4 Dec 2026, a-red-test-must-mean-a-real-bug.md): a card whose proof runs failed because
# the TEST was wrong (run_faults fault "test") reaches G6 done only with a test_fault_gate block naming the fix for
# the whole family and the machine gate (lint / CI check / hook) that fails the next time, proven to fail on the
# old mistake. A lesson note alone is not a gate.
NOT_YET = re.compile(r"\b(later|pending|not run|not yet|will run|runs after|to ?do|tbd)\b", re.I)
# Cards whose G6 was already done with a test fault when gate 3 began (4 Dec 2026). This list may only shrink:
# fill a card's test_fault_gate and take it off (test_card_check.py pins the list and its size).
TEST_FAULT_GRANDFATHERED = frozenset({"R-782", "R-858", "R-862", "R-866", "R-874", "R-878"})


def has_test_fault(card):
    faults = card.get("run_faults", []) if isinstance(card, dict) else []
    return isinstance(faults, list) and any(isinstance(f, dict) and f.get("fault") == "test" for f in faults)


def test_fault_gate_gaps(card, root=".", files=None):
    """What a card's test_fault_gate block lacks (empty = complete, or the card has no test fault)."""
    if not has_test_fault(card):
        return []
    b = card.get("test_fault_gate")
    if not isinstance(b, dict):
        return ["no test_fault_gate block (family_fix, gate_file, gate_proof)"]
    out = []
    if not str(b.get("family_fix", "")).strip():
        out.append("test_fault_gate.family_fix is empty")
    gf = str(b.get("gate_file", "")).strip()
    if not gf:
        out.append("test_fault_gate.gate_file is empty")
    elif not _exists(root, gf, files):
        out.append(f"test_fault_gate.gate_file {gf} does not exist in the repo")
    proof = str(b.get("gate_proof", "")).strip()
    if not proof or NOT_YET.search(proof):
        out.append("test_fault_gate.gate_proof needs a run id or test name showing the gate fails on the old mistake")
    return out


def _exists(root, rel, files=None):
    """A repo file exists: in `files` (the paths of a git ref) when given, else on disk under root."""
    rel = rel.replace("\\", "/")
    return rel in files if files is not None else os.path.isfile(os.path.join(root, rel))


def card_problems(card, root=".", files=None):
    """Problems with one card, as plain lines. Empty list = good. files: the repo's paths at a git ref (R-898)."""
    out = []
    cid = card.get("id") if isinstance(card, dict) else None
    if not isinstance(card, dict) or not isinstance(cid, str) or not R_ID.fullmatch(cid):
        return [f"card has no valid id like R-630: {cid!r}"]
    lane = card.get("lane")
    if lane not in LANE_DONE:
        out.append(f"{cid}: lane must be full, standard or light, not {lane!r}")
    status = card.get("status")
    if status not in STATUSES:
        out.append(f"{cid}: status must be one of {sorted(STATUSES)}, not {status!r}")
    if not str(card.get("family", "")).strip():
        out.append(f"{cid}: family (the cause) is empty")
    # R-874: every failed proof run is marked "app" (the app was wrong) or "test" (the test script was wrong).
    faults = card.get("run_faults", [])
    if not isinstance(faults, list):
        out.append(f"{cid}: run_faults must be a list")
    else:
        for n, f in enumerate(faults, 1):
            if not isinstance(f, dict) or f.get("fault") not in ("app", "test") or any(
                    not str(f.get(k, "")).strip() for k in ("run", "flow", "why")):
                out.append(f"{cid}: run_faults entry {n} needs run, flow, fault (app or test) and why")
    gates = card.get("gates")
    if not isinstance(gates, dict) or any(not isinstance(gates.get(g), dict) for g in GATES):
        out.append(f"{cid}: gates must hold all of {', '.join(GATES)}")
        return out
    if lane == "full" and status in ("active", "done") and not str(card.get("approved_by", "")).strip():
        out.append(f"{cid}: Full lane needs approved_by (the owner's words and date)")
    if status == "done" and lane in LANE_DONE:
        for g in LANE_DONE[lane]:
            st = gates[g]
            if not st.get("done") or not str(st.get("evidence", "")).strip():
                out.append(f"{cid}: marked done but {g} is not done with evidence")
        if READ_ONLY_PROOF.search(str(gates["G6_proven"].get("evidence", ""))):
            out.append(f"{cid}: G6 proof is only code reading; it needs a test run, UAT run or real check")
        if lane == "full" and not _exists(root, f"docs/designs/{cid}.md", files):
            out.append(f"{cid}: Full lane is done but docs/designs/{cid}.md does not exist")
    if (gates["G6_proven"].get("done") or status == "done") and cid not in TEST_FAULT_GRANDFATHERED:
        for gap in test_fault_gate_gaps(card, root, files):
            out.append(f"{cid}: a proof run failed on a TEST fault, so G6 cannot be done: {gap}")
    return out


CARD_FILE = re.compile(r"^docs/changes/(R-\d+)\.json$")


def ref_texts(ref, root="."):
    """R-898: ({card path: text}, set of every repo path) at git ref `ref`, or None when git cannot read it."""
    ls = subprocess.run(["git", "ls-tree", "-r", "--name-only", ref], cwd=root, capture_output=True, text=True,
                        encoding="utf-8", errors="replace")
    if ls.returncode != 0:
        return None
    paths = [p for p in ls.stdout.splitlines() if p.strip()]
    want = [p for p in paths if CARD_FILE.match(p)]
    texts = {}
    if want:
        r = subprocess.run(["git", "cat-file", "--batch"], cwd=root, input="".join(f"{ref}:{p}\n" for p in want).encode(),
                           capture_output=True)
        if r.returncode != 0:
            return None
        buf, i = r.stdout, 0
        for p in want:
            nl = buf.index(b"\n", i)
            head = buf[i:nl].split()
            if len(head) < 3 or head[1] != b"blob":
                return None
            size = int(head[2])
            texts[p] = buf[nl + 1:nl + 1 + size].decode("utf-8", "replace")
            i = nl + 1 + size + 1
    return texts, set(paths)


def _read_cards(items, root=".", files=None):
    """items: [(file name, text or an Exception)]. -> (cards, problems)."""
    cards, problems = {}, []
    for fname, text in items:
        try:
            if isinstance(text, Exception):
                raise text
            c = json.loads(text)
        except Exception as e:
            problems.append(f"{fname}: not valid JSON ({e})")
            continue
        name = os.path.splitext(fname)[0]
        if isinstance(c, dict) and c.get("id") != name:
            problems.append(f"{name}.json: id inside is {c.get('id')!r}, must be {name!r}")
        problems += card_problems(c, root, files)
        cards[name] = c
    return cards, problems


def load_cards(root=".", ref=None):
    """Every card and its problems: from this checkout, or (R-898) from git ref `ref` (None when unreadable)."""
    if ref:
        got = ref_texts(ref, root)
        if got is None:
            return None
        texts, files = got
        return _read_cards([(os.path.basename(p), t) for p, t in sorted(texts.items())], root, files)
    items = []
    for p in sorted(glob.glob(os.path.join(root, "docs", "changes", "R-*.json"))):
        try:
            with open(p, encoding="utf-8") as f:
                items.append((os.path.basename(p), f.read()))
        except Exception as e:  # noqa: BLE001 reported as a card problem
            items.append((os.path.basename(p), e))
    return _read_cards(items, root)


def merge_cards(here, newer):
    """R-898. PURE. The newer copy of each card wins; a card only in `here` is kept."""
    out = dict(here)
    out.update(newer)
    return out


def claimed_commits(cards):
    """R-863: a card may claim commits that forgot to name it, in its "commits" list (sha prefixes, 7+ letters).
    {prefix: set of card ids}: two cards may claim the same commit, and both count. PURE."""
    out = {}
    for cid, c in (cards or {}).items():
        for sha in (c.get("commits") or []) if isinstance(c, dict) else []:
            if isinstance(sha, str) and re.fullmatch(r"[0-9a-f]{7,40}", sha):
                out.setdefault(sha, set()).add(cid)
    return out


def _claimed_by(sha, claims):
    return {cid for pre, cids in claims.items() if sha.startswith(pre) for cid in cids}


def commits_needing_cards(commits, cards):
    """commits: [(sha, message, [files])]. Every commit that changes app files names a carded change id
    (R-<START> or later) in its subject line, or a card claims it in its "commits" list. Returns problem lines."""
    out = []
    claims = claimed_commits(cards)
    for sha, msg, files in commits:
        app_files = [f for f in files if APP_PATH.search(f) and not f.endswith(".md")]
        if not app_files:
            continue
        subject = (msg or "").strip().splitlines()[0] if (msg or "").strip() else ""
        ids = sorted({int(x) for x in R_ID.findall(subject) if int(x) >= START})
        if not ids and _claimed_by(sha, claims):
            continue
        if not ids:
            out.append(f"commit {sha[:8]} changes {len(app_files)} app file(s) (e.g. {app_files[0]}) but its "
                       f"subject names no change id R-{START} or later: open a card and name it")
        for n in ids:
            if f"R-{n}" not in cards:
                out.append(f"commit {sha[:8]} names R-{n} and changes app files (e.g. {app_files[0]}) "
                           f"but docs/changes/R-{n}.json does not exist")
    return out


BEFORE_STORE = [g for g in GATES if g != "G7_delivered"]
RELEASE_COMMIT_CAP = 3000
# The commit that started the card rule (27 Nov 2026). Commits before it were never asked to name a card, so the
# release's "every app commit names a card" check starts here; their changes are still in the release.
RULE_START_SHA = "1b4943b52"


# Fix 8 (R-898): the iPhone run checks of a card (change-360 hook IPHONE_CHECKS) and what each tag owes.
IPHONE_RUN_CHECKS = {"G4_build": ("iphone_build",), "G5_review": ("iphone_pictures",),
                     "G6_proven": ("iphone_flows", "iphone_life_events")}
IPHONE_OWED = {"iphone_build": ("shared", "check", "iphone-only"), "iphone_pictures": ("shared", "check", "iphone-only"),
               "iphone_flows": ("check", "iphone-only"), "iphone_life_events": ("check", "iphone-only")}
IPHONE_NEEDS_SCREEN = {"iphone_pictures", "iphone_life_events"}
RUN_ID = re.compile(r"/actions/runs/\d+|(?<![\w.])\d{8,}(?![\w.])")
PLATFORMS = ("android", "ios")


def _filled(v):
    return bool(str(v or "").strip()) and not NOT_YET.search(str(v))


def _only_iphone_open(g, st):
    """Fix 8. PURE. The gate is not marked done, but its evidence is written and every check in it that is open is
    an iPhone check (at least one is): the Android part is done, only iPhone proof is missing."""
    if g not in IPHONE_RUN_CHECKS or not _filled(st.get("evidence")):
        return False
    checks = st.get("checks") if isinstance(st.get("checks"), dict) else {}
    open_ = [k for k, v in checks.items() if not _filled(v)]
    return bool(open_) and all(k in IPHONE_RUN_CHECKS[g] for k in open_)


def iphone_gaps(card):
    """Fix 8. PURE. The iPhone proof the iPhone release needs from this card: each iPhone run check its tag owes
    (by touches) must hold a run id; tag check or iphone-only needs real_iphone filled."""
    ip = card.get("iphone") if isinstance(card.get("iphone"), dict) else {}
    tag = str(ip.get("tag") or "none")
    touches = card.get("touches") or []
    gates = card.get("gates") if isinstance(card.get("gates"), dict) else {}
    out = []
    for g, names in IPHONE_RUN_CHECKS.items():
        checks = (gates.get(g) or {}).get("checks") or {}
        for k in names:
            if tag not in IPHONE_OWED[k] or (k in IPHONE_NEEDS_SCREEN and "screen" not in touches):
                continue
            v = str(checks.get(k) or "")
            if not RUN_ID.search(v) or NOT_YET.search(v):
                out.append(f"{g}.{k}")
    if tag in ("check", "iphone-only") and not [x for x in (ip.get("real_iphone") or []) if str(x).strip()]:
        out.append("iphone.real_iphone")
    return out


def _open_before_store(card, platform="android"):
    """Gates of the card's lane before G7 that are not done with real evidence (G6 never by code reading).
    Fix 8: on android a gate whose only open items are iPhone checks counts as done; on ios the iPhone proof the
    tag owes is listed too."""
    gates = card.get("gates") if isinstance(card.get("gates"), dict) else {}
    out = []
    for g in LANE_DONE.get(card.get("lane"), GATES):
        if g == "G7_delivered":
            continue
        st = gates.get(g) if isinstance(gates.get(g), dict) else {}
        ev = str(st.get("evidence", "")).strip()
        if g == "G6_proven" and READ_ONLY_PROOF.search(ev):
            out.append(g)
        elif not st.get("done") or not ev:
            if not (platform == "android" and _only_iphone_open(g, st)):
                out.append(g)
    if platform == "ios":
        out += iphone_gaps(card)
    return out


def release_code_ids(commits, cards=None):
    """R-863: the change ids whose code is in this release: named in the SUBJECT of a commit that changes app
    files (the same subject-only rule as the push check). PURE."""
    ids = set()
    claims = claimed_commits(cards)
    for _sha, msg, files in commits:
        if not any(APP_PATH.search(f) and not f.endswith(".md") for f in files):
            continue
        subject = (msg or "").strip().splitlines()[0] if (msg or "").strip() else ""
        ids |= {f"R-{x}" for x in R_ID.findall(subject)} | _claimed_by(_sha, claims)
    return ids


def release_problems(cards, code_ids=None, root=".", platform="android", files=None):
    """code_ids None (the release's commits could not be read): every open card that is not dark blocks, as before.
    Otherwise (R-863, owner 3 Dec 2026: "Fix the gate (A)") only cards with code in this release are judged:
    dark never blocks; done is already checked by card_problems; skipped needs the owner's words in skipped_by;
    active or waiting blocks while a gate of its lane before G7 lacks evidence. G7 (store delivery) can only
    happen after the release, so it never blocks it; release_notes lists those cards on every release."""
    if code_ids is None:
        return [f"{cid}: still {c.get('status')}; finish it, mark it dark (behind a switch that is off) or skipped"
                for cid, c in sorted(cards.items())
                if isinstance(c, dict) and c.get("status") in ("active", "waiting") and not c.get("dark")]
    out = []
    for cid, c in sorted(cards.items()):
        if not isinstance(c, dict) or cid not in code_ids or c.get("dark"):
            continue
        status = c.get("status")
        if status == "skipped" and not str(c.get("skipped_by", "")).strip():
            out.append(f"{cid}: skipped but its code is in this release and skipped_by (the owner's words) is empty")
        elif status in ("active", "waiting"):
            gaps = _open_before_store(c, platform)
            if gaps:
                out.append(f"{cid}: code is in this release but {', '.join(gaps)} not done with evidence")
        # R-895 gate 3: an open card in the release is named too (a done G6 is already judged by card_problems).
        g6 = (c.get("gates") or {}).get("G6_proven") or {}
        if status in ("active", "waiting") and not g6.get("done") and cid not in TEST_FAULT_GRANDFATHERED:
            for gap in test_fault_gate_gaps(c, root, files):
                out.append(f"{cid}: code is in this release and a proof run failed on a TEST fault: {gap}")
    return out


def release_notes(cards, code_ids, platform="android"):
    """Plain lines for the release summary: cards that wait only for the store (G7, checked after the release),
    and open cards with no code in this release (they ship nothing)."""
    store, later = [], []
    for cid, c in sorted(cards.items()):
        if not isinstance(c, dict) or c.get("status") not in ("active", "waiting") or c.get("dark"):
            continue
        if not _open_before_store(c, platform):
            store.append(cid)
        elif code_ids is not None and cid not in code_ids:
            later.append(cid)
    lines = []
    if store:
        lines.append(f"Waiting only for store delivery (G7, check after the release): {', '.join(store)}")
    if later:
        lines.append(f"Open, no code in this release (ships nothing): {', '.join(later)}")
    return lines


def last_release_tag_before_head(head="HEAD"):
    """The last plain vX.Y.Z tag below this release, by version (release_notes_check.last_release_tag), or None."""
    from release_notes_check import _key, last_release_tag
    tags = subprocess.run(["git", "tag", "--list", "v[0-9]*"], capture_output=True, text=True)
    here = subprocess.run(["git", "tag", "--points-at", head], capture_output=True, text=True)
    if tags.returncode != 0 or here.returncode != 0:
        return None
    plain_here = [t for t in here.stdout.split() if re.fullmatch(r"v\d+\.\d+\.\d+", t)]
    version = max(plain_here, key=lambda t: _key(t[1:]))[1:] if plain_here else "999999.0.0"
    return last_release_tag(tags.stdout.splitlines(), version)


def release_commits(base, head="HEAD", cap=RELEASE_COMMIT_CAP):
    """Every commit in base..head as (sha, message, files), or None when git fails or the range is over the cap,
    so a broken lookup keeps the strict rule instead of trimming the list."""
    r = subprocess.run(["git", "log", "--format=%x00%H%x01%B%x02", "--name-only", f"{base}..{head}"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        return None
    out = []
    for block in r.stdout.split("\x00")[1:]:
        sha, _, rest = block.partition("\x01")
        msg, _, files = rest.partition("\x02")
        out.append((sha.strip(), msg, [f for f in files.splitlines() if f.strip()]))
    return None if len(out) > cap else out


def git_commits(base, head):
    try:
        shas = subprocess.run(["git", "rev-list", f"{base}..{head}"], capture_output=True, text=True,
                              check=True).stdout.split()
    except Exception:
        shas = [head]
    out = []
    for s in shas[:300]:
        msg = subprocess.run(["git", "log", "-1", "--format=%B", s], capture_output=True, text=True).stdout
        files = subprocess.run(["git", "show", "--name-only", "--format=", s], capture_output=True,
                               text=True).stdout.split()
        out.append((s, msg, files))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--base")
    ap.add_argument("--head", default="HEAD")
    ap.add_argument("--release", action="store_true")
    ap.add_argument("--since", help="release only: the last release tag (default: found by version)")
    ap.add_argument("--summary")
    ap.add_argument("--cards-ref", help="R-898: read the cards from this git ref (e.g. origin/main) when it holds "
                                        "--head; else this checkout's cards")
    ap.add_argument("--platform", choices=PLATFORMS, default="android",
                    help="release only: android (iPhone-only open checks never block) or ios (they do)")
    a = ap.parse_args(argv)
    cards, problems = load_cards(".")
    notes = []
    if a.cards_ref:
        anc = subprocess.run(["git", "merge-base", "--is-ancestor", a.head, a.cards_ref], capture_output=True)
        newer = load_cards(".", a.cards_ref) if anc.returncode == 0 else None
        if newer is None:
            notes.append(f"Cards read from this checkout: {a.cards_ref} could not be read or does not hold {a.head}.")
        else:
            ref_cards, ref_problems = newer
            cards = merge_cards(cards, ref_cards)
            names = set(ref_cards)
            problems = [p for p in problems if not any(p.startswith(n + ":") or p.startswith(n + ".json") for n in names)]
            problems += ref_problems
            notes.append(f"Cards read from {a.cards_ref} (the newest proof; it holds {a.head}): {len(ref_cards)} card(s).")
    if a.base:
        problems += commits_needing_cards(git_commits(a.base, a.head), cards)
    if a.release:
        base = a.since or last_release_tag_before_head(a.head)
        commits = release_commits(base, a.head) if base else None
        code_ids = release_code_ids(commits, cards) if commits is not None else None
        if commits is not None and not a.base:
            before_rule = release_commits(base, RULE_START_SHA) or []
            exempt = {s for s, _m, _f in before_rule}
            problems += commits_needing_cards([c for c in commits if c[0] not in exempt], cards)
        if code_ids is None:
            notes.append("Release commits could not be read: every open card blocks (strict rule).")
        else:
            notes.append(f"Release range {base}..{a.head}: {len(commits)} commit(s), code for {len(code_ids)} change id(s).")
        problems += release_problems(cards, code_ids, platform=a.platform)
        notes += release_notes(cards, code_ids, a.platform)
        notes.append(f"Platform: {a.platform}" + (" (an open item that is only iPhone proof does not block)"
                                                   if a.platform == "android" else " (iPhone proof the tag owes blocks)"))
    open_cards = [c for c in cards.values() if isinstance(c, dict) and c.get("status") in ("active", "waiting")]
    lines = [f"No Gaps card check: {len(cards)} card(s), {len(open_cards)} open, {len(problems)} problem(s)."]
    lines += [f"- {p}" for p in problems]
    lines += [f"Note: {n}" for n in notes]
    print("\n".join(lines))
    if a.summary:
        with open(a.summary, "a", encoding="utf-8") as f:
            f.write("### No Gaps card check\n\n" + "\n".join(lines) + "\n")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
