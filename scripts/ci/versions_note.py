"""Record the versions a phone run used (R-1099 12a A3.4, task 3.6).

    python3 scripts/ci/versions_note.py --maestro "$MAESTRO_VERSION_USED" --image "<image line>" [--image "<more>"] \
        --runtime "<runtime>" --out versions.json
    xcrun simctl list runtimes -j | python3 scripts/ci/versions_note.py --ios-runtime

The first form writes {"maestro": ..., "image": ..., "runtime": ...} (an empty string when unknown; several --image
parts are joined with " | ") and appends `Versions: Maestro <m>; image <i>; runtime <r>` to $GITHUB_STEP_SUMMARY (and
prints it). The second prints "<identifier> <build version>" of the newest available iOS runtime, the same pick as
ios.yml's small-iPhone steps, or nothing. Both always exit 0: a missing version is a blank, never a red run.
"""
import argparse
import json
import os
import sys
from pathlib import Path

KEYS = ("maestro", "image", "runtime")


def _clean(text):
    return " ".join(str(text or "").split())


def note(maestro, images, runtime):
    parts = [p for p in (_clean(i) for i in (images or [])) if p]
    return {"maestro": _clean(maestro), "image": " | ".join(parts), "runtime": _clean(runtime)}


def summary_line(n):
    return f"Versions: Maestro {n.get('maestro', '')}; image {n.get('image', '')}; runtime {n.get('runtime', '')}"


def ios_runtime(data):
    rs = [r for r in (data or {}).get("runtimes", [])
          if r.get("isAvailable") and str(r.get("name", "")).startswith("iOS")]
    try:
        rs.sort(key=lambda r: [int(x) for x in str(r.get("version", "0")).split(".")])
    except ValueError:
        return ""
    if not rs:
        return ""
    return _clean(f"{rs[-1].get('identifier', '')} {rs[-1].get('buildversion', '')}")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--maestro", default="")
    ap.add_argument("--image", action="append", default=[])
    ap.add_argument("--runtime", default="")
    ap.add_argument("--out", default="versions.json")
    ap.add_argument("--ios-runtime", action="store_true")
    a = ap.parse_args(argv)
    if a.ios_runtime:
        try:
            print(ios_runtime(json.load(sys.stdin)))
        except (ValueError, AttributeError):
            print("")
        return 0
    n = note(a.maestro, a.image, a.runtime)
    line = summary_line(n)
    try:
        out = Path(a.out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(n, indent=1) + "\n", encoding="utf-8")
    except OSError as e:
        print(f"::warning::versions.json not written: {e}")
    summ = os.environ.get("GITHUB_STEP_SUMMARY")
    if summ:
        try:
            with open(summ, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        except OSError as e:
            print(f"::warning::summary line not written: {e}")
    print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
