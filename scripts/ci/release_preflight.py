#!/usr/bin/env python3
"""Release preflight (R-895 gate 5, 4 Dec 2026): the release run's paperwork checks, in seconds, before a tag.

Twice on 4 Dec the v0.81.0 release run failed after a cloud wait on things the laptop could have seen at once:
card_check.py --release (R-883 / R-890 without G4-G6 evidence) and phone_gate.py (it wanted a partial run on the new
tag commit). This runs both against one commit, the same way release-apk.yml does, and prints PASS or FAIL.

  - card_check.py --release --head <sha>, on the cards in this checkout (so HEAD must be <sha> and docs/changes
    must have no local edits: otherwise it would judge other cards than the tag ships);
  - phone_gate.py for <sha>, read-only GitHub API calls with the token from GITHUB_TOKEN or `git credential fill`;
    it never waits for a build check still running (CI_WAIT_SECONDS=0): still running = FAIL, look again later.

On PASS it writes a stamp (the commit and the time) under the git folder, never in the repo, for a tag-push guard
to read: stamp_ok(sha) is true for 30 minutes.

Run: python3 scripts/ci/release_preflight.py [<commit>]      (default HEAD; exit 0 = PASS)
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_release_preflight.py'
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FRESH_SECONDS = 30 * 60


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout.strip()


def repo_of(url: str) -> str:
    """'owner/name' of a GitHub remote URL (https or ssh). PURE."""
    m = re.search(r"github\.com[:/]([^/]+/[^/]+?)(?:\.git)?/?$", url.strip())
    return m.group(1) if m else ""


def token() -> str:
    if os.environ.get("GITHUB_TOKEN"):
        return os.environ["GITHUB_TOKEN"]
    out = subprocess.run(["git", "credential", "fill"], input="protocol=https\nhost=github.com\n\n",
                         capture_output=True, text=True, cwd=ROOT).stdout
    m = re.search(r"^password=(.+)$", out, re.M)
    return m.group(1).strip() if m else ""


def stamp_path() -> Path:
    common = git("rev-parse", "--git-common-dir") or ".git"
    p = Path(common)
    return (p if p.is_absolute() else ROOT / p) / "release-preflight.json"


def write_stamp(sha: str, path: Path | None = None, now: float | None = None) -> None:
    (path or stamp_path()).write_text(json.dumps({"sha": sha, "passed_at": now or time.time()}), encoding="utf-8")


def stamp_ok(sha: str, path: Path | None = None, now: float | None = None) -> bool:
    """True when the preflight passed for exactly this commit in the last 30 minutes."""
    try:
        d = json.loads((path or stamp_path()).read_text(encoding="utf-8"))
    except Exception:  # quiet: no stamp or a broken one = not passed
        return False
    t = now if now is not None else time.time()
    return d.get("sha") == sha and 0 <= t - float(d.get("passed_at", 0)) <= FRESH_SECONDS


def checkout_problems(sha: str, head: str, dirty_cards: str) -> list[str]:
    """The checkout must be the commit under release, with no local card edits. PURE."""
    out = []
    if head != sha:
        out.append(f"this checkout is at {head[:12]}, not {sha[:12]}: check out the commit you will tag, then run again")
    if dirty_cards.strip():
        out.append("docs/changes has local edits: the cards checked would not be the ones the tag ships")
    return out


def main(argv: list[str]) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python without reconfigure prints as before
        pass
    sha = git("rev-parse", (argv[1] if len(argv) > 1 else "HEAD") + "^{commit}")
    if not sha:
        print("FAIL: not a commit")
        return 1
    problems = checkout_problems(sha, git("rev-parse", "HEAD"), git("status", "--porcelain", "--", "docs/changes"))
    if problems:
        for p in problems:
            print(f"FAIL: {p}")
        return 1
    print(f"Release preflight for {sha[:12]}")
    results = {}
    cc = subprocess.run([sys.executable, str(HERE / "card_check.py"), "--release", "--head", sha], cwd=ROOT,
                        capture_output=True, text=True, encoding="utf-8", errors="replace")
    results["card check (card_check.py --release)"] = cc.returncode == 0
    print(cc.stdout.strip())
    env = {**os.environ, "GITHUB_TOKEN": token(), "GITHUB_REPOSITORY": repo_of(git("remote", "get-url", "origin")),
           "GITHUB_SHA": sha, "GITHUB_REF_TYPE": "branch", "GITHUB_REF_NAME": "preflight",
           "GITHUB_EVENT_NAME": "push", "SKIP_PHONE_GATE": "false", "CI_WAIT_SECONDS": "0"}
    env.pop("GITHUB_STEP_SUMMARY", None)
    if not env.get("SSL_CERT_FILE"):
        try:  # Windows Python often has no CA list of its own (CERTIFICATE_VERIFY_FAILED); certifi's works
            import certifi
            env["SSL_CERT_FILE"] = certifi.where()
        except ImportError:  # quiet: Linux and macOS Pythons use the system list
            pass
    if not env["GITHUB_TOKEN"]:
        print("FAIL: no GitHub token (GITHUB_TOKEN or git credential fill): the phone gate cannot read the runs")
        return 1
    pg = subprocess.run([sys.executable, str(HERE / "phone_gate.py")], cwd=ROOT, env=env, capture_output=True,
                        text=True, encoding="utf-8", errors="replace")
    results["phone gate (phone_gate.py)"] = pg.returncode == 0
    print(pg.stdout.strip())
    if pg.stderr.strip():
        print(pg.stderr.strip()[-2000:])
    ok = all(results.values())
    for name, good in results.items():
        print(f"{'PASS' if good else 'FAIL'}: {name}")
    if ok:
        write_stamp(sha)
        print(f"PASS: release preflight for {sha[:12]} (stamp good for 30 minutes)")
    else:
        print(f"FAIL: release preflight for {sha[:12]}: fix the above before tagging")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
