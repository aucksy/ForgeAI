#!/usr/bin/env python3
"""R-885 (owner, 4 Dec 2026: "I just don't want time wasted in incorrect test cases ... whatever works to save time").

What .github/workflows/qa-autostart.yml starts by itself after a push to main:

  full       the "version" in apps/mobile/app.json changed: a whole phone round on BOTH phones (qa-device.yml,
             profile default and owner, API 34) and the cross-role journeys (qa-journeys.yml), so the runs the
             release gate (phone_gate.py) needs exist before anyone tags. For a weekly release this is also the
             weekly whole round (T-12).
  preflight  phone-test flows changed (apps/mobile/qa/): a partial run of the parts that run them
             (flows_to_check.py --parts) on BOTH phones, so a wrong test is found the same day, not at release.
             More than AFFECTED_MAX parts: none (one emulator would run for hours); the whole round checks it.
  none       anything else.

Usage: qa_autostart.py --before SHA --after SHA   prints one JSON line {"mode", "parts", "why", ...} and, on
       GitHub, writes mode= and parts= to $GITHUB_OUTPUT. Never fails the push: a doubt is "none" with a reason.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
APP_JSON = "apps/mobile/app.json"
sys.path.insert(0, str(HERE))
try:
    from qa_shards import AFFECTED_MAX  # the same limit as the round's own "0-affected" piece
except Exception:  # noqa: BLE001 the shard planner reads run-device-qa.sh; keep its value if it cannot load
    AFFECTED_MAX = 12


def version_of(text: str | None) -> str | None:
    """PURE. The app version in app.json's text ({"expo": {"version": ...}}), or None when unreadable."""
    if not text:
        return None
    try:
        data = json.loads(text)
    except ValueError:
        return None
    expo = data.get("expo") if isinstance(data, dict) else None
    v = (expo or {}).get("version") if isinstance(expo, dict) else None
    return v if isinstance(v, str) and v.strip() else None


def decide(old_version: str | None, new_version: str | None, parts: list[str], cap: int = AFFECTED_MAX) -> dict:
    """PURE. What to start for one push."""
    if new_version and old_version and new_version != old_version:
        return {"mode": "full", "parts": [], "why": f"version {old_version} -> {new_version}"}
    parts = [p for p in parts if p]
    if not parts:
        return {"mode": "none", "parts": [], "why": "no phone-test part runs what this push changed"}
    if len(parts) > cap:
        return {"mode": "none", "parts": parts,
                "why": f"{len(parts)} parts (over {cap}): one emulator would run for hours; the whole round checks them"}
    return {"mode": "preflight", "parts": parts, "why": f"{len(parts)} part(s) run the changed flows"}


def _git(*args: str) -> tuple[int, str]:
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, r.stdout


def file_at(sha: str, path: str) -> str | None:
    code, out = _git("show", f"{sha}:{path}")
    return out if code == 0 else None


def parts_between(before: str, after: str) -> list[str]:
    r = subprocess.run([sys.executable, str(HERE / "flows_to_check.py"), "--base", before, "--head", after, "--parts"],
                       cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        print(f"::warning::flows_to_check.py failed ({r.stderr.strip()[-300:]}); no pre-flight", file=sys.stderr)
        return []
    line = (r.stdout.strip().splitlines() or [""])[-1]
    return [p for p in line.split(",") if p.strip()]


def main(argv: list[str]) -> int:
    def opt(name: str) -> str:
        return argv[argv.index(name) + 1] if name in argv and argv.index(name) + 1 < len(argv) else ""

    after = opt("--after") or "HEAD"
    before = opt("--before")
    if not before or set(before) == {"0"} or _git("cat-file", "-e", f"{before}^{{commit}}")[0] != 0:
        before = _git("rev-parse", f"{after}~1")[1].strip()
    old, new = version_of(file_at(before, APP_JSON)), version_of(file_at(after, APP_JSON))
    plan = decide(old, new, [] if (new and old and new != old) else parts_between(before, after))
    plan.update(before=before, after=after)
    print(json.dumps(plan))
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"mode={plan['mode']}\nparts={','.join(plan['parts'])}\nwhy={plan['why']}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
