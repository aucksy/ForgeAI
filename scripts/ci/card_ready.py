#!/usr/bin/env python3
"""Card readiness (R-1050 D1, owner 13 Dec 2026: "Yes, build it": cards fill their own proof, the release only checks
that the proof is there).

TF-099 and TF-100: the 0.84.0 TestFlight upload and backup APK build were refused late because cards with code in the
release had empty G4-G6 proof. This runs FIRST in a release, in seconds, on the laptop:

  1. the release's own card rules: card_check.py --release on the release commit, cards read from origin/main
     (the same call release-apk.yml makes; android, plus ios when the iPhone goes too). Not a copy of its rules.
  2. plan review A9 (13 Dec 2026): a filled proof field is not enough. For every card with code in the release
     (card_check.release_scope: commit subjects plus What's new), each run id its G4 and G6 proof names is read
     from GitHub. At least one run per gate must:
       a. have concluded success;
       b. sit on the release commit or an ancestor of it;
       c. sit at or after the card's last code commit (the newest release commit naming the card that changes a
          file outside docs/, inside its file_boundary when it has one);
       d. for a PARTIAL phone run (qa-device.yml "(partial ...)") as G6 proof: have run every phone part the card's
          own files reach (flows_to_check.py). A whole run covers every part.
     G4 must name a run. A G6 proof that names no run (a real check) is not run-checked here.
     Review G5 (11): a run green only on a re-run (run_attempt above 1) never counts. A run on a land-branch commit
     the land robot rebased away counts for b and c when the card's file_boundary files there are byte-identical
     (git diff --quiet) to the card's last code commit on main.

Prints every missing thing in plain words and exits 1; exit 0 = ready.

Owner, 30 Dec 2026 11:31 ("What is this stupid paperwork that is stopping the release even though the release check
is passed? ... We made them, we can change them"): point 2 is a NOTE now. An old run number on a card says nothing
about the release: phone_gate.py asks for the build check and both whole phone rounds on the release's own code. Only
point 1 stops, because the store build runs the same check (release-apk.yml).

Run: python scripts/ci/card_ready.py [--head origin/main] [--cards-ref origin/main] [--no-iphone] [--no-runs]
Self-test: python -m unittest discover -s scripts/ci -p 'test_release_cmd.py'
"""
from __future__ import annotations

import argparse
import functools
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import card_check as cc  # noqa: E402

GATE_WORDS = {
    "G0_family": "G0 (the cause and its family)",
    "G1_design": "G1 (the design)",
    "G2_goldfish": "G2 (the plan review)",
    "G3_tests_first": "G3 (tests written first)",
    "G4_build": "G4 (a green build check, ci.yml)",
    "G5_review": "G5 (the review)",
    "G6_proven": "G6 (the proof run: tests or UAT)",
    "G7_delivered": "G7 (delivered to the store)",
}
RUN_GATES = ("G4_build", "G6_proven")
PROOF_STATUSES = ("active", "waiting", "done")


def plain(line):
    """PURE. A card_check problem line in plain words: gate keys become their names."""
    out = line
    for k, w in GATE_WORDS.items():
        out = re.sub(rf"\b{k}\.(\w+)", lambda m, w=w: f"{w}, its {m.group(1).replace('_', ' ')} check", out)
        out = re.sub(rf"\b{k}\b", w, out)
    return out


def run_ids(text):
    """PURE. The run ids a proof text names (".../actions/runs/123" or a bare 8+ digit number), in order."""
    out = []
    for m in cc.RUN_ID.findall(str(text or "")):
        rid = re.sub(r"\D", "", m)
        if rid and rid not in out:
            out.append(rid)
    return out


def is_code(path, boundary=()):
    """PURE. A file the app ships or tests (card_check.APP_PATH: apps/, deploy/, supabase/, packages/; not *.md);
    inside the boundary when one is given."""
    if not cc.APP_PATH.search(path) or path.endswith(".md"):
        return False
    return not boundary or any(path == b.rstrip("/") or path.startswith(b.rstrip("/") + "/") for b in boundary)


def version_bumps(commits, show=None):
    """The commits whose only code change is the "version" line of apps/mobile/app.json (a release bump, which
    changes no card's code). show(sha) -> that commit's -U0 diff of app.json."""
    show = show or (lambda sha: git("show", "--format=", "-U0", sha, "--", "apps/mobile/app.json"))
    out = set()
    for sha, _msg, files in commits or []:
        if [f for f in files if is_code(f)] != ["apps/mobile/app.json"]:
            continue
        changed = [ln for ln in show(sha).splitlines() if ln[:1] in "+-" and not ln.startswith(("+++", "---"))]
        if changed and all(re.match(r'^[+-]\s*"version"\s*:', ln) for ln in changed):
            out.add(sha)
    return out


def last_code_commit(cid, commits, cards, skip=frozenset()):
    """PURE. The newest commit of `commits` (newest first, as card_check.release_commits) that counts for the card
    (card_check.commit_ids: its subject or a claim) and changes code inside the card's file_boundary; when no commit
    touches the boundary, any code file. Commits in `skip` (version bumps) never count. None when the card has no code
    commit there."""
    card = cards.get(cid) or {}
    boundary = [b for b in (card.get("file_boundary") or []) if isinstance(b, str) and b.strip()]
    claims, disowned, opn = cc.claimed_commits(cards), cc.disowned_commits(cards), cc.open_claims(cards)
    loose = None
    for sha, msg, files in commits or []:
        if sha in skip:
            continue
        subject = (msg or "").strip().splitlines()[0] if (msg or "").strip() else ""
        if cid not in cc.commit_ids(sha, subject, claims, disowned, opn):
            continue
        if boundary and any(is_code(f, boundary) for f in files):
            return sha
        if loose is None and any(is_code(f) for f in files):
            loose = sha
            if not boundary:
                return sha
    return loose


def partial_parts(title):
    """PURE. The parts a partial qa-device.yml run ran (phone_gate.partial_parts), or None for a whole run."""
    t = title or ""
    if "(partial" not in t:
        return None
    m = re.search(r"\(partial (.*?), api \d+", t)
    return set(m.group(1).replace(",", " ").split()) if m else set()


def run_verdict(run, gate, last, head, is_ancestor, needed_parts, same_code=None):
    """PURE given is_ancestor(a, b), needed_parts() ({the card's own flow: the parts that run it}, or None = unknown)
    and same_code(a, b) (the card's file_boundary files are byte-identical in commits a and b). None when the run
    proves the gate, else the reason in plain words.
    Review G5 (11): a run made green by "Re-run failed jobs" (run_attempt above 1) never proves anything.
    Coordinator's A9 decision: a run on a land-branch commit the land robot rebased away still counts when the card's
    file_boundary files there are byte-identical to the card's last code commit on main (or, with none, the release
    commit): that run tested the same card code that ships."""
    rid = run.get("id")
    if run.get("error"):
        return f"run {rid} could not be read ({run['error']})"
    if run.get("conclusion") != "success":
        return f"run {rid} did not pass (it ended {run.get('conclusion') or run.get('status') or 'unknown'})"
    attempt = int(run.get("run_attempt") or 1)
    if attempt > 1:
        return f"run {rid} passed only on re-run attempt {attempt}; a re-run never proves a card (first attempt only)"
    sha = run.get("head_sha") or ""
    if not is_ancestor(sha, head):
        target = last or head
        if same_code and same_code(sha, target):
            sha = target  # rebased land-branch commit with the card's files unchanged: judged as that main commit
        else:
            return (f"run {rid} tested {sha[:12]}, which is not the release commit or before it, and the card's files "
                    f"there are not identical to {target[:12]} on main")
    if last and not is_ancestor(last, sha):
        return f"run {rid} tested {sha[:12]}, which is older than the card's last code change {last[:12]}"
    if gate == "G6_proven" and str(run.get("path", "")).endswith("qa-device.yml"):
        ran = partial_parts(run.get("display_title") or run.get("name"))
        if ran is not None:
            need = needed_parts()
            if need is None:
                return f"run {rid} is a partial phone run and the card's own phone parts could not be worked out"
            miss = sorted(f"{flow} (part {'/'.join(sorted(parts))})" for flow, parts in need.items() if not parts & ran)
            if miss:
                return f"run {rid} is a partial phone run that did not run the card's own flows: {', '.join(miss)}"
    return None


def card_run_problems(cid, card, last, head, fetch_run, is_ancestor, needed_parts, same_code=None):
    """Plain problem lines for one card's G4 and G6 run ids (empty = proven). fetch_run(id) -> GitHub run dict."""
    out = []
    lane = card.get("lane")
    gates = card.get("gates") if isinstance(card.get("gates"), dict) else {}
    for g in RUN_GATES:
        if g not in cc.LANE_DONE.get(lane, cc.GATES):
            continue
        ids = run_ids((gates.get(g) or {}).get("evidence"))
        if not ids:
            if g == "G4_build":
                out.append(f"{cid}: {GATE_WORDS[g]} names no run id: fill it (scripts/ci/card_fill.py does it)")
            continue
        why = []
        for rid in ids:
            v = run_verdict({"id": rid, **fetch_run(rid)}, g, last, head, is_ancestor, needed_parts, same_code)
            if v is None:
                why = None
                break
            why.append(v)
        if why:
            out.append(f"{cid}: {GATE_WORDS[g]} has no run that proves it: " + "; ".join(why))
    return out


# ------------------------------------------------------------------------------------------------ git and GitHub

def git(*args):
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.stdout.strip() if r.returncode == 0 else ""


def git_is_ancestor(a, b):
    if not a or not b:
        return False
    return subprocess.run(["git", "merge-base", "--is-ancestor", a, b], cwd=ROOT, capture_output=True).returncode == 0


@functools.lru_cache(maxsize=1)
def repo_name():
    m = re.search(r"github\.com[:/]([^/]+/[^/]+?)(?:\.git)?/?$", git("remote", "get-url", "origin"))
    return m.group(1) if m else ""


def code_paths(card, files=()):
    """PURE. The git pathspecs of the card's code: its file_boundary minus docs and notes, else the code files its
    commits changed."""
    out = [b.rstrip("/") for b in (card.get("file_boundary") or []) if isinstance(b, str) and b.strip()
           and not b.startswith("docs/") and not b.endswith(".md")]
    return out or sorted(f for f in files if is_code(f))


def git_same_code(paths):
    """same_code(a, b) for run_verdict: `git diff --quiet a b -- paths` (a rebased-away commit is fetched by id)."""
    def same(a, b):
        if not paths or not a or not b:
            return False
        if subprocess.run(["git", "cat-file", "-e", a + "^{commit}"], cwd=ROOT, capture_output=True).returncode != 0:
            subprocess.run(["git", "fetch", "-q", "origin", a], cwd=ROOT, capture_output=True)
        r = subprocess.run(["git", "diff", "--quiet", a, b, "--", *paths], cwd=ROOT, capture_output=True)
        return r.returncode == 0
    return same


@functools.lru_cache(maxsize=1)
def _token():
    import release_preflight as rp
    return rp.token()


def gh_json(path):
    """GET a GitHub API path: straight over HTTPS with the git credential token (fast), else through `gh api`."""
    tok = _token()
    if tok:
        import ssl
        import urllib.request
        ctx = None
        try:
            import certifi
            ctx = ssl.create_default_context(cafile=certifi.where())
        except ImportError:  # quiet: the system CA list
            pass
        req = urllib.request.Request(f"https://api.github.com/{path}", headers={
            "Authorization": f"Bearer {tok}", "Accept": "application/vnd.github+json", "User-Agent": "release-check"})
        with urllib.request.urlopen(req, timeout=30, context=ctx) as r:
            return json.loads(r.read().decode("utf-8") or "{}")
    r = subprocess.run(["gh", "api", path], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                       errors="replace")
    if r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout).strip()[:160] or "gh api failed")
    return json.loads(r.stdout or "{}")


def gh_run(rid, repo=None, _cache={}):
    if rid not in _cache:
        try:
            d = gh_json(f"repos/{repo or repo_name()}/actions/runs/{rid}")
            _cache[rid] = {k: d.get(k) for k in ("conclusion", "status", "head_sha", "path", "display_title", "name",
                                                 "html_url", "run_attempt")}
        except Exception as e:  # noqa: BLE001 said as the run's problem
            _cache[rid] = {"error": str(e)}
    return _cache[rid]


_PART_MAP = {}


def phone_parts_for(files, base=None, head=None):
    """{own flow: the phone parts that run it} for the phone-test flows the card's commits wrote or changed (and
    every flow running one of them as a sub-flow): flows_to_check.flows_reached + part_map, the same lookup
    phone_gate.parts_needed makes. Flows no part runs (iPhone flows, sub-flows) are left out. None = unknown."""
    try:
        import flows_to_check as ftc
        if "m" not in _PART_MAP:
            _PART_MAP["m"] = ftc.part_map()
        pmap = _PART_MAP["m"]
        return {f: set(pmap[f]) for f in ftc.flows_reached(list(files)) if pmap.get(f)}
    except Exception:  # noqa: BLE001 None = unknown; a partial run then cannot prove the card
        return None


# ------------------------------------------------------------------------------------------------ the check

def card_check_lines(head, cards_ref, platform):
    """(exit code, problem lines) of card_check.py --release on the release commit, as release-apk.yml runs it."""
    r = subprocess.run([sys.executable, os.path.join(HERE, "card_check.py"), "--release", "--head", head,
                        "--cards-ref", cards_ref, "--platform", platform], cwd=ROOT, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    lines = [ln[2:] for ln in r.stdout.splitlines() if ln.startswith("- ")]
    if r.returncode != 0 and not lines:
        lines = [f"card_check.py stopped: {(r.stderr or r.stdout).strip()[-300:]}"]
    return r.returncode, lines


def readiness(head="origin/main", cards_ref="origin/main", iphone=True, runs=True, fetch_run=None):
    """{ok, missing: [plain lines], code_ids, notes, sha}. Git and read-only GitHub calls only (card_check's git
    helpers run in the current folder, so this runs in ROOT)."""
    cwd = os.getcwd()
    os.chdir(ROOT)
    try:
        return _readiness(head, cards_ref, iphone, runs, fetch_run)
    finally:
        os.chdir(cwd)


def _readiness(head, cards_ref, iphone, runs, fetch_run):
    sha = git("rev-parse", head + "^{commit}")
    if not sha:
        return {"ok": False, "missing": [f"{head} is not a commit here: fetch it first"], "code_ids": [], "notes": [],
                "sha": ""}
    missing, notes, old = [], [], []
    for platform in (("android", "ios") if iphone else ("android",)):
        _rc, lines = card_check_lines(sha, cards_ref, platform)
        for ln in lines:
            p = plain(ln) + ("" if platform == "android" else " (iPhone)")
            if plain(ln) not in missing and p not in missing:
                missing.append(p)
    here, _ = cc.load_cards(ROOT)
    got = cc.load_cards(ROOT, cards_ref)
    cards = cc.merge_cards(here, got[0]) if got else here
    base = cc.last_release_tag_before_head(sha)
    commits = cc.release_commits(base, sha) if base else None
    code_ids = []
    if commits is None:
        notes.append("the release commits could not be read: run ids not checked (card_check above is strict)")
    else:
        sc = cc.release_scope(cards, base, sha, commits)
        code_ids = sorted((sc["code_ids"] or set()) - set(sc["dark_ok"]), key=lambda c: int(re.sub(r"\D", "", c) or 0))
        notes.append(f"{len(code_ids)} card(s) have code in this release (since {base}): {', '.join(code_ids) or 'none'}")
        if runs:
            fetch = fetch_run or gh_run
            touched = cc.files_by_card(commits, cards)
            bumps = version_bumps(commits)
            wanted = []
            for cid in code_ids:
                card = cards.get(cid)
                if isinstance(card, dict) and card.get("status") in PROOF_STATUSES:
                    for g in RUN_GATES:
                        wanted += run_ids(((card.get("gates") or {}).get(g) or {}).get("evidence"))
            if fetch_run is None:  # read every run once, a few at a time (about 1 s each from GitHub)
                from concurrent.futures import ThreadPoolExecutor
                with ThreadPoolExecutor(16) as ex:
                    list(ex.map(gh_run, sorted(set(wanted))))
            for cid in code_ids:
                card = cards.get(cid)
                if not isinstance(card, dict) or card.get("status") not in PROOF_STATUSES:
                    continue
                last = last_code_commit(cid, commits, cards, bumps)
                files = sorted(f for f in touched.get(cid, ()) if is_code(f))
                memo = {}

                def need(files=files, last=last):
                    if "v" not in memo:
                        memo["v"] = phone_parts_for(files, base, last or sha)
                    return memo["v"]
                old += card_run_problems(cid, card, last, sha, fetch, git_is_ancestor, need,
                                         git_same_code(code_paths(card, touched.get(cid, ()))))
    notes += [f"old proof on a card, does not stop the release: {p}" for p in old]
    return {"ok": not missing, "missing": missing, "code_ids": code_ids, "notes": notes, "sha": sha}


# ------------------------------------------------------------------------------------------------ the release's items
# R-1099 faster-release-check D16: every item picked for a release works. An item = a card whose code is in the release;
# its own tests and its open bugs block the release, in must_pass.json or not.

REVERTS = re.compile(r"This reverts commit ([0-9a-f]{7,40})")
SWEEP_PARTS = 12  # a card that edited the tests of more parts than this swept the test folder: see item_of
SHARED_PARTS = 5  # a flow that more parts than this start themselves is a tool of the whole round, not one card's test
PLUS_LOOP = re.compile(r"\bfor f in ([^;]*\bplus-monthly\b[^;]*);")  # ios.yml: the flows of the name ios-r899-plus
UPDATE_PROOF = "scripts/ci/update_proof.py"
HERE_ONLY = "none yet: hold/"  # a row's `fix`: the fault is on a parked branch, so it is in no version


def same_sha(a, b):
    """PURE. Two commit ids, short or long, name the same commit."""
    return bool(a and b) and (a.startswith(b) or b.startswith(a))


def live_commits(commits):
    """PURE. `commits` (newest first) without each commit that a later one takes back ("This reverts commit <sha>") and
    without those reverts. A revert that is itself taken back does nothing. A revert of older code stays: it is a change."""
    gone, out = [], []
    for sha, msg, files in commits or []:
        if any(same_sha(sha, g) for g in gone):
            continue
        back = [b for b in REVERTS.findall(msg or "") if any(same_sha(b, s) for s, _m, _f in commits)]
        if back:
            gone += back
        else:
            out.append((sha, msg, files))
    return out


def fixed_in(row, sha, is_ancestor=None, copied=None):
    """Is the fix of this fault row in the version `sha`: its commit, or a copy of it (a rebase by the land robot, a
    cherry-pick on an iPhone build branch) with the same patch."""
    fix = str(row.get("fix") or "")
    if not re.fullmatch(r"[0-9a-f]{7,40}", fix):
        return False
    return (is_ancestor or git_is_ancestor)(fix, sha) or (copied or patch_in)(fix, sha)


def _patch_ids(*args):
    diff = subprocess.run(["git", *args], cwd=ROOT, capture_output=True).stdout
    ids = subprocess.run(["git", "patch-id", "--stable"], cwd=ROOT, input=diff, capture_output=True).stdout
    return {line.split()[0] for line in ids.decode().splitlines()}


@functools.lru_cache(maxsize=None)
def patch_in(fix, sha):
    """A commit of `sha` has the same git patch-id as `fix`. Only commits since the fix that touch one of its files are
    read (a copy touches them all). An unknown commit = False."""
    files = git("show", "--format=", "--name-only", fix).splitlines()
    return bool(files) and bool(_patch_ids("show", fix) & _patch_ids(
        "log", "-p", "--full-diff", "--since=" + git("log", "-1", "--format=%aI", fix), sha, "--", files[-1]))


def bug_in(row, sha, fixed=None):
    """A real app bug that this version still has: not fixed, or fixed by a commit that is not in it."""
    if row.get("verdict") != "APP_BUG":
        return False
    return not str(row.get("fix") or "").startswith(HERE_ONLY) and not (fixed or fixed_in)(row, sha)


def row_names(row, card_id, findings=(), subject=""):
    """PURE. The bug belongs to the card (its fix, its headline or the subject of its fix commit) or to a tracker row that
    the card lists. A number only in the story does not count: TF-138 stopped R-1088 for the words "F438 chat". Such a
    bug is still on his list, and still blocks when it is serious."""
    text = " ".join([str(row.get("fix") or ""), str(row.get("signature") or ""), subject or ""])
    ids = {card_id} | {f for x in findings or () for f in re.findall(r"\bF\d+\b", str(x))}
    return any(re.search(rf"\b{re.escape(i)}\b", text) for i in ids)


def named_in(name, text):
    """PURE. [(line number, line)] where a script names this flow file, also as "uat-x-$f.yaml"; comments left out."""
    stem = name[:-5]
    out = []
    for i, ln in enumerate(text.splitlines()):
        if ln.lstrip().startswith("#"):
            continue
        for tok in re.findall(r"[A-Za-z0-9_${}%*.-]+\.yaml", ln):
            if "$" not in tok:
                hit = tok == name
            else:
                bits = re.split(r"\$\{[^}]*\}|\$\w+", tok[:-5])
                hit = len(max(bits, key=len)) >= 6 and re.fullmatch(".+".join(map(re.escape, bits)), stem)
            if hit:
                out.append((i, ln))
                break
    return out


def parts_in_text(name, text, known):
    """PURE. The parts whose block names the flow, for the flows part_map cannot see (`if ! qa_runs br; then ... else`,
    part_uf in uat-wp4b.sh, a name made in a loop): the nearest `part_X() {` or `qa_runs X` above each line."""
    lines, out = text.splitlines(), set()
    for i, _ln in named_in(name, text):
        for up in range(i, -1, -1):
            m = re.match(r"part_(\w+)\(\)", lines[up]) or re.match(r"(?:if\s+)?(?:!\s+)?qa_runs (\w+)", lines[up])
            if m:
                out |= {m.group(1)} & known
                break
    return out


def conditions_in(text):
    """PURE. {flow file: the conditions that start it} of run-conditions.sh: `step C2e 1 member "..." -- member xc-2e-x`."""
    out = {}
    for m in re.finditer(r"^[ \t]*step (C\w+) .*? -- member (xc-[\w-]+)", text or "", re.M):
        out.setdefault(m.group(2) + ".yaml", set()).add(m.group(1))
    return out


# The flow of a page that the owner switched off (R-372; whole-run-allowlist.json has the reason). No run can start it, so
# R-1112, which changed words in it, stopped the release of 26 Dec 2026. Out again when the page comes back.
PAGE_IS_OFF = frozenset({"uat-rel-f59-ready.yaml"})


class Flows:
    """Which test runs a flow file: read once from the runner scripts, ios.yml and flows_to_check's own maps."""

    def __init__(self):
        import flows_to_check as ftc
        import qa_shards
        self.f = ftc
        self.direct, self.all = ftc.part_map(False), ftc.part_map()
        self.journeys = set().union(*(j["flows"] for j in ftc.journey_map().values()))
        self.runner = "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in ftc.RUNNERS if p.is_file())
        self.known = {p for names in qa_shards.script_lists() for p in names} - {"uat"}
        ios = os.path.join(ROOT, ".github", "workflows", "ios.yml")
        with open(ios, encoding="utf-8") as fh:
            self.plus = {f"{n}.yaml" for m in PLUS_LOOP.findall(fh.read()) for n in m.split()}
        self.called = {}
        for flow in (p.name for p in ftc.QA.glob("*.yaml")):
            for sub in ftc.sub_flows(flow):
                self.called.setdefault(sub, set()).add(flow)
        for p in ftc.MAESTRO_IOS.glob("*.yaml"):  # an iPhone flow and the step files beside it (sub_flows reads qa/ only)
            for sub in re.findall(r"(?:file|runFlow):\s*['\"]?(?:\./)?([\w.-]+\.yaml)", p.read_text(encoding="utf-8")):
                self.called.setdefault(sub, set()).add(p.name)
        # The release run's own update proof starts these two flows itself (release-apk.yml, job update-proof).
        with open(os.path.join(ROOT, UPDATE_PROOF), encoding="utf-8") as fh:
            for sub in re.findall(r"[\"']([\w-]+\.yaml)[\"']", fh.read()):
                self.called.setdefault(sub, set()).add(os.path.basename(UPDATE_PROOF))
        self.memo = {}
        self.others = ""
        with open(os.path.join(ROOT, "apps", "mobile", "qa", "run-conditions.sh"), encoding="utf-8") as fh:
            self.conditions = conditions_in(fh.read())
        for folder, ends in ((".github/workflows", (".yml",)), ("apps/mobile/qa", (".sh",)), ("scripts", (".sh",))):
            for d, _dirs, names in os.walk(os.path.join(ROOT, folder)):
                for n in names:
                    if n.endswith(ends):
                        with open(os.path.join(d, n), encoding="utf-8", errors="replace") as fh:
                            self.others += fh.read() + "\n"

    def callers(self, name):
        return self.called.get(name, set())

    def of(self, path):
        if path not in self.memo:
            self.memo[path] = self._of(path)
        return self.memo[path]

    def _of(self, path):
        """(parts, iPhone names, journeys?, does anything run it?) of ONE flow file. A step file that several parts or
        names share gives none of them (D16: a part a card only touches through a shared file is not its item)."""
        name = path.rsplit("/", 1)[-1]
        callers = self.callers(name)
        parts = self.direct.get(name, set()) - {"uat"}
        if not parts:
            parts = self.all.get(name, set()) - {"uat"}
            if callers and len(parts) > 1:
                return set(), set(), False, True
        parts = parts or parts_in_text(name, self.runner, self.known)
        if len(parts) > SHARED_PARTS:
            return set(), set(), False, True
        ios_name = lambda n: self.f.ios_trial_name(n) or ("ios-r899-plus" if n in self.plus else None)  # noqa: E731
        own = ios_name(name)
        ios = {own} if own else {n for n in map(ios_name, callers) if n}
        shared = not own and len(ios) > 1
        ios = set() if shared else ios
        journeys = name in self.journeys
        word = re.compile(rf"(?<![\w.-]){re.escape(name[:-5])}(?![\w-])")
        run = bool(parts or ios or shared or journeys or callers or name in PAGE_IS_OFF or named_in(name, self.others)
                   or any(word.search(ln) for ln in self.others.splitlines() if not ln.lstrip().startswith("#")))
        return parts, ios, journeys, run


def is_flow(path):
    """PURE. A phone-test flow: not the list of screens, not the try-out robot's samples."""
    return (path.startswith(("apps/mobile/qa/", ".maestro/ios/")) and path.endswith(".yaml")
            and "/tryout-samples/" not in path and not path.endswith("/scrollable-screens.yaml"))


def item_of(cid, card, files, rows, flows, exists=None, new=None):
    """One release item from its card (None = unreadable), the files its own commits changed and the fault rows this
    version still has. exists(path): the file is in the release; new(path): it was not in the last release.
    A sweep (one commit of 0.86.0 edited 157 test files, so 3 cards got 79 parts each) keeps only the card's own tests:
    a new file, or a file with the card's number in its name. The other edited tests are neighbours (D6).
    A new test of the phone conditions run gives the item that condition, and phone_gate.py wants it green on the
    release code (Aakash, 29 Dec 2026, 09:29)."""
    exists = exists or (lambda p: os.path.isfile(os.path.join(ROOT, p)))
    item = {"id": cid, "title": "", "parts": set(), "journeys": False, "ios": set(), "conditions": set(),
            "bugs": [], "problem": None}
    why, edited = [], []
    if not isinstance(card, dict):
        why.append(f"the card of {cid} could not be read, so its tests and bugs are not known")
        card = {}
    item["title"] = str(card.get("title") or cid)
    for path in sorted(files):
        if path.startswith("apps/dashboard/e2e-live/") and path.endswith(".live.mjs"):
            item["journeys"] = True
        if not is_flow(path) or not exists(path):
            continue
        parts, ios, journeys, run = flows.of(path)
        own = bool(new and new(path)) or bool(re.search(rf"(?<![a-z0-9])[ru]{cid[2:]}(?!\d)", path.rsplit("/", 1)[-1]))
        edited.append((own, parts, ios))
        item["journeys"] = item["journeys"] or journeys
        name = path.rsplit("/", 1)[-1]
        if not run:
            why.append(f"no test run includes its test {name}")
        elif not (parts or ios or journeys or flows.callers(name) or flows.direct.get(name)) and new and new(path):
            item["conditions"] |= flows.conditions.get(name, set())
            if name not in flows.conditions:
                why.append(f"its new test {name} is in no part that the release check reads")
    every = set().union(*(p for _, p, _i in edited)) if edited else set()
    mine = [e for e in edited if e[0]] if len(every) > SWEEP_PARTS else edited
    for _own, parts, ios in mine:
        item["parts"] |= parts
        item["ios"] |= ios
    if len(mine) < len(edited):
        item["title"] += f" (it also edited the tests of {len(every - item['parts'])} other parts: read as neighbours)"
    item["bugs"] = [r.get("id") for r in rows if row_names(r, cid, card.get("findings"), r.get("_subject"))]
    if item["bugs"]:
        why.append(f"it has an open app bug ({', '.join(map(str, item['bugs']))}) in docs/qa/test-faults.jsonl")
    item["problem"] = "; ".join(why) or None
    return item


def blocked_item(cid, title, problem):
    return {"id": cid, "title": title, "parts": set(), "journeys": False, "ios": set(), "conditions": set(), "bugs": [],
            "problem": problem}


def release_items(sha, base=None, cards_ref="origin/main", rows=None):
    """R-1099 D16. The items of the release `sha` (cards with code since the last release tag, minus reverted cards and
    cards switched off by a proven switch): [{"id", "title", "parts": set, "journeys": bool, "ios": set,
    "bugs": [fault row ids], "problem": str or None}]. A `problem` blocks the release with that text. Cards and fault
    rows come from `cards_ref` (fetch it first); the flow maps come from the checked-out folder."""
    cwd = os.getcwd()
    os.chdir(ROOT)
    try:
        return _release_items(sha, base, cards_ref, rows)
    finally:
        os.chdir(cwd)


def _release_items(sha, base, cards_ref, rows):
    import test_faults as tf
    base = base or cc.last_release_tag_before_head(sha)
    commits = cc.release_commits(base, sha) if base else None
    if commits is None:
        return [blocked_item("release", "This release", "the commits of this release could not be read, so its items "
                             "are not known")]
    out = []
    rows = tf.log_rows(cards_ref) if rows is None else rows
    if not rows:
        out.append(blocked_item("fault log", "The list of known faults", "the fault log could not be read, so open "
                                "bugs could be missed"))
    got = cc.load_cards(ROOT, cards_ref)
    cards, bad = got if got else cc.load_cards(ROOT)
    broken = {m.group(1) for m in (re.match(r"(R-\d+)\.json: not valid JSON", str(p)) for p in bad or []) if m}
    live = live_commits(commits)
    scope = cc.release_scope(cards, base, sha, live)
    touched, was = cc.files_by_card(live, cards), cc.files_by_card(commits, cards)
    ids = (scope["code_ids"] or set()) - set(scope["dark_ok"])
    ids = {c for c in ids if c in touched or c not in was}  # every commit of it taken back = no item
    # An id with no card file counts only when no carded id stands beside it (card_check's own rule for a commit).
    carded = {c for c in ids if c in cards or c in broken}
    claims, disowned, opn = cc.claimed_commits(cards), cc.disowned_commits(cards), cc.open_claims(cards)
    for csha, msg, files in live:
        named = cc.commit_ids(csha, (msg or "").strip().split("\n")[0], claims, disowned, opn) & ids
        if any(is_code(f) for f in files) and not named & (carded | set(cards)):
            carded |= {c for c in named if int(c[2:]) >= cc.START}
    bugs = [dict(r, _subject=git("log", "-1", "--format=%s", str(r.get("fix")))
                 if re.fullmatch(r"[0-9a-f]{7,40}", str(r.get("fix") or "")) else "") for r in rows if bug_in(r, sha)]
    flows = Flows()
    new = lambda p: not git("ls-tree", base, "--", p)  # noqa: E731
    for cid in sorted(carded, key=lambda c: int(c[2:])):
        out.append(item_of(cid, cards.get(cid), touched.get(cid, ()), bugs, flows, new=new))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="R-1050 D1: are the release's cards finished?")
    ap.add_argument("--head", default="origin/main", help="the release commit (default origin/main)")
    ap.add_argument("--cards-ref", default="origin/main")
    ap.add_argument("--no-iphone", action="store_true", help="judge the Android release only")
    ap.add_argument("--no-runs", action="store_true", help="skip reading the run ids from GitHub")
    ap.add_argument("--no-fetch", action="store_true")
    a = ap.parse_args(argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python prints as before
        pass
    if not a.no_fetch:
        subprocess.run(["git", "fetch", "-q", "--tags", "origin", "main"], cwd=ROOT, capture_output=True)
    r = readiness(a.head, a.cards_ref, iphone=not a.no_iphone, runs=not a.no_runs)
    for n in r["notes"]:
        print(f"Note: {n}")
    if r["ok"]:
        print("Cards ready: every card in this release has the proof its lane owes.")
        return 0
    print(f"Cards NOT ready: {len(r['missing'])} thing(s) missing:")
    for m in r["missing"]:
        print(f"- {m}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
