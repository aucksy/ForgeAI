#!/usr/bin/env python3
"""Flows to check (12 Nov 2026, owner rule "update every test the change touches").

0.77.0 lost rounds to test scripts that were out of date with a change. The rule said "grep every test
script for the screen's testIDs, words and route" — by hand, and by WORDS only. Two of the misses changed
no word at all: the update screen pinned "Update now" / "Later" to the bottom (same words, new place), and
the flows that show that screen were not rerun (r336, f199). This script does the grep for every commit,
by words AND by screen:

  1. changed words: strings, JSX text and testIDs added or removed in the diff of each app file;
  2. screen words: every string and testID in a changed app file (a layout change moves them all);
  3. routes: an app file under src/app/ is a page; flows that open its deep link use it;
  4. changed phone-test files: the flow itself, and every flow that runs a changed sub-flow.

It prints the flows and Playwright specs that use any of them, the phone-test PARTS those flows belong to
(read from run-device-qa.sh / uat-wp4b.sh, so a new part is known the day it is added), and the `only`
list to run them first (qa-device.yml `only=affected` does this by itself).

Usage:
  flows_to_check.py [--base SHA] [--head SHA]        report on base..head (default HEAD~1..HEAD)
       --base green:<profile>                         base = newest ancestor with a green whole phone run
                                                      of that profile (default|owner; needs GITHUB_TOKEN)
       --summary FILE                                 also write the report as Markdown (job summary)
       --parts                                        print only the `only` list (one line; empty = none)
       --ios                                          print only the iPhone trial list (ios.yml `only`, R-874)
       --json                                         print the plan for the landing robot: {"parts", "broad", "ios", "journeys", "flows", "specs"} (R-1067; flows, specs: 12a)
       --files a b c                                  use these changed files instead of git (tests)
       --gate                                         R-895: FAIL when a flow, spec or unit test checks words or
                                                      lines this push changed and was not updated; a journey that
                                                      checks what changed FAILS too (update it or name it as
                                                      checked), except where the landing robot runs it before the
                                                      push lands: then it is only listed (R-1068, robot_runs_journeys);
                                                      and a push that moves where the app lands off a tab FAILS while a
                                                      flow still waits for that tab's words right after sign-in
                                                      without tapping the tab (R-1099, landing_flows.py)
"""
from __future__ import annotations

import functools
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import flow_scroll_lint as L  # noqa: E402  (the same word reader as the scroll lint)

ROOT = L.ROOT
QA = L.QA
RUNNERS = [QA / "run-device-qa.sh", QA / "uat-wp4b.sh"]
SPECS = [ROOT / "apps" / "dashboard" / "e2e", ROOT / "apps" / "dashboard" / "e2e-live"]
SPEC_EXTS = ("*.ts", "*.mjs")
JOURNEYS = QA / "run-journeys.sh"
LIVE = ROOT / "apps" / "dashboard" / "e2e-live"
MAESTRO_IOS = ROOT / ".maestro" / "ios"
APP_DIRS = ("apps/mobile/src/",)
PANEL_DIRS = ("apps/dashboard/src/",)
# A changed file whose words reach more than this share of all flows is "broad" (a shared word list, the
# tab bar): it is named, but its flows are not listed one by one; run the whole round for it.
BROAD = 0.35
# Parts of the A..R chain that run alone (only=<part>) from a fresh install; every other chain part leans on
# the parts before it (forgeai-qa-lessons trap 27: A..H alone, I..R only after them).
CHAIN = "a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n p9 r".split()
ALONE = set("a c e f g p1 p2".split())  # not d: D checks the Treadmill Run part C logs (TF-027)


def git(*args) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


# ------------------------------------------------------------------ which part runs which flow

def part_map(subs: bool = True, outside: set | None = None, stems=()) -> dict[str, set[str]]:
    """flow file -> the parts that run it (directly or through a sub-flow; subs False = directly only).
    R-1293: outside (a set) gets the flows the runners use outside every part; stems = flow names without .yaml that
    also count when a line names them."""
    text = "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in RUNNERS if p.is_file())
    lines = text.splitlines()
    funcs: dict[str, list[str]] = {}
    top: list[tuple[str | None, str]] = []  # (part or None, line) outside functions
    cur_fn, cur_part = None, None
    for ln in lines:
        m = re.match(r"^(\w+)\(\)\s*\{(.*)$", ln)
        if m and cur_fn is None:
            cur_fn = m.group(1)
            funcs[cur_fn] = [m.group(2)]
            if m.group(2).rstrip().endswith("}"):
                cur_fn = None
            continue
        if cur_fn is not None:
            if re.match(r"^\}", ln):
                cur_fn = None
            else:
                funcs[cur_fn].append(ln)
            continue
        m = re.match(r"^if qa_runs (\w+)", ln)
        if m:
            cur_part = m.group(1)
            top.append((cur_part, ln))
            continue
        if re.match(r"^fi\b", ln):
            cur_part = None
            continue
        m = re.match(r"^\s*(?:if\s+)?qa_runs (\w+)", ln)
        top.append((m.group(1) if m and cur_part is None else cur_part, ln))
    yaml_ref = re.compile(r"([A-Za-z0-9_.-]+\.yaml)")

    def flows_of(body: list[str], seen: set[str]) -> set[str]:
        out = set()
        for ln in body:
            if ln.lstrip().startswith("#"):
                continue
            out |= set(yaml_ref.findall(ln))
            if stems:
                out |= {w + ".yaml" for w in re.findall(r"[A-Za-z0-9_.-]+", ln) if w in stems}
            for name in re.findall(r"\b(\w+)\b", ln):
                if name in funcs and name not in seen:
                    seen.add(name)
                    out |= flows_of(funcs[name], seen)
        return out

    if outside is not None:
        outside |= flows_of([ln for part, ln in top if not part], set())
    by_flow: dict[str, set[str]] = {}
    for part, ln in top:
        if not part:
            continue
        for f in flows_of([ln], set()):
            by_flow.setdefault(f, set()).add(part)
    # A part's whole if-block (top-level lines between `if qa_runs X` and `fi`).
    block: dict[str, list[str]] = {}
    for part, ln in top:
        if part:
            block.setdefault(part, []).append(ln)
    for part, body in block.items():
        for f in flows_of(body, set()):
            by_flow.setdefault(f, set()).add(part)
    # Sub-flows: a flow covers every sub-flow it runs.
    for f in list(by_flow) if subs else ():
        for sub in sub_flows(f):
            by_flow.setdefault(sub, set()).update(by_flow[f])
    return {f: p for f, p in by_flow.items() if (QA / f).is_file()}


_subs: dict[str, set[str]] = {}


def sub_flows(flow: str, depth: int = 0) -> set[str]:
    if flow in _subs:
        return _subs[flow]
    p = QA / flow
    out: set[str] = set()
    if p.is_file() and depth < 6:
        for m in re.finditer(r"(?:file:|runFlow:)\s*['\"]?([A-Za-z0-9_.-]+\.yaml)", p.read_text(encoding="utf-8")):
            out.add(m.group(1))
            out |= sub_flows(m.group(1), depth + 1)
    _subs[flow] = out
    return out


FLOW_NAME = re.compile(r"[A-Za-z0-9_.-]+\.ya?ml")


def named_flows(text: str) -> set[str]:
    """PURE. Every flow file a text names, comment lines left out."""
    return {n for ln in text.splitlines() if not ln.lstrip().startswith("#") for n in FLOW_NAME.findall(ln)}


def flow_files(flow: str) -> set[str]:
    """R-1293: a flow and every flow file it names, followed to the end (wider than sub_flows: paths, .yml, env)."""
    seen: set[str] = set()
    todo = [flow]
    while todo:
        f = todo.pop()
        if f in seen:
            continue
        seen.add(f)
        p = QA / f
        if p.is_file():
            todo += named_flows(p.read_text(encoding="utf-8", errors="replace")) - seen
    return seen


def part_flows() -> dict:
    """R-1293 (only_red.touched): the flow files of every phone part, iPhone trial and the journeys at ROOT, and the
    flows used outside the parts. A part whose flows the runner names in a way this reader cannot see has none."""
    import qa_shards
    outside: set[str] = set()
    stems = {p.stem for p in QA.glob("*.yaml")}
    android: dict[str, set[str]] = {p: set() for p in qa_shards.whole_round_parts()}
    for f, parts in part_map(subs=False, outside=outside, stems=stems).items():
        for p in parts:
            android.setdefault(p, set()).update(flow_files(f))
    ios = {n: {x for f in files for x in flow_files(f)} for n, files in IOS_TRIAL.items()}
    wf = ROOT / ".github" / "workflows" / "ios.yml"
    tops = {f for files in IOS_TRIAL.values() for f in files}
    used = named_flows(wf.read_text(encoding="utf-8", errors="replace")) if wf.is_file() else set()
    journeys = {p.name for p in QA.glob("xj-*.yaml")}
    journeys |= named_flows(JOURNEYS.read_text(encoding="utf-8", errors="replace")) if JOURNEYS.is_file() else set()

    def reach(names):
        return sorted({x for f in names if (QA / f).is_file() for x in flow_files(f)})

    return {"android": {p: sorted(fs) for p, fs in sorted(android.items())}, "outside_android": reach(outside),
            "ios": {n: sorted(fs) for n, fs in ios.items()}, "outside_ios": reach(used - tops),
            "journeys": reach(journeys)}


def callers_of(sub: str) -> set[str]:
    return {p.name for p in QA.glob("*.yaml") if sub in sub_flows(p.name)}


def flows_reached(files: list[str]) -> dict[str, str]:
    """flow -> why, for the changed phone-test flows: each itself and every flow that runs it as a sub-flow.
    Needs no pyyaml (the release gate, scripts/ci/phone_gate.py, calls it)."""
    out: dict[str, str] = {}
    for path in files:
        if not (path.startswith("apps/mobile/qa/") and path.endswith(".yaml")):
            continue
        name = path.rsplit("/", 1)[-1]
        if name == L.SCREENS.name:
            continue
        if (QA / name).is_file():
            out.setdefault(name, "changed itself")
        for c in sorted(callers_of(name)):
            out.setdefault(c, f"runs the changed sub-flow {name}")
    return out


# ------------------------------------------------------------------ what changed

def changed_files(base: str, head: str) -> list[str]:
    return [l for l in git("diff", "--name-only", f"{base}..{head}").splitlines() if l.strip()]


def diff_words(base: str, head: str, path: str) -> tuple[set[str], set[str]]:
    """(changed words, changed testIDs) of one file: in removed lines and not added back, or the reverse."""
    minus, plus = file_diff_sides(base, head, path)
    return (L.words_in(minus) ^ L.words_in(plus)), (L.ids_in(minus) ^ L.ids_in(plus))


def text_diff_sides(before: str, after: str) -> tuple[str, str]:
    """R-930: (removed lines, added lines) of one file, each read from the WHOLE file with its comments blanked
    (flow_scroll_lint.strip_comments keeps every newline, so line numbers hold). A diff's lines joined on their own
    lose where a comment opened: a /* above a hunk left its middle lines read as code, and comment words counted
    as screen words (TF-009). PURE."""
    import difflib
    a = L.strip_comments(before).split("\n")
    b = L.strip_comments(after).split("\n")
    # R-1007 (CI 48938952537): two separate changed blocks joined line to line read the code between them as screen
    # text: "...</span>" from one block and "  return (" + "<section>" from the next became the word "return (".
    # Each block is closed by a "{}" line, which JSX text can never span.
    minus, plus = [], []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, before.split("\n"), after.split("\n"),
                                                      autojunk=False).get_opcodes():
        if op != "equal":
            if i2 > i1:
                minus += a[i1:i2] + ["{}"]
            if j2 > j1:
                plus += b[j1:j2] + ["{}"]
    return "\n".join(minus), "\n".join(plus)


def file_diff_sides(base: str, head: str, path: str) -> tuple[str, str]:
    """text_diff_sides of one file between two commits ('' for a side where the file does not exist)."""
    return text_diff_sides(git("show", f"{base}:{path}"), git("show", f"{head}:{path}"))


# R-1099 task 1.5, decision (10) A (testing chat, 19 Dec 2026): the What's new list shows the entries up to the app's
# version (apps/mobile/src/lib/whatsNew.ts `!isNewer(e.version, current)`), so a change to the "version" line of
# apps/mobile/app.json is a change to the What's new code: every flow that reaches What's new is affected (TF-084:
# 6e8e9a617 moved 0.82.0 to 0.83.0, 0.80.0's link left the list and u198's blind Back went red; TF-071 same fault).
APP_JSON = "apps/mobile/app.json"
# A flow reaches What's new when it names the screen or its row ("What's new", "Hide what's new"; not the iPhone's own
# "What's new in Photos") or opens it by link (the qa-update links, the settings/news page).
WHATS_NEW_WORDS = re.compile(r"(?i)what.?s new(?! in photos)")
WHATS_NEW_LINKS = re.compile(r"mettleup://(?:qa-update\b|settings/news\b)")


def version_changed(base: str, head: str) -> bool:
    """True when apps/mobile/app.json's expo.version differs between base and head (False with no base)."""
    if not base:
        return False

    def ver(rev):
        try:
            return (json.loads(git("show", f"{rev}:{APP_JSON}") or "{}").get("expo") or {}).get("version")
        except ValueError:
            return None
    return ver(base) != ver(head)


def reaches_whats_new(path: Path, strings: list[str]) -> bool:
    """strings = flow_strings_with_steps of the flow (its sub-flows included); links are read from the flow's and its
    sub-flows' raw text with comment lines left out."""
    if any(WHATS_NEW_WORDS.search(t) for t in strings):
        return True
    files = [path] + [QA / n for n in sorted(sub_flows(path.name))] if path.parent == QA else [path]
    for f in files:
        if f.is_file():
            text = "\n".join(l for l in f.read_text(encoding="utf-8", errors="replace").splitlines()
                             if not l.lstrip().startswith("#"))
            if WHATS_NEW_LINKS.search(text):
                return True
    return False


def route_of(path: str) -> str | None:
    if not path.startswith("apps/mobile/src/app/") or not path.endswith(".tsx"):
        return None
    r = path[len("apps/mobile/src/app/"):-4]
    r = re.sub(r"\([^)]*\)/", "", r)
    r = re.sub(r"/?index$", "", r)
    if "[" in r or r.startswith("_") or not r:
        return None
    return r


# ------------------------------------------------------------------ which flows use them

NEGATIVE_KEYS = ("notVisible", "assertNotVisible")


_DOCS: dict[str, list] = {}


def load_docs(path: Path) -> list:
    """The YAML documents of a flow, parsed ONCE per run (R-1099, 19 Dec 2026: the gate parsed 526 flows 7,717 times,
    about 45-100 s on the laptop, so the push check skipped it as "over 60 s"). C parser when pyyaml has it. Callers
    only read the result. Raises like yaml does on a bad file (cached as the error, re-raised each time)."""
    key = str(path)
    if key not in _DOCS:
        import yaml
        loader = getattr(yaml, "CSafeLoader", yaml.SafeLoader)
        try:
            _DOCS[key] = list(yaml.load_all(path.read_text(encoding="utf-8"), Loader=loader))
        except Exception as e:  # noqa: BLE001
            _DOCS[key] = e
    got = _DOCS[key]
    if isinstance(got, Exception):
        raise got
    return got


_strings: dict = {}


def flow_strings(path: Path, positive: bool = False) -> list[str]:
    """Every selector text, FIND value and copyTextFrom target in a flow (and the raw text for ids/links).
    positive=True (R-895 words gate): only what the flow expects to SEE, never a 'must not show' check.
    Kept per file version: a shared step is read once, not once per caller (R-1099 12a: 7717 reads for 526 flows
    took test_flows_gate.py past the 120 s pre-push limit)."""
    try:
        st = path.stat()
        key = (str(path), st.st_mtime_ns, st.st_size, positive)
    except OSError:
        key = None
    if key is not None and key in _strings:
        return list(_strings[key])
    out = _flow_strings(path, positive)
    if key is not None:
        _strings[key] = list(out)
    return out


def _flow_strings(path: Path, positive: bool = False) -> list[str]:
    import yaml
    out = []
    try:
        docs = load_docs(path)
    except Exception:  # quiet: an unparsable flow is the CI parse step's job; its raw text is still searched
        return out

    def walk(x, neg=False):
        if isinstance(x, dict):
            for k, v in x.items():
                n = neg or k in NEGATIVE_KEYS
                if k in ("text", "visible", "notVisible", "element", "FIND", "assertVisible", "assertNotVisible",
                         "tapOn", "copyTextFrom", "longPressOn", "doubleTapOn") and isinstance(v, str):
                    if not (positive and n):
                        out.append(v)
                walk(v, n)
        elif isinstance(x, list):
            for v in x:
                walk(v, neg)

    for d in docs:
        walk(d)
    return out


# R-874: the iPhone flows ios.yml can run alone (`only=` names) and the files each name runs.
IOS_TRIAL = {
    "ios-first-screens": ["ios-first-screens.yaml"],
    "ios-full-workout": ["ios-full-workout.yaml"],
    "ios-save-to-gallery": ["ios-save-to-gallery.yaml"],
    "ios-rest-alert": ["ios-rest-alert.yaml", "ios-rest-alert-open.yaml", "ios-rest-alert-closed.yaml",
                       "ios-rest-alert-denied.yaml"],
    "ios-store-shots": ["ios-store-a1.yaml", "ios-store-a2.yaml", "ios-store-b.yaml", "ios-store-c.yaml",
                        "ios-store-c2.yaml", "ios-store-d1.yaml", "ios-store-d2.yaml", "ios-store-d3.yaml"],
    "ios-gate-qr": ["ios-gate-qr.yaml", "ios-r1060-door-light.yaml"],
    "ios-share-r858": ["ios-share-r858-a.yaml", "ios-share-r858-b.yaml", "ios-share-r858-life.yaml",
                       "ios-share-r858-life-lock.yaml", "ios-share-r858-life-swipe.yaml"],
    "ios-r783-cards": ["ios-r783-cards.yaml"],
    "ios-r862-help": ["ios-r862-help.yaml", "ios-r862-life.yaml", "ios-r862-life-turn.yaml"],
    "ios-r878-camera": ["ios-r878-camera.yaml", "ios-r878-camera-b.yaml"],
    "ios-r899-plus": ["plus-monthly.yaml", "plus-yearly.yaml", "plus-lifetime.yaml", "plus-restore.yaml",
                      "plus-life.yaml", "f438a-pick.yaml"],
    "ios-r917": ["ios-r917-join.yaml"],
    "ios-r942": ["ios-r942-backup.yaml"],
    "ios-r951": ["ios-r951-active.yaml"],
    "ios-r791": ["ios-r791-ranges.yaml"],
    "ios-r985": ["ios-r985-whole-words.yaml"],
    "ios-r950": ["ios-r950-not-on-list.yaml"],
    "ios-r1014": ["ios-r1014-declined.yaml"],
    "ios-r1023": ["ios-r1023-join.yaml"],
    "ios-r1131": ["ios-join-start-signin.yaml"],
    "ios-r1132": ["ios-saved-workout.yaml"],
    "ios-r1131-gym": ["ios-gym-tab-join.yaml"],
    "ios-r1131c": ["ios-join-answer.yaml"],
    "ios-f580": ["ios-verify-tap-answers.yaml"],
    "ios-r1136-gym-change": ["ios-r1136-gym-change.yaml"],
    "ios-f420-save-routine": ["ios-f420-save-routine.yaml"],
    "ios-r998": ["ios-r998-returning.yaml"],
    "ios-update": ["ios-update-a-save.yaml", "ios-update-b-read.yaml"],
    "ios-r866": ["ios-r866-new-person.yaml", "ios-r866-verify.yaml"],
}
# A trial name that leans on another one (the R-783 cards read the member the gate QR flow made).
IOS_NEEDS = {"ios-r783-cards": "ios-gate-qr"}


def ios_trial_name(flow: str) -> str | None:
    for name, files in IOS_TRIAL.items():
        if flow in files:
            return name
    return None


NEEDS_LINE = re.compile(r"^# needs: (\S+\.yaml)$")


def ios_needs_lines(text: str) -> list[str]:
    """R-1099 12a A1.4: the `# needs: <file>.yaml` header lines of a flow (column 0, exact form)."""
    return [m.group(1) for m in (NEEDS_LINE.match(ln) for ln in text.splitlines()) if m]


def ios_lean_on(flow: str, text: str | None = None, with_names=()) -> list[str]:
    """R-1099 12a A1.4 (task 1.10 d): the flow files an iPhone flow leans on in a try-out round: IOS_NEEDS, the R-1060
    rule (ios-r862-help after ios-gate-qr needs ios-share-r858; `with_names` = the other trial names of the round) and
    every `# needs:` header line. A flow with none runs alone. `text` None = read the flow file."""
    name = flow.replace("\\", "/").rsplit("/", 1)[-1]
    trial = ios_trial_name(name)
    out: list[str] = []
    if trial in IOS_NEEDS:
        out += IOS_TRIAL[IOS_NEEDS[trial]]
    names = {trial, *with_names, IOS_NEEDS.get(trial)}
    if trial == "ios-r862-help" and "ios-gate-qr" in names:
        out += IOS_TRIAL["ios-share-r858"]
    if text is None:
        p = Path(flow)
        text = p.read_text(encoding="utf-8") if p.is_file() else ""
    out += ios_needs_lines(text)
    return sorted(set(out))


def ios_list(hits) -> list[str]:
    """The ios.yml `only=` names that run every hit flow (directly or through a sub-flow)."""
    want = set()
    for f in hits:
        for g in [f, *sorted(callers_of(f))]:
            n = ios_trial_name(g)
            if n:
                want.add(n)
    for n in list(want):
        if n in IOS_NEEDS:
            want.add(IOS_NEEDS[n])
    # R-1060 (ios.yml refuses it otherwise): ios-r862-help after ios-gate-qr needs ios-share-r858's clean install.
    if "ios-r862-help" in want and "ios-gate-qr" in want:
        want.add("ios-share-r858")
    order = list(IOS_TRIAL)
    return sorted(want, key=order.index)


def expand_env(target: str, env: dict) -> str:
    return re.sub(r"\$\{(\w+)\}", lambda m: str(env[m.group(1)]) if m.group(1) in env else m.group(0), target)


_calls: dict[str, list] = {}


def runflow_calls(path: Path) -> list[tuple[str, dict]]:
    """(sub-flow file, env) of every runFlow in a flow."""
    key = str(path)
    if key in _calls:
        return _calls[key]
    import yaml
    out = []
    try:
        docs = load_docs(path)
    except Exception:  # quiet: an unparsable flow is the CI parse step's job
        docs = []

    def walk(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k == "runFlow":
                    if isinstance(v, str) and v.endswith(".yaml"):
                        out.append((v, {}))
                    elif isinstance(v, dict) and isinstance(v.get("file"), str):
                        out.append((v["file"], {a: str(b) for a, b in (v.get("env") or {}).items()}))
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)

    for d in docs:
        walk(d)
    _calls[key] = out
    return out


def flow_strings_with_steps(path: Path, env: dict | None = None, depth: int = 0, positive: bool = False) -> list[str]:
    """flow_strings of a flow and of every sub-flow it runs, with each caller's env values filled in, so a
    word written in a shared step ("Mark ${EX} ${ROW} complete") is read as the caller's real word."""
    env = env or {}
    out = [expand_env(s, env) for s in flow_strings(path, positive)]
    if depth < 5:
        for sub, call_env in runflow_calls(path):
            sp = QA / sub if (QA / sub).is_file() else (path.parent / sub).resolve()
            if sp.is_file() and sp != path:
                merged = {**env, **{k: expand_env(v, env) for k, v in call_env.items()}}
                out += flow_strings_with_steps(sp, merged, depth + 1, positive)
    return out


@functools.lru_cache(maxsize=None)
def _target_parts(target: str):
    """PURE. How `matches` reads one flow target, worked out once per target (a 429-file push asked for the same
    targets again for every changed file and passed the pre-push check's 600 s, 22 Dec 2026):
    ("words", the lower-case line, anchored), ("regex", the compiled pattern) or None (it stands for no words)."""
    if "${" in target:
        return None
    c = L.core(target)
    if c is not None:
        cl = c.lower().strip()
        return None if len(cl) < 3 else ("words", cl, L.anchored(target))
    if L.too_loose(target):
        return None
    try:
        return ("regex", re.compile(target.replace("(?i)", ""), re.I if "(?i)" in target else 0))
    except re.error:
        return None


def matches(target: str, words: set[str], lower: dict[str, str], loose: bool = False) -> str | None:
    """The app word a flow target stands for, or None (same rules as the scroll lint)."""
    parts = _target_parts(target)
    if parts is None:
        return None
    if parts[0] == "words":
        _, cl, anchored = parts
        if cl in lower:
            return lower[cl]
        # R-930 (TF-017): '^Your profile$' is that whole line, never a piece of "Your profile photo now comes back".
        if loose and len(cl) >= 12 and not anchored:
            for w in lower:
                if cl in w:
                    return lower[w]
        return None
    rx = parts[1]
    for w in words:
        if rx.fullmatch(w):
            return w
    return None


def report(base: str, head: str, files: list[str] | None = None) -> dict:
    files = files if files is not None else changed_files(base, head)
    flows = sorted(p for p in QA.glob("*.yaml") if p.name != L.SCREENS.name) + sorted(MAESTRO_IOS.glob("*.yaml"))
    fstr = {p.name: flow_strings_with_steps(p) for p in flows}
    fraw = {p.name: p.read_text(encoding="utf-8", errors="replace") for p in flows}
    hits: dict[str, list[str]] = {}  # flow -> reasons
    broad: list[str] = []
    seen_files = []

    def add(flow, why):
        hits.setdefault(flow, [])
        if why not in hits[flow]:
            hits[flow].append(why)

    for path in files:
        full = ROOT / path
        if path == APP_JSON:
            if version_changed(base, head):
                seen_files.append(path)
                for p in flows:
                    if reaches_whats_new(p, fstr[p.name]):
                        add(p.name, f"the app version changed ({APP_JSON}), so the What's new list changed")
            continue
        if path.startswith("apps/mobile/qa/") and path.endswith(".yaml"):
            if path.rsplit("/", 1)[-1] == L.SCREENS.name:
                continue
            for f, why in flows_reached([path]).items():
                add(f, why)
            seen_files.append(path)
            continue
        if path.startswith(".maestro/ios/") and path.endswith(".yaml"):
            # R-1067: the iPhone Plus flows live in .maestro/ios; a changed one reaches itself and every flow there
            # that names it (its callers).
            name = path.rsplit("/", 1)[-1]
            if (MAESTRO_IOS / name).is_file():
                add(name, "changed itself")
            for q in sorted(MAESTRO_IOS.glob("*.yaml")):
                if q.name != name and name in q.read_text(encoding="utf-8", errors="replace"):
                    add(q.name, f"runs the changed sub-flow {name}")
            seen_files.append(path)
            continue
        if not path.startswith(APP_DIRS + PANEL_DIRS) or not path.endswith((".ts", ".tsx")):
            continue
        seen_files.append(path)
        cw, ci = diff_words(base, head, path) if base else (set(), set())
        sw = L.words_of(full) if full.is_file() else set()
        si = L.ids_of(full) if full.is_file() else set()
        route = route_of(path)
        short = path.split("/src/", 1)[-1]
        found: dict[str, str] = {}
        for tier, words, ids in (("changed", cw, ci), ("screen", sw, si)):
            lower = {w.lower(): w for w in words}
            for name, targets in fstr.items():
                if name in found and found[name].startswith("changed"):
                    continue
                for t in targets:
                    w = matches(t, words, lower, loose=tier == "changed")
                    if w:
                        found.setdefault(name, f"{tier} word '{w}' in {short}")
                        break
                else:
                    for i in ids:
                        if re.search(r"""id:\s*['"]%s['"]""" % re.escape(i), fraw[name]):
                            found.setdefault(name, f"{tier} testID '{i}' in {short}")
                            break
        if route:
            for name, raw in fraw.items():
                if re.search(r"mettleup://%s\b" % re.escape(route), raw):
                    found.setdefault(name, f"opens the page {route} ({short})")
        screen_only = [n for n, why in found.items() if why.startswith("screen")]
        if len(screen_only) > BROAD * len(flows):
            broad.append(f"{short} (its words are in {len(screen_only)} flows)")
            found = {n: w for n, w in found.items() if not w.startswith("screen")}
        for n, why in found.items():
            add(n, why)
    # Specs: Playwright for the admin app (words of changed panel files) and the journeys.
    specs: dict[str, str] = {}
    panel_words = set()
    for path in files:
        if path.startswith(PANEL_DIRS) and (ROOT / path).is_file():
            panel_words |= {w for w in L.words_of(ROOT / path) if len(w) >= 6}
    if panel_words:
        for d in SPECS:
            # R-895: the specs are .mjs (109 of 109 in e2e/, every e2e-live journey step); reading only *.ts
            # matched none of them, so no admin-app change ever named a spec or a journey.
            for p in sorted(q for ext in SPEC_EXTS for q in d.rglob(ext)) if d.is_dir() else []:
                t = p.read_text(encoding="utf-8", errors="replace")
                for w in panel_words:
                    if w in t:
                        specs[L.rel(p)] = w
                        break
    pmap = part_map()
    parts = pick_parts(hits, pmap)
    return {"base": base, "head": head, "files": seen_files, "flows": {k: v for k, v in hits.items() if (QA / k).is_file() or not (MAESTRO_IOS / k).is_file()}, "broad": broad, "specs": specs,
            "parts": parts, "ios": ios_list(hits), "unmapped": sorted(f for f in hits if f not in pmap and not f.startswith(("xc-", "xj-", "ios-", "plus-", "apple-")))}


def pick_parts(hits: dict, pmap: dict[str, set[str]]) -> list[str]:
    """The smallest set of parts that runs every hit flow: per flow its most specific part (the one
    running the fewest flows), chain parts with what they lean on."""
    size: dict[str, int] = {}
    for f, ps in pmap.items():
        for p in ps:
            size[p] = size.get(p, 0) + 1
    want: set[str] = set()
    for f in hits:
        ps = pmap.get(f)
        if not ps:
            continue
        want.add(min(ps, key=lambda p: (size.get(p, 0), p)))
    out = set(want)
    for p in want:
        if p in CHAIN and p not in ALONE:
            out |= set(CHAIN[: CHAIN.index(p) + 1])
    order = expected_order()
    return sorted(out, key=lambda p: (order.index(p) if p in order else 999, p))


def expected_order() -> list[str]:
    text = (QA / "run-device-qa.sh").read_text(encoding="utf-8")
    out = []
    for name in ("OLD_PARTS", "UAT_PARTS", "GATE_PARTS", "ALONE_PARTS"):
        m = re.search(r'^%s="([^"]*)"' % name, text, re.M)
        if m:
            out += m.group(1).split()
    return out


# ------------------------------------------------------------------ the gate (R-895, 4 Dec 2026)
# Owner rule (a-red-test-must-mean-a-real-bug.md): a test fault gets a machine gate. 0.81.0: R-687 (112cd5bea, 30 Nov)
# made the desk's Yes in "Numbers to confirm" check the member in, with no new words; journeys J4/J5 drive that card
# (admin steps XJ4c / XJ5c) and then expect the member's words, and nobody updated or ran them: red 30 Nov - 4 Dec.
# Two checks, both naming the flows:
#   1. journeys: a push that changes app or admin-app code a journey step uses (its words, testIDs) must also change
#      that journey's files, or say in a commit message "Journeys-checked: J4 J5 <run id | unaffected: why>";
#   2. words: a push that removes a line of words from the app or admin app (gone from every file) fails while a
#      phone flow or spec still checks it.

STEP_LINE = re.compile(r"^step (J\d+) \d+ \w+ \"[^\"]*\" -- (.*)$")
FLOW_TOKEN = re.compile(r"\b(xj-[A-Za-z0-9-]+)\b")
CHECKED_LINE = re.compile(r"^Journeys-checked:\s*(.+)$", re.M | re.I)


def journey_map(text: str | None = None) -> dict[str, dict[str, set[str]]]:
    """journey -> {'flows': member flow files (with their sub-flows), 'admin': admin step ids}, from run-journeys.sh."""
    if text is None:
        text = JOURNEYS.read_text(encoding="utf-8", errors="replace") if JOURNEYS.is_file() else ""
    out: dict[str, dict[str, set[str]]] = {}
    cur = None
    for ln in text.splitlines():
        m = STEP_LINE.match(ln)
        cmd = None
        if m:
            cur, cmd = m.group(1), m.group(2)
        elif cur and re.match(r"^\s*(if\s+)?member\s+xj-", ln):
            cmd = ln  # a member step run outside `step` (xj-5-switch, xj-5-leave): the journey above it
        if not cur or cmd is None:
            continue
        j = out.setdefault(cur, {"flows": set(), "admin": set()})
        j["admin"] |= set(re.findall(r"\badmin (XJ\w+)", cmd))
        for name in FLOW_TOKEN.findall(cmd):
            if (QA / f"{name}.yaml").is_file():
                j["flows"].add(f"{name}.yaml")
                j["flows"] |= {s for s in sub_flows(f"{name}.yaml") if s.startswith("xj-")}
    return out


def admin_steps(live_dir: Path | None = None) -> dict[str, tuple[str, str]]:
    """admin step id -> (spec file, the step's own code plus the spec's helper functions it calls)."""
    live_dir = live_dir or LIVE
    out: dict[str, tuple[str, str]] = {}
    for p in sorted(live_dir.glob("*.mjs")) if live_dir.is_dir() else []:
        t = p.read_text(encoding="utf-8", errors="replace")
        starts = [m.start() for m in re.finditer(r"^(?:test\(|(?:async )?function |const |export )", t, re.M)]
        blocks = [t[a:b] for a, b in zip(starts, starts[1:] + [len(t)])]
        helpers = {}
        for b in blocks:
            m = re.match(r"(?:async )?function (\w+)", b)
            if m:
                helpers[m.group(1)] = b
        for b in blocks:
            m = re.match(r"test\(\s*['\"`](XJ\w+)", b)
            if not m:
                continue
            body = b + "".join(h for name, h in helpers.items() if re.search(r"\b%s\(" % name, b))
            out[m.group(1)] = (L.rel(p), body)
    return out


OWN_MODULE_MAX = 3  # a .ts imported by at most this many admin screens is those screens' own words, not a shared list
_IMPORTERS: dict[Path, int] | None = None


def own_word_modules(screen: Path) -> list[Path]:
    """R-930: the .ts modules an admin screen imports that hold ITS words (title: 'Numbers to confirm' lives in
    logic/phoneLinks.ts, not in PhoneLinksCard.tsx). Before R-930 the screen's words were found only because the
    file's comment repeated the title; with comments no longer read, the words come from where the screen gets them.
    A module many screens import (kit, store) is a shared list and is left out (it shares words with every step)."""
    global _IMPORTERS
    if _IMPORTERS is None:
        _IMPORTERS = {}
        for d in PANEL_DIRS:
            for p in (ROOT / d).rglob("*.tsx"):
                for m in L.IMPORT.finditer(L.strip_comments(p.read_text(encoding="utf-8", errors="replace"))):
                    r = L.resolve(m.group(1) or m.group(2), p)
                    if r is not None and r.suffix == ".ts":
                        _IMPORTERS[r] = _IMPORTERS.get(r, 0) + 1
    out = []
    if not screen.is_file():
        return out
    for m in L.IMPORT.finditer(L.strip_comments(screen.read_text(encoding="utf-8", errors="replace"))):
        spec = m.group(1) or m.group(2)
        r = L.resolve(spec, screen) if spec.startswith(".") else None
        if r is not None and r.suffix == ".ts" and _IMPORTERS.get(r, 0) <= OWN_MODULE_MAX and r not in out:
            out.append(r)
    return out


def journeys_reached(files: list[str], hits: dict[str, list[str]], jmap=None, steps=None) -> dict[str, list[str]]:
    """journey -> reasons, for the changed app files (through the journey's member flows, already in `hits`) and
    the changed admin-app files (their words in the journey's admin steps)."""
    jmap = journey_map() if jmap is None else jmap
    steps = admin_steps() if steps is None else steps
    out: dict[str, list[str]] = {}
    for j, parts in sorted(jmap.items()):
        for f in sorted(parts["flows"]):
            for why in hits.get(f, []):
                # Only words / testIDs this push changed, or the page the flow opens: a screen-wide word ('Type a
                # gym code' on a screen the push touched elsewhere) fired on 12 of the last 19 app commits.
                if not why.startswith(("changed ", "opens the page")):
                    continue
                out.setdefault(j, []).append(f"{f}: {why}")
                break
    for path in files:
        # The admin app's screens (.tsx): a word list or the assistant's answers (.ts) share words with every step.
        if not path.startswith(PANEL_DIRS) or not path.endswith(".tsx") or not (ROOT / path).is_file():
            continue
        words = {w for w in L.words_of(ROOT / path) if len(w) >= 8}
        for mod in own_word_modules(ROOT / path):
            words |= {w for w in L.words_of(mod) if len(w) >= 8}
        ids = L.ids_of(ROOT / path)
        short = path.split("/src/", 1)[-1]
        for j, parts in sorted(jmap.items()):
            for sid in sorted(parts["admin"]):
                spec, body = steps.get(sid, ("", ""))
                lits = {s.lower() for s in L.words_in(body)}
                w = next((w for w in sorted(words) if w.lower() in lits), None)
                i = next((i for i in sorted(ids) if re.search(r"['\"]%s['\"]" % re.escape(i), body)), None)
                if w or i:
                    out.setdefault(j, []).append(f"admin step {sid} ({spec}) uses " +
                                                 (f"'{w}'" if w else f"testID '{i}'") + f" from {short}")
                    break
    return out


def journey_files(j: str, jmap, steps) -> set[str]:
    """The phone-test files a journey is made of: its member flows, its admin steps' specs, the runner."""
    out = {f"apps/mobile/qa/{f}" for f in jmap.get(j, {}).get("flows", set())}
    out |= {steps[s][0] for s in jmap.get(j, {}).get("admin", set()) if s in steps}
    out.add(L.rel(JOURNEYS))
    return out


def checked_journeys(messages: list[str]) -> set[str]:
    """Journeys a commit message says were checked: 'Journeys-checked: J4 J5 run 47246558967' or
    'Journeys-checked: J4 unaffected: <why, 20+ characters>'. A bare list says nothing and counts for nothing."""
    out = set()
    for msg in messages:
        for m in CHECKED_LINE.finditer(msg or ""):
            line = m.group(1)
            why = re.split(r"(?i)unaffected:", line, maxsplit=1)
            if re.search(r"\b\d{8,}\b", line) or (len(why) == 2 and len(why[1].strip()) >= 20):
                out |= set(re.findall(r"\bJ\d+\b", line))
    return out


def diff_sides(diff: str) -> tuple[str, str]:
    """(removed lines, added lines) of a -U0 diff."""
    lines = diff.splitlines()
    minus = [l[1:] for l in lines if l.startswith("-") and not l.startswith("---")]
    plus = [l[1:] for l in lines if l.startswith("+") and not l.startswith("+++")]
    return chr(10).join(minus), chr(10).join(plus)


def app_words() -> set[str]:
    """Every line of words in the app and the admin app at head: string pieces, JSX text and whole template lines."""
    out = set()
    for d in APP_DIRS + PANEL_DIRS:
        for p in (ROOT / d).rglob("*"):
            if p.suffix in (".ts", ".tsx") and p.is_file():
                t = p.read_text(encoding="utf-8", errors="replace")
                out |= L.words_in(t) | L.templates_in(t)
    return out


def removed_words(base: str, head: str, files: list[str], current: set[str] | None = None) -> dict[str, str]:
    """word -> the file it left: lines of words removed from app / admin-app files in base..head and found in no
    app or admin-app file at head (a word only moved to another file is not removed)."""
    gone: dict[str, str] = {}
    for path in files:
        if not path.startswith(APP_DIRS + PANEL_DIRS) or not path.endswith((".ts", ".tsx")):
            continue
        minus, plus = file_diff_sides(base, head, path)  # R-930: comments blanked in the whole file first
        for w in L.words_in(minus) - L.words_in(plus):
            if len(w) >= 8 and " " in w:
                gone.setdefault(w, path.split("/src/", 1)[-1])
    if not gone:
        return gone
    have = {w.lower() for w in (app_words() if current is None else current)}
    return {w: f for w, f in gone.items() if w.lower() not in have}


def stale_checks(gone: dict[str, str], fstr: dict[str, list[str]], spec_texts: dict[str, str],
                 current: set[str]) -> list[str]:
    """Lines 'flow: checks 'word' (removed from file)' for every flow or spec that still checks a removed word and
    nothing the app says today (a regex that still matches a current line, such as a template, is fine). PURE."""
    if not gone:
        return []
    words = set(gone)
    lower = {w.lower(): w for w in words}
    cur_lower = {w.lower(): w for w in current}
    out = []
    for name, targets in sorted(fstr.items()):
        for t in targets:
            w = matches(t, words, lower)
            if w and not matches(t, current, cur_lower, loose=True):
                out.append(f"{name}: checks '{w}' (removed from {gone[w]})")
                break
    for name, text in sorted(spec_texts.items()):
        lits = {s.lower() for s in L.words_in(text)}
        w = next((w for w in sorted(words) if w.lower() in lits and w.lower() not in cur_lower), None)
        if w:
            out.append(f"{name}: checks '{w}' (removed from {gone[w]})")
    return out


# R-993 (test-expects-old-words: TF-016 and TF-028 unit tests, TF-060 an admin journey): the removed-words check read
# only phone flows and journey specs. Unit, Worker and HQ tests are read too, and a test that reads an app source file
# and pins a line the push removed from it fails here, before push (prepush_fast runs this gate).
UNIT_DIRS = ("apps/mobile/test", "apps/dashboard/test", "apps/dashboard/src", "deploy", "apps/hq/test")
UNIT_FILE = re.compile(r"\.test\.(?:[cm]?[jt]sx?)$")
# A line that checks words are GONE (or says it keeps old words on purpose) never counts as expecting them.
NEGATIVE = re.compile(r"\.not\.|\bqueryBy|\bqueryAllBy|toBeNull|toBeFalsy|assertNotVisible|doesNotMatch|"
                      r"toHaveLength\(0\)|old words on purpose", re.I)


def unit_test_paths() -> list[str]:
    out = []
    for d in UNIT_DIRS:
        for p in (ROOT / d).rglob("*"):
            if p.is_file() and UNIT_FILE.search(p.name) and "node_modules" not in p.parts:
                out.append(L.rel(p))
    return sorted(out)


def positive_only(texts: dict[str, str]) -> dict[str, str]:
    """PURE. Each test's text without the lines that check words are gone."""
    return {k: "\n".join(l for l in v.splitlines() if not NEGATIVE.search(l)) for k, v in texts.items()}


# Every quoted string, read left to right (a length limit inside the pattern would pair the wrong quotes); 12+ kept.
STR_LIT = re.compile(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"")
RE_LIT = re.compile(r"toMatch\(\s*/((?:[^/\\\n]|\\.){12,})/[a-z]*\s*\)")


def source_pins(changed: dict[str, tuple[str, str]], tests: dict[str, str], everywhere: str = "") -> list[str]:
    """PURE. changed: app source path -> (removed lines, the whole file now). A test that names the file (its path
    after src/, or its last two parts) and holds a string or toMatch regex (12+ characters) that matched a removed
    line and matches nothing in the file now, nor anywhere in the app now (`everywhere`: code that only MOVED to
    another file is not removed), still pins the old line."""
    out = []
    for path, (removed, now) in sorted(changed.items()):
        tail = path.split("/src/", 1)[-1]
        short = "/".join(path.split("/")[-2:])
        for name, text in sorted(tests.items()):
            if tail not in text and short not in text:
                continue
            for line in text.splitlines():
                if NEGATIVE.search(line):
                    continue
                hit = None
                for m in RE_LIT.finditer(line):
                    try:
                        rx = re.compile(m.group(1))
                    except re.error:
                        continue
                    if rx.search(removed) and not rx.search(now) and not rx.search(everywhere):
                        hit = m.group(1)
                if hit is None:
                    for m in STR_LIT.finditer(line):
                        lit = (m.group(1) if m.group(1) is not None else m.group(2) or "").replace("\\'", "'").replace('\\"', '"')
                        if len(lit) < 12:
                            continue
                        if lit in removed and lit not in now and lit not in everywhere:
                            hit = lit
                if hit:
                    out.append(f"{name}: pins a line removed from {tail}: {hit[:80]}")
                    break
    return out


def changed_sources(base: str, head: str, files: list[str]) -> dict[str, tuple[str, str]]:
    out = {}
    for path in files:
        if not path.startswith(APP_DIRS + PANEL_DIRS) or not path.endswith((".ts", ".tsx")):
            continue
        minus, _ = diff_sides(git("diff", "-U0", base, head, "--", path))
        if minus.strip():
            out[path] = (minus, git("show", f"{head}:{path}"))
    return out


LANDING_TAB = re.compile(r"^-.*['\"`]/(?:\(tabs\)/)?\w+['\"`?]", re.M)


def landing_sides(base: str, head: str, files: list[str]) -> dict[str, tuple[str, str]]:
    """R-1099: file_diff_sides of the member-app files, only when the push removed a line naming a route at all (one
    git diff first, so a push that moves no screen costs one git call)."""
    app = [f for f in files if f.startswith("apps/mobile/src/") and f.endswith((".ts", ".tsx"))]
    if not app or not LANDING_TAB.search(git("diff", "-U0", f"{base}..{head}", "--", *app)):
        return {}
    return {f: file_diff_sides(base, head, f) for f in app}


def landing_problems(sides: dict[str, tuple[str, str]], dirs=None, routes=None, titles=None) -> list[str]:
    """R-1099 (TF-155, TF-168): a push that moves where the app lands (off a tab) fails while a flow, right after the
    app starts or the member signs in, still waits for that tab's words without tapping the tab (landing_flows.py)."""
    if not sides:
        return []
    import landing_flows  # here, not at the top: only the --gate mode needs it
    return ["a flow still waits for the screen the app used to land on (R-1099): " + line for line in
            landing_flows.check(ROOT, dirs or [QA, MAESTRO_IOS], sides, load_docs, routes, titles)]


def gate(base: str, head: str, rep: dict, messages: list[str], all_files: list[str], jmap=None, steps=None,
         gone=None, fstr=None, spec_texts=None, unit_texts=None, journeys=True, landing=None) -> list[str]:
    """Problems that fail the push (empty = pass). journeys=False (the build check since F406 part 3, R-1068): a
    journey the push reaches is no problem, because the landing robot runs it on the land branch before it lands.
    landing = the R-1099 landing-screen problems (landing_problems; read from git when None and there is a base)."""
    jmap = journey_map() if jmap is None else jmap
    steps = admin_steps() if steps is None else steps
    problems = []
    reached = journeys_reached(rep["files"], rep["flows"], jmap, steps) if journeys else {}
    said = checked_journeys(messages)
    touched = set(all_files)
    for j, why in sorted(reached.items()):
        if j in said or touched & (journey_files(j, jmap, steps) - {L.rel(JOURNEYS)}):
            continue
        problems.append(f"journey {j} checks what you changed: {'; '.join(why[:3])}")
    current = None
    if gone is None:
        current = app_words() if base else set()
        gone = removed_words(base, head, all_files, current) if base else {}
    if fstr is None and gone:
        fstr = {p.name: flow_strings_with_steps(p, positive=True) for p in QA.glob("*.yaml")
                if p.name != L.SCREENS.name}
    if spec_texts is None and gone:
        spec_texts = {L.rel(p): p.read_text(encoding="utf-8", errors="replace")
                      for d in SPECS if d.is_dir() for ext in SPEC_EXTS for p in d.rglob(ext)}
    if unit_texts is None and base:
        unit_texts = {p: (ROOT / p).read_text(encoding="utf-8", errors="replace") for p in unit_test_paths()}
    if gone and current is None:
        current = app_words()
    texts = dict(positive_only(spec_texts or {}))
    texts.update(positive_only(unit_texts or {}) if gone else {})
    for line in stale_checks(gone, fstr or {}, texts, current or set()):
        problems.append(f"these flows check words you changed: {line}")
    if base and unit_texts:
        changed = changed_sources(base, head, all_files)
        everywhere = "\n".join(p.read_text(encoding="utf-8", errors="replace") for d in APP_DIRS + PANEL_DIRS
                                for p in (ROOT / d).rglob("*") if p.suffix in (".ts", ".tsx") and p.is_file()) if changed else ""
        for line in source_pins(changed, unit_texts, everywhere):
            problems.append(f"this test still pins a line you changed (update it in the same push): {line}")
    if landing is None:
        landing = landing_problems(landing_sides(base, head, all_files)) if base else []
    problems += landing
    return problems


def robot_runs_journeys(ref: str, event: str, tip: str) -> bool:
    """PURE. F406 part 3 (faster-check, R-1068; plan review A1): True only where the landing robot runs the journeys
    a push reaches before that push lands, so this check lists them and does not fail on them: a land/ branch that is
    not a release branch and whose tip has no "Phones-skip:" or "Fixes red:" line (the robot's own rules, land.py
    phones_state), and the robot's own re-check of a landed commit on main (workflow_dispatch; that commit passed this
    check on its land branch). Everywhere else (a release branch, a skip line, a direct push to main, any other branch)
    the R-895 rule stays: update the journey or name it in "Journeys-checked:"."""
    import land  # here, not at the top: only the --gate mode needs the robot's rules
    if ref == "refs/heads/main":
        return event == "workflow_dispatch"
    if not ref.startswith("refs/heads/" + land.LAND_PREFIX):
        return False
    tip = tip or ""
    return not (land.is_release_branch(ref[len("refs/heads/"):]) or land.FIXES_RED_RE.search(tip)
                or land.PHONES_SKIP_RE.search(tip))


def gate_text(problems: list[str], journeys=()) -> str:
    """journeys = the journeys the landing robot runs for this push (listed, never a problem; R-1068)."""
    out = ["## Flows and journeys that check what you changed (R-895)", ""]
    if journeys:
        out += ["Journeys that check what you changed: " + ", ".join(journeys) + ". The landing robot runs them on "
                "this land branch before it lands (R-1067); update their steps in this push when their words or story "
                "change. No \"Journeys-checked:\" line is needed here (F406 part 3, R-1068).", ""]
    if not problems:
        out.append("Pass: no journey, flow, spec or unit test checks what this push changed without being updated "
                   "or named.")
        return "\n".join(out) + "\n"
    out += [f"- {p}" for p in problems]
    fix = "Fix: update those flows, specs, unit tests and journey steps in this push."
    if any("(R-1099)" in p for p in problems):
        fix += (" A flow that waits for the old landing screen: tap that tab first, or, when the flow still lands there "
                "for a reason this check cannot see, add the line `# still right because: <reason>` to the flow.")
    js = sorted({p.split()[1] for p in problems if p.startswith("journey ")})
    if js:
        fix += (" For a journey whose words did not change but whose story might (the desk's Yes now checks the member "
                "in), run qa-journeys.yml on this commit and add to the commit message: `Journeys-checked: "
                + " ".join(js) + " run <run id>`, or, when it truly cannot change what the journey sees: "
                "`Journeys-checked: " + js[0] + " unaffected: <why>`. A land/ branch with no \"Phones-skip:\" or "
                "\"Fixes red:\" line needs neither: the landing robot runs its journeys (R-1068).")
    out += ["", fix]
    return "\n".join(out) + "\n"


# ------------------------------------------------------------------ base = the last green whole run

def green_base(profile: str, head: str) -> str | None:
    repo, token = os.environ.get("GITHUB_REPOSITORY", ""), os.environ.get("GITHUB_TOKEN", "")
    if not repo:
        return None
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from phone_gate import run_kind  # the gate's own reading of a run name
    # R-1050 (plan review A3): every page, only WHOLE runs on main that passed; an API error is an error (the caller
    # stops), never a quiet fallback to HEAD~1.
    runs = []
    for page in range(1, 6):
        url = (f"https://api.github.com/repos/{repo}/actions/workflows/qa-device.yml/runs?branch=main&status=success"
               f"&per_page=100&page={page}")
        req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json",
                                                   **({"Authorization": f"Bearer {token}"} if token else {})})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                got = json.load(r).get("workflow_runs", [])
        except Exception as e:
            raise SystemExit(f"::error::could not read the phone-test runs ({e}); no green base")
        runs += got
        if len(got) < 100:
            break
    for r in runs:
        if (r.get("conclusion") != "success" or r.get("head_branch") != "main"
                or "(partial" in (r.get("display_title") or "") or run_kind(r.get("display_title")) != profile):
            continue
        sha = r.get("head_sha")
        if subprocess.run(["git", "merge-base", "--is-ancestor", sha, head], cwd=ROOT).returncode == 0:
            return sha
    return None


def markdown(rep: dict) -> str:
    out = [f"## Flows to check ({rep['base'][:10]}..{rep['head'][:10]})", ""]
    if not rep["files"]:
        out.append("No app or phone-test file changed: no flow to check.")
        return "\n".join(out) + "\n"
    out.append(f"Changed app / phone-test files: {len(rep['files'])}. Flows that use what changed: "
               f"**{len(rep['flows'])}**. Update every one this change breaks, in the same commit (owner rule).")
    if rep["parts"]:
        out.append("")
        out.append(f"Run these parts first (qa-device.yml, both profiles): `only={','.join(rep['parts'])}`")
    if rep.get("ios"):
        out.append("")
        out.append(f"Run these iPhone flows first (ios.yml trial): `only={','.join(rep['ios'])}`")
    if rep["broad"]:
        out.append("")
        out.append("Changed files whose words are on most screens (run the whole round): " + "; ".join(rep["broad"]))
    if rep["flows"]:
        out.append("")
        out.append("| Flow | Why |")
        out.append("|---|---|")
        for f, why in sorted(rep["flows"].items()):
            out.append(f"| {f} | {'; '.join(why[:3])} |")
    if rep["unmapped"]:
        out.append("")
        out.append("Flows no part runs (check by hand): " + ", ".join(rep["unmapped"]))
    if rep["specs"]:
        out.append("")
        out.append("Playwright specs that use words of a changed admin-app file:")
        for s, w in sorted(rep["specs"].items()):
            out.append(f"- {s} ('{w}')")
    return "\n".join(out) + "\n"


def main(argv):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python without reconfigure prints as before
        pass
    args = argv[1:]

    def opt(name, default=None):
        if name in args:
            i = args.index(name)
            return args[i + 1] if i + 1 < len(args) else default
        return default

    if "--part-flows" in args:  # R-1293: the landing robot asks which flow files each part runs
        print(json.dumps(part_flows()))
        return 0
    head = opt("--head", "HEAD")
    head = git("rev-parse", head).strip() or head
    base = opt("--base")
    files = None
    if "--files" in args:
        files = args[args.index("--files") + 1:]
        base = base or ""
    elif base and base.startswith("green:"):
        found = green_base(base.split(":", 1)[1], head)
        if not found:  # R-1050 (plan review A3): no green whole run on main covers this commit = no base, no guess
            print(f"::error::no green whole phone run on main ({base}) is an ancestor of {head[:12]}", file=sys.stderr)
            return 2
        base = found
    elif not base or set(base) == {"0"}:
        base = git("rev-parse", f"{head}~1").strip()
    rep = report(base, head, files)
    if "--gate" in args:
        all_files = files if files is not None else changed_files(base, head)
        msgs = git("log", "--format=%B%x00", f"{base}..{head}").split("\x00") if base else []
        robot = robot_runs_journeys(os.environ.get("GITHUB_REF", ""), os.environ.get("GITHUB_EVENT_NAME", ""),
                                    git("log", "-1", "--format=%B", head))
        problems = gate(base, head, rep, msgs, all_files, journeys=not robot)
        txt = gate_text(problems, sorted(journeys_reached(rep["files"], rep["flows"])) if robot else ())
        print(txt)
        summ = opt("--summary")
        if summ:
            with open(summ, "a", encoding="utf-8") as f:
                f.write(txt)
        for p in problems:
            print(f"::error::{p}")
        return 1 if problems else 0
    if "--json" in args:  # R-1067: the landing robot's plan for a land branch
        print(json.dumps({"parts": rep["parts"], "broad": rep["broad"], "ios": rep["ios"],
                          "journeys": sorted(journeys_reached(rep["files"], rep["flows"])),
                          "flows": sorted(rep["flows"]), "specs": sorted(rep["specs"])}))  # R-1099 12a: try-out plan
        return 0
    if "--ios" in args:
        print(",".join(rep["ios"]))
        return 0
    if "--parts" in args:
        print(",".join(rep["parts"]))
        return 0
    md = markdown(rep)
    print(md)
    summ = opt("--summary")
    if summ:
        with open(summ, "a", encoding="utf-8") as f:
            f.write(md)
    if rep["flows"]:
        print(f"::warning::{len(rep['flows'])} phone-test flows use what this push changed: "
              f"run only={','.join(rep['parts']) or '(see summary)'} first (see the job summary)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
