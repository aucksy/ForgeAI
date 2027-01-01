"""A browser test of the gym panel uses a name that nothing makes (1 Jan 2027, TF-667).

The browser tests (apps/dashboard/e2e/*.mjs) have no type check, so a word that a repair took away is found only when the
test comes to that line in the cloud, minutes later. This looks at the changed ones with the TypeScript of this laptop
(names only, no packages, a few seconds). quick_check.py asks it before each push.

  python scripts/ci/e2e_names.py --base <commit>     exit 0 nothing, 1 found, 2 this laptop cannot tell

Tests: scripts/ci/test_quick_check.py (UnknownNames).
"""
import json
import os
import shutil
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
E2E = "apps/dashboard/e2e/"
# Made by node, or by the service worker that a test speaks to (deploy/panel).
KNOWN = {"process", "Buffer", "global", "setImmediate", "require", "openPanel", "Clients", "WindowClient"}
LOOK = """
const ts = require(process.argv[1]), files = process.argv.slice(2);
const p = ts.createProgram(files, { allowJs: true, checkJs: true, noEmit: true, noResolve: true, types: [], skipLibCheck: true,
  lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], target: 99, module: 99 });
const out = [];
for (const f of files) for (const d of p.getSemanticDiagnostics(p.getSourceFile(f)))
  if ([2304, 2552, 2580, 2591, 18004].includes(d.code))
    out.push([f, d.file.getLineAndCharacterOfPosition(d.start).line + 1, d.file.text.substr(d.start, d.length)]);
console.log(JSON.stringify(out));
"""


def typescript(root=ROOT):
    """The TypeScript of this folder, or of the packages folder next to it (a worktree has none of its own); else None."""
    for base in (os.path.join(root, "apps", "dashboard"), root, os.path.join(root, "..", "Codebase", "apps", "dashboard"),
                 os.path.join(root, "..", "Codebase")):
        at = os.path.join(base, "node_modules", "typescript")
        if os.path.isdir(at):
            return os.path.abspath(at)
    return None


def unknown(files, ts=None):
    """["file:line: name", ...] of these files; None when this laptop cannot tell."""
    ts = ts or typescript()
    node = shutil.which("node") or os.path.join(os.environ.get("LOCALAPPDATA", ""), "nodejs", "node.exe")
    if not ts:
        return None
    try:
        r = subprocess.run([node, "-e", LOOK, ts, *files], capture_output=True, text=True, encoding="utf-8", timeout=150)
        got = json.loads(r.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    return [f"{os.path.basename(f)}:{line}: {name}" for f, line, name in got if name not in KNOWN]


def main(argv):
    base = argv[argv.index("--base") + 1] if "--base" in argv[:-1] else "origin/main"
    r = subprocess.run(["git", "-C", ROOT, "diff", "--name-only", "--diff-filter=d", f"{base}..HEAD", "--", E2E],
                       capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        print("e2e names: git gave no list of files")
        return 2
    files = [os.path.join(ROOT, f) for f in r.stdout.split() if f.endswith(".mjs")]
    if not files:
        print("e2e names: no browser test of the panel changed")
        return 0
    found = unknown(files)
    if found is None:
        print("e2e names: no TypeScript or no node on this computer")
        return 2
    for f in found:
        print(f"::error::{f} is a name that nothing makes")
    print(f"e2e names: {len(files)} changed file(s), {len(found)} unknown name(s)")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
