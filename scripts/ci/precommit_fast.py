#!/usr/bin/env python3
"""Fast checks before each commit (R-898 fix 5, owner 4 Dec 2026: "optimize everything").

About a third of the red build checks before v0.81.0 were card-format or lint mistakes that a few seconds on the
laptop would have caught, each costing a cloud round. This runs, on the STAGED files only, the pure-python checks
ci.yml runs, and the slow ones only on what changed:

  - every staged card (docs/changes/R-*.json): valid JSON, id = file name, card_check.card_problems;
  - staged phone-test flows (apps/mobile/qa/*.yaml): they parse (pyyaml), and flow_scroll_lint's bare-check count
    of each staged flow is not above its baseline (only those flows; ci.yml still runs the whole lint);
  - staged phone-test runners or app code that sets alarms: alarm_wait_lint.py (under a second);
  - staged browser tests (apps/dashboard/e2e*, deploy/**.test.mjs, *.spec.*): e2e_lint.py.

Nothing runs when nothing relevant is staged. Exit 1 = a problem (each printed with its fix), 0 = clean.
The main chat's PreToolUse hook on `git commit` runs it (see the R-898 card for the line).

Run: python scripts/ci/precommit_fast.py [--all-cards] [files ...]   (files: judge these instead of the staged set)
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_release_speed.py'
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

CARD = re.compile(r"^docs/changes/(R-\d+)\.json$")
FLOW = re.compile(r"^apps/mobile/qa/[^/]+\.yaml$")
ALARM = re.compile(r"^(apps/mobile/qa/.*\.sh|apps/mobile/modules/.*\.kt)$")
E2E = re.compile(r"(^apps/dashboard/e2e|\.spec\.[cm]?[jt]s$|\.test\.mjs$)")


def staged():
    r = subprocess.run(["git", "diff", "--cached", "--name-only", "--diff-filter=ACMR"], cwd=ROOT,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    return [l for l in r.stdout.splitlines() if l.strip()]


def plan(files):
    """PURE. Which checks the given files need: {"cards": [...], "flows": [...], "alarm": bool, "e2e": bool}."""
    return {"cards": [f for f in files if CARD.match(f)], "flows": [f for f in files if FLOW.match(f)],
            "alarm": any(ALARM.match(f) for f in files), "e2e": any(E2E.search(f) for f in files)}


def card_file_problems(path, text, root=ROOT):
    """PURE except the design-note / gate-file look-ups. Problems of one card file's text."""
    import card_check as cc
    name = os.path.splitext(os.path.basename(path))[0]
    try:
        c = json.loads(text)
    except ValueError as e:
        return [f"{name}.json: not valid JSON ({e})"]
    out = []
    if not isinstance(c, dict) or c.get("id") != name:
        out.append(f"{name}.json: id inside is {c.get('id') if isinstance(c, dict) else None!r}, must be {name!r}")
    return out + cc.card_problems(c, root)


def cached_words(fl, conf, app_staged):
    """flow_scroll_lint.scrolling_words (about 20 s: it reads every screen's source), cached under the git folder
    by the committed app tree and the screens file; never cached when app files are staged with the flows."""
    import hashlib
    tree = subprocess.run(["git", "rev-parse", "HEAD:apps/mobile"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    # R-930: the lint's own code is in the key too, so a change to how it reads words never serves an old list
    key = hashlib.sha1((tree + fl.SCREENS.read_text(encoding="utf-8")
                        + open(fl.__file__, encoding="utf-8").read()).encode()).hexdigest()
    common = subprocess.run(["git", "rev-parse", "--git-common-dir"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    path = os.path.join(common if os.path.isabs(common) else os.path.join(ROOT, common), "precommit-scroll-words.json")
    if tree and not app_staged:
        try:
            with open(path, encoding="utf-8") as f:
                d = json.load(f)
            if d.get("key") == key:
                return set(d["words"]), set(d["ids"])
        except (OSError, ValueError, KeyError):
            pass  # quiet: no cache yet; computed below
    words, ids = fl.scrolling_words(conf)
    if tree and not app_staged:
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"key": key, "words": sorted(words), "ids": sorted(ids)}, f)
    return words, ids


def flow_problems(paths, app_staged=False):
    out = []
    try:
        import yaml
    except ImportError:
        yaml = None
    for p in paths:
        full = os.path.join(ROOT, p)
        if yaml is not None:
            try:
                with open(full, encoding="utf-8") as f:
                    list(yaml.safe_load_all(f))
            except Exception as e:  # noqa: BLE001 the parse error IS the finding
                out.append(f"{p}: does not parse ({str(e)[:200]})")
    import flow_scroll_lint as fl
    conf = fl.load_screens_file()
    words, ids = cached_words(fl, conf, app_staged)
    lower = {w.lower(): w for w in words}
    pinned = [str(x) for x in conf.get("pinned") or []]
    base = json.loads(fl.BASELINE.read_text(encoding="utf-8")) if fl.BASELINE.is_file() else {}
    for p in paths:
        name = os.path.basename(p)
        if name == fl.SCREENS.name:
            continue
        checks = [f for f in fl.flow_findings(fl.QA / name, words, ids, lower, pinned) if f.cmd.startswith(fl.GATED)]
        if len(checks) > base.get(name, 0):
            out.append(f"{name}: {len(checks)} bare checks on pages that scroll (allowed {base.get(name, 0)}): use "
                       f"sub-see.yaml or mark '# in-view: <reason>'")
            out += ["    " + f.text() for f in checks[:10]]
    return out


def run_script(name):
    r = subprocess.run([sys.executable, os.path.join(HERE, name)], cwd=ROOT, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    return [] if r.returncode == 0 else [f"{name}: " + (r.stdout.strip() or r.stderr.strip())[-1500:]]


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python prints as before
        pass
    files = [a.replace("\\", "/") for a in argv if not a.startswith("--")] or staged()
    p = plan(files)
    if "--all-cards" in argv:
        p["cards"] = sorted(f"docs/changes/{n}" for n in os.listdir(os.path.join(ROOT, "docs", "changes"))
                            if CARD.match(f"docs/changes/{n}"))
    problems = []
    for c in p["cards"]:
        try:
            with open(os.path.join(ROOT, c), encoding="utf-8") as f:
                problems += card_file_problems(c, f.read())
        except OSError:
            continue  # deleted in the working tree: git will say so
    if p["flows"]:
        problems += flow_problems(p["flows"], any(f.startswith("apps/mobile/") and not FLOW.match(f)
                                                  and not f.startswith("apps/mobile/qa/") for f in files))
    if p["alarm"]:
        problems += run_script("alarm_wait_lint.py")
    if p["e2e"]:
        problems += run_script("e2e_lint.py")
    ran = [k for k in ("cards", "flows") if p[k]] + [k for k in ("alarm", "e2e") if p[k]]
    if problems:
        print("precommit_fast (R-898): fix these before the commit (ci.yml would fail on them):")
        print("\n".join(f"- {x}" for x in problems))
        return 1
    print(f"precommit_fast (R-898): clean ({', '.join(ran) if ran else 'nothing to check'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
