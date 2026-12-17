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
  - large-text parts are retired (owner 13 Dec 2026: "No large text test"): never asked for.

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


def area_parts(area, cfg, pmap):
    """PURE. Every part that runs any flow of this area (the 'whole part for that area')."""
    globs = cfg["areas"][area].get("flows", [])
    out = set()
    for f, ps in pmap.items():
        if _match(f[:-5] if f.endswith(".yaml") else f, globs):
            out |= set(ps)
    return out - RETIRED_PARTS


def decide(files, cfg, rep, pmap, app_json_patch=None, journeys_hit=None):
    """PURE. The release scope for these changed files.
    rep = flows_to_check.report(...) for them; pmap = flows_to_check.part_map(); app_json_patch = the app.json diff.
    Returns {"whole": [reasons], "parts": [...], "areas": [...], "protected": [...], "journeys": [reasons],
             "ios_whole": [reasons], "ios": [...], "flows": [...]}"""
    whole, areas, journeys, ios_whole = [], set(), list(journeys_hit or []), []
    for path in files:
        if path == APP_JSON:
            if version_only(app_json_patch):
                continue
            whole.append(f"{APP_JSON} changes more than its version line (plugins, permissions, settings)")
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
    protected = sorted(a for a in areas if cfg["areas"][a].get("protected"))
    for a in protected:
        ap = area_parts(a, cfg, pmap)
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
            "journeys": journeys, "ios_whole": ios_whole, "ios": list(rep.get("ios", [])), "flows": sorted(hits)}


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


def scope(base, head):
    """The release scope of base..head from git (the release job checks out the whole history)."""
    sys.path.insert(0, HERE)
    import flows_to_check as ftc
    files = ftc.changed_files(base, head)
    if not files and git("rev-parse", base).strip() != git("rev-parse", head).strip():
        return {"whole": [f"could not list the files changed between {base[:12]} and {head[:12]}"], "parts": [],
                "areas": [], "protected": [], "journeys": ["unknown change"], "ios_whole": ["unknown change"],
                "ios": [], "flows": []}
    rep = ftc.report(base, head, files)
    rep["ios_missing"] = sorted(f for f in rep["flows"] if f.startswith("ios-") and not any(
        ftc.ios_trial_name(g) for g in [f, *sorted(ftc.callers_of(f))]))
    jm = ftc.journeys_reached(rep["files"], rep["flows"])
    jhit = [f"journey {j}: {'; '.join(w[:2])}" for j, w in sorted(jm.items())]
    patch = git("diff", f"{base}..{head}", "--", APP_JSON) if APP_JSON in files else None
    return decide(files, load_areas(), rep, ftc.part_map(), patch, jhit)


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    head = argv[2] if len(argv) > 2 else "HEAD"
    print(json.dumps(scope(argv[1], head), indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
