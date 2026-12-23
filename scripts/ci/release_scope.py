#!/usr/bin/env python3
"""What a release must re-test after its nightly-green commit (R-1050, owner 13 Dec 2026).

Owner answers (13 Dec 2026, "Yes, build it"): (1) release from the last NIGHTLY-GREEN commit plus tests for the changes
after it; (2) a red nightly blocks the next release until fixed; (3) a flaky test in money, login, member data or
workout logging retries once on a fresh phone, then blocks.

This file decides, for base (the nightly-green commit) .. head (the release commit), what the release's partial runs
must cover, using the area map scripts/ci/release_areas.json. Strict on purpose (plan review A1, A2, A6):
  - a file on the whole_run list (native code, packages, build config, database, services, engine, server) or ANY
    shipped file the map does not name = the WHOLE run for that phone (no shortcut);
  - flows_to_check.py's "common file" drop (a file whose words are on >35% of flows), a flow no part runs and an
    iPhone flow with no iPhone trial name each = the whole run (never just a printed line);
  - a protected area touched (money, login, member data, workout logging, notifications, watch sync, app upgrade)
    adds EVERY part that runs any flow of that area, not just the flows whose words changed;
  - large-text parts are retired (owner 13 Dec 2026: "No large text test"): never asked for;
  - the test runner (apps/mobile/qa/run-device-qa.sh) asks only for the parts its changed lines belong to, and never
    for a journeys or iPhone run; changed shared lines = the whole run (R-1069 D15, owner 17 Dec 2026).

  python3 scripts/ci/release_scope.py <base> [<head>]        prints the decision as JSON
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_release_scope.py' (cases live in test_phone_gate.py)
"""
from __future__ import annotations

import fnmatch
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
AREAS_PATH = os.path.join(HERE, "release_areas.json")
QA_DIR = "apps/mobile/qa/"
IOS_DIR = ".maestro/ios/"
APP_JSON = "apps/mobile/app.json"
WHATS_NEW = "apps/mobile/src/lib/whatsNew.ts"
VERSION_LINE = re.compile(r'^\s*"version"\s*:\s*"[^"]*"\s*,?\s*$')
# Owner 13 Dec 2026: no large-text tests. A part retired here is never asked for, even while the runner still has it.
RETIRED_PARTS = {"p7", "p7big", "p7nav3"}
# Files that never reach the phone app or the server (notes, unit tests, CI scripts, test-only folders).
NOT_SHIPPED_DIRS = ("docs/", "apps/mobile/test/", "scripts/", "apps/dashboard/e2e-live/", "apps/dashboard/e2e/",
                    "apps/dashboard/test/", "apps/hq/", "deploy/hq/", ".github/", "marketing/", "branding/", "tools/",
                    "openspec/")  # R-1076: plans are never shipped
# R-1076: notes and plans are sorted before the whole-run list, whose "*/wear/*" also matches a note or a plan about
# the watch. Every ci_scope.PAPER_DIRS folder is here (test_phone_gate.PlansArePaperwork).
NOTES_AND_PLANS = ("docs/", "notes/", "openspec/")
NOT_SHIPPED_FILES = {"PROGRESS.md", "CONTEXT.md", "CLAUDE.md", "README.md", "eslint.config.mjs"}


def load_areas(path=AREAS_PATH):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _match(name, globs):
    return any(fnmatch.fnmatchcase(name, g) for g in globs)


def flow_area(flow, cfg):
    """PURE. The first area whose flow globs match this flow file (protected areas first), or None."""
    base = flow.rsplit("/", 1)[-1]
    stem = base[:-5] if base.endswith(".yaml") else base
    areas = sorted(cfg["areas"].items(), key=lambda kv: not kv[1].get("protected"))
    for name, a in areas:
        if _match(stem, a.get("flows", [])):
            return name
    return None


def is_protected_flow(flow, cfg):
    """PURE. Plan review A6: a flow is protected when it matches a protected area, or the always-protected list
    (TF-091/092 verify, TF-059 sell membership, TF-084 iPhone rest alert), or NO area at all."""
    base = flow.rsplit("/", 1)[-1]
    stem = base[:-5] if base.endswith(".yaml") else base
    if _match(stem, cfg.get("protected_flows_always", [])):
        return True
    area = flow_area(flow, cfg)
    return area is None or bool(cfg["areas"][area].get("protected"))


def classify(path, cfg):
    """PURE. ('whole', why) | ('area', name) | ('flow', None) | ('ios', None) | ('skip', why) for one changed file."""
    if path.startswith(NOTES_AND_PLANS):
        return "skip", "not shipped (notes or plans)"
    if path.startswith("supabase/tests/") or (path.startswith("deploy/") and re.search(r"\.test\.m?js$", path)):
        return "skip", "not shipped (a test of the server code)"
    if _match(path, cfg["whole_run"]):
        return "whole", f"{path} is shared or native code (the whole-run list)"
    if path.startswith(QA_DIR) and path.endswith(".yaml"):
        return "flow", None
    if path.startswith(IOS_DIR):
        return "ios", None
    if path in NOT_SHIPPED_FILES or path.startswith(NOT_SHIPPED_DIRS) or path.endswith(".md"):
        return "skip", "not shipped"
    for name, a in cfg["areas"].items():
        if _match(path, a.get("paths", [])):
            return "area", name
    if path.startswith(QA_DIR):
        return "whole", f"{path} is a phone-test file that is not a flow (runner, script or sample data)"
    return "whole", f"{path} is not on the area map (scripts/ci/release_areas.json)"


def version_only(patch):
    """PURE. True when every changed line of an app.json diff is its "version" line."""
    changed = [l[1:] for l in (patch or "").splitlines()
               if l[:1] in "+-" and not l.startswith("+++") and not l.startswith("---")]
    return bool(changed) and all(VERSION_LINE.match(l) for l in changed)


# ------------------------------------------------------------------ R-1069 D15: a runner edit re-runs only its parts
# Owner, 17 Dec 2026: "if it keeps changing the test runner ... we are back into the full runs again and again. So
# let's ensure that's not happening." apps/mobile/qa/run-device-qa.sh changed 31 times from 10 to 17 Dec 2026, mostly
# to add or change one test part. Only qa-device.yml runs it (the journeys run run-journeys.sh, the iPhone ios.yml),
# so a runner edit never asks for a journeys or iPhone run. Each changed line of the base..head diff is placed in the
# runner it belongs to (the base runner for a removed line, the head runner for an added line), read together with
# the file the runner sources (uat-wp4b.sh), the same way flows_to_check.part_map reads them:
#   - a blank or comment line changes nothing;
#   - a line inside a function or a part block that only calls one part (`part_u344`, `upart u1023 part_u1023`
#     inside the uat chain) is that part's;
#   - a line of a top-level `if qa_runs X` block (to its `fi`) or a top-level line that starts `qa_runs X ` belongs
#     to the parts that line runs ("! qa_runs uat" excludes uat);
#   - a line of function part_<p>() is part <p>'s; a line of any other function belongs to every part whose code
#     calls that function (followed through the functions that call it); a function nothing calls by name is shared
#     (only a name built at run time could reach it);
#   - a line of a part list (OLD_PARTS, UAT_PARTS, GATE_PARTS, ALONE_PARTS) that only ADDS names, the old names
#     still there in the same order, belongs to the added parts (a new test part);
#   - every other line is shared: start-up, install, waits, start-state reset, a part list that lost or moved a
#     name, a top-level line outside every part, a function more than RUNNER_PARTS_MAX parts call. Shared = the
#     whole round, naming the shared lines;
#   - a part's START line (`if qa_runs X`, a top-level `qa_runs X ...` line) that is removed or changed is shared: a
#     deleted block or a new condition can stop the part from running while every run stays green, and only a whole
#     round's own part check shows it (A3, critic round 2); an ADDED start line of parts the base runner did not have
#     is those new parts' own;
#   - "uat" (the opt-in chain: uatc and then every u-part, hours) is never asked for: part_uat, part_uat_core and
#     the helpers only they call are "uatc", the chain itself, as a whole round runs it (B1, critic round 2);
#   - a runner diff or text that git did not give (an error) is shared (B4, critic round 2);
#   - lines are counted as git counts them, at "\n" only: the runner has a literal carriage return inside
#     `tr -d '<CR>'` on 5 lines, and Python's line splitting or git's output read as text split there too, which put
#     every later changed line one line off per CR (replay of 9a76c3528, 17 Dec 2026: u458 named, never touched).
# Only run-device-qa.sh is read this way: an edit of the file it sources (uat-wp4b.sh, apps/mobile/qa/*.sh in
# release_areas.json) still asks for a whole round, a journeys run and an iPhone run, as before (C1, critic round 2).
RUNNER = "apps/mobile/qa/run-device-qa.sh"
RUNNER_SOURCED = "apps/mobile/qa/uat-wp4b.sh"  # sourced by the runner (". "$QA_DIR/uat-wp4b.sh"): one program
RUNNER_PARTS_MAX = 12  # a function more parts than this call is shared code (upart, adb, the feel_ helpers)
PART_LISTS = ("OLD_PARTS", "UAT_PARTS", "GATE_PARTS", "ALONE_PARTS")
HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")
FUNC_START = re.compile(r"^(\w+)\(\)\s*\{(.*)$")
RUNS_NAME = re.compile(r"(?<!! )\bqa_runs (\w+)")  # the parts a line runs; "! qa_runs uat" excludes uat
LIST_LINE = re.compile(r'^(%s)="([^"]*)"' % "|".join(PART_LISTS), re.M)
START_LINE = re.compile(r"^(?:if )?qa_runs \w+")  # a part's start line (A3)
CALL_LINE = re.compile(r"^\s*(?:upart\s+(\w+)(?:\s+part_\w+)?|part_(\w+))\s*(?:\|\|\s*true)?\s*;?\s*$")
WORD = re.compile(r"[A-Za-z_]\w*")


def git_raw(*args):
    """git's output as git wrote it (no newline translation, see _lines); "" when git fails (B4: then shared)."""
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True)
    return r.stdout.decode("utf-8", errors="replace") if r.returncode == 0 else ""


def _lines(text):
    """PURE. The lines as git numbers them: split at "\n" only (a lone CR is not a line break for git)."""
    out = (text or "").split("\n")
    if out and out[-1] == "":
        out.pop()
    return out


def _one(p):
    """B1: the uat chain is asked for as "uatc" (the chain itself), never as "uat" (the chain and every u-part)."""
    return "uatc" if p == "uat" else p


def runner_regions(text):
    """PURE. One entry per line (index 0 = line 1): ("part", (p, ...)) | ("list", name) | ("free", None) |
    ("fn", name). A function runs from `name() {` at the line start to the next `}` at the line start; a top-level
    `if qa_runs X` block runs to the next `fi` at the line start (flows_to_check.part_map reads them the same way)."""
    out, fn, part = [], None, None
    for ln in _lines(text):
        if fn is not None:
            out.append(("fn", fn))
            if re.match(r"^\}", ln):
                fn = None
            continue
        m = FUNC_START.match(ln)
        if m:
            out.append(("fn", m.group(1)))
            if not m.group(2).rstrip().endswith("}"):
                fn = m.group(1)
            continue
        if part is not None:
            out.append(("part", part))
            if re.match(r"^fi\b", ln):
                part = None
            continue
        if re.match(r"^if qa_runs \w+", ln):
            part = tuple(RUNS_NAME.findall(ln))
            out.append(("part", part))
            if re.search(r";\s*fi\s*$", ln):
                part = None
            continue
        if re.match(r"^qa_runs \w+ ", ln):
            out.append(("part", tuple(RUNS_NAME.findall(ln))))
            continue
        m = LIST_LINE.match(ln)
        out.append(("list", m.group(1)) if m else ("free", None))
    return out


def runner_part_names(text):
    """PURE. Every part name the runner knows: its part lists and every `upart <name>` call (lower case)."""
    names = set()
    for m in LIST_LINE.finditer(text or ""):
        names |= set(m.group(2).split())
    names |= set(re.findall(r"\bupart (\w+)", text or ""))
    return {n.lower() for n in names}


def _list_of(text, name):
    m = re.search(r'^%s="([^"]*)"' % name, text or "", re.M)
    return m.group(1).split() if m else []


def _added_only(old, new):
    """PURE. The names `new` adds when it keeps every name of `old` in the same order, else None."""
    it = iter(new)
    if not all(any(n == o for n in it) for o in old):
        return None
    return [n for n in new if n not in old]


class _RunnerSide:
    """The runner (and the file it sources) at one commit: its lines, regions and who calls each function."""

    def __init__(self, text, sourced):
        self.lines = _lines(text) + _lines(sourced)
        self.regions = runner_regions(text) + runner_regions(sourced)
        self.names = runner_part_names((text or "") + "\n" + (sourced or ""))
        funcs = {w for k, w in self.regions if k == "fn"}
        self.sites, self.memo = {}, {}
        for i, ln in enumerate(self.lines):
            if ln.lstrip().startswith("#"):
                continue
            k, w = self.regions[i]
            for word in set(WORD.findall(ln)):
                if word in funcs and not (k == "fn" and w == word):
                    self.sites.setdefault(word, []).append(i)

    def call_part(self, line):
        m = CALL_LINE.match(line)
        q = (m.group(1) or m.group(2)).lower() if m else None
        return q if q in self.names else None

    def fn_parts(self, f, path=()):
        """The parts whose code reaches function f, or None when shared code reaches it (or nothing names it)."""
        if f.startswith("part_") and f[5:].lower() in self.names:
            return {_one(f[5:].lower())}
        if f in self.memo:
            return self.memo[f]
        if f in path or not self.sites.get(f):
            return None
        out = set()
        for i in self.sites[f]:
            k, w = self.regions[i]
            q = self.call_part(self.lines[i]) if k in ("fn", "part") else None
            if q:
                out.add(_one(q))
            elif k == "part":
                out |= {_one(p.lower()) for p in w}
            elif k == "fn":
                r = self.fn_parts(w, path + (f,))
                if r is None:
                    out = None
                    break
                out |= r
            else:
                out = None
                break
        if out is not None and len(out) > RUNNER_PARTS_MAX:
            out = None
        self.memo[f] = out
        return out


def runner_scope(patch, old_text, new_text, old_sourced="", new_sourced=""):
    """PURE. {"parts": set, "shared": [why], "part_only": n, "shared_n": n, "comments": n} for the -U0 diff of the
    runner between two commits (`patch`), the runner's text at each end and the sourced file's text at each end.
    A changed place (a diff hunk) is shared when one changed line in it is shared; part-only when its changed lines
    belong to named parts; comments when every changed line is blank or a comment."""
    old, new = _RunnerSide(old_text, old_sourced), _RunnerSide(new_text, new_sourced)
    n_old, n_new = len(_lines(old_text)), len(_lines(new_text))
    out = {"parts": set(), "shared": [], "part_only": 0, "shared_n": 0, "comments": 0}
    lists_done = set()
    born = new.names - old.names  # parts the base runner did not have

    def owner(side, n, i):
        """('skip', None) | ('parts', [p]) | ('shared', why) for runner line i (0-based) of one side."""
        if i >= n:
            return "shared", f"line {i + 1}: past the end of the runner"
        text = side.lines[i]
        if not text.strip() or text.lstrip().startswith("#"):
            return "skip", None
        kind, what = side.regions[i]
        if kind == "part" and START_LINE.match(text):
            names = {p.lower() for p in what}
            if side is old or not names or not names <= born:
                return "shared", f"line {i + 1}: a part's start line ({text.strip()[:60]}): only a whole round shows " \
                                 "that part still runs"
            return "parts", sorted(names)
        q = side.call_part(text) if kind in ("fn", "part") else None
        if q:
            return "parts", [_one(q)]
        if kind == "part":
            return "parts", [_one(p.lower()) for p in what]
        if kind == "fn":
            r = side.fn_parts(what)
            if r is not None:
                return "parts", sorted(r)
            return "shared", f"line {i + 1} in function {what}() (shared: start-up, waits or a helper many parts use)"
        if kind == "list":
            if what in lists_done:
                return "parts", []
            lists_done.add(what)
            added = _added_only(_list_of(old_text, what), _list_of(new_text, what))
            if added is not None:
                return "parts", [p.lower() for p in added]
            return "shared", f"the part list {what} lost or moved a name"
        return "shared", f"line {i + 1} at the top level: {text.strip()[:80]}"

    hunks = 0
    for ln in (patch or "").split("\n"):
        m = HUNK.match(ln)
        if not m:
            continue
        hunks += 1
        a, b = int(m.group(1)), int(m.group(2) if m.group(2) is not None else 1)
        c, d = int(m.group(3)), int(m.group(4) if m.group(4) is not None else 1)
        kinds = [owner(old, n_old, a - 1 + k) for k in range(b)] + [owner(new, n_new, c - 1 + k) for k in range(d)]
        shared = [w for k, w in kinds if k == "shared"]
        if shared:
            out["shared_n"] += 1
            out["shared"] += [s for s in shared if s not in out["shared"]]
        elif any(k == "parts" for k, _ in kinds):
            out["part_only"] += 1
            out["parts"] |= {p for k, w in kinds if k == "parts" for p in w}
        else:
            out["comments"] += 1
    if not hunks or not (old_text or "").strip() or not (new_text or "").strip():
        out["shared_n"] += 1  # B4: git gave no diff or no runner text (an error): only a whole round is safe
        out["shared"].append("the runner's diff or text could not be read from git")
    return out


def area_parts(area, cfg, pmap):
    """PURE. Every part that runs any flow of this area (the 'whole part for that area')."""
    globs = cfg["areas"][area].get("flows", [])
    out = set()
    for f, ps in pmap.items():
        if _match(f[:-5] if f.endswith(".yaml") else f, globs):
            out |= set(ps)
    return out - RETIRED_PARTS


def decide(files, cfg, rep, pmap, app_json_patch=None, journeys_hit=None, runner=None):
    """PURE. The release scope for these changed files.
    rep = flows_to_check.report(...) for them; pmap = flows_to_check.part_map(); app_json_patch = the app.json diff.
    Returns {"whole": [reasons], "parts": [...], "areas": [...], "protected": [...], "journeys": [reasons],
             "ios_whole": [reasons], "ios": [...], "flows": [...], "runner": runner_scope(...) or None}
    runner = runner_scope() of the test runner's diff (R-1069 D15); None = the runner counts as a whole-run file."""
    whole, areas, journeys, ios_whole = [], set(), list(journeys_hit or []), []
    for path in files:
        if path == APP_JSON:
            if version_only(app_json_patch):
                continue
            whole.append(f"{APP_JSON} changes more than its version line (plugins, permissions, settings)")
            continue
        if path == RUNNER and runner is not None:
            if runner["shared"]:
                whole.append(f"{RUNNER} changed shared lines: " + "; ".join(runner["shared"][:3]))
            continue
        kind, what = classify(path, cfg)
        if kind == "whole":
            whole.append(what)
            journeys.append(what)
            ios_whole.append(what)
        elif kind == "area":
            areas.add(what)
            a = cfg["areas"][what]
            if a.get("journeys"):
                journeys.append(f"{path} is in the admin app the journeys drive")
        elif kind == "flow" and _match(path.rsplit("/", 1)[-1], ["xj*", "run-journeys*"]):
            journeys.append(f"{path} is a journey flow")
    # Plan review A2: what flows_to_check only used to print now asks for the whole run.
    for b in rep.get("broad", []):
        whole.append(f"common file: {b} (its words are on most screens)")
    for f in rep.get("unmapped", []):
        whole.append(f"flow {f} uses what changed but no part runs it")
    hits = rep.get("flows", {})
    for f in rep.get("ios_missing", []):
        ios_whole.append(f"iPhone flow {f} uses what changed but no iPhone trial name runs it")
    parts = set(rep.get("parts", [])) - RETIRED_PARTS
    if runner is not None:
        parts |= set(runner["parts"]) - RETIRED_PARTS
    protected = sorted(a for a in areas if cfg["areas"][a].get("protected"))
    ios = set(rep.get("ios", []))
    for a in protected:
        # An area may also name parts and iPhone checks that its flow globs cannot reach (the server area).
        ios |= set(cfg["areas"][a].get("ios", []))
        ap = area_parts(a, cfg, pmap) | set(cfg["areas"][a].get("parts", []))
        if not ap:
            whole.append(f"protected area {a} changed and no part runs its flows")
        parts |= ap
    # A protected flow reached through words also brings its whole area.
    for f in hits:
        area = flow_area(f, cfg)
        if area and cfg["areas"][area].get("protected") and area not in protected:
            protected.append(area)
            parts |= area_parts(area, cfg, pmap)
    return {"whole": whole, "parts": sorted(parts), "areas": sorted(areas), "protected": sorted(set(protected)),
            "journeys": journeys, "ios_whole": ios_whole, "ios": sorted(ios), "flows": sorted(hits),
            "runner": dict(runner, parts=sorted(runner["parts"])) if runner is not None else None}


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


_RUNS = {}  # flow -> its parts, read once


def in_round(parts, own=False):
    """The same parts under the names a whole round prints. The long chain "uatc" runs u15, ugym and u336 inside itself,
    so uatc stands for a part whose every test it runs. A part that no round runs (ALONE_PARTS, lab parts) is left out of
    the touched parts, or each release asks for it again; own=True keeps it: a release item's own test must be green."""
    import flows_to_check as ftc
    import qa_shards
    whole, out = qa_shards.whole_round_parts(), set()
    if not _RUNS:
        _RUNS.update(ftc.part_map())
    for p in parts:
        mine = [ps for f, ps in _RUNS.items() if p in ps and not f.startswith("sub-")]
        if p in whole:
            out.add(p)
        elif mine and all("uatc" in ps for ps in mine):
            out.add("uatc")
        elif own:
            out.add(p)
    return out


def scope(base, head):
    """The release scope of base..head from git (the release job checks out the whole history)."""
    sys.path.insert(0, HERE)
    import flows_to_check as ftc
    files = ftc.changed_files(base, head)
    if not files and git("rev-parse", base).strip() != git("rev-parse", head).strip():
        return {"whole": [f"could not list the files changed between {base[:12]} and {head[:12]}"], "parts": [],
                "areas": [], "protected": [], "journeys": ["unknown change"], "ios_whole": ["unknown change"],
                "ios": [], "flows": []}
    # R-1099 D6: What's new and the version line touch no test part (the update-proof job covers updates), and part uat
    # (the whole old set in one part) is never asked for: every flow it runs has a part of its own.
    patch = git("diff", f"{base}..{head}", "--", APP_JSON) if APP_JSON in files else None
    files = [f for f in files if f != WHATS_NEW and not (f == APP_JSON and version_only(patch))]
    rep = ftc.report(base, head, files)
    rep["parts"] = [p for p in rep.get("parts", []) if p != "uat"]
    pmap = {f: ps - {"uat"} for f, ps in ftc.part_map().items()}
    rep["ios_missing"] = sorted(f for f in rep["flows"] if f.startswith("ios-") and not any(
        ftc.ios_trial_name(g) for g in [f, *sorted(ftc.callers_of(f))]))
    jm = ftc.journeys_reached(rep["files"], rep["flows"])
    jhit = [f"journey {j}: {'; '.join(w[:2])}" for j, w in sorted(jm.items())]
    runner = None
    if RUNNER in files:
        runner = runner_scope(git_raw("diff", "-U0", f"{base}..{head}", "--", RUNNER),
                              git_raw("show", f"{base}:{RUNNER}"), git_raw("show", f"{head}:{RUNNER}"),
                              git_raw("show", f"{base}:{RUNNER_SOURCED}"), git_raw("show", f"{head}:{RUNNER_SOURCED}"))
    return decide(files, load_areas(), rep, pmap, patch, jhit, runner)


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    head = argv[2] if len(argv) > 2 else "HEAD"
    print(json.dumps(scope(argv[1], head), indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
