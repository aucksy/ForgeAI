#!/usr/bin/env python3
"""The try-out report (R-1099 12a A1.7; task 1.12; F438 reds 2 to 7, TF-031, TF-088).

    python3 scripts/ci/tryout_report.py <round dir> [--manifest <tryout-manifest.json>] [--variants <json>]
        [--summary <md>] [--json <records.json>] [--pictures <dir>] [--jobs <jobs api json>]
        [--lane]   (a lane change: the four samples must read as expected, else exit 1)
        [--whole]  (a whole run in try-out mode, task 1.18 b: a flow with no T label is judged strict)
    python3 scripts/ci/tryout_report.py [<round dir>] --code <dir> [--summary <md>] [--json <records.json>]
        (task 2.7: adds the "Code tests" part from the code job's outputs and the journeys' timeline)
    python3 scripts/ci/tryout_report.py --verdict-only <dir>
        (stage 1, task 1.18 b: prints exactly clean=true when every judged flow on every profile reads "clean")

Reads every commands*.json under the round's folders and the softener's manifest (default: the first
tryout-manifest.json under the round dir). Prints one verdict per flow and phone profile, and one text line per fault:
the step's label and line, what it wanted (WANT_PATTERNS, first line of Maestro's message), what the screen showed (the
title and the 3 texts closest to the wanted words) and at most 2 pictures. A warning right after a warning in the same
section is listed under it as "then failed after it", not counted. A flow the branch did not try is "not judged". The
word the old reports used for a green flow never appears: green with warnings is not a pass.
"""
from __future__ import annotations

import difflib
import glob
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

WANT_PATTERNS = [
    ("look", r'^Assertion is false: "(?P<want>.*)" is (?P<neg>not )?visible$'),
    ("look-id", r'^Assertion is false: id: (?P<want>\S+) is (?P<neg>not )?visible$'),
    ("find", r'^No visible element found: "(?P<want>.*)"$'),
    ("find-id", r'^No visible element found: id: (?P<want>\S+)$'),
    ("old-find", r'^Element not found: (?P<want>.+)$'),
]
_WANT = [(k, re.compile(p)) for k, p in WANT_PATTERNS]
LABEL = re.compile(r"^(?:(?P<file>\S+\.ya?ml) )?T(?P<n>\d+)(?:\s|$)")
TSTEP = re.compile(r"output\.tstep\s*=\s*['\"](?P<label>[^'\"]+)['\"]")
MARKS = re.compile(r"[\^$.*()\[\]?+|\\]")
BOUNDS = re.compile(r"\[(-?\d+),(-?\d+)\]")
STOP_WORDS = "skipped (3 warnings in a row before it)"
LONG_WAIT_MIN = 45
LONG_WAIT = "waiting over 45 minutes for a machine: "


def _when(s):
    import datetime as dt
    return dt.datetime.fromisoformat(str(s).replace("Z", "+00:00"))


def wait_lines(jobs: list[dict]) -> tuple[list[str], list[str]]:
    """Task 1.15 (a), A1.9: each job's wait = started_at - created_at (the jobs API); over 45 minutes gives a
    `::warning::` line and a summary line naming the job. A job not started yet is not judged."""
    warn, lines = [], []
    for j in jobs:
        if not (j.get("created_at") and j.get("started_at")):
            continue
        if (_when(j["started_at"]) - _when(j["created_at"])).total_seconds() > LONG_WAIT_MIN * 60:
            lines.append(LONG_WAIT + str(j.get("name", "")))
            warn.append("::warning::" + lines[-1])
    return warn, lines


def read_jobs(path: str | None) -> list[dict]:
    """The round's jobs: `--jobs <file>` (the answer of `gh api repos/<repo>/actions/runs/<id>/jobs`), else that call
    itself when GITHUB_REPOSITORY and GITHUB_RUN_ID are set; [] when neither works."""
    data = None
    if path:
        data = _load(path)
    elif os.environ.get("GITHUB_REPOSITORY") and os.environ.get("GITHUB_RUN_ID"):
        import subprocess
        r = subprocess.run(["gh", "api", "--paginate", "repos/%s/actions/runs/%s/jobs?per_page=100" % (
            os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_RUN_ID"])], capture_output=True, text=True)
        try:
            data = json.loads(r.stdout) if r.returncode == 0 else None
        except ValueError:
            data = None
    if isinstance(data, dict):
        data = data.get("jobs")
    return [j for j in data if isinstance(j, dict)] if isinstance(data, list) else []


# ---------- what the step wanted ----------

def parse_want(message: str) -> tuple[str, str, bool]:
    first = (message or "").split("\n", 1)[0].strip()
    for kind, rx in _WANT:
        m = rx.match(first)
        if m:
            return kind, m.group("want"), bool(m.groupdict().get("neg"))
    return "raw", first, False


def want_text(message: str) -> str:
    kind, want, neg = parse_want(message)
    vis = "not visible" if neg else "visible"
    if kind == "look":
        return f'wanted "{want}" {vis}'
    if kind == "look-id":
        return f"wanted id {want} {vis}"
    if kind == "find":
        return f'wanted "{want}" on the screen'
    if kind == "find-id":
        return f"wanted id {want} on the screen"
    if kind == "old-find":
        return f"wanted {want}"
    return f'Maestro said "{want}"' if want else "(Maestro gave no message)"


# ---------- what the screen showed ----------

def screen_texts(tree) -> list[tuple[int, str]]:
    """(top y, text) of every node's non-empty text, accessibilityText and hintText, in tree order."""
    out = []

    def walk(n):
        if isinstance(n, dict):
            a = n.get("attributes") if isinstance(n.get("attributes"), dict) else n
            m = BOUNDS.findall(str(a.get("bounds", "")))
            y = int(m[0][1]) if m else 10 ** 9
            for k in ("text", "accessibilityText", "hintText"):
                v = a.get(k)
                if isinstance(v, str) and v.strip() and (y, v.strip()) not in out:
                    out.append((y, v.strip()))
            for c in n.get("children") or []:
                walk(c)
        elif isinstance(n, list):
            for c in n:
                walk(c)
    walk(tree)
    return out


def shown_text(tree, want: str) -> str:
    texts = screen_texts(tree)
    if not texts:
        return "the screen showed no text"
    title = min(texts, key=lambda t: t[0])[1]
    clean = MARKS.sub("", want or "").lower().strip()
    rest = []
    for _, t in texts:
        if t != title and t not in rest:
            rest.append(t)
    rest.sort(key=lambda t: -difflib.SequenceMatcher(None, clean, t.lower()).ratio())
    near = ", ".join(f'"{t}"' for t in rest[:3])
    return f'the screen showed {near} (title "{title}")' if near else f'the screen showed only the title "{title}"'


# ---------- reading commands.json ----------

def _kind(c) -> str:
    cmd = c.get("command") or {}
    return next(iter(cmd), "")


def _md(c) -> dict:
    return c.get("metadata") or {}


def _depth(c) -> int:
    return int(_md(c).get("depth") or 0)


def _arts(c, typ) -> list[str]:
    return [a.get("path") for a in (_md(c).get("artifacts") or []) if a.get("type") == typ and a.get("path")]


def wrapper_label(cmds, i) -> str | None:
    c = cmds[i]
    if _kind(c) != "runFlowCommand":
        return None
    lab = (c["command"]["runFlowCommand"] or {}).get("label") or ""
    if LABEL.match(lab):
        return lab
    # Probe fallback (design A1.10): the wrapper whose first child is the `output.tstep` script.
    if i + 1 < len(cmds) and _depth(cmds[i + 1]) > _depth(c) and _kind(cmds[i + 1]) == "evalScriptCommand":
        m = TSTEP.search((cmds[i + 1]["command"]["evalScriptCommand"] or {}).get("scriptString") or "")
        if m:
            return m.group("label")
    return None


def children(cmds, i) -> range:
    d, j = _depth(cmds[i]), i + 1
    while j < len(cmds) and _depth(cmds[j]) > d:
        j += 1
    return range(i + 1, j)


def short_of(label: str) -> str:
    m = LABEL.match(label)
    if not m:
        return label.split(" ", 1)[0]
    return (m.group("file") + " " if m.group("file") else "") + "T" + m.group("n")


def profile_of(path: str) -> str:
    p = path.replace("\\", "/")
    m = re.search(r"-tryout-(owner|default)\b", p)
    if m:
        return m.group(1)
    m = re.search(r"-(big|small)(?=$|[/\-.])", p)
    return m.group(1) if m else "phone"


def is_ios(flow: str) -> bool:
    return flow.startswith(".maestro/ios/") or flow.rsplit("/", 1)[-1].startswith("ios-")


# ---------- one flow on one profile ----------

class Judge:
    def __init__(self, flow, steps_by_label, flow_steps, variants):
        self.flow = flow
        self.by_label = steps_by_label
        self.flow_steps = flow_steps
        self.variants = variants or {}
        self.faults = []      # each: {short, line, section_name, text, then: [...], skipped: [...]}
        self.stop = None
        self.seen = set()
        self.wrappers = 0
        self.last = {}        # (file, section) -> last status
        self.last_fault = {}  # (file, section) -> fault

    def _line_of(self, label, cmds, i, files) -> str:
        st = self.by_label.get(label, (None, {}))[1]
        line = st.get("line")
        head = f"{label}, line {line}" if line else label
        kids = [j for j in children(cmds, i) if _md(cmds[j]).get("status") == "FAILED"
                and (_md(cmds[j]).get("error") or {}).get("message") is not None]
        j = max(kids, key=lambda k: (_depth(cmds[k]), k)) if kids else None
        msg = (_md(cmds[j]).get("error") or {}).get("message", "") if j is not None else ""
        _, want, _ = parse_want(msg)
        parts = [want_text(msg)]
        tree = None
        if j is not None:
            for rel in _arts(cmds[j], "SCREEN_HIERARCHY"):
                for base in files["bases"]:
                    p = os.path.join(base, rel)
                    if os.path.isfile(p):
                        try:
                            with open(p, encoding="utf-8") as f:
                                tree = json.load(f)
                        except (OSError, ValueError):
                            tree = None
                        break
        parts.append(shown_text(tree, want) if tree is not None else "the screen tree was not kept")
        owner = self.by_label.get(label, (self.flow, {}))[0] or self.flow
        vs = (self.variants.get(owner) or {}).get(str(line)) if line else None
        if vs:
            low = MARKS.sub("", want).lower()
            word = next((v for v in vs if v.lower() in low), vs[0])
            parts.append(f"{word} is one of {len(vs)} variants")
        pic = short_of(label).replace(" ", "-")
        pics, srcs = [], []
        if j is not None and _arts(cmds[j], "SCREENSHOT"):
            pics.append(f"{pic}.png")
            srcs.append((_arts(cmds[j], "SCREENSHOT")[0], f"{pic}.png"))
        stop_at = j if j is not None else i
        before = [a for k in range(stop_at) for a in _arts(cmds[k], "SCREENSHOT")]
        if before:
            pics.append(f"before-{pic}.png")
            srcs.append((before[-1], f"before-{pic}.png"))
        files["pictures"] += [(s, n) for s, n in srcs]
        parts.append("pictures: " + (", ".join(pics) if pics else "none"))
        return head + ": " + "; ".join(parts)

    def read(self, cmds, files):
        for i, c in enumerate(cmds):
            lab = wrapper_label(cmds, i)
            status = _md(c).get("status")
            if lab is None:
                # A depth-0 FAILED entry that is no wrapper: the flow stopped there (an unwrapped script, a STEP
                # container whose strict step failed, the phone dropped). Designed optional steps only warn.
                if status == "FAILED" and _depth(c) == 0 and self.stop is None:
                    self._stopped(cmds, i, files)
                continue
            self.wrappers += 1
            self.seen.add(lab)
            st = self.by_label.get(lab, (None, {}))[1]
            key = (LABEL.match(lab).group("file") if LABEL.match(lab) else None, st.get("section", 1))
            prev = self.last.get(key)
            if status == "WARNED":
                line = self._line_of(lab, cmds, i, files)
                if prev in (None, "COMPLETED"):
                    f = {"short": short_of(lab), "line": st.get("line"), "section_name": st.get("section_name"),
                         "text": line, "then": [], "skipped": []}
                    self.faults.append(f)
                    self.last_fault[key] = f
                elif key in self.last_fault:
                    self.last_fault[key]["then"].append(line)
            elif status == "SKIPPED":
                where = f", line {st.get('line')}" if st.get("line") else ""
                text = f"{lab}{where}: {STOP_WORDS}"
                if key in self.last_fault:
                    self.last_fault[key]["skipped"].append(text)
                else:
                    self.faults.append({"short": short_of(lab), "line": st.get("line"),
                                        "section_name": st.get("section_name"), "text": text, "then": [],
                                        "skipped": [], "only_skipped": True})
            self.last[key] = status

    def _stopped(self, cmds, i, files):
        kids = [j for j in [i, *children(cmds, i)] if _md(cmds[j]).get("status") == "FAILED"]
        j = max(kids, key=lambda k: (_depth(cmds[k]), k))
        msg = (_md(cmds[j]).get("error") or {}).get("message", "")
        kind = _kind(cmds[j]).replace("Command", "") or "a step"
        self.stop = {"kind": kind, "text": f"the flow stopped at {kind}: {want_text(msg)}"}

    def verdict_and_lines(self) -> tuple[str, list[str]]:
        lines = []
        counted = [f for f in self.faults if not f.get("only_skipped")]
        n = len(counted) + (1 if self.stop else 0)
        not_reached = []
        if not self.stop:
            ran_when = {json.dumps(self.by_label[lab][1].get("when"), sort_keys=True)
                        for lab in self.seen if lab in self.by_label}
            # F438 try-out 50607538547 (20 Dec 2026): only steps AFTER the last step that ran are "not reached".
            # A conditional step before it did not run because its condition was false there (a "Done" tap while
            # the keyboard was down), even when the same condition ran elsewhere.
            ran_at = [k for k, st in enumerate(self.flow_steps) if st["label"] in self.seen]
            last_ran = max(ran_at) if ran_at else -1
            for k, st in enumerate(self.flow_steps):
                w = json.dumps(st.get("when"), sort_keys=True)
                if k > last_ran and st["label"] not in self.seen and w in ran_when:
                    not_reached.append(st)
        for f in self.faults:
            lines.append(f["text"])
            lines += [f"then failed after it: {t}" for t in f["then"]]
            lines += f["skipped"]
        if self.stop:
            tried = {self.by_label[lab][1].get("section") for lab in self.seen if lab in self.by_label}
            names = []
            for st in self.flow_steps:
                if st.get("section") not in tried and st.get("section_name") not in names:
                    names.append(st.get("section_name"))
            lines.append(self.stop["text"] + ("; sections not tried: " + ", ".join(names) if names else ""))
        for st in not_reached:
            lines.append(f"{st['label']}, line {st.get('line')}: not reached (the flow stopped before it)")
        n += len(not_reached)
        if n == 0 and not any(f.get("only_skipped") for f in self.faults):
            return "clean", lines
        word = "fault" if n == 1 else "faults"
        if counted:
            f = counted[0]
            return (f"{n} {word} found, first at step {f['short']} ({f['section_name']}), line {f['line']}", lines)
        if self.stop:
            return f"{n} {word} found, first at step {self.stop['kind']} (the flow stopped)", lines
        if not_reached:
            st = not_reached[0]
            return (f"{n} {word} found, first at step {short_of(st['label'])} ({st.get('section_name')}), "
                    f"line {st.get('line')}", lines)
        f = self.faults[0]
        return f"{max(n, 1)} fault found, first at step {f['short']} ({f['section_name']}), line {f['line']}", lines


# ---------- a whole run: an unsoftened flow judged strict (task 1.18 b) ----------

def strict_step(flow: str, kind: str, want: str, root: str) -> tuple[str, str]:
    """The flow file's line that holds the failed step: (its text, its line number); else (the command, "?")."""
    try:
        with open(os.path.join(root, flow), encoding="utf-8") as f:
            rows = f.read().splitlines()
    except OSError:
        rows = []
    keys = [k for k in (want, MARKS.sub("", want).strip()) if k]
    for key in keys:
        for n, row in enumerate(rows, 1):
            if key in row:
                return row.strip().lstrip("-").strip(), str(n)
    return kind or "a step", "?"


def judge_strict(flow: str, got: list, root: str) -> tuple[str, list[str], int]:
    """No depth-0 FAILED entry = "clean"; else 1 fault at the first one (the flow stopped there)."""
    for _, cmds in got:
        for i, c in enumerate(cmds):
            if _md(c).get("status") == "FAILED" and _depth(c) == 0:
                kids = [j for j in [i, *children(cmds, i)] if _md(cmds[j]).get("status") == "FAILED"]
                j = max(kids, key=lambda k: (_depth(cmds[k]), k))
                msg = (_md(cmds[j]).get("error") or {}).get("message", "")
                _, want, _ = parse_want(msg)
                text, line = strict_step(flow, _kind(c).replace("Command", ""), want, root)
                return (f"1 fault found, first at step {text} (strict), line {line}",
                        [f"{text}, line {line}: {want_text(msg)}"], 1)
    return "clean", [], 0


# ---------- the round ----------

def _load(p):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _stem(path: str) -> str:
    b = os.path.basename(path)
    m = re.match(r"commands-\((.+)\)\.json$", b)
    if m:
        return m.group(1)
    # the Android runner writes <part>/<time>/<flow>/commands.json: the folder names the flow (round 50424036934)
    return os.path.basename(os.path.dirname(path)) if b == "commands.json" else ""


def _info_only(rel: str) -> bool:
    """The runner's information-only checks (info-<name>: "never fails the run", run-device-qa.sh w_line_check)."""
    return any(part.startswith("info-") for part in rel.replace("\\", "/").split("/")[:-1])


def report(round_dir: str, manifest: dict, variants: dict | None = None, whole: bool = False,
           root: str = ROOT) -> dict:
    tried = list(manifest.get("tried") or [])
    mflows = manifest.get("flows") or {}
    by_label = {}
    for path, v in mflows.items():
        for st in v.get("steps") or []:
            by_label[st["label"]] = (path, st)
    top_labels = {p: {st["label"] for st in (mflows.get(p) or {}).get("steps") or []} for p in tried}

    files = sorted(glob.glob(os.path.join(round_dir, "**", "commands*.json"), recursive=True))
    groups: dict[tuple[str, str], list[tuple[str, list]]] = {}
    for p in files:
        if _info_only(os.path.relpath(p, round_dir)):
            continue
        cmds = _load(p)
        if not isinstance(cmds, list):
            continue
        labels = {wrapper_label(cmds, i) for i in range(len(cmds))} - {None}
        pr = profile_of(os.path.relpath(p, round_dir))
        stem = _stem(p)
        # Only flows of the result's own phone (owner, default: Android; big, small: iPhone): the Android and iPhone
        # copies of a flow share step labels (round 50423205277 credited Android results to the iPhone samples).
        own = [t for t in tried if pr == "phone" or is_ios(t) == (pr in ("big", "small"))]
        named = {t for t in own if os.path.splitext(os.path.basename(t))[0] == stem}
        flow = None
        if labels:
            # most shared labels first; a tie goes to the flow the result file is named after
            best = max(own, key=lambda t: (len(labels & top_labels.get(t, set())), t in named), default=None)
            if best and labels & top_labels.get(best, set()):
                flow = best
        if flow is None:
            flow = next((t for t in own if t in named), None)
            if flow is None:
                flow = ("apps/mobile/qa/" + stem + ".yaml") if stem else os.path.relpath(p, round_dir)
        groups.setdefault((flow, pr), []).append((p, cmds))

    seen_profiles = set()
    for dirpath, dirnames, _ in os.walk(round_dir):
        for d in dirnames + [os.path.basename(dirpath)]:
            pr = profile_of(d)
            if pr != "phone":
                seen_profiles.add(pr)
    seen_profiles |= {pr for (_, pr) in groups}
    android = sorted(p for p in seen_profiles if p in ("owner", "default", "phone")) or ["owner", "default"]
    iphone = sorted(p for p in seen_profiles if p in ("big", "small")) or ["big", "small"]

    verdicts, lines, records, pictures = {}, ["Try-out report: one line per flow and phone profile"], [], []
    keys = sorted(groups)
    for t in tried:
        for pr in (iphone if is_ios(t) else android):
            if (t, pr) not in groups:
                keys.append((t, pr))
    for flow, pr in sorted(set(keys)):
        lines.append("")
        if flow not in tried and whole:
            v, body, n = judge_strict(flow, groups.get((flow, pr)) or [], root)
            verdicts[(flow, pr)] = v
            lines.append(f"{flow} ({pr}): {v}")
            lines += body
            records.append({"test": flow, "kind": "android", "profile": pr, "verdict": v, "faults": n,
                            "first_step": "", "first_line": body[0] if body else ""})
            continue
        if flow not in tried:
            v = "not judged (not this branch's flow)"
            verdicts[(flow, pr)] = v
            lines.append(f"{flow} ({pr}): {v}")
            continue
        got = groups.get((flow, pr))
        if not got:
            v, body, judge = "not tried (machine)", [], None
        else:
            judge = Judge(flow, by_label, (mflows.get(flow) or {}).get("steps") or [], variants)
            for p, cmds in got:
                ctx = {"bases": [os.path.dirname(p), os.path.dirname(os.path.dirname(p))], "pictures": []}
                judge.read(cmds, ctx)
                pictures += [(os.path.join(os.path.dirname(p), s), n) for s, n in ctx["pictures"]]
            if judge.wrappers == 0:
                v, body = "not tried (report found no softened steps)", []
            else:
                v, body = judge.verdict_and_lines()
        verdicts[(flow, pr)] = v
        lines.append(f"{flow} ({pr}): {v}")
        lines += body
        first = ""
        if judge and judge.faults:
            first = judge.faults[0]["short"]
        records.append({"test": flow, "kind": "ios" if pr in ("big", "small") else "android", "profile": pr,
                        "verdict": v, "faults": int(v.split(" ", 1)[0]) if v[:1].isdigit() else 0,
                        "first_step": first, "first_line": body[0] if body else ""})
    return {"verdicts": verdicts, "lines": lines, "records": records, "pictures": pictures}


# ---------------------------------------------------------------- the code tests (task 2.7, design A2.5)
ANSI = re.compile(r"\x1b\[[0-9;]*m")
TSC_LINE = re.compile(r"^(?P<file>[^\s(][^(]*)\((?P<line>\d+),\d+\): error (?P<code>TS\d+): (?P<msg>.*)$")
TZ_NAMES = {"notz": "no TZ", "Asia_Kolkata": "Asia/Kolkata", "America_New_York": "America/New_York"}
ACTION = re.compile(r"^(?:\w*Error: )?(?P<act>(?:locator|page|frame|elementHandle|browserContext|request)\.\w+:.*)$")
XJ_FAILED = re.compile(r"^\[xj\] (?P<j>J\d+) step (?P<n>\d+) FAILED \((?P<what>.*?)\) after ")
XJ_BLOCKED = re.compile(r"^\[xj\] (?P<j>J\d+) step (?P<n>\d+) BLOCKED: (?P<why>.*)$")
XJ_SEEN = re.compile(r"^\[xj\] (?P<j>J\d+) step \d+ ")
MACHINE = "not tried (machine)"
CODE_KINDS = ("typecheck", "unit", "worker", "panel", "journey")


def _first(text: str) -> str:
    for line in ANSI.sub("", str(text or "")).splitlines():
        if line.strip():
            return line.strip()
    return ""


def _repo_rel(path: str) -> str:
    """/home/runner/work/ForgeAI/ForgeAI/apps/mobile/x.ts -> apps/mobile/x.ts (a path after the checkout's root)."""
    p = str(path or "").replace("\\", "/")
    for top in ("/apps/", "/deploy/", "/scripts/", "/packages/", "/supabase/"):
        i = p.find(top)
        if i >= 0:
            return p[i + 1:]
    return p


def _read_json(p: str):
    """A JSON file, or the JSON object after any lines a tool printed before it; None when there is none."""
    try:
        with open(p, encoding="utf-8", errors="replace") as f:
            text = f.read()
    except OSError:
        return None
    i = text.find("{")
    while i >= 0:
        try:
            return json.loads(text[i:])
        except ValueError:
            i = text.find("\n{", i + 1)
            i = i + 1 if i >= 0 else -1
    return None


def _tests_of(code_dir: str):
    """Every test found, in order: name -> {"kind", "items": [lines], "machine": bool}."""
    tests: dict[str, dict] = {}

    def get(name, kind):
        return tests.setdefault((kind, name), {"kind": kind, "items": [], "machine": False, "cases": {}})

    def files(pattern):
        return sorted(glob.glob(os.path.join(code_dir, "**", pattern), recursive=True))

    for p in files("tsc-*.txt"):
        app = "apps/" + os.path.basename(p)[4:-4]
        t = get(app, "typecheck")
        with open(p, encoding="utf-8", errors="replace") as f:
            text = f.read()
        errs = [m for m in (TSC_LINE.match(l.strip()) for l in text.splitlines()) if m]
        t["items"] += [f"{app}/{m['file']}:{m['line']}: {m['code']} {m['msg']}" for m in errs]
        if not errs and re.search(r"npm ERR!|command not found|: not found", text):
            t["machine"] = True
    for p in files("vitest-*.json"):
        tz = TZ_NAMES.get(os.path.basename(p)[7:-5], os.path.basename(p)[7:-5].replace("_", "/"))
        data = _read_json(p)
        if not isinstance(data, dict):
            get(os.path.relpath(p, code_dir).replace("\\", "/"), "unit")["machine"] = True
            continue
        for fr in data.get("testResults") or []:
            t = get(_repo_rel(fr.get("name")), "unit")
            failed = [a for a in fr.get("assertionResults") or [] if a.get("status") == "failed"]
            if not failed and fr.get("status") == "failed":
                t["cases"].setdefault(("the file did not load", _first(fr.get("message"))), []).append(tz)
            for a in failed:
                name = a.get("fullName") or a.get("title") or "?"
                t["cases"].setdefault((name, _first((a.get("failureMessages") or [""])[0])), []).append(tz)
    for p in files("*junit*.xml"):
        import xml.etree.ElementTree as ET
        try:
            root = ET.parse(p).getroot()
        except (ET.ParseError, OSError):
            get(os.path.relpath(p, code_dir).replace("\\", "/"), "worker")["machine"] = True
            continue
        for tc in root.iter("testcase"):
            name = _repo_rel(tc.get("file") or "") or tc.get("classname") or "node tests"
            t = get(name, "worker")
            for fl in list(tc.iter("failure")) + list(tc.iter("error")):
                t["items"].append(f"{tc.get('name')}: {_first(fl.get('message') or fl.text)}")
    for p in files("pw*.json"):
        data = _read_json(p)
        if not isinstance(data, dict) or "suites" not in data:
            get(os.path.relpath(p, code_dir).replace("\\", "/"), "panel")["machine"] = True
            continue

        root_dir = str((data.get("config") or {}).get("rootDir") or "").replace("\\", "/").rstrip("/")

        def spec_name(f):
            # Playwright names a spec file from its testDir; the record's test is the repo path (tryout_results keys it)
            return _repo_rel(f"{root_dir}/{f}" if root_dir and f and not f.startswith("/") else f)

        def walk(suite, path, spec_file):
            spec_file = suite.get("file") or spec_file
            title = suite.get("title") or ""
            here = path + ([title] if title and title != spec_file else [])
            for sp in suite.get("specs") or []:
                t = get(spec_name(sp.get("file") or spec_file), "panel")
                tname = " > ".join(here + [sp.get("title") or "?"])
                for test in sp.get("tests") or []:
                    for res in (test.get("results") or [])[-1:]:
                        for e in res.get("errors") or []:
                            lines = [l.strip() for l in ANSI.sub("", e.get("message") or "").splitlines() if l.strip()]
                            head = lines[0] if lines else "?"
                            act = ACTION.match(head)
                            if act:
                                t["items"].append(f"{tname}: stopped at {act['act']}")
                                continue
                            check = re.sub(r"^\w*Error: ", "", head)
                            msg = lines[1] if len(lines) > 1 else ""
                            t["items"].append(f"{tname}: {check}: {msg}" if msg else f"{tname}: {check}")
            for sub in suite.get("suites") or []:
                walk(sub, here, spec_file)

        for s in data.get("suites") or []:
            walk(s, [], s.get("file") or s.get("title") or "")
    for p in files("timeline.txt"):
        with open(p, encoding="utf-8", errors="replace") as f:
            for line in f:
                line = line.rstrip("\n")
                m = XJ_SEEN.match(line)
                if not m:
                    continue
                t = get(m["j"], "journey")
                fm = XJ_FAILED.match(line)
                bm = XJ_BLOCKED.match(line)
                if fm:
                    t["items"].append(f"{fm['j']} step {fm['n']} FAILED ({fm['what']})")
                elif bm:
                    t["items"].append(f"{bm['j']} step {bm['n']} BLOCKED: {bm['why']}")
    for p in files("not-tried.txt"):
        with open(p, encoding="utf-8", errors="replace") as f:
            for line in (l.strip() for l in f):
                kind, _, name = line.partition(" ")
                if kind in CODE_KINDS and name:
                    get(name.strip(), kind)["machine"] = True
    order = list(TZ_NAMES.values())

    def zones(tzs):
        return ", ".join(sorted(dict.fromkeys(tzs), key=lambda z: (order.index(z) if z in order else len(order), z)))

    for t in tests.values():
        t["items"] += [f"{name} ({zones(tzs)}): {msg}" if msg else f"{name} ({zones(tzs)})"
                       for (name, msg), tzs in t.pop("cases").items()]
    return tests


def code_report(code_dir: str) -> dict:
    """The "Code tests" part (design A2.5): one verdict per test, exactly "clean", "<N> failing" or "not tried
    (machine)", and one line per fault under it; records for the store with kind typecheck, unit, worker, panel or
    journey."""
    lines, records = ["Code tests"], []
    for (kind, name), t in _tests_of(code_dir).items():
        n = len(t["items"])
        v = MACHINE if t["machine"] and not n else (f"{n} failing" if n else "clean")
        lines.append("")
        lines.append(f"{'typecheck ' if kind == 'typecheck' else ''}{name}: {v}")
        lines += ["  " + i for i in t["items"]]
        records.append({"test": name, "kind": t["kind"], "profile": "", "verdict": v, "faults": n,
                        "first_step": "", "first_line": t["items"][0] if t["items"] else "", "lines": t["items"]})
    return {"lines": lines, "records": records}


CODE_SAMPLES = {"good.sample.ts": [], "bad.sample.ts": ["planted case one", "planted case two"],
                "good.sample.mjs": [], "bad.sample.mjs": ["planted check one", "planted check two"]}


def code_lane_check(records: list[dict]) -> list[str]:
    """Task 2.8 (d), A2.6: on a lane change each good code sample reads "clean"; bad.sample.ts reads "2 failing"
    naming both planted cases; bad.sample.mjs reads "2 failing" naming both planted checks in ONE test (the soft
    rewrite kept the test going). One line per sample that differs (empty = the code lane proved itself)."""
    errs = []
    for name, planted in CODE_SAMPLES.items():
        r = next((x for x in records if str(x.get("test", "")).replace("\\", "/").split("/")[-1] == name), None)
        want = "2 failing" if planted else "clean"
        if r is None:
            errs.append(f"lane check: {name}: no verdict, expected {want}")
            continue
        v = str(r.get("verdict", ""))
        if v != want:
            errs.append(f"lane check: {name}: read '{v}', expected {want}")
            continue
        lines = [str(l) for l in r.get("lines") or []]
        missing = [p for p in planted if not any(p in l for l in lines)]
        if missing:
            errs.append(f"lane check: {name}: does not name {', '.join(missing)}")
            continue
        if name.endswith(".mjs") and planted:
            tests = {l.split(": ", 1)[0] for l in lines if any(p in l for p in planted)}
            if len(tests) != 1:
                errs.append(f"lane check: {name}: the planted checks are in {len(tests)} tests, expected one")
    return errs


SAMPLE_EXPECT = {"good.yaml": "clean", "bad.yaml": "2 faults found"}
SAMPLE_PROFILES = {"apps/mobile/qa/tryout-samples/": ("owner", "default"),
                   ".maestro/ios/tryout-samples/": ("big", "small")}


def lane_check(records: list[dict]) -> list[str]:
    """Task 1.16 (b), A1.10: on a lane change each good sample reads "clean" and each bad one "2 faults found" (its 2
    planted faults), on every profile; returns one line per sample that differs (empty = the lane proved itself)."""
    got = {(r.get("test"), r.get("profile")): r for r in records}
    errs = []
    for base, profiles in SAMPLE_PROFILES.items():
        for pr in profiles:
            for name, want in SAMPLE_EXPECT.items():
                r = got.get((base + name, pr))
                if r is None:
                    errs.append(f"lane check: {base}{name} ({pr}): no verdict, expected {want}")
                    continue
                v = str(r.get("verdict", ""))
                ok = v == "clean" if want == "clean" else (v.startswith(want) and int(r.get("faults") or 0) == 2)
                if not ok:
                    errs.append(f"lane check: {base}{name} ({pr}): read '{v}', expected {want}")
    return errs


def verdict_only(round_dir: str) -> str:
    """Stage 1 (task 1.18 b): `clean=true` only when every judged flow verdict of every profile reads "clean";
    "not tried (machine)" and no judged verdict at all are false. A flow the branch did not try is not judged.
    The lane samples (tryout-samples/) are left to the lane check (--lane): a branch made from a lane change carries
    them into every round, and bad.yaml's planted faults must not keep stage 2 from running ("## Open from build"
    (14)). A round whose only tried flows are samples is clean; no manifest at all is false."""
    m = merged_manifest(round_dir)
    if not m["tried"]:
        return "clean=false"
    own = [t for t in m["tried"] if "/tryout-samples/" not in t]
    if not own:
        return "clean=true"
    vs = [v for (flow, _), v in report(round_dir, m)["verdicts"].items() if flow in own]
    return "clean=true" if vs and all(v == "clean" for v in vs) else "clean=false"


def merged_manifest(round_dir: str) -> dict:
    """Every call's tryout-manifest.json under the round (Android owner, default, iPhone) as one: tried and flows."""
    out = {"tried": [], "flows": {}}
    for p in sorted(glob.glob(os.path.join(round_dir, "**", "tryout-manifest.json"), recursive=True)):
        m = _load(p)
        if not isinstance(m, dict):
            continue
        out["tried"] += [t for t in m.get("tried") or [] if t not in out["tried"]]
        for k, v in (m.get("flows") or {}).items():
            out["flows"].setdefault(k, v)
    return out


def main(argv: list[str]) -> int:
    args = argv[1:]

    def opt(name):
        return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else None

    vals = {opt(n) for n in ("--manifest", "--variants", "--summary", "--json", "--pictures", "--jobs",
                             "--verdict-only", "--code")}
    dirs = [a for a in args if not a.startswith("--") and a not in vals]
    if opt("--verdict-only"):
        print(verdict_only(opt("--verdict-only")))
        return 0
    if not dirs and not opt("--code"):
        print(__doc__.split("\n\n")[1])
        return 2
    if dirs:
        rd = dirs[0]
        manifest = _load(opt("--manifest")) if opt("--manifest") else merged_manifest(rd)
        if not isinstance(manifest, dict):
            manifest = {"tried": [], "flows": {}}
        variants = _load(opt("--variants")) if opt("--variants") else None
        out = report(rd, manifest, variants, whole="--whole" in args)
    else:
        out = {"lines": [], "records": [], "pictures": [], "verdicts": {}}
    code_errs = []
    if opt("--code"):
        code = code_report(opt("--code"))
        out["lines"] += ([""] if out["lines"] else []) + code["lines"]
        out["records"] += code["records"]
        if "--lane" in args:
            code_errs = code_lane_check(code["records"])
    text = "\n".join(out["lines"]) + "\n"
    print(text)
    warn, waits = wait_lines(read_jobs(opt("--jobs")))
    for w in warn:
        print(w)
    if opt("--summary"):
        with open(opt("--summary"), "a", encoding="utf-8") as f:
            f.write("```\n" + text + "```\n" + "".join(w + "\n" for w in waits))
    if opt("--json"):
        with open(opt("--json"), "w", encoding="utf-8") as f:
            json.dump(out["records"], f, indent=1)
    if opt("--pictures"):
        os.makedirs(opt("--pictures"), exist_ok=True)
        for src, name in out["pictures"]:
            if os.path.isfile(src):
                shutil.copy2(src, os.path.join(opt("--pictures"), name))
    if "--lane" in args:
        errs = (lane_check(out["records"]) if dirs else []) + code_errs
        for e in errs:
            print("::error::" + e)
        if opt("--summary"):
            with open(opt("--summary"), "a", encoding="utf-8") as f:
                f.write("".join(e + "\n" for e in errs) or "lane check: every sample read as expected\n")
        if errs:
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
