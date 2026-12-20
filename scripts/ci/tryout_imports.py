#!/usr/bin/env python3
"""The import scanner of the code try-out (R-1099 12a A2.2, task 2.3; rows TF-016, TF-028).

`reached(test, root)` is every repo file a test file imports, followed transitively: static `import ... from`,
`export ... from`, side-effect `import '<p>'`, `require('<p>')` and `import('<p>')` with a literal string. Relative
paths try `.ts`, `.tsx`, `.js`, `.mjs`, then the folder's index; aliases come from the app's tsconfig.json
`compilerOptions.paths` and from the `resolve.alias` of its vitest.config.ts. A package (anything else) is never
followed. A template-string import is not found (the code job then runs the app's tests the stricter way).
A test file's own string that names a source file by path (`read('app/session/add-exercise.tsx')` for a
readFileSync check, task 2.9 replay of TF-028) counts too, when it is a file next to the test, under the app
folder or under its src/; such a read file is not followed (reading is not importing).

`result_key(...)` is what a code test's result is kept by (design A2.2 "Result key"): the test's blob, the blobs of
the changed files it reaches (with vitest_only: every changed file of its app) and the app key. No branch name.
Pure Python, no npm; seconds.
"""
import json
import os
import re
import subprocess
import sys

EXTS = (".ts", ".tsx", ".js", ".mjs")
INDEX = tuple("/index" + e for e in EXTS)
IMPORT_RES = (
    re.compile(r"""\bimport\s+(?:type\s+)?[^'";`]*?\bfrom\s*['"]([^'"]+)['"]"""),
    re.compile(r"""\bexport\s+(?:type\s+)?[^'";`]*?\bfrom\s*['"]([^'"]+)['"]"""),
    re.compile(r"""\bimport\s*['"]([^'"]+)['"]"""),
    re.compile(r"""\brequire\(\s*['"]([^'"]+)['"]\s*\)"""),
    re.compile(r"""\bimport\(\s*['"]([^'"]+)['"]\s*\)"""),
)
# A string literal that names a source file by path, e.g. 'app/session/add-exercise.tsx' (task 2.9, TF-028).
PATH_STRING = re.compile(r"""['"`]([\w@$.\-/]+\.(?:tsx?|jsx?|mjs|cjs))['"`]""")
VITEST_ALIAS = re.compile(r"""['"]([^'"]+)['"]\s*:\s*(?:path\.resolve\([^)]*['"]([^'"]+)['"]\)|['"]([^'"]+)['"])""")


def _read(path):
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return ""


def _rel(root, path):
    return os.path.relpath(path, root).replace(os.sep, "/")


def app_dir(test_abs, root):
    """The nearest folder above the test that holds a tsconfig.json or a package.json (the repo root at most)."""
    d = os.path.dirname(test_abs)
    root = os.path.abspath(root)
    while True:
        if os.path.exists(os.path.join(d, "tsconfig.json")) or os.path.exists(os.path.join(d, "package.json")):
            return d
        if os.path.abspath(d) == root or os.path.dirname(d) == d:
            return root
        d = os.path.dirname(d)


def _strip_json_comments(text):
    """JSON with comments (tsconfig) to JSON; a /* or // inside a string (\"@/*\", \"**/*.ts\") stays."""
    out, i, n, in_str = [], 0, len(text), False
    while i < n:
        c = text[i]
        if in_str:
            out.append(c)
            if c == "\\" and i + 1 < n:
                out.append(text[i + 1])
                i += 1
            elif c == '"':
                in_str = False
        elif c == '"':
            in_str = True
            out.append(c)
        elif text.startswith("//", i):
            j = text.find("\n", i)
            i = n if j < 0 else j
            continue
        elif text.startswith("/*", i):
            j = text.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        else:
            out.append(c)
        i += 1
    return re.sub(r",(\s*[}\]])", r"\1", "".join(out))  # trailing commas, as tsc allows


def aliases(app):
    """[(prefix, target_abs, wildcard)], longest prefix first."""
    out = []
    cfg = os.path.join(app, "tsconfig.json")
    try:
        data = json.loads(_strip_json_comments(_read(cfg)) or "{}")
    except ValueError:
        data = {}
    co = data.get("compilerOptions") or {}
    base = os.path.join(app, co.get("baseUrl") or ".")
    for key, targets in (co.get("paths") or {}).items():
        if not targets:
            continue
        wild = key.endswith("/*")
        out.append((key[:-1] if wild else key, os.path.normpath(os.path.join(base, targets[0].rstrip("*"))), wild))
    for vc in ("vitest.config.ts", "vitest.config.mts", "vitest.config.js", "vitest.config.mjs"):
        text = _read(os.path.join(app, vc))
        m = re.search(r"\balias\s*:", text)
        if not m:
            continue
        for key, resolved, plain in VITEST_ALIAS.findall(text[m.end():]):
            target = resolved or plain
            out.append((key, os.path.normpath(os.path.join(app, target)), False))
    return sorted(out, key=lambda a: -len(a[0]))


def _resolve_file(p):
    if os.path.isfile(p):
        return p
    for e in EXTS:
        if os.path.isfile(p + e):
            return p + e
    for i in INDEX:
        if os.path.isfile(p + i.replace("/", os.sep)):
            return p + i.replace("/", os.sep)
    return None


def resolve(spec, from_file, app_aliases):
    if spec.startswith("."):
        return _resolve_file(os.path.normpath(os.path.join(os.path.dirname(from_file), spec)))
    for prefix, target, wild in app_aliases:
        if wild and spec.startswith(prefix):
            return _resolve_file(os.path.join(target, spec[len(prefix):]))
        if not wild and (spec == prefix or spec.startswith(prefix + "/")):
            return _resolve_file(target + spec[len(prefix):])
    return None  # a package: never followed


def specs_in(text):
    out = []
    for rx in IMPORT_RES:
        out += rx.findall(text)
    return out


def reached(test_path, repo_root):
    """Every repo path (posix, relative) the test imports, transitively; the test itself not included."""
    root = os.path.abspath(repo_root)
    start = os.path.join(root, test_path)
    app = app_dir(start, root)
    if app not in _ALIASES:
        _ALIASES[app] = aliases(app)
    al = _ALIASES[app]
    seen, todo = set(), [start]
    while todo:
        f = todo.pop()
        for r in _direct(f, app, al):
            if r == start or r in seen or not r.startswith(root):
                continue
            seen.add(r)
            todo.append(r)
    for r in read_by_path(start, app):
        if r != start and r.startswith(root):
            seen.add(r)
    return {_rel(root, p) for p in seen}


def read_by_path(test_abs, app):
    """The source files a test names by path in its own strings (next to the test, under the app or app/src)."""
    out = []
    for spec in PATH_STRING.findall(_read(test_abs)):
        if spec.startswith(".") or "node_modules" in spec.split("/"):
            continue  # a relative import is already followed; a package is never
        for base in (os.path.dirname(test_abs), app, os.path.join(app, "src")):
            p = os.path.normpath(os.path.join(base, spec))
            if os.path.isfile(p):
                out.append(os.path.abspath(p))
                break
    return out


_ALIASES, _DIRECT = {}, {}  # per process: an app's aliases, and a file's direct imports (by file and app)


def _direct(f, app, al):
    key = (f, app)
    if key not in _DIRECT:
        out = []
        for spec in specs_in(_read(f)):
            r = resolve(spec, f, al)
            if r and "node_modules" not in r.replace(os.sep, "/").split("/"):
                out.append(os.path.abspath(r))
        _DIRECT[key] = out
    return _DIRECT[key]


def _git_blob(path):
    r = subprocess.run(["git", "hash-object", path], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ""


def result_key(test, reached_, changed, app_key, vitest_only, blob=_git_blob):
    """The record key of a code test's result (no branch in it)."""
    app = test.split("/")[0] + "/" + test.split("/")[1] if test.startswith("apps/") else test.split("/")[0]
    if vitest_only:
        files = [c for c in changed if c.startswith(app + "/")]
    else:
        files = [c for c in changed if c in set(reached_)]
    return {"test": blob(test), "changed": {c: blob(c) for c in sorted(files)}, "app_key": app_key}


def main(argv):
    root = os.getcwd()
    for t in argv[1:]:
        print(json.dumps({"test": t, "reached": sorted(reached(t, root))}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
