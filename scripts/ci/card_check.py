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
  R-931   (owner 6 Dec 2026: "fix this for good without compromising on accuracy of releases"): "dark" is no longer
          trusted. A card counts as switched off only when its switch_proof {"at": "path:line", "off": "NAME = false"}
          holds in the release commit (that whole line, not a comment or test file, and a file the card's release
          commits changed reads NAME), and this version's What's new names it nowhere. Every What's new line of this
          version must have its card id in a comment just above it; the cards it names are in the release, and a
          named "skipped" card blocks. Push check: dark needs a well-formed switch_proof.
  R-1006  (owner 12 Dec 2026, fresh-eyes rule point 5): from R-1004 on, G5 (or the card) cannot be done while a
          G5 feel finding (gates.G5_review.feel_findings) is open or deferred, or is "backlog" on a screen the card
          lists in "screens". Backlog is only for neighbour_screens, with a row id like F376.
  R-1021  (owner 12 Dec 2026, hard: an approved prototype is built whole): the design ledger
          docs/designs/APPROVED-SCREENS.json is shape-checked on every push; --release (app, iPhone and Worker
          deploy) refuses while a screen it ships has no built card and no 'not now' in his words (design_ledger.py).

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
import posixpath
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import design_ledger  # noqa: E402  R-1021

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
    dis = card.get("disowned_commits", [])
    if not isinstance(dis, list) or any(not isinstance(x, str) or not re.fullmatch(r"[0-9a-f]{7,40}", x) for x in dis):
        out.append(f"{cid}: disowned_commits must be a list of commit sha prefixes (7+ letters)")
    if card.get("dark") or "switch_proof" in card:
        for gap in proof_shape_gaps(card.get("switch_proof")):
            out.append(f"{cid}: dark (switched off) needs a well-formed switch_proof: {gap}")
    if g5_lock_applies(card) and (gates["G5_review"].get("done") or status == "done"):
        for gap in feel_findings_gaps(card):
            out.append(f"{cid}: G5 cannot be done: {gap}")
    return out


# R-1006 (owner, 12 Dec 2026, fresh-eyes-review-before-anything-ships.md point 5): "you never get anything correct
# the first time so you always something to improve later... drives me crazy". R-952's fresh-eyes review found the
# changed weight box still read as a step back; the helper wrote "a next card should..." and landed the card. Now a
# card lists the screens it changes ("screens") and the neighbours it pictured ("neighbour_screens"), and every G5
# feel-review finding is a row in gates.G5_review.feel_findings: {screen, what, status} where status is
#   fixed          + "fix": what changed (a commit or the change itself), never a deferral
#   not_a_problem  + "why": why the reviewer was wrong, never a deferral
#   backlog        + "backlog_row": the OWNER-INBOX row id (F<n>); ONLY for a screen in neighbour_screens
# Anything else (open, next card, later) is refused. Matching is on the listed names, never on guessing words.
# Cards numbered from G5_LOCK_START on (the first free number when the lock was built) carry it; older cards keep
# their free-text G5 evidence.
G5_LOCK_START = 1004
SCREEN_TOUCHES = {"screen", "words", "numbers", "watch", "workout_flow"}
FEEL_STATUSES = ("fixed", "not_a_problem", "backlog")
BACKLOG_ROW = re.compile(r"^F\d+$")
DEFERRAL = re.compile(r"next card|follow[- ]?up|\blater\b|backlog|another card|separate card|new card|future|"
                      r"\bto ?do\b|\btbd\b|\bpending\b|not yet", re.I)


def g5_lock_applies(card):
    m = R_ID.fullmatch(str(card.get("id", "")))
    return bool(m) and int(m.group(1)) >= G5_LOCK_START


def _screen_key(name):
    return " ".join(str(name).split()).casefold()


def feel_findings_gaps(card):
    """R-1006. PURE. Why a card's G5 feel findings do not let G5 count as done. Empty = fine."""
    out = []
    screens, neighbours = card.get("screens"), card.get("neighbour_screens", [])
    for key, val in (("screens", screens), ("neighbour_screens", neighbours)):
        if not isinstance(val, list) or any(not isinstance(s, str) or not s.strip() for s in val):
            out.append(f"\"{key}\" must be a list of screen names")
    if out:
        return out
    touched = {_screen_key(s) for s in screens}
    near = {_screen_key(s) for s in neighbours}
    both = sorted(touched & near)
    if both:
        out.append(f"{', '.join(both)} is in both screens and neighbour_screens; a screen the card changes is "
                   "never a neighbour")
    if not touched and SCREEN_TOUCHES & set(card.get("touches") or []):
        out.append("the card touches what people see (" + ", ".join(sorted(SCREEN_TOUCHES & set(card["touches"])))
                   + ") but \"screens\" names no screen it changes")
    findings = card["gates"]["G5_review"].get("feel_findings")
    if findings is None and not touched:
        return out
    if not isinstance(findings, list):
        return out + ["gates.G5_review.feel_findings must list every feel-review finding as {screen, what, status} "
                      "(an empty list when the reviewers found nothing)"]
    for n, f in enumerate(findings, 1):
        if not isinstance(f, dict):
            out.append(f"feel finding {n} is not {{screen, what, status}}")
            continue
        scr = _screen_key(f.get("screen", ""))
        label = f"feel finding {n} ({str(f.get('screen', '')).strip() or 'no screen'})"
        if not str(f.get("what", "")).strip():
            out.append(f"{label} has no \"what\"")
        if scr not in touched and scr not in near:
            out.append(f"{label}: its screen is not in screens or neighbour_screens; name it exactly as listed")
        st = f.get("status")
        if st not in FEEL_STATUSES:
            out.append(f"{label} is left open (status {st!r}); a finding is fixed, not_a_problem, or (neighbour "
                       "screens only) backlog")
        elif st == "backlog":
            if scr in touched:
                out.append(f"{label} is on a screen this card touches, so it is fixed inside this card, never a "
                           "next card or backlog (owner, 12 Dec 2026)")
            if not BACKLOG_ROW.match(str(f.get("backlog_row", "")).strip()):
                out.append(f"{label} is backlog but has no backlog_row id like F376")
        else:
            key = "fix" if st == "fixed" else "why"
            text = str(f.get(key, "")).strip()
            if not text:
                out.append(f"{label} is {st} but \"{key}\" is empty")
            elif DEFERRAL.search(text):
                out.append(f"{label} is {st} but its \"{key}\" defers the work ({DEFERRAL.search(text).group(0)!r}); "
                           "fix it inside this card")
    return out


# R-931 (owner 6 Dec 2026: "Just ensure you fix this for good without compromising on accuracy of releases").
# R-917 was marked dark while its code was live and 0.82.0's What's new announced it, and the release check trusted
# the mark. Now a card counts as switched off only when its switch_proof {"at": "path:line", "off": "NAME = value"}
# holds in the RELEASE commit: that whole line (declaration words and a trailing ; or , aside) is NAME = off value,
# it is not a comment or a test file, and a non-comment line of a file the card's release commits changed reads
# NAME. A card this version's What's new names is never dark. Anything unproven is judged in full.
OFF_VALUE = r"(?:false|False|FALSE|0|null|None|nil|undefined|''|\"\"|'off'|\"off\")"
OFF_TEXT = re.compile(r"^([A-Za-z_]\w*)\s*[=:]\s*(" + OFF_VALUE + r")$")
PROOF_AT = re.compile(r"^([\w./@()\[\]+-]+):(\d+)$")
DECL_WORDS = re.compile(r"^(?:(?:export|public|private|internal|protected|static|final|const|let|var|val|"
                        r"readonly|boolean|bool|Boolean|default)\s+)+")
COMMENT_LINE = re.compile(r"^\s*(?://|#|\*|/\*|<!--)")
TEST_PATH = re.compile(r"(^|/)(test|tests|__tests__|fixtures|e2e|qa|androidTest)/|\.(test|spec)\.|(^|/)test_[^/]*\.py$")
WHATS_NEW_FILE = "apps/mobile/src/lib/whatsNew.ts"
SHIP_PLATFORMS = ("android", "ios", "web")  # web = an admin panel / website Worker deploy (deploy_gate.py)
WN_ID = re.compile(r"\bR-(\d{3,4})(?![0-9])")  # 'R-910b' names R-910


def _proofs(sp):
    return sp if isinstance(sp, list) else [sp]


def proof_shape_gaps(sp):
    """R-931. PURE. What is wrong with a switch_proof's shape (no git): empty = well formed."""
    if sp is None or sp == [] or sp == {}:
        return ["no switch_proof {\"at\": \"path:line\", \"off\": \"NAME = false\"}"]
    out = []
    for p in _proofs(sp):
        if not isinstance(p, dict):
            out.append(f"{p!r} is not {{\"at\": \"path:line\", \"off\": \"NAME = false\"}}")
            continue
        if not PROOF_AT.match(str(p.get("at", "")).strip()):
            out.append(f"at {p.get('at')!r} is not path:line")
        elif TEST_PATH.search(PROOF_AT.match(str(p.get("at")).strip()).group(1)):
            out.append(f"at {p.get('at')!r} is a test file, never the app's switch")
        if not OFF_TEXT.match(" ".join(str(p.get("off", "")).split())):
            out.append(f"off {p.get('off')!r} is not NAME = an off value (false, 0, null, '', 'off')")
        if p.get("platform") not in SHIP_PLATFORMS:
            out.append(f"platform {p.get('platform')!r} is not one of {', '.join(SHIP_PLATFORMS)} (each platform it "
                       "is switched off on needs its own proof)")
    return out


def _bare(line):
    """A source line without declaration words, its type and a trailing ; or , (whitespace collapsed). PURE."""
    s = " ".join(line.strip().rstrip(";,").split())
    s = DECL_WORDS.sub("", s)
    return re.sub(r"^([A-Za-z_]\w*)\s*:\s*[A-Za-z_][\w.<>\[\]]*\s*=", r"\1 =", s)  # NAME: boolean = false


def _same(line, off):
    a, b = _bare(line), " ".join(off.split())
    norm = lambda s: re.sub(r"\s*([=:])\s*", r" \1 ", s)  # noqa: E731
    return not COMMENT_LINE.match(line) and norm(a) == norm(b)


def switch_proof_gaps(card, read_file, touched, platform="android"):
    """R-931. Why this card does NOT count as switched off on `platform` (empty = proven). read_file(path) -> the
    file's text at the release commit, or None; touched: the files this card's release commits changed. Only the
    proofs for this platform count (main chat 6 Dec: one mark must never hide a card from two releases)."""
    if not card.get("dark"):
        return ["not marked dark"]
    sp = card.get("switch_proof")
    shape = proof_shape_gaps(sp)
    if shape:
        return shape
    mine = [p for p in _proofs(sp) if p.get("platform") == platform]
    if not mine:
        return [f"no switch_proof for the {platform} release (its proofs cover only "
                f"{', '.join(sorted({str(p.get('platform')) for p in _proofs(sp)}))})"]
    out = []
    for p in mine:
        path, n = PROOF_AT.match(p["at"].strip()).groups()
        off = " ".join(p["off"].split())
        name = OFF_TEXT.match(off).group(1)
        text = read_file(path)
        if text is None:
            out.append(f"{path} is not in the release commit")
            continue
        lines = text.splitlines()
        n = int(n)
        if not 1 <= n <= len(lines) or not _same(lines[n - 1], off):
            moved = [i for i, ln in enumerate(lines, 1) if _same(ln, off)]
            got = lines[n - 1].strip()[:100] if 1 <= n <= len(lines) else "(no such line)"
            out.append(f"{path}:{n} is not '{off}' in the release commit (it reads: {got})"
                       + (f"; that line is now {path}:{moved[0]}, so update switch_proof.at" if moved else ""))
            continue
        word = re.compile(r"\b" + re.escape(name) + r"\b")
        readers = []
        for f in touched:
            if TEST_PATH.search(f):
                continue
            t = read_file(f) or ""
            for i, ln in enumerate(t.splitlines(), 1):
                if word.search(ln) and not COMMENT_LINE.match(ln) and not (f == path and i == n):
                    readers.append(f)
                    break
        if not readers:
            out.append(f"no file this card's release commits changed reads {name} (outside comments and tests): "
                       "the switch is not shown to hold this card's code")
    return out


def _tokens(src):
    """R-931. PURE. (kind, text) for a TS source: 'comment', 'string' (unquoted), 'code'."""
    out, i, n, code = [], 0, len(src), []
    while i < n:
        c = src[i]
        if src.startswith("//", i) or src.startswith("/*", i):
            end = src.find("\n", i) if c == "/" and src[i + 1] == "/" else src.find("*/", i + 2)
            end = n if end < 0 else (end if src[i + 1] == "/" else end + 2)
            out += [("code", "".join(code))] if code else []
            code = []
            out.append(("comment", src[i:end]))
            i = end
        elif c in "'\"`":
            j, buf = i + 1, []
            while j < n and src[j] != c:
                if src[j] == "\\" and j + 1 < n:
                    buf.append(src[j + 1])
                    j += 2
                    continue
                buf.append(src[j])
                j += 1
            out += [("code", "".join(code))] if code else []
            code = []
            out.append(("string", "".join(buf)))
            i = j + 1
        else:
            code.append(c)
            i += 1
    if code:
        out.append(("code", "".join(code)))
    return out


def whats_new_entries(src):
    """R-931. PURE. [(version, [(line text, {card ids in the comments since the previous line})])] of
    WHATS_NEW_LOG; None when the list is not there. Header comments above `lines:` count for no line."""
    if not isinstance(src, str) or "WHATS_NEW_LOG" not in src:
        return None
    toks = _tokens(src[src.find("WHATS_NEW_LOG"):])
    entries, pending, key = [], set(), None
    for kind, text in toks:
        if kind == "comment":
            pending |= {f"R-{x}" for x in WN_ID.findall(text)}
        elif kind == "code":
            m = re.search(r"\b(version|text|lines)\s*:\s*$", text)
            key = m.group(1) if m else None
            if re.search(r"\blines\s*:", text):
                pending = set()
        elif kind == "string" and key == "version":
            entries.append((text, []))
            pending = set()
        elif kind == "string" and key == "text" and entries:
            entries[-1][1].append((" ".join(text.split()), pending))
            pending = set()
        if kind != "code":
            key = None if kind == "string" else key
    return entries or None


def _vkey(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v))[:3]) or (0,)


def whats_new_named(src, base_tag, head_version=None):
    """R-931. PURE. (card ids named by this version's What's new lines, ['<version> line <n>: <text>' for each line
    with no card id above it]). This version = every entry newer than the last release tag and not newer than the
    tag at the release commit. None when the tag or the list cannot be read (then no card counts as dark)."""
    entries = whats_new_entries(src)
    if entries is None or not base_tag:
        return None
    named, unnamed = set(), []
    for version, lines in entries:
        if _vkey(version) <= _vkey(base_tag) or (head_version and _vkey(version) > _vkey(head_version)):
            continue
        for k, (text, ids) in enumerate(lines, 1):
            named |= ids
            if not ids:
                unnamed.append(f"{version} line {k}: {text}")
    return named, unnamed


def whats_new_problems(unnamed):
    """R-931. PURE. A What's new line of this version with no card id cannot be matched to its card."""
    return [f"What's new {u[:120]}: no card id (// R-<n>) in a comment just above it, so the release cannot tell "
            "which card it announces" for u in unnamed]


def decide_dark(cards, proof_gaps, named):
    """R-931. PURE. (ids that count as switched off, reason lines for each dark mark that does not).
    proof_gaps: {card id: switch_proof_gaps(...)}; named: this version's What's new ids, or None (unknown)."""
    ok, why = set(), []
    for cid, c in sorted(cards.items()):
        if not isinstance(c, dict) or not c.get("dark"):
            continue
        gaps = proof_gaps.get(cid, ["switch not checked"])
        if named is None:
            why.append(f"{cid}: marked dark but checked in full: this version's What's new could not be read")
        elif cid in named:
            why.append(f"{cid}: marked dark but checked in full: this version's What's new announces it")
        elif gaps:
            why.append(f"{cid}: marked dark but checked in full: {'; '.join(gaps)}")
        else:
            ok.add(cid)
    return ok, why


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


def disowned_commits(cards):
    """R-958 (10 Dec 2026): a commit whose subject named the WRONG card. {prefix: set of card ids} from each card's
    "disowned_commits" list (sha prefixes, 7+ letters). PURE."""
    out = {}
    for cid, c in (cards or {}).items():
        for sha in (c.get("disowned_commits") or []) if isinstance(c, dict) else []:
            if isinstance(sha, str) and re.fullmatch(r"[0-9a-f]{7,40}", sha):
                out.setdefault(sha, set()).add(cid)
    return out


def open_claims(cards):
    """R-958 review B1: the claims of OPEN cards only (active or waiting), the only cards a disowned commit may move
    to: a done or skipped card is not judged again, so code moved there would never be judged. PURE."""
    return claimed_commits({cid: c for cid, c in (cards or {}).items()
                            if isinstance(c, dict) and c.get("status") in ("active", "waiting")})


def commit_ids(sha, subject, claims, disowned, open_claims_=None):
    """R-958. PURE. The card ids a commit counts for: the ids its subject names plus the cards that claim it, minus a
    named card that disowns it, and only when ANOTHER OPEN card claims it (so the code is still judged, under the right
    card; a disowned commit nobody else open claims stays with the card it names). open_claims_ None = claims."""
    claimed = _claimed_by(sha, claims)
    movers = _claimed_by(sha, claims if open_claims_ is None else open_claims_)
    ids = {f"R-{x}" for x in R_ID.findall(subject)} | claimed
    gone = {cid for cid in _claimed_by(sha, disowned) if movers - {cid} and cid not in claimed}
    return ids - gone


def disown_notes(commits, cards):
    """R-958 review B1: one plain line per disown the check applied, so a move is never silent. PURE."""
    claims, disowned, opn = claimed_commits(cards), disowned_commits(cards), open_claims(cards)
    out = []
    for sha, msg, _files in commits or []:
        subject = (msg or "").strip().splitlines()[0] if (msg or "").strip() else ""
        named = {f"R-{x}" for x in R_ID.findall(subject)} | _claimed_by(sha, claims)
        for cid in sorted(named - commit_ids(sha, subject, claims, disowned, opn)):
            out.append(f"{cid} disowns {sha[:9]}; judged under {', '.join(sorted(_claimed_by(sha, opn) - {cid}))}")
    return out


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
            if not (platform in ("android", "web") and _only_iphone_open(g, st)):
                out.append(g)
    if platform == "ios":
        out += iphone_gaps(card)
    return out


def release_code_ids(commits, cards=None, prefixes=None):
    """R-863: the change ids whose code is in this release: named in the SUBJECT of a commit that changes app
    files (the same subject-only rule as the push check). R-931: with prefixes (ship_prefixes), only files that
    ship in this target count (the phone app, or one Worker deploy). PURE."""
    ids = set()
    claims, disowned, opn = claimed_commits(cards), disowned_commits(cards), open_claims(cards)
    for _sha, msg, files in commits:
        if not any((f.startswith(tuple(prefixes)) if prefixes is not None else APP_PATH.search(f))
                   and not f.endswith(".md") for f in files):
            continue
        subject = (msg or "").strip().splitlines()[0] if (msg or "").strip() else ""
        ids |= commit_ids(_sha, subject, claims, disowned, opn)
    return ids


def release_problems(cards, code_ids=None, root=".", platform="android", files=None, dark_ok=frozenset(),
                     named=frozenset()):
    """code_ids None (the release's commits could not be read): every open card that is not proven dark blocks.
    Otherwise (R-863, owner 3 Dec 2026: "Fix the gate (A)") only cards with code in this release are judged:
    a proven dark card never blocks; done is already checked by card_problems; skipped needs the owner's words in
    skipped_by; active or waiting blocks while a gate of its lane before G7 lacks evidence. G7 (store delivery) can
    only happen after the release, so it never blocks it; release_notes lists those cards on every release.
    R-931: dark counts only for ids in dark_ok (switch proven in the release commit, not named by What's new; see
    release_scope); a skipped card this version's What's new names (named) is a problem."""
    dark_ok = set(dark_ok or ())
    named = set(named or ())
    if code_ids is None:
        return [f"{cid}: still {c.get('status')}; finish it, prove its switch is off (switch_proof) or mark it skipped"
                for cid, c in sorted(cards.items())
                if isinstance(c, dict) and c.get("status") in ("active", "waiting") and cid not in dark_ok]
    out = []
    for cid, c in sorted(cards.items()):
        if not isinstance(c, dict) or cid not in code_ids or cid in dark_ok:
            continue
        status = c.get("status")
        if status == "skipped" and cid in named:
            out.append(f"{cid}: skipped, but this version's What's new announces it: finish the card or take the line out")
        elif status == "skipped" and not str(c.get("skipped_by", "")).strip():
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


def release_notes(cards, code_ids, platform="android", dark_ok=frozenset()):
    """Plain lines for the release summary: cards that wait only for the store (G7, checked after the release),
    and open cards with no code in this release (they ship nothing). R-931: only proven dark cards are left out."""
    store, later = [], []
    for cid, c in sorted(cards.items()):
        if not isinstance(c, dict) or c.get("status") not in ("active", "waiting") or cid in (dark_ok or ()):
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


def git_reader(head, root="."):
    """R-931: read_file(path) -> the file's text at commit `head`, or None (cached)."""
    cache = {}

    def read(path):
        if path not in cache:
            r = subprocess.run(["git", "show", f"{head}:{path}"], cwd=root, capture_output=True)
            cache[path] = r.stdout.decode("utf-8", "replace") if r.returncode == 0 else None
        return cache[path]
    return read


def head_version(head="HEAD"):
    """R-931: X.Y.Z of the plain vX.Y.Z tag at the release commit, or None (a preflight before the tag)."""
    r = subprocess.run(["git", "tag", "--points-at", head], capture_output=True, text=True)
    plain = [t[1:] for t in r.stdout.split() if re.fullmatch(r"v\d+\.\d+\.\d+", t)] if r.returncode == 0 else []
    return max(plain, key=_vkey) if plain else None


def files_by_card(commits, cards):
    """R-931. PURE. {card id: files its release commits changed} (subject ids and "commits" claims, as
    release_code_ids)."""
    out = {}
    claims, disowned, opn = claimed_commits(cards), disowned_commits(cards), open_claims(cards)
    for sha, msg, files in commits or []:
        subject = (msg or "").strip().splitlines()[0] if (msg or "").strip() else ""
        for cid in commit_ids(sha, subject, claims, disowned, opn):
            out.setdefault(cid, set()).update(files)
    return out


IMPORT_PATH = re.compile(r"""(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}/[^'"]+)['"]""")
SOURCE_FILE = re.compile(r"\.(?:js|mjs|cjs|ts|tsx|jsx)$")


def _top(path):
    """'apps/dashboard/' for 'apps/dashboard/src/x.ts'. PURE."""
    parts = path.split("/")
    return "/".join(parts[:2]) + "/" if len(parts) > 2 else path


def _deps(pkg_text):
    try:
        d = json.loads(pkg_text or "{}")
    except ValueError:
        return set()
    return set(d.get("dependencies") or {}) | set(d.get("peerDependencies") or {})


def ship_prefixes(target, read_file, paths):
    """R-931 (main chat 6 Dec 2026: a release covers only what it ships, derived, never a hand-typed list). PURE
    given read_file(path) at the release commit and paths (every file there). target "app" = the phone app
    (apps/mobile); "deploy/<name>" = that Worker: its folder, the app folder its assets come from, and every folder
    its sources import by a relative path. Both add, until nothing changes, the workspace packages an app folder
    depends on (package.json dependencies) and the folders a deploy folder imports. Sorted list of path prefixes;
    None when the target cannot be read (then every app file counts, the old strict rule)."""
    names = {}
    for f in paths:
        m = re.fullmatch(r"((?:apps|packages)/[^/]+)/package\.json", f)
        if m:
            try:
                names[json.loads(read_file(f) or "{}").get("name")] = m.group(1) + "/"
            except ValueError:
                continue
    if target == "app":
        if "apps/mobile/package.json" not in paths:
            return None
        todo = {"apps/mobile/"}
    else:
        cfg = read_file(f"{target}/wrangler.jsonc") or read_file(f"{target}/wrangler.toml")
        if cfg is None:
            return None
        todo = {target.rstrip("/") + "/"}
        body = "\n".join(ln for ln in cfg.splitlines() if not ln.strip().startswith("//"))
        m = re.search(r'"directory"\s*:\s*"([^"]+)"', body)
        if m:
            todo.add(_top(posixpath.normpath(posixpath.join(target, m.group(1)))))
    done = set()
    while todo:
        pre = todo.pop()
        if pre in done:
            continue
        done.add(pre)
        if pre.startswith(("apps/", "packages/")):
            for dep in _deps(read_file(pre + "package.json")):
                if dep in names and names[dep] not in done:
                    todo.add(names[dep])
        if pre.startswith("deploy/"):
            for f in paths:
                if f.startswith(pre) and SOURCE_FILE.search(f) and not TEST_PATH.search(f) \
                        and ".test." not in f:
                    for imp in IMPORT_PATH.findall(read_file(f) or ""):
                        t = _top(posixpath.normpath(posixpath.join(posixpath.dirname(f), imp)))
                        if t not in done and not t.startswith(".."):
                            todo.add(t)
    return sorted(done)


def last_deploy_tag(name, head="HEAD"):
    """R-931: the newest deploy-<name>-<UTC stamp> tag (written by deploy_gate.py when the check passed) that is
    in `head`'s history, or None."""
    r = subprocess.run(["git", "tag", "--merged", head, "--list", f"deploy-{name}-*"], capture_output=True, text=True)
    tags = sorted(t for t in r.stdout.split() if re.fullmatch(rf"deploy-{re.escape(name)}-\d{{8}}T\d{{4,6}}Z?", t))
    return tags[-1] if r.returncode == 0 and tags else None


def git_paths(head, root="."):
    r = subprocess.run(["git", "ls-tree", "-r", "--name-only", head], cwd=root, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    return set(r.stdout.splitlines()) if r.returncode == 0 else set()


def release_scope(cards, base, head="HEAD", commits=None, read_file=None, version=None, platform="android",
                  prefixes=None, paths=None):
    """R-931: everything the release judges a card by, from the release commit. One function for card_check and
    ios_gate. platform android / ios (the phone app; What's new read) or web (a Worker deploy: deploy_gate.py).
    prefixes: what this target ships (default: ship_prefixes('app')). {code_ids (None = unknown), named (None =
    unknown), unnamed, dark_ok, dark_why, prefixes}."""
    read_file = read_file or git_reader(head)
    if prefixes is None and platform != "web":
        prefixes = ship_prefixes("app", read_file, paths if paths is not None else git_paths(head))
    code_ids = release_code_ids(commits, cards, prefixes) if commits is not None else None
    if platform == "web":
        wn = (set(), [])  # the member What's new is the phone app's; a Worker deploy has none to announce a card
    else:
        wn = whats_new_named(read_file(WHATS_NEW_FILE), base, version or head_version(head))
    named, unnamed = (None, []) if wn is None else wn
    if code_ids is not None and named is not None:
        code_ids = code_ids | named
    touched = files_by_card(commits, cards)
    gaps = {cid: switch_proof_gaps(c, read_file, sorted(touched.get(cid, ())), platform)
            for cid, c in cards.items() if isinstance(c, dict) and c.get("dark")}
    if commits is None:
        gaps = {cid: ["the release commits could not be read, so the switch's readers are unknown"] for cid in gaps}
    dark_ok, dark_why = decide_dark(cards, gaps, named)
    return {"code_ids": code_ids, "named": named, "unnamed": unnamed, "dark_ok": dark_ok, "dark_why": dark_why,
            "prefixes": prefixes}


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
    ap.add_argument("--deploy", help="R-931, with --release: judge the cards a Worker deploy ships (deploy/<name>: "
                                     "panel, hq, gate) instead of the phone app; base = its last deploy-<name>-* tag")
    a = ap.parse_args(argv)
    cards, problems = load_cards(".")
    notes = []
    ledger_read = None  # R-1021: where the design ledger is read from (the cards' source)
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
            ledger_read = git_reader(a.cards_ref)
            notes.append(f"Cards read from {a.cards_ref} (the newest proof; it holds {a.head}): {len(ref_cards)} card(s).")
    if a.base:
        problems += commits_needing_cards(git_commits(a.base, a.head), cards)
    # R-1021 design ledger: every push checks its shape; a release judges it below.
    if ledger_read is None and a.release:
        ledger_read = git_reader(a.head)
    if ledger_read is not None:
        ledger_text = ledger_read(design_ledger.LEDGER_FILE)
    else:
        try:
            with open(design_ledger.LEDGER_FILE, encoding="utf-8") as f:
                ledger_text = f.read()
        except OSError:
            ledger_text = None
    ledger, ledger_problems = design_ledger.parse(ledger_text)
    if ledger_text is None:  # never had one (old history, test repos): a note; deleted since a release: blocks below
        notes.append(ledger_problems[0])
    else:
        problems += ledger_problems + (design_ledger.shape_problems(ledger) if ledger else [])
    if a.release:
        platform = "web" if a.deploy else a.platform
        if a.deploy:
            dtag = last_deploy_tag(a.deploy, a.head)
            base = a.since or dtag or last_release_tag_before_head(a.head)
            notes.append(f"Deploy {a.deploy}: range from {base}" + ("" if a.since or dtag else
                         " (no deploy tag yet: the last app release, whose check judged every app file before)"))
        else:
            base = a.since or last_release_tag_before_head(a.head)
        commits = release_commits(base, a.head) if base else None
        read = git_reader(a.head)
        target = f"deploy/{a.deploy}" if a.deploy else "app"
        prefixes = ship_prefixes(target, read, git_paths(a.head))
        if a.deploy and prefixes is None:
            problems.append(f"deploy/{a.deploy}/wrangler.jsonc is not in {a.head[:12]}: cannot tell what it ships")
        notes.append(f"Ships ({target}): {', '.join(prefixes) if prefixes else 'unknown, so every app file counts'}")
        sc = release_scope(cards, base, a.head, commits, read_file=read, platform=platform, prefixes=prefixes)
        code_ids = sc["code_ids"]
        if commits is not None and not a.base:
            before_rule = release_commits(base, RULE_START_SHA) or []
            exempt = {s for s, _m, _f in before_rule}
            problems += commits_needing_cards([c for c in commits if c[0] not in exempt], cards)
        if code_ids is None:
            notes.append("Release commits could not be read: every open card blocks (strict rule).")
        else:
            notes.append(f"Release range {base}..{a.head}: {len(commits)} commit(s), code for {len(code_ids)} change id(s)"
                         " (commit subjects plus cards this version's What's new names).")
        if sc["named"] is None:
            notes.append(f"This version's What's new ({WHATS_NEW_FILE}) could not be read: no card counts as dark.")
        else:
            notes.append(f"This version's What's new names: {', '.join(sorted(sc['named'])) or '(no card)'}.")
        problems += whats_new_problems(sc["unnamed"])
        problems += release_problems(cards, code_ids, platform=platform, dark_ok=sc["dark_ok"],
                                     named=sc["named"] or ())
        notes += sc["dark_why"]
        notes += [f"Disowned (R-958): {n}" for n in disown_notes(commits, cards)]
        if sc["dark_ok"]:
            notes.append(f"Switched off (switch proven off in {a.head[:12]}): {', '.join(sorted(sc['dark_ok']))}")
        notes += release_notes(cards, code_ids, platform, dark_ok=sc["dark_ok"])
        notes.append(f"Platform: {platform}" + (" (iPhone proof the tag owes blocks)" if platform == "ios" else
                                                " (an open item that is only iPhone proof does not block)"))
        old = design_ledger.parse(git_reader(base)(design_ledger.LEDGER_FILE))[0] if base else None
        if ledger_text is None and old:
            problems.append(f"{design_ledger.LEDGER_FILE} was in the last release ({base}) and is gone now: "
                            "put it back; the release cannot tell which approved screens it must carry")
        if ledger:
            history = release_commits(RULE_START_SHA, a.head, cap=10 ** 6)
            lp, ln = design_ledger.release_problems(
                ledger, cards, f"deploy/{a.deploy}" if a.deploy else a.platform,
                release_code_ids(history, cards) if history is not None else None,
                lambda c: _open_before_store(c, platform), dark_ok=sc["dark_ok"], paths=git_paths(a.head),
                version=head_version(a.head),
                old_ids={r.get("id"): r.get("ships") for r in old["screens"] if isinstance(r, dict)} if old else None)
            problems += lp
            notes += ln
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
